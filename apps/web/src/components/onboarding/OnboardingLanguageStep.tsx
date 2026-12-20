import { T, useGT } from "gt-react";
import type { ReactNode } from "react";

import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { resolveWebLocaleSelection } from "../../i18n/locales";
import { cn } from "../../lib/utils";
import { onboardingLanguage, type OnboardingLanguage } from "../../onboarding/onboardingFlow.logic";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Radio, RadioGroup } from "../ui/radio-group";
import { toastManager } from "../ui/toast";
import { OnboardingFooter, OnboardingPage } from "./OnboardingLayout";

// Each language is named and sampled in itself, so these stay as written in every UI language.
const LANGUAGES: ReadonlyArray<{
  readonly id: OnboardingLanguage;
  readonly name: string;
  readonly sample: string;
}> = [
  { id: "id", name: "Bahasa Indonesia", sample: "Ketik pesan, lalu tekan Enter untuk mengirim." },
  { id: "en", name: "English", sample: "Type a message, then press Enter to send." },
];

function systemCatalogLocale() {
  return resolveWebLocaleSelection(
    "system",
    navigator.languages,
    window.desktopBridge?.getPreferredSystemLanguages(),
  ).catalogLocale;
}

/** Picking a language applies it at once: the whole setup redraws in it. */
export function OnboardingLanguageStep({ onNext }: { readonly onNext: () => void }) {
  const gt = useGT();
  const setting = useClientSettings((settings) => settings.language);
  const system = systemCatalogLocale();
  return (
    <OnboardingLanguageStepView
      chosen={onboardingLanguage(setting, system)}
      system={system}
      onChoose={(language) => {
        if (language === setting) return;
        updateClientSettings({ language }).catch(() =>
          toastManager.add({ type: "error", title: gt`Could not change the language` }),
        );
      }}
      onNext={onNext}
    />
  );
}

export function OnboardingLanguageStepView({
  chosen,
  system,
  onChoose,
  onNext,
}: {
  readonly chosen: OnboardingLanguage;
  // The catalog locale "system" resolves to, which gets the Matches system badge.
  readonly system: string;
  readonly onChoose: (language: OnboardingLanguage) => void;
  readonly onNext: () => void;
}) {
  const gt = useGT();
  return (
    <OnboardingPage
      title={<T>Choose your language</T>}
      description={
        <T>
          The language of NusaCode's screens: menus, settings, and their messages. The agent still
          replies in whatever language you write in.
        </T>
      }
      footer={
        <OnboardingFooter>
          <Button variant="ghost-muted" onClick={onNext}>
            <T context="verb, skips a setup step">Skip</T>
          </Button>
          <Button onClick={onNext}>
            <T context="verb, goes to the next setup step">Continue</T>
          </Button>
        </OnboardingFooter>
      }
    >
      <RadioGroup
        aria-label={gt`Language`}
        value={chosen}
        onValueChange={(value) => onChoose(value as OnboardingLanguage)}
      >
        {LANGUAGES.map((language) => (
          <LanguageCard
            key={language.id}
            id={language.id}
            name={language.name}
            sample={language.sample}
            selected={chosen === language.id}
            badge={
              system === language.id ? (
                <Badge variant="success">
                  <T context="badge, the language matches the operating system">Matches system</T>
                </Badge>
              ) : null
            }
          />
        ))}
      </RadioGroup>
      <p className="mt-4 text-xs text-muted-foreground">
        <T>You can change this anytime in Settings &gt; General.</T>
      </p>
    </OnboardingPage>
  );
}

function LanguageCard({
  id,
  name,
  sample,
  selected,
  badge,
}: {
  readonly id: OnboardingLanguage;
  readonly name: string;
  readonly sample: string;
  readonly selected: boolean;
  readonly badge: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-4 rounded-xl border bg-card px-5 py-4 transition-colors",
        selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-input",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2 text-base font-medium">
          <span lang={id}>{name}</span>
          {badge}
        </span>
        <span className="text-sm text-muted-foreground" lang={id}>
          {sample}
        </span>
      </span>
      <Radio value={id} />
    </label>
  );
}
