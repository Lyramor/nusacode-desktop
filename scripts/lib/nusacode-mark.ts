// The NusaCode mark (shared with NusaGate): an N made of a silver arch and a green stem, with a
// tilted halo ring. Drawn on a 1024 canvas; every brand PNG and ICO is rasterized from this.

export interface MarkOptions {
  /** Width and height attributes of the root svg. */
  readonly size?: number;
  readonly background?: string;
  /** Corner radius of the background tile, in canvas units. */
  readonly radius?: number;
  /** Gap between the canvas edge and the background tile, in canvas units. */
  readonly inset?: number;
  readonly markScale?: number;
  readonly ringWidth?: number;
}

const HALO = { cx: 512, cy: 548, rx: 420, ry: 96, rotation: -13 } as const;

const haloPoint = (t: number) => {
  const a = (HALO.rotation * Math.PI) / 180;
  const x = HALO.cx + HALO.rx * Math.cos(t) * Math.cos(a) - HALO.ry * Math.sin(t) * Math.sin(a);
  const y = HALO.cy + HALO.rx * Math.cos(t) * Math.sin(a) + HALO.ry * Math.sin(t) * Math.cos(a);
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
};

// Arc along the halo from angle `from` to `to`, drawn counterclockwise on screen so it stays on
// the front (lower) half of the ring, in front of the letter.
const haloArc = (from: number, to: number) =>
  `M${haloPoint(from)} A${HALO.rx} ${HALO.ry} ${HALO.rotation} 0 0 ${haloPoint(to)}`;

export function markSvg({
  size = 1024,
  background,
  radius = 0,
  inset = 0,
  markScale = 1,
  ringWidth = 26,
}: MarkOptions = {}): string {
  const offset = 512 - 512 * markScale;
  const mark = `
  <g transform="translate(${offset} ${offset}) scale(${markScale})">
    <ellipse cx="${HALO.cx}" cy="${HALO.cy}" rx="${HALO.rx}" ry="${HALO.ry}" transform="rotate(${HALO.rotation} ${HALO.cx} ${HALO.cy})" fill="none" stroke="#1a7a55" stroke-width="${ringWidth}"/>
    <path d="M632 300 L676 250 H772 V770 H632 Z" fill="#2fbf7f"/>
    <path d="M632 300 L676 250 H772 L728 300 Z" fill="#4ed899"/>
    <path d="M252 770 V330 Q252 270 312 270 H372 Q404 270 424 298 L728 770 H592 L392 458 V770 Z" fill="#dfe8e3"/>
    <path d="${haloArc(Math.PI, 0)}" fill="none" stroke="#4ed899" stroke-width="${ringWidth}"/>
    <path d="${haloArc(0.95, 0.12)}" fill="none" stroke="#ecfff6" stroke-width="${ringWidth}"/>
  </g>`;
  const tile = background
    ? `<rect x="${inset}" y="${inset}" width="${1024 - inset * 2}" height="${1024 - inset * 2}" rx="${radius}" fill="${background}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${tile}${mark}</svg>`;
}
