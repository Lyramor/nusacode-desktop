import { ProviderDriverKind, ProviderInstanceId } from "./providerInstance.ts";

/**
 * NusaCode Desktop ships one agent: the NusaCode engine, run as a local ACP command. The other
 * drivers stay compiled in so upstream merges stay small; this file is the switch that keeps
 * them off a fresh install. Instances a user writes into settings.json by hand still load.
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

/** Off hides every "add provider" entry point, ACP Registry search included. */
export const PROVIDER_ADDING_OFFERED = false;
