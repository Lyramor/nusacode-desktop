import { describe, expect, it } from "vite-plus/test";

import { formatProviderCost, formatProviderCosts } from "./providerCost";

// Intl puts a no-break space between the symbol and the amount.
const plain = (text: string) => text.replace(/\s/gu, " ");

describe("formatProviderCost", () => {
  it("shows whole rupiah with the locale's grouping", () => {
    expect(plain(formatProviderCost({ amount: 1234, currency: "IDR" }, "id"))).toBe("Rp 1.234");
    expect(plain(formatProviderCost({ amount: 1234, currency: "IDR" }, "en"))).toBe("Rp 1,234");
    expect(plain(formatProviderCost({ amount: 6.4, currency: "IDR" }, "en"))).toBe("Rp 6");
  });

  it("marks a floor and formats any other currency in its own symbol", () => {
    expect(plain(formatProviderCost({ amount: 6, currency: "IDR", minimum: true }, "id"))).toBe(
      "≥ Rp 6",
    );
    expect(formatProviderCost({ amount: 0.42, currency: "USD" }, "en")).toBe("$0.42");
    expect(plain(formatProviderCost({ amount: 3, currency: "EUR" }, "en"))).toBe("€3");
    expect(formatProviderCost({ amount: 2, currency: "CREDITS" }, "en")).toBe("2 CREDITS");
  });

  it("lists a total per currency", () => {
    expect(
      plain(
        formatProviderCosts(
          [
            { amount: 7, currency: "IDR" },
            { amount: 0.5, currency: "USD" },
          ],
          "en",
        ),
      ),
    ).toBe("Rp 7 + $0.50");
  });
});
