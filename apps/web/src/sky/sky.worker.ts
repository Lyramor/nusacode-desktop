import {
  OPEN_MS,
  type SkyLook,
  type SkyReply,
  type SkyRequest,
  type SkySize,
  type SkyWave,
} from "./skyProtocol";
import { SKY_VERTEX, skyFragment } from "./skyShader";

const NOISE_SIDE = 256;
const WAVE_KIND: Record<SkyWave, number> = { out: 1, in: 2, dip: 3 };
const WAVE_S = 1.3;
/** A field drifts this long after it appears or a wave crosses it, then stands still. */
const DRIFT_MS = 3_200;
/** Fields skip frames above about 60 Hz. */
const MIN_FRAME_MS = 15;

const worker = self as unknown as {
  onmessage: (event: MessageEvent<SkyRequest>) => void;
  postMessage: (reply: SkyReply, transfer: Transferable[]) => void;
};

interface Frame {
  readonly look: SkyLook;
  readonly size: SkySize;
  readonly time: number;
  readonly wake: number;
  readonly sun: number;
  readonly wave?: readonly [number, number, number, number];
  readonly open?: number;
  readonly origin?: readonly [number, number];
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

async function createPainter(canvas: OffscreenCanvas, variant: "opening" | "field") {
  // Without a GPU this shader would compete with the app for the CPU; the plain surface is fine.
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, SKY_VERTEX],
    [gl.FRAGMENT_SHADER, skyFragment(variant)],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // Asking for the result makes the GPU process wait, and the whole window freezes with it.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await nextFrame();
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const texels = new Uint8Array(NOISE_SIDE * NOISE_SIDE);
  let state = 7;
  for (let index = 0; index < texels.length; index++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    texels[index] = state >>> 24;
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  const side = NOISE_SIDE;
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, texels);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    let location = locations.get(name);
    if (location === undefined) {
      location = gl.getUniformLocation(program, name);
      locations.set(name, location);
    }
    return location;
  };

  return (frame: Frame) => {
    const { look, size } = frame;
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    gl.viewport(0, 0, size.width, size.height);
    const half = size.width / size.height / 2;
    gl.uniform2f(at("uSize"), size.width, size.height);
    gl.uniform1f(at("uCell"), size.cell);
    gl.uniform1f(at("uTime"), frame.time);
    gl.uniform1f(at("uDark"), look.dark ? 1 : 0);
    gl.uniform1i(at("uScene"), look.scene === "horizon" ? 0 : 1);
    gl.uniform1i(at("uStyle"), look.style === "smooth" ? 0 : look.style === "dither" ? 1 : 2);
    gl.uniform1f(at("uHorizon"), look.horizon);
    gl.uniform1f(at("uRadius"), (half * half + look.sag * look.sag) / (2 * look.sag));
    gl.uniform1f(at("uWake"), frame.wake);
    gl.uniform1f(at("uSun"), frame.sun);
    gl.uniform1f(at("uGain"), look.aurora);
    gl.uniform1f(at("uReach"), look.reach);
    gl.uniform1f(at("uCalm"), look.calm);
    gl.uniform1f(at("uTurn"), look.turn);
    gl.uniform3f(at("uGround"), ...look.ground);
    gl.uniform4f(at("uWave"), ...(frame.wave ?? ([0, 0, 0, 0] as const)));
    gl.uniform1f(at("uOpen"), frame.open ?? -1);
    gl.uniform2f(at("uOrigin"), ...(frame.origin ?? ([0.5, 0.5] as const)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// The splash: the light comes up from the left as the mark is lit, then the sky opens.

let openSplash: (() => void) | null = null;

async function playSplash(request: Extract<SkyRequest, { type: "splash" }>) {
  const paint = await createPainter(request.canvas, "opening");
  if (!paint) return;
  let startedAt = 0;
  let openedAt = 0;
  openSplash = () => {
    openedAt = performance.now();
  };
  const step = () => {
    const now = performance.now();
    if (startedAt === 0) startedAt = now;
    const age = (now - startedAt) / 1_000;
    const open = openedAt === 0 ? -1 : (now - openedAt) / OPEN_MS;
    paint({
      look: request.look,
      size: request.size,
      origin: request.origin,
      time: 4 + age * 1.6,
      wake: easeOut(age / 1.25),
      sun: -0.85 + 0.9 * easeOut(age / 1.1),
      open: Math.min(1, open),
    });
    if (startedAt === now) worker.postMessage({ type: "splash-drawn" }, []);
    if (open < 1) requestAnimationFrame(step);
    else openSplash = null;
  };
  requestAnimationFrame(step);
}

// Fields: skies inside the app. They share one painter and move only for a moment at a time.

interface Field {
  readonly context: ImageBitmapRenderingContext;
  readonly still: boolean;
  /** Where the sky is heading, and what is on screen on the way there. */
  target: SkyLook;
  shown: SkyLook;
  size: SkySize;
  clock: number;
  driftUntil: number;
  wave: { readonly kind: SkyWave; readonly x: number; readonly y: number; at: number } | null;
  stale: boolean;
}

const fields = new Map<number, Field>();
const bench = new OffscreenCanvas(1, 1);
let fieldPainter: ReturnType<typeof createPainter> | undefined;
let paintField: Awaited<ReturnType<typeof createPainter>> = null;
let frameRequested = false;
let lastFrameAt = 0;

function requestFrame() {
  if (frameRequested) return;
  frameRequested = true;
  lastFrameAt = performance.now();
  requestAnimationFrame(tick);
}

function tick() {
  const now = performance.now();
  const elapsed = now - lastFrameAt;
  if (elapsed < MIN_FRAME_MS && lastFrameAt !== 0 && elapsed > 0) {
    requestAnimationFrame(tick);
    return;
  }
  // A frame that waited (a hidden window) must not jump the drift.
  const seconds = Math.min(elapsed, 50) / 1_000;
  lastFrameAt = now;
  let moving = false;
  for (const field of fields.values()) {
    if (advance(field, now, seconds)) moving = true;
  }
  if (moving) requestAnimationFrame(tick);
  else frameRequested = false;
}

const EASED = ["glow", "aurora", "horizon", "sag", "reach", "calm"] as const;

/** Moves the numbers of a look toward another; returns that one once it has arrived. */
function ease(from: SkyLook, to: SkyLook, step: number): SkyLook {
  if (EASED.every((key) => Math.abs(to[key] - from[key]) < 0.003)) return to;
  const between = (key: (typeof EASED)[number]) => from[key] + (to[key] - from[key]) * step;
  return {
    ...to,
    glow: between("glow"),
    aurora: between("aurora"),
    horizon: between("horizon"),
    sag: between("sag"),
    reach: between("reach"),
    calm: between("calm"),
  };
}

/** Draws the field if anything about it changed, and says whether it needs another frame. */
function advance(field: Field, now: number, seconds: number): boolean {
  const step = field.still ? 1 : 1 - Math.exp(-seconds * 3.6);
  field.shown = ease(field.shown, field.target, step);

  const waveAge = field.wave ? (now - field.wave.at) / 1_000 : WAVE_S;
  if (waveAge >= WAVE_S) field.wave = null;
  const drift = field.still ? 0 : Math.min(1, Math.max(0, (field.driftUntil - now) / 900));
  field.clock += seconds * drift;
  const moving = field.shown !== field.target || field.wave !== null || drift > 0;
  if (!moving && !field.stale) return false;
  // One settled frame after the last moving one.
  field.stale = moving;

  if (field.size.width === 0 || field.size.height === 0) return moving;
  if (!paintField) {
    fieldPainter ??= createPainter(bench, "field").then((paint) => {
      paintField = paint;
      if (paint) requestFrame();
      return paint;
    });
    // Not compiled yet: hold the field where it is, and draw it when the painter arrives.
    field.driftUntil = now + DRIFT_MS;
    field.stale = true;
    return false;
  }
  paintField({
    look: field.shown,
    size: field.size,
    time: field.clock,
    wake: field.shown.glow,
    sun: 0,
    wave: field.wave
      ? [field.wave.x, field.wave.y, waveAge, WAVE_KIND[field.wave.kind]]
      : [0, 0, 0, 0],
  });
  field.context.transferFromImageBitmap(bench.transferToImageBitmap());
  return moving;
}

worker.onmessage = ({ data: request }) => {
  const now = performance.now();
  switch (request.type) {
    case "splash":
      void playSplash(request);
      return;
    case "open":
      openSplash?.();
      return;
    case "field": {
      const context = request.canvas.getContext("bitmaprenderer");
      if (!context) return;
      fields.set(request.id, {
        context,
        still: request.still,
        target: request.look,
        shown: { ...request.look, glow: 0, horizon: request.look.horizon - 0.08 },
        size: request.size,
        clock: 4,
        driftUntil: now + DRIFT_MS,
        wave: null,
        stale: true,
      });
      break;
    }
    case "drop":
      fields.delete(request.id);
      return;
    default: {
      const field = fields.get(request.id);
      if (!field) return;
      if (request.type === "look") field.target = request.look;
      if (request.type === "size") field.size = request.size;
      if (request.type === "wave" && !field.still) {
        field.wave = { kind: request.wave, x: request.x, y: request.y, at: now };
        field.driftUntil = now + DRIFT_MS;
      }
      field.stale = true;
    }
  }
  requestFrame();
};
