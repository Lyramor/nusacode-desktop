import type { ServerProvider } from "@t3tools/contracts";
import { part, plural, T, useGT } from "gt-react";
import { CheckIcon, ChevronDownIcon, EllipsisIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { ManagedControl } from "../ManagedPolicy";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";

type NusaGateStatus = "connected" | "signedOut" | "checking" | "attention";

function nusaGateStatus(provider: ServerProvider | undefined): NusaGateStatus {
  if (provider === undefined) return "checking";
  if (provider.auth.status === "authenticated") return "connected";
  if (!provider.enabled || provider.status === "error" || provider.status === "disabled")
    return "attention";
  if (provider.auth.status === "unauthenticated") return "signedOut";
  return "checking";
}

/**
 * NusaGate on top of Settings > Providers: the bundled NusaCode agent, named for the account it
 * bills. The full instance editor (sign-in, API key, models) opens under it.
 */
export function NusaGateProviderCard({
  provider,
  apiKeySaved,
  expanded,
  onExpandedChange,
  details,
}: {
  // Undefined while the computer's agents are still loading.
  readonly provider: ServerProvider | undefined;
  /** A NusaGate API key is saved in the app, rather than the engine's own browser sign-in. */
  readonly apiKeySaved: boolean;
  readonly expanded: boolean;
  readonly onExpandedChange: (expanded: boolean) => void;
  readonly details: ReactNode;
}) {
  const gt = useGT();
  const detailsId = useId();
  const status = nusaGateStatus(provider);
  const count = provider?.models.length ?? 0;
  const subtitle =
    status === "connected"
      ? apiKeySaved
        ? count > 0
          ? gt`Signed in with an API key · ${plural({ count }, { one: part`${{ count }} model`, other: part`${{ count }} models` })}`
          : gt`Signed in with an API key`
        : count > 0
          ? gt`Signed in through the browser · ${plural({ count }, { one: part`${{ count }} model`, other: part`${{ count }} models` })}`
          : gt`Signed in through the browser`
      : status === "signedOut"
        ? gt`Sign in to pay for models from your NusaGate balance.`
        : status === "attention"
          ? (provider?.message ?? gt`NusaCode needs attention. Open the details to see why.`)
          : gt`Checking the NusaGate sign-in…`;
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-4 py-4 ps-5 pe-4">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-xl font-extrabold text-primary-foreground"
        >
          N
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-foreground">NusaGate</h3>
            <NusaGateStatusBadge status={status} />
          </div>
          <p className="text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]">
            {subtitle}
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="ghost-muted"
          aria-label={gt`NusaGate settings`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => onExpandedChange(!expanded)}
        >
          <EllipsisIcon />
        </Button>
      </div>
      {expanded ? (
        <div id={detailsId} className="space-y-6 border-t py-4">
          {details}
        </div>
      ) : null}
    </div>
  );
}

function NusaGateStatusBadge({ status }: { readonly status: NusaGateStatus }) {
  if (status === "connected") {
    return (
      <Badge variant="success">
        <CheckIcon aria-hidden />
        <T context="NusaGate account status">Connected</T>
      </Badge>
    );
  }
  if (status === "signedOut") {
    return (
      <Badge variant="warning">
        <T context="NusaGate account status">Not signed in</T>
      </Badge>
    );
  }
  if (status === "attention") {
    return (
      <Badge variant="error">
        <T context="NusaGate account status">Needs attention</T>
      </Badge>
    );
  }
  return null;
}

/**
 * One row of "Other providers": off unless the user turned it on. On, its instance editor can
 * open under it, so signing in to that provider happens in place.
 */
export function OtherProviderRow({
  name,
  monogram,
  description,
  on,
  disabled,
  managedReason,
  onToggle,
  expanded,
  onExpandedChange,
  details,
}: {
  readonly name: string;
  readonly monogram: string;
  readonly description: string | null;
  readonly on: boolean;
  readonly disabled: boolean;
  /** Set when an organization policy refuses turning it on. */
  readonly managedReason: string | undefined;
  readonly onToggle: (on: boolean) => void;
  readonly expanded: boolean;
  readonly onExpandedChange: (expanded: boolean) => void;
  readonly details: ReactNode;
}) {
  const gt = useGT();
  const detailsId = useId();
  return (
    <div data-slot="settings-row">
      <div className="flex min-h-15 items-center gap-3 px-4 py-3">
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-sm font-medium text-muted-foreground"
        >
          {monogram}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p dir="auto" className="truncate text-sm font-medium text-foreground">
            {name}
          </p>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {on ? (
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`${{ provider: name }} settings`}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => onExpandedChange(!expanded)}
          >
            <ChevronDownIcon
              className={cn(
                "transition-transform motion-reduce:transition-none",
                expanded && "rotate-180",
              )}
            />
          </Button>
        ) : null}
        {/* The policy refuses switching it on; switching it off stays the user's call. */}
        <ManagedControl reason={on ? undefined : managedReason}>
          <Switch
            checked={on}
            disabled={disabled}
            onCheckedChange={(checked) => onToggle(Boolean(checked))}
            aria-label={gt`Use ${{ provider: name }}`}
          />
        </ManagedControl>
      </div>
      {on && expanded ? (
        <div id={detailsId} className="space-y-6 border-t py-4">
          {details}
        </div>
      ) : null}
    </div>
  );
}
