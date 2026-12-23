import { useAtomValue } from "@effect/atom-react";
import { BUNDLED_AGENT_INSTANCE_ID, type EnvironmentId } from "@t3tools/contracts";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { Link } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { ChartPieIcon, GaugeIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { useNusaGateAccount } from "~/hooks/useNusaGateAccount";
import { useClientSettings } from "~/hooks/useSettings";
import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatContextWindowTokens } from "~/lib/contextWindow";
import { formatIdr, usageModelLabel } from "~/lib/nusaGateAccountFormat";
import { formatProviderCost, formatProviderCosts } from "~/lib/providerCost";
import { cn } from "~/lib/utils";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "~/state/server";
import { RollingNumber } from "../RollingNumber";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { ScrollArea } from "../ui/scroll-area";
import {
  limitReading,
  limitValueColor,
  openUsageLimits,
  PACE_LABEL,
  type ThreadDetailsUsageInput,
  type UsageTone,
} from "./ThreadDetailsUsage";
import { resolveThreadDetailsLimits, resolveThreadHttpQuotas } from "./ThreadDetailsUsage.logic";

export interface ThreadUsagePanelProps {
  readonly environmentId: EnvironmentId;
  readonly cwd: string | null;
  readonly usage: ThreadDetailsUsageInput;
  /** Turns loaded here; `usage.costPartial` says whether earlier ones are missing. */
  readonly turns: number;
}

/** The thread's context window as a ring, what its replies used, and the plan they draw on. */
export function ThreadUsagePanel({ environmentId, cwd, usage, turns }: ThreadUsagePanelProps) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const models = providers.find(
    (provider) => provider.instanceId === usage.providerInstanceId,
  )?.models;
  const context = usage.contextWindow;
  const cost = usage.costPartial
    ? usage.cost.map((entry) => ({ ...entry, minimum: true as const }))
    : usage.cost;
  // NusaCode reports how full the context is, but not what each reply used.
  const reportsReplyTokens =
    context !== null &&
    [context.inputTokens, context.outputTokens, context.cachedInputTokens].some(
      (value) => value != null,
    );
  const tokens = (value: number | null | undefined) =>
    value == null ? "–" : formatContextWindowTokens(value, locale);

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col gap-6 p-3">
        {context === null ? (
          <Empty size="compact">
            <EmptyMedia variant="icon">
              <ChartPieIcon />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>
                <T>No usage yet</T>
              </EmptyTitle>
              <EmptyDescription>
                <T>Context and tokens show up here after the first reply.</T>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <ContextCard
              context={context}
              model={usage.model && usageModelLabel(usage.model, models ?? [])}
            />
            {reportsReplyTokens ? (
              <PanelGroup title={gt`Latest reply`}>
                <div className="grid grid-cols-3 gap-2">
                  <Stat
                    label={gt({ context: "tokens sent to the model" })`Input`}
                    value={tokens(context.inputTokens)}
                  />
                  <Stat
                    label={gt({ context: "tokens the model wrote" })`Output`}
                    value={tokens(context.outputTokens)}
                  />
                  <Stat
                    label={gt({ context: "input tokens read from the cache" })`Cached`}
                    value={tokens(context.cachedInputTokens)}
                  />
                </div>
              </PanelGroup>
            ) : null}
          </>
        )}
        {turns > 0 ? (
          <PanelGroup title={gt`This thread`}>
            <div className="grid grid-cols-2 gap-2">
              <Stat
                label={gt({ context: "number of turns in a thread" })`Turns`}
                value={`${turns}${usage.costPartial ? "+" : ""}`}
              />
              <Stat
                label={gt({ context: "what a thread cost" })`Cost`}
                value={cost.length > 0 ? formatProviderCosts(cost, locale) : "–"}
              />
              {usage.balance === null ? null : (
                <div className="col-span-2">
                  <Stat
                    label={gt({ context: "account balance" })`Balance left`}
                    value={formatProviderCost(usage.balance, locale)}
                  />
                </div>
              )}
            </div>
          </PanelGroup>
        ) : null}
        <PlanLimits environmentId={environmentId} cwd={cwd} usage={usage} />
      </div>
    </ScrollArea>
  );
}

function ContextCard({
  context,
  model,
}: {
  readonly context: NonNullable<ThreadDetailsUsageInput["contextWindow"]>;
  readonly model: string | null;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const max = context.maxTokens;
  const used = Math.min(100, Math.max(0, context.usedPercentage ?? 0));
  const tone: UsageTone = used >= 90 ? "error" : used >= 80 ? "warning" : null;
  const compactsAt =
    max && context.autoCompactThreshold && context.autoCompactThreshold < max
      ? (context.autoCompactThreshold / max) * 100
      : null;
  const usedTokens = formatContextWindowTokens(context.usedTokens, locale);
  return (
    <section
      aria-label={gt`Context window`}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center gap-5">
        <svg viewBox="0 0 128 128" aria-hidden className="size-28 shrink-0 -rotate-90">
          <circle
            cx="64"
            cy="64"
            r="54"
            fill="none"
            strokeWidth="11"
            className="stroke-foreground/8"
          />
          {compactsAt === null ? null : (
            // The end of the window that compaction keeps free.
            <circle
              cx="64"
              cy="64"
              r="54"
              fill="none"
              strokeWidth="11"
              pathLength={100}
              strokeDasharray={`${100 - compactsAt} 100`}
              strokeDashoffset={-compactsAt}
              className="stroke-foreground/10"
            />
          )}
          {used > 0 ? (
            <circle
              cx="64"
              cy="64"
              r="54"
              fill="none"
              strokeWidth="11"
              pathLength={100}
              strokeDasharray="100 100"
              className={cn(
                "transition-[stroke-dashoffset] duration-1000 ease-drawer [stroke-dashoffset:calc(100-var(--used))] starting:[stroke-dashoffset:100] motion-reduce:transition-none",
                tone === "error"
                  ? "stroke-error"
                  : tone === "warning"
                    ? "stroke-warning"
                    : "stroke-primary",
              )}
              style={{ "--used": Math.max(used, 0.8) } as CSSProperties}
            />
          ) : null}
        </svg>
        <div className="flex min-w-0 flex-col">
          {max ? (
            <span
              className={cn("flex items-baseline text-4xl font-semibold", limitValueColor(tone))}
            >
              <RollingNumber text={used > 0 && used < 1 ? "<1" : `${Math.round(used)}`} />
              <span className="ms-0.5 text-xl text-muted-foreground">%</span>
            </span>
          ) : null}
          <span className="mt-1 text-sm font-medium text-foreground tabular-nums">
            {max
              ? gt`${{ used: usedTokens }} of ${{ max: formatContextWindowTokens(max, locale) }} tokens`
              : gt`${{ usedTokens }} tokens used`}
          </span>
          {context.remainingTokens === null ? null : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {gt`${{ tokens: formatContextWindowTokens(context.remainingTokens, locale) }} free`}
            </span>
          )}
        </div>
      </div>
      {model === null ? null : (
        <p className="truncate border-t border-border pt-3 text-xs text-muted-foreground">
          {model}
        </p>
      )}
    </section>
  );
}

function PlanLimits({
  environmentId,
  cwd,
  usage,
}: Pick<ThreadUsagePanelProps, "environmentId" | "cwd" | "usage">) {
  const gt = useGT();
  const m = useMessages();
  const locale = useFormattingLocale();
  const providers = resolveProvidersForCwd(
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS,
    cwd,
  );
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const onNusaGate = usage.providerInstanceId === BUNDLED_AGENT_INSTANCE_ID;
  const pass = useNusaGateAccount(onNusaGate ? environmentId : null).pass;

  const { providerInstanceId, model, sources } = usage;
  const resolved = resolveThreadDetailsLimits(providerInstanceId, model, providers, sources, now);
  const windows =
    resolved === null ? [] : resolved.kind === "pool" ? resolved.windows : resolved.limits.windows;
  const resetsIn = (iso: string | undefined) => {
    const left = iso === undefined ? Number.NaN : Date.parse(iso) - now;
    return left > 0 ? gt`Resets in ${{ duration: formatDuration(left, m) }}` : null;
  };
  const rows = [
    ...windows.map((window) => ({ key: `${window.kind}:${window.id}`, window })),
    ...resolveThreadHttpQuotas(providerInstanceId, sources),
  ].map(({ key, window }) => {
    const reading = limitReading(window, now, showUsed);
    const resetsAt = "members" in window ? reading.next?.member.window.resetsAt : window.resetsAt;
    return {
      key,
      label: window.label,
      percent: reading.displayed,
      tone: reading.tone,
      details: [resetsIn(resetsAt), reading.pace ? m(PACE_LABEL[reading.pace]) : null],
    };
  });
  const passLeft =
    pass === null || pass.totalIdr <= 0
      ? null
      : Math.round(Math.min(1, Math.max(0, pass.remainingIdr / pass.totalIdr)) * 100);
  if (pass !== null && passLeft !== null) {
    rows.unshift({
      key: "nusagate-pass",
      label: gt`NusaGate Pass`,
      percent: showUsed ? 100 - passLeft : passLeft,
      tone: passLeft <= 10 ? "error" : passLeft <= 20 ? "warning" : null,
      details: [
        resetsIn(pass.endsAt),
        gt`${{ amount: formatIdr(pass.remainingIdr, locale) }} left`,
      ],
    });
  }
  if (rows.length === 0) return null;

  return (
    <PanelGroup
      title={gt`Plan limits`}
      action={
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={gt`Open usage`}
          render={<Link to="/usage" onClick={openUsageLimits} />}
        >
          <GaugeIcon />
        </Button>
      }
    >
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
        {rows.map(({ key, label, percent, tone, details }) => (
          <li key={key} className="flex flex-col gap-2 px-4 py-3">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-foreground">{label}</span>
              <span className={cn("shrink-0 text-xs font-medium", limitValueColor(tone))}>
                {showUsed ? gt`${{ used: percent }}% used` : gt`${{ left: percent }}% left`}
              </span>
            </span>
            <span aria-hidden className="h-1 overflow-hidden rounded-full bg-foreground/8">
              <span
                className={cn(
                  "block h-full origin-left scale-x-(--fill) rounded-full transition-[scale] duration-1000 ease-drawer starting:scale-x-0 motion-reduce:transition-none rtl:origin-right",
                  tone === "error" ? "bg-error" : tone === "warning" ? "bg-warning" : "bg-primary",
                )}
                style={{ "--fill": percent / 100 } as CSSProperties}
              />
            </span>
            <span className="text-xs text-muted-foreground">
              {details.filter((detail) => detail !== null).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </PanelGroup>
  );
}

function PanelGroup({
  title,
  action,
  children,
}: {
  readonly title: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between gap-2 px-1">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
      <span className="truncate text-base font-semibold text-foreground">
        <RollingNumber text={value} />
      </span>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
