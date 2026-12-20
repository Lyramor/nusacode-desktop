import { ProviderCost } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createMemoryStorage, resolveStorage } from "./lib/storage";

/** The NusaGate balance the agent reported last, with the time of the report it came in. */
export interface NusaGateBalance {
  readonly balance: ProviderCost;
  readonly reportedAt: string;
}

interface NusaGateBalanceState {
  latest: NusaGateBalance | null;
  record: (next: NusaGateBalance) => void;
}

const isProviderCost = Schema.is(ProviderCost);

// The engine sends the balance with each usage update of a thread, so any open thread can bring a
// newer one. An older report (another thread opened later) must not roll the shown balance back.
export function newerBalance(
  current: NusaGateBalance | null,
  next: NusaGateBalance,
): NusaGateBalance | null {
  if (current === null) return next;
  if (Date.parse(next.reportedAt) <= Date.parse(current.reportedAt)) return null;
  return next;
}

export const useNusaGateBalanceStore = create<NusaGateBalanceState>()(
  persist(
    (set) => ({
      latest: null,
      record: (next) =>
        set((state) => {
          const latest = newerBalance(state.latest, next);
          return latest === null ? state : { latest };
        }),
    }),
    {
      name: "nusacode:nusagate-balance:v1",
      storage: createJSONStorage(() => {
        try {
          return resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);
        } catch {
          return createMemoryStorage();
        }
      }),
      version: 1,
      partialize: ({ latest }) => ({ latest }),
      merge: (persisted, current) => {
        const latest = (persisted as Partial<NusaGateBalanceState> | null)?.latest;
        return latest &&
          isProviderCost(latest.balance) &&
          typeof latest.reportedAt === "string" &&
          !Number.isNaN(Date.parse(latest.reportedAt))
          ? { ...current, latest }
          : current;
      },
    },
  ),
);

/** NusaGate's wallet page, where the balance is topped up. The engine's own top-up link. */
export const NUSAGATE_WALLET_URL = "https://nusagate.com/dashboard/wallet";
