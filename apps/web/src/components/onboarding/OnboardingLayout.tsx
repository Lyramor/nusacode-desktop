import { T, useGT } from "gt-react";
import { ArrowLeftIcon, CheckIcon } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";

import { isElectron } from "../../env";
import { cn } from "../../lib/utils";
import { NusaGateMark } from "../NusaGateMark";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { ONBOARDING_STEPS, type OnboardingStep } from "../../onboarding/onboardingFlow.logic";
import { Button } from "../ui/button";

/** NusaGate's mark at the setup rail and provider card sizes. */
export function NusaMark({ size = "md" }: { readonly size?: "md" | "lg" }) {
  return <NusaGateMark className={size === "lg" ? "size-10" : "size-7"} launchTarget />;
}

function useStepCopy() {
  const gt = useGT();
  return {
    language: {
      title: gt({ context: "onboarding step, the app's display language" })`Language`,
      description: gt`App display language`,
    },
    skills: {
      title: gt({ context: "onboarding step, agent skills" })`Skills`,
      description: gt`Import and choose skills`,
    },
    provider: {
      title: gt({ context: "onboarding step, the model provider" })`Provider`,
      description: gt`Connect NusaGate`,
    },
  } satisfies Record<OnboardingStep, { title: string; description: string }>;
}

/** What the step before this one did, such as how many skills it imported. */
export interface OnboardingNote {
  readonly title: string;
  readonly description?: string;
}

export const OnboardingNoteContext = createContext<OnboardingNote | null>(null);

/**
 * First-run setup's window: a rail with the steps on the left, the current step on the right.
 * No sidebar, since there is no workspace yet.
 */
export function OnboardingShell({
  current,
  onStepChange,
  children,
}: {
  readonly current: OnboardingStep;
  // Done steps can be revisited from the rail; later ones only through Continue.
  readonly onStepChange: (step: OnboardingStep) => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const copy = useStepCopy();
  const currentIndex = ONBOARDING_STEPS.indexOf(current);
  return (
    <main
      {...workspaceAreaProps("home", 1, gt`Welcome`)}
      className="relative flex h-dvh min-h-0 w-full flex-1 overflow-hidden bg-background text-foreground"
    >
      {/* The window moves only where CSS opts in; the strip sits under the traffic lights. */}
      {isElectron ? (
        <div aria-hidden className="drag-region absolute inset-x-0 top-0 h-11" />
      ) : null}
      <nav
        aria-label={gt`Setup steps`}
        className="relative hidden w-72 shrink-0 flex-col border-r border-border bg-sidebar px-8 pt-14 pb-8 md:flex lg:w-90"
      >
        <div className="flex items-center gap-2.5">
          <NusaMark />
          <span className="text-base font-semibold">NusaCode</span>
        </div>
        <ol className="mt-12 flex flex-col gap-1">
          {ONBOARDING_STEPS.map((step, index) => {
            const state =
              index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
            const row = (
              <>
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums",
                    state === "done" && "bg-primary text-primary-foreground",
                    state === "current" && "border border-primary text-primary",
                    state === "upcoming" && "border border-input text-muted-foreground",
                  )}
                >
                  {state === "done" ? <CheckIcon aria-hidden className="size-3.5" /> : index + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5 text-start">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      state === "upcoming" ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {copy[step].title}
                  </span>
                  <span className="text-xs text-muted-foreground">{copy[step].description}</span>
                </span>
              </>
            );
            const rowClass = cn(
              "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5",
              state === "current" ? "border-border bg-card" : "border-transparent",
            );
            return (
              <li key={step} aria-current={state === "current" ? "step" : undefined}>
                {state === "done" ? (
                  <button
                    type="button"
                    className={cn(
                      rowClass,
                      "cursor-pointer transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
                    )}
                    onClick={() => onStepChange(step)}
                  >
                    {row}
                  </button>
                ) : (
                  <div className={rowClass}>{row}</div>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-auto text-xs text-muted-foreground">
          <T>You can change all of this later in Settings.</T>
        </p>
      </nav>
      <div className="relative flex min-w-0 flex-1 flex-col">{children}</div>
    </main>
  );
}

/** One step: title and description over its content, actions in the footer. */
export function OnboardingPage({
  title,
  description,
  action,
  footer,
  children,
}: {
  readonly title: ReactNode;
  readonly description: ReactNode;
  // Sits in the titlebar strip at the top right, such as Add provider.
  readonly action?: ReactNode;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}) {
  const note = useContext(OnboardingNoteContext);
  return (
    <>
      {action ? (
        // Windows draws its window buttons over the page's top right corner; stop short of them.
        <div className="absolute top-4 right-8 z-10 flex items-center [-webkit-app-region:no-drag] wco:top-0 wco:right-(--workspace-native-controls-inset) wco:h-(--workspace-topbar-height)">
          {action}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
        <div className="w-full max-w-140 px-8 pt-24 pb-10 sm:px-12 lg:ml-24 lg:px-0 lg:pt-30">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-3 text-base leading-6 text-muted-foreground">{description}</p>
          {note ? (
            <div role="status" className="mt-6 flex items-start gap-2 text-sm">
              <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-text" />
              <div className="min-w-0">
                <p className="font-medium text-foreground">{note.title}</p>
                {note.description ? (
                  <p className="text-muted-foreground [overflow-wrap:anywhere]">
                    {note.description}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="mt-8">{children}</div>
        </div>
      </div>
      {footer}
    </>
  );
}

export function OnboardingFooter({
  onBack,
  children,
}: {
  // Absent on the first step.
  readonly onBack?: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  return (
    <footer className="flex h-18 shrink-0 items-center justify-between gap-3 border-t border-border bg-background px-8 sm:px-12 lg:px-24">
      {onBack ? (
        <Button variant="ghost-muted" onClick={onBack}>
          <ArrowLeftIcon aria-hidden />
          <T context="verb, goes to the previous setup step">Back</T>
        </Button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">{children}</div>
    </footer>
  );
}
