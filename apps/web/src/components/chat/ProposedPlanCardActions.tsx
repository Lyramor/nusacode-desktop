import type { PlanId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";

import { Button } from "../ui/button";

/** What the latest plan of an idle thread in plan mode offers; see useProposedPlanActions. */
export interface ProposedPlanActions {
  readonly planId: PlanId;
  /** The user turned this plan down; the card says so in place of the buttons. */
  readonly declined: boolean;
  /** An approval is on its way to the server. */
  readonly approving: boolean;
  readonly onApprove: () => void;
  readonly onRevise: () => void;
  readonly onDecline: () => void;
  readonly onUndoDecline: () => void;
}

export function ProposedPlanCardActions({ actions }: { actions: ProposedPlanActions }) {
  const gt = useGT();
  if (actions.declined) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
        <span>
          <T>You declined this plan. Plan mode stays on.</T>
        </span>
        <Button size="xs" variant="ghost" onClick={actions.onUndoDecline}>
          <T>Undo</T>
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2" data-proposed-plan-actions="">
      {/* Runs a paid turn, so it only ever fires from this click and waits out a send in flight. */}
      <Button
        size="sm"
        disabled={actions.approving}
        aria-busy={actions.approving || undefined}
        onClick={actions.onApprove}
      >
        {gt`Approve and run`}
      </Button>
      <Button size="sm" variant="outline" onClick={actions.onRevise}>
        <T>Revise plan</T>
      </Button>
      <Button size="sm" variant="ghost" onClick={actions.onDecline}>
        {gt({ context: "verb, turns down the agent's proposed plan" })`Decline`}
      </Button>
    </div>
  );
}
