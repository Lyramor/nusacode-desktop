import { PlanId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import type { TimelineEntry } from "../../session-logic";
import type { ProposedPlan } from "../../types";
import { actionableProposedPlan } from "./proposedPlanActions.logic";

const planEntry = (id: string, status: ProposedPlan["status"] = "active"): TimelineEntry => ({
  id: `item-${id}`,
  kind: "proposed-plan",
  createdAt: "2026-12-20T10:00:00.000Z",
  proposedPlan: {
    id: PlanId.make(id),
    runId: null,
    planMarkdown: "1. Add the tab",
    status,
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
  },
});
const planMode = { modeId: "plan", modeIds: ["default", "plan", "ask"] };
const base = {
  timelineEntries: [planEntry("old"), planEntry("latest")],
  phase: "ready" as const,
  sessionMode: planMode,
  approvingPlanId: null,
};

it("offers the buttons on the latest open plan of an idle thread in plan mode only", () => {
  expect(actionableProposedPlan(base)?.id).toBe("latest");
  expect(actionableProposedPlan({ ...base, phase: "running" })).toBeNull();
  expect(actionableProposedPlan({ ...base, phase: "connecting" })).toBeNull();
  expect(
    actionableProposedPlan({ ...base, sessionMode: { ...planMode, modeId: "default" } }),
  ).toBeNull();
  expect(actionableProposedPlan({ ...base, sessionMode: null })).toBeNull();
  // Carried out or replaced: the older plan does not take the buttons back.
  expect(
    actionableProposedPlan({
      ...base,
      timelineEntries: [planEntry("old"), planEntry("latest", "completed")],
    }),
  ).toBeNull();
});

it("keeps the buttons on a plan being approved after the mode switched and the turn began", () => {
  expect(
    actionableProposedPlan({
      ...base,
      phase: "connecting",
      sessionMode: { ...planMode, modeId: "default" },
      approvingPlanId: PlanId.make("latest"),
    })?.id,
  ).toBe("latest");
});
