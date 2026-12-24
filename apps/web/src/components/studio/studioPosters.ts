/**
 * The little films on Studio's skill cards, drawn in code like the videos themselves. Each frame
 * depends on its time alone. They illustrate what a skill is for and are not made with it.
 */
interface StudioPosterFilm {
  readonly duration: number;
  /** The second shown while the card is at rest. */
  readonly still: number;
  readonly draw: (context: CanvasRenderingContext2D, time: number) => void;
}

export const POSTER_WIDTH = 640;
export const POSTER_HEIGHT = 360;
const W = POSTER_WIDTH;
const H = POSTER_HEIGHT;
const TAU = Math.PI * 2;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (from: number, to: number, k: number) => from + (to - from) * k;
const clamp = (k: number) => Math.min(Math.max(k, 0), 1);
const easeOut = (k: number) => 1 - (1 - clamp(k)) ** 4;
const easeInOut = (k: number) => {
  const c = clamp(k);
  return c * c * (3 - 2 * c);
};
/** A ridge line: layered value noise, the same for the same x and seed. */
const ridge = (x: number, seed: number) => {
  let height = 0;
  for (let octave = 0; octave < 4; octave++) {
    const at = x * 2 ** octave;
    const cell = Math.floor(at);
    const key = seed * 57 + octave * 131;
    height += mix(hash(cell + key), hash(cell + 1 + key), easeInOut(at - cell)) / 2 ** octave;
  }
  return height / 1.875;
};

const ISLANDS = [
  { depth: 7, base: 214, rise: 70, scale: 0.011, color: "#1d6a4e" },
  { depth: 4.4, base: 232, rise: 92, scale: 0.008, color: "#114a36" },
  { depth: 2.7, base: 262, rise: 96, scale: 0.0062, color: "#0a3023" },
  { depth: 1.5, base: 318, rise: 104, scale: 0.0045, color: "#051a13" },
] as const;

/** Islands at four real depths, passed by one camera. */
const depthFilm: StudioPosterFilm = {
  duration: 8,
  still: 1,
  draw(context, time) {
    const sway = Math.sin((time / 8) * TAU);
    const push = 1 + 0.05 * (1 - Math.cos((time / 8) * TAU));
    const sky = context.createLinearGradient(0, 0, 0, 250);
    sky.addColorStop(0, "#03110c");
    sky.addColorStop(0.55, "#0a4631");
    sky.addColorStop(1, "#7fe0b2");
    context.fillStyle = sky;
    context.fillRect(0, 0, W, H);

    context.fillStyle = "#d9fbe9";
    for (let star = 0; star < 70; star++) {
      const y = hash(star + 9) * 130;
      context.globalAlpha = (1 - y / 130) * (0.25 + 0.6 * hash(star + 40));
      const size = 0.7 + hash(star + 70) * 1.1;
      context.fillRect(hash(star) * W - sway * 2, y, size, size);
    }
    context.globalAlpha = 1;

    const moonX = 424 - sway * 5;
    const halo = context.createRadialGradient(moonX, 150, 40, moonX, 150, 210);
    halo.addColorStop(0, "rgb(214 255 234 / 55%)");
    halo.addColorStop(1, "rgb(214 255 234 / 0%)");
    context.fillStyle = halo;
    context.fillRect(0, 0, W, H);
    context.fillStyle = "#effff6";
    context.beginPath();
    context.arc(moonX, 150, 54 * mix(1, push, 0.3), 0, TAU);
    context.fill();

    for (const [index, island] of ISLANDS.entries()) {
      const zoom = mix(1, push, 1.4 / island.depth);
      const shift = (sway * 90) / island.depth;
      const top = (x: number) => {
        const world = (x - W / 2) / zoom + W / 2 + shift;
        const peak = ridge(world * island.scale + index * 13.7, index + 3);
        return island.base - island.rise * (peak - 0.35) * 1.5 * zoom;
      };
      context.fillStyle = island.color;
      context.beginPath();
      context.moveTo(0, H);
      for (let x = 0; x <= W; x += 3) context.lineTo(x, top(x));
      context.lineTo(W, H);
      context.fill();
      if (index === ISLANDS.length - 1) continue;
      // Haze pools in front of each island, so the layers read as distance.
      const haze = context.createLinearGradient(0, island.base - 34, 0, island.base + 40);
      haze.addColorStop(0, "rgb(142 236 192 / 0%)");
      haze.addColorStop(1, `rgb(142 236 192 / ${26 - index * 8}%)`);
      context.fillStyle = haze;
      context.fillRect(0, island.base - 34, W, H);
    }
  },
};

const BEAT = 0.5;
const TYPE_CUTS = [
  { word: "make", ground: "#ff5b2e", ink: "#160703" },
  { word: "it", ground: "#160703", ink: "#ff5b2e" },
  { word: "move", ground: "#ff5b2e", ink: "#160703" },
] as const;

/** Type thrown in on the beat, with the ground flipping on every cut. */
const typeFilm: StudioPosterFilm = {
  duration: BEAT * 8,
  still: BEAT * 4 + 0.3,
  draw(context, time) {
    const beat = Math.floor(time / BEAT);
    const cut = beat < 2 ? 0 : beat < 4 ? 1 : 2;
    const shot = TYPE_CUTS[cut];
    if (shot === undefined) return;
    const since = time - cut * 2 * BEAT;
    context.fillStyle = shot.ground;
    context.fillRect(0, 0, W, H);

    const size = 236;
    const family = getComputedStyle(context.canvas).fontFamily || "sans-serif";
    context.font = `800 ${size}px ${family}`;
    context.textBaseline = "alphabetic";
    context.textAlign = "left";
    const spacing = -size * 0.055;
    const widths = [...shot.word].map((letter) => context.measureText(letter).width + spacing);
    const total = widths.reduce((sum, width) => sum + width, -spacing);
    const fit = Math.min((W - 56) / total, 1.25);
    context.save();
    context.translate(W / 2, 236);
    context.scale(fit * (1 + since * 0.02), fit * (1 + since * 0.02));
    context.translate(-total / 2, 0);
    context.fillStyle = shot.ink;
    let x = 0;
    for (const [index, letter] of [...shot.word].entries()) {
      // Fast letters leave echoes behind them; settled ones leave none.
      for (let echo = 5; echo >= 0; echo--) {
        const k = easeOut((since - index * 0.045 - echo * 0.018) / 0.42);
        context.globalAlpha = echo === 0 ? 1 : 0.16;
        context.fillText(letter, x, (1 - k) * (index % 2 === 0 ? 330 : -330));
      }
      x += widths[index] ?? 0;
    }
    context.restore();
    context.globalAlpha = 1;

    const bars = 48;
    const gap = (W - 56) / bars;
    context.fillStyle = shot.ink;
    for (let bar = 0; bar < bars; bar++) {
      const played = bar / bars <= time / typeFilm.duration;
      const level = 5 + 24 * hash(bar + 3) * (bar % 6 === 0 ? 1.35 : 0.8);
      context.globalAlpha = played ? 1 : 0.28;
      context.fillRect(28 + bar * gap, 322 - level / 2, gap * 0.46, level);
    }
    context.globalAlpha = 1;
  },
};

const HORIZON = 214;
const SUN = { x: 320, y: 158, radius: 74 } as const;

function paintOil(context: CanvasRenderingContext2D) {
  context.fillStyle = "#d98a3d";
  context.fillRect(0, 0, W, H);
  context.lineCap = "round";
  for (let stroke = 0; stroke < 5200; stroke++) {
    const x = hash(stroke) * W;
    const y = hash(stroke + 0.37) * H;
    const tone = hash(stroke + 0.71);
    const toSun = Math.hypot(x - SUN.x, y - SUN.y);
    const inSun = toSun < SUN.radius && y < HORIZON;
    const glint = y > HORIZON && Math.abs(x - SUN.x) < 30 + (y - HORIZON) * 0.5 && tone > 0.45;
    const hue = inSun ? 46 : y < HORIZON ? mix(34, 8, clamp(toSun / 330)) : glint ? 40 : 200;
    const light = inSun
      ? 74 + tone * 18
      : y < HORIZON
        ? mix(66, 38, clamp(toSun / 330)) + tone * 14
        : glint
          ? 62 + tone * 16
          : 18 + tone * 22;
    context.strokeStyle = `hsl(${hue + tone * 12} ${inSun ? 96 : y < HORIZON ? 78 : 58}% ${light}%)`;
    context.lineWidth = 4 + tone * 5;
    // Strokes circle the sun in the sky and lie flat on the water.
    const angle =
      y < HORIZON ? Math.atan2(y - SUN.y, x - SUN.x) + Math.PI / 2 : Math.sin(x * 0.03) * 0.22;
    const reach = 7 + tone * 10;
    context.beginPath();
    context.moveTo(x - Math.cos(angle) * reach, y - Math.sin(angle) * reach);
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    context.stroke();
  }
}

function paintWoodblock(context: CanvasRenderingContext2D) {
  context.fillStyle = "#e9e4d2";
  context.fillRect(0, 0, W, H);
  const band = context.createLinearGradient(0, 0, 0, 120);
  band.addColorStop(0, "#1f4e79");
  band.addColorStop(1, "rgb(31 78 121 / 0%)");
  context.fillStyle = band;
  context.fillRect(0, 0, W, 120);
  context.fillStyle = "#cf3a2b";
  context.beginPath();
  context.arc(SUN.x, SUN.y, SUN.radius, 0, TAU);
  context.fill();
  const radius = 34;
  for (let row = 0; row < 12; row++) {
    const y = HORIZON + 24 + row * 15;
    for (let column = -1; column < W / radius / 1.7 + 1; column++) {
      const x = column * radius * 1.72 + (row % 2) * radius * 0.86;
      for (const [ring, color] of [
        "#17395c",
        "#e9e4d2",
        "#2d6a99",
        "#e9e4d2",
        "#17395c",
      ].entries()) {
        context.fillStyle = color;
        context.beginPath();
        context.arc(x, y, radius * (1 - ring * 0.19), 0, TAU);
        context.fill();
      }
    }
  }
}

function paintSatellite(context: CanvasRenderingContext2D) {
  context.fillStyle = "#07171b";
  context.fillRect(0, 0, W, H);
  context.lineWidth = 1.3;
  for (let ring = 0; ring < 19; ring++) {
    const reach = 18 + ring * 15;
    context.strokeStyle = ring < 5 ? "#f4c95d" : `rgb(110 214 200 / ${85 - ring * 3.4}%)`;
    context.beginPath();
    for (let step = 0; step <= 120; step++) {
      const angle = (step / 120) * TAU;
      const bend =
        1 +
        0.13 * Math.sin(angle * 3 + ring * 0.22) +
        0.08 * Math.sin(angle * 5 - ring * 0.31) * (ring / 10);
      const x = SUN.x + Math.cos(angle) * reach * bend * 1.12;
      const y = SUN.y + Math.sin(angle) * reach * bend;
      if (step === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }
  context.strokeStyle = "rgb(110 214 200 / 22%)";
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 20; x < W; x += 40) {
    context.moveTo(x, 0);
    context.lineTo(x, H);
  }
  for (let y = 38; y < H; y += 40) {
    context.moveTo(0, y);
    context.lineTo(W, y);
  }
  context.stroke();
}

function paintTeardown(context: CanvasRenderingContext2D) {
  context.fillStyle = "#e4e7e6";
  context.fillRect(0, 0, W, H);
  context.strokeStyle = "#20292c";
  context.lineWidth = 1.6;
  context.setLineDash([5, 5]);
  context.beginPath();
  context.moveTo(SUN.x, 22);
  context.lineTo(SUN.x, H - 16);
  context.stroke();
  context.setLineDash([]);
  const plates = [
    { y: 58, radius: 74, thick: 10, color: "#fbfcfb" },
    { y: 106, radius: 118, thick: 16, color: "#3fa37b" },
    { y: 168, radius: 118, thick: 8, color: "#f3b63f" },
    { y: 222, radius: 118, thick: 26, color: "#fbfcfb" },
    { y: 298, radius: 132, thick: 12, color: "#56656a" },
  ];
  for (const plate of plates) {
    const flat = plate.radius * 0.24;
    context.fillStyle = plate.color;
    context.beginPath();
    context.ellipse(SUN.x, plate.y + plate.thick, plate.radius, flat, 0, 0, Math.PI);
    context.ellipse(SUN.x, plate.y, plate.radius, flat, 0, Math.PI, 0, true);
    context.closePath();
    context.fill();
    context.stroke();
    context.beginPath();
    context.ellipse(SUN.x, plate.y, plate.radius, flat, 0, 0, TAU);
    context.fill();
    context.stroke();
    context.beginPath();
    context.ellipse(SUN.x, plate.y, plate.radius * 0.42, flat * 0.42, 0, 0, TAU);
    context.stroke();
  }
}

/** Paints that take thousands of strokes are kept, and the film only moves the pieces. */
const paintedOnce = (paints: ReadonlyArray<(context: CanvasRenderingContext2D) => void>) => {
  let sheets: ReadonlyArray<HTMLCanvasElement> | undefined;
  return () =>
    (sheets ??= paints.map((paint) => {
      const sheet = document.createElement("canvas");
      sheet.width = W * 2;
      sheet.height = H * 2;
      const context = sheet.getContext("2d");
      if (context !== null) {
        context.scale(2, 2);
        paint(context);
      }
      return sheet;
    }));
};

const STYLES = [paintOil, paintWoodblock, paintSatellite, paintTeardown];
const styleSheets = paintedOnce(STYLES);

/** One picture in four styles; each style opens up in turn. */
const stylesFilm: StudioPosterFilm = {
  duration: 8,
  still: 0,
  draw(context, time) {
    const weights = STYLES.map((_, index) => {
      const lead = (((time / 8) * 4 - index - 0.5 + 6) % 4) - 2;
      const open = time === 0 ? 0 : easeInOut(1.15 - Math.abs(lead)) * easeInOut(time * 2);
      return 1 + open * 4 * easeInOut((8 - time) * 2);
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let left = 0;
    for (const [index, sheet] of styleSheets().entries()) {
      const width = ((weights[index] ?? 1) / total) * W;
      // Every strip looks at the same sun.
      context.drawImage(sheet, W - width, 0, width * 2, H * 2, left, 0, width, H);
      left += width;
    }
  },
};

const TABLE = 226;
const CUBE = {
  top: [96, 190, 164, 172, 238, 188, 170, 208],
  left: [96, 190, 170, 208, 170, 312, 96, 284],
  right: [170, 208, 238, 188, 238, 280, 170, 312],
} as const;
const BALL = { x: 350, y: 232, radius: 84 } as const;
const CONE = { x: 520, top: 104, base: 288, reach: 66, depth: 17 } as const;

const trace = (context: CanvasRenderingContext2D, points: ReadonlyArray<number>) => {
  context.beginPath();
  for (let at = 0; at < points.length; at += 2) {
    context.lineTo(points[at] ?? 0, points[at + 1] ?? 0);
  }
  context.closePath();
};
const traceCone = (context: CanvasRenderingContext2D) => {
  context.beginPath();
  context.moveTo(CONE.x, CONE.top);
  context.ellipse(CONE.x, CONE.base, CONE.reach, CONE.depth, 0, 0, Math.PI);
  context.closePath();
};

interface Surfaces {
  readonly wall: readonly [string, string];
  readonly table: readonly [string, string];
  /** Light on the wall and the table, as an rgb triple. */
  readonly light: string;
  readonly glow: number;
  readonly shadow: string;
  readonly cube: { readonly top: string; readonly left: string; readonly right: string };
  /** From the highlight to the edge. */
  readonly ball: ReadonlyArray<string>;
  /** From the lit side to the dark one. */
  readonly cone: ReadonlyArray<string>;
}

const paintLife = (surfaces: Surfaces) => (context: CanvasRenderingContext2D) => {
  const spread = (gradient: CanvasGradient, colors: ReadonlyArray<string>) => {
    colors.forEach((color, at) => gradient.addColorStop(at / (colors.length - 1), color));
    return gradient;
  };
  context.fillStyle = spread(context.createLinearGradient(0, 0, 0, TABLE), surfaces.wall);
  context.fillRect(0, 0, W, TABLE);
  context.fillStyle = spread(context.createLinearGradient(0, TABLE, 0, H), surfaces.table);
  context.fillRect(0, TABLE, W, H - TABLE);
  const pool = context.createRadialGradient(236, 128, 10, 236, 150, 380);
  pool.addColorStop(0, `rgb(${surfaces.light} / ${surfaces.glow}%)`);
  pool.addColorStop(1, `rgb(${surfaces.light} / 0%)`);
  context.fillStyle = pool;
  context.fillRect(0, 0, W, H);

  for (const [x, y, reach] of [
    [214, 300, 118],
    [408, 312, 132],
    [566, 294, 104],
  ] as const) {
    context.save();
    context.translate(x, y);
    context.scale(1, 0.2);
    const shade = context.createRadialGradient(0, 0, 0, 0, 0, reach);
    shade.addColorStop(0, `rgb(${surfaces.shadow} / 82%)`);
    shade.addColorStop(0.55, `rgb(${surfaces.shadow} / 48%)`);
    shade.addColorStop(1, `rgb(${surfaces.shadow} / 0%)`);
    context.fillStyle = shade;
    context.fillRect(-reach, -reach, reach * 2, reach * 2);
    context.restore();
  }

  for (const side of ["top", "left", "right"] as const) {
    context.fillStyle = surfaces.cube[side];
    trace(context, CUBE[side]);
    context.fill();
  }
  context.fillStyle = spread(
    context.createLinearGradient(CONE.x - CONE.reach, 0, CONE.x + CONE.reach, 0),
    surfaces.cone,
  );
  traceCone(context);
  context.fill();
  const { x, y, radius } = BALL;
  context.fillStyle = spread(
    context.createRadialGradient(x - 32, y - 36, 3, x - 8, y - 8, radius * 1.14),
    surfaces.ball,
  );
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
};

const paintClay = paintLife({
  wall: ["#c9c7c3", "#b9b7b3"],
  table: ["#aeaba7", "#8f8d89"],
  light: "255 255 255",
  glow: 34,
  shadow: "58 56 54",
  cube: { top: "#eceae7", left: "#bfbdb9", right: "#83817e" },
  ball: ["#f4f3f1", "#d6d4d0", "#a5a3a0", "#6f6d6b", "#8b8987"],
  cone: ["#e2e0dd", "#b5b3b0", "#706e6c"],
});

const paintFinished = paintLife({
  wall: ["#150f1c", "#3a2230"],
  table: ["#6b3b27", "#1c0f14"],
  light: "255 186 112",
  glow: 58,
  shadow: "10 4 8",
  cube: { top: "#ff9c6b", left: "#c93f2d", right: "#4d121b" },
  ball: ["#fffaf0", "#ffd78a", "#d18a35", "#4f2413", "#a8592b"],
  cone: ["#b8f3e4", "#2f9c90", "#0a2f33"],
});

function paintWire(context: CanvasRenderingContext2D) {
  context.fillStyle = "#14171b";
  context.fillRect(0, 0, W, H);
  context.lineWidth = 1;
  context.strokeStyle = "rgb(150 170 190 / 26%)";
  context.beginPath();
  for (let line = -14; line <= 14; line++) {
    context.moveTo(W / 2 + line * 34, TABLE);
    context.lineTo(W / 2 + line * 92, H);
  }
  for (let line = 0; line < 8; line++) {
    const y = TABLE + 2.2 * line ** 2 + line * 4;
    context.moveTo(0, y);
    context.lineTo(W, y);
  }
  context.stroke();

  context.fillStyle = "#14171b";
  context.strokeStyle = "#e6edf3";
  context.lineWidth = 1.3;
  for (const side of ["top", "left", "right"] as const) {
    trace(context, CUBE[side]);
    context.fill();
    context.stroke();
    const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0] = CUBE[side];
    context.beginPath();
    for (const k of [0.25, 0.5, 0.75]) {
      context.moveTo(mix(ax, bx, k), mix(ay, by, k));
      context.lineTo(mix(dx, cx, k), mix(dy, cy, k));
      context.moveTo(mix(ax, dx, k), mix(ay, dy, k));
      context.lineTo(mix(bx, cx, k), mix(by, cy, k));
    }
    context.stroke();
  }
  traceCone(context);
  context.fill();
  context.stroke();
  context.beginPath();
  for (let line = 1; line < 8; line++) {
    const angle = (line / 8) * Math.PI;
    context.moveTo(CONE.x, CONE.top);
    context.lineTo(CONE.x + Math.cos(angle) * CONE.reach, CONE.base + Math.sin(angle) * CONE.depth);
  }
  context.stroke();
  const { x, y, radius } = BALL;
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
  context.stroke();
  for (let ring = 1; ring < 5; ring++) {
    const k = ring / 5;
    context.beginPath();
    context.ellipse(x, y, radius * Math.sin(k * (Math.PI / 2)), radius, 0, 0, TAU);
    context.stroke();
    for (const sign of [-1, 1]) {
      const height = radius * k * sign * 0.97;
      const reach = Math.sqrt(radius ** 2 - height ** 2);
      context.beginPath();
      context.ellipse(x, y + height, reach, reach * 0.16, 0, 0, Math.PI);
      context.stroke();
    }
  }
}

const passSheets = paintedOnce([paintWire, paintClay, paintFinished]);

/** One still life from wireframe to clay to lit: the work of looking again and again. */
const passesFilm: StudioPosterFilm = {
  duration: 9,
  still: 0,
  draw(context, time) {
    const done = easeInOut((time - 0.2) / 2.2) * (1 - easeInOut((time - 5.4) / 3));
    const edges = [mix(232, -60, clamp(done * 1.5)), mix(428, -60, done), W + 60];
    let left = -60;
    for (const [index, sheet] of passSheets().entries()) {
      const right = edges[index] ?? W;
      if (right > left) {
        context.save();
        context.beginPath();
        context.moveTo(left + 26, 0);
        context.lineTo(right + 26, 0);
        context.lineTo(right - 26, H);
        context.lineTo(left - 26, H);
        context.clip();
        context.drawImage(sheet, 0, 0, W, H);
        if (index === 2) {
          context.fillStyle = "#ffdcae";
          for (let mote = 0; mote < 46; mote++) {
            const drift = (hash(mote) + time * 0.018 * (0.5 + hash(mote + 5))) % 1;
            context.globalAlpha = 0.12 + 0.4 * hash(mote + 9);
            const size = 0.8 + hash(mote + 3) * 1.5;
            context.fillRect(
              hash(mote + 21) * W + Math.sin(time + mote) * 5,
              H - drift * H,
              size,
              size,
            );
          }
          context.globalAlpha = 1;
        }
        context.restore();
      }
      left = right;
    }
  },
};

export const STUDIO_POSTERS = {
  depth: depthFilm,
  type: typeFilm,
  styles: stylesFilm,
  passes: passesFilm,
} as const satisfies Record<string, StudioPosterFilm>;
