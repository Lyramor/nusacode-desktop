import * as Schema from "effect/Schema";
import { NonNegativeInt, TrimmedNonEmptyString } from "./baseSchemas.ts";

/** The video skill NusaCode ships. Studio writes it when a video starts. */
export const STUDIO_BUILT_IN_SKILL = "nusacode-studio";

/** Other people's video skills Studio can fetch from their own repositories, by skill name. */
export const StudioCatalogSkillName = Schema.Literals([
  "cinetic-studio",
  "lemo-opuscar",
  "motion-studio",
]);
export type StudioCatalogSkillName = typeof StudioCatalogSkillName.Type;

/** What a video skill is good for. */
export const StudioSkillUse = Schema.Literals(["launch", "motion", "reel", "explainer"]);
export type StudioSkillUse = typeof StudioSkillUse.Type;

export const StudioSkill = Schema.Struct({
  name: TrimmedNonEmptyString,
  // The SKILL.md description, shortened; null when the skill has none or is not installed.
  description: Schema.NullOr(Schema.String),
  uses: Schema.Array(StudioSkillUse),
  // Absolute path of its SKILL.md on the server, which a prompt can name; null when not installed.
  skillFile: Schema.NullOr(TrimmedNonEmptyString),
  // Whether Studio installed it, so Studio may remove it.
  removable: Schema.Boolean,
});
export type StudioSkill = typeof StudioSkill.Type;

export const StudioListSkillsInput = Schema.Struct({});
export type StudioListSkillsInput = typeof StudioListSkillsInput.Type;

export const StudioListSkillsResult = Schema.Struct({
  skills: Schema.Array(StudioSkill),
});
export type StudioListSkillsResult = typeof StudioListSkillsResult.Type;

// A client names a skill, never a repository or a path.
export const StudioInstallSkillInput = Schema.Struct({
  name: Schema.Union([Schema.Literal(STUDIO_BUILT_IN_SKILL), StudioCatalogSkillName]),
});
export type StudioInstallSkillInput = typeof StudioInstallSkillInput.Type;

export const StudioInstallSkillResult = Schema.Struct({
  skillFile: TrimmedNonEmptyString,
});
export type StudioInstallSkillResult = typeof StudioInstallSkillResult.Type;

export const StudioRemoveSkillInput = Schema.Struct({ name: StudioCatalogSkillName });
export type StudioRemoveSkillInput = typeof StudioRemoveSkillInput.Type;

export const StudioVideoFormat = Schema.Literals(["9:16", "16:9", "1:1"]);
export type StudioVideoFormat = typeof StudioVideoFormat.Type;

const StudioIdea = {
  description: TrimmedNonEmptyString.check(Schema.isMaxLength(20_000)),
  format: StudioVideoFormat,
  // The skill picked beside the built-in one, which then decides the look.
  skill: Schema.NullOr(
    Schema.Struct({ name: TrimmedNonEmptyString, description: Schema.NullOr(Schema.String) }),
  ),
};

export const StudioAskQuestionsInput = Schema.Struct(StudioIdea);
export type StudioAskQuestionsInput = typeof StudioAskQuestionsInput.Type;

export const StudioQuestion = Schema.Struct({
  question: TrimmedNonEmptyString,
  // Empty when only the user can know the answer, such as a name.
  options: Schema.Array(TrimmedNonEmptyString),
});
export type StudioQuestion = typeof StudioQuestion.Type;

export const StudioAskQuestionsResult = Schema.Struct({ questions: Schema.Array(StudioQuestion) });
export type StudioAskQuestionsResult = typeof StudioAskQuestionsResult.Type;

export const StudioAnswer = Schema.Struct({
  question: TrimmedNonEmptyString,
  answer: TrimmedNonEmptyString.check(Schema.isMaxLength(2_000)),
});
export type StudioAnswer = typeof StudioAnswer.Type;

/** What the video should take after. The agent gets the pictures; the brief only counts them. */
export const StudioReferences = Schema.Struct({
  pictures: NonNegativeInt,
  link: Schema.NullOr(TrimmedNonEmptyString.check(Schema.isMaxLength(2_000))),
});
export type StudioReferences = typeof StudioReferences.Type;

export const StudioWriteBriefInput = Schema.Struct({
  ...StudioIdea,
  answers: Schema.Array(StudioAnswer),
  references: StudioReferences,
});
export type StudioWriteBriefInput = typeof StudioWriteBriefInput.Type;

export const StudioWriteBriefResult = Schema.Struct({ brief: TrimmedNonEmptyString });
export type StudioWriteBriefResult = typeof StudioWriteBriefResult.Type;

export class StudioBriefError extends Schema.TaggedError<StudioBriefError>()("StudioBriefError", {
  detail: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {
  override get message(): string {
    return this.detail;
  }
}

export class StudioSkillError extends Schema.TaggedError<StudioSkillError>()("StudioSkillError", {
  operation: Schema.Literals(["list", "install", "remove"]),
  cause: Schema.Defect(),
}) {
  override get message(): string {
    switch (this.operation) {
      case "list":
        return "Could not look for video skills on this computer.";
      case "install":
        return "Could not install the skill. Check that Git is installed and the computer is online.";
      case "remove":
        return "Could not remove the skill.";
    }
  }
}
