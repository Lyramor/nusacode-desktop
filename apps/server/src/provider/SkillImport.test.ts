import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as Settings from "../serverSettings.ts";
import * as SkillImport from "./SkillImport.ts";

const layerTest = SkillImport.layer.pipe(
  Layer.provide(Settings.ServerSettingsService.layerTest()),
  Layer.provideMerge(NodeServices.layer),
);

const writeFile = Effect.fn("writeFile")(function* (root: string, relative: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(root, relative);
  yield* fileSystem.makeDirectory(path.dirname(target), { recursive: true });
  yield* fileSystem.writeFileString(target, text);
});

const skill = (description: string) => `---\nname: x\ndescription: ${description}\n---\n\nBody\n`;

it.layer(layerTest)("SkillImport", (it) => {
  describe("scan and import", () => {
    it.effect("copies new skills only, without overwriting or taking dot files", () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const home = yield* fileSystem.makeTempDirectoryScoped({ prefix: "skill-import-" });
        yield* writeFile(home, ".claude/skills/deploy-vps/SKILL.md", skill("Ship to the VPS"));
        yield* writeFile(home, ".claude/skills/deploy-vps/.env", "SECRET=1");
        yield* writeFile(home, ".claude/skills/deploy-vps/notes/steps.md", "steps");
        yield* writeFile(home, ".claude/skills/Bad_Name/SKILL.md", skill("Not a skill name"));
        yield* writeFile(home, ".claude/skills/.trash/old/SKILL.md", skill("Deleted"));
        // Codex has the same skill: it goes to the agent listed first.
        yield* writeFile(home, ".codex/skills/deploy-vps/SKILL.md", skill("Codex copy"));
        yield* writeFile(
          home,
          ".codex/skills/group/write-tests/SKILL.md",
          "---\ndescription: >\n  Writes tests\n  for new code\n---\n",
        );
        // Already in NusaCode, so neither listed nor overwritten.
        yield* writeFile(home, ".nusacode/skills/seed-accounts/SKILL.md", "mine");
        yield* writeFile(home, ".claude/skills/seed-accounts/SKILL.md", skill("Theirs"));

        const service = yield* SkillImport.SkillImport;
        const withHome = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(
            Effect.provideService(HostProcess.HomeDirectory, home),
            Effect.provideService(HostProcess.Environment, {}),
          );

        const scan = yield* withHome(service.scan);
        expect(scan).toEqual({
          destination: "~/.nusacode/skills",
          sources: [
            {
              label: "Claude Code",
              path: "~/.claude/skills",
              skills: [{ name: "deploy-vps", description: "Ship to the VPS" }],
            },
            {
              label: "Codex",
              path: "~/.codex/skills",
              skills: [{ name: "write-tests", description: "Writes tests for new code" }],
            },
          ],
        });

        const result = yield* withHome(
          service.importSkills({
            skills: [
              { source: "Claude Code", name: "deploy-vps" },
              { source: "Codex", name: "write-tests" },
              { source: "Claude Code", name: "seed-accounts" },
            ],
          }),
        );
        expect(result).toEqual({
          imported: ["deploy-vps", "write-tests"],
          skipped: ["seed-accounts"],
        });
        const skills = path.join(home, ".nusacode/skills");
        expect(yield* fileSystem.readFileString(path.join(skills, "deploy-vps/SKILL.md"))).toBe(
          skill("Ship to the VPS"),
        );
        expect(yield* fileSystem.exists(path.join(skills, "deploy-vps/notes/steps.md"))).toBe(true);
        expect(yield* fileSystem.exists(path.join(skills, "deploy-vps/.env"))).toBe(false);
        expect(yield* fileSystem.readFileString(path.join(skills, "seed-accounts/SKILL.md"))).toBe(
          "mine",
        );
        expect((yield* withHome(service.scan)).sources).toEqual([]);
      }),
    );
  });
});
