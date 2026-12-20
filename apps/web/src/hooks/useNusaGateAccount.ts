import type {
  EnvironmentId,
  NusaGateBalanceReading,
  NusaGatePass,
  NusaGateUsage,
} from "@t3tools/contracts";
import { useEffect } from "react";

import {
  type NusaGateBalanceSnapshot,
  rememberNusaGateBalance,
  shownNusaGateBalance,
  useNusaGateBalance,
} from "../lib/nusaGateBalance";
import { nusaGateAccountQuery } from "../state/nusaGateAccount";
import { useEnvironmentQuery } from "../state/query";
import { useLiveRefresh } from "./useLiveRefresh";

export type NusaGateAccountStatus = "loading" | NusaGateBalanceReading["_tag"];

export interface NusaGateAccountView {
  readonly status: NusaGateAccountStatus;
  /** The newest balance known, from NusaGate or from a prompt; null signed out or before any. */
  readonly balance: NusaGateBalanceSnapshot | null;
  readonly pass: NusaGatePass | null;
  /** Null until the server answers; the log is local, so it comes even when NusaGate does not. */
  readonly usage: NusaGateUsage | null;
  readonly refreshing: boolean;
  readonly refresh: () => void;
}

/**
 * The NusaGate account as soon as the app opens: read from the server on mount, again on focus
 * and every few minutes while someone is using the app, and merged with the balance the last
 * prompt reported, whichever is newer.
 */
export function useNusaGateAccount(environmentId: EnvironmentId | null): NusaGateAccountView {
  const query = useEnvironmentQuery(
    environmentId === null ? null : nusaGateAccountQuery({ environmentId, input: {} }),
  );
  useLiveRefresh(query.refresh, { enabled: environmentId !== null });
  const kept = useNusaGateBalance();
  const reading = query.data?.balance ?? null;
  const fetched = reading?._tag === "ok" ? reading : null;

  const fetchedIdr = fetched?.balanceIdr;
  const fetchedAt = fetched?.fetchedAt;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the fetched balance in localStorage so the next launch shows it before the server answers
  useEffect(() => {
    if (fetchedIdr === undefined || fetchedAt === undefined) return;
    rememberNusaGateBalance({ amount: fetchedIdr, currency: "IDR" }, fetchedAt);
  }, [fetchedIdr, fetchedAt]);

  return {
    status: reading?._tag ?? (query.error === null ? "loading" : "unreachable"),
    balance: shownNusaGateBalance(kept, reading),
    pass: fetched?.pass ?? null,
    usage: query.data?.usage ?? null,
    refreshing: query.isPending,
    refresh: query.refresh,
  };
}
