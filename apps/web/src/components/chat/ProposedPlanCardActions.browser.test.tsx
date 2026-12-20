import { PlanId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { ComposerSessionModeHint } from "./ComposerSessionModeControl";
import { type ProposedPlanActions, ProposedPlanCardActions } from "./ProposedPlanCardActions";

const actions = (overrides: Partial<ProposedPlanActions> = {}): ProposedPlanActions => ({
  planId: PlanId.make("plan-1"),
  declined: false,
  approving: false,
  onApprove: vi.fn(),
  onRevise: vi.fn(),
  onDecline: vi.fn(),
  onUndoDecline: vi.fn(),
  ...overrides,
});

it("runs the plan only from its button, and not again while the approval is on its way", async () => {
  const shown = actions();
  await using screen = await render(<ProposedPlanCardActions actions={shown} />, {
    locale: "id",
    router: false,
  });

  await screen.getByRole("button", { name: "Ubah rencana" }).click();
  await screen.getByRole("button", { name: "Tolak" }).click();
  expect(shown.onApprove).not.toHaveBeenCalled();
  await screen.getByRole("button", { name: "Setujui dan jalankan" }).click();
  expect(shown.onApprove).toHaveBeenCalledTimes(1);
  expect(shown.onRevise).toHaveBeenCalledTimes(1);
  expect(shown.onDecline).toHaveBeenCalledTimes(1);

  await screen.rerender(<ProposedPlanCardActions actions={{ ...shown, approving: true }} />);
  await expect.element(screen.getByRole("button", { name: "Setujui dan jalankan" })).toBeDisabled();
});

it("says a declined plan was declined and lets the user take it back", async () => {
  const shown = actions({ declined: true });
  await using screen = await render(<ProposedPlanCardActions actions={shown} />, {
    locale: "id",
    router: false,
  });

  await expect
    .element(screen.getByText("Kamu menolak rencana ini. Mode Rencana tetap aktif."))
    .toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: "Setujui dan jalankan" }))
    .not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Urungkan" }).click();
  expect(shown.onUndoDecline).toHaveBeenCalledTimes(1);
});

it("describes plan mode under the composer in the design's words", async () => {
  await using screen = await render(<ComposerSessionModeHint modeId="plan" />, {
    locale: "id",
    router: false,
  });

  await expect
    .element(
      screen.getByText(
        "Mode Rencana: agent menyusun rencana dulu dan menunggu persetujuanmu sebelum mengubah file.",
      ),
    )
    .toBeVisible();
});
