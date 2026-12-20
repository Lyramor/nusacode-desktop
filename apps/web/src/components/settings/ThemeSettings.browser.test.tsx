import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { CUSTOM_THEMES_STORAGE_KEY, invalidateCustomThemes } from "../../themePalette";
import { ThemeLibrary } from "./ThemeSettings";

function isolateThemes() {
  const previous = localStorage.getItem(CUSTOM_THEMES_STORAGE_KEY);
  localStorage.removeItem(CUSTOM_THEMES_STORAGE_KEY);
  invalidateCustomThemes();
  return {
    [Symbol.dispose]() {
      if (previous === null) localStorage.removeItem(CUSTOM_THEMES_STORAGE_KEY);
      else localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, previous);
      invalidateCustomThemes();
    },
  };
}

async function renderLibrary(theme: string, appearanceMode: "light" | "dark" | "system") {
  const setTheme = vi.fn(() => true);
  const setAppearanceMode = vi.fn(() => true);
  return {
    screen: await render(
      <ThemeLibrary
        appearanceMode={appearanceMode}
        customThemes={[]}
        initialAppearance="light"
        isImportOpen={false}
        onImportOpenChange={() => {}}
        refreshTheme={() => {}}
        setAppearanceMode={setAppearanceMode}
        setTheme={setTheme}
        setThemeHalf={() => true}
        theme={theme}
        themeHalves={null}
      />,
    ),
    setTheme,
    setAppearanceMode,
  };
}

describe("ThemeLibrary", () => {
  it("offers NusaGate as the default palette and no T3 palette", async () => {
    using _themes = isolateThemes();
    const { screen } = await renderLibrary("system", "system");
    await using _screen = screen;

    const palettes = page.getByRole("group", { name: "Color palette" });
    const labels = Array.from(
      palettes.element().querySelectorAll("button"),
      (button) => button.querySelector("span.font-medium")?.textContent,
    );
    expect(labels).toEqual(["NusaGate", "Grove", "Ocean", "Ember", "Iris"]);
    expect(palettes.element().textContent).not.toMatch(/T3/);

    const nusagate = palettes.getByRole("button", { name: /NusaGate/ });
    await expect.element(nusagate).toHaveAttribute("aria-pressed", "true");
    expect(nusagate.element().textContent).toContain("Default");
  });

  it("switches palettes and appearance modes", async () => {
    using _themes = isolateThemes();
    const { screen, setTheme, setAppearanceMode } = await renderLibrary("ocean", "light");
    await using _screen = screen;

    const palettes = page.getByRole("group", { name: "Color palette" });
    await expect
      .element(palettes.getByRole("button", { name: /Ocean/ }))
      .toHaveAttribute("aria-pressed", "true");

    await userEvent.click(palettes.getByRole("button", { name: /Grove/ }));
    expect(setTheme).toHaveBeenLastCalledWith("grove");
    // Going back to NusaGate keeps the picked appearance instead of following the OS.
    await userEvent.click(palettes.getByRole("button", { name: /NusaGate/ }));
    expect(setTheme).toHaveBeenLastCalledWith("light");

    const modes = page.getByRole("group", { name: "Appearance mode" });
    await expect
      .element(modes.getByRole("button", { name: "Use light mode" }))
      .toHaveAttribute("aria-pressed", "true");
    await userEvent.click(modes.getByRole("button", { name: "Follow the system appearance" }));
    expect(setAppearanceMode).toHaveBeenLastCalledWith("system");
  });
});
