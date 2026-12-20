import { Link } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import { isListedThreadLineage, type ScopedProjectRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { MessageCircleIcon } from "lucide-react";

import { useVisibleThreadShells } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";

const RECENT_THREAD_LIMIT = 3;

/** The project's last opened threads, listed under the composer of a new thread. */
export function DraftRecentThreads({ projectRef }: { readonly projectRef: ScopedProjectRef }) {
  const gt = useGT();
  const shells = useVisibleThreadShells();
  // A thread nobody opened since the server started tracking visits falls back to its last
  // change, so it still finds its place in the list.
  const openedAt = (shell: (typeof shells)[number]) => shell.lastVisitedAt ?? shell.updatedAt;
  const recent = shells
    .filter(
      (shell) =>
        shell.environmentId === projectRef.environmentId &&
        shell.projectId === projectRef.projectId &&
        shell.archivedAt === null &&
        isListedThreadLineage(shell.lineage),
    )
    .toSorted((left, right) => openedAt(right).localeCompare(openedAt(left)))
    .slice(0, RECENT_THREAD_LIMIT);
  if (recent.length === 0) return null;

  return (
    <section
      aria-label={gt({ context: "new thread screen" })`Recently opened`}
      className="flex flex-col"
    >
      <h2 className="pb-2 text-muted-foreground text-xs">
        {gt({ context: "new thread screen" })`Recently opened`}
      </h2>
      <ul className="flex flex-col border-border border-t">
        {recent.map((shell) => {
          const status = resolveThreadListRowStatus(shell);
          const running = status === "preparing" || status === "working";
          return (
            <li key={`${shell.environmentId}:${shell.id}`} className="border-border border-b">
              <Link
                to="/$environmentId/$threadId"
                params={buildThreadRouteParams(scopeThreadRef(shell.environmentId, shell.id))}
                className="flex h-10 items-center gap-2.5 rounded-sm px-0.5 text-foreground text-sm hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <MessageCircleIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{shell.title}</span>
                <span
                  className={
                    running
                      ? "shrink-0 text-primary text-xs"
                      : "shrink-0 text-muted-foreground text-xs tabular-nums"
                  }
                >
                  {running ? (
                    gt({ context: "thread status in the recently opened list" })`Running`
                  ) : (
                    <RelativeTimeLabel timestamp={openedAt(shell)} />
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
