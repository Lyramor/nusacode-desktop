import type {
  NusaGateAccountResult,
  NusaGateBalanceReading,
  NusaGateModelUsage,
  NusaGatePass,
  NusaGateUsage,
  NusaGateUsageTotal,
} from "@t3tools/contracts";
import { isSecretReference } from "@t3tools/contracts";
import * as SecretResolver from "@t3tools/secret-provider-core/server/SecretResolver";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { HttpClient, HttpClientRequest } from "effect/http";

import * as Settings from "../serverSettings.ts";
import { bundledAgentVariable, nusaCodeHome } from "./nusaCodeHome.ts";

// The engine's own names (pack/lib/credentials.ts, pack/lib/usage-log.ts), so the app reads the
// same key, endpoint and log the engine uses.
const API_KEY_ENV = "NUSAGATE_API_KEY";
const BALANCE_URL_ENV = "NUSAGATE_BALANCE_URL";
const BALANCE_URL = "https://api.nusagate.com/v1/balance";
const AUTH_FILE = "auth.json";
const AUTH_PROVIDER = "nusagate";
const USAGE_LOG = "usage.jsonl";
const FETCH_TIMEOUT = "5 seconds";

type Json = Record<string, unknown>;

const asRecord = (value: unknown): Json | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;

const finiteNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const nonEmpty = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/**
 * The key saved in the engine's auth.json, in either shape the engine writes: `api_key` from
 * `/setup` and `nusacode acp`, or `oauth` from pi's `/login`, which keeps the key as the token.
 */
function savedApiKey(authJson: string): string | null {
  try {
    const entry = asRecord(asRecord(JSON.parse(authJson))?.[AUTH_PROVIDER]);
    return nonEmpty(entry?.type === "oauth" ? entry.access : entry?.key);
  } catch {
    return null;
  }
}

/** `GET /v1/balance` as the engine reads it (parseBalance in pack/extensions/meter.ts). */
function parseBalance(
  body: unknown,
): { readonly balanceIdr: number; readonly pass: NusaGatePass | null } | null {
  const root = asRecord(body);
  const balanceIdr = finiteNumber(root?.balance);
  if (balanceIdr === null) return null;
  const pass = asRecord(root?.pass);
  const totalIdr = finiteNumber(pass?.valueTotalIdr);
  const remainingIdr = finiteNumber(pass?.valueRemainingIdr);
  const endsAt = pass?.endsAt;
  return {
    balanceIdr,
    pass:
      totalIdr !== null && remainingIdr !== null && typeof endsAt === "string"
        ? { totalIdr, remainingIdr, endsAt }
        : null,
  };
}

interface UsageRecord {
  readonly at: DateTime.Utc;
  readonly model: string;
  readonly cost: number;
  readonly fresh: number;
  readonly cached: number;
  readonly output: number;
  // A compacted line stands for `n` responses, `nu` of them without a price.
  readonly n: number;
  readonly unpriced: number;
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const positiveInt = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

// Same rules as the engine's parseRecord: a line that does not fit is skipped, not guessed at.
function parseUsageLine(line: string): UsageRecord | null {
  try {
    const row = asRecord(JSON.parse(line));
    if (row === null || typeof row.t !== "string" || typeof row.model !== "string") return null;
    const at = DateTime.make(row.t);
    if (Option.isNone(at)) return null;
    if (!isCount(row.cost) || !isCount(row.fresh) || !isCount(row.cached) || !isCount(row.output))
      return null;
    return {
      at: DateTime.toUtc(at.value),
      model: row.model,
      cost: row.cost,
      fresh: row.fresh,
      cached: row.cached,
      output: row.output,
      n: positiveInt(row.n) ?? 1,
      unpriced: positiveInt(row.nu) ?? (row.unpriced === true ? 1 : 0),
    };
  } catch {
    return null;
  }
}

const emptyTotal = (): { -readonly [K in keyof NusaGateUsageTotal]: number } => ({
  requests: 0,
  costIdr: 0,
  inputTokens: 0,
  cachedTokens: 0,
  outputTokens: 0,
  unpriced: 0,
});

function totalOf(records: ReadonlyArray<UsageRecord>): NusaGateUsageTotal {
  const total = emptyTotal();
  for (const record of records) {
    total.requests += record.n;
    total.costIdr += record.cost;
    total.inputTokens += record.fresh;
    total.cachedTokens += record.cached;
    total.outputTokens += record.output;
    total.unpriced += record.unpriced;
  }
  return total;
}

/**
 * Today, the last 7 days and this month from the engine's usage log, in the days of `now`'s
 * zone. The server passes its local zone, which is the engine's too: the engine runs here and
 * `/usage history` counts local days.
 */
function summarizeUsage(log: string, now: DateTime.Zoned): NusaGateUsage {
  // `YYYY-MM-DD` keys sort like the days they name, so periods are plain string comparisons.
  const dayOf = (at: DateTime.DateTime) => DateTime.formatIsoDate(DateTime.setZone(at, now.zone));
  const records = log.split("\n").flatMap((line) => {
    const record = line.trim() ? parseUsageLine(line) : null;
    return record ? [{ ...record, day: dayOf(record.at) }] : [];
  });
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: DateTime.formatIsoDate(DateTime.subtract(now, { days: 6 - index })),
    costIdr: 0,
  }));
  const today = DateTime.formatIsoDate(now);
  const weekStart = days[0]!.date;
  const monthStart = `${today.slice(0, 8)}01`;
  const since = (from: string) => records.filter((record) => record.day >= from);
  const thisMonth = since(monthStart);

  const byModel = new Map<string, UsageRecord[]>();
  for (const record of thisMonth) {
    byModel.set(record.model, [...(byModel.get(record.model) ?? []), record]);
  }
  const models: NusaGateModelUsage[] = [...byModel]
    .map(([model, rows]) => ({ model, total: totalOf(rows) }))
    .toSorted((a, b) => b.total.costIdr - a.total.costIdr || b.total.requests - a.total.requests);

  for (const record of since(weekStart)) {
    const row = days.find((day) => day.date === record.day);
    if (row) row.costIdr += record.cost;
  }

  return {
    recorded: records.length > 0,
    today: totalOf(since(today)),
    last7Days: totalOf(since(weekStart)),
    thisMonth: totalOf(thisMonth),
    models,
    days,
  };
}

export class NusaGateAccount extends Context.Service<
  NusaGateAccount,
  {
    /** The balance from NusaGate and the spending the engine logged. Never fails. */
    readonly read: Effect.Effect<NusaGateAccountResult>;
  }
>()("t3/provider/NusaGateAccount") {}

const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const serverSettings = yield* Settings.ServerSettingsService;
  const secrets = yield* SecretResolver.SecretResolver;
  const http = yield* HttpClient.HttpClient;

  const readText = (target: string) =>
    fileSystem.readFileString(target).pipe(Effect.orElseSucceed(() => ""));

  // An instance variable may name a secret instead of holding it; an unreadable one counts as unset.
  const instanceValue = Effect.fnUntraced(function* (
    value: ReturnType<typeof bundledAgentVariable>,
  ) {
    if (value === undefined) return null;
    if (!isSecretReference(value)) return nonEmpty(value);
    const [secret] = yield* secrets.read([value]);
    return nonEmpty(secret);
  });

  const fetchBalance = (url: string, key: string) =>
    http.execute(HttpClientRequest.get(url).pipe(HttpClientRequest.bearerToken(key))).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* (response) {
          // Only a refused key means signing in again; anything else is NusaGate having a moment.
          if (response.status === 401 || response.status === 403) {
            return { _tag: "rejected" } as const;
          }
          if (response.status < 200 || response.status >= 300) {
            return { _tag: "unreachable" } as const;
          }
          const parsed = parseBalance(yield* response.json);
          if (parsed === null) return { _tag: "unreachable" } as const;
          const fetchedAt = DateTime.formatIso(yield* DateTime.now);
          return { _tag: "ok", ...parsed, fetchedAt } as const;
        }),
      ),
      Effect.timeout(FETCH_TIMEOUT),
      Effect.orElseSucceed((): NusaGateBalanceReading => ({ _tag: "unreachable" })),
    );

  const read: NusaGateAccount["Service"]["read"] = Effect.gen(function* () {
    const userHome = yield* HostProcess.HomeDirectory;
    const environment = yield* HostProcess.Environment;
    const settings = yield* serverSettings.getSettings.pipe(Effect.orElseSucceed(() => null));
    const home = nusaCodeHome(settings, environment, userHome, path);

    // The engine prefers a key in auth.json and only then reads NUSAGATE_API_KEY, where the
    // instance's own variable wins over the server's (activeApiKey in pack/lib/credentials.ts).
    const key =
      savedApiKey(yield* readText(path.join(home, AUTH_FILE))) ??
      (yield* instanceValue(bundledAgentVariable(settings, API_KEY_ENV))) ??
      nonEmpty(environment[API_KEY_ENV]);
    const url =
      (yield* instanceValue(bundledAgentVariable(settings, BALANCE_URL_ENV))) ??
      nonEmpty(environment[BALANCE_URL_ENV]) ??
      BALANCE_URL;

    const [balance, log] = yield* Effect.all(
      [
        key === null
          ? Effect.succeed<NusaGateBalanceReading>({ _tag: "no-key" })
          : fetchBalance(url, key),
        readText(path.join(home, USAGE_LOG)),
      ],
      { concurrency: 2 },
    );
    const now = DateTime.setZone(yield* DateTime.now, DateTime.zoneMakeLocal());
    return { balance, usage: summarizeUsage(log, now) };
  }).pipe(Effect.withSpan("NusaGateAccount.read"));

  return NusaGateAccount.of({ read });
});

export const layer = Layer.effect(NusaGateAccount, make);
