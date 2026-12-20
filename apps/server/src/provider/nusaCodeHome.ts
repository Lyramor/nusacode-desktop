import { BUNDLED_AGENT_INSTANCE_ID, type ServerSettings } from "@t3tools/contracts";
import type * as Path from "effect/Path";

const HOME_ENV = "NUSACODE_HOME";

/** A variable the bundled NusaCode instance passes to the engine; a secret stays a reference. */
export const bundledAgentVariable = (settings: ServerSettings | null, name: string) =>
  settings?.providerInstances[BUNDLED_AGENT_INSTANCE_ID]?.environment?.find(
    (variable) => variable.name === name,
  )?.value;

/**
 * NusaCode's home folder as the bundled engine finds it: NUSACODE_HOME from its instance
 * environment, then from the server's, else `~/.nusacode`.
 */
export function nusaCodeHome(
  settings: ServerSettings | null,
  environment: NodeJS.ProcessEnv,
  userHome: string,
  path: Path.Path,
): string {
  const instanceHome = bundledAgentVariable(settings, HOME_ENV);
  const configured =
    (typeof instanceHome === "string" ? instanceHome.trim() : "") || environment[HOME_ENV]?.trim();
  return configured ? path.resolve(configured) : path.join(userHome, ".nusacode");
}
