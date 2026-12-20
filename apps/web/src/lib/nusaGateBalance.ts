import type {
  NusaGateBalanceReading,
  OrchestrationV2ProviderThread,
  ProviderCost,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import { useEffect } from "react";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";

/** Where "Top up" goes: the wallet page, the same one the engine's /topup links to. */
export const NUSAGATE_TOP_UP_URL = "https://nusagate.com/dashboard/wallet";
export const NUSAGATE_DASHBOARD_URL = "https://nusagate.com/dashboard";

/**
 * The NusaGate balance last seen, and when: from a thread's usage update
 * (`_meta.nusacode.balance`) or from the server asking NusaGate. Kept so the sidebar shows a
 * balance the moment the app opens, before the server answers.
 */
const NusaGateBalanceSnapshot = Schema.Struct({
  amount: Schema.Number,
  currency: Schema.String,
  observedAt: Schema.String,
});
export type NusaGateBalanceSnapshot = typeof NusaGateBalanceSnapshot.Type;

const STORAGE_KEY = "nusacode:nusagate-balance";
const StoredBalance = Schema.NullOr(NusaGateBalanceSnapshot);

/**
 * Keeps `balance` if it was reported after the one already kept. Opening an old thread shows an
 * old balance, and that must not replace a newer one.
 */
export function nextNusaGateBalance(
  current: NusaGateBalanceSnapshot | null,
  balance: ProviderCost,
  observedAt: string,
): NusaGateBalanceSnapshot | null {
  if (!Number.isFinite(balance.amount)) return current;
  if (current !== null && Date.parse(current.observedAt) >= Date.parse(observedAt)) return current;
  return { amount: balance.amount, currency: balance.currency, observedAt };
}

/**
 * The balance to show: the newer of the one kept here and the one the server just read. Signed
 * out or with a refused key there is none, whatever an older reading said.
 */
export function shownNusaGateBalance(
  kept: NusaGateBalanceSnapshot | null,
  reading: NusaGateBalanceReading | null,
): NusaGateBalanceSnapshot | null {
  if (reading === null || reading._tag === "unreachable") return kept;
  if (reading._tag !== "ok") return null;
  return nextNusaGateBalance(
    kept,
    { amount: reading.balanceIdr, currency: "IDR" },
    reading.fetchedAt,
  );
}

export function rememberNusaGateBalance(balance: ProviderCost, observedAt: string): void {
  const current = readLocalStorageValue(STORAGE_KEY, null, StoredBalance);
  const next = nextNusaGateBalance(current, balance, observedAt);
  if (next !== current) writeLocalStorageValue(STORAGE_KEY, next, null, StoredBalance);
}

/** Called by the thread view with its active provider thread, whose usage carries the balance. */
export function useRememberNusaGateBalance(
  providerThread: Pick<OrchestrationV2ProviderThread, "contextUsage" | "updatedAt"> | undefined,
): void {
  const balance = providerThread?.contextUsage?.balance;
  const amount = balance?.amount;
  const currency = balance?.currency;
  const observedAt = providerThread ? DateTime.formatIso(providerThread.updatedAt) : undefined;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- copies the thread's reported balance to localStorage so Settings and the sidebar can show it
  useEffect(() => {
    if (amount === undefined || currency === undefined || observedAt === undefined) return;
    rememberNusaGateBalance({ amount, currency }, observedAt);
  }, [amount, currency, observedAt]);
}

export function useNusaGateBalance(): NusaGateBalanceSnapshot | null {
  return useLocalStorage(STORAGE_KEY, null, StoredBalance)[0];
}

/** For sign-out: the next account's balance must not start from this one's. */
export function forgetNusaGateBalance(): void {
  writeLocalStorageValue(STORAGE_KEY, null, null, StoredBalance);
}
