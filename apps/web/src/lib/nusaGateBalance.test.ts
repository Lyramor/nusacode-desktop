import { describe, expect, it } from "vite-plus/test";

import { nextNusaGateBalance, shownNusaGateBalance } from "./nusaGateBalance";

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

describe("shownNusaGateBalance", () => {
  const fetched = (balanceIdr: number, fetchedAt: string) =>
    ({ _tag: "ok", balanceIdr, pass: null, fetchedAt }) as const;

  it("takes the server's reading when it is newer than the last prompt's", () => {
    expect(shownNusaGateBalance(kept, fetched(9800, "2026-12-20T10:01:00.000Z"))).toEqual({
      amount: 9800,
      currency: "IDR",
      observedAt: "2026-12-20T10:01:00.000Z",
    });
  });

  it("keeps a prompt's balance reported after the server read", () => {
    expect(shownNusaGateBalance(kept, fetched(12000, "2026-12-20T09:00:00.000Z"))).toBe(kept);
  });

  it("keeps the last balance while NusaGate is unreachable or still loading", () => {
    expect(shownNusaGateBalance(kept, { _tag: "unreachable" })).toBe(kept);
    expect(shownNusaGateBalance(kept, null)).toBe(kept);
  });

  it("shows none signed out or with a refused key", () => {
    expect(shownNusaGateBalance(kept, { _tag: "no-key" })).toBeNull();
    expect(shownNusaGateBalance(kept, { _tag: "rejected" })).toBeNull();
  });
});
