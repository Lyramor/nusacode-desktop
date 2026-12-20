import {
  MessageId,
  RunId,
  ThreadId,
  TurnItemId,
  type OrchestrationV2ProjectedTurnItem,
  type OrchestrationV2TurnItem,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import {
  deriveRunTask,
  deriveSubagentTasks,
  readSubagentResult,
  summarizeInstruction,
  subagentModelLabel,
  summarizeSubagents,
} from "./subagentTasks";

const threadId = ThreadId.make("thread");
const runId = RunId.make("run-2");
const at = DateTime.makeUnsafe("2026-12-20T10:00:00Z");

function base(ordinal: number, status: OrchestrationV2TurnItem["status"], run = runId) {
  return {
    id: TurnItemId.make(`item-${ordinal}`),
    threadId,
    runId: run,
    nodeId: null,
    providerThreadId: null,
    providerTurnId: null,
    nativeItemRef: null,
    parentItemId: null,
    ordinal,
    status,
    title: null,
    startedAt: at,
    completedAt: null,
    updatedAt: at,
  } as const;
}

function row(item: OrchestrationV2TurnItem): OrchestrationV2ProjectedTurnItem {
  return {
    position: item.ordinal,
    visibility: "local",
    sourceThreadId: threadId,
    sourceItemId: item.id,
    item,
  };
}

function task(
  ordinal: number,
  status: OrchestrationV2TurnItem["status"],
  extra: {
    input?: unknown;
    output?: unknown;
    outputOmitted?: boolean;
    toolName?: string;
    run?: RunId;
  } = {},
) {
  return row({
    ...base(ordinal, status, extra.run),
    type: "dynamic_tool",
    toolName: extra.toolName ?? "task",
    input: extra.input ?? { agent: "explorer", prompt: `Look at package ${ordinal}` },
    ...(extra.outputOmitted ? { outputOmitted: true } : {}),
    ...(extra.output === undefined ? {} : { output: extra.output, outputOmitted: true }),
  });
}

describe("deriveSubagentTasks", () => {
  it("keeps only task calls of the given run, in call order", () => {
    const rows = [
      task(3, "running"),
      task(1, "completed", { run: RunId.make("run-1") }),
      task(2, "running", { toolName: "read" }),
      task(0, "completed"),
    ];
    expect(deriveSubagentTasks(rows, runId).map((entry) => entry.id)).toEqual([
      TurnItemId.make("item-0"),
      TurnItemId.make("item-3"),
    ]);
    expect(deriveSubagentTasks(rows, null)).toEqual([]);
  });

  it("queues unfinished calls past the engine's four slots", () => {
    const rows = [
      task(1, "completed"),
      task(2, "running"),
      task(3, "running"),
      task(4, "running"),
      task(5, "running"),
      task(6, "running"),
      task(7, "pending"),
      task(8, "failed"),
    ];
    const tasks = deriveSubagentTasks(rows, runId);
    expect(tasks.map((entry) => entry.status)).toEqual([
      "completed",
      "running",
      "running",
      "running",
      "running",
      "queued",
      "queued",
      "failed",
    ]);
    expect(summarizeSubagents(tasks)).toEqual({
      total: 8,
      running: 4,
      queued: 2,
      completed: 1,
      failed: 1,
      stopped: 0,
    });
  });

  it("trusts reported progress over the slot count", () => {
    const rows = [1, 2, 3, 4, 5].map((ordinal) =>
      task(ordinal, "running", { outputOmitted: ordinal === 5 }),
    );
    expect(deriveSubagentTasks(rows, runId).every((entry) => entry.status === "running")).toBe(
      true,
    );
  });

  it("uses the state the engine reported over the slot guess", () => {
    const reported = (state: "queued" | "running") => ({
      output: { subagent: { state, model: "nusagate/deepseek-v4.1-flash", tools: ["read", "ls"] } },
    });
    const rows = [
      task(1, "running", reported("running")),
      task(2, "running", reported("queued")),
      task(3, "running"),
      task(4, "running"),
      task(5, "running"),
      task(6, "running", reported("running")),
    ];
    const tasks = deriveSubagentTasks(rows, runId);
    // A queued report is output too, but it is not proof the child started.
    expect(tasks.map((entry) => entry.status)).toEqual([
      "running",
      "queued",
      "running",
      "running",
      "running",
      "running",
    ]);
    expect(tasks[0]?.report).toEqual({
      state: "running",
      model: "nusagate/deepseek-v4.1-flash",
      tools: ["read", "ls"],
    });
    expect(tasks[2]?.report).toEqual({});
  });

  it("reads live numbers from the wire summary", () => {
    const [entry] = deriveSubagentTasks(
      [
        task(1, "running", {
          output: { subagent: { state: "running", toolCalls: 3, tokens: 1200 } },
        }),
      ],
      runId,
    );
    expect(entry?.report).toMatchObject({ toolCalls: 3, tokens: 1200 });
  });

  it("falls back to the default agent and maps a stop", () => {
    const [entry] = deriveSubagentTasks(
      [task(1, "interrupted", { input: { prompt: "x" } })],
      runId,
    );
    expect(entry).toMatchObject({ agent: "explorer", instruction: "x", status: "stopped" });
  });
});

describe("readSubagentResult", () => {
  it("reads the final result and drops the model-facing footer", () => {
    expect(
      readSubagentResult({
        content: [{ type: "text", text: "Found 3 uses.\n[explorer · 18.2k tok · 4 tool call(s)]" }],
        details: {
          agent: "explorer",
          model: "nusagate/deepseek-v4.1-flash",
          tools: ["read", "grep"],
          ok: true,
          toolCalls: 4,
          durationMs: 94_000,
          usage: { input: 1, cacheRead: 2, cacheWrite: 3, output: 4, total: 18_200 },
        },
      }),
    ).toEqual({
      model: "nusagate/deepseek-v4.1-flash",
      tools: ["read", "grep"],
      tokens: 18_200,
      toolCalls: 4,
      durationMs: 94_000,
      text: "Found 3 uses.",
    });
  });

  it("sums a progress update's usage and ignores what is not a result", () => {
    expect(
      readSubagentResult({
        content: [{ type: "text", text: "explorer: 2 tool call(s), 1.0k tok" }],
        details: { agent: "explorer", toolCalls: 2, usage: { input: 600, output: 400 } },
      }),
    ).toMatchObject({ tokens: 1_000, toolCalls: 2 });
    expect(readSubagentResult("truncated text")).toEqual({});
    expect(readSubagentResult(undefined)).toEqual({});
  });
});

describe("summaries", () => {
  it("clips an instruction to its first line", () => {
    expect(summarizeInstruction("\n  Cari di apps/web  \nlalu laporkan")).toBe("Cari di apps/web");
    expect(summarizeInstruction("a".repeat(100), 10)).toBe(`${"a".repeat(9)}…`);
  });

  it("names the run's task from its user message", () => {
    const message = row({
      ...base(0, "completed"),
      type: "user_message",
      messageId: MessageId.make("message"),
      inputIntent: "turn",
      text: "Telusuri pemakaian ProviderCost\nlalu cek tesnya",
      attachments: [],
    } as unknown as OrchestrationV2TurnItem);
    expect(deriveRunTask([message], runId)).toBe("Telusuri pemakaian ProviderCost");
    expect(deriveRunTask([message], RunId.make("other"))).toBeNull();
  });
});

describe("subagentModelLabel", () => {
  it("names a child model from the provider list, with or without the gateway prefix", () => {
    const models = [{ slug: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" }];
    expect(subagentModelLabel("nusagate/deepseek-v4.1-flash", models)).toBe("DeepSeek V4.1 Flash");
    expect(subagentModelLabel("nusagate/qwen-9", models)).toBe("qwen-9");
  });
});
