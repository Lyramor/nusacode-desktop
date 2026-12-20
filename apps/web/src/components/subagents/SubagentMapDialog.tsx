import type { EnvironmentId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { part, plural, T, useGT, Var } from "gt-react";
import { ArrowLeftIcon, SquareIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { useTurnItemDetail } from "~/state/queries";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Separator } from "../ui/separator";
import { SubagentStatusDot, SubagentStatusText, useSubagentFormatters } from "./SubagentStatus";
import {
  readSubagentResult,
  SUBAGENT_MAX_CONCURRENT,
  subagentModelLabel,
  summarizeInstruction,
  type SubagentResultDetails,
  type SubagentTask,
} from "./subagentTasks";

export interface SubagentRoot {
  /** The run's request, or null when its user message is not loaded. */
  readonly task: string | null;
  readonly modelLabel: string;
  /** Formatted cost of the run so far, when the engine reported one. */
  readonly cost: string | null;
}

export interface SubagentMapDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
  readonly environmentId: EnvironmentId;
  readonly tasks: ReadonlyArray<SubagentTask>;
  readonly root: SubagentRoot;
  readonly models: ReadonlyArray<{ readonly slug: string; readonly name: string }>;
  readonly canStop: boolean;
  readonly onStop: () => void;
}

export function SubagentMapDialog(props: SubagentMapDialogProps) {
  const selected = props.tasks.find((task) => task.id === props.selectedId) ?? null;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogPopup className={selected === null ? "max-w-5xl" : "max-w-[560px]"}>
        {selected === null ? (
          <SubagentMapView {...props} />
        ) : (
          <SubagentDetailView
            task={selected}
            root={props.root}
            environmentId={props.environmentId}
            models={props.models}
            onBack={() => props.onSelect(null)}
          />
        )}
      </DialogPopup>
    </Dialog>
  );
}

function useSubagentResult(
  environmentId: EnvironmentId,
  task: SubagentTask,
): SubagentResultDetails {
  // Live numbers ride on the wire summary; only the answer needs the full item, once settled.
  const fetches = task.status === "completed" || task.status === "failed";
  const detail = useTurnItemDetail(
    fetches
      ? {
          environmentId,
          threadId: task.sourceThreadId,
          itemId: task.id,
          revision: DateTime.formatIso(task.item.updatedAt),
        }
      : null,
  );
  const item = detail.data?.item;
  const fetched = item?.type === "dynamic_tool" ? readSubagentResult(item.output) : {};
  return { ...task.report, ...fetched };
}

function SubagentMapView(props: SubagentMapDialogProps) {
  const gt = useGT();
  const count = props.tasks.length;
  const active = props.tasks.some((task) => task.status === "running" || task.status === "queued");
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Agent map</T>
        </DialogTitle>
        <DialogDescription>
          {gt`${plural({ count }, { one: part`${{ count }} sub-agent`, other: part`${{ count }} sub-agents` })} from the main agent. Pick one to see its details.`}
        </DialogDescription>
      </DialogHeader>
      <Separator />
      <DialogPanel>
        <div className="flex flex-col items-stretch gap-4 py-4 sm:flex-row sm:items-center sm:gap-0">
          <div className="min-w-0 sm:w-72 sm:shrink-0">
            <div className="rounded-xl border bg-muted px-4 py-3">
              <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
                <SubagentStatusDot status={active ? "running" : "completed"} />
                <span className="truncate">{props.root.task ?? gt`Main agent`}</span>
              </p>
              <p className="mt-1 flex flex-wrap gap-x-3 ps-4 font-mono text-xs text-muted-foreground tabular-nums">
                <span>{props.root.modelLabel}</span>
                {props.root.cost === null ? null : <span>{props.root.cost}</span>}
              </p>
            </div>
          </div>
          <span aria-hidden className="hidden w-6 shrink-0 border-t sm:block" />
          <ol
            aria-label={gt`Sub-agents`}
            className="m-0 flex min-w-0 flex-1 list-none flex-col p-0 sm:max-w-md"
          >
            {props.tasks.map((task) => (
              <li
                key={task.id}
                className="relative py-1 ps-6 before:absolute before:start-0 before:top-1/2 before:w-6 before:border-t before:border-border after:absolute after:inset-y-0 after:start-0 after:border-s after:border-border first:after:top-1/2 last:after:bottom-1/2"
              >
                <SubagentCard task={task} onOpen={() => props.onSelect(task.id)} />
              </li>
            ))}
          </ol>
        </div>
      </DialogPanel>
      <DialogFooter className="items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          <T>
            At most <Var>{SUBAGENT_MAX_CONCURRENT}</Var> agents run at once. The rest wait in the
            queue.
          </T>
        </p>
        {props.canStop && active ? (
          <Button size="sm" variant="ghost-destructive" onClick={props.onStop}>
            <SquareIcon />
            <T>Stop all</T>
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}

function SubagentCard(props: { readonly task: SubagentTask; readonly onOpen: () => void }) {
  const { task } = props;
  const format = useSubagentFormatters();
  const result = task.report;
  const settledMs =
    task.startedAtMs !== null && task.completedAtMs !== null
      ? task.completedAtMs - task.startedAtMs
      : undefined;
  const durationMs = result.durationMs ?? settledMs;
  return (
    <button
      type="button"
      onClick={props.onOpen}
      className={cn(
        "flex w-full min-w-0 items-start gap-3 rounded-xl border bg-card px-4 py-3 text-start transition-colors",
        "hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        task.status === "running" && "border-primary/40",
      )}
    >
      <SubagentStatusDot status={task.status} className="mt-1.5" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm text-foreground">
          <span className="font-medium">{task.agent}</span>
          {": "}
          {summarizeInstruction(task.instruction)}
        </span>
        {task.status === "queued" ? (
          <span className="text-xs text-muted-foreground">
            <T>
              Waiting for a free slot, at most <Var>{SUBAGENT_MAX_CONCURRENT}</Var> at once
            </T>
          </span>
        ) : durationMs === undefined && result.tokens === undefined ? null : (
          <span className="flex flex-wrap gap-x-3 font-mono text-xs text-muted-foreground tabular-nums">
            {durationMs === undefined ? null : <span>{format.duration(durationMs)}</span>}
            {result.tokens === undefined ? null : <span>{format.tokens(result.tokens)}</span>}
          </span>
        )}
      </span>
      {task.status === "running" || task.status === "completed" ? null : (
        <SubagentStatusText status={task.status} />
      )}
    </button>
  );
}

function SubagentDetailView(props: {
  readonly task: SubagentTask;
  readonly root: SubagentRoot;
  readonly environmentId: EnvironmentId;
  readonly models: SubagentMapDialogProps["models"];
  readonly onBack: () => void;
}) {
  const { task } = props;
  const gt = useGT();
  const format = useSubagentFormatters();
  const result = useSubagentResult(props.environmentId, task);
  const settled = task.status === "completed" || task.status === "failed";
  const facts: Array<{ readonly label: string; readonly value: string }> = [];
  if (result.model !== undefined) {
    facts.push({ label: gt`Model`, value: subagentModelLabel(result.model, props.models) });
  }
  if (result.tokens !== undefined) {
    facts.push({ label: gt`Tokens`, value: format.tokens(result.tokens) });
  }
  if (result.durationMs !== undefined) {
    facts.push({ label: gt`Duration`, value: format.duration(result.durationMs) });
  }
  const toolCalls = result.toolCalls;
  return (
    <>
      <div className="flex min-h-12 items-center gap-3 border-b ps-3 pe-12">
        <Button size="sm" variant="ghost-muted" onClick={props.onBack}>
          <ArrowLeftIcon />
          <T>All agents</T>
        </Button>
        <span aria-hidden className="h-4 border-s" />
        <span className="min-w-0 truncate text-sm font-medium text-foreground">{task.agent}</span>
        <span className="ms-auto flex items-center gap-2">
          <SubagentStatusDot status={task.status} />
          <SubagentStatusText status={task.status} />
        </span>
      </div>
      <DialogHeader>
        <DialogTitle>{summarizeInstruction(task.instruction)}</DialogTitle>
        {props.root.task === null ? null : (
          <DialogDescription>
            <T>
              Branched from <Var>{props.root.task}</Var>
            </T>
          </DialogDescription>
        )}
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-5">
          {facts.length === 0 ? null : (
            <dl className="m-0 grid grid-cols-3 gap-2">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0 rounded-lg bg-muted px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                  <dd className="m-0 truncate text-sm text-foreground tabular-nums">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <DetailSection title={gt`Instructions from the main agent`}>
            <p className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg border px-3 py-2.5 text-sm text-foreground">
              {task.instruction}
            </p>
          </DetailSection>
          {result.tools === undefined ? null : (
            <DetailSection title={gt`Tools it may use`}>
              {result.tools.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  <T>None. It can only answer from the instructions.</T>
                </p>
              ) : (
                <ul
                  aria-label={gt`Tools it may use`}
                  className="m-0 flex list-none flex-wrap gap-1.5 p-0"
                >
                  {result.tools.map((tool) => (
                    <li
                      key={tool}
                      className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
                    >
                      {tool}
                    </li>
                  ))}
                </ul>
              )}
            </DetailSection>
          )}
          {toolCalls === undefined ? null : (
            <DetailSection title={gt`Steps`}>
              <p className="text-sm text-muted-foreground">
                {settled
                  ? gt`Used ${{ toolCalls }} tool calls.`
                  : gt`${{ toolCalls }} tool calls so far.`}
              </p>
            </DetailSection>
          )}
          {settled && result.text !== undefined ? (
            <DetailSection title={task.status === "failed" ? gt`Error` : gt`Answer`}>
              <p
                className={cn(
                  "max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-2.5 text-sm",
                  task.status === "failed" ? "text-destructive-foreground" : "text-foreground",
                )}
              >
                {result.text}
              </p>
            </DetailSection>
          ) : null}
        </div>
      </DialogPanel>
      <DialogFooter>
        <p className="me-auto text-xs text-muted-foreground">
          <T>This sub-agent does not see your conversation. Its answer goes to the main agent.</T>
        </p>
      </DialogFooter>
    </>
  );
}

function DetailSection(props: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">{props.title}</h3>
      {props.children}
    </section>
  );
}
