import {
  BUNDLED_AGENT_INSTANCE_ID,
  EnvironmentId,
  ProviderDriverKind,
  type ServerProvider,
  type SkillImportScanResult,
} from "@t3tools/contracts";
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import type { OnboardingLanguage } from "../../onboarding/onboardingFlow.logic";
import { OnboardingFlow } from "./NusaCodeOnboarding";
import { OnboardingLanguageStepView } from "./OnboardingLanguageStep";
import {
  AddProviderMenu,
  OnboardingProviderStepView,
  type NusaGateSignInState,
} from "./OnboardingProviderStep";
import { OnboardingSkillStepView } from "./OnboardingSkillStep";

const environmentId = EnvironmentId.make("primary");
const CODEX = ProviderDriverKind.make("codex");

function nusaCode(signedIn: boolean): ServerProvider {
  return {
    instanceId: BUNDLED_AGENT_INSTANCE_ID,
    driver: ProviderDriverKind.make("acpRegistry"),
    displayName: "NusaCode",
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    auth: { status: signedIn ? "authenticated" : "unauthenticated" },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
  };
}

const foundSkills: SkillImportScanResult = {
  destination: "~/.nusacode/skills",
  sources: [
    {
      label: "Claude Code",
      path: "~/.claude/skills",
      skills: [
        { name: "deploy-vps", description: "Steps to ship to the production server" },
        { name: "excel-import", description: null },
      ],
    },
  ],
};

function makeCalls() {
  return {
    chooseLanguage: vi.fn(),
    importSkills: vi.fn(),
    signIn: vi.fn(),
    turnOn: vi.fn(),
    finish: vi.fn(),
  };
}

// The same wiring NusaCodeOnboarding does, with the engine swapped for plain callbacks.
function Harness({
  scan,
  calls,
}: {
  readonly scan: SkillImportScanResult;
  readonly calls: ReturnType<typeof makeCalls>;
}) {
  const [language, setLanguage] = useState<OnboardingLanguage>("en");
  const [signedIn, setSignedIn] = useState(false);
  const signIn: NusaGateSignInState = {
    view: signedIn ? "signedIn" : "signedOut",
    interaction: null,
    busy: false,
    canManage: true,
    checkingKey: false,
    openError: false,
    keyRejected: false,
    problemText: null,
    failedDetail: null,
    flowId: null,
    signIn: async () => {
      calls.signIn();
      setSignedIn(true);
    },
    cancel: async () => {},
    saveKey: async () => null,
    openSignInPage: async () => {},
  };
  return (
    <OnboardingFlow>
      {(step, { next, nextWithNote, back }) =>
        step === "language" ? (
          <OnboardingLanguageStepView
            chosen={language}
            system="en"
            onChoose={(choice) => {
              calls.chooseLanguage(choice);
              setLanguage(choice);
            }}
            onNext={next}
          />
        ) : step === "skills" ? (
          <OnboardingSkillStepView
            canManage
            scan={scan}
            scanFailed={false}
            onRetry={() => {}}
            onImport={async (skills) => {
              calls.importSkills(skills);
              nextWithNote({ title: "Imported 1 skill" });
            }}
            onBack={back}
            onNext={next}
          />
        ) : (
          <OnboardingProviderStepView
            environmentId={environmentId}
            provider={nusaCode(signedIn)}
            signIn={signIn}
            addProvider={
              <AddProviderMenu
                choices={[{ driver: CODEX, on: false }]}
                pending={null}
                disabled={false}
                onTurnOn={calls.turnOn}
              />
            }
            finishing={false}
            onBack={back}
            onFinish={calls.finish}
          />
        )
      }
    </OnboardingFlow>
  );
}

it("walks language, skills and NusaGate, then finishes", async () => {
  const calls = makeCalls();
  await using screen = await render(<Harness scan={foundSkills} calls={calls} />);
  const heading = screen.getByRole("heading", { level: 1 });

  await expect.element(heading).toHaveTextContent("Choose your language");
  await expect.element(screen.getByRole("button", { name: "Back" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByText("Bahasa Indonesia", { exact: true }));
  expect(calls.chooseLanguage).toHaveBeenCalledWith("id");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));

  // Every skill another agent has starts checked; unchecking one updates the count.
  await expect.element(heading).toHaveTextContent("Bring your skills");
  await expect.element(screen.getByText("~/.claude/skills")).toBeInTheDocument();
  await userEvent.click(screen.getByText("excel-import"));
  await userEvent.click(screen.getByRole("button", { name: "Import 1 skill" }));
  expect(calls.importSkills).toHaveBeenCalledWith([{ source: "Claude Code", name: "deploy-vps" }]);

  // Only NusaGate is offered; Continue waits for a sign-in, Skip for now does not.
  await expect.element(heading).toHaveTextContent("Connect to NusaGate");
  await expect.element(screen.getByRole("status")).toHaveTextContent("Imported 1 skill");
  await expect.element(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect.element(screen.getByRole("button", { name: "Skip for now" })).toBeEnabled();

  // Hidden providers are turned on, never removed, through Add provider.
  await userEvent.click(screen.getByRole("button", { name: "Add provider" }));
  await userEvent.click(page.getByRole("button", { name: /Codex/ }));
  expect(calls.turnOn).toHaveBeenCalledWith(CODEX);
  await userEvent.keyboard("{Escape}");

  await userEvent.click(screen.getByRole("button", { name: "Sign in with NusaGate" }));
  expect(calls.signIn).toHaveBeenCalledOnce();
  await expect.element(screen.getByText("Connected")).toBeInTheDocument();
  await expect
    .element(screen.getByRole("button", { name: "Skip for now" }))
    .not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Start using NusaCode" }));
  expect(calls.finish).toHaveBeenCalledOnce();
});

it("shows the empty state when no other agent has skills, and Back returns a step", async () => {
  const calls = makeCalls();
  await using screen = await render(
    <Harness scan={{ destination: "~/.nusacode/skills", sources: [] }} calls={calls} />,
  );
  const heading = screen.getByRole("heading", { level: 1 });

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await expect.element(heading).toHaveTextContent("Bring your skills");
  await expect
    .element(screen.getByText("No skills from other agents on this computer yet."))
    .toBeInTheDocument();
  await expect
    .element(screen.getByText("~/.nusacode/skills", { exact: false }))
    .toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  await expect.element(heading).toHaveTextContent("Choose your language");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await expect.element(heading).toHaveTextContent("Connect to NusaGate");
  await userEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  expect(calls.finish).toHaveBeenCalledOnce();
  expect(calls.importSkills).not.toHaveBeenCalled();
});
