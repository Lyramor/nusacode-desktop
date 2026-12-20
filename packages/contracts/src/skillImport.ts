import * as Schema from "effect/Schema";
import { TrimmedNonEmptyString } from "./baseSchemas.ts";

/**
 * Copying skills from other coding agents into NusaCode's own skills folder, the same import
 * NusaCode's CLI runs in `/setup`. The server scans its own computer; a client only names
 * skills by source and folder name, never by path.
 */
export const SkillImportScanInput = Schema.Struct({});
export type SkillImportScanInput = typeof SkillImportScanInput.Type;

export const SkillImportCandidate = Schema.Struct({
  name: TrimmedNonEmptyString,
  // The SKILL.md description, shortened; null when the file has none.
  description: Schema.NullOr(Schema.String),
});
export type SkillImportCandidate = typeof SkillImportCandidate.Type;

export const SkillImportSource = Schema.Struct({
  // The agent's name, such as "Claude Code". Also the key a client sends back.
  label: TrimmedNonEmptyString,
  // Where its skills live, written with `~` for the home folder.
  path: TrimmedNonEmptyString,
  skills: Schema.Array(SkillImportCandidate),
});
export type SkillImportSource = typeof SkillImportSource.Type;

export const SkillImportScanResult = Schema.Struct({
  sources: Schema.Array(SkillImportSource),
  // NusaCode's skills folder, written with `~` for the home folder.
  destination: TrimmedNonEmptyString,
});
export type SkillImportScanResult = typeof SkillImportScanResult.Type;

export const SkillImportInput = Schema.Struct({
  skills: Schema.Array(
    Schema.Struct({
      source: TrimmedNonEmptyString,
      name: TrimmedNonEmptyString,
    }),
  ).check(Schema.isMaxLength(1_000)),
});
export type SkillImportInput = typeof SkillImportInput.Type;

export const SkillImportResult = Schema.Struct({
  imported: Schema.Array(Schema.String),
  // Already in NusaCode, gone since the scan, or too large to copy.
  skipped: Schema.Array(Schema.String),
});
export type SkillImportResult = typeof SkillImportResult.Type;

export class SkillImportError extends Schema.TaggedError<SkillImportError>()("SkillImportError", {
  operation: Schema.Literals(["scan", "copy"]),
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return this.operation === "scan"
      ? "Could not look for skills from other agents."
      : "Could not copy the skills into NusaCode.";
  }
}
