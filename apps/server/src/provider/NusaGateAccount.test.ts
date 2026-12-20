import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import {
  BUNDLED_AGENT_INSTANCE_ID,
  ProviderDriverKind,
  SecretProviderId,
  type NusaGateAccountResult,
} from "@t3tools/contracts";
import * as SecretResolver from "@t3tools/secret-provider-core/server/SecretResolver";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import * as TestClock from "effect/testing/TestClock";

import * as Settings from "../serverSettings.ts";
import * as NusaGateAccount from "./NusaGateAccount.ts";

interface Seen {
  url?: string;
  authorization?: string;
}

const fakeHttp = (seen: Seen, answer: () => Response | "fail") =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      seen.url = request.url;
      const authorization = request.headers.authorization;
      if (authorization !== undefined) seen.authorization = authorization;
      const response = answer();
      return response === "fail"
        ? Effect.fail(
            new HttpClientError.HttpClientError({
              reason: new HttpClientError.TransportError({ request, description: "offline" }),
            }),
          )
        : Effect.succeed(HttpClientResponse.fromWeb(request, response));
    }),
  );

const fakeSecrets = Layer.succeed(
  SecretResolver.SecretResolver,
  SecretResolver.SecretResolver.of({
    read: (references) =>
      Effect.succeed(
        references.map((reference) =>
          reference.reference === "nusagate-key" ? "ngk_from_vault" : undefined,
        ),
      ),
    invalidate: () => Effect.void,
    label: (provider) => Effect.succeed(provider),
  }),
);

const read = (options: {
  readonly home: string;
  readonly environment?: NodeJS.ProcessEnv;
  readonly settings?: Parameters<typeof Settings.ServerSettingsService.layerTest>[0];
  readonly seen?: Seen;
  readonly answer?: () => Response | "fail";
}) =>
  Effect.gen(function* () {
    const service = yield* NusaGateAccount.NusaGateAccount;
    return yield* service.read;
  }).pipe(
    Effect.provide(
      NusaGateAccount.layer.pipe(
        Layer.provide(Settings.ServerSettingsService.layerTest(options.settings ?? {})),
        Layer.provide(fakeSecrets),
        Layer.provide(
          fakeHttp(options.seen ?? {}, options.answer ?? (() => Response.json({ balance: 0 }))),
        ),
      ),
    ),
    Effect.provideService(HostProcess.HomeDirectory, options.home),
    Effect.provideService(HostProcess.Environment, options.environment ?? {}),
  );

const writeFile = Effect.fn("writeFile")(function* (root: string, relative: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(root, relative);
  yield* fileSystem.makeDirectory(path.dirname(target), { recursive: true });
  yield* fileSystem.writeFileString(target, text);
});

const tempHome = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  return yield* fileSystem.makeTempDirectoryScoped({ prefix: "nusagate-account-" });
});

// Local times, so the days line up in whatever zone the test runs.
const local = (month: number, day: number, hour: number) =>
  DateTime.makeZonedUnsafe(
    { year: 2026, month, day, hour },
    { timeZone: DateTime.zoneMakeLocal(), adjustForTimeZone: true },
  );
const at = (day: number, hour = 10) => DateTime.formatIso(local(12, day, hour));
const setNow = (day: number, hour: number) =>
  TestClock.setTime(DateTime.toEpochMillis(local(12, day, hour)));
const line = (record: Record<string, unknown>) => `${JSON.stringify(record)}\n`;

it.layer(NodeServices.layer)("NusaGateAccount", (it) => {
  describe("balance", () => {
    it.effect("reads the key the engine would use and returns the balance with its Pass", () =>
      Effect.gen(function* () {
        const home = yield* tempHome;
        // auth.json wins over the environment, as in the engine.
        yield* writeFile(
          home,
          ".nusacode/auth.json",
          JSON.stringify({ nusagate: { type: "api_key", key: "ngk_saved" } }),
        );
        yield* TestClock.setTime(Date.parse("2026-12-20T03:00:00.000Z"));
        const seen: Seen = {};
        const result = yield* read({
          home,
          environment: { NUSAGATE_API_KEY: "ngk_env" },
          seen,
          answer: () =>
            Response.json({
              balance: 10_900,
              currency: "IDR",
              pass: {
                plan: "month",
                endsAt: "2026-12-27T09:39:21.654Z",
                valueTotalIdr: 500_000,
                valueUsedIdr: 294_000,
                valueRemainingIdr: 206_000,
              },
            }),
        });
        expect(seen).toEqual({
          url: "https://api.nusagate.com/v1/balance",
          authorization: "Bearer ngk_saved",
        });
        expect(result.balance).toEqual({
          _tag: "ok",
          balanceIdr: 10_900,
          pass: { totalIdr: 500_000, remainingIdr: 206_000, endsAt: "2026-12-27T09:39:21.654Z" },
          fetchedAt: "2026-12-20T03:00:00.000Z",
        });
        // The key never leaves the server.
        expect(JSON.stringify(result)).not.toContain("ngk_");
      }),
    );

    it.effect(
      "uses the instance's key and home before the server's, and reads a stored secret",
      () =>
        Effect.gen(function* () {
          const home = yield* tempHome;
          const seen: Seen = {};
          const result = yield* read({
            home,
            environment: {
              NUSAGATE_API_KEY: "ngk_env",
              NUSAGATE_BALANCE_URL: "http://127.0.0.1:9/balance",
            },
            settings: {
              providerInstances: {
                [BUNDLED_AGENT_INSTANCE_ID]: {
                  driver: ProviderDriverKind.make("acpRegistry"),
                  environment: [
                    { name: "NUSACODE_HOME", value: `${home}/custom`, sensitive: false },
                    {
                      name: "NUSAGATE_API_KEY",
                      value: {
                        provider: SecretProviderId.make("vault"),
                        reference: "nusagate-key",
                      },
                      sensitive: true,
                    },
                  ],
                },
              },
            },
            seen,
            answer: () => Response.json({ balance: 5 }),
          });
          expect(seen).toEqual({
            url: "http://127.0.0.1:9/balance",
            authorization: "Bearer ngk_from_vault",
          });
          expect(result.balance).toMatchObject({ _tag: "ok", balanceIdr: 5, pass: null });
        }),
    );

    it.effect("tells no key, a refused key and an unreachable NusaGate apart", () =>
      Effect.gen(function* () {
        const home = yield* tempHome;
        const environment = { NUSAGATE_API_KEY: "ngk_env" };
        const tag = (result: NusaGateAccountResult) => result.balance._tag;
        expect(tag(yield* read({ home }))).toBe("no-key");
        expect(
          tag(
            yield* read({ home, environment, answer: () => new Response(null, { status: 401 }) }),
          ),
        ).toBe("rejected");
        expect(
          tag(
            yield* read({ home, environment, answer: () => new Response(null, { status: 502 }) }),
          ),
        ).toBe("unreachable");
        expect(tag(yield* read({ home, environment, answer: () => "fail" }))).toBe("unreachable");
        expect(tag(yield* read({ home, environment, answer: () => Response.json({}) }))).toBe(
          "unreachable",
        );
      }),
    );
  });

  describe("usage", () => {
    it.effect("sums today, the last 7 days and this month from the engine's log", () =>
      Effect.gen(function* () {
        const home = yield* tempHome;
        yield* writeFile(
          home,
          ".nusacode/usage.jsonl",
          [
            // Last month: counted nowhere.
            line({
              t: DateTime.formatIso(local(11, 30, 12)),
              model: "nusagate/a",
              cost: 999,
              fresh: 1,
              cached: 0,
              output: 1,
            }),
            // A compacted day earlier this month, outside the 7 days.
            line({
              t: at(2, 12),
              model: "nusagate/kimi-k3",
              cost: 300,
              fresh: 100,
              cached: 50,
              output: 20,
              n: 3,
              nu: 1,
            }),
            line({
              t: at(15),
              model: "nusagate/gpt-6-luna",
              cost: 40,
              fresh: 10,
              cached: 5,
              output: 2,
              sub: true,
            }),
            "not json\n",
            line({
              t: at(20, 9),
              model: "nusagate/gpt-6-luna",
              cost: 60,
              fresh: 20,
              cached: 0,
              output: 4,
            }),
            line({
              t: at(20, 9),
              model: "nusagate/unknown",
              cost: 0,
              fresh: 5,
              cached: 0,
              output: 1,
              unpriced: true,
            }),
          ].join(""),
        );
        yield* setNow(20, 18);
        const { usage, balance } = yield* read({ home });
        expect(balance._tag).toBe("no-key");
        expect(usage.recorded).toBe(true);
        expect(usage.today).toEqual({
          requests: 2,
          costIdr: 60,
          inputTokens: 25,
          cachedTokens: 0,
          outputTokens: 5,
          unpriced: 1,
        });
        expect(usage.last7Days).toMatchObject({ requests: 3, costIdr: 100 });
        expect(usage.thisMonth).toMatchObject({ requests: 6, costIdr: 400, unpriced: 2 });
        expect(
          usage.models.map(({ model, total }) => [model, total.costIdr, total.requests]),
        ).toEqual([
          ["nusagate/kimi-k3", 300, 3],
          ["nusagate/gpt-6-luna", 100, 2],
          ["nusagate/unknown", 0, 1],
        ]);
        expect(usage.days).toEqual([
          { date: "2026-12-14", costIdr: 0 },
          { date: "2026-12-15", costIdr: 40 },
          { date: "2026-12-16", costIdr: 0 },
          { date: "2026-12-17", costIdr: 0 },
          { date: "2026-12-18", costIdr: 0 },
          { date: "2026-12-19", costIdr: 0 },
          { date: "2026-12-20", costIdr: 60 },
        ]);
      }),
    );

    it.effect("reports an empty history when there is no log yet", () =>
      Effect.gen(function* () {
        const home = yield* tempHome;
        yield* setNow(20, 18);
        const { usage } = yield* read({ home });
        expect(usage.recorded).toBe(false);
        expect(usage.thisMonth.requests).toBe(0);
        expect(usage.models).toEqual([]);
        expect(usage.days).toHaveLength(7);
      }),
    );
  });
});
