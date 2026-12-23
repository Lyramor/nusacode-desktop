import type { ModelSelection } from "./modelSelection.ts";
import { ProviderDriverKind, ProviderInstanceId } from "./providerInstance.ts";

/**
 * NusaCode Desktop ships one agent: the NusaCode engine, run as a local ACP command. The other
 * drivers stay compiled in so upstream merges stay small; this file is the switch that keeps
 * them off a fresh install. Instances a user writes into settings.json by hand still load, except
 * those of a removed driver below.
 */
export const BUNDLED_AGENT_INSTANCE_ID = ProviderInstanceId.make("nusacode");
export const BUNDLED_AGENT_DISPLAY_NAME = "NusaCode";
/** Where the bundled agent's account lives, shown as its sign-in label. */
export const BUNDLED_AGENT_AUTH_LABEL = "NusaGate";
/** The variable the engine reads a NusaGate API key from, as advertised by its env_var method. */
export const BUNDLED_AGENT_API_KEY_ENV = "NUSAGATE_API_KEY";

/** Drivers whose default instance the server creates. The bundled agent rides on `acpRegistry`. */
const OFFERED_PROVIDER_DRIVERS: ReadonlyArray<ProviderDriverKind> = [
  ProviderDriverKind.make("acpRegistry"),
];

export const isProviderDriverOffered = (driver: ProviderDriverKind): boolean =>
  OFFERED_PROVIDER_DRIVERS.includes(driver);

/**
 * Drivers this build never runs, whatever the settings say. Running Claude Code inside another
 * company's product needs Anthropic's commercial terms.
 */
const REMOVED_PROVIDER_DRIVERS: ReadonlyArray<ProviderDriverKind> = [
  ProviderDriverKind.make("claudeAgent"),
];

export const isProviderDriverRemoved = (driver: ProviderDriverKind): boolean =>
  REMOVED_PROVIDER_DRIVERS.includes(driver);

/**
 * Off hides the quick "add provider" entry points (composer, Welcome). Settings > Providers keeps
 * its Add provider button and the hidden providers' switches, as the deliberate way in.
 */
export const PROVIDER_ADDING_OFFERED = false;

/**
 * Thread titles, commit messages and other short text go through the bundled agent too, so a
 * fresh install never points them at a hidden provider. GPT 6 Luna has NusaGate's lowest input
 * price, and input is what a hidden session mostly pays for: the engine's own prompt dwarfs the
 * answer. `thought_level` is the engine's ACP reasoning select; short text needs little.
 */
export const BUNDLED_AGENT_TEXT_GENERATION_SELECTION: ModelSelection = {
  instanceId: BUNDLED_AGENT_INSTANCE_ID,
  model: "nusagate/gpt-6-luna",
  options: [{ id: "thought_level", value: "low" }],
};
