import { describe, expect, it } from "vite-plus/test";

import {
  GATHER_MS,
  renderSplashFrame,
  SPLASH_MS,
  SPLASH_SETTLED_MS,
  SPLASH_STILL_MS,
  splashFrameText,
} from "./launchSplash.logic";

const TAGLINE = "A coding agent that shows what every prompt costs";
const text = (elapsed: number, columns = 100, rows = 32) =>
  splashFrameText(renderSplashFrame(columns, rows, elapsed, { tagline: TAGLINE }));
const count = (frame: string, chars: string) =>
  [...frame].filter((char) => chars.includes(char)).length;

describe("renderSplashFrame", () => {
  it("fills the requested grid exactly at every size", () => {
    for (const [columns, rows] of [
      [120, 40],
      [80, 24],
      [30, 10],
      [1, 1],
      [200, 4],
    ] as const) {
      for (const elapsed of [0, 600, 1_500, SPLASH_MS, SPLASH_STILL_MS * 2]) {
        const frame = renderSplashFrame(columns, rows, elapsed, { tagline: TAGLINE });
        expect(frame).toHaveLength(rows);
        for (const row of frame) expect(row).toHaveLength(columns);
      }
    }
  });

  it("gathers the specks into a whole letter before the halo appears", () => {
    expect(count(text(0), "#%|")).toBe(0);
    const whole = text(GATHER_MS);
    expect(count(whole, ".+")).toBe(0);
    expect(count(whole, "#%|")).toBeGreaterThan(count(text(800), "#%|"));
    expect(count(whole, "-_()*")).toBe(0);
  });

  it("reads NusaCode and the tagline once settled, and stops changing after the glint", () => {
    expect(text(1_500)).not.toContain("NusaCode");
    expect(text(SPLASH_SETTLED_MS)).toContain("NusaCode");
    expect(text(SPLASH_SETTLED_MS)).toContain(TAGLINE);
    expect(renderSplashFrame(100, 32, SPLASH_STILL_MS * 3, { tagline: TAGLINE })).toEqual(
      renderSplashFrame(100, 32, SPLASH_STILL_MS, { tagline: TAGLINE }),
    );
  });

  it("doubles the mark on a roomy grid and keeps only the words on a tiny one", () => {
    expect(text(SPLASH_MS, 110, 36)).toContain("####");
    const small = text(SPLASH_MS, 30, 10);
    expect(small).toContain("NusaCode");
    expect(count(small, "#%|-_()")).toBe(0);
  });
});
