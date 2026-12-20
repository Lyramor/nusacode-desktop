import {
  defaultInstanceIdForDriver,
  ProviderDriverKind,
  providerInstanceConfigEnabledFlag,
  resolveProviderInstanceEnabled,
  type ProviderInstanceConfig,
  type ProviderInstanceId,
} from "@t3tools/contracts";
import { msg } from "gt-react";

/**
 * The providers NusaCode Desktop keeps off by default (see offeredProviders.ts) but lets people
 * turn on, in the order Settings > Providers and the first-run "Add provider" list show them.
 * Turning one on writes its default instance with `enabled: true`; turning it off keeps that
 * instance with `enabled: false`, so its settings survive and nothing is deleted.
 */
export interface HiddenProvider {
  readonly driver: ProviderDriverKind;
  readonly instanceId: ProviderInstanceId;
  /** Two letters for the tile next to the name; vendor logos stay out of this build. */
  readonly monogram: string;
  /** What it is and what account it bills, since it does not go through the NusaGate balance. */
  readonly description: string;
}

const hiddenProvider = (driver: string, monogram: string, description: string): HiddenProvider => {
  const kind = ProviderDriverKind.make(driver);
  return { driver: kind, instanceId: defaultInstanceIdForDriver(kind), monogram, description };
};

export const HIDDEN_PROVIDERS: ReadonlyArray<HiddenProvider> = [
  hiddenProvider(
    "codex",
    "Cx",
    msg("OpenAI's coding agent. Needs a ChatGPT account or an OpenAI API key."),
  ),
  hiddenProvider(
    "claudeAgent",
    "Cl",
    msg("Claude Code from Anthropic. Needs a Claude subscription or an API key."),
  ),
  // The `cursor` driver is Grok Build now; it keeps its old id.
  hiddenProvider(
    "cursor",
    "Gb",
    msg("The Grok coding agent. Needs a Grok Build account or an API key."),
  ),
  hiddenProvider(
    "opencode",
    "Oc",
    msg("Open source agent. Uses an API key from the provider you choose."),
  ),
];

/** Two letters for a provider the list above does not know, such as an added ACP agent. */
export function providerMonogram(name: string): string {
  const words = name
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  if (words.length > 1) return `${words[0]![0]}${words[1]![0]}`.toUpperCase();
  const word = words[0] ?? "?";
  return `${word.charAt(0).toUpperCase()}${word.charAt(1).toLowerCase()}`;
}

/**
 * On only when its instance is written down and enabled: the server creates no default instance
 * for a hidden driver, so a driver that would be on by default is still off until turned on.
 */
export function isHiddenProviderOn(
  instance: Pick<ProviderInstanceConfig, "driver" | "enabled" | "config"> | undefined,
): boolean {
  return instance !== undefined && resolveProviderInstanceEnabled(instance);
}

/** The instance to save when the switch flips, keeping everything else the user set on it. */
export function toggledHiddenProviderInstance(
  driver: ProviderDriverKind,
  instance: ProviderInstanceConfig | undefined,
  on: boolean,
): ProviderInstanceConfig {
  const current = instance ?? { driver };
  // An old `config.enabled: false` would keep it off whatever the outer flag says.
  const config =
    on && providerInstanceConfigEnabledFlag(current.config) === false
      ? { config: { ...(current.config as Record<string, unknown>), enabled: true } }
      : {};
  return { ...current, ...config, enabled: on };
}
