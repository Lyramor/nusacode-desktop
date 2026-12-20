import { useGT } from "gt-react";

import { cn } from "~/lib/utils";
import { useFormattingLocale } from "~/i18n/I18nProvider";
import type { SubagentStatus } from "./subagentTasks";

export function useSubagentStatusLabel(): (status: SubagentStatus) => string {
  const gt = useGT();
  const labels: Record<SubagentStatus, string> = {
    running: gt({ context: "sub-agent status" })`Running`,
    queued: gt({ context: "sub-agent status, waiting for a free slot" })`Queued`,
    completed: gt({ context: "sub-agent status" })`Done`,
    failed: gt({ context: "sub-agent status" })`Failed`,
    stopped: gt({ context: "sub-agent status" })`Stopped`,
  };
  return (status) => labels[status];
}

/** A dot only where it carries status: filled while running or done, hollow while waiting. */
export function SubagentStatusDot(props: {
  readonly status: SubagentStatus;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        props.status === "running" && "bg-primary",
        props.status === "completed" && "bg-muted-foreground/60",
        props.status === "failed" && "bg-destructive",
        (props.status === "queued" || props.status === "stopped") &&
          "border border-muted-foreground bg-transparent",
        props.className,
      )}
    />
  );
}

export function SubagentStatusText(props: {
  readonly status: SubagentStatus;
  readonly className?: string;
}) {
  const label = useSubagentStatusLabel();
  return (
    <span
      className={cn(
        "shrink-0 text-xs font-medium",
        props.status === "running" ? "text-primary" : "text-muted-foreground",
        props.status === "failed" && "text-destructive-foreground",
        props.className,
      )}
    >
      {label(props.status)}
    </span>
  );
}

/** "1 mnt 34 dtk" and "18,2 rb token", in the UI language. */
export function useSubagentFormatters() {
  const gt = useGT();
  const locale = useFormattingLocale();
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return {
    duration(ms: number): string {
      const total = Math.max(0, Math.round(ms / 1000));
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      return minutes > 0
        ? gt({ context: "elapsed time, abbreviated" })`${{ minutes }} min ${{ seconds }} s`
        : gt({ context: "elapsed time, abbreviated" })`${{ seconds }} s`;
    },
    tokens(count: number): string {
      const tokens = compact.format(count);
      return gt({ context: "model token count" })`${{ tokens }} tokens`;
    },
  };
}
