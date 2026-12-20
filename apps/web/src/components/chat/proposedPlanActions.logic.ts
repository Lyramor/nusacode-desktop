import type { PlanId } from "@t3tools/contracts";

import type { TimelineEntry } from "../../session-logic";
import type { ProposedPlan, SessionPhase } from "../../types";
import {
  type ComposerSessionModeState,
  SESSION_MODE_DEFAULT,
  SESSION_MODE_PLAN,
} from "./composerSessionMode";

type ProposedPlanEntry = Extract<TimelineEntry, { kind: "proposed-plan" }>;

const isProposedPlanEntry = (entry: TimelineEntry): entry is ProposedPlanEntry =>
  entry.kind === "proposed-plan";

/**
 * The plan that gets buttons: the thread's latest, while it is still open, the composer is in
 * plan mode and no turn runs. A plan being approved keeps them, disabled, until its turn starts.
 */
export function actionableProposedPlan(input: {
  readonly timelineEntries: ReadonlyArray<TimelineEntry>;
  readonly phase: SessionPhase;
  readonly sessionMode: Pick<ComposerSessionModeState, "modeId" | "modeIds"> | null;
  readonly approvingPlanId: PlanId | null;
}): ProposedPlan | null {
  const plan = input.timelineEntries.findLast(isProposedPlanEntry)?.proposedPlan;
  if (!plan || plan.status !== "active") return null;
  if (input.approvingPlanId === plan.id) return plan;
  const idle = input.phase !== "running" && input.phase !== "connecting";
  const planMode =
    input.sessionMode !== null &&
    input.sessionMode.modeId === SESSION_MODE_PLAN &&
    input.sessionMode.modeIds.includes(SESSION_MODE_DEFAULT);
  return idle && planMode ? plan : null;
}
