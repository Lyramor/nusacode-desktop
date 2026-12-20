import type { ProviderCost, RunId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { providerCostsByRunId } from "@t3tools/client-runtime/state/context-window";
import type { ThreadStructure } from "@t3tools/client-runtime/state/models";
import { useLocale, useMessages } from "gt-react";
import { useState } from "react";
import type { MessageResolver } from "../../i18n/messages";
import {
  computeStableMessagesTimelineRows,
  handoffRunsSignature,
  type MessagesTimelineRowsInput,
  sameRowsInput,
  deriveMessagesTimelineRowsWithState,
  type StableMessagesTimelineRowsState,
  type MessagesTimelineRow,
} from "./MessagesTimeline.logic";
import { type HandoffTimelineRun } from "./V2LifecycleRow";

const EMPTY_TIMELINE_RUNS: ReadonlyArray<HandoffTimelineRun> = [];

function createHandoffRunsProjector() {
  let source: ReadonlyArray<HandoffTimelineRun> | null = null;
  let signature = "";
  let value: ReadonlyArray<HandoffTimelineRun> = EMPTY_TIMELINE_RUNS;
  return (runs: ReadonlyArray<HandoffTimelineRun>): ReadonlyArray<HandoffTimelineRun> => {
    if (source === runs) return value;
    const nextSignature = handoffRunsSignature(runs);
    if (nextSignature !== signature) {
      signature = nextSignature;
      value = runs.map((run) => ({
        id: run.id,
        ordinal: run.ordinal,
        providerInstanceId: run.providerInstanceId,
        modelSelection: run.modelSelection,
      }));
    }
    source = runs;
    return value;
  };
}

export function useStableHandoffRuns(
  runs: ReadonlyArray<HandoffTimelineRun>,
): ReadonlyArray<HandoffTimelineRun> {
  const [project] = useState(createHandoffRunsProjector);
  return project(runs);
}

export type RunCosts = ReadonlyMap<RunId, ReadonlyArray<ProviderCost>>;
const EMPTY_RUN_COSTS: RunCosts = new Map();

// Costs change only when a turn settles; a new map on every structural update would re-render
// every row through the shared row context.
function createRunCostsProjector() {
  let signature = "";
  let value = EMPTY_RUN_COSTS;
  return (projection: Pick<ThreadStructure, "providerTurns" | "attempts"> | undefined) => {
    const next = projection === undefined ? EMPTY_RUN_COSTS : providerCostsByRunId(projection);
    const nextSignature = JSON.stringify([...next]);
    if (nextSignature !== signature) {
      signature = nextSignature;
      value = next;
    }
    return value;
  };
}

export function useStableRunCosts(
  projection: Pick<ThreadStructure, "providerTurns" | "attempts"> | undefined,
): RunCosts {
  const [project] = useState(createRunCostsProjector);
  return project(projection);
}

/** How long a run's turns took and which model the provider reported for the last of them. */
export interface RunFacts {
  readonly durationMs: number | null;
  readonly model: string | null;
}
export type RunFactsByRun = ReadonlyMap<RunId, RunFacts>;
const EMPTY_RUN_FACTS: RunFactsByRun = new Map();

export function deriveRunFacts(
  projection: Pick<ThreadStructure, "providerTurns" | "attempts">,
): RunFactsByRun {
  const runIdByAttemptId = new Map(
    projection.attempts.map((attempt) => [attempt.id, attempt.runId]),
  );
  const facts = new Map<RunId, { durationMs: number | null; model: string | null }>();
  for (const turn of projection.providerTurns) {
    if (turn.runAttemptId === null) continue;
    const runId = runIdByAttemptId.get(turn.runAttemptId);
    if (runId === undefined) continue;
    const entry = facts.get(runId) ?? { durationMs: null, model: null };
    if (turn.startedAt != null && turn.completedAt != null) {
      const ms = DateTime.toEpochMillis(turn.completedAt) - DateTime.toEpochMillis(turn.startedAt);
      if (ms >= 0) entry.durationMs = (entry.durationMs ?? 0) + ms;
    }
    if (turn.model !== undefined) entry.model = turn.model;
    facts.set(runId, entry);
  }
  return facts;
}

// Like the costs: durations and models settle with a turn, so the map only changes then.
function createRunFactsProjector() {
  let signature = "";
  let value = EMPTY_RUN_FACTS;
  return (projection: Pick<ThreadStructure, "providerTurns" | "attempts"> | undefined) => {
    const next = projection === undefined ? EMPTY_RUN_FACTS : deriveRunFacts(projection);
    const nextSignature = JSON.stringify([...next]);
    if (nextSignature !== signature) {
      signature = nextSignature;
      value = next;
    }
    return value;
  };
}

export function useStableRunFacts(
  projection: Pick<ThreadStructure, "providerTurns" | "attempts"> | undefined,
): RunFactsByRun {
  const [project] = useState(createRunFactsProjector);
  return project(projection);
}

interface TimelineRowsEntry {
  readonly identity: string;
  readonly locale: string;
  readonly projection: ReturnType<typeof deriveMessagesTimelineRowsWithState>;
}

function createRowsProjector() {
  let current: TimelineRowsEntry | undefined;
  // Retain derived rows only while their exact timelineEntries array stays alive.
  const cachedByEntries = new WeakMap<
    MessagesTimelineRowsInput["timelineEntries"],
    TimelineRowsEntry
  >();
  return (
    identity: string,
    locale: string,
    input: MessagesTimelineRowsInput,
    resolve: MessageResolver,
  ) => {
    if (current?.identity !== identity) {
      if (current && current.projection.input.timelineEntries.length > 0) {
        cachedByEntries.set(current.projection.input.timelineEntries, current);
      }
      current = cachedByEntries.get(input.timelineEntries);
    }
    const previous =
      current?.identity === identity && current.locale === locale ? current.projection : null;
    if (previous && sameRowsInput(previous.input, input)) return previous.rows;
    const projection = deriveMessagesTimelineRowsWithState(input, previous, resolve);
    current = { identity, locale, projection };
    return projection.rows;
  };
}

/**
 * Rows derived from the previous projection of the same list, so a streamed
 * text update patches its message rows instead of deriving every row again.
 */
export function useIncrementalTimelineRows(
  identity: string,
  input: MessagesTimelineRowsInput,
): MessagesTimelineRow[] {
  // Keyed on the locale: without a GTProvider, useMessages() returns a new function every render.
  const locale = useLocale();
  const resolve = useMessages();
  const [project] = useState(createRowsProjector);
  return project(identity, locale, { ...input, locale }, resolve);
}

function createStableRowsProjector() {
  let currentIdentity = "";
  let currentSource: MessagesTimelineRow[] | null = null;
  let currentStable: StableMessagesTimelineRowsState = { byId: new Map(), result: [] };
  const cachedBySource = new WeakMap<
    MessagesTimelineRow[],
    { readonly identity: string; readonly stable: StableMessagesTimelineRowsState }
  >();
  return (rows: MessagesTimelineRow[], identity: string): MessagesTimelineRow[] => {
    if (currentIdentity === identity && currentSource === rows) {
      return currentStable.result;
    }
    if (currentIdentity !== identity) {
      if (currentSource && currentSource.length > 0) {
        cachedBySource.set(currentSource, { identity: currentIdentity, stable: currentStable });
      }
      const restored = cachedBySource.get(rows);
      if (restored && restored.identity === identity) {
        currentIdentity = identity;
        currentSource = rows;
        currentStable = restored.stable;
        return currentStable.result;
      }
    }
    const stable = computeStableMessagesTimelineRows(
      rows,
      currentIdentity === identity ? currentStable : { byId: new Map(), result: [] },
    );
    currentIdentity = identity;
    currentSource = rows;
    currentStable = stable;
    return stable.result;
  };
}

export function useStableRows(
  rows: MessagesTimelineRow[],
  identity: string,
): MessagesTimelineRow[] {
  const [project] = useState(createStableRowsProjector);
  return project(rows, identity);
}
