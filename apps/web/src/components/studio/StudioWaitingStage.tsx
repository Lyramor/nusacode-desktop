import { T } from "gt-react";

import { useLocalStorage } from "~/hooks/useLocalStorage";

import {
  NO_STUDIO_VIDEOS,
  STUDIO_FORMATS,
  STUDIO_VIDEOS_KEY,
  studioFormatOf,
  StudioVideoList,
} from "./studio.logic";

/**
 * The player before the agent has written a page to play. Its ground, margins and frame match
 * player.js (studioSkillFiles.ts), so the first draft appears where the empty frame was.
 */
export function StudioWaitingStage({ path }: { readonly path: string }) {
  const [videos] = useLocalStorage(STUDIO_VIDEOS_KEY, NO_STUDIO_VIDEOS, StudioVideoList);
  const { width, height } = STUDIO_FORMATS[studioFormatOf(path, videos) ?? "16:9"];
  return (
    <div className="flex min-h-0 flex-1 bg-black px-3 pt-3 pb-14 text-white">
      <div className="@container-size flex min-w-0 flex-1 items-center justify-center">
        <div
          role="status"
          className="flex flex-col items-center justify-center gap-1.5 rounded-md bg-white/8 p-6 text-center text-sm"
          style={{
            aspectRatio: `${width} / ${height}`,
            width: `min(100cqw, ${(100 * width) / height}cqh)`,
          }}
        >
          <p className="font-medium">
            <T>Your video plays here</T>
          </p>
          <p className="max-w-64 text-balance text-white/60">
            <T>It appears with the agent's first draft and updates after every change.</T>
          </p>
        </div>
      </div>
    </div>
  );
}
