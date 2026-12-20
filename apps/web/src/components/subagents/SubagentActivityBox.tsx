import { providerCostsByRunId } from "@t3tools/client-runtime/state/context-window";
import type {
  ThreadStructure,
  ThreadStructureVisibleTurnItem,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, RunId } from "@t3tools/contracts";
import { part, plural, T, useGT } from "gt-react";
import { ChevronRightIcon, NetworkIcon, SquareIcon } from "lucide-react";
import { useState } from "react";

import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatProviderCosts } from "~/lib/providerCost";
import { Button } from "../ui/button";
import { SubagentMapDialog } from "./SubagentMapDialog";
import { deriveRunTask, deriveSubagentTasks, summarizeSubagents } from "./subagentTasks";

export interface SubagentActivityBoxProps {
  readonly environmentId: EnvironmentId;
  readonly rows: ReadonlyArray<ThreadStructureVisibleTurnItem>;
  /** The run in progress; the box shows nothing between turns. */
  readonly runId: RunId | null;
  readonly costProjection: Pick<ThreadStructure, "providerTurns" | "attempts"> | null;
  readonly modelLabel: string;
  readonly models: ReadonlyArray<{ readonly slug: string; readonly name: string }>;
  readonly canStop: boolean;
  readonly onStop: () => void;
}

/** Sits above the composer while the current turn has sub-agents, and opens the agent map. */
export function SubagentActivityBox(props: SubagentActivityBoxProps) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tasks = deriveSubagentTasks(props.rows, props.runId);
  if (tasks.length === 0 || props.runId === null) return null;

  const summary = summarizeSubagents(tasks);
  const running = summary.running;
  const queued = summary.queued;
  const settled = summary.completed + summary.failed + summary.stopped;
  const costs =
    props.costProjection === null
      ? undefined
      : providerCostsByRunId(props.costProjection).get(props.runId);
  const headline =
    running > 0
      ? gt`${plural({ count: running }, { one: part`${{ count: running }} agent running`, other: part`${{ count: running }} agents running` })}`
      : gt`${plural({ count: settled }, { one: part`${{ count: settled }} agent done`, other: part`${{ count: settled }} agents done` })}`;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setSelectedId(null);
  };

  return (
    <div
      className="mb-2 flex items-center justify-between gap-2"
      data-testid="subagent-activity-box"
    >
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}>
        <NetworkIcon className="text-primary" />
        <span className="text-foreground">{headline}</span>
        {queued > 0 ? (
          <span className="text-muted-foreground">
            {gt({ context: "sub-agents waiting for a slot" })`${{ queued }} queued`}
          </span>
        ) : null}
        {summary.failed > 0 ? (
          <span className="text-destructive-foreground">
            {gt({ context: "sub-agents that failed" })`${{ failed: summary.failed }} failed`}
          </span>
        ) : null}
        <ChevronRightIcon />
      </Button>
      {props.canStop && running + queued > 0 ? (
        <Button size="xs" variant="ghost-muted" onClick={props.onStop}>
          <SquareIcon />
          <T>Stop</T>
        </Button>
      ) : null}
      <SubagentMapDialog
        open={open}
        onOpenChange={onOpenChange}
        selectedId={selectedId}
        onSelect={setSelectedId}
        environmentId={props.environmentId}
        tasks={tasks}
        root={{
          task: deriveRunTask(props.rows, props.runId),
          modelLabel: props.modelLabel,
          cost:
            costs === undefined || costs.length === 0 ? null : formatProviderCosts(costs, locale),
        }}
        models={props.models}
        canStop={props.canStop}
        onStop={props.onStop}
      />
    </div>
  );
}
