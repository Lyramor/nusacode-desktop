import { ProviderDriverKind } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  isHiddenProviderOn,
  providerMonogram,
  toggledHiddenProviderInstance,
} from "./hiddenProviders.logic";

const codex = ProviderDriverKind.make("codex");

describe("hidden providers", () => {
  it("counts a hidden provider as off until its instance is written down", () => {
    expect(isHiddenProviderOn(undefined)).toBe(false);
    expect(isHiddenProviderOn({ driver: codex, enabled: true })).toBe(true);
    expect(isHiddenProviderOn({ driver: codex, enabled: false })).toBe(false);
  });

  it("keeps the instance and its settings when turned off", () => {
    expect(
      toggledHiddenProviderInstance(codex, { driver: codex, displayName: "Work" }, false),
    ).toEqual({ driver: codex, displayName: "Work", enabled: false });
  });

  it("clears an old config switch that would keep it off", () => {
    expect(
      toggledHiddenProviderInstance(
        codex,
        { driver: codex, enabled: false, config: { enabled: false, setupMode: "managed" } },
        true,
      ),
    ).toEqual({ driver: codex, enabled: true, config: { enabled: true, setupMode: "managed" } });
  });

  it("makes two letters for a provider it does not know", () => {
    expect(providerMonogram("Work")).toBe("Wo");
    expect(providerMonogram("my-acp agent")).toBe("MA");
  });
});
