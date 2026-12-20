import { useAtomValue } from "@effect/atom-react";
import { BUNDLED_AGENT_INSTANCE_ID } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { SettingsIcon, WalletIcon } from "lucide-react";
import { memo } from "react";

import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatProviderCost } from "~/lib/providerCost";
import { NUSAGATE_TOP_UP_URL, useNusaGateBalance } from "~/lib/nusaGateBalance";
import { hasMcpFailuresAtom } from "~/state/presentation";
import { primaryServerProvidersIgnoringCheckedAtAtom } from "~/state/server";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import { SidebarMenuButton, useSidebarMobile } from "../ui/sidebar";

/**
 * The bottom card of the sidebar: the NusaGate balance with a way to top it up, then the
 * signed-in account and Settings. The plan and its renewal date stay out until NusaGate reports
 * them; the balance is the one the agent last sent with a usage update.
 */
export const SidebarAccountCard = memo(function SidebarAccountCard() {
  const gt = useGT();
  const locale = useFormattingLocale();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const latest = useNusaGateBalance();
  const providers = useAtomValue(primaryServerProvidersIgnoringCheckedAtAtom);
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const account = providers.find((provider) => provider.instanceId === BUNDLED_AGENT_INSTANCE_ID);
  const email = account?.auth.status === "authenticated" ? account.auth.email?.trim() : undefined;
  const balance =
    latest === null
      ? null
      : formatProviderCost({ amount: latest.amount, currency: latest.currency }, locale);

  const openSettings = () => {
    if (isMobile) setOpenMobile(false);
    void navigate({ to: "/settings" });
  };

  return (
    <section
      aria-label={gt`NusaGate account`}
      data-testid="sidebar-account-card"
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 text-card-foreground"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            <T>NusaGate balance</T>
          </span>
          {balance === null ? (
            <span className="text-xs text-muted-foreground">
              <T>Shows after your first prompt</T>
            </span>
          ) : (
            <span
              data-testid="sidebar-balance"
              className="truncate text-lg font-semibold tabular-nums text-foreground"
            >
              {balance}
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
      <Separator />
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
          <SettingsIcon aria-hidden />
          {hasMcpFailures ? (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-warning ring-2 ring-card"
            />
          ) : null}
        </span>
      </SidebarMenuButton>
    </section>
  );
});
