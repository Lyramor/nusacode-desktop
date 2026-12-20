import { selectableProviderOptionChoices } from "@t3tools/client-runtime/model-traits";
import { msg, useGT, useMessages } from "gt-react";
import { memo } from "react";

import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { type TraitsSelectionInput, useTraitsSelection } from "./TraitsPicker";

// The NusaCode engine names its ACP session modes default, plan and ask. Other agents keep the
// labels they advertise.
const MODE_LABELS = {
  default: msg({ context: "agent session mode: works normally" })`Normal`,
  plan: msg({ context: "agent session mode: plans first" })`Plan`,
  ask: msg({ context: "agent session mode: only answers" })`Ask`,
} as const;

// A segmented control has room for a handful of modes; an agent with more keeps the picker.
const MAX_SEGMENTS = 4;

/**
 * The agent's own session modes as segments in the composer footer. It writes the same model
 * option the model picker's mode select writes, so the two stay in step.
 */
export const ComposerSessionModeControl = memo(function ComposerSessionModeControl({
  traits,
  disabled,
}: {
  traits: TraitsSelectionInput;
  disabled?: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const selection = useTraitsSelection(traits);
  const descriptor = selection.selectDescriptors.find((entry) => entry.role === "mode");
  if (!descriptor) return null;
  const choices = selectableProviderOptionChoices(descriptor);
  if (choices.length < 2 || choices.length > MAX_SEGMENTS) return null;
  const value = selection.selectValue(descriptor);
  return (
    <ToggleGroup
      aria-label={gt`Agent mode`}
      className="shrink-0"
      disabled={disabled ?? false}
      value={value ? [value] : []}
      onValueChange={(next) => {
        const picked = next[0];
        if (picked !== undefined && picked !== value) selection.changeSelect(descriptor, picked);
      }}
      data-composer-session-mode=""
    >
      {choices.map((choice) => (
        <Toggle key={choice.id} value={choice.id}>
          {choice.id in MODE_LABELS
            ? m(MODE_LABELS[choice.id as keyof typeof MODE_LABELS])
            : choice.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
});
