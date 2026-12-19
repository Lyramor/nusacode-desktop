// NusaCode's terminal `/setup` opening scene (nusacode pack/lib/splash.ts) as a pure character
// grid, so the desktop app opens the same way. Unlike the terminal, the glint makes one lap and
// fades so the canvas can stop drawing, and there is no "press enter" hint.

/** The splash hands over to the app after this, unless a key or click gets there first. */
export const SPLASH_MS = 3_000;
/** Everything has arrived by this point; after it only the halo's glint moves. */
export const SPLASH_SETTLED_MS = 2_250;

export const SPLASH_BACKGROUND = "#0b0f0d";

type Rgb = readonly [number, number, number];

function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  const t = clamp01(amount);
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ];
}

function toHex(color: Rgb): string {
  return `#${color.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

const ACCENT = parseHex("#4ed899");
const GLOW = parseHex("#ecfff6");
const SILVER = parseHex("#dfe8e3");
const FAINT = parseHex("#7c9a8d");
const TRAIL = parseHex("#1a7a55");
const DEEP = parseHex("#0c3d2a");

/** The N, by material: S silver face, G green face, g the lit inner edge. */
const LOGO = [
  "              GGGGG     ",
  "    SSSSS     GGGGGG    ",
  "   SSSSSSSS   GGGGGG    ",
  "   SSSSSSSSS  GGGGGG    ",
  "   SSSS SSSSS GGGGGG    ",
  "   SSgG  SSSSSSGGGGG    ",
  "   SSgG   SSSSSSGGGG    ",
  "   SSgG    SSSSSSSGG    ",
  "   SSgG     SSSSSSSS    ",
  "   SSgG      SSSSSSS    ",
  "   SSgG       SSSSSS    ",
];
const GLYPHS: Record<string, string> = { S: "#", G: "%", g: "|" };
/** Each material's colour at the top and bottom of the logo. */
const SHADES: Record<string, readonly [Rgb, Rgb]> = {
  S: [parseHex("#dfe8e3"), parseHex("#8fa39a")],
  G: [parseHex("#4ed899"), parseHex("#0c6e4a")],
  g: [parseHex("#5cdea2"), parseHex("#5cdea2")],
};

/** Each speck flies for FLIGHT_MS; starts are staggered so the last lands at GATHER_MS. */
const FLIGHT_MS = 640;
export const GATHER_MS = 1_050;
/** How long a landed cell burns white before it cools to its own colour. */
const FLASH_MS = 160;
/** Specks fade in from nothing over this long, so frame zero is not a wall of dots. */
const DUST_FADE_MS = 220;

/** The light that draws the halo: one lap, starting once the letter is whole. */
const HALO_START_MS = 1_100;
const HALO_DRAW_MS = 750;
const PULSE_START_MS = HALO_START_MS + HALO_DRAW_MS;
const PULSE_MS = 300;
const GLINT_START_MS = PULSE_START_MS + PULSE_MS;
const GLINT_LAP_MS = 1_500;
/** The glint fades over the end of its lap rather than vanishing where it started. */
const GLINT_FADE_MS = 400;
/** Nothing moves after this, so the canvas can stop asking for frames. */
export const SPLASH_STILL_MS = GLINT_START_MS + GLINT_LAP_MS;
const TAIL = 1.1;
const GLINT_TAIL = 1.4;
/** How far the light spills onto the letter, in cells. */
const SPILL_RADIUS = 5;

const WORD_NUSA = "Nusa";
const WORD_CODE = "Code";
const WORDMARK = WORD_NUSA + WORD_CODE;
const WORD_START_MS = 1_300;
const WORD_STEP_MS = 55;
const WORD_SCRAMBLE_MS = 220;
const SCRAMBLE = "#%*+=-<>/\\|[]{}?!";

export const TAGLINE_START_MS = 1_950;
export const TAGLINE_FADE_MS = 300;

/** Below this there is no room for the mark, and the splash keeps just the words. */
const MIN_ART_WIDTH = 34;

export interface SplashCell {
  readonly char: string;
  readonly color: string;
  readonly bold: boolean;
}

/** `rows` arrays of `columns` entries; null is an empty cell. */
export type SplashFrame = (SplashCell | null)[][];

export interface SplashText {
  /** Already translated. Null until the language is known, and then nothing is drawn. */
  readonly tagline: string | null;
  /** When the tagline starts to fade in; later than usual if the translation arrived late. */
  readonly taglineStartMs?: number;
}

/** Stable noise in [0, 1) for a cell and a channel. */
function hash(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const TAU = 2 * Math.PI;
const wrap = (angle: number): number => ((angle % TAU) + TAU) % TAU;

function markArt(scale: 1 | 2): string[] {
  if (scale === 1) return LOGO;
  return LOGO.flatMap((line) => {
    let wide = "";
    for (const char of line) wide += char === " " ? "  " : `${char}${char}`;
    return [wide, wide];
  });
}

/** Position of one cell along the diagonal from the bottom-left of the mark to the top-right, 0..1. */
function revealOrder(x: number, y: number, width: number, height: number): number {
  return (x + (height - 1 - y)) / Math.max(1, width - 1 + height - 1);
}

function layout(w: number, h: number) {
  // The bottom row stays free as in the terminal, where the skip hint sits.
  const bottomRow = h - 1;
  const usable = Math.max(0, bottomRow - 1);
  const big = markArt(2);
  let art: string[] = [];
  let scale: 1 | 2 = 1;
  // The halo reaches a few cells past the letter on both sides, hence the margins.
  if (w >= big[0]!.length + 14 && usable >= big.length + 5) {
    art = big;
    scale = 2;
  } else if (w >= Math.max(MIN_ART_WIDTH, LOGO[0]!.length + 10) && usable >= LOGO.length + 4) {
    art = LOGO;
  }
  const block = art.length > 0 ? art.length + 4 : 3;
  const top = Math.max(0, Math.floor((usable - block) / 2));
  const wordRow = art.length > 0 ? top + art.length + 1 : top;
  return {
    art,
    scale,
    artLeft: art.length > 0 ? Math.floor((w - art[0]!.length) / 2) : 0,
    artTop: top,
    wordRow,
    taglineRow: wordRow + 2,
    bottomRow,
  };
}

/** The halo's ellipse, in cell coordinates where a row's centre is its index. */
interface HaloShape {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** How far the right end rises above the left, halved. */
  tilt: number;
}

function haloShape(
  artLeft: number,
  artTop: number,
  artWidth: number,
  artHeight: number,
  scale: 1 | 2,
): HaloShape {
  return {
    cx: artLeft + artWidth / 2 - 0.5,
    cy: artTop + (artHeight - 1) * 0.48,
    rx: artWidth / 2 + 2.5 * scale,
    ry: 1.25 * scale,
    tilt: 1.8 * scale,
  };
}

/** A point on the halo at angle θ. θ = 0 is the right end, and sin θ > 0 is the near arc. */
function haloPoint(shape: HaloShape, theta: number): { x: number; y: number } {
  return {
    x: shape.cx + shape.rx * Math.cos(theta),
    y: shape.cy + shape.ry * Math.sin(theta) - shape.tilt * Math.cos(theta),
  };
}

interface HaloCell {
  x: number;
  y: number;
  theta: number;
  glyph: string;
  front: boolean;
}

/**
 * Traced at half-row resolution: the upper half of a cell draws `-`, the lower `_`, so the slanted
 * ring steps smoothly. The ends, where it turns, are `(` and `)`.
 */
function haloCells(shape: HaloShape): HaloCell[] {
  const samples = Math.max(360, Math.ceil(TAU * shape.rx * 4));
  const cells = new Map<string, HaloCell>();
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * TAU;
    const { x, y } = haloPoint(shape, theta);
    const column = Math.round(x);
    const half = Math.round(y * 2);
    const row = Math.floor(half / 2);
    const cos = Math.cos(theta);
    const glyph = Math.abs(cos) > 0.985 ? (cos > 0 ? ")" : "(") : half % 2 === 0 ? "-" : "_";
    const front = Math.sin(theta) > 0;
    const key = `${column},${row}`;
    const seen = cells.get(key);
    // Where the arcs meet in one cell, the near one wins: it is in front.
    if (seen && (seen.front || !front)) continue;
    cells.set(key, { x: column, y: row, theta, glyph, front });
  }
  return [...cells.values()];
}

/** Where the drawing light is, as an angle, or null when it is not out. */
function lightAngle(elapsed: number): number | null {
  const p = (elapsed - HALO_START_MS) / HALO_DRAW_MS;
  if (p < 0 || p > 1) return null;
  // From the left end (π) along the near arc to the right end (0), then round the back.
  return Math.PI - TAU * p;
}

function pulseAt(elapsed: number): number {
  const since = elapsed - PULSE_START_MS;
  return since >= 0 && since <= PULSE_MS ? Math.sin((since / PULSE_MS) * Math.PI) : 0;
}

function haloLight(cell: HaloCell, elapsed: number): { level: number; behind: number | null } {
  if (elapsed < HALO_START_MS) return { level: 0, behind: null };
  // The resting ring: brightest on the right, by the green stroke, and on the near arc.
  const side = (Math.cos(cell.theta) + 1) / 2;
  const rest = 0.22 + 0.38 * side + (cell.front ? 0.14 : 0);
  const light = lightAngle(elapsed);
  if (light !== null) {
    const behind = wrap(cell.theta - light);
    const travelled = Math.PI - light;
    if (behind > travelled) return { level: 0, behind: null };
    const comet = Math.max(0, 1 - behind / TAIL) ** 2;
    return { level: Math.max(rest * 0.85, comet), behind };
  }
  const pulse = pulseAt(elapsed);
  let glint = 0;
  if (elapsed >= GLINT_START_MS && elapsed < SPLASH_STILL_MS) {
    const head = Math.PI - TAU * ((elapsed - GLINT_START_MS) / GLINT_LAP_MS);
    const fade = clamp01((SPLASH_STILL_MS - elapsed) / GLINT_FADE_MS);
    glint = 0.55 * fade * Math.max(0, 1 - wrap(cell.theta - head) / GLINT_TAIL) ** 2;
  }
  return { level: clamp01(rest + 0.45 * pulse + glint), behind: null };
}

function haloColor(level: number): Rgb {
  return level < 0.6 ? mix(TRAIL, ACCENT, level / 0.6) : mix(ACCENT, GLOW, (level - 0.6) / 0.4);
}

/** One frame: exactly `rows` rows of exactly `columns` cells. */
export function renderSplashFrame(
  columns: number,
  rows: number,
  elapsedMs: number,
  text: SplashText,
): SplashFrame {
  const w = Math.max(1, Math.floor(columns));
  const h = Math.max(1, Math.floor(rows));
  const elapsed = Math.max(0, Math.min(SPLASH_STILL_MS, elapsedMs));
  const frame: SplashFrame = Array.from({ length: h }, () => Array.from({ length: w }, () => null));
  const put = (x: number, y: number, char: string, color: Rgb, bold = false): void => {
    if (y < 0 || y >= h || x < 0 || x >= w) return;
    frame[y]![x] = { char, color: toHex(color), bold };
  };

  const { art, scale, artLeft, artTop, wordRow, taglineRow, bottomRow } = layout(w, h);
  const artWidth = art.length > 0 ? art[0]!.length : 0;
  const artHeight = art.length;
  const stagger = GATHER_MS - FLIGHT_MS;

  const shape = art.length > 0 ? haloShape(artLeft, artTop, artWidth, artHeight, scale) : null;
  const ring = shape && elapsed >= HALO_START_MS ? haloCells(shape) : [];
  const lit = ring
    .map((cell) => ({ cell, ...haloLight(cell, elapsed) }))
    .filter((c) => c.level > 0.04);
  // The cell the light is on gets a star, so the eye can follow it round.
  let headCell: HaloCell | null = null;
  let nearest = 0.2;
  for (const { cell, behind } of lit) {
    if (behind !== null && behind < nearest) {
      nearest = behind;
      headCell = cell;
    }
  }
  const light = lightAngle(elapsed);
  const head = shape && light !== null ? haloPoint(shape, light) : null;

  const drawRing = (front: boolean): void => {
    for (const { cell, level } of lit) {
      if (cell.front !== front) continue;
      const isHead = cell === headCell;
      put(cell.x, cell.y, isHead ? "*" : cell.glyph, isHead ? GLOW : haloColor(level));
    }
  };

  // The far half of the ring sits behind everything.
  drawRing(false);

  // Each cell of the mark starts as a speck somewhere on screen and eases home, staggered along
  // the diagonal. Landed cells draw after the specks in flight, so a speck never covers one.
  const landed: (() => void)[] = [];
  art.forEach((line, row) => {
    let column = 0;
    for (const char of line) {
      const col = column++;
      const glyph = GLYPHS[char];
      const shades = SHADES[char];
      if (!glyph || !shades) continue;
      const homeX = artLeft + col;
      const homeY = artTop + row;
      const delay = revealOrder(col, row, artWidth, artHeight) * stagger;
      const t = clamp01((elapsed - delay) / FLIGHT_MS);
      if (t < 1) {
        const startX = Math.floor(hash(col, row, 1) * w);
        const startY = Math.floor(hash(col, row, 2) * Math.max(1, bottomRow));
        const e = easeOutCubic(t);
        const x = Math.round(startX + (homeX - startX) * e);
        const y = Math.round(startY + (homeY - startY) * e);
        const appear = clamp01(elapsed / DUST_FADE_MS) * (0.35 + 0.65 * hash(col, row, 3));
        const color = t > 0 ? mix(TRAIL, ACCENT, e) : mix(DEEP, TRAIL, appear);
        put(x, y, t > 0.8 ? "+" : ".", color);
        continue;
      }
      const base = mix(shades[0], shades[1], artHeight > 1 ? row / (artHeight - 1) : 0);
      const flash = clamp01(1 - (elapsed - (delay + FLIGHT_MS)) / FLASH_MS);
      let spill = 0;
      if (head) {
        const distance = Math.hypot(homeX - head.x, (homeY - head.y) * 2);
        spill = 0.6 * Math.max(0, 1 - distance / (SPILL_RADIUS * scale));
      }
      const glowAmount = Math.max(flash, spill);
      const color =
        glowAmount > 0
          ? mix(base, flash >= spill ? GLOW : mix(ACCENT, GLOW, 0.5), glowAmount)
          : base;
      landed.push(() => put(homeX, homeY, glyph, color));
    }
  });
  for (const draw of landed) draw();

  // The near half crosses the front of the letter: that is what makes the halo read as going
  // around the N rather than lying behind it.
  drawRing(true);

  // The wordmark decodes letter by letter, white for a beat as each lands.
  if (wordRow < bottomRow) {
    const left = Math.floor((w - WORDMARK.length) / 2);
    for (let i = 0; i < WORDMARK.length; i++) {
      const start = WORD_START_MS + i * WORD_STEP_MS;
      if (elapsed < start) continue;
      const settledColor = i < WORD_NUSA.length ? SILVER : ACCENT;
      const since = elapsed - start;
      if (since < WORD_SCRAMBLE_MS) {
        const noise = SCRAMBLE[Math.floor(hash(i, Math.floor(since / 45), 7) * SCRAMBLE.length)]!;
        put(left + i, wordRow, noise, mix(TRAIL, ACCENT, since / WORD_SCRAMBLE_MS));
        continue;
      }
      const cool = clamp01((since - WORD_SCRAMBLE_MS) / 180);
      put(left + i, wordRow, WORDMARK[i]!, mix(GLOW, settledColor, cool), true);
    }
  }

  const tagline = text.tagline;
  const taglineStart = Math.max(TAGLINE_START_MS, text.taglineStartMs ?? TAGLINE_START_MS);
  if (
    tagline !== null &&
    taglineRow < bottomRow &&
    elapsedMs >= taglineStart &&
    tagline.length + 2 <= w
  ) {
    const color = mix(DEEP, FAINT, (elapsedMs - taglineStart) / TAGLINE_FADE_MS);
    const left = Math.floor((w - tagline.length) / 2);
    for (let i = 0; i < tagline.length; i++) {
      if (tagline[i] !== " ") put(left + i, taglineRow, tagline[i]!, color);
    }
  }

  return frame;
}

/** The frame as plain text, one line per row. */
export function splashFrameText(frame: SplashFrame): string {
  return frame.map((row) => row.map((cell) => cell?.char ?? " ").join("")).join("\n");
}
