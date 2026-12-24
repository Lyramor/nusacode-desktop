import { Link } from "@tanstack/react-router";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { T } from "gt-react";
import { ClapperboardIcon } from "lucide-react";
import { useState } from "react";

import { useAssetUrlState } from "~/assets/assetUrls";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useProject, useVisibleThreadShells } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";

import { workspaceAssetResource } from "../files/filePreviewMode";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import {
  NO_STUDIO_VIDEOS,
  STUDIO_FORMATS,
  STUDIO_VIDEOS_KEY,
  type StudioVideo,
  StudioVideoList,
} from "./studio.logic";

// Each tile runs its film's page to draw one frame, so only the latest are shown.
const SHOWN_VIDEOS = 8;

type ThreadShell = ReturnType<typeof useVisibleThreadShells>[number];

/** The videos started in Studio on this client, as frames of the films themselves. */
export function StudioVideos({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const [videos] = useLocalStorage(STUDIO_VIDEOS_KEY, NO_STUDIO_VIDEOS, StudioVideoList);
  const shells = useVisibleThreadShells();
  const shown = videos
    .flatMap((video) => {
      const shell = shells.find(
        (entry) =>
          entry.id === video.threadId &&
          entry.environmentId === video.environmentId &&
          entry.environmentId === environmentId &&
          entry.archivedAt === null,
      );
      return shell === undefined ? [] : [{ video, shell }];
    })
    .slice(0, SHOWN_VIDEOS);
  if (shown.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="studio-videos">
      <h2 id="studio-videos" className="text-base font-medium">
        <T>Your videos</T>
      </h2>
      <ul className="-m-1 flex gap-4 overflow-x-auto p-1">
        {shown.map(({ video, shell }) => (
          <li key={video.threadId} className="shrink-0">
            <StudioVideoTile video={video} shell={shell} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function StudioVideoTile({
  video,
  shell,
}: {
  readonly video: StudioVideo;
  readonly shell: ThreadShell;
}) {
  const threadRef = scopeThreadRef(shell.environmentId, shell.id);
  const project = useProject(scopeProjectRef(shell.environmentId, shell.projectId));
  const workspaceRoot = shell.worktreePath ?? project?.workspaceRoot ?? null;
  // Held while Studio is open: a working agent would otherwise reload the tile at every step.
  const [revision] = useState(shell.updatedAt);
  const page = useAssetUrlState(
    shell.environmentId,
    workspaceRoot === null
      ? null
      : workspaceAssetResource({
          kind: "workspace-file",
          threadRef,
          draft: false,
          workspaceRoot,
          absolutePath: `${workspaceRoot}/${video.folder}/index.html`,
        }),
    revision,
  );
  const { width, height } = STUDIO_FORMATS[video.format];
  return (
    <Link
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(threadRef)}
      className="group flex w-min flex-col gap-2 rounded-lg outline-none"
    >
      <span
        className="relative flex h-52 items-center justify-center overflow-hidden rounded-lg bg-black text-white/40"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <ClapperboardIcon aria-hidden className="size-5" />
        {page._tag === "Success" ? (
          <iframe
            // player.js (studioSkillFiles.ts) draws one frame without its controls for this.
            src={`${page.url}#still`}
            title={shell.title}
            tabIndex={-1}
            inert
            loading="lazy"
            sandbox="allow-scripts"
            className="absolute inset-0 size-full border-0"
          />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="line-clamp-2 text-sm wrap-anywhere group-hover:text-primary-text group-focus-visible:text-primary-text group-focus-visible:underline">
          {shell.title}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          <RelativeTimeLabel timestamp={shell.updatedAt} />
        </span>
      </span>
    </Link>
  );
}
