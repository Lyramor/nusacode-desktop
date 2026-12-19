import type { ProviderCost } from "@t3tools/contracts";

const formats = new Map<string, Intl.NumberFormat | null>();

function currencyFormat(
  locale: string | undefined,
  currency: string,
  whole: boolean,
): Intl.NumberFormat | null {
  const key = `${locale ?? ""}:${currency}:${whole}`;
  let format = formats.get(key);
  if (format === undefined) {
    try {
      format = new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        // "Rp", not "IDR"; "$" stays "$" for whichever currency an agent bills in.
        currencyDisplay: "narrowSymbol",
        ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
      });
    } catch {
      // An agent can send a code Intl does not know.
      format = null;
    }
    formats.set(key, format);
  }
  return format;
}

// Callers pass `useFormattingLocale()` so the React Compiler re-formats on a language switch.
export function formatProviderCost(cost: ProviderCost, locale: string | undefined): string {
  // Rupiah has no coins in use, so it never shows decimals; other currencies drop them when whole.
  const whole = cost.currency === "IDR" || Number.isInteger(cost.amount);
  const format = currencyFormat(locale, cost.currency, whole);
  const value = format?.format(cost.amount) ?? `${cost.amount} ${cost.currency}`;
  return cost.minimum ? `≥ ${value}` : value;
}

export function formatProviderCosts(
  costs: ReadonlyArray<ProviderCost>,
  locale: string | undefined,
): string {
  return costs.map((cost) => formatProviderCost(cost, locale)).join(" + ");
}
