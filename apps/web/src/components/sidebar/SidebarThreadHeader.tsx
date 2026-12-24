import { useGT } from "gt-react";
import { Link, useLocation } from "@tanstack/react-router";
import { ClapperboardIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react";
import {
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { SidebarInput, SidebarMenuButton, useSidebarMobile } from "../ui/sidebar";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { textDirection } from "~/textDirection";

export interface SidebarThreadHeaderProps {
  hasProjects: boolean;
  projectScope: ReactNode;
  onNewThread: (event: ReactMouseEvent) => void;
  newThreadDisabled: boolean;
  newThreadShortcutLabel: string | null | undefined;
  newThreadInProjectShortcutLabel: string | null | undefined;
  showNewThreadInProjectHint: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchFocus: () => void;
  onSearchKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  isSearching: boolean;
  searchResultCount: number;
  activeSearchResultIndex: number;
  onClearSearch: () => void;
}

export function SidebarThreadHeader({
  hasProjects,
  projectScope,
  onNewThread,
  newThreadDisabled,
  newThreadShortcutLabel,
  newThreadInProjectShortcutLabel,
  showNewThreadInProjectHint,
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  onSearchFocus,
  onSearchKeyDown,
  isSearching,
  searchResultCount,
  activeSearchResultIndex,
  onClearSearch,
}: SidebarThreadHeaderProps) {
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const onStudio = useLocation({ select: (location) => /^\/studio\/?$/.test(location.pathname) });
  const resultsVisible = searchResultCount > 0;
  // Shrinking results can remove the active option; never leave aria-activedescendant pointing at it.
  const activeResultExists =
    activeSearchResultIndex >= 0 && activeSearchResultIndex < searchResultCount;
  const newThreadLabel = newThreadShortcutLabel
    ? gt`New thread (${{ shortcut: newThreadShortcutLabel }})`
    : gt`New thread`;

  return (
    <div className="isolate flex flex-col gap-2">
      <SharedTooltipTrigger
        render={
          <Button
            className="w-full justify-start"
            disabled={newThreadDisabled}
            onClick={onNewThread}
            aria-label={gt`New thread`}
          />
        }
        label={
          showNewThreadInProjectHint ? (
            <span className="flex flex-col gap-0.5">
              <span>{newThreadLabel}</span>
              <span className="text-muted-foreground">
                {newThreadInProjectShortcutLabel
                  ? gt`New thread in current project: Shift+click (${{ shortcut: newThreadInProjectShortcutLabel }})`
                  : gt`New thread in current project: Shift+click`}
              </span>
            </span>
          ) : (
            newThreadLabel
          )
        }
      >
        <PlusIcon aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{gt`New thread`}</span>
        {newThreadShortcutLabel ? (
          <kbd className="font-sans text-xs font-medium opacity-80">{newThreadShortcutLabel}</kbd>
        ) : null}
      </SharedTooltipTrigger>
      <SidebarMenuButton
        isActive={onStudio}
        render={<Link to="/studio" aria-current={onStudio ? "page" : undefined} />}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
        }}
      >
        <ClapperboardIcon aria-hidden />
        <span className="min-w-0 flex-1 truncate">{gt`Studio`}</span>
      </SidebarMenuButton>
      <div className="flex h-8 min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm text-sidebar-muted-foreground focus-within:border-ring/70">
        <SearchIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <SidebarInput
          ref={searchInputRef}
          nativeInput
          type="search"
          dir={textDirection(searchQuery) ?? "auto"}
          value={searchQuery}
          onChange={(event) => onSearchQueryChange(event.currentTarget.value)}
          onFocus={onSearchFocus}
          onKeyDown={onSearchKeyDown}
          placeholder={gt({ context: "search field placeholder" })`Search threads`}
          aria-label={gt`Search threads`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={resultsVisible}
          aria-controls={resultsVisible ? "sidebar-thread-search-results" : undefined}
          aria-activedescendant={
            activeResultExists
              ? `sidebar-thread-search-result-${activeSearchResultIndex}`
              : undefined
          }
          className="min-w-0 flex-1"
        />
        {isSearching ? (
          <Button
            type="button"
            size="icon-micro"
            variant="ghost-muted"
            className="shrink-0"
            aria-label={gt`Clear thread search`}
            onClick={() => {
              onClearSearch();
              searchInputRef.current?.focus();
            }}
          >
            <XIcon className="size-3" />
          </Button>
        ) : null}
      </div>
      {hasProjects && !isSearching ? (
        <div className="mt-3 flex h-6 items-center justify-between gap-2 px-2">
          <span className="text-xs font-medium text-sidebar-muted-foreground">
            {gt({ context: "sidebar section label" })`Projects`}
          </span>
          {projectScope}
        </div>
      ) : null}
    </div>
  );
}

export function SidebarHeaderIconButton({
  label,
  tooltip = label,
  className,
  children,
  ...rest
}: {
  label: string;
  tooltip?: ReactNode;
  className?: string | undefined;
  children?: ReactNode;
} & Omit<
  ComponentProps<typeof SidebarMenuButton>,
  "children" | "className" | "tooltip" | "isActive" | "aria-label"
>) {
  return (
    <SharedTooltipTrigger
      render={
        <SidebarMenuButton
          size="icon"
          type="button"
          aria-label={label}
          {...rest}
          className={cn("relative size-7 shrink-0 not-pointer-fine:overflow-visible", className)}
        />
      }
      label={tooltip}
    >
      {children}
      <span
        aria-hidden
        className="absolute left-1/2 top-1/2 -z-10 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
      />
    </SharedTooltipTrigger>
  );
}
