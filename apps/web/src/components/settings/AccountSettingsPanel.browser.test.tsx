import type { NusaGateUsage, NusaGateUsageTotal } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import type { NusaGateAccountView } from "../../hooks/useNusaGateAccount";
import { SidebarBalance } from "../sidebar/SidebarAccountCard";
import { AccountOverview } from "./AccountSettingsPanel";

const total = (costIdr: number, requests: number): NusaGateUsageTotal => ({
  requests,
  costIdr,
  inputTokens: 0,
  cachedTokens: 0,
  outputTokens: 0,
  unpriced: 0,
});

const usage: NusaGateUsage = {
  recorded: true,
  today: total(60, 2),
  last7Days: total(100, 3),
  thisMonth: total(1_810, 146),
  models: [
    { model: "nusagate/gpt-6-luna", total: total(1_240, 120) },
    { model: "nusagate/kimi-k3", total: total(570, 26) },
  ],
  days: [
    { date: "2026-12-14", costIdr: 0 },
    { date: "2026-12-15", costIdr: 40 },
    { date: "2026-12-16", costIdr: 0 },
    { date: "2026-12-17", costIdr: 0 },
    { date: "2026-12-18", costIdr: 0 },
    { date: "2026-12-19", costIdr: 0 },
    { date: "2026-12-20", costIdr: 60 },
  ],
};

const pass = { totalIdr: 500_000, remainingIdr: 206_000, endsAt: "2026-12-27T09:39:21.654Z" };

function account(overrides: Partial<NusaGateAccountView> = {}): NusaGateAccountView {
  return {
    status: "ok",
    balance: { amount: 10_900, currency: "IDR", observedAt: "2026-12-20T10:00:00.000Z" },
    pass,
    usage,
    refreshing: false,
    refresh: vi.fn(),
    ...overrides,
  };
}

const models = [{ slug: "nusagate/gpt-6-luna", name: "GPT-6 Luna" }];

describe("SidebarBalance", () => {
  it("shows the balance and the Pass, and never a plan NusaGate does not report", async () => {
    await using screen = await render(
      <SidebarBalance status="ok" balance={account().balance} pass={pass} onSignIn={vi.fn()} />,
    );
    await expect.element(screen.getByText(/^Rp.10.900$/)).toBeVisible();
    await expect.element(screen.getByText("Pass", { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/206.000 left, until Dec 27, 2026/)).toBeVisible();
    expect(screen.container.textContent).not.toMatch(/Pro|Renew/);
  });

  it("asks to sign in when there is no key", async () => {
    const onSignIn = vi.fn();
    await using screen = await render(
      <SidebarBalance status="no-key" balance={null} pass={null} onSignIn={onSignIn} />,
    );
    await expect.element(screen.getByText(/^Not signed in yet\./)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it("holds a placeholder while the first reading loads", async () => {
    await using screen = await render(
      <SidebarBalance status="loading" balance={null} pass={null} onSignIn={vi.fn()} />,
    );
    await expect.element(screen.getByLabelText("Loading your balance")).toBeInTheDocument();
  });

  it("speaks Indonesian", async () => {
    await using screen = await render(
      <SidebarBalance status="ok" balance={account().balance} pass={pass} onSignIn={vi.fn()} />,
      { locale: "id" },
    );
    await expect.element(screen.getByText("Saldo NusaGate")).toBeVisible();
    await expect.element(screen.getByText(/^Sisa Rp.206.000, sampai /)).toBeVisible();
  });
});

describe("AccountOverview", () => {
  it("shows the balance, the Pass and this month's usage by day and model", async () => {
    await using screen = await render(
      <AccountOverview account={account()} models={models} onSignIn={vi.fn()} />,
    );
    await expect.element(screen.getByText(/206.000 left of Rp.500.000/)).toBeVisible();
    await expect.element(screen.getByText("Until Dec 27, 2026")).toBeVisible();
    await expect.element(screen.getByText("146 requests")).toBeVisible();
    const byModel = screen.getByRole("list", { name: "By model, this month" });
    // The model list's name when the agent knows it, the log's id without the gateway otherwise.
    await expect.element(byModel.getByText("GPT-6 Luna")).toBeVisible();
    await expect.element(byModel.getByText("kimi-k3")).toBeVisible();
    await expect
      .element(screen.getByText("Since December 1, from NusaCode on this computer"))
      .toBeVisible();
    expect(screen.container.querySelectorAll("ol > li")).toHaveLength(7);
  });

  it("offers a retry when NusaGate cannot be reached", async () => {
    const refresh = vi.fn();
    await using screen = await render(
      <AccountOverview
        account={account({ status: "unreachable", balance: null, pass: null, refresh })}
        models={models}
        onSignIn={vi.fn()}
      />,
    );
    await expect
      .element(screen.getByText("Could not reach NusaGate. Check your connection and try again."))
      .toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("links to sign-in without a key and says when nothing was used yet", async () => {
    const onSignIn = vi.fn();
    await using screen = await render(
      <AccountOverview
        account={account({
          status: "no-key",
          balance: null,
          pass: null,
          usage: { ...usage, recorded: false, models: [] },
        })}
        models={models}
        onSignIn={onSignIn}
      />,
    );
    await expect.element(screen.getByText(/^No usage yet\./)).toBeVisible();
    expect(screen.container.textContent).not.toContain("Pass");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });
});
