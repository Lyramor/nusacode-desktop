import {
  replaceDescriptorCurrentValue,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import { buildProviderOptionSelectionsFromDescriptors } from "@t3tools/shared/model";
import { msg, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { memo, useEffect, useId } from "react";

import { useStableCallback } from "../../hooks/useStableCallback";
import { Select, SelectItem, SelectPopup } from "../ui/select";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { ComposerSelectControl } from "./ComposerControl";
import { useComposerMenuProps } from "./composerEventScope";
import type { ComposerSessionModeReport } from "./composerSessionMode";
import { type TraitsSelectionInput, useTraitsSelection } from "./TraitsPicker";

// The NusaCode engine names its ACP session modes default, plan and ask. Other agents keep the
// labels they advertise.
const MODE_LABELS = {
  default: msg({ context: "agent session mode: works normally" })`Normal`,
  plan: msg({ context: "agent session mode: plans first" })`Plan`,
  ask: msg({ context: "agent session mode: only answers" })`Ask`,
} as const;

// What each NusaCode mode lets the agent do, as the engine enforces it (plan-mode.ts there):
// default asks nothing, plan blocks every change, ask stops at each change for a yes or no.
const MODE_HINTS = {
  default: msg(
    "Normal mode: the agent changes files and runs commands right away, without asking first.",
  ),
  plan: msg(
    "Plan mode: the agent drafts a plan first and waits for your approval before changing files.",
  ),
  ask: msg(
    "Ask mode: the agent reads freely, but asks for your approval before each file change or command.",
  ),
} as const;

// A segmented control has room for a handful of modes; an agent with more keeps the picker.
const MAX_SEGMENTS = 4;

/**
 * The agent's own session modes as segments in the composer footer, or as one dropdown when the
 * composer is too narrow for them. It writes the same model option the model picker's mode select
 * writes, so the two stay in step.
 */
export const ComposerSessionModeControl = memo(function ComposerSessionModeControl({
  traits,
  disabled,
  onReport,
}: {
  traits: TraitsSelectionInput;
  disabled?: boolean;
  /** Unset outside a chat view, where nobody listens. */
  onReport?: ComposerSessionModeReport | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const composerFloatingLayerProps = useComposerMenuProps();
  const selection = useTraitsSelection(traits);
  const descriptor = selection.selectDescriptors.find((entry) => entry.role === "mode");
  const choices = descriptor ? selectableProviderOptionChoices(descriptor) : [];
  const shown = descriptor !== undefined && choices.length >= 2 && choices.length <= MAX_SEGMENTS;
  const value = descriptor ? selection.selectValue(descriptor) : "";

  const owner = useId();
  const select = useStableCallback((modeId: string) => {
    if (!descriptor) return null;
    if (modeId !== value) selection.changeSelect(descriptor, modeId);
    if (!traits.instanceId || !traits.model) return null;
    const options = buildProviderOptionSelectionsFromDescriptors(
      replaceDescriptorCurrentValue(selection.descriptors, descriptor.id, modeId),
    );
    return { instanceId: traits.instanceId, model: traits.model, ...(options ? { options } : {}) };
  });
  const modeIdsKey = choices.map((choice) => choice.id).join("\n");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the chat view which mode the composer shows, for the hint under it and the plan card's buttons
  useEffect(() => {
    if (!onReport) return;
    onReport(
      owner,
      shown && value ? { modeId: value, modeIds: modeIdsKey.split("\n"), select } : null,
    );
    return () => onReport(owner, null);
  }, [onReport, owner, shown, value, modeIdsKey, select]);

  if (!descriptor || !shown) return null;
  const labelOf = (choice: { id: string; label: string }) =>
    choice.id in MODE_LABELS ? m(MODE_LABELS[choice.id as keyof typeof MODE_LABELS]) : choice.label;
  const current = choices.find((choice) => choice.id === value);
  const pick = (picked: string | null | undefined) => {
    if (picked && picked !== value) selection.changeSelect(descriptor, picked);
  };
  return (
    <>
      <ToggleGroup
        aria-label={gt`Agent mode`}
        className="shrink-0 @max-md/composer-surface:hidden"
        disabled={disabled ?? false}
        value={value ? [value] : []}
        onValueChange={(next) => pick(next[0])}
        data-composer-session-mode=""
      >
        {choices.map((choice) => (
          <Toggle key={choice.id} value={choice.id}>
            {labelOf(choice)}
          </Toggle>
        ))}
      </ToggleGroup>
      <Select
        modal={false}
        disabled={disabled ?? false}
        value={value || null}
        onValueChange={(next: string | null) => pick(next)}
      >
        <ComposerSelectControl
          aria-label={gt`Agent mode`}
          // Leaves the model button its minimum width (min-w-13) and half the gap.
          className="hidden max-w-[calc(100%-3.5rem)] @max-md/composer-surface:inline-flex"
        >
          <span data-composer-control-label className="min-w-0 max-w-24 truncate">
            {current ? labelOf(current) : gt`Agent mode`}
          </span>
          <ChevronDownIcon aria-hidden="true" data-composer-control-chevron />
        </ComposerSelectControl>
        <SelectPopup alignItemWithTrigger={false} {...composerFloatingLayerProps}>
          {choices.map((choice) => (
            <SelectItem key={choice.id} value={choice.id}>
              {labelOf(choice)}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </>
  );
});

export function hasComposerSessionModeHint(modeId: string): modeId is keyof typeof MODE_HINTS {
  return modeId in MODE_HINTS;
}

/** One muted line under the composer saying what the selected mode lets the agent do. */
export function ComposerSessionModeHint({ modeId }: { modeId: string }) {
  const m = useMessages();
  if (!hasComposerSessionModeHint(modeId)) return null;
  return (
    <p data-composer-session-mode-hint="" className="px-2 text-muted-foreground text-xs">
      {m(MODE_HINTS[modeId])}
    </p>
  );
}
