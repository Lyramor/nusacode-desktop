import {
  BUNDLED_AGENT_API_KEY_ENV,
  type ProviderAuthState,
  type ProviderInstanceEnvironmentVariable,
  type ServerProvider,
} from "@t3tools/contracts";

export const NUSAGATE_URL = "https://nusagate.com";
export const NUSAGATE_KEYS_URL = "https://nusagate.com/dashboard/keys";
export const NUSAGATE_BROWSER_METHOD_ID = "nusagate-browser";

/** The engine only ever sends nusagate.com pages, so only those open without a second click. */
export function isNusaGatePage(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return (
      protocol === "https:" && (hostname === "nusagate.com" || hostname.endsWith(".nusagate.com"))
    );
  } catch {
    return false;
  }
}

/**
 * What the NusaCode step shows. `checking` covers the moment between the agent starting and its
 * first sign-in check, when the server reports it ready but has not asked the engine yet.
 */
export type NusaCodeSignInView =
  | "checking"
  | "attention"
  | "signedOut"
  | "waiting"
  | "verifying"
  | "signedIn";

export function nusaCodeSignInView(
  provider: ServerProvider | undefined,
  auth: ProviderAuthState | null,
): NusaCodeSignInView {
  if (auth?.phase === "starting" || auth?.phase === "waiting") return "waiting";
  if (auth?.phase === "verifying") return "verifying";
  if (provider === undefined) return "checking";
  if (provider.auth.status === "authenticated") return "signedIn";
  // The sign-in finished before the agent's status caught up.
  if (auth?.phase === "succeeded" && provider.auth.status !== "unauthenticated") return "signedIn";
  if (!provider.enabled || provider.status === "disabled") return "attention";
  if (provider.auth.status === "unauthenticated") return "signedOut";
  if (provider.installed && provider.status === "ready") return "checking";
  if (!provider.installed && provider.status === "warning") return "checking";
  return "attention";
}

export type SignInProblem = "declined" | "timedOut" | "offline" | "other";

/**
 * Sorts a failed sign-in by the words the engine and the server use, so the step can say what
 * happened plainly. Offline goes first: a dropped connection can also read as a timeout.
 */
export function signInProblem(message: string | null | undefined): SignInProblem {
  const text = message ?? "";
  if (
    /fetch failed|network|offline|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|getaddrinfo|could not reach|unreachable/i.test(
      text,
    )
  )
    return "offline";
  if (/cancel|declin|denied|access_denied/i.test(text)) return "declined";
  if (/took too long|expired|timed? ?out/i.test(text)) return "timedOut";
  return "other";
}

/** The instance environment with the API key set, kept sensitive so the server stores it apart. */
export function environmentWithApiKey(
  environment: ReadonlyArray<ProviderInstanceEnvironmentVariable> | undefined,
  key: string,
): ReadonlyArray<ProviderInstanceEnvironmentVariable> {
  return [
    ...(environment ?? []).filter((variable) => variable.name !== BUNDLED_AGENT_API_KEY_ENV),
    { name: BUNDLED_AGENT_API_KEY_ENV, value: key.trim(), sensitive: true },
  ];
}

export function environmentWithoutApiKey(
  environment: ReadonlyArray<ProviderInstanceEnvironmentVariable> | undefined,
): ReadonlyArray<ProviderInstanceEnvironmentVariable> {
  return (environment ?? []).filter((variable) => variable.name !== BUNDLED_AGENT_API_KEY_ENV);
}
