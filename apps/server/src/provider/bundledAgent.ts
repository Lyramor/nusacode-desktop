import {
  BUNDLED_AGENT_DISPLAY_NAME,
  BUNDLED_AGENT_INSTANCE_ID,
  ProviderDriverKind,
  type ProviderInstanceConfig,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";
import * as Settings from "../serverSettings.ts";

/** A NusaCode checkout or its `bin/nusacode.js`, for running a local engine. */
export const ENGINE_OVERRIDE_ENV = "NUSACODE_DESKTOP_ENGINE";
/** Set by the packaged desktop app to the engine it ships under its resources. */
export const BUNDLED_ENGINE_ENV = "NUSACODE_DESKTOP_BUNDLED_ENGINE";
// Only used when running from source, so a dev checkout works without any setup.
const DEV_ENGINE_PATH =
  "/Users/lyramor/Developer/nusacode/.claude/worktrees/agent-a7e707096cd72dead/bin/nusacode.js";

export type EngineSource = "override" | "bundled" | "dev";

export const resolveEnginePath = (
  environment: NodeJS.ProcessEnv,
  path: Path.Path,
): { readonly enginePath: string; readonly source: EngineSource } => {
  const override = environment[ENGINE_OVERRIDE_ENV]?.trim();
  if (override) {
    return {
      enginePath: override.endsWith(".js") ? override : path.join(override, "bin", "nusacode.js"),
      source: "override",
    };
  }
  const bundled = environment[BUNDLED_ENGINE_ENV]?.trim();
  if (bundled) return { enginePath: bundled, source: "bundled" };
  return { enginePath: DEV_ENGINE_PATH, source: "dev" };
};

/**
 * Keeps the NusaCode instance in settings so a fresh install has its one agent without anyone
 * editing settings.json. It runs the engine with the server's own Node (Electron's, under
 * ELECTRON_RUN_AS_NODE, which the desktop already sets for the server and children inherit).
 */
export const seedBundledAgentInstance = Effect.fn("BundledAgent.seedInstance")(function* () {
  // The desktop app and dev servers get it; test servers and a bare `t3` server do not.
  const config = yield* ServerConfig.ServerConfig;
  if (config.mode !== "desktop" && config.devUrl === undefined) return;
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;
  const { enginePath, source } = resolveEnginePath(yield* HostProcess.Environment, path);
  const commandPath = yield* HostProcess.ExecutablePath;
  let commandArgs = [enginePath, "acp"];
  if (!(yield* fileSystem.exists(enginePath))) {
    const message =
      source === "bundled"
        ? `The NusaCode engine is missing from this app (${enginePath}). Reinstall NusaCode, or set ${ENGINE_OVERRIDE_ENV} to a NusaCode checkout.`
        : `NusaCode engine not found at ${enginePath}. Set ${ENGINE_OVERRIDE_ENV} to a NusaCode checkout or its bin/nusacode.js.`;
    yield* Effect.logError(message);
    // NusaCode still shows up, and its status reads this line instead of Node's module stack.
    commandArgs = ["-e", "console.error(process.argv[1]);process.exit(1)", message];
  }
  const serverSettings = yield* Settings.ServerSettingsService;
  const existing = (yield* serverSettings.getSettings).providerInstances[BUNDLED_AGENT_INSTANCE_ID];
  const existingConfig = existing?.config as Record<string, unknown> | undefined;
  const existingArgs = existingConfig?.commandArgs as ReadonlyArray<unknown> | undefined;
  // Rewritten only when stale: the app, its Node and a dev checkout can all move.
  if (
    existing?.driver === "acpRegistry" &&
    existingConfig?.source === "local" &&
    existingConfig.commandPath === commandPath &&
    existingArgs?.length === commandArgs.length &&
    existingArgs.every((arg, index) => arg === commandArgs[index])
  ) {
    return;
  }
  // Keeps user edits such as an API key in the instance's environment.
  const instance: ProviderInstanceConfig = {
    displayName: BUNDLED_AGENT_DISPLAY_NAME,
    ...existing,
    driver: ProviderDriverKind.make("acpRegistry"),
    config: { ...existingConfig, source: "local", commandPath, commandArgs },
  };
  yield* serverSettings.updateProviderInstance({
    operation: "upsert",
    instanceId: BUNDLED_AGENT_INSTANCE_ID,
    instance,
  });
});
