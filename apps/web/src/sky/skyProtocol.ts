export interface SkyLook {
  readonly scene: "horizon" | "streaks";
  readonly style: "smooth" | "dither" | "halftone";
  readonly dark: boolean;
  /** The surface under the sky, 0..1 per channel. */
  readonly ground: readonly [number, number, number];
  /** Radians from NusaGate's green to the theme's accent. */
  readonly turn: number;
  /** Height of the planet's crest, and how far it sinks to the edges, in canvas heights. */
  readonly horizon: number;
  readonly sag: number;
  /** How bright the whole sky is, and how much of that the aurora gets, 0..1. */
  readonly glow: number;
  readonly aurora: number;
  /** How high above the horizon light may stand, in canvas heights. */
  readonly reach: number;
  /** How much the light dims behind the reading column, 0..1. */
  readonly calm: number;
}

export interface SkySize {
  /** Canvas pixels. */
  readonly width: number;
  readonly height: number;
  /** Canvas pixels per dither cell. */
  readonly cell: number;
}

/** out: a crest leaves the point. in: a ring closes on it. dip: the light sinks and recovers. */
export type SkyWave = "out" | "in" | "dip";

export type SkyRequest =
  | {
      readonly type: "splash";
      readonly canvas: OffscreenCanvas;
      readonly look: SkyLook;
      readonly size: SkySize;
      /** Where the splash opens from, 0..1 from the top left. */
      readonly origin: readonly [number, number];
    }
  | { readonly type: "open" }
  | {
      readonly type: "field";
      readonly id: number;
      readonly canvas: OffscreenCanvas;
      readonly look: SkyLook;
      readonly size: SkySize;
      /** Reduced motion: one settled frame, then nothing until the look or size changes. */
      readonly still: boolean;
    }
  | { readonly type: "look"; readonly id: number; readonly look: SkyLook }
  | { readonly type: "size"; readonly id: number; readonly size: SkySize }
  | {
      readonly type: "wave";
      readonly id: number;
      readonly wave: SkyWave;
      /** 0..1 from the top left of the field. */
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "drop"; readonly id: number };

/** The splash has drawn its first frame, so its canvas can replace the plain backdrop. */
export type SkyReply = { readonly type: "splash-drawn" };

/** How long the crest takes from the mark to past the far corner. */
export const OPEN_MS = 820;
