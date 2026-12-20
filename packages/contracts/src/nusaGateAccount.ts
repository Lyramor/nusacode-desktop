import * as Schema from "effect/Schema";
import { IsoDateTime } from "./baseSchemas.ts";

/**
 * The NusaGate account NusaCode bills, read by the server so the app can show it before the
 * first prompt: the wallet balance from NusaGate, and spending from the engine's own usage log.
 * The API key stays on the server; none of this carries it.
 */
export const NusaGateAccountInput = Schema.Struct({});
export type NusaGateAccountInput = typeof NusaGateAccountInput.Type;

// A monthly NusaGate Pass: its own quota, spent before the wallet. NusaGate names no plan.
export const NusaGatePass = Schema.Struct({
  totalIdr: Schema.Number,
  remainingIdr: Schema.Number,
  endsAt: IsoDateTime,
});
export type NusaGatePass = typeof NusaGatePass.Type;

export const NusaGateBalanceReading = Schema.Union([
  Schema.TaggedStruct("ok", {
    balanceIdr: Schema.Number,
    pass: Schema.NullOr(NusaGatePass),
    fetchedAt: IsoDateTime,
  }),
  // No key where the engine looks for one, so it is not signed in either.
  Schema.TaggedStruct("no-key", {}),
  // NusaGate refused the key (401 or 403).
  Schema.TaggedStruct("rejected", {}),
  // NusaGate or the network did not answer in time, or answered something else.
  Schema.TaggedStruct("unreachable", {}),
]);
export type NusaGateBalanceReading = typeof NusaGateBalanceReading.Type;

export const NusaGateUsageTotal = Schema.Struct({
  requests: Schema.Number,
  costIdr: Schema.Number,
  inputTokens: Schema.Number,
  cachedTokens: Schema.Number,
  outputTokens: Schema.Number,
  // Responses from a model with no price, whose cost is not in `costIdr`.
  unpriced: Schema.Number,
});
export type NusaGateUsageTotal = typeof NusaGateUsageTotal.Type;

export const NusaGateModelUsage = Schema.Struct({
  // `provider/model`, as the engine logs it.
  model: Schema.String,
  total: NusaGateUsageTotal,
});
export type NusaGateModelUsage = typeof NusaGateModelUsage.Type;

export const NusaGateDailyCost = Schema.Struct({
  // The server's local day, `YYYY-MM-DD`.
  date: Schema.String,
  costIdr: Schema.Number,
});
export type NusaGateDailyCost = typeof NusaGateDailyCost.Type;

export const NusaGateUsage = Schema.Struct({
  // Whether the log holds anything at all, so "nothing this month" and "never used" differ.
  recorded: Schema.Boolean,
  today: NusaGateUsageTotal,
  last7Days: NusaGateUsageTotal,
  thisMonth: NusaGateUsageTotal,
  // This month, the most expensive first.
  models: Schema.Array(NusaGateModelUsage),
  // The last 7 days, oldest first, today last, empty days included.
  days: Schema.Array(NusaGateDailyCost),
});
export type NusaGateUsage = typeof NusaGateUsage.Type;

export const NusaGateAccountResult = Schema.Struct({
  balance: NusaGateBalanceReading,
  usage: NusaGateUsage,
});
export type NusaGateAccountResult = typeof NusaGateAccountResult.Type;
