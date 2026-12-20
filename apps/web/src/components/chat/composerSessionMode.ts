import type { ModelSelection } from "@t3tools/contracts";
import { useRef, useState } from "react";

import { useStableCallback } from "../../hooks/useStableCallback";

/** The agent session modes the NusaCode engine offers over ACP. */
export const SESSION_MODE_DEFAULT = "default";
export const SESSION_MODE_PLAN = "plan";

/** The composer's segmented mode control, as the rest of the chat view sees it. */
export interface ComposerSessionModeState {
  readonly modeId: string;
  readonly modeIds: ReadonlyArray<string>;
  /**
   * Picks a mode exactly as a click on its segment does, and returns the selection the next
   * turn should run on, or null when the composer has no model to pair it with.
   */
  readonly select: (modeId: string) => ModelSelection | null;
}

/** How the control tells its chat view what it shows; null when it shows nothing. */
export type ComposerSessionModeReport = (
  owner: string,
  state: ComposerSessionModeState | null,
) => void;

/**
 * The mode control a chat view's composer shows. The composer can mount its controls twice (the
 * footer and the collapsed resting row), so each copy reports under its own id and the view keeps
 * whichever is still mounted.
 */
export function useReportedComposerSessionMode() {
  const reports = useRef(new Map<string, ComposerSessionModeState>());
  const [state, setState] = useState<ComposerSessionModeState | null>(null);
  const report = useStableCallback<Parameters<ComposerSessionModeReport>, void>((owner, next) => {
    if (next === null) reports.current.delete(owner);
    else reports.current.set(owner, next);
    setState([...reports.current.values()].at(-1) ?? null);
  });
  return [state, report] as const;
}
