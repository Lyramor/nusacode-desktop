import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useState, type ReactNode } from "react";

import { completeOnboarding } from "../../onboarding/firstRun";
import { ONBOARDING_STEPS, type OnboardingStep } from "../../onboarding/onboardingFlow.logic";
import { toastManager } from "../ui/toast";
import { OnboardingLanguageStep } from "./OnboardingLanguageStep";
import { type OnboardingNote, OnboardingNoteContext, OnboardingShell } from "./OnboardingLayout";
import { OnboardingProviderStep } from "./OnboardingProviderStep";
import { OnboardingSkillStep } from "./OnboardingSkillStep";

/**
 * First-run setup, modelled on the NusaCode CLI's `/setup`: language, skills from other agents,
 * then NusaGate. Finishing, signed in or not, marks setup done so it does not open again;
 * Settings can still reopen it.
 */
export function NusaCodeOnboarding({
  environmentId,
  initialStep = "language",
  onDone,
}: {
  readonly environmentId: EnvironmentId;
  // A Set up button for NusaCode elsewhere goes straight to the provider step.
  readonly initialStep?: OnboardingStep;
  readonly onDone: () => void | Promise<void>;
}) {
  const gt = useGT();
  const [finishing, setFinishing] = useState(false);
  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await completeOnboarding();
    } catch {
      setFinishing(false);
      toastManager.add({
        type: "error",
        title: gt`Could not finish setup`,
        description: gt`Your settings could not be saved. Try again.`,
      });
      return;
    }
    await onDone();
  };

  return (
    <OnboardingFlow initialStep={initialStep}>
      {(step, { next, nextWithNote, back }) =>
        step === "language" ? (
          <OnboardingLanguageStep onNext={next} />
        ) : step === "skills" ? (
          <OnboardingSkillStep
            environmentId={environmentId}
            onBack={back}
            onNext={next}
            onImported={nextWithNote}
          />
        ) : (
          <OnboardingProviderStep
            environmentId={environmentId}
            onBack={back}
            onFinish={() => void finish()}
            finishing={finishing}
          />
        )
      }
    </OnboardingFlow>
  );
}

/** Which step shows, and moving between them. The steps themselves come from `children`. */
export function OnboardingFlow({
  initialStep = "language",
  children,
}: {
  readonly initialStep?: OnboardingStep;
  readonly children: (
    step: OnboardingStep,
    navigation: {
      readonly next: () => void;
      readonly nextWithNote: (note: OnboardingNote) => void;
      readonly back: () => void;
    },
  ) => ReactNode;
}) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [note, setNote] = useState<OnboardingNote | null>(null);
  const show = (target: OnboardingStep, about: OnboardingNote | null = null) => {
    setNote(about);
    setStep(target);
  };
  const go = (offset: 1 | -1, about?: OnboardingNote) => {
    const target = ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + offset];
    if (target !== undefined) show(target, about);
  };
  return (
    <OnboardingShell current={step} onStepChange={(target) => show(target)}>
      <OnboardingNoteContext value={note}>
        {children(step, {
          next: () => go(1),
          nextWithNote: (about) => go(1, about),
          back: () => go(-1),
        })}
      </OnboardingNoteContext>
    </OnboardingShell>
  );
}
