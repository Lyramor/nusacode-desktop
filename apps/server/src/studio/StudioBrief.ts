import {
  type StudioAskQuestionsInput,
  type StudioAskQuestionsResult,
  StudioBriefError,
  type StudioWriteBriefInput,
  type StudioWriteBriefResult,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import type * as Schema from "effect/Schema";

import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import { buildStudioBriefPrompt, buildStudioQuestionsPrompt } from "./studioPrompts.ts";

const MAX_QUESTIONS = 4;
const MAX_OPTIONS = 4;

export class StudioBrief extends Context.Service<
  StudioBrief,
  {
    /** What to ask about a rough idea before the brief; nothing when the idea settles it. */
    readonly ask: (
      input: StudioAskQuestionsInput,
    ) => Effect.Effect<StudioAskQuestionsResult, StudioBriefError>;
    /** Turns the idea and the answers into a brief an agent can build from. */
    readonly write: (
      input: StudioWriteBriefInput,
    ) => Effect.Effect<StudioWriteBriefResult, StudioBriefError>;
  }
>()("t3/studio/StudioBrief") {}

const make = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const fileSystem = yield* FileSystem.FileSystem;
  const textGeneration = yield* TextGeneration.TextGeneration;

  const generate = Effect.fn("StudioBrief.generate")(
    function* <A, E>(request: {
      readonly prompt: string;
      readonly outputSchema: Schema.Codec<A, E>;
    }) {
      const { textGenerationModelSelection } = yield* settings.getSettings;
      // Providers run in a working directory; a brief must not read a checkout.
      const cwd = yield* fileSystem.makeTempDirectoryScoped({ prefix: "studio-brief-" });
      return yield* textGeneration.generateStudio({
        ...request,
        cwd,
        modelSelection: textGenerationModelSelection,
        // Someone is waiting, and their own words will do.
        responseTimeout: "60 seconds",
      });
    },
    Effect.scoped,
    Effect.mapError(
      (cause) =>
        new StudioBriefError({
          detail:
            cause._tag === "TextGenerationError"
              ? cause.detail
              : "The model that writes the brief could not be started.",
          cause,
        }),
    ),
  );

  return StudioBrief.of({
    ask: Effect.fn("StudioBrief.ask")(function* (input) {
      const { questions } = yield* generate(buildStudioQuestionsPrompt(input));
      return {
        questions: questions
          .map(({ question, options }) => ({
            question: question.trim(),
            options: [
              ...new Set(options.map((option) => option.trim()).filter((option) => option !== "")),
            ].slice(0, MAX_OPTIONS),
          }))
          .filter(({ question }) => question !== "")
          .slice(0, MAX_QUESTIONS),
      };
    }),
    write: Effect.fn("StudioBrief.write")(function* (input) {
      const { brief } = yield* generate(buildStudioBriefPrompt(input));
      if (brief.trim() !== "") return { brief: brief.trim() };
      return yield* new StudioBriefError({ detail: "The model returned an empty brief." });
    }),
  });
});

export const layer = Layer.effect(StudioBrief, make);
