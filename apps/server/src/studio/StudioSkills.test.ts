import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { GitCommandError } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { ChildProcessSpawner } from "effect/process";

import * as ServerConfig from "../config.ts";
import * as SkillImport from "../provider/SkillImport.ts";
import * as Settings from "../serverSettings.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsProcess from "../vcs/VcsProcess.ts";
import * as StudioSkills from "./StudioSkills.ts";

const TestLayer = Layer.merge(
  SkillImport.layer.pipe(Layer.provide(Settings.ServerSettingsService.layerTest())),
  GitVcsDriver.layer,
).pipe(
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-studio-skills-" })),
  Layer.provideMerge(VcsProcess.layer),
  Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
);

const skill = (description: string) => `---\nname: x\ndescription: ${description}\n---\n`;

/** Studio over a throwaway home and a git whose checkout writes the asked-for folder. */
const makeStudio = Effect.fn("makeStudio")(function* (online = true) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const git = yield* GitVcsDriver.GitVcsDriver;
  const home = yield* fileSystem.makeTempDirectoryScoped({ prefix: "studio-skills-" });
  const write = Effect.fnUntraced(function* (relative: string, text: string) {
    const target = path.join(home, relative);
    yield* fileSystem.makeDirectory(path.dirname(target), { recursive: true });
    yield* fileSystem.writeFileString(target, text);
  });
  let folder = "";
  const execute: GitVcsDriver.GitVcsDriver["Service"]["execute"] = (input) =>
    Effect.gen(function* () {
      if (input.args[0] === "sparse-checkout") folder = input.args[2] ?? "";
      if (input.args[0] === "fetch" && !online) {
        return yield* new GitCommandError({
          operation: input.operation,
          command: "git fetch",
          cwd: input.cwd,
          detail: "offline",
        });
      }
      if (input.args.includes("checkout")) {
        const target = path.join(input.cwd, folder);
        yield* fileSystem.makeDirectory(target, { recursive: true }).pipe(Effect.orDie);
        yield* fileSystem
          .writeFileString(path.join(target, "SKILL.md"), skill("Launch films"))
          .pipe(Effect.orDie);
      }
      return {
        exitCode: ChildProcessSpawner.ExitCode(0),
        stdout: "",
        stderr: "",
        stdoutTruncated: false,
        stderrTruncated: false,
      };
    });
  const studio = yield* Layer.build(StudioSkills.layer).pipe(
    Effect.map(Context.get(StudioSkills.StudioSkills)),
    Effect.provideService(GitVcsDriver.GitVcsDriver, { ...git, execute }),
  );
  const run = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.provideService(HostProcess.HomeDirectory, home),
      Effect.provideService(HostProcess.Environment, {}),
    );
  return { studio, run, write, home };
});

it.layer(TestLayer)("StudioSkills", (it) => {
  describe("skills", () => {
    it.effect("lists the built-in skill, the catalog and the user's own video skills", () =>
      Effect.gen(function* () {
        const { studio, run, write, home } = yield* makeStudio();
        const path = yield* Path.Path;
        yield* write(".claude/skills/bait-hook/SKILL.md", skill("Make vertical reels"));
        yield* write(".claude/skills/deploy-vps/SKILL.md", skill("Ship to the VPS"));
        yield* write(
          ".agents/skills/late-word/SKILL.md",
          skill(`${"A long sentence ".repeat(20)} about a tutorial video.`),
        );
        yield* write(".claude/skills/data/SKILL.md", skill("Fetch live data. Also makes videos."));

        const { skills } = yield* run(studio.list);
        expect(skills.map((entry) => [entry.name, entry.skillFile, entry.uses])).toEqual([
          ["nusacode-studio", null, ["launch", "motion", "reel", "explainer"]],
          ["cinetic-studio", null, ["launch", "motion", "explainer"]],
          ["lemo-opuscar", null, ["motion", "reel", "explainer"]],
          ["motion-studio", null, ["launch", "motion", "explainer"]],
          ["late-word", path.join(home, ".agents/skills/late-word/SKILL.md"), ["explainer"]],
          ["bait-hook", path.join(home, ".claude/skills/bait-hook/SKILL.md"), ["reel"]],
        ]);
      }),
    );

    it.effect("installs and removes a catalog skill, and rewrites the built-in one", () =>
      Effect.gen(function* () {
        const { studio, run, write, home } = yield* makeStudio();
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        yield* write(".nusacode/skills/nusacode-studio/SKILL.md", "an older version");

        const builtIn = yield* run(studio.install({ name: "nusacode-studio" }));
        expect(yield* fileSystem.readFileString(builtIn.skillFile)).toContain("# NusaCode Studio");
        expect(
          yield* fileSystem.exists(path.join(path.dirname(builtIn.skillFile), "assets/player.js")),
        ).toBe(true);

        const installed = yield* run(studio.install({ name: "cinetic-studio" }));
        expect(installed.skillFile).toBe(
          path.join(home, ".nusacode/skills/cinetic-studio/SKILL.md"),
        );
        const listed = (yield* run(studio.list)).skills.find(
          (entry) => entry.name === "cinetic-studio",
        );
        expect(listed).toMatchObject({ skillFile: installed.skillFile, removable: true });
        // Nothing is left of the download.
        expect(yield* fileSystem.readDirectory(path.join(home, ".nusacode"))).toEqual(["skills"]);

        yield* run(studio.remove({ name: "cinetic-studio" }));
        expect(yield* fileSystem.exists(installed.skillFile)).toBe(false);
      }),
    );

    it.effect("never replaces or removes a copy the user made", () =>
      Effect.gen(function* () {
        const { studio, run, write } = yield* makeStudio();
        const fileSystem = yield* FileSystem.FileSystem;
        yield* write(".nusacode/skills/lemo-opuscar/SKILL.md", "mine");
        const { skillFile } = yield* run(studio.install({ name: "lemo-opuscar" }));
        yield* run(studio.remove({ name: "lemo-opuscar" }));
        expect(yield* fileSystem.readFileString(skillFile)).toBe("mine");
      }),
    );

    it.effect("leaves nothing behind when the download fails", () =>
      Effect.gen(function* () {
        const { studio, run, home } = yield* makeStudio(false);
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const error = yield* run(studio.install({ name: "cinetic-studio" })).pipe(Effect.flip);
        expect(error.message).toContain("Could not install the skill");
        expect(yield* fileSystem.readDirectory(path.join(home, ".nusacode/skills"))).toEqual([]);
        expect(yield* fileSystem.readDirectory(path.join(home, ".nusacode"))).toEqual(["skills"]);
      }),
    );
  });
});
