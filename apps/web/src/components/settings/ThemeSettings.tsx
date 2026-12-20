import {
  CheckIcon,
  CopyIcon,
  MonitorIcon,
  MoonIcon,
  PaintbrushIcon,
  PenLineIcon,
  PlusIcon,
  SunIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useState, type ReactElement } from "react";
import { useEnvironmentThemeDefinitions } from "../../hooks/useEnvironmentTheme";
import { readThemeHalvesRaw } from "../../hooks/useTheme";
import { cn } from "../../lib/utils";
import { textDirection } from "../../textDirection";
import {
  getStandardThemeColors,
  getThemeColorsForMode,
  getThemeDefinition,
  singleAppearanceOf,
  getThemeModes,
  removeCustomThemes,
  serializeThemeFile,
  type ThemeAppearance,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeHalves,
  EMBER_THEME,
  GROVE_THEME,
  IRIS_THEME,
  OCEAN_THEME,
} from "../../themePalette";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ThemeImportDialog } from "./ThemeImportDialog";
import { useThemeEditorStore } from "./themeEditorStore";
import {
  STANDARD_THEME_CARDS,
  getThemeCardDefinition,
  previewColorsOf,
  ThemePreviewCircles,
  ThemePreviewCircle,
  type ThemeCardDefinition,
  type ThemeMode,
} from "./ThemePreviewCircles";
import { ThemeWireframe } from "./ThemeWireframe";
import { T, msg, useGT, useMessages, plural, part } from "gt-react";

const MAINTAINER_THEMES: ReadonlyArray<ThemeDefinition> = [
  GROVE_THEME,
  OCEAN_THEME,
  EMBER_THEME,
  IRIS_THEME,
];

// Keyed by theme id; "default" is the standard NusaGate palette, which has no theme id.
const PALETTE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  default: msg("Forest green on mint white. NusaGate's own palette."),
  grove: msg("A softer, warmer olive green."),
  ocean: msg("Sea blue on a blue-gray ground."),
  ember: msg("Ember orange and earth brown, with warm contrast."),
  iris: msg("Soft violet with dark indigo ink."),
};

// Light accent, dark accent, light ground, ink: enough to tell the palettes apart at a glance.
function paletteSwatches(
  light: ThemeColors | null,
  dark: ThemeColors | null,
): ReadonlyArray<{ role: string; color: string }> {
  const swatches = [
    { role: "light-accent", color: light?.accent },
    { role: "dark-accent", color: dark?.accent },
    { role: "ground", color: light?.canvas },
    { role: "ink", color: light?.text },
  ];
  return swatches.flatMap(({ role, color }) => (color === undefined ? [] : [{ role, color }]));
}

function RadioMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
        checked ? "border-primary" : "border-border-strong",
      )}
    >
      {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
    </span>
  );
}

function AppearanceHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-1 px-1">
      <h2 className="text-title font-medium text-foreground">{title}</h2>
      <p className="text-xs text-fg-2">{description}</p>
    </div>
  );
}

function collectionVariantLabels(themes: ReadonlyArray<ThemeDefinition>): ReadonlyArray<string> {
  if (themes.length === 0) return [];
  const words = themes.map((theme) => theme.label.trim().split(/\s+/));
  const firstWords = words[0]!;
  const sharedWordCount = firstWords.findIndex((word, index) =>
    words.some((labelWords) => labelWords[index]?.toLocaleLowerCase() !== word.toLocaleLowerCase()),
  );
  const prefixLength = sharedWordCount === -1 ? firstWords.length - 1 : sharedWordCount;

  return themes.map((theme, index) => {
    const shortLabel = words[index]?.slice(Math.max(0, prefixLength)).join(" ").trim();
    return shortLabel || theme.label;
  });
}

function downloadThemeFile(filename: string, contents: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  // Delay revocation so browsers can open the download stream.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function ThemeVariantTooltip({
  label,
  children,
  holdPositionOnExit = false,
}: {
  label: string;
  children: ReactElement;
  holdPositionOnExit?: boolean;
}) {
  return (
    <SharedTooltipTrigger render={children} label={label} holdPositionOnExit={holdPositionOnExit} />
  );
}

function ThemeLibraryCard({
  theme,
  isActive,
  onUse,
  onUseMode,
  activeModes,
  onEdit,
  onDuplicate,
  onDownload,
  onRemove,
  variantNavigation,
}: {
  theme: ThemeCardDefinition;
  isActive: boolean;
  onUse: () => void;
  onUseMode: (mode: ThemeMode) => void;
  activeModes: ReadonlyArray<ThemeMode>;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDownload?: () => void;
  onRemove?: () => void;
  variantNavigation?: {
    collectionLabel: string;
    options: ReadonlyArray<{
      themeIndex: number;
      label: string;
      activeModes: ReadonlyArray<ThemeMode>;
      preview: ThemeCardDefinition["previews"][number];
    }>;
    onSelectAndUse: (themeIndex: number, mode: ThemeAppearance) => void;
  };
}) {
  const gt = useGT();
  const cardModes = theme.previews.map((preview) => preview.mode);
  const [radialModeOpen, setRadialModeOpen] = useState<ThemeAppearance | null>(null);
  const radialModeGroups = (["light", "dark"] as const).map((mode) => {
    const options =
      variantNavigation?.options.flatMap((option) => {
        const preview = option.preview;
        return preview.mode === mode ? [{ option, preview }] : [];
      }) ?? [];
    return {
      mode,
      options,
      selected: options.find(({ option }) => option.activeModes.includes(mode)) ?? options[0],
    };
  });
  const hasOpenRadialPicker = radialModeGroups.some(
    (group) => group.mode === radialModeOpen && group.options.length > 1,
  );
  return (
    <SharedTooltipTrigger
      render={
        <div
          className={cn(
            "cursor-pointer overflow-hidden rounded-xl border border-border/70 bg-card/60 transition-colors hover:bg-accent/10",
            isActive && "bg-accent/30",
          )}
          data-theme-library-card={theme.id}
          onClick={onUse}
          style={isActive ? { boxShadow: "inset 0 0 0 1px var(--ring)" } : undefined}
        >
          <div className="relative">
            {variantNavigation ? (
              <div
                aria-label={gt`Light and dark theme variants`}
                className="relative h-20"
                role="group"
                onBlurCapture={(event) => {
                  const nextTarget = event.relatedTarget;
                  if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
                    setRadialModeOpen(null);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Escape" || !hasOpenRadialPicker) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const trigger = event.currentTarget.querySelector<HTMLButtonElement>(
                    `[data-radial-trigger="${radialModeOpen}"]`,
                  );
                  // Focus first: the trigger's onFocus reopen is batched before this close.
                  if (event.target !== trigger) trigger?.focus();
                  setRadialModeOpen(null);
                }}
                onMouseLeave={() => setRadialModeOpen(null)}
              >
                {radialModeGroups.map(({ mode, options, selected }) => {
                  if (!selected) return null;
                  const rootOffsetX = mode === "light" ? -52 : 52;
                  const isOpen = radialModeOpen === mode;
                  const isActive = selected.option.activeModes.includes(mode);
                  const modeLabel = mode === "light" ? gt`Light` : gt`Dark`;
                  return (
                    <div className="contents" key={mode}>
                      <ThemeVariantTooltip label={`${modeLabel}: ${selected.option.label}`}>
                        <button
                          aria-label={
                            options.length > 1
                              ? mode === "light"
                                ? gt`Choose light variant, ${{ length: options.length }} options, currently ${{ label: selected.option.label }}`
                                : gt`Choose dark variant, ${{ length: options.length }} options, currently ${{ label: selected.option.label }}`
                              : mode === "light"
                                ? gt`Use light variant, currently ${{ label: selected.option.label }}`
                                : gt`Use dark variant, currently ${{ label: selected.option.label }}`
                          }
                          aria-pressed={isActive}
                          className="absolute left-1/2 top-2 z-20 flex size-14 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-5 focus-visible:outline-foreground/60"
                          data-radial-trigger={mode}
                          style={{
                            transform: `translateX(calc(-50% + ${rootOffsetX}px))`,
                          }}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            variantNavigation.onSelectAndUse(selected.option.themeIndex, mode);
                          }}
                          onFocus={() => setRadialModeOpen(mode)}
                          onMouseEnter={() => setRadialModeOpen(mode)}
                        >
                          <ThemePreviewCircle
                            colors={selected.preview.colors}
                            mode={selected.preview.mode}
                          />
                          {isActive ? (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-ring"
                            />
                          ) : null}
                          {isActive ? (
                            <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full border border-border/70 bg-background text-foreground shadow-sm">
                              {mode === "light" ? (
                                <SunIcon className="size-2.5" />
                              ) : (
                                <MoonIcon className="size-2.5" />
                              )}
                            </span>
                          ) : null}
                        </button>
                      </ThemeVariantTooltip>
                      <span
                        className="pointer-events-none absolute bottom-0 left-1/2 inline-flex max-w-24 -translate-x-1/2 items-center gap-1 text-2xs font-medium text-foreground"
                        style={{ marginLeft: rootOffsetX }}
                      >
                        <span className="truncate">{selected.option.label}</span>
                        {options.length > 1 ? (
                          <span className="shrink-0 rounded-full bg-muted px-1 text-3xs text-muted-foreground">
                            +{options.length - 1}
                          </span>
                        ) : null}
                      </span>
                      {options.length > 1
                        ? options.map(({ option, preview }, optionIndex) => {
                            const progress = optionIndex / (options.length - 1) - 0.5;
                            const childOffsetX = rootOffsetX + progress * 68;
                            const childOffsetY = Math.abs(progress) * 10;
                            const optionIsActive = option.activeModes.includes(mode);
                            return (
                              <ThemeVariantTooltip
                                key={option.label}
                                holdPositionOnExit
                                label={
                                  mode === "light"
                                    ? gt`Use ${{ label: option.label }} for light mode`
                                    : gt`Use ${{ label: option.label }} for dark mode`
                                }
                              >
                                <button
                                  aria-label={
                                    mode === "light"
                                      ? optionIsActive
                                        ? gt`Use ${{ label: option.label }} for light mode, currently active`
                                        : gt`Use ${{ label: option.label }} for light mode`
                                      : optionIsActive
                                        ? gt`Use ${{ label: option.label }} for dark mode, currently active`
                                        : gt`Use ${{ label: option.label }} for dark mode`
                                  }
                                  aria-pressed={optionIsActive}
                                  className={cn(
                                    "absolute left-1/2 top-1 z-30 flex size-7 items-center justify-center rounded-full bg-background shadow-sm outline-none transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                                    optionIsActive
                                      ? "ring-2 ring-inset ring-ring"
                                      : "ring-1 ring-border/70",
                                  )}
                                  style={{
                                    opacity: isOpen ? 1 : 0,
                                    pointerEvents: isOpen ? "auto" : "none",
                                    transform: `translate(calc(-50% + ${isOpen ? childOffsetX : rootOffsetX}px), ${isOpen ? childOffsetY : 28}px) scale(${isOpen ? 1 : 0.55})`,
                                    transitionDelay: isOpen ? `${optionIndex * 35}ms` : "0ms",
                                  }}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    variantNavigation.onSelectAndUse(option.themeIndex, mode);
                                  }}
                                  onFocus={() => setRadialModeOpen(mode)}
                                  onMouseEnter={() => setRadialModeOpen(mode)}
                                >
                                  <span className="pointer-events-none scale-[0.43]">
                                    <ThemePreviewCircle
                                      colors={preview.colors}
                                      mode={preview.mode}
                                    />
                                  </span>
                                </button>
                              </ThemeVariantTooltip>
                            );
                          })
                        : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <ThemePreviewCircles
                label={theme.label}
                activeModes={activeModes}
                onSelectMode={onUseMode}
                previews={theme.previews}
              />
            )}
          </div>
          <div className="flex items-center gap-2 px-3 pb-3 pt-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <button
                  aria-label={
                    variantNavigation
                      ? isActive
                        ? gt`Use ${{ collection: variantNavigation.collectionLabel }}, ${{ label: theme.label }} variant, currently active`
                        : gt`Use ${{ collection: variantNavigation.collectionLabel }}, ${{ label: theme.label }} variant`
                      : isActive
                        ? gt`Use ${{ label: theme.label }} theme, currently active`
                        : gt`Use ${{ label: theme.label }} theme`
                  }
                  aria-pressed={isActive}
                  className="min-w-0 cursor-pointer truncate rounded-sm text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                  dir={textDirection(variantNavigation?.collectionLabel ?? theme.label)}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onUse();
                  }}
                >
                  {variantNavigation?.collectionLabel ?? theme.label}
                </button>
              </div>
            </div>
            {onEdit || onDuplicate || onDownload || onRemove ? (
              <div className="flex shrink-0 items-center gap-1">
                {onDuplicate ? (
                  <SharedTooltipTrigger
                    render={
                      <Button
                        aria-label={gt`Duplicate ${{ label: theme.label }}`}
                        size="icon-xs"
                        variant="ghost"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDuplicate();
                        }}
                      >
                        <CopyIcon />
                      </Button>
                    }
                    label={
                      <>
                        <T>Duplicate theme</T>
                      </>
                    }
                  />
                ) : null}
                {onEdit ? (
                  <SharedTooltipTrigger
                    render={
                      <Button
                        aria-label={gt`Edit ${{ label: theme.label }}`}
                        size="icon-xs"
                        variant="ghost"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEdit();
                        }}
                      >
                        <PenLineIcon />
                      </Button>
                    }
                    label={
                      <>
                        <T>Edit theme</T>
                      </>
                    }
                  />
                ) : null}
                {onDownload ? (
                  <SharedTooltipTrigger
                    render={
                      <Button
                        aria-label={gt`Export ${{ label: theme.label }}`}
                        size="icon-xs"
                        variant="ghost"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDownload();
                        }}
                      >
                        <UploadIcon />
                      </Button>
                    }
                    label={
                      <>
                        <T>Export theme file</T>
                      </>
                    }
                  />
                ) : null}
                {onRemove ? (
                  <SharedTooltipTrigger
                    render={
                      <Button
                        aria-label={
                          variantNavigation
                            ? gt`Remove themes from ${{ collectionLabel: variantNavigation.collectionLabel }}`
                            : gt`Remove ${{ label: theme.label }}`
                        }
                        size="icon-xs"
                        variant="ghost-destructive"
                        onClick={(event) => {
                          event.stopPropagation();
                          onRemove();
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    }
                    label={variantNavigation ? gt`Remove themes` : gt`Remove theme`}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      }
      label={
        variantNavigation
          ? gt`Use the first variants for light and dark`
          : cardModes.length > 1
            ? gt`Use for both light and dark`
            : cardModes[0] === "light"
              ? gt`Use for light mode only`
              : gt`Use for dark mode only`
      }
    />
  );
}

function CustomThemeCollectionCard({
  themes,
  activeModesFor,
  onUse,
  onUseMode,
  onDuplicate,
  onEdit,
  onDownload,
  onRemove,
}: {
  themes: ReadonlyArray<ThemeDefinition>;
  activeModesFor: (themeId: string) => ReadonlyArray<ThemeMode>;
  onUse: (theme: ThemeDefinition) => void;
  onUseMode: (theme: ThemeDefinition, mode: ThemeMode) => void;
  onDuplicate: (theme: ThemeDefinition) => void;
  onEdit: (theme: ThemeDefinition) => void;
  onDownload: (theme: ThemeDefinition) => void;
  onRemove: (theme: ThemeDefinition) => void;
}) {
  const [variantIndex, setVariantIndex] = useState(() => {
    const activeIndex = themes.findIndex((theme) => activeModesFor(theme.id).length > 0);
    return activeIndex < 0 ? 0 : activeIndex;
  });
  const safeIndex = Math.min(variantIndex, themes.length - 1);
  const theme = themes[safeIndex];

  if (variantIndex !== safeIndex) setVariantIndex(safeIndex);

  if (!theme) return null;
  const collectionLabel = theme.collection?.label ?? theme.label;
  const variantLabels = collectionVariantLabels(themes);
  const defaultLightTheme = themes.find((candidate) => getThemeModes(candidate).includes("light"));
  const defaultDarkTheme = themes.find((candidate) => getThemeModes(candidate).includes("dark"));
  const selectCollectionDefaults = () => {
    if (themes.length === 1) {
      onUse(theme);
      return;
    }
    if (defaultLightTheme) onUseMode(defaultLightTheme, "light");
    if (defaultDarkTheme) onUseMode(defaultDarkTheme, "dark");
    setVariantIndex(0);
  };

  return (
    <ThemeLibraryCard
      activeModes={activeModesFor(theme.id)}
      isActive={false}
      onDownload={() => onDownload(theme)}
      onDuplicate={() => onDuplicate(theme)}
      onEdit={() => onEdit(theme)}
      onRemove={() => onRemove(theme)}
      onUse={selectCollectionDefaults}
      onUseMode={(mode) => onUseMode(theme, mode)}
      theme={getThemeCardDefinition(theme)}
      {...(themes.length > 1
        ? {
            variantNavigation: {
              collectionLabel,
              options: themes.flatMap((variant, themeIndex) =>
                getThemeCardDefinition(variant).previews.map((preview) => ({
                  themeIndex,
                  label: variantLabels[themeIndex] ?? variant.label,
                  activeModes: activeModesFor(variant.id),
                  preview,
                })),
              ),
              onSelectAndUse: (themeIndex, mode) => {
                const selectedTheme = themes[themeIndex];
                if (!selectedTheme) return;
                setVariantIndex(themeIndex);
                onUseMode(selectedTheme, mode);
              },
            },
          }
        : {})}
    />
  );
}

export function ThemeLibrary({
  theme,
  setTheme,
  appearanceMode,
  setAppearanceMode,
  customThemes,
  initialAppearance,
  refreshTheme,
  isImportOpen,
  onImportOpenChange,
  themeHalves,
  setThemeHalf,
}: {
  theme: string;
  setTheme: (theme: string) => boolean;
  appearanceMode: ThemeMode;
  setAppearanceMode: (mode: ThemeMode) => boolean;
  customThemes: ReadonlyArray<ThemeDefinition>;
  initialAppearance: ThemeAppearance;
  refreshTheme: () => void;
  isImportOpen: boolean;
  onImportOpenChange: (open: boolean) => void;
  themeHalves: ThemeHalves | null;
  setThemeHalf: (appearance: ThemeAppearance, themeId: string | null) => boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const openThemeEditor = useThemeEditorStore((store) => store.openThemeEditor);
  const environmentThemes = useEnvironmentThemeDefinitions();
  const [themeRemovalTarget, setThemeRemovalTarget] = useState<{
    theme: ThemeDefinition;
    collectionThemes: ReadonlyArray<ThemeDefinition>;
  } | null>(null);
  const [isThemeRemovalOpen, setIsThemeRemovalOpen] = useState(false);
  const [themeIdsToRemove, setThemeIdsToRemove] = useState<ReadonlyArray<string>>([]);
  const themeIdsToRemoveSet = new Set(themeIdsToRemove);
  const removeDialogTheme = themeRemovalTarget?.theme;
  const removeDialogCollectionThemes = themeRemovalTarget?.collectionThemes ?? [];
  const canRemoveCollection = removeDialogCollectionThemes.length > 1;
  const removeDialogCollectionLabel =
    removeDialogTheme?.collection?.label ?? removeDialogTheme?.label;

  const notifyThemeSaveFailure = () => {
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: gt`Couldn’t save theme selection`,
        description: gt`Try again.`,
      }),
    );
  };

  const notifyThemeRemovalFailure = () => {
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: gt`Couldn’t remove theme`,
        description: gt`Try again.`,
      }),
    );
  };

  const persistTheme = (nextTheme: string) => {
    const didSave = setTheme(nextTheme);
    if (!didSave) notifyThemeSaveFailure();
    return didSave;
  };

  const handleRemoveTheme = (
    customTheme: ThemeDefinition,
    collectionThemes: ReadonlyArray<ThemeDefinition>,
  ) => {
    setThemeRemovalTarget({ theme: customTheme, collectionThemes });
    setThemeIdsToRemove(collectionThemes.length > 1 ? [] : [customTheme.id]);
    setIsThemeRemovalOpen(true);
  };

  const handleConfirmRemoveTheme = () => {
    if (!themeRemovalTarget) return;
    const removedIds = new Set(themeIdsToRemove);
    if (removedIds.size === 0) return;
    const removesBase = removedIds.has(getThemeDefinition(theme)?.id ?? "");
    // Read raw halves before persistTheme clears them; themeHalves omits published themes not yet streamed
    // in.
    const storedHalves = readThemeHalvesRaw();
    if (removesBase && !persistTheme(appearanceMode === "system" ? "system" : appearanceMode)) {
      return;
    }
    for (const appearance of ["light", "dark"] as const) {
      const half = storedHalves[appearance];
      if (half === undefined) continue;
      const next = half && removedIds.has(half) ? null : removesBase ? half : undefined;
      if (next !== undefined && !setThemeHalf(appearance, next)) {
        notifyThemeRemovalFailure();
        return;
      }
    }
    try {
      removeCustomThemes([...removedIds]);
    } catch {
      notifyThemeRemovalFailure();
      return;
    }
    setIsThemeRemovalOpen(false);
  };

  const baseCardId = getThemeDefinition(theme)?.id ?? null;
  const lightOwner = themeHalves?.light ?? baseCardId;
  const darkOwner = themeHalves?.dark ?? baseCardId;

  const assignHalf = (appearance: ThemeAppearance, cardId: string | null) => {
    const otherAppearance = appearance === "light" ? "dark" : "light";
    // To restore one default appearance, move the themed base to the opposite explicit half.
    if (cardId === null && baseCardId !== null) {
      // Read raw before persistTheme clears the mix; unstreamed published halves must not fall back to the
      // base.
      const otherOwner = readThemeHalvesRaw()[otherAppearance] ?? baseCardId;
      if (!persistTheme(appearanceMode === "system" ? "system" : appearanceMode)) return;
      if (!setThemeHalf(otherAppearance, otherOwner)) {
        setTheme(theme);
        notifyThemeSaveFailure();
      }
      return;
    }
    if (!setThemeHalf(appearance, cardId)) {
      notifyThemeSaveFailure();
    }
  };

  const activeThemeForAppearance =
    getThemeDefinition((initialAppearance === "light" ? lightOwner : darkOwner) ?? "") ?? null;

  const cardDefById = (id: string | null): ThemeCardDefinition => {
    if (id === null) return STANDARD_THEME_CARDS[0]!;
    const definition = getThemeDefinition(id);
    return definition ? getThemeCardDefinition(definition) : STANDARD_THEME_CARDS[0]!;
  };

  const pickColors = (id: string | null, appearance: ThemeAppearance) => {
    const card = cardDefById(id);
    return previewColorsOf(card, appearance) ?? card.previews[0]!.colors;
  };

  const setMode = (mode: ThemeMode) => {
    if (!setAppearanceMode(mode)) notifyThemeSaveFailure();
  };

  const handlePairPick = (cardId: string | null) => (mode: ThemeMode) => {
    if (mode === "system") return;
    assignHalf(mode, cardId);
  };

  const pickedModesFor = (cardId: string | null): ThemeMode[] => {
    const rings: ThemeMode[] = [];
    if (lightOwner === cardId) rings.push("light");
    if (darkOwner === cardId) rings.push("dark");
    return rings;
  };

  const wireframeColors = (appearance: ThemeAppearance) =>
    pickColors(appearance === "light" ? lightOwner : darkOwner, appearance);

  const renderWireframe = (mode: ThemeMode) => (
    <ThemeWireframe
      className="h-28 rounded-none"
      panes={
        mode === "system"
          ? [
              { clip: "left", colors: wireframeColors("light") },
              { clip: "right", colors: wireframeColors("dark") },
            ]
          : [{ colors: wireframeColors(mode === "dark" ? "dark" : "light") }]
      }
    />
  );

  const renderModeTiles = () => (
    <div aria-label={gt`Appearance mode`} className="grid w-full grid-cols-3 gap-4" role="group">
      {(["light", "dark", "system"] as const).map((mode) => {
        const isActive = appearanceMode === mode;
        const ModeIcon = mode === "light" ? SunIcon : mode === "dark" ? MoonIcon : MonitorIcon;
        return (
          <button
            aria-label={
              mode === "system"
                ? gt`Follow the system appearance`
                : mode === "light"
                  ? gt`Use light mode`
                  : gt`Use dark mode`
            }
            aria-pressed={isActive}
            className={cn(
              "flex cursor-pointer flex-col items-stretch overflow-hidden rounded-xl border bg-card text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              isActive
                ? "border-primary ring-1 ring-primary"
                : "border-border hover:border-border-strong",
            )}
            key={mode}
            onClick={() => setMode(mode)}
            type="button"
          >
            {renderWireframe(mode)}
            <span className="flex h-10 items-center gap-2 border-t border-border-light px-3">
              <ModeIcon className="size-4 text-fg-2" />
              <span className="min-w-0 flex-1 truncate text-ui font-medium text-foreground">
                {mode === "system" ? gt`Follow system` : mode === "light" ? gt`Light` : gt`Dark`}
              </span>
              <RadioMark checked={isActive} />
            </span>
          </button>
        );
      })}
    </div>
  );

  // The row that reads as picked is the palette painting the appearance on screen now.
  const activePaletteId = initialAppearance === "light" ? lightOwner : darkOwner;
  const standardColors = {
    light: getStandardThemeColors("light"),
    dark: getStandardThemeColors("dark"),
  };
  const paletteOptions: ReadonlyArray<{
    id: string | null;
    label: string;
    description: string;
    swatches: ReadonlyArray<{ role: string; color: string }>;
  }> = [
    {
      id: null,
      label: STANDARD_THEME_CARDS[0]!.label,
      description: m(PALETTE_DESCRIPTIONS.default!),
      swatches: paletteSwatches(standardColors.light, standardColors.dark),
    },
    ...MAINTAINER_THEMES.map((maintainerTheme) => ({
      id: maintainerTheme.id,
      label: maintainerTheme.label,
      description: m(PALETTE_DESCRIPTIONS[maintainerTheme.id] ?? ""),
      swatches: paletteSwatches(
        getThemeColorsForMode(maintainerTheme, "light"),
        getThemeColorsForMode(maintainerTheme, "dark"),
      ),
    })),
  ];

  const renderPaletteList = () => (
    <div
      aria-label={gt`Color palette`}
      className="overflow-hidden rounded-xl border border-border bg-card"
      role="group"
    >
      {paletteOptions.map((option, index) => {
        const isActive = activePaletteId === option.id;
        return (
          <button
            aria-pressed={isActive}
            className={cn(
              "flex w-full cursor-pointer items-center gap-4 px-4 py-2.5 text-start outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              index > 0 && "border-t border-border-light",
            )}
            data-theme-library-card={option.id ?? STANDARD_THEME_CARDS[0]!.id}
            key={option.id ?? "standard"}
            onClick={() =>
              option.id === null
                ? persistTheme(appearanceMode === "system" ? "system" : appearanceMode)
                : persistTheme(option.id)
            }
            type="button"
          >
            <span aria-hidden className="flex shrink-0 items-center gap-1.5">
              {option.swatches.map(({ role, color }) => (
                <span
                  className="size-3.5 rounded-full ring-1 ring-foreground/10 ring-inset"
                  key={role}
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-ui font-medium text-foreground">
                {option.label}
              </span>
              {option.description ? (
                <span className="block truncate text-xs text-fg-2">{option.description}</span>
              ) : null}
            </span>
            {option.id === null ? (
              <Badge size="pill" variant="accent">
                {gt({ context: "the palette the app ships with" })`Default`}
              </Badge>
            ) : null}
            <RadioMark checked={isActive} />
          </button>
        );
      })}
    </div>
  );

  const customThemeCollections = [
    ...customThemes
      .reduce((groups, customTheme) => {
        const groupId = customTheme.collection
          ? `collection:${customTheme.collection.id}`
          : `theme:${customTheme.id}`;
        const group = groups.get(groupId);
        if (group) group.push(customTheme);
        else groups.set(groupId, [customTheme]);
        return groups;
      }, new Map<string, ThemeDefinition[]>())
      .entries(),
  ];
  const visibleEnvironmentThemes = environmentThemes.filter(
    // Saved themes win id resolution; show only their card to avoid duplicate keys.
    (environmentTheme) => !customThemes.some((theme) => theme.id === environmentTheme.id),
  );
  const hasOwnThemes = visibleEnvironmentThemes.length > 0 || customThemeCollections.length > 0;

  // Imported and self-made themes keep their cards, which can split light and dark.
  const renderPairGrid = () => (
    <div
      className="grid w-full gap-2"
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))" }}
    >
      {visibleEnvironmentThemes.map((environmentTheme) => (
        <ThemeLibraryCard
          activeModes={pickedModesFor(environmentTheme.id)}
          isActive={false}
          key={environmentTheme.id}
          onDuplicate={() =>
            openThemeEditor({
              editingThemeId: null,
              seedThemeId: environmentTheme.id,
              seedName: gt`${{ label: environmentTheme.label }} copy`,
              initialAppearance,
            })
          }
          onUse={() => {
            const half = singleAppearanceOf(environmentTheme);
            if (half === null) persistTheme(environmentTheme.id);
            else assignHalf(half, environmentTheme.id);
          }}
          onUseMode={handlePairPick(environmentTheme.id)}
          theme={getThemeCardDefinition(environmentTheme)}
        />
      ))}
      {customThemeCollections.map(([collectionId, themes]) => (
        <CustomThemeCollectionCard
          activeModesFor={pickedModesFor}
          key={collectionId}
          onDownload={(customTheme) =>
            downloadThemeFile(`${customTheme.id}.json`, serializeThemeFile(customTheme))
          }
          onDuplicate={(customTheme) =>
            openThemeEditor({
              editingThemeId: null,
              seedThemeId: customTheme.id,
              seedName: gt`${{ label: customTheme.label }} copy`,
              initialAppearance,
            })
          }
          onEdit={(customTheme) =>
            openThemeEditor({
              editingThemeId: customTheme.id,
              seedThemeId: null,
              seedName: null,
              initialAppearance,
            })
          }
          onRemove={(customTheme) => handleRemoveTheme(customTheme, themes)}
          onUse={(customTheme) => {
            const modes = getThemeModes(customTheme);
            if (modes.length === 1) assignHalf(modes[0]!, customTheme.id);
            else persistTheme(customTheme.id);
          }}
          onUseMode={(customTheme, mode) => handlePairPick(customTheme.id)(mode)}
          themes={themes}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <AppearanceHeading
          title={gt`Theme`}
          description={gt`Follow system matches the light or dark mode on your Mac, Windows, or Linux.`}
        />
        {renderModeTiles()}
      </section>
      <section className="space-y-4">
        <AppearanceHeading
          title={gt`Color palette`}
          description={gt`Sets the accent and background colors, in light and dark alike.`}
        />
        {renderPaletteList()}
        {hasOwnThemes ? (
          <div className="space-y-3 pt-2">
            <h3 className="px-1 text-ui font-medium text-foreground">{gt`Your themes`}</h3>
            {renderPairGrid()}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              openThemeEditor({
                editingThemeId: null,
                seedThemeId: activeThemeForAppearance?.id ?? null,
                seedName: null,
                initialAppearance,
              })
            }
          >
            <PaintbrushIcon />
            <T>Create theme</T>
          </Button>
          <Button size="xs" variant="outline" onClick={() => onImportOpenChange(true)}>
            <PlusIcon />
            <T>Add theme</T>
          </Button>
        </div>
      </section>
      <ThemeImportDialog
        onImportedMany={(importedThemes, { updated }) => {
          if (updated) refreshTheme();
          const title = updated
            ? gt`${plural(
                { count: importedThemes.length },
                {
                  "=1": part`${{ label: importedThemes[0]!.label }} updated`,
                  other: part`${{ count: importedThemes.length }} themes updated`,
                },
              )}`
            : gt`${plural(
                { count: importedThemes.length },
                {
                  "=1": part`${{ label: importedThemes[0]!.label }} added`,
                  other: part`${{ count: importedThemes.length }} themes added`,
                },
              )}`;
          toastManager.add(
            stackedThreadToast({
              type: "success",
              title,
              description: importedThemes.map((imported) => imported.label).join(", "),
            }),
          );
        }}
        onImported={(importedTheme) => {
          const modes = getThemeModes(importedTheme);
          if (modes.length === 1) {
            assignHalf(modes[0]!, importedTheme.id);
            toastManager.add(
              stackedThreadToast({
                type: "success",
                title: gt`${{ label: importedTheme.label }} added`,
                description:
                  modes[0] === "light"
                    ? gt`It’s now your light theme.`
                    : gt`It’s now your dark theme.`,
              }),
            );
            return true;
          }
          if (!persistTheme(importedTheme.id)) return false;
          toastManager.add(
            stackedThreadToast({
              type: "success",
              title: gt`${{ label: importedTheme.label }} added`,
              description: gt`It’s now active.`,
            }),
          );
          return true;
        }}
        onOpenChange={onImportOpenChange}
        open={isImportOpen}
      />
      <AlertDialog open={isThemeRemovalOpen} onOpenChange={setIsThemeRemovalOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {canRemoveCollection
                ? gt`Remove themes from “${{ removeDialogCollectionLabel }}”?`
                : gt`Remove “${{ label: removeDialogTheme?.label }}”?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {canRemoveCollection
                ? gt`Select the variants you want to remove. You can restore them by importing the extension again.`
                : gt`You can bring it back anytime by importing its JSON file.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {canRemoveCollection ? (
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto px-6 pb-6 sm:grid-cols-2">
              {removeDialogCollectionThemes.map((customTheme) => {
                const checked = themeIdsToRemoveSet.has(customTheme.id);
                const card = getThemeCardDefinition(customTheme);
                const checkboxId = `remove-theme-${customTheme.id}`;
                return (
                  <label
                    className="group relative flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border/70 bg-muted/25 p-3 has-checked:border-ring has-checked:bg-accent/20 hover:bg-muted/40"
                    htmlFor={checkboxId}
                    key={customTheme.id}
                  >
                    <span className="absolute right-2 top-2 inline-grid size-5 grid-cols-1 sm:size-4">
                      <input
                        checked={checked}
                        className="col-start-1 row-start-1 size-full appearance-none rounded-sm border border-input bg-background outline-none checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring checked:focus-visible:inset-ring-3 checked:focus-visible:inset-ring-background dark:not-checked:bg-input/32 forced-colors:appearance-auto"
                        id={checkboxId}
                        name="themes-to-remove"
                        type="checkbox"
                        onChange={(event) => {
                          const shouldRemove = event.currentTarget.checked;
                          setThemeIdsToRemove((current) =>
                            shouldRemove
                              ? [...current, customTheme.id]
                              : current.filter((themeId) => themeId !== customTheme.id),
                          );
                        }}
                      />
                      <CheckIcon className="pointer-events-none col-start-1 row-start-1 size-3.5 shrink-0 self-center justify-self-center stroke-primary-foreground opacity-0 group-has-checked:opacity-100 sm:size-3" />
                    </span>
                    <span className="flex min-h-12 items-center justify-center gap-1">
                      {card.previews.map((preview) => (
                        <span
                          className="flex size-11 shrink-0 items-center justify-center"
                          key={preview.mode}
                        >
                          <span className="flex scale-75">
                            <ThemePreviewCircle colors={preview.colors} mode={preview.mode} />
                          </span>
                        </span>
                      ))}
                    </span>
                    <p className="max-w-full truncate text-center text-base font-medium text-foreground sm:text-sm">
                      {customTheme.label}
                    </p>
                  </label>
                );
              })}
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              <T>Cancel</T>
            </AlertDialogClose>
            <Button
              disabled={themeIdsToRemove.length === 0}
              variant="destructive"
              onClick={handleConfirmRemoveTheme}
            >
              {canRemoveCollection
                ? themeIdsToRemove.length > 0
                  ? gt`Remove selected (${{ count: themeIdsToRemove.length }})`
                  : gt`Remove selected`
                : gt`Remove theme`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
}
