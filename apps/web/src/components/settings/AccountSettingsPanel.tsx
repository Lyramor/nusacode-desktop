import { useAtomValue } from "@effect/atom-react";
import {
  AuthProvidersManageScope,
  BUNDLED_AGENT_API_KEY_ENV,
  BUNDLED_AGENT_INSTANCE_ID,
  type EnvironmentId,
  type NusaGatePass,
  type NusaGateUsage,
  type ServerProvider,
  type ServerProviderModel,
} from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { ExternalLinkIcon, RefreshCwIcon, WalletIcon } from "lucide-react";
import { useState } from "react";

import { type NusaGateAccountView, useNusaGateAccount } from "../../hooks/useNusaGateAccount";
import { useRelativeTimeState } from "../../hooks/useRelativeTimeState";
import { usePersistEnvironmentProviderInstanceMutation } from "../../hooks/useSettings";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import {
  formatAccountDate,
  formatIdr,
  formatMonthStart,
  formatUsageDay,
  usageModelLabel,
} from "../../lib/nusaGateAccountFormat";
import {
  forgetNusaGateBalance,
  NUSAGATE_DASHBOARD_URL,
  NUSAGATE_TOP_UP_URL,
} from "../../lib/nusaGateBalance";
import { formatProviderCost } from "../../lib/providerCost";
import { ensureLocalApi } from "../../localApi";
import { environmentWithoutApiKey } from "../../onboarding/nusaGateSignIn.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { providersIgnoringCheckedAtAtom, serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { Badge } from "../ui/badge";
import { Button, InlineButton } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { SettingsPageContainer, useSettingsSearchTarget } from "./settingsLayout";

const EXTERNAL_LINK = { target: "_blank", rel: "noreferrer noopener" } as const;

/**
 * Settings > Account & balance: the NusaGate wallet NusaCode bills, the Pass when there is one,
 * what NusaCode spent lately, and the account it is signed in with.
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
  const navigate = useNavigate();
  const provider = useAtomValue(providersIgnoringCheckedAtAtom(environmentId)).find(
    (candidate) => candidate.instanceId === BUNDLED_AGENT_INSTANCE_ID,
  );
  const account = useNusaGateAccount(environmentId);
  return (
    <SettingsPageContainer>
      <AccountOverview
        account={account}
        models={provider?.models ?? []}
        onSignIn={() =>
          void navigate({
            to: "/settings/providers",
            search: { instanceId: BUNDLED_AGENT_INSTANCE_ID },
          })
        }
      />
      <AccountRow environmentId={environmentId} provider={provider} />
    </SettingsPageContainer>
  );
}

/** Balance, Pass and usage, driven by props so every state can be shown and tested. */
export function AccountOverview({
  account,
  models,
  onSignIn,
}: {
  readonly account: NusaGateAccountView;
  readonly models: ReadonlyArray<Pick<ServerProviderModel, "slug" | "name">>;
  readonly onSignIn: () => void;
}) {
  return (
    <>
      <BalanceCard account={account} onSignIn={onSignIn} />
      {account.pass !== null ? <PassCard pass={account.pass} /> : null}
      <UsageSection usage={account.usage} models={models} />
    </>
  );
}

function BalanceCard({
  account,
  onSignIn,
}: {
  readonly account: NusaGateAccountView;
  readonly onSignIn: () => void;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const targetRef = useSettingsSearchTarget<HTMLElement>("nusagate-balance");
  const { status, balance } = account;
  const retry = (
    <Button size="sm" variant="outline" disabled={account.refreshing} onClick={account.refresh}>
      <RefreshCwIcon aria-hidden />
      <T>Try again</T>
    </Button>
  );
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
        {balance !== null ? (
          <>
            <p className="text-3xl font-bold text-foreground tabular-nums">
              {formatProviderCost(balance, locale)}
            </p>
            {status === "unreachable" ? (
              <p className="text-xs font-medium text-muted-foreground">
                <T>Could not reach NusaGate, so this is the last balance seen.</T>
              </p>
            ) : (
              <BalanceAge observedAt={balance.observedAt} />
            )}
          </>
        ) : status === "loading" ? (
          <Skeleton aria-label={gt`Loading your balance`} className="mt-1 h-9 w-40" />
        ) : status === "no-key" ? (
          <p className="text-sm text-muted-foreground">
            <T>Sign in to NusaGate to see your balance.</T>{" "}
            <InlineButton onClick={onSignIn}>
              <T>Sign in</T>
            </InlineButton>
          </p>
        ) : status === "rejected" ? (
          <p className="text-sm text-muted-foreground">
            <T>NusaGate refused the saved key. Sign in again to see your balance.</T>{" "}
            <InlineButton onClick={onSignIn}>
              <T>Sign in</T>
            </InlineButton>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            <T>Could not reach NusaGate. Check your connection and try again.</T>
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
        {status === "unreachable" ? retry : null}
      </div>
    </section>
  );
}

function PassCard({ pass }: { readonly pass: NusaGatePass }) {
  const gt = useGT();
  const locale = useFormattingLocale();
  return (
    <section
      aria-label={gt`NusaGate Pass`}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-5 py-4"
    >
      <Badge variant="accent" size="pill">
        {gt({ context: "NusaGate Pass, a monthly quota" })`Pass`}
      </Badge>
      <p className="text-sm font-medium text-foreground tabular-nums">
        {gt`${{ left: formatIdr(pass.remainingIdr, locale) }} left of ${{ total: formatIdr(pass.totalIdr, locale) }}`}
      </p>
      <p className="text-xs text-muted-foreground">
        {gt`Until ${{ date: formatAccountDate(pass.endsAt, locale) }}`}
      </p>
    </section>
  );
}

function UsageSection({
  usage,
  models,
}: {
  readonly usage: NusaGateUsage | null;
  readonly models: ReadonlyArray<Pick<ServerProviderModel, "slug" | "name">>;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const today = usage?.days.at(-1)?.date;
  const requests = (count: number) =>
    gt`${plural({ count }, { one: part`${{ count }} request`, other: part`${{ count }} requests` })}`;
  const topDay = Math.max(0, ...(usage?.days.map((day) => day.costIdr) ?? []));
  const topModel = Math.max(0, ...(usage?.models.map((row) => row.total.costIdr) ?? []));
  const unpriced = usage?.thisMonth.unpriced ?? 0;
  return (
    <section aria-labelledby="nusagate-usage-label" className="flex flex-col gap-3 pt-3">
      <div className="flex flex-col gap-0.5">
        <h2 id="nusagate-usage-label" className="text-sm font-medium text-foreground">
          <T>Usage this month</T>
        </h2>
        {today !== undefined && usage?.recorded ? (
          <p className="text-xs text-muted-foreground">
            {gt`Since ${{ date: formatMonthStart(today, locale) }}, from NusaCode on this computer`}
          </p>
        ) : null}
      </div>
      {usage === null ? (
        <Skeleton aria-label={gt`Loading your usage`} shape="card" className="h-32" />
      ) : !usage.recorded ? (
        <p className="rounded-xl border bg-card px-5 py-4 text-sm text-muted-foreground">
          <T>No usage yet. What each response costs shows up here once NusaCode answers.</T>
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
            {(
              [
                [gt`Today`, usage.today],
                [gt`Last 7 days`, usage.last7Days],
                [gt`This month`, usage.thisMonth],
              ] as const
            ).map(([label, total]) => (
              <div key={label} className="flex flex-col gap-0.5 bg-card px-4 py-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-base font-semibold text-foreground tabular-nums">
                  {formatIdr(total.costIdr, locale)}
                </dd>
                <dd className="text-xs text-muted-foreground tabular-nums">
                  {requests(total.requests)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2 rounded-xl border bg-card px-4 py-3">
            <h3 className="text-xs font-medium text-muted-foreground">
              <T>Per day, last 7 days</T>
            </h3>
            <ol className="grid grid-cols-7 gap-2">
              {usage.days.map((day) => (
                <li key={day.date} className="flex flex-col items-center gap-1">
                  <div aria-hidden className="flex h-12 w-full items-end justify-center">
                    {day.costIdr > 0 ? (
                      <div
                        className="w-full max-w-6 rounded-sm bg-primary"
                        style={{ height: `${Math.max(8, (day.costIdr / topDay) * 100)}%` }}
                      />
                    ) : null}
                  </div>
                  <span className="text-2xs text-muted-foreground">
                    {formatUsageDay(day.date, locale)}
                  </span>
                  <span className="text-2xs font-medium text-foreground tabular-nums">
                    {formatIdr(day.costIdr, locale)}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          {usage.models.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              <T>No usage this month yet.</T>
            </p>
          ) : (
            <ul
              aria-label={gt`By model, this month`}
              className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card"
            >
              {usage.models.map(({ model, total }) => (
                <li key={model} className="flex items-center gap-4 px-4 py-3 text-sm">
                  <span className="flex w-44 min-w-0 shrink-0 flex-col">
                    <span className="truncate text-foreground">
                      {usageModelLabel(model, models)}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {requests(total.requests)}
                    </span>
                  </span>
                  <span aria-hidden className="flex min-w-0 flex-1 items-center">
                    {total.costIdr > 0 ? (
                      <span
                        className="h-1.5 rounded-full bg-primary"
                        style={{ width: `${Math.max(2, (total.costIdr / topModel) * 100)}%` }}
                      />
                    ) : null}
                  </span>
                  <span className="shrink-0 text-foreground tabular-nums">
                    {formatIdr(total.costIdr, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {unpriced > 0 ? (
            <p className="text-xs text-muted-foreground">
              {gt`${plural({ count: unpriced }, { one: part`${{ count: unpriced }} response had no price, so its cost is not counted.`, other: part`${{ count: unpriced }} responses had no price, so their cost is not counted.` })}`}
            </p>
          ) : null}
        </>
      )}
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
