import { describe, expect, it } from "vite-plus/test";

import { nextNusaGateBalance } from "./nusaGateBalance";

const kept = { amount: 9868, currency: "IDR", observedAt: "2026-12-20T10:00:00.000Z" };

describe("nextNusaGateBalance", () => {
  it("keeps the first balance it sees", () => {
    expect(
      nextNusaGateBalance(null, { amount: 9868, currency: "IDR" }, "2026-12-20T10:00:00.000Z"),
    ).toEqual(kept);
  });

  it("takes a balance reported later", () => {
    expect(
      nextNusaGateBalance(kept, { amount: 9861, currency: "IDR" }, "2026-12-20T10:05:00.000Z"),
    ).toEqual({ amount: 9861, currency: "IDR", observedAt: "2026-12-20T10:05:00.000Z" });
  });

  it("ignores an older thread's balance", () => {
    expect(
      nextNusaGateBalance(kept, { amount: 12000, currency: "IDR" }, "2026-12-19T08:00:00.000Z"),
    ).toBe(kept);
  });
});
