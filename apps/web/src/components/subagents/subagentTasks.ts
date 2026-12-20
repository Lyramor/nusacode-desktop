import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/models";
import type { OrchestrationV2TurnItem, RunId, ThreadId, TurnItemId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

/**
 * NusaCode's sub-agents reach the desktop as plain ACP tool calls named `task`
 * (pack/extensions/subagents.ts in the engine), projected as `dynamic_tool` turn items
 * with `input = { agent?, prompt }`. There is no separate sub-agent record, so everything
 * here is read back from those items.
 */
const SUBAGENT_TOOL_NAME = "task";
const DEFAULT_SUBAGENT_NAME = "explorer";
/** Mirrors the engine's MAX_CONCURRENT gate; the engine does not report it. */
export const SUBAGENT_MAX_CONCURRENT = 4;

export type SubagentStatus = "running" | "queued" | "completed" | "failed" | "stopped";

type DynamicToolItem = Extract<OrchestrationV2TurnItem, { readonly type: "dynamic_tool" }>;

export interface SubagentTask {
  readonly id: TurnItemId;
  readonly sourceThreadId: ThreadId;
  readonly agent: string;
  readonly instruction: string;
  readonly status: SubagentStatus;
  /** What the engine's updates said about this call; empty for engines that predate them. */
  readonly report: SubagentReport;
  readonly startedAtMs: number | null;
  readonly completedAtMs: number | null;
  readonly item: DynamicToolItem;
}

/** The server keeps this much of a `task` update when it strips tool output for the wire. */
export interface SubagentReport {
  readonly state?: "queued" | "running";
  readonly model?: string;
  readonly tools?: ReadonlyArray<string>;
  readonly toolCalls?: number;
  readonly tokens?: number;
  readonly durationMs?: number;
}

export interface SubagentCounts {
  readonly total: number;
  readonly running: number;
  readonly queued: number;
  readonly completed: number;
  readonly failed: number;
  readonly stopped: number;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isSubagentTaskItem(item: ThreadStructureVisibleTurnItem["item"]): item is DynamicToolItem {
  return item.type === "dynamic_tool" && item.toolName === SUBAGENT_TOOL_NAME;
}

function settledStatus(item: DynamicToolItem): SubagentStatus | null {
  switch (item.status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "cancelled":
    case "interrupted":
      return "stopped";
    default:
      return null;
  }
}

function readReport(item: DynamicToolItem): SubagentReport {
  const report = record(record(item.output)?.subagent);
  if (report === undefined) return {};
  const state = report.state === "queued" || report.state === "running" ? report.state : undefined;
  const model = text(report.model);
  const tools = Array.isArray(report.tools)
    ? report.tools.filter((tool): tool is string => typeof tool === "string")
    : undefined;
  const toolCalls = finiteNumber(report.toolCalls);
  const tokens = finiteNumber(report.tokens);
  const durationMs = finiteNumber(report.durationMs);
  return {
    ...(state === undefined ? {} : { state }),
    ...(model === undefined ? {} : { model }),
    ...(tools === undefined ? {} : { tools }),
    ...(toolCalls === undefined ? {} : { toolCalls }),
    ...(tokens === undefined ? {} : { tokens }),
    ...(durationMs === undefined ? {} : { durationMs }),
  };
}

/**
 * Engines since feat/acp 3e813f2 report `queued` and `running`; that wins when present.
 * Older ones say nothing until the child answers, so a waiting call looks like a started
 * one. Their gate is FIFO in call order with four slots, so the first four unfinished calls
 * run, and a call that sent output is running for certain, as is every call before it.
 */
export function deriveSubagentTasks(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  runId: RunId | null,
): ReadonlyArray<SubagentTask> {
  if (runId === null) return [];
  const items = rows
    .filter((row) => row.item.runId === runId && isSubagentTaskItem(row.item))
    .toSorted((a, b) => a.item.ordinal - b.item.ordinal);

  const unfinished = items.filter((row) => settledStatus(row.item as DynamicToolItem) === null);
  // Calls still streaming their arguments have not reached the gate yet.
  const atGate = unfinished.filter((row) => row.item.status !== "pending");
  const lastWithProgress = atGate.findLastIndex((row) =>
    isRunningForCertain(row.item as DynamicToolItem),
  );
  const slots = Math.max(SUBAGENT_MAX_CONCURRENT, lastWithProgress + 1);
  const runningIds = new Set(atGate.slice(0, slots).map((row) => row.item.id));

  return items.map((row) => {
    const item = row.item as DynamicToolItem;
    const input = record(item.input);
    const report = readReport(item);
    return {
      id: item.id,
      sourceThreadId: row.sourceThreadId,
      agent: text(input?.agent) ?? DEFAULT_SUBAGENT_NAME,
      instruction: text(input?.prompt) ?? "",
      status:
        settledStatus(item) ?? report.state ?? (runningIds.has(item.id) ? "running" : "queued"),
      report,
      startedAtMs: item.startedAt === null ? null : DateTime.toEpochMillis(item.startedAt),
      completedAtMs: item.completedAt === null ? null : DateTime.toEpochMillis(item.completedAt),
      item,
    };
  });
}

// Without a reported state, any output means the child already answered once.
function isRunningForCertain(item: DynamicToolItem): boolean {
  const state = readReport(item).state;
  if (state !== undefined) return state === "running";
  return item.outputOmitted === true || (item.output !== undefined && item.output !== null);
}

export function summarizeSubagents(tasks: ReadonlyArray<SubagentTask>): SubagentCounts {
  const count = (status: SubagentStatus) => tasks.filter((task) => task.status === status).length;
  return {
    total: tasks.length,
    running: count("running"),
    queued: count("queued"),
    completed: count("completed"),
    failed: count("failed"),
    stopped: count("stopped"),
  };
}

/** One line for a list: the instruction's first non-empty line, clipped. */
export function summarizeInstruction(instruction: string, maxLength = 80): string {
  const line =
    instruction
      .split(/\r?\n/u)
      .map((part) => part.trim())
      .find((part) => part !== "") ?? "";
  if (line.length <= maxLength) return line;
  return `${line.slice(0, maxLength - 1).trimEnd()}…`;
}

export interface SubagentResultDetails {
  readonly model?: string;
  readonly tools?: ReadonlyArray<string>;
  readonly tokens?: number;
  readonly toolCalls?: number;
  readonly durationMs?: number;
  /** The child's final answer, or its error line when it failed. */
  readonly text?: string;
}

const RESULT_FOOTER = /\n\[[^\]\n]*\]\s*$/u;

/**
 * Reads the pi tool result the engine sends as `rawOutput`: `{ content, details }`, where
 * `details` carries `{ agent, model, tools?, toolCalls, durationMs?, usage }`. Progress
 * updates carry a running `usage`; only the final result has `durationMs` and the answer.
 */
export function readSubagentResult(output: unknown): SubagentResultDetails {
  const result = record(output);
  if (result === undefined) return {};
  const details = record(result.details);
  const usage = record(details?.usage);
  const tokens =
    finiteNumber(usage?.total) ??
    (usage === undefined
      ? undefined
      : ["input", "cacheRead", "cacheWrite", "output"].reduce(
          (sum, key) => sum + (finiteNumber(usage[key]) ?? 0),
          0,
        ));
  const content = Array.isArray(result.content) ? result.content : [];
  const joined = content
    .map((block) => {
      const entry = record(block);
      return entry?.type === "text" && typeof entry.text === "string" ? entry.text : "";
    })
    .join("");
  // The final answer ends with an English "[agent · tokens · calls]" line meant for the model.
  const answer = text(joined.replace(RESULT_FOOTER, ""));
  const model = text(details?.model);
  const toolCalls = finiteNumber(details?.toolCalls);
  const durationMs = finiteNumber(details?.durationMs);
  const tools = Array.isArray(details?.tools)
    ? details.tools.filter((tool): tool is string => typeof tool === "string")
    : undefined;
  return {
    ...(model === undefined ? {} : { model }),
    ...(tools === undefined ? {} : { tools }),
    ...(tokens === undefined ? {} : { tokens }),
    ...(toolCalls === undefined ? {} : { toolCalls }),
    ...(durationMs === undefined ? {} : { durationMs }),
    ...(answer === undefined ? {} : { text: answer }),
  };
}

/** The main agent's task for the run: the first line of the user message that started it. */
export function deriveRunTask(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  runId: RunId | null,
): string | null {
  if (runId === null) return null;
  const message = rows.find(
    (row) => row.item.runId === runId && row.item.type === "user_message",
  )?.item;
  if (message?.type !== "user_message") return null;
  const summary = summarizeInstruction(message.text);
  return summary === "" ? null : summary;
}

/**
 * The engine names child models by their full id (`nusagate/deepseek-v4.1-flash`), while the
 * provider's model list may drop the gateway prefix. Unknown ids show without the prefix.
 */
export function subagentModelLabel(
  model: string,
  models: ReadonlyArray<{ readonly slug: string; readonly name: string }>,
): string {
  const bare = model.slice(model.lastIndexOf("/") + 1);
  const known = models.find(
    (entry) => entry.slug === model || entry.slug === bare || entry.slug.endsWith(`/${bare}`),
  );
  return known?.name ?? bare;
}
