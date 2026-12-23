import { useAtomValue } from "@effect/atom-react";
import { BUNDLED_AGENT_INSTANCE_ID, type NusaGatePass } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { SettingsIcon, WalletIcon } from "lucide-react";
import { memo } from "react";

import { type NusaGateAccountStatus, useNusaGateAccount } from "~/hooks/useNusaGateAccount";
import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatAccountDate, formatIdr } from "~/lib/nusaGateAccountFormat";
import { type NusaGateBalanceSnapshot, NUSAGATE_TOP_UP_URL } from "~/lib/nusaGateBalance";
import { formatProviderCost } from "~/lib/providerCost";
import { usePrimaryEnvironmentId } from "~/state/environments";
import { hasMcpFailuresAtom } from "~/state/presentation";
import { primaryServerProvidersIgnoringCheckedAtAtom } from "~/state/server";
import { Badge } from "../ui/badge";
import { Button, InlineButton } from "../ui/button";
import { Separator } from "../ui/separator";
import { SidebarMenuButton, useSidebarMobile } from "../ui/sidebar";
import { Skeleton } from "../ui/skeleton";

/**
 * The bottom card of the sidebar: the NusaGate balance with a way to top it up, the Pass when
 * the account has one, then the signed-in account and Settings. NusaGate names no plan, so the
 * card calls the Pass what it is.
 */
export const SidebarAccountCard = memo(function SidebarAccountCard() {
  const gt = useGT();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const account = useNusaGateAccount(usePrimaryEnvironmentId());
  const providers = useAtomValue(primaryServerProvidersIgnoringCheckedAtAtom);
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const agent = providers.find((provider) => provider.instanceId === BUNDLED_AGENT_INSTANCE_ID);
  const email = agent?.auth.status === "authenticated" ? agent.auth.email?.trim() : undefined;

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  const openSettings = () => {
    closeOnMobile();
    void navigate({ to: "/settings" });
  };
  const openSignIn = () => {
    closeOnMobile();
    void navigate({
      to: "/settings/providers",
      search: { instanceId: BUNDLED_AGENT_INSTANCE_ID },
    });
  };

  return (
    <section
      aria-label={gt`NusaGate account`}
      data-testid="sidebar-account-card"
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 text-card-foreground"
    >
      <SidebarBalance
        status={account.status}
        balance={account.balance}
        pass={account.pass}
        onSignIn={openSignIn}
      />
      <Separator />
      {/* Pulled out by its own padding, so its text lines up with the balance above it. */}
      <div className="-mx-2.5 -my-1.5">
        <SidebarMenuButton onClick={openSettings} aria-label={gt`Settings`}>
          {email ? (
            <>
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground uppercase"
              >
                {email.charAt(0)}
              </span>
              <span className="min-w-0 flex-1 truncate">{email}</span>
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate">
              <T>Settings</T>
            </span>
          )}
          <span className="relative flex shrink-0">
            <SettingsIcon aria-hidden className="size-4" />
            {hasMcpFailures ? (
              <span
                aria-hidden
                className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-warning ring-2 ring-card"
              />
            ) : null}
          </span>
        </SidebarMenuButton>
      </div>
    </section>
  );
});

/** The balance half of the card, driven by props so every state can be shown and tested. */
export function SidebarBalance({
  status,
  balance,
  pass,
  onSignIn,
}: {
  readonly status: NusaGateAccountStatus;
  readonly balance: NusaGateBalanceSnapshot | null;
  readonly pass: NusaGatePass | null;
  readonly onSignIn: () => void;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const signedOut = status === "no-key" || status === "rejected";
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            <T>NusaGate balance</T>
          </span>
          {balance !== null ? (
            <span
              data-testid="sidebar-balance"
              className="truncate text-lg font-semibold tabular-nums text-foreground"
            >
              {formatProviderCost(balance, locale)}
            </span>
          ) : signedOut ? (
            <span className="text-xs text-muted-foreground">
              {status === "rejected" ? (
                <T>NusaGate refused your key.</T>
              ) : (
                <T>Not signed in yet.</T>
              )}{" "}
              <InlineButton onClick={onSignIn}>
                <T>Sign in</T>
              </InlineButton>
            </span>
          ) : status === "loading" ? (
            <Skeleton aria-label={gt`Loading your balance`} className="mt-1 h-5 w-24" />
          ) : (
            <span className="text-xs text-muted-foreground">
              <T>Could not load your balance</T>
            </span>
          )}
        </div>
        <Button
          size="xs"
          variant="outline"
          render={<a href={NUSAGATE_TOP_UP_URL} target="_blank" rel="noreferrer noopener" />}
        >
          <WalletIcon aria-hidden />
          <T>Top up</T>
        </Button>
      </div>
      {pass !== null ? (
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="accent" size="pill">
            {gt({ context: "NusaGate Pass, a monthly quota" })`Pass`}
          </Badge>
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {gt`${{ amount: formatIdr(pass.remainingIdr, locale) }} left, until ${{ date: formatAccountDate(pass.endsAt, locale) }}`}
          </span>
        </div>
      ) : null}
    </div>
  );
}
