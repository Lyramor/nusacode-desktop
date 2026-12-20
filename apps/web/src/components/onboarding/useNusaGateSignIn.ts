import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import {
  AuthProvidersManageScope,
  BUNDLED_AGENT_INSTANCE_ID,
  ProviderDriverKind,
} from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import { type M, useGT, useMessages } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { ensureLocalApi } from "../../localApi";
import {
  environmentWithApiKey,
  isNusaGatePage,
  NUSAGATE_BROWSER_METHOD_ID,
  nusaCodeSignInView,
  signInProblem,
} from "../../onboarding/nusaGateSignIn.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { readProviderAuthCallbackMode } from "../settings/providerSignInRouting";

const QUIET = { reportFailure: false, reportDefect: false } as const;

function commandFailure(result: AtomCommandResult<unknown, unknown>, m: M) {
  if (result._tag === "Success" || isAtomCommandInterrupted(result)) return null;
  const cause = squashAtomCommandFailure(result);
  return cause instanceof Error ? (thrownErrorMessage(cause, m) ?? cause.message) : "";
}

// Read when used, like the settings sign-in does: the desktop shell can open a page at any time.
export const onDesktop = () => window.desktopBridge !== undefined;

/**
 * NusaGate sign-in for the bundled agent: the browser flow the engine offers, or a pasted API
 * key. Shared by the first-run setup and the Welcome page, which draw it differently.
 */
export function useNusaGateSignIn(
  environmentId: EnvironmentId,
  // Undefined while the computer's agents are still loading.
  provider: ServerProvider | undefined,
) {
  const gt = useGT();
  const m = useMessages();
  const instanceId = BUNDLED_AGENT_INSTANCE_ID;
  const authQuery = useEnvironmentQuery(
    provider === undefined
      ? null
      : serverEnvironment.providerAuthState({ environmentId, input: { instanceId } }),
    m,
  );
  const auth = authQuery.data;
  const startAuth = useAtomCommand(serverEnvironment.startProviderAuth, QUIET);
  const respondAuth = useAtomCommand(serverEnvironment.respondProviderAuth, QUIET);
  const cancelAuth = useAtomCommand(serverEnvironment.cancelProviderAuth, QUIET);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, QUIET);
  const persistProviderInstance = usePersistEnvironmentProviderInstanceMutation(environmentId);
  const canManage = useEnvironmentScope(environmentId, AuthProvidersManageScope);

  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [openError, setOpenError] = useState(false);
  // The status time when a key was saved: a later sign-out report means the key did not work.
  const [keySavedAt, setKeySavedAt] = useState<string | null>(null);
  // Set by this page's Sign in click, so only its own sign-in page opens by itself.
  const ownSignInRef = useRef(false);
  const openedRef = useRef<string | null>(null);

  const view = nusaCodeSignInView(provider, auth);
  const interaction = auth?.interaction?.type === "browser" ? auth.interaction : null;
  const pageKey = interaction && auth?.flowId ? `${auth.flowId}:${interaction.id}` : null;
  const keyRejected =
    keySavedAt !== null &&
    provider?.auth.status === "unauthenticated" &&
    provider.checkedAt > keySavedAt;
  const checkingKey =
    keySavedAt !== null && !keyRejected && (view === "signedOut" || view === "checking");

  const openSignInPage = async (fromClick: boolean) => {
    if (!interaction || !auth?.flowId) return;
    // A web page may only open a tab during the click, so reserve it before waiting on the server.
    const reserved = fromClick && !onDesktop() ? window.open("", "_blank") : null;
    if (reserved) reserved.opener = null;
    try {
      if (interaction.requiresConsent) {
        const accepted = await respondAuth({
          environmentId,
          input: {
            instanceId,
            flowId: auth.flowId,
            interactionId: interaction.id,
            response: { type: "browser", action: "accept" },
          },
        });
        if (accepted._tag !== "Success") {
          reserved?.close();
          setOpenError(true);
          return;
        }
      }
      if (reserved) reserved.location.href = interaction.url;
      else await ensureLocalApi().shell.openExternal(interaction.url);
      setOpenError(false);
    } catch {
      reserved?.close();
      setOpenError(true);
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opens nusagate.com once the engine sends its consent page for the sign-in this page started, since the URL arrives after the click
  useEffect(() => {
    if (pageKey === null || interaction === null || openedRef.current === pageKey) return;
    if (!ownSignInRef.current || !onDesktop() || !isNusaGatePage(interaction.url)) return;
    openedRef.current = pageKey;
    void openSignInPage(false);
  });

  const signIn = async () => {
    setBusy(true);
    setStartError(null);
    setOpenError(false);
    ownSignInRef.current = true;
    const result = await startAuth({
      environmentId,
      input: {
        instanceId,
        callbackMode: readProviderAuthCallbackMode(environmentId),
        methodId: NUSAGATE_BROWSER_METHOD_ID,
      },
    });
    setBusy(false);
    const failure = commandFailure(result, m);
    if (failure !== null) setStartError(failure);
  };

  const cancel = async () => {
    if (!auth?.flowId) return;
    ownSignInRef.current = false;
    await cancelAuth({ environmentId, input: { instanceId, flowId: auth.flowId } });
  };

  /** Saves the key into the agent's instance; resolves with an error to show, or null. */
  const saveKey = async (draft: string): Promise<string | null> => {
    const key = draft.trim();
    const config = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));
    const unsaved = gt`Could not save the key. Try again.`;
    if (key.length === 0 || config === null || provider === undefined) return unsaved;
    setBusy(true);
    const instance = config.settings.providerInstances[instanceId] ?? {
      driver: ProviderDriverKind.make("acpRegistry"),
    };
    const result = await persistProviderInstance({
      operation: "upsert",
      instanceId,
      instance: { ...instance, environment: environmentWithApiKey(instance.environment, key) },
    });
    setBusy(false);
    const failure = commandFailure(result, m);
    if (failure !== null) return failure || unsaved;
    setKeySavedAt(provider.checkedAt);
    void refreshProviders({ environmentId, input: { instanceId } });
    return null;
  };

  const failedMessage = auth?.phase === "failed" ? auth.message : startError;
  const problem = failedMessage === null ? null : signInProblem(failedMessage);
  const problemText =
    problem === "declined"
      ? gt`Sign-in was declined on nusagate.com, so NusaCode is not signed in.`
      : problem === "timedOut"
        ? gt`Sign-in took too long and stopped. Try again.`
        : problem === "offline"
          ? gt`Could not reach NusaGate. Check your internet connection and try again.`
          : problem === "other"
            ? gt`Sign-in did not finish. Try again.`
            : null;

  return {
    instanceId,
    auth,
    view,
    interaction,
    busy,
    canManage,
    openError,
    keyRejected,
    checkingKey,
    problemText,
    // The engine's own words, shown small when the step cannot say it more plainly.
    failedDetail: problem === "other" ? failedMessage : null,
    signIn,
    cancel,
    saveKey,
    openSignInPage,
  };
}
