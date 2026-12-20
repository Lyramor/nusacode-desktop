import { msg, useMessages } from "gt-react";
import type { ReactNode, Ref } from "react";

import { SETTINGS_SECTION_LABELS } from "./settingsSearch";

const SETTINGS_LABEL = msg("Settings");

const SETTINGS_PAGE_TITLES: Readonly<Record<string, string>> = {
  ...SETTINGS_SECTION_LABELS,
  "/settings/diagnostics": msg("Diagnostics"),
  "/settings/open-source-licenses": msg("Open source licenses"),
};

// A line under the title only where the page does not explain itself.
const SETTINGS_PAGE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "/settings/appearance": msg(
    "Set the theme, color palette, and text size. Changes show up in every window right away.",
  ),
  "/settings/providers": msg("NusaGate runs every model through one account and one balance."),
  "/settings/account": msg(
    "Your NusaGate balance pays for every model. Each prompt is billed in rupiah.",
  ),
};

function normalizedSettingsPathname(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

/**
 * The page's title row: its name, a short line on what it is for, and page-wide actions. It
 * replaced the breadcrumb bar above the page, so the file keeps its old name.
 */
export function SettingsPageHeading({
  pathname,
  actions,
  actionsRef,
}: {
  readonly pathname: string;
  readonly actions?: ReactNode;
  /** Where a page portals its own actions, after `actions`. */
  readonly actionsRef?: Ref<HTMLDivElement>;
}) {
  const m = useMessages();
  const normalizedPathname = normalizedSettingsPathname(pathname);
  const description = SETTINGS_PAGE_DESCRIPTIONS[normalizedPathname];
  return (
    <header className="flex min-w-0 items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-bold text-foreground">
          {m(SETTINGS_PAGE_TITLES[normalizedPathname] ?? SETTINGS_LABEL)}
        </h1>
        {description ? <p className="text-sm text-muted-foreground">{m(description)}</p> : null}
      </div>
      <div ref={actionsRef} className="flex shrink-0 items-center gap-2 empty:hidden">
        {actions}
      </div>
    </header>
  );
}
