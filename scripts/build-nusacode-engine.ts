#!/usr/bin/env node
// Builds the NusaCode engine archive that packaged desktop builds ship (see
// packages/shared/src/engineArchive.ts). NUSACODE_ENGINE_SOURCE (URL or path) and NUSACODE_ENGINE_REF
// pick the repo and ref. pi-tui carries prebuilds for every platform, so one archive serves all.

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { Command, Flag } from "effect/cli";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import {
  ENGINE_ARCHIVE_NAME,
  ENGINE_MANIFEST_NAME,
  type EngineManifest,
  readEngineManifest,
  sha256File,
  writeEngineArchive,
} from "@t3tools/shared/engineArchive";
import { resolveSpawnCommand } from "@t3tools/shared/shell";

export const NUSACODE_ENGINE_DEFAULT_SOURCE = "https://github.com/Lyramor/nusacode.git";
// feat/acp plus https://github.com/Lyramor/nusacode/pull/1 and thinking levels for GPT models, from
// RafiAkem/nusacode's fix/gpt-thinking-levels. Go back to "feat/acp" once both are merged there.
export const NUSACODE_ENGINE_DEFAULT_REF = "93c8accb928cd3e69248a765337e0308b87581cd";
/** Where CI puts the engine it built once, so every platform job ships the same one. */
export const NUSACODE_ENGINE_PREBUILT_DIR = "apps/desktop/dist-engine";
/** The engine's folder under the app's resources; the desktop points the server at it. */
export const NUSACODE_ENGINE_RESOURCE_DIR = "nusacode";

// Only what nothing loads at run time. Package READMEs stay: pi reads its own docs, and every
// package keeps its LICENSE and NOTICE files.
const PRUNED_FILE_SUFFIXES = [".map", ".d.ts", ".d.mts", ".d.cts"] as const;
const PRUNED_DIRECTORIES = new Set([".bin"]);

export class NusaCodeEngineBuildError extends Schema.TaggedError<NusaCodeEngineBuildError>()(
  "NusaCodeEngineBuildError",
  { message: Schema.String },
) {}

const runCommand = Effect.fn("buildNusaCodeEngine.runCommand")(function* (
  command: string,
  args: ReadonlyArray<string>,
  cwd: string,
) {
  const spawnCommand = yield* resolveSpawnCommand(command, args);
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const child = yield* spawner.spawn(
    ChildProcess.make(spawnCommand.command, spawnCommand.args, {
      cwd,
      shell: spawnCommand.shell,
      stdout: "inherit",
      stderr: "inherit",
    }),
  );
  const exitCode = Number(yield* child.exitCode);
  if (exitCode !== 0) {
    return yield* new NusaCodeEngineBuildError({
      message: `${command} ${args.join(" ")} exited with code ${exitCode}.`,
    });
  }
});

const prunePayload = Effect.fn("buildNusaCodeEngine.prunePayload")(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  for (const entry of yield* fs.readDirectory(directory, { recursive: true })) {
    const name = path.basename(entry);
    if (PRUNED_DIRECTORIES.has(name)) {
      yield* fs.remove(path.join(directory, entry), { recursive: true, force: true });
    } else if (PRUNED_FILE_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
      yield* fs.remove(path.join(directory, entry), { force: true });
    }
  }
});

const EnginePackageJson = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  files: Schema.Array(Schema.String),
});
const encodeJsonString = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const decodeEnginePackageJson = Schema.decodeUnknownEffect(
  Schema.fromJsonString(EnginePackageJson),
);

/** Clones, installs and archives the engine into `outputDir` (manifest + archive). */
export const buildNusaCodeEngine = Effect.fn("buildNusaCodeEngine")(function* (input: {
  readonly outputDir: string;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* Config.String("NUSACODE_ENGINE_SOURCE").pipe(
    Config.withDefault(NUSACODE_ENGINE_DEFAULT_SOURCE),
  );
  const ref = yield* Config.String("NUSACODE_ENGINE_REF").pipe(
    Config.withDefault(NUSACODE_ENGINE_DEFAULT_REF),
  );
  const workDir = yield* fs.makeTempDirectoryScoped({ prefix: "nusacode-engine-" });
  const sourceDir = path.join(workDir, "source");
  const payloadDir = path.join(workDir, "payload");

  yield* Effect.log(`[nusacode-engine] Fetching ${ref} from ${source}...`);
  yield* fs.makeDirectory(sourceDir, { recursive: true });
  // Fetch by ref rather than cloning a branch so a tag or a bare commit works too.
  yield* runCommand("git", ["init", "--quiet"], sourceDir);
  yield* runCommand("git", ["fetch", "--quiet", "--depth", "1", source, ref], sourceDir);
  yield* runCommand("git", ["checkout", "--quiet", "--detach", "FETCH_HEAD"], sourceDir);
  const commit = (yield* fs.readFileString(path.join(sourceDir, ".git", "HEAD"))).trim();

  yield* Effect.log(`[nusacode-engine] Installing ${commit.slice(0, 12)}...`);
  // Its only install scripts are a no-op and a version warning; skipping them keeps the build
  // the same on every host.
  yield* runCommand(
    "npm",
    ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
    sourceDir,
  );
  // The launcher would build vendor/pi on first run, so the app's first start would pay for it.
  yield* runCommand("node", [path.join("scripts", "build-vendor.cjs")], sourceDir);

  const packageJson = yield* decodeEnginePackageJson(
    yield* fs.readFileString(path.join(sourceDir, "package.json")),
  );
  // What npm would publish (package.json `files`), plus the installed dependencies.
  for (const entry of [...packageJson.files, "package.json", "node_modules"]) {
    const from = path.join(sourceDir, entry);
    if (!(yield* fs.exists(from))) continue;
    yield* fs.makeDirectory(path.dirname(path.join(payloadDir, entry)), { recursive: true });
    yield* fs.copy(from, path.join(payloadDir, entry));
  }
  for (const required of ["bin/nusacode.js", "vendor/pi/package.json", "LICENSE", "NOTICE"]) {
    if (!(yield* fs.exists(path.join(payloadDir, required)))) {
      return yield* new NusaCodeEngineBuildError({
        message: `The NusaCode engine at ${commit} has no ${required}.`,
      });
    }
  }
  yield* prunePayload(payloadDir);

  yield* fs.makeDirectory(input.outputDir, { recursive: true });
  const archivePath = path.join(input.outputDir, ENGINE_ARCHIVE_NAME);
  const archive = yield* Effect.tryPromise({
    try: () => writeEngineArchive(payloadDir, archivePath),
    catch: (cause) =>
      new NusaCodeEngineBuildError({ message: `Could not archive the engine: ${cause}` }),
  });
  const manifest: EngineManifest = {
    name: packageJson.name,
    version: packageJson.version,
    // A local path would only leak the build machine's folder layout into the app.
    source: /^[a-z]+:\/\//i.test(source) ? source : "local",
    ref,
    commit,
    archive: ENGINE_ARCHIVE_NAME,
    sha256: archive.sha256,
    files: archive.files,
  };
  yield* fs.writeFileString(
    path.join(input.outputDir, ENGINE_MANIFEST_NAME),
    yield* encodeJsonString(manifest),
  );
  const { size } = yield* fs.stat(archivePath);
  yield* Effect.log(
    `[nusacode-engine] Built ${manifest.name} ${manifest.version} (${commit.slice(0, 12)}): ${archive.files} files, ${(Number(size) / 1_048_576).toFixed(1)} MiB archive.`,
  );
  return manifest;
});

/**
 * Puts the engine under `<resources>/nusacode` of the app being packaged: the one CI built in
 * `apps/desktop/dist-engine` when it exists, otherwise a fresh build.
 */
export const stageNusaCodeEngine = Effect.fn("stageNusaCodeEngine")(function* (input: {
  readonly repoRoot: string;
  readonly stageProdResourcesDir: string;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const destination = path.join(input.stageProdResourcesDir, NUSACODE_ENGINE_RESOURCE_DIR);
  const prebuiltDir = path.join(input.repoRoot, NUSACODE_ENGINE_PREBUILT_DIR);
  yield* fs.remove(destination, { recursive: true, force: true });

  if (!(yield* fs.exists(path.join(prebuiltDir, ENGINE_MANIFEST_NAME)))) {
    return yield* buildNusaCodeEngine({ outputDir: destination });
  }
  const manifest = yield* Effect.tryPromise({
    try: () => readEngineManifest(prebuiltDir),
    catch: (cause) => new NusaCodeEngineBuildError({ message: String(cause) }),
  });
  const actual = yield* Effect.tryPromise({
    try: () => sha256File(path.join(prebuiltDir, manifest.archive)),
    catch: (cause) => new NusaCodeEngineBuildError({ message: String(cause) }),
  });
  if (actual !== manifest.sha256) {
    return yield* new NusaCodeEngineBuildError({
      message: `${NUSACODE_ENGINE_PREBUILT_DIR}/${manifest.archive} does not match its manifest. Delete ${NUSACODE_ENGINE_PREBUILT_DIR} to rebuild the engine.`,
    });
  }
  yield* fs.makeDirectory(destination, { recursive: true });
  for (const file of [ENGINE_MANIFEST_NAME, manifest.archive]) {
    yield* fs.copyFile(path.join(prebuiltDir, file), path.join(destination, file));
  }
  yield* Effect.log(
    `[nusacode-engine] Using the prebuilt engine in ${NUSACODE_ENGINE_PREBUILT_DIR}: ${manifest.name} ${manifest.version} (${manifest.commit.slice(0, 12)}).`,
  );
  return manifest;
});

const buildNusaCodeEngineCli = Command.make("build-nusacode-engine", {
  outputDir: Flag.String("output-dir").pipe(
    Flag.withDescription(`Where to write the engine (default: ${NUSACODE_ENGINE_PREBUILT_DIR}).`),
    Flag.optional,
  ),
}).pipe(
  Command.withDescription("Build the NusaCode engine archive that desktop builds ship."),
  Command.withHandler((input) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const outputDir = Option.getOrElse(input.outputDir, () => NUSACODE_ENGINE_PREBUILT_DIR);
      yield* buildNusaCodeEngine({ outputDir: path.resolve(outputDir) });
    }),
  ),
);

if (import.meta.main) {
  Command.run(buildNusaCodeEngineCli, { version: "0.0.0" }).pipe(
    Effect.scoped,
    Effect.provide(Layer.mergeAll(Logger.layer([Logger.consolePretty()]), NodeServices.layer)),
    NodeRuntime.runMain,
  );
}
