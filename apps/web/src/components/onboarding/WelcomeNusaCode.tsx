import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import { Link } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import { useId, useState, type ReactNode } from "react";

import {
  isNusaGatePage,
  NUSAGATE_KEYS_URL,
  NUSAGATE_URL,
} from "../../onboarding/nusaGateSignIn.logic";
import { Button, InlineButton } from "../ui/button";
import { Input } from "../ui/input";
import { onDesktop, useNusaGateSignIn } from "./useNusaGateSignIn";
import { AgentRowLayout, ReadyMark } from "./WelcomeAgentSetup";

const LINK_CLASS =
  "text-foreground underline decoration-current/40 underline-offset-2 hover:decoration-current";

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
  const keyInputId = useId();
  const {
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
    failedDetail,
    signIn,
    cancel,
    saveKey: saveKeyDraft,
    openSignInPage,
  } = useNusaGateSignIn(environmentId, provider);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);

  const saveKey = async () => {
    setKeyError(null);
    const failure = await saveKeyDraft(keyDraft);
    if (failure !== null) {
      setKeyError(failure);
      return;
    }
    setKeyDraft("");
    setKeyOpen(false);
  };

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
                  failedMessage={failedDetail}
                  keyRejected={keyRejected}
                  canManage={canManage}
                  busy={busy}
                  keyOpen={keyOpen}
                  onSignIn={() => {
                    setKeyOpen(false);
                    void signIn();
                  }}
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
