import type { ServerProviderModel } from "@t3tools/contracts";

import { formatProviderCost } from "./providerCost";

// Callers pass `useFormattingLocale()` so the React Compiler re-formats on a language switch.
export const formatIdr = (amount: number, locale: string | undefined) =>
  formatProviderCost({ amount, currency: "IDR" }, locale);

/** "3 Jan 2027" in Indonesian, "Jan 3, 2027" in English. */
export function formatAccountDate(iso: string, locale: string | undefined): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(at);
}

// The server's days arrive as `YYYY-MM-DD`; read as UTC midnight and formatted in UTC, they stay
// the same calendar day in every zone.
const utcDay = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** "Sen 14" in Indonesian, "Mon 14" in English. */
export function formatUsageDay(day: string, locale: string | undefined): string {
  const at = utcDay(day);
  if (Number.isNaN(at)) return day;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(at);
}

/** "1 Desember" for the first day of the month `day` falls in. */
export function formatMonthStart(day: string, locale: string | undefined): string {
  const at = utcDay(`${day.slice(0, 8)}01`);
  if (Number.isNaN(at)) return day;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
    at,
  );
}

/** The usage log says `nusagate/gpt-6-luna`; the agent's model list knows it as "GPT-6 Luna". */
export function usageModelLabel(
  model: string,
  models: ReadonlyArray<Pick<ServerProviderModel, "slug" | "name">>,
): string {
  const known = models.find((candidate) => candidate.slug === model)?.name;
  return known ?? model.replace(/^nusagate\//, "");
}
