import type { SkyLook, SkyReply, SkyRequest, SkySize, SkyWave } from "./skyProtocol";

/** Hue of NusaGate's accent, which the shader's greens are drawn around. */
const HOME_HUE = 154;

let worker: Worker | null = null;
let splashDrawn: (() => void) | undefined;

/** Null where a worker cannot draw; every caller then leaves the plain surface as it is. */
function skyWorker(): Worker | null {
  if (worker) return worker;
  // Automated pages (tests, CI) would only spend their CPU on it.
  if (
    navigator.webdriver ||
    typeof Worker === "undefined" ||
    typeof OffscreenCanvas === "undefined"
  )
    return null;
  worker = new Worker(new URL("./sky.worker.ts", import.meta.url), { type: "module" });
  worker.addEventListener("message", (event: MessageEvent<SkyReply>) => {
    if (event.data.type === "splash-drawn") splashDrawn?.();
  });
  return worker;
}

/** Any CSS colour as 0..1 sRGB channels. */
function channels(color: string): [number, number, number] {
  const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!context) return [0, 0, 0];
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
  return [red / 255, green / 255, blue / 255];
}

function hueOf([red, green, blue]: readonly [number, number, number]): number {
  return (Math.atan2(Math.sqrt(3) * (green - blue), 2 * red - green - blue) * 180) / Math.PI;
}

/** The theme's part of a look, from the colours of its surface and accent. */
export function skyColors(
  ground: string,
  accent: string,
): Pick<SkyLook, "dark" | "ground" | "turn"> {
  const surface = channels(ground);
  const degrees = ((hueOf(channels(accent)) - HOME_HUE + 540) % 360) - 180;
  return {
    dark: surface[0] * 0.3 + surface[1] * 0.59 + surface[2] * 0.11 < 0.5,
    ground: surface,
    // NusaGate's own greens differ by a few degrees between themes; leave those alone.
    turn: Math.abs(degrees) < 14 ? 0 : (degrees * Math.PI) / 180,
  };
}

/** Starts the splash's sky on `canvas`. Returns what opens it, or null when it cannot be drawn. */
export function startSplashSky(
  canvas: HTMLCanvasElement,
  request: Omit<Extract<SkyRequest, { type: "splash" }>, "type" | "canvas">,
  onDrawn: () => void,
): (() => void) | null {
  const target = skyWorker();
  if (!target) return null;
  splashDrawn = onDrawn;
  const offscreen = canvas.transferControlToOffscreen();
  target.postMessage({ ...request, type: "splash", canvas: offscreen } satisfies SkyRequest, [
    offscreen,
  ]);
  return () => target.postMessage({ type: "open" } satisfies SkyRequest, []);
}

let nextFieldId = 0;
const fieldElements = new Map<number, HTMLElement>();

export interface SkyField {
  readonly setLook: (look: SkyLook) => void;
  readonly measure: () => void;
  readonly dispose: () => void;
}

/**
 * The canvas for a field of `host`'s size. Dithered cells are one canvas pixel each, scaled up to a
 * whole number of screen pixels so they all come out the same size.
 */
function layOut(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  style: SkyLook["style"],
  cellPx: number,
): SkySize {
  const ratio = host.ownerDocument.defaultView?.devicePixelRatio ?? 1;
  const width = host.clientWidth;
  const height = host.clientHeight;
  const cell = Math.max(1, Math.round(cellPx * ratio)) / ratio;
  host.style.setProperty("--sky-cell", `${cell}px`);
  if (style === "dither") {
    const size = { width: Math.ceil(width / cell), height: Math.ceil(height / cell), cell: 1 };
    canvas.style.width = `${size.width * cell}px`;
    canvas.style.height = `${size.height * cell}px`;
    canvas.style.imageRendering = "pixelated";
    return size;
  }
  // Dots need their edges; a smooth sky is soft enough to draw at half size.
  const scale = style === "halftone" ? Math.min(ratio, 2) : 0.5;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.imageRendering = "auto";
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    cell: cell * scale,
  };
}

/** Puts a sky into `host`. A canvas can go to a worker only once, so each field makes its own. */
export function mountSkyField(
  host: HTMLElement,
  { cellPx, still, ...initial }: { look: SkyLook; readonly cellPx: number; still: boolean },
): SkyField | null {
  const target = skyWorker();
  if (!target) return null;
  const id = ++nextFieldId;
  const canvas = host.ownerDocument.createElement("canvas");
  canvas.className = "absolute top-0 left-0";
  host.prepend(canvas);
  let { look } = initial;
  const offscreen = canvas.transferControlToOffscreen();
  const post = (request: SkyRequest, transfer: Transferable[] = []) =>
    target.postMessage(request, transfer);
  post(
    {
      type: "field",
      id,
      canvas: offscreen,
      look,
      size: layOut(host, canvas, look.style, cellPx),
      still,
    },
    [offscreen],
  );
  fieldElements.set(id, host);
  const measure = () => post({ type: "size", id, size: layOut(host, canvas, look.style, cellPx) });
  return {
    setLook: (next) => {
      const restyled = next.style !== look.style;
      look = next;
      post({ type: "look", id, look });
      if (restyled) measure();
    },
    measure,
    dispose: () => {
      fieldElements.delete(id);
      post({ type: "drop", id });
      canvas.remove();
    },
  };
}

/** Sends a wave through every sky in `from`'s window, starting at the middle of that element. */
export function skyWave(wave: SkyWave, from: Element | null | undefined) {
  if (!worker || !from || fieldElements.size === 0) return;
  const source = from.getBoundingClientRect();
  if (source.width === 0) return;
  for (const [id, host] of fieldElements) {
    if (host.ownerDocument !== from.ownerDocument) continue;
    const area = host.getBoundingClientRect();
    if (area.width === 0) continue;
    const request: SkyRequest = {
      type: "wave",
      id,
      wave,
      x: (source.left + source.width / 2 - area.left) / area.width,
      y: (source.top + source.height / 2 - area.top) / area.height,
    };
    worker.postMessage(request, []);
  }
}
