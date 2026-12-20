import { useAtomValue } from "@effect/atom-react";
import {
  BUNDLED_AGENT_INSTANCE_ID,
  defaultInstanceIdForDriver,
  isManagedDriverAllowed,
  ProviderDriverKind,
  type EnvironmentId,
  type ServerProvider,
} from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { Link } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import {
  BotIcon,
  CheckIcon,
  KeyRoundIcon,
  LogInIcon,
  PlusIcon,
  ShieldCheckIcon,
  WalletIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import {
  isNusaGatePage,
  NUSAGATE_KEYS_URL,
  NUSAGATE_URL,
} from "../../onboarding/nusaGateSignIn.logic";
import { turnedOnInstance } from "../../onboarding/welcomePage.logic";
import { environmentProvidersIgnoringCheckedAtAtom, serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Badge } from "../ui/badge";
import { Button, InlineButton } from "../ui/button";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import { NusaMark, OnboardingFooter, OnboardingPage } from "./OnboardingLayout";
import { onDesktop, useNusaGateSignIn } from "./useNusaGateSignIn";

const QUIET = { reportFailure: false, reportDefect: false } as const;
const LINK_CLASS = "font-medium text-primary underline-offset-2 hover:underline";

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The parts of the NusaGate sign-in the card draws, so a test can hand it any state. */
export type NusaGateSignInState = Pick<
  ReturnType<typeof useNusaGateSignIn>,
  | "view"
  | "interaction"
  | "busy"
  | "canManage"
  | "checkingKey"
  | "openError"
  | "keyRejected"
  | "problemText"
  | "failedDetail"
  | "signIn"
  | "cancel"
  | "saveKey"
  | "openSignInPage"
> & {
  // The flow a Cancel would stop; null before the engine starts one.
  readonly flowId: string | null;
};

/** NusaGate is the one provider shown; the rest stay behind Add provider. */
export function OnboardingProviderStep({
  environmentId,
  onBack,
  onFinish,
  finishing,
}: {
  readonly environmentId: EnvironmentId;
  readonly onBack: () => void;
  readonly onFinish: () => void;
  readonly finishing: boolean;
}) {
  const providers = useAtomValue(environmentProvidersIgnoringCheckedAtAtom(environmentId));
  const nusaCode = providers?.find((provider) => provider.instanceId === BUNDLED_AGENT_INSTANCE_ID);
  const signIn = useNusaGateSignIn(environmentId, nusaCode);
  return (
    <OnboardingProviderStepView
      environmentId={environmentId}
      provider={nusaCode}
      signIn={{ ...signIn, flowId: signIn.auth?.flowId ?? null }}
      addProvider={<AddProviderButton environmentId={environmentId} providers={providers} />}
      finishing={finishing}
      onBack={onBack}
      onFinish={onFinish}
    />
  );
}

export function OnboardingProviderStepView({
  environmentId,
  provider,
  signIn,
  addProvider,
  finishing,
  onBack,
  onFinish,
}: {
  readonly environmentId: EnvironmentId;
  readonly provider: ServerProvider | undefined;
  readonly signIn: NusaGateSignInState;
  readonly addProvider: ReactNode;
  readonly finishing: boolean;
  readonly onBack: () => void;
  readonly onFinish: () => void;
}) {
  const signedIn = signIn.view === "signedIn";
  return (
    <OnboardingPage
      title={<T>Connect to NusaGate</T>}
      description={
        <T>
          Every model runs through NusaGate and is billed in rupiah from your balance. Your key is
          kept on this computer.
        </T>
      }
      action={addProvider}
      footer={
        <OnboardingFooter onBack={onBack}>
          {signedIn ? null : (
            <Button variant="ghost-muted" disabled={finishing} onClick={onFinish}>
              <T context="verb, finishes setup without signing in">Skip for now</T>
            </Button>
          )}
          <Button disabled={!signedIn || finishing} onClick={onFinish}>
            {signedIn ? (
              <T>Start using NusaCode</T>
            ) : (
              <T context="verb, goes to the next setup step">Continue</T>
            )}
          </Button>
        </OnboardingFooter>
      }
    >
      <NusaGateCard environmentId={environmentId} provider={provider} signIn={signIn} />
    </OnboardingPage>
  );
}

function NusaGateCard({
  environmentId,
  provider,
  signIn,
}: {
  readonly environmentId: EnvironmentId;
  readonly provider: ServerProvider | undefined;
  readonly signIn: NusaGateSignInState;
}) {
  const gt = useGT();
  const keyInputId = useId();
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const { view, interaction, busy, canManage, checkingKey } = signIn;

  const saveKey = async () => {
    setKeyError(null);
    const failure = await signIn.saveKey(keyDraft);
    if (failure !== null) {
      setKeyError(failure);
      return;
    }
    setKeyDraft("");
    setKeyOpen(false);
  };

  // The auth label is the provider name ("NusaGate"), so only an email reads as an account.
  const account = provider?.auth.email;
  let body: ReactNode;
  if (view === "signedIn") {
    body = (
      <div className="mt-5 rounded-lg bg-muted px-5 py-4 text-sm text-muted-foreground">
        {account ? (
          <p className="mb-1 text-foreground">
            <T>
              Signed in as <Var>{account}</Var>
            </T>
          </p>
        ) : null}
        <T>
          Prompts are paid from your NusaGate balance in rupiah. Top up anytime at{" "}
          <a className={LINK_CLASS} href={NUSAGATE_URL} target="_blank" rel="noreferrer noopener">
            nusagate.com
          </a>
          .
        </T>
      </div>
    );
  } else if (view === "waiting" || view === "verifying" || checkingKey) {
    const autoOpened = interaction !== null && onDesktop() && isNusaGatePage(interaction.url);
    body = (
      <div className="mt-5 flex flex-col gap-3 rounded-lg bg-muted px-4 py-4">
        <div className="flex items-center gap-3">
          <Spinner className="size-4" />
          <span role="status" className="min-w-0 flex-1 text-sm font-medium">
            {view === "verifying"
              ? gt`Checking your account…`
              : checkingKey
                ? gt`Checking your key…`
                : interaction
                  ? gt`Waiting for you to approve NusaCode in the browser`
                  : gt`Starting sign-in…`}
          </span>
          {view === "waiting" || view === "verifying" ? (
            <Button
              size="sm"
              variant="ghost-muted"
              disabled={signIn.flowId === null}
              onClick={() => void signIn.cancel()}
            >
              <T context="verb, stops the sign-in">Cancel</T>
            </Button>
          ) : null}
        </div>
        {view === "waiting" && interaction ? (
          <div className="flex flex-col gap-2 pl-7 text-xs text-muted-foreground">
            {autoOpened ? (
              <span>
                <T>
                  Browser did not open?{" "}
                  <InlineButton onClick={() => void signIn.openSignInPage(true)}>
                    Open <Var>{hostOf(interaction.url)}</Var> again
                  </InlineButton>
                </T>
              </span>
            ) : (
              <Button
                size="sm"
                className="self-start"
                onClick={() => void signIn.openSignInPage(true)}
              >
                <T>
                  Open <Var>{hostOf(interaction.url)}</Var>
                </T>
              </Button>
            )}
            {signIn.openError ? (
              <div role="alert" className="flex flex-col gap-1">
                <span className="text-destructive-foreground">
                  <T>Could not open your browser. Open this link yourself:</T>
                </span>
                <code className="w-fit max-w-full rounded-md border border-border bg-card px-2 py-1 font-mono break-all text-foreground select-all">
                  {interaction.url}
                </code>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  } else if (view === "attention") {
    body = (
      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-4 text-sm">
        <span className="min-w-0 flex-1">
          {provider?.message ?? gt`NusaCode cannot start right now.`}
        </span>
        <Button
          size="sm"
          variant="outline"
          render={
            <Link
              to="/settings/providers"
              search={{ environmentId, instanceId: BUNDLED_AGENT_INSTANCE_ID }}
            />
          }
        >
          <T>Details</T>
        </Button>
      </div>
    );
  } else if (view === "checking") {
    body = (
      <p role="status" className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        <T>Checking your NusaGate sign-in…</T>
      </p>
    );
  } else {
    body = (
      <>
        <ul className="mt-5 flex flex-col gap-2.5 text-sm">
          <Feature icon={WalletIcon}>
            <T>Pay in rupiah, only for what you use</T>
          </Feature>
          <Feature icon={BotIcon}>
            <T>Dozens of models with one account</T>
          </Feature>
          <Feature icon={ShieldCheckIcon}>
            <T>Your key stays on this computer</T>
          </Feature>
        </ul>
        {signIn.problemText ? (
          <div role="alert" className="mt-4 flex flex-col gap-0.5 text-sm">
            <span className="text-destructive-foreground">{signIn.problemText}</span>
            {signIn.failedDetail ? (
              <span className="text-xs break-words text-muted-foreground">
                {signIn.failedDetail}
              </span>
            ) : null}
          </div>
        ) : null}
        {signIn.keyRejected ? (
          <p role="alert" className="mt-4 text-sm text-destructive-foreground">
            <T>NusaCode still cannot sign in with this key. Check it and try again.</T>
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            disabled={!canManage || busy}
            onClick={() => {
              setKeyOpen(false);
              void signIn.signIn();
            }}
          >
            <LogInIcon aria-hidden />
            <T>Sign in with NusaGate</T>
          </Button>
          <Button
            variant="outline"
            disabled={!canManage || busy}
            aria-expanded={keyOpen}
            onClick={() => {
              setKeyOpen(!keyOpen);
              setKeyError(null);
            }}
          >
            <KeyRoundIcon aria-hidden />
            <T>Paste an API key</T>
          </Button>
        </div>
        {keyOpen ? (
          <form
            className="mt-4 flex flex-col gap-2 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void saveKey();
            }}
          >
            <label htmlFor={keyInputId} className="font-medium">
              <T>NusaGate API key</T>
            </label>
            <div className="flex gap-2">
              <Input
                id={keyInputId}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={gt`Paste your key`}
                value={keyDraft}
                disabled={busy}
                maxLength={16_384}
                onChange={(event) => setKeyDraft(event.target.value)}
              />
              <Button type="submit" variant="outline" disabled={busy || keyDraft.trim() === ""}>
                <T>Save key</T>
              </Button>
            </div>
            <a
              className={cn(LINK_CLASS, "w-fit text-xs")}
              href={NUSAGATE_KEYS_URL}
              target="_blank"
              rel="noreferrer noopener"
            >
              <T>Get a key on nusagate.com</T>
            </a>
            {keyError ? (
              <p role="alert" className="text-xs text-destructive-foreground">
                {keyError}
              </p>
            ) : null}
          </form>
        ) : null}
        <p className="mt-5 text-xs text-muted-foreground">
          {canManage ? (
            <T>
              No account yet? Sign up at{" "}
              <a
                className={LINK_CLASS}
                href={NUSAGATE_URL}
                target="_blank"
                rel="noreferrer noopener"
              >
                nusagate.com
              </a>
            </T>
          ) : (
            <T>This connection cannot manage agents.</T>
          )}
        </p>
      </>
    );
  }

  return (
    <section
      aria-label={gt`NusaGate`}
      className="rounded-xl border border-border bg-card px-6 py-6"
    >
      <div className="flex items-center gap-3">
        <NusaMark size="lg" />
        <span className="text-lg font-semibold">NusaGate</span>
        {view === "signedIn" ? (
          <Badge variant="success">
            <CheckIcon aria-hidden />
            <T context="badge, the provider is signed in">Connected</T>
          </Badge>
        ) : (
          <Badge variant="success">
            <T context="badge, the provider this app recommends">Recommended</T>
          </Badge>
        )}
      </div>
      {body}
    </section>
  );
}

function Feature({
  icon: Icon,
  children,
}: {
  readonly icon: typeof WalletIcon;
  readonly children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      {children}
    </li>
  );
}

const CODEX = ProviderDriverKind.make("codex");
const CLAUDE = ProviderDriverKind.make("claudeAgent");
// The `cursor` driver is Grok Build now; it keeps its old id.
const CURSOR = ProviderDriverKind.make("cursor");
const OPENCODE = ProviderDriverKind.make("opencode");

/**
 * The providers this build hides (see offeredProviders.ts). Turning one on here writes the same
 * instance Settings would, so it shows up there to sign in.
 */
function AddProviderButton({
  environmentId,
  providers,
}: {
  readonly environmentId: EnvironmentId;
  readonly providers: ReadonlyArray<ServerProvider> | null;
}) {
  const gt = useGT();
  const m = useMessages();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const persistProviderInstance = usePersistEnvironmentProviderInstanceMutation(environmentId);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, QUIET);
  const [pending, setPending] = useState<ProviderDriverKind | null>(null);

  const choices = HIDDEN_PROVIDERS.filter((driver) =>
    isManagedDriverAllowed(config?.managedPolicy, driver),
  ).map((driver) => ({
    driver,
    on: providers?.some((provider) => provider.driver === driver && provider.enabled) ?? false,
  }));

  const turnOn = async (driver: ProviderDriverKind) => {
    if (config === null) return;
    const name = PROVIDER_NAMES[driver] ?? driver;
    setPending(driver);
    const instanceId = defaultInstanceIdForDriver(driver);
    const instance = config.settings.providerInstances[instanceId] ?? { driver };
    const result = await persistProviderInstance({
      operation: "upsert",
      instanceId,
      instance: turnedOnInstance(instance),
    });
    setPending(null);
    if (result._tag !== "Success") {
      if (isAtomCommandInterrupted(result)) return;
      const cause = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt`Could not turn on ${{ provider: name }}`,
        ...(cause instanceof Error
          ? { description: thrownErrorMessage(cause, m) ?? cause.message }
          : {}),
      });
      return;
    }
    void refreshProviders({ environmentId, input: { instanceId } });
    toastManager.add({
      type: "success",
      title: gt`${{ provider: name }} is on`,
      description: gt`Sign in to it in Settings > Providers.`,
    });
  };

  return (
    <AddProviderMenu
      choices={choices}
      pending={pending}
      disabled={config === null}
      onTurnOn={(driver) => void turnOn(driver)}
    />
  );
}

const HIDDEN_PROVIDERS = [CODEX, CLAUDE, CURSOR, OPENCODE];
const PROVIDER_NAMES: Partial<Record<ProviderDriverKind, string>> = {
  [CODEX]: "Codex",
  [CLAUDE]: "Claude",
  [CURSOR]: "Grok Build",
  [OPENCODE]: "OpenCode",
};

export function AddProviderMenu({
  choices,
  pending,
  disabled,
  onTurnOn,
}: {
  readonly choices: ReadonlyArray<{ readonly driver: ProviderDriverKind; readonly on: boolean }>;
  // The provider being turned on right now.
  readonly pending: ProviderDriverKind | null;
  readonly disabled: boolean;
  readonly onTurnOn: (driver: ProviderDriverKind) => void;
}) {
  const gt = useGT();
  const accounts: Partial<Record<ProviderDriverKind, string>> = {
    [CODEX]: gt`Your OpenAI account`,
    [CLAUDE]: gt`Your Anthropic account`,
    [CURSOR]: gt`Your Grok Build account`,
    [OPENCODE]: gt`A provider of your choice`,
  };
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <PlusIcon aria-hidden />
        <T>Add provider</T>
      </PopoverTrigger>
      <PopoverPopup align="end" sideOffset={8} width="md" padding="compact">
        <div className="-mx-1 flex flex-col">
          <p className="px-2 pb-2 text-xs text-muted-foreground">
            <T>Other providers use their own accounts and billing, not your NusaGate balance.</T>
          </p>
          <ul className="flex flex-col">
            {choices.map(({ driver, on }) => {
              const name = PROVIDER_NAMES[driver] ?? driver;
              return (
                <li key={driver}>
                  <button
                    type="button"
                    disabled={on || pending !== null || disabled}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:hover:bg-transparent"
                    onClick={() => onTurnOn(driver)}
                  >
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-medium text-muted-foreground"
                    >
                      {name[0]}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm">{name}</span>
                      <span className="text-xs text-muted-foreground">{accounts[driver]}</span>
                    </span>
                    {pending === driver ? (
                      <Spinner className="size-4" />
                    ) : on ? (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CheckIcon aria-hidden className="size-3.5" />
                        <T context="a provider that is turned on">On</T>
                      </span>
                    ) : (
                      <PlusIcon aria-hidden className="size-4 text-muted-foreground" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 border-t border-border px-2 pt-2 text-xs text-muted-foreground">
            <T>You can set these up later in Settings &gt; Providers.</T>
          </p>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
