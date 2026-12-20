import { describe, expect, it } from "vite-plus/test";

import { newerBalance } from "./nusaGateBalanceStore";

const report = (amount: number, reportedAt: string) => ({
  balance: { amount, currency: "IDR" },
  reportedAt,
});

describe("newerBalance", () => {
  it("keeps the newest report when an older thread is opened later", () => {
    const latest = report(9868, "2026-12-20T10:00:00.000Z");
    expect(newerBalance(null, latest)).toBe(latest);
    expect(newerBalance(latest, report(12000, "2026-12-19T10:00:00.000Z"))).toBeNull();
    expect(newerBalance(latest, report(9868, "2026-12-20T10:00:00.000Z"))).toBeNull();
    const next = report(9854, "2026-12-20T10:05:00.000Z");
    expect(newerBalance(latest, next)).toBe(next);
  });
});
