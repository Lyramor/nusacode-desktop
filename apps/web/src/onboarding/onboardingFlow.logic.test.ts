import { describe, expect, it } from "vite-plus/test";

import {
  isSkillChecked,
  onboardingLanguage,
  selectedSkills,
  setSourceChecked,
  toggleSkill,
} from "./onboardingFlow.logic";

const claude = {
  label: "Claude Code",
  path: "~/.claude/skills",
  skills: [
    { name: "deploy-vps", description: null },
    { name: "excel-import", description: null },
  ],
};
const codex = {
  label: "Codex",
  path: "~/.codex/skills",
  skills: [{ name: "lint", description: null }],
};

describe("onboardingLanguage", () => {
  it("keeps a saved choice and otherwise follows the system", () => {
    expect(onboardingLanguage("en", "id")).toBe("en");
    expect(onboardingLanguage("system", "id")).toBe("id");
    expect(onboardingLanguage("system", "de")).toBe("en");
  });
});

describe("skill selection", () => {
  it("starts with everything checked and follows toggles per skill and per agent", () => {
    const none = new Set<string>();
    expect(selectedSkills([claude, codex], none)).toHaveLength(3);

    const oneOff = toggleSkill(none, "Claude Code", "excel-import");
    expect(isSkillChecked(oneOff, "Claude Code", "excel-import")).toBe(false);
    expect(selectedSkills([claude, codex], oneOff)).toEqual([
      { source: "Claude Code", name: "deploy-vps" },
      { source: "Codex", name: "lint" },
    ]);

    const claudeOff = setSourceChecked(oneOff, claude, false);
    expect(selectedSkills([claude, codex], claudeOff)).toEqual([{ source: "Codex", name: "lint" }]);
    expect(selectedSkills([claude, codex], setSourceChecked(claudeOff, claude, true))).toHaveLength(
      3,
    );
  });
});
