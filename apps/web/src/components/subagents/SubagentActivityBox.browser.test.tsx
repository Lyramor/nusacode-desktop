import {
  EnvironmentId,
  RunId,
  ThreadId,
  TurnItemId,
  type OrchestrationV2ProjectedTurnItem,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { SubagentActivityBox } from "./SubagentActivityBox";

const threadId = ThreadId.make("thread");
const runId = RunId.make("run");
const at = DateTime.makeUnsafe("2026-12-20T10:00:00Z");
const places = ["apps/web", "apps/server", "packages/contracts", "packages/shared", "apps/desktop"];

function taskRow(ordinal: number, prompt: string, agent = "explorer", output?: unknown) {
  const item = {
    id: TurnItemId.make(`task-${ordinal}`),
    threadId,
    runId,
    nodeId: null,
    providerThreadId: null,
    providerTurnId: null,
    nativeItemRef: null,
    parentItemId: null,
    ordinal,
    status: "running",
    title: null,
    startedAt: at,
    completedAt: null,
    updatedAt: at,
    type: "dynamic_tool",
    toolName: "task",
    input: { agent, prompt },
    ...(output === undefined ? {} : { output, outputOmitted: true }),
  } as const;
  return {
    position: ordinal,
    visibility: "local",
    sourceThreadId: threadId,
    sourceItemId: item.id,
    item,
  } satisfies OrchestrationV2ProjectedTurnItem;
}

// The first call reports its state like current engines; the rest are guessed from the queue
// order like older ones.
const rows = [
  taskRow(1, `Cari pemakaian ProviderCost di ${places[0]}`, "explorer", {
    subagent: { state: "running", tokens: 18_200 },
  }),
  ...places
    .slice(1)
    .map((place, index) => taskRow(index + 2, `Cari pemakaian ProviderCost di ${place}`)),
  taskRow(6, "Periksa tes yang terdampak", "reviewer", {
    subagent: { state: "queued", model: "nusagate/deepseek-v4.1-flash", tools: ["read", "grep"] },
  }),
];

function box(props: { runId?: RunId | null; onStop?: () => void } = {}) {
  return (
    <SubagentActivityBox
      environmentId={EnvironmentId.make("environment")}
      rows={rows}
      runId={props.runId === undefined ? runId : props.runId}
      costProjection={null}
      modelLabel="GPT-6 Luna"
      models={[]}
      canStop
      onStop={props.onStop ?? vi.fn()}
    />
  );
}

describe("SubagentActivityBox", () => {
  it("shows running and queued sub-agents and opens the agent map", async () => {
    const onStop = vi.fn();
    await using screen = await render(box({ onStop }), { locale: "id", router: false });
    await expect.element(screen.getByText("4 agent berjalan")).toBeVisible();
    await expect.element(screen.getByText("2 antre")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: /4 agent berjalan/u }));
    const dialog = page.getByRole("dialog");
    await expect.element(dialog.getByText("Peta agent")).toBeVisible();
    await expect
      .element(
        dialog.getByText("6 sub-agent dari agent utama. Klik salah satu untuk melihat detailnya."),
      )
      .toBeVisible();
    await expect.element(dialog.getByRole("listitem")).toHaveLength(6);
    await expect.element(dialog.getByText("Antre").first()).toBeVisible();
    // Numbers follow the regional format, not the UI language.
    await expect.element(dialog.getByText(/^18[.,]2\s?(?:K|rb) token$/u)).toBeVisible();

    await userEvent.click(dialog.getByRole("button", { name: "Hentikan semua" }));
    expect(onStop).toHaveBeenCalledTimes(1);

    await userEvent.click(dialog.getByRole("button", { name: /reviewer/u }));
    await expect.element(dialog.getByText("Instruksi dari agent utama")).toBeVisible();
    await expect.element(dialog.getByText("Periksa tes yang terdampak").first()).toBeVisible();
    const tools = dialog.getByRole("list", { name: "Tool yang boleh dipakai" });
    await expect.element(tools.getByText("read")).toBeVisible();
    await expect.element(tools.getByText("grep")).toBeVisible();
    await expect.element(dialog.getByText("deepseek-v4.1-flash")).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Semua agent" }));
    await expect.element(dialog.getByText("Peta agent")).toBeVisible();
  });

  it("stays hidden between turns", async () => {
    await using screen = await render(box({ runId: null }), { router: false });
    expect(screen.container.querySelector("[data-testid=subagent-activity-box]")).toBeNull();
  });
});
