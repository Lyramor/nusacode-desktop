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
import { Link } from "@tanstack/react-router";
import { type M, T, useGT, useMessages, Var } from "gt-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { ensureLocalApi } from "../../localApi";
import {
  environmentWithApiKey,
  isNusaGatePage,
  NUSAGATE_BROWSER_METHOD_ID,
  NUSAGATE_KEYS_URL,
  NUSAGATE_URL,
  nusaCodeSignInView,
  signInProblem,
} from "../../onboarding/nusaGateSignIn.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { readProviderAuthCallbackMode } from "../settings/providerSignInRouting";
import { Button, InlineButton } from "../ui/button";
import { Input } from "../ui/input";
import { AgentRowLayout, ReadyMark } from "./WelcomeAgentSetup";

const QUIET = { reportFailure: false, reportDefect: false } as const;
const LINK_CLASS =
  "text-foreground underline decoration-current/40 underline-offset-2 hover:decoration-current";

function commandFailure(result: AtomCommandResult<unknown, unknown>, m: M) {
  if (result._tag === "Success" || isAtomCommandInterrupted(result)) return null;
  const cause = squashAtomCommandFailure(result);
  return cause instanceof Error ? (thrownErrorMessage(cause, m) ?? cause.message) : "";
}

// Read when used, like the settings sign-in does: the desktop shell can open a page at any time.
const onDesktop = () => window.desktopBridge !== undefined;

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The Welcome page's agent step in this build: NusaCode is the only agent, so instead of the
 * install and sign-in steps for CLI agents it offers NusaGate sign-in in one click, or an API key.
 */
export function WelcomeNusaCode({
  environmentId,
  provider,
  footer,
}: {
  readonly environmentId: EnvironmentId;
  // Undefined while the computer's agents are still loading.
  readonly provider: ServerProvider | undefined;
  readonly footer?: ReactNode;
}) {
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
  const keyInputId = useId();

  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [openError, setOpenError] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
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
    setKeyOpen(false);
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

  const saveKey = async () => {
    const key = keyDraft.trim();
    const config = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));
    if (key.length === 0 || config === null || provider === undefined) return;
    setBusy(true);
    setKeyError(null);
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
    if (failure !== null) {
      setKeyError(failure || gt`Could not save the key. Try again.`);
      return;
    }
    setKeyDraft("");
    setKeyOpen(false);
    setKeySavedAt(provider.checkedAt);
    void refreshProviders({ environmentId, input: { instanceId } });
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

  const detail: ReactNode =
    view === "signedIn" ? (
      gt`Signed in to NusaGate`
    ) : view === "waiting" ? (
      <span role="status">
        {interaction ? gt`Waiting for the browser…` : gt`Starting sign-in…`}
      </span>
    ) : view === "verifying" ? (
      <span role="status">{gt`Checking your account…`}</span>
    ) : checkingKey ? (
      <span role="status">{gt`Checking your key…`}</span>
    ) : view === "checking" ? (
      gt`Checking your NusaGate sign-in…`
    ) : view === "attention" ? (
      (provider?.message ?? gt`NusaCode cannot start right now.`)
    ) : (
      gt`Not signed in`
    );

  const trailing: ReactNode =
    view === "signedIn" ? (
      <ReadyMark />
    ) : view === "waiting" || view === "verifying" ? (
      <Button
        size="xs"
        variant="outline"
        aria-label={gt`Cancel sign-in`}
        disabled={!auth?.flowId}
        onClick={() => void cancel()}
      >
        <T>Cancel</T>
      </Button>
    ) : view === "attention" && provider !== undefined ? (
      <Button
        size="xs"
        variant="outline"
        render={<Link to="/settings/providers" search={{ environmentId, instanceId }} />}
      >
        <T>Details</T>
      </Button>
    ) : null;

  const signedIn = view === "signedIn";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {signedIn ? gt`You're set.` : gt`Welcome to NusaCode.`}{" "}
          <span className="text-muted-foreground">
            {signedIn ? gt`Signed in to NusaGate.` : gt`Sign in to start.`}
          </span>
        </h1>
      </div>
      <div className="mt-10 border-t border-border/60">
        <section className="grid gap-x-10 border-b border-border/60 py-4 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <h2 className="text-sm leading-10 text-muted-foreground">
            <T context="the coding agent section of the Welcome page">Agent</T>
          </h2>
          <div className="min-w-0">
            {provider === undefined ? (
              <p className="text-sm leading-10 text-muted-foreground">
                <T>Checking NusaCode…</T>
              </p>
            ) : (
              <AgentRowLayout provider={provider} detail={detail} trailing={trailing} />
            )}
            <div className="grid gap-3 pb-1 pl-8">
              {view === "signedOut" && !checkingKey ? (
                <SignedOutBody
                  problemText={problemText}
                  failedMessage={problem === "other" ? failedMessage : null}
                  keyRejected={keyRejected}
                  canManage={canManage}
                  busy={busy}
                  keyOpen={keyOpen}
                  onSignIn={() => void signIn()}
                  onToggleKey={() => {
                    setKeyOpen(!keyOpen);
                    setKeyError(null);
                  }}
                  keyForm={
                    <form
                      className="grid max-w-sm gap-2 text-sm"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveKey();
                      }}
                    >
                      <label htmlFor={keyInputId} className="text-foreground">
                        <T>NusaGate API key</T>
                      </label>
                      <Input
                        id={keyInputId}
                        size="sm"
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={gt`Paste your key`}
                        value={keyDraft}
                        disabled={busy}
                        maxLength={16_384}
                        onChange={(event) => setKeyDraft(event.target.value)}
                      />
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          disabled={busy || keyDraft.trim().length === 0}
                        >
                          <T>Save key</T>
                        </Button>
                        <a
                          className={`text-xs ${LINK_CLASS}`}
                          href={NUSAGATE_KEYS_URL}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          <T>Get a key on nusagate.com</T>
                        </a>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <T>The key is stored on this computer, apart from your settings.</T>
                      </p>
                      {keyError ? (
                        <p role="alert" className="text-xs text-destructive">
                          {keyError}
                        </p>
                      ) : null}
                    </form>
                  }
                />
              ) : null}
              {view === "waiting" && interaction ? (
                <WaitingBody
                  url={interaction.url}
                  autoOpened={onDesktop() && isNusaGatePage(interaction.url)}
                  openError={openError}
                  onOpen={() => void openSignInPage(true)}
                />
              ) : null}
              {signedIn ? (
                <p className="text-xs text-muted-foreground">
                  <T>
                    Prompts are paid from your NusaGate balance in rupiah. Top up anytime at{" "}
                    <a
                      className={LINK_CLASS}
                      href={NUSAGATE_URL}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      nusagate.com
                    </a>
                    .
                  </T>
                </p>
              ) : null}
            </div>
            {footer}
          </div>
        </section>
      </div>
    </>
  );
}

function SignedOutBody({
  problemText,
  failedMessage,
  keyRejected,
  canManage,
  busy,
  keyOpen,
  onSignIn,
  onToggleKey,
  keyForm,
}: {
  readonly problemText: string | null;
  // The engine's own words, shown small when the step cannot say it more plainly.
  readonly failedMessage: string | null;
  readonly keyRejected: boolean;
  readonly canManage: boolean;
  readonly busy: boolean;
  readonly keyOpen: boolean;
  readonly onSignIn: () => void;
  readonly onToggleKey: () => void;
  readonly keyForm: ReactNode;
}) {
  const gt = useGT();
  return (
    <>
      <p className="text-sm text-muted-foreground">
        <T>
          NusaCode is a coding agent that works in your projects. You pay only for what you use, in
          rupiah, from your NusaGate balance.
        </T>
      </p>
      {problemText ? (
        <div role="alert" className="grid gap-0.5 text-sm text-destructive">
          <span>{problemText}</span>
          {failedMessage ? (
            <span className="text-xs break-words text-muted-foreground">{failedMessage}</span>
          ) : null}
        </div>
      ) : null}
      {keyRejected ? (
        <p role="alert" className="text-sm text-destructive">
          {gt`NusaCode still cannot sign in with this key. Check it and try again.`}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={!canManage || busy} onClick={onSignIn}>
          <T>Sign in with NusaGate</T>
        </Button>
        <InlineButton tone="muted" disabled={!canManage || busy} onClick={onToggleKey}>
          <T>Use an API key</T>
        </InlineButton>
      </div>
      {keyOpen ? keyForm : null}
      <p className="text-xs text-muted-foreground">
        <T>
          No account yet? Create one or top up your balance at{" "}
          <a className={LINK_CLASS} href={NUSAGATE_URL} target="_blank" rel="noreferrer noopener">
            nusagate.com
          </a>
          .
        </T>
      </p>
      {canManage ? null : (
        <p className="text-xs text-muted-foreground">
          <T>This connection cannot manage agents.</T>
        </p>
      )}
    </>
  );
}

function WaitingBody({
  url,
  autoOpened,
  openError,
  onOpen,
}: {
  readonly url: string;
  // Whether the page opened by itself, so the button only reopens it.
  readonly autoOpened: boolean;
  readonly openError: boolean;
  readonly onOpen: () => void;
}) {
  const host = hostOf(url);
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {autoOpened ? (
          <T>
            Approve NusaCode on <Var>{host}</Var> in your browser, then come back here.
          </T>
        ) : (
          <T>
            Open <Var>{host}</Var> and approve NusaCode there, then come back here.
          </T>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {autoOpened ? (
          <InlineButton tone="muted" onClick={onOpen}>
            <T>Open the page again</T>
          </InlineButton>
        ) : (
          <Button size="sm" onClick={onOpen}>
            <T>
              Open <Var>{host}</Var>
            </T>
          </Button>
        )}
      </div>
      {openError ? (
        <div role="alert" className="grid gap-1 text-sm">
          <span className="text-destructive">
            <T>Could not open your browser. Open this link yourself:</T>
          </span>
          <code className="select-all break-all text-xs text-foreground">{url}</code>
        </div>
      ) : null}
    </>
  );
}
