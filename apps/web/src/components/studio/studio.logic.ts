import {
  EnvironmentId,
  type StudioAnswer,
  type StudioReferences,
  StudioVideoFormat,
  ThreadId,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

export const STUDIO_FORMATS = {
  "9:16": { width: 1080, height: 1920, panelWidth: 640 },
  "16:9": { width: 1920, height: 1080, panelWidth: 1600 },
  "1:1": { width: 1080, height: 1080, panelWidth: 900 },
} as const satisfies Record<StudioVideoFormat, unknown>;
export type StudioFormat = StudioVideoFormat;

const StudioVideo = Schema.Struct({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  folder: Schema.String,
  format: StudioVideoFormat,
});
export type StudioVideo = typeof StudioVideo.Type;

// shortcut: kept per client, so a video started on another device is only in the thread list;
// have the server list them if people miss that.
export const STUDIO_VIDEOS_KEY = "nusacode:studio-videos";
export const StudioVideoList = Schema.Array(StudioVideo);
export const NO_STUDIO_VIDEOS: ReadonlyArray<StudioVideo> = [];
const REMEMBERED_VIDEOS = 50;

export const rememberStudioVideo =
  (video: StudioVideo) =>
  (videos: ReadonlyArray<StudioVideo>): ReadonlyArray<StudioVideo> =>
    [video, ...videos].slice(0, REMEMBERED_VIDEOS);

/** The video's folder in its workspace. `id` keeps two videos with the same words apart. */
export function studioVideoFolder(description: string, id: string): string {
  const words = description
    .normalize("NFKD")
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.slice(0, 4)
    .join("-")
    .slice(0, 40);
  return `videos/${words ?? "video"}-${id}`;
}

/** The page Studio plays beside the chat, which does not exist until the agent writes it. */
export const isStudioVideoPage = (path: string): boolean =>
  /(?:^|[\\/])videos[\\/][^\\/]+[\\/]index\.html$/i.test(path);

/** The link as typed, with the scheme people leave out; null when it is not one. */
export const studioReferenceLink = (typed: string): string | null => {
  const text = typed.trim();
  const link = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return !/\s/.test(text) && URL.canParse(link) && new URL(link).hostname.includes(".")
    ? link
    : null;
};

/** What to call the page's tab: the words its folder was named with. */
export const studioVideoName = (path: string): string =>
  path
    .split(/[\\/]/)
    .at(-2)
    ?.replace(/-[a-z0-9]{4}$/, "")
    .replaceAll("-", " ") ?? path;

/** The shape the page's video will have, for a page this client started. */
export const studioFormatOf = (
  path: string,
  videos: ReadonlyArray<StudioVideo>,
): StudioFormat | undefined => {
  const page = path.replaceAll("\\", "/");
  return videos.find((video) => page.endsWith(`${video.folder}/index.html`))?.format;
};

const ADDED = /\s*\n\s*Format: (?:9:16|16:9|1:1), \d+x\d+\s[^]*$/;
/** A Studio prompt's own words, without what studioPrompt adds: a thread's first title. */
export const withoutStudioBrief = (prompt: string): string => prompt.replace(ADDED, "");

/**
 * Names skills by file, not by name: agents look in different folders for skills, but every one
 * can read a file.
 */
export function studioPrompt(input: {
  readonly description: string;
  readonly answers: ReadonlyArray<StudioAnswer>;
  /** The description and answers worked out by a model, when there is one. */
  readonly brief: string | null;
  readonly references: StudioReferences;
  readonly format: StudioFormat;
  readonly folder: string;
  readonly skillFiles: ReadonlyArray<string>;
}): string {
  const { width, height } = STUDIO_FORMATS[input.format];
  const { pictures, link } = input.references;
  const references = [...(pictures > 0 ? ["the attached pictures"] : []), ...(link ? [link] : [])];
  return [
    input.description.trim(),
    "",
    `Format: ${input.format}, ${width}x${height}`,
    `Folder: ${input.folder} (I watch its index.html beside this chat)`,
    "Read these skills first and follow them:",
    ...input.skillFiles.map((file) => `- ${file}`),
    ...(references.length === 0
      ? []
      : ["", `References for the look and the motion, not to copy: ${references.join(" and ")}`]),
    // Last, because the composer opens at its end: on the line that says what is still missing.
    ...(input.brief === null
      ? input.answers.length === 0
        ? []
        : ["", ...input.answers.map(({ question, answer }) => `- ${question} ${answer}`)]
      : [
          "",
          "Brief, written from my words at the top. Where the two differ, my words win.",
          input.brief,
        ]),
  ].join("\n");
}
