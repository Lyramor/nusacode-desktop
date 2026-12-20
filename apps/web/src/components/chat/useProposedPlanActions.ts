import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, PlanId, RuntimeMode, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { useGT, useMessages } from "gt-react";
import { useRef, useState } from "react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { newMessageId } from "~/lib/utils";
import type { TimelineEntry } from "../../session-logic";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { DEFAULT_INTERACTION_MODE, type SessionPhase } from "../../types";
import { stackedThreadToast, toastManager } from "../ui/toast";
import {
  type ComposerSessionModeState,
  SESSION_MODE_DEFAULT,
  SESSION_MODE_PLAN,
} from "./composerSessionMode";
import { actionableProposedPlan } from "./proposedPlanActions.logic";
import type { ProposedPlanActions } from "./ProposedPlanCardActions";

// Module scope: React Compiler reads a capitalized call inside a hook as a component.
const DeclinedPlanIdSchema = Schema.NullOr(Schema.String);

/**
 * The buttons on a thread's latest proposed plan. They show only while the plan is still open,
 * the composer is in plan mode and no turn runs, because approving starts a paid turn.
 */
export function useProposedPlanActions(input: {
  readonly environmentId: EnvironmentId;
  /** Null until the thread exists on the server. */
  readonly threadId: ThreadId | null;
  readonly threadKey: string | null;
  readonly canOperate: boolean;
  readonly phase: SessionPhase;
  readonly runtimeMode: RuntimeMode;
  readonly timelineEntries: ReadonlyArray<TimelineEntry>;
  readonly sessionMode: ComposerSessionModeState | null;
  readonly focusComposer: () => void;
}): ProposedPlanActions | null {
  const gt = useGT();
  const messages = useMessages();
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn, {
    reportFailure: false,
  });
  const [approvingPlanId, setApprovingPlanId] = useState<PlanId | null>(null);
  // State lags a double click by a render; the ref does not.
  const approvingRef = useRef(false);
  // One plan per thread can be declined at a time: only the latest one has buttons.
  const [declinedPlanId, setDeclinedPlanId] = useLocalStorage(
    `t3code:proposed-plan-declined:${input.threadKey ?? "none"}`,
    null,
    DeclinedPlanIdSchema,
  );

  const { threadId, sessionMode } = input;
  const plan = actionableProposedPlan({ ...input, approvingPlanId });
  if (!plan || threadId === null || !input.canOperate) return null;

  const approve = async () => {
    if (approvingRef.current || sessionMode === null) return;
    approvingRef.current = true;
    setApprovingPlanId(plan.id);
    // The turn carries the default mode itself, so it never runs under plan mode whatever order
    // the server sees the composer's own mode change in.
    const modelSelection = sessionMode.select(SESSION_MODE_DEFAULT);
    const result = await startThreadTurn({
      environmentId: input.environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: gt`Carry out the plan above.`,
          attachments: [],
        },
        ...(modelSelection === null ? {} : { modelSelection }),
        runtimeMode: input.runtimeMode,
        interactionMode: DEFAULT_INTERACTION_MODE,
        // Queued rather than started, so a turn that began meanwhile is never interrupted.
        dispatchMode: "queue",
        // Marks the plan as carried out, and the server refuses a plan that no longer is open.
        sourceProposedPlan: { threadId, planId: plan.id },
      },
    });
    approvingRef.current = false;
    setApprovingPlanId(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      // Nothing ran, so the composer goes back to the mode the plan was written in.
      sessionMode.select(SESSION_MODE_PLAN);
      const error = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not run the plan`,
          description: thrownErrorMessage(error, messages) ?? gt`Try again.`,
        }),
      );
    }
  };

  return {
    planId: plan.id,
    declined: declinedPlanId === plan.id,
    approving: approvingPlanId === plan.id,
    onApprove: () => void approve(),
    onRevise: input.focusComposer,
    onDecline: () => setDeclinedPlanId(plan.id),
    onUndoDecline: () => setDeclinedPlanId(null),
  };
}
