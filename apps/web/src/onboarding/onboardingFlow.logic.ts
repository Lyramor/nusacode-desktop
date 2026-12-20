import type { SkillImportSource } from "@t3tools/contracts";

/** First-run setup in order. Finishing the last step lands in the workspace. */
export const ONBOARDING_STEPS = ["language", "skills", "provider"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The two languages setup offers, as catalog locales. */
export type OnboardingLanguage = "id" | "en";

/**
 * The language setup shows as chosen: the saved one, else what "system" resolves to, so a first
 * run on an Indonesian OS starts on Indonesian without saving anything.
 */
export function onboardingLanguage(
  setting: string,
  systemCatalogLocale: string,
): OnboardingLanguage {
  if (setting === "id" || setting === "en") return setting;
  return systemCatalogLocale === "id" ? "id" : "en";
}

const skillKey = (source: string, name: string) => `${source}\u0000${name}`;

/**
 * Checked skills are everything found minus what the person unchecked, so a scan that lands
 * later starts fully checked without copying the list into state.
 */
export function selectedSkills(
  sources: ReadonlyArray<SkillImportSource>,
  unchecked: ReadonlySet<string>,
): Array<{ readonly source: string; readonly name: string }> {
  return sources.flatMap((source) =>
    source.skills
      .filter((skill) => !unchecked.has(skillKey(source.label, skill.name)))
      .map((skill) => ({ source: source.label, name: skill.name })),
  );
}

export function isSkillChecked(
  unchecked: ReadonlySet<string>,
  source: string,
  name: string,
): boolean {
  return !unchecked.has(skillKey(source, name));
}

export function toggleSkill(
  unchecked: ReadonlySet<string>,
  source: string,
  name: string,
): ReadonlySet<string> {
  const next = new Set(unchecked);
  const key = skillKey(source, name);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Checks or unchecks every skill of one agent. */
export function setSourceChecked(
  unchecked: ReadonlySet<string>,
  source: SkillImportSource,
  checked: boolean,
): ReadonlySet<string> {
  const next = new Set(unchecked);
  for (const skill of source.skills) {
    const key = skillKey(source.label, skill.name);
    if (checked) next.delete(key);
    else next.add(key);
  }
  return next;
}
