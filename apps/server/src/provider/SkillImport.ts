import {
  SkillImportError,
  type SkillImportCandidate,
  type SkillImportInput,
  type SkillImportResult,
  type SkillImportScanResult,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";

import * as Settings from "../serverSettings.ts";
import { nusaCodeHome } from "./nusaCodeHome.ts";

// Kept in step with the NusaCode CLI's import (pack/extensions/setup.ts), so the desktop and
// `/setup` find and copy the same skills.
const AGENTS = [
  { label: "Claude Code", skills: ".claude/skills" },
  { label: "Codex", skills: ".codex/skills" },
  { label: "oh-my-pi", skills: ".omp/agent/skills" },
  { label: "pi", skills: ".pi/agent/skills" },
  { label: "OpenCode", skills: ".config/opencode/skills" },
] as const;
// The engine loads these itself, so copying them would only make duplicates.
const ALREADY_LOADED = ".agents/skills";
const MAX_SKILL_DEPTH = 3;
const MAX_SKILL_BYTES = 5_000_000;
const MAX_DESCRIPTION_LENGTH = 160;
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface FoundSkill {
  readonly name: string;
  readonly dir: string;
}

interface MatchingSkill {
  readonly name: string;
  /** Shortened, as in a scan. */
  readonly description: string | null;
  readonly fullDescription: string;
  readonly skillFile: string;
}

const shortened = (description: string) =>
  description.length > MAX_DESCRIPTION_LENGTH
    ? `${description.slice(0, MAX_DESCRIPTION_LENGTH - 1).trimEnd()}…`
    : description;

/** The `description` in a SKILL.md front matter, on one line, or null. */
function skillDescription(markdown: string): string | null {
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1];
  if (frontMatter === undefined) return null;
  const lines = frontMatter.split(/\r?\n/);
  const start = lines.findIndex((line) => /^description:/.test(line));
  if (start === -1) return null;
  let value = lines[start]!.slice("description:".length).trim();
  // A folded or literal block (`>` or `|`) continues on the indented lines below.
  if (value === "" || /^[>|][-+]?$/.test(value)) {
    const rest: string[] = [];
    for (const line of lines.slice(start + 1)) {
      if (!/^\s/.test(line)) break;
      rest.push(line.trim());
    }
    value = rest.join(" ");
  }
  value = value
    .replace(/^(["'])([\s\S]*)\1$/, "$2")
    .replace(/\s+/g, " ")
    .trim();
  return value === "" ? null : value;
}

export class SkillImport extends Context.Service<
  SkillImport,
  {
    /** Skills other agents on this computer have and NusaCode does not, by agent. */
    readonly scan: Effect.Effect<SkillImportScanResult, SkillImportError>;
    /** Copies the named skills. Nothing already there is overwritten. */
    readonly importSkills: (
      input: SkillImportInput,
    ) => Effect.Effect<SkillImportResult, SkillImportError>;
    /** NusaCode's own skills folder. */
    readonly skillsDir: Effect.Effect<string>;
    /** Skills of every agent on this computer that `matches` picks, NusaCode's first. */
    readonly findMatching: (
      matches: (skill: MatchingSkill) => boolean,
    ) => Effect.Effect<ReadonlyArray<MatchingSkill>>;
  }
>()("t3/provider/SkillImport") {}

const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const serverSettings = yield* Settings.ServerSettingsService;

  // Unreadable folders and files count as missing: one broken agent folder must not hide the rest.
  const statType = (target: string) =>
    fileSystem.stat(target).pipe(
      Effect.map((info) => info.type),
      Effect.orElseSucceed(() => null),
    );

  // Untraced: called per folder inside the scan's own span.
  const findSkills = Effect.fnUntraced(function* (
    root: string,
    depth: number,
  ): Effect.fn.Return<ReadonlyArray<FoundSkill>> {
    if (depth < 0 || (yield* statType(root)) !== "Directory") return [];
    const names = yield* fileSystem.readDirectory(root).pipe(Effect.orElseSucceed(() => []));
    const found: FoundSkill[] = [];
    // Dot folders are skipped: agents keep deleted skills in places like `skills/.trash`.
    for (const name of names
      .filter((entry) => !entry.startsWith(".") && entry !== "node_modules")
      .toSorted()) {
      const dir = path.join(root, name);
      if ((yield* statType(dir)) !== "Directory") continue;
      if ((yield* statType(path.join(dir, "SKILL.md"))) === "File") found.push({ name, dir });
      else found.push(...(yield* findSkills(dir, depth - 1)));
    }
    return found;
  });

  // The engine reads NUSACODE_HOME from its instance environment, then from the server's.
  const resolveHomes = Effect.gen(function* () {
    const userHome = yield* HostProcess.HomeDirectory;
    const environment = yield* HostProcess.Environment;
    const settings = yield* serverSettings.getSettings.pipe(Effect.orElseSucceed(() => null));
    const nusacodeHome = nusaCodeHome(settings, environment, userHome, path);
    return { userHome, skillsDir: path.join(nusacodeHome, "skills") };
  });

  const displayPath = (userHome: string, target: string) =>
    target === userHome
      ? "~"
      : target.startsWith(userHome + path.sep)
        ? `~${target.slice(userHome.length)}`
        : target;

  // A skill name goes to the first agent that has it, and never to one NusaCode already has.
  const scanSources = Effect.fnUntraced(function* (userHome: string, skillsDir: string) {
    const taken = new Set<string>();
    for (const root of [skillsDir, path.join(userHome, ALREADY_LOADED)]) {
      for (const skill of yield* findSkills(root, MAX_SKILL_DEPTH)) taken.add(skill.name);
    }
    const sources: Array<{ label: string; root: string; skills: FoundSkill[] }> = [];
    for (const agent of AGENTS) {
      const root = path.join(userHome, agent.skills);
      const fresh = (yield* findSkills(root, MAX_SKILL_DEPTH)).filter((skill) => {
        if (taken.has(skill.name) || !SKILL_NAME.test(skill.name)) return false;
        taken.add(skill.name);
        return true;
      });
      if (fresh.length > 0) sources.push({ label: agent.label, root, skills: fresh });
    }
    return sources;
  });

  const readDescription = (skill: FoundSkill) =>
    fileSystem.readFileString(path.join(skill.dir, "SKILL.md")).pipe(
      Effect.map(skillDescription),
      Effect.orElseSucceed(() => null),
    );

  const describe = (skill: FoundSkill) =>
    readDescription(skill).pipe(
      Effect.map((description): SkillImportCandidate => ({
        name: skill.name,
        description: description === null ? null : shortened(description),
      })),
    );

  const findMatching: SkillImport["Service"]["findMatching"] = Effect.fn(
    "SkillImport.findMatching",
  )(function* (matches) {
    const { userHome, skillsDir } = yield* resolveHomes;
    const byName = new Map<string, FoundSkill>();
    const others = [ALREADY_LOADED, ...AGENTS.map((agent) => agent.skills)];
    for (const root of [skillsDir, ...others.map((skills) => path.join(userHome, skills))]) {
      for (const skill of yield* findSkills(root, MAX_SKILL_DEPTH)) {
        if (!byName.has(skill.name)) byName.set(skill.name, skill);
      }
    }
    const skills = yield* Effect.forEach(
      byName.values(),
      (skill) =>
        readDescription(skill).pipe(
          Effect.map((description): MatchingSkill => ({
            name: skill.name,
            description: description === null ? null : shortened(description),
            fullDescription: description ?? "",
            skillFile: path.join(skill.dir, "SKILL.md"),
          })),
        ),
      { concurrency: 8 },
    );
    return skills.filter(matches);
  });

  const scan: SkillImport["Service"]["scan"] = Effect.gen(function* () {
    const { userHome, skillsDir } = yield* resolveHomes;
    const sources = yield* scanSources(userHome, skillsDir);
    return {
      sources: yield* Effect.forEach(sources, (source) =>
        Effect.forEach(source.skills, describe, { concurrency: 8 }).pipe(
          Effect.map((skills) => ({
            label: source.label,
            path: displayPath(userHome, source.root),
            skills,
          })),
        ),
      ),
      destination: displayPath(userHome, skillsDir),
    };
  }).pipe(Effect.withSpan("SkillImport.scan"));

  // Untraced: one call per file of a skill, under the import's span. Links are skipped, since one
  // could point anywhere, and so are dot files such as .env.
  const directoryBytes = Effect.fnUntraced(function* (
    dir: string,
  ): Effect.fn.Return<number, PlatformError> {
    let total = 0;
    for (const name of yield* fileSystem.readDirectory(dir)) {
      const target = path.join(dir, name);
      const info = yield* fileSystem.lstat(target);
      if (info.type === "SymbolicLink") continue;
      total += info.type === "Directory" ? yield* directoryBytes(target) : Number(info.size);
    }
    return total;
  });

  const copyTree = Effect.fnUntraced(function* (
    from: string,
    to: string,
  ): Effect.fn.Return<void, PlatformError> {
    yield* fileSystem.makeDirectory(to, { recursive: true });
    for (const name of yield* fileSystem.readDirectory(from)) {
      if (name.startsWith(".")) continue;
      const source = path.join(from, name);
      const info = yield* fileSystem.lstat(source);
      if (info.type === "Directory") yield* copyTree(source, path.join(to, name));
      else if (info.type === "File") yield* fileSystem.copyFile(source, path.join(to, name));
    }
  });

  const importSkills: SkillImport["Service"]["importSkills"] = Effect.fn("SkillImport.import")(
    function* (input) {
      const { userHome, skillsDir } = yield* resolveHomes;
      // Scanned again, so only skills the server itself found are ever copied.
      const sources = yield* scanSources(userHome, skillsDir);
      const imported: string[] = [];
      const skipped: string[] = [];
      for (const wanted of input.skills) {
        const skill = sources
          .find((source) => source.label === wanted.source)
          ?.skills.find((candidate) => candidate.name === wanted.name);
        if (skill === undefined || imported.includes(skill.name)) {
          skipped.push(wanted.name);
          continue;
        }
        const target = path.join(skillsDir, skill.name);
        // The folder itself may be a link, as skill managers make; its contents are what count.
        const realDir = yield* fileSystem.realPath(skill.dir);
        if (
          (yield* fileSystem.exists(target)) ||
          (yield* directoryBytes(realDir)) > MAX_SKILL_BYTES
        ) {
          skipped.push(skill.name);
          continue;
        }
        // A half-copied skill would block the next try, so a failed copy takes it away again.
        yield* copyTree(realDir, target).pipe(
          Effect.tapError(() => fileSystem.remove(target, { recursive: true }).pipe(Effect.ignore)),
        );
        imported.push(skill.name);
      }
      return { imported, skipped };
    },
    Effect.mapError((cause) => new SkillImportError({ operation: "copy", cause })),
  );

  return SkillImport.of({
    scan: scan.pipe(Effect.mapError((cause) => new SkillImportError({ operation: "scan", cause }))),
    importSkills,
    skillsDir: resolveHomes.pipe(Effect.map((homes) => homes.skillsDir)),
    findMatching,
  });
});

export const layer = Layer.effect(SkillImport, make);
