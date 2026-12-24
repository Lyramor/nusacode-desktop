import {
  STUDIO_BUILT_IN_SKILL,
  StudioCatalogSkillName,
  StudioSkillError,
  type StudioInstallSkillInput,
  type StudioInstallSkillResult,
  type StudioListSkillsResult,
  type StudioRemoveSkillInput,
  type StudioSkill,
  type StudioSkillUse,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as SkillImport from "../provider/SkillImport.ts";
import { GIT_ENV } from "../triage/TriageService.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import { STUDIO_SKILL_FILES } from "./studioSkillFiles.ts";

interface CatalogEntry {
  readonly repository: string;
  /** Pinned: a skill is instructions and scripts an agent follows, so an update is reviewed here. */
  readonly commit: string;
  readonly folder: string;
  readonly uses: ReadonlyArray<StudioSkillUse>;
}

// Fetched from the authors when the user asks, never shipped: Lemo-Opuscar's guides are
// CC BY-NC, which a commercial app may not redistribute.
const CATALOG: Readonly<Record<StudioCatalogSkillName, CatalogEntry>> = {
  // v3.0.0
  "cinetic-studio": {
    repository: "https://github.com/Leonxlnx/cinetic",
    commit: "ba59853731b5c1a8053fcdc979120f62921ce040",
    folder: "skills/cinetic-studio",
    uses: ["launch", "motion", "explainer"],
  },
  "lemo-opuscar": {
    repository: "https://github.com/lemomo-ai/lemo-opuscar",
    commit: "439b98af08b04400f8fd8a8dd19cd773c0c96532",
    folder: "plugin/skills/lemo-opuscar",
    uses: ["motion", "reel", "explainer"],
  },
  "motion-studio": {
    repository: "https://github.com/seeconever/motion-studio",
    commit: "b9628049fbd71cc316b143e0f7120264e000cf0a",
    folder: "skills/motion-studio",
    uses: ["launch", "motion", "explainer"],
  },
};

/** Marks a folder Studio installed. Only those can be removed: the rest are the user's own. */
const INSTALLED_MARKER = ".nusacode-studio";

// The name or first sentence says what a skill makes; later ones mention video in passing.
const VIDEO_WORDS = /\b(?:videos?|reels?|films?|skits?|motion (?:graphics?|design))\b/i;
const isVideoSkill = (skill: { readonly name: string; readonly fullDescription: string }) =>
  VIDEO_WORDS.test(skill.name) ||
  VIDEO_WORDS.test(skill.fullDescription.split(/[.!?]\s/, 1)[0] ?? "");
const USE_WORDS: ReadonlyArray<readonly [StudioSkillUse, RegExp]> = [
  ["launch", /\b(?:launch|promos?|ads?|trailers?|teasers?)\b/i],
  ["motion", /\b(?:motion|animat(?:e|ed|ion|ions)|kinetic)\b/i],
  ["reel", /\b(?:reels?|tiktok|shorts|vertical|9:16|1080x1920|skits?)\b/i],
  ["explainer", /\b(?:explain(?:er|ers)?|tutorials?|walkthroughs?|demos?)\b/i],
];

/** What an installed skill is good for, read from its description. */
const usesOf = (description: string) =>
  USE_WORDS.flatMap(([use, words]) => (words.test(description) ? [use] : []));

export class StudioSkills extends Context.Service<
  StudioSkills,
  {
    /** The built-in skill, the catalog, then every other video skill on this computer. */
    readonly list: Effect.Effect<StudioListSkillsResult, StudioSkillError>;
    /** Installs a skill unless it is there. The built-in one is always rewritten. */
    readonly install: (
      input: StudioInstallSkillInput,
    ) => Effect.Effect<StudioInstallSkillResult, StudioSkillError>;
    /** Removes a catalog skill Studio installed; a copy the user made stays. */
    readonly remove: (input: StudioRemoveSkillInput) => Effect.Effect<void, StudioSkillError>;
  }
>()("t3/studio/StudioSkills") {}

const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const git = yield* GitVcsDriver.GitVcsDriver;
  const skillImport = yield* SkillImport.SkillImport;

  const installedByStudio = Effect.fnUntraced(function* (name: StudioCatalogSkillName) {
    return yield* fileSystem.exists(
      path.join(yield* skillImport.skillsDir, name, INSTALLED_MARKER),
    );
  });

  const list = Effect.gen(function* () {
    const found = yield* skillImport.findMatching(isVideoSkill);
    const catalog = yield* Effect.forEach(StudioCatalogSkillName.literals, (name) =>
      installedByStudio(name).pipe(
        Effect.map((removable): StudioSkill => {
          const installed = found.find((skill) => skill.name === name);
          return {
            name,
            description: installed?.description ?? null,
            uses: CATALOG[name].uses,
            skillFile: installed?.skillFile ?? null,
            removable,
          };
        }),
      ),
    );
    const known = new Set<string>([STUDIO_BUILT_IN_SKILL, ...StudioCatalogSkillName.literals]);
    return {
      skills: [
        {
          name: STUDIO_BUILT_IN_SKILL,
          description: null,
          uses: ["launch", "motion", "reel", "explainer"] as const,
          skillFile: null,
          removable: false,
        },
        ...catalog,
        ...found
          .filter((skill) => !known.has(skill.name))
          .map((skill) => ({
            name: skill.name,
            description: skill.description,
            uses: usesOf(skill.fullDescription),
            skillFile: skill.skillFile,
            removable: false,
          })),
      ],
    };
  }).pipe(
    Effect.mapError((cause) => new StudioSkillError({ operation: "list", cause })),
    Effect.withSpan("StudioSkills.list"),
  );

  const writeBuiltIn = Effect.fn("StudioSkills.writeBuiltIn")(function* (directory: string) {
    for (const [name, text] of Object.entries(STUDIO_SKILL_FILES)) {
      const target = path.join(directory, name);
      yield* fileSystem.makeDirectory(path.dirname(target), { recursive: true });
      yield* fileSystem.writeFileString(target, text);
    }
  });

  const download = Effect.fn("StudioSkills.download")(function* (
    entry: CatalogEntry,
    directory: string,
  ) {
    const parent = path.dirname(directory);
    yield* fileSystem.makeDirectory(parent, { recursive: true });
    // Beside the skills folder: the same drive, so the finished skill moves in with a rename, and
    // no agent loads it half done.
    const staging = yield* fileSystem.makeTempDirectoryScoped({
      directory: path.dirname(parent),
      prefix: "studio-install-",
    });
    const runGit = (operation: string, args: ReadonlyArray<string>) =>
      git.execute({
        operation: `StudioSkills.${operation}`,
        cwd: staging,
        args,
        timeoutMs: 120_000,
        env: GIT_ENV,
      });
    yield* runGit("init", ["init", "--quiet"]);
    yield* runGit("addRemote", ["remote", "add", "origin", entry.repository]);
    yield* runGit("selectFolder", ["sparse-checkout", "set", entry.folder]);
    yield* runGit("fetch", ["fetch", "--depth", "1", "--filter=blob:none", "origin", entry.commit]);
    // Git for Windows would turn the skills' shell scripts into CRLF, which sh cannot run.
    yield* runGit("checkout", ["-c", "core.autocrlf=false", "checkout", "--quiet", "FETCH_HEAD"]);
    const skill = path.join(staging, entry.folder);
    yield* fileSystem.writeFileString(path.join(skill, INSTALLED_MARKER), `${entry.commit}\n`);
    yield* fileSystem.rename(skill, directory);
  }, Effect.scoped);

  const install: StudioSkills["Service"]["install"] = Effect.fn("StudioSkills.install")(
    function* ({ name }) {
      const directory = path.join(yield* skillImport.skillsDir, name);
      const skillFile = path.join(directory, "SKILL.md");
      if (name === STUDIO_BUILT_IN_SKILL) yield* writeBuiltIn(directory);
      else if (!(yield* fileSystem.exists(skillFile))) yield* download(CATALOG[name], directory);
      return { skillFile };
    },
    Effect.mapError((cause) => new StudioSkillError({ operation: "install", cause })),
  );

  const remove: StudioSkills["Service"]["remove"] = Effect.fn("StudioSkills.remove")(
    function* ({ name }) {
      if (!(yield* installedByStudio(name))) return;
      yield* fileSystem.remove(path.join(yield* skillImport.skillsDir, name), { recursive: true });
    },
    Effect.mapError((cause) => new StudioSkillError({ operation: "remove", cause })),
  );

  return StudioSkills.of({ list, install, remove });
});

export const layer = Layer.effect(StudioSkills, make);
