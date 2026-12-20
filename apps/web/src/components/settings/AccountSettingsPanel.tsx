import { useAtomValue } from "@effect/atom-react";
import {
  AuthProvidersManageScope,
  BUNDLED_AGENT_API_KEY_ENV,
  BUNDLED_AGENT_INSTANCE_ID,
  type EnvironmentId,
  type ServerProvider,
} from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import { ExternalLinkIcon, WalletIcon } from "lucide-react";
import { useState } from "react";

import { useRelativeTimeState } from "../../hooks/useRelativeTimeState";
import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import {
  forgetNusaGateBalance,
  NUSAGATE_DASHBOARD_URL,
  NUSAGATE_TOP_UP_URL,
  useNusaGateBalance,
} from "../../lib/nusaGateBalance";
import { formatProviderCost } from "../../lib/providerCost";
import { ensureLocalApi } from "../../localApi";
import { environmentWithoutApiKey } from "../../onboarding/nusaGateSignIn.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { providersIgnoringCheckedAtAtom, serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { SettingsPageContainer, useSettingsSearchTarget } from "./settingsLayout";

const EXTERNAL_LINK = { target: "_blank", rel: "noreferrer noopener" } as const;

/**
 * Settings > Account & balance: the NusaGate wallet NusaCode bills, and the account it is
 * signed in with. Plan and usage history are left out until NusaCode reports them.
 */
export function AccountSettingsPanel() {
  const environmentId = usePrimaryEnvironmentId();
  if (environmentId === null) {
    return (
      <SettingsPageContainer>
        <p className="text-sm text-muted-foreground">
          <T>Connect this computer to see your NusaGate account.</T>
        </p>
      </SettingsPageContainer>
    );
  }
  return <AccountSettings environmentId={environmentId} />;
}

function AccountSettings({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const provider = useAtomValue(providersIgnoringCheckedAtAtom(environmentId)).find(
    (candidate) => candidate.instanceId === BUNDLED_AGENT_INSTANCE_ID,
  );
  return (
    <SettingsPageContainer>
      <BalanceCard />
      <AccountRow environmentId={environmentId} provider={provider} />
    </SettingsPageContainer>
  );
}

function BalanceCard() {
  const locale = useFormattingLocale();
  const balance = useNusaGateBalance();
  const targetRef = useSettingsSearchTarget<HTMLElement>("nusagate-balance");
  return (
    <section
      id="nusagate-balance"
      ref={targetRef}
      tabIndex={-1}
      aria-labelledby="nusagate-balance-label"
      className="flex flex-col gap-5 rounded-xl border bg-card p-5 outline-none"
    >
      <div className="flex flex-col gap-1">
        <h2 id="nusagate-balance-label" className="text-xs font-medium text-muted-foreground">
          <T>NusaGate balance</T>
        </h2>
        {balance ? (
          <>
            <p className="text-3xl font-bold text-foreground tabular-nums">
              {formatProviderCost(balance, locale)}
            </p>
            <BalanceAge observedAt={balance.observedAt} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            <T>NusaCode reports your balance after your next prompt.</T>
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button render={<a href={NUSAGATE_TOP_UP_URL} {...EXTERNAL_LINK} />}>
          <WalletIcon aria-hidden />
          <T>Top up</T>
        </Button>
        <Button variant="outline" render={<a href={NUSAGATE_DASHBOARD_URL} {...EXTERNAL_LINK} />}>
          <ExternalLinkIcon aria-hidden />
          <T>Open NusaGate dashboard</T>
        </Button>
      </div>
    </section>
  );
}

function BalanceAge({ observedAt }: { readonly observedAt: string }) {
  const gt = useGT();
  const age = useRelativeTimeState(observedAt);
  if (age.status !== "relative") return null;
  return (
    <p className="text-xs font-medium text-muted-foreground">
      {age.suffix ? (
        <T context="the time is an elapsed time such as 5m">
          Updated <Var>{age.value}</Var> ago
        </T>
      ) : (
        gt`Updated ${{ time: age.value }}`
      )}
    </p>
  );
}

function AccountRow({
  environmentId,
  provider,
}: {
  readonly environmentId: EnvironmentId;
  // Undefined while the computer's agents are still loading.
  readonly provider: ServerProvider | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const logout = useAtomCommand(serverEnvironment.logoutProviderAuth, {
    reportFailure: false,
    reportDefect: false,
  });
  const persistProviderInstance = usePersistEnvironmentProviderInstanceMutation(environmentId);
  const canManage = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signedIn = provider?.auth.status === "authenticated";
  const email = provider?.auth.email;
  const canSignOut =
    signedIn && canManage && (provider.auth.canLogout ?? provider.setup?.canAuthenticate ?? false);

  const signOut = async () => {
    const confirmed = await ensureLocalApi().dialogs.confirm(
      gt`Sign out of NusaGate? This stops running threads. Thread history is kept.`,
    );
    if (!confirmed) return;
    setPending(true);
    setError(null);
    const result = await logout({
      environmentId,
      input: { instanceId: BUNDLED_AGENT_INSTANCE_ID },
    });
    if (result._tag === "Failure") {
      setPending(false);
      if (isAtomCommandInterrupted(result)) return;
      const failure = squashAtomCommandFailure(result);
      setError(
        failure instanceof Error
          ? (thrownErrorMessage(failure, m) ?? failure.message)
          : gt`Could not sign out. Try again.`,
      );
      return;
    }
    forgetNusaGateBalance();
    // The engine forgets the key it saved; a key in the app's settings is the app's to remove,
    // or the agent would stay signed in. Settings > Providers does the same.
    const instance = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId))?.settings
      .providerInstances[BUNDLED_AGENT_INSTANCE_ID];
    if (instance?.environment?.some((variable) => variable.name === BUNDLED_AGENT_API_KEY_ENV)) {
      await persistProviderInstance({
        operation: "upsert",
        instanceId: BUNDLED_AGENT_INSTANCE_ID,
        instance: { ...instance, environment: environmentWithoutApiKey(instance.environment) },
      });
    }
    setPending(false);
  };

  const initial = (email?.trim()[0] ?? "N").toUpperCase();
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <div className="flex min-h-8 items-center gap-3">
        <span
          aria-hidden
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/12 text-xs font-medium text-primary"
        >
          {initial}
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {provider === undefined ? (
            <T>Checking your NusaGate sign-in…</T>
          ) : signedIn ? (
            email ? (
              <T>
                Signed in as <Var>{email}</Var>
              </T>
            ) : (
              <T>Signed in to NusaGate</T>
            )
          ) : (
            <T>Not signed in to NusaGate</T>
          )}
        </p>
        {canSignOut ? (
          <Button
            size="sm"
            variant="ghost-destructive"
            disabled={pending}
            onClick={() => void signOut()}
          >
            <T>Sign out</T>
          </Button>
        ) : provider !== undefined && !signedIn ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void navigate({
                to: "/settings/providers",
                search: { instanceId: BUNDLED_AGENT_INSTANCE_ID },
              })
            }
          >
            <T>Sign in</T>
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive-foreground">
          {error}
        </p>
      ) : null}
    </div>
  );
}
