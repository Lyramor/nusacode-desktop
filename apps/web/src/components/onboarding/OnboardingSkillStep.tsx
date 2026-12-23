import {
  AuthProvidersManageScope,
  type EnvironmentId,
  type SkillImportScanResult,
  type SkillImportSource,
} from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { PuzzleIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";

import {
  isSkillChecked,
  selectedSkills,
  setSourceChecked,
  toggleSkill,
} from "../../onboarding/onboardingFlow.logic";
import { useEnvironmentQuery } from "../../state/query";
import { useEnvironmentScope } from "../../state/session";
import { skillImport, skillImportScan } from "../../state/skillImport";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button, InlineButton } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Skeleton } from "../ui/skeleton";
import { toastManager } from "../ui/toast";
import { OnboardingFooter, type OnboardingNote, OnboardingPage } from "./OnboardingLayout";

const QUIET = { reportFailure: false, reportDefect: false } as const;

/**
 * Copies skills other coding agents have into NusaCode, as the CLI's `/setup` does. NusaCode
 * ships no skills of its own to recommend, so there is no recommendation list here.
 */
export function OnboardingSkillStep({
  environmentId,
  onBack,
  onNext,
  onImported,
}: {
  readonly environmentId: EnvironmentId;
  readonly onBack: () => void;
  readonly onNext: () => void;
  /** Moves on and shows the result on the next step. */
  readonly onImported: (note: OnboardingNote) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const canManage = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const scan = useEnvironmentQuery(
    canManage ? skillImportScan({ environmentId, input: {} }) : null,
    m,
  );
  const runImport = useAtomCommand(skillImport, QUIET);

  const importSkills = async (skills: ReadonlyArray<{ source: string; name: string }>) => {
    const result = await runImport({ environmentId, input: { skills } });
    if (result._tag !== "Success") {
      if (isAtomCommandInterrupted(result)) return;
      const cause = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt`Could not import the skills`,
        ...(cause instanceof Error
          ? { description: thrownErrorMessage(cause, m) ?? cause.message }
          : {}),
      });
      return;
    }
    const { imported, skipped } = result.value;
    const skippedNames = skipped.join(", ");
    scan.refresh();
    onImported(
      imported.length === 0
        ? { title: gt`Nothing new to import` }
        : {
            title: gt`${plural(
              { count: imported.length },
              {
                one: part`Imported ${{ count: imported.length }} skill`,
                other: part`Imported ${{ count: imported.length }} skills`,
              },
            )}`,
            description:
              skipped.length === 0
                ? gt`They load from your next session.`
                : gt`They load from your next session. Skipped, already there or too large: ${{ skippedNames }}`,
          },
    );
  };

  return (
    <OnboardingSkillStepView
      canManage={canManage}
      scan={scan.data}
      scanFailed={scan.error !== null && scan.data === null}
      onRetry={() => scan.refresh()}
      onImport={importSkills}
      onBack={onBack}
      onNext={onNext}
    />
  );
}

export function OnboardingSkillStepView({
  canManage,
  scan,
  scanFailed,
  onRetry,
  onImport,
  onBack,
  onNext,
}: {
  readonly canManage: boolean;
  // Null until the first scan lands.
  readonly scan: SkillImportScanResult | null;
  readonly scanFailed: boolean;
  readonly onRetry: () => void;
  // Moves on by itself once the import worked.
  readonly onImport: (skills: ReadonlyArray<{ source: string; name: string }>) => Promise<void>;
  readonly onBack: () => void;
  readonly onNext: () => void;
}) {
  const gt = useGT();
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(() => new Set());
  const [importing, setImporting] = useState(false);
  const sources = scan?.sources ?? [];
  const chosen = selectedSkills(sources, unchecked);
  const count = chosen.length;
  const importChosen = () => {
    setImporting(true);
    // A promise chain, not try/finally: React Compiler skips components that use finally.
    void onImport(chosen).finally(() => setImporting(false));
  };

  return (
    <OnboardingPage
      title={<T>Bring your skills</T>}
      description={
        sources.length > 0 ? (
          <T>
            NusaCode found skills from other coding agents on this computer. Check the ones you want
            to copy over.
          </T>
        ) : (
          <T>
            Skills teach NusaCode how you like to work. NusaCode can copy them from other coding
            agents on this computer.
          </T>
        )
      }
      footer={
        <OnboardingFooter onBack={onBack}>
          <Button variant="ghost-muted" disabled={importing} onClick={onNext}>
            <T context="verb, skips a setup step">Skip</T>
          </Button>
          {count > 0 ? (
            <Button disabled={importing} onClick={importChosen}>
              {importing
                ? gt`Importing…`
                : gt`${plural(
                    { count },
                    {
                      one: part`Import ${{ count }} skill`,
                      other: part`Import ${{ count }} skills`,
                    },
                  )}`}
            </Button>
          ) : (
            <Button onClick={onNext}>
              <T context="verb, goes to the next setup step">Continue</T>
            </Button>
          )}
        </OnboardingFooter>
      }
    >
      {!canManage ? (
        <p className="text-sm text-muted-foreground">
          <T>This connection cannot manage agents, so skills cannot be imported here.</T>
        </p>
      ) : scanFailed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-destructive-foreground">
            <T>Could not look for skills from other agents.</T>
          </span>
          <Button size="sm" variant="outline" onClick={onRetry}>
            <T>Try again</T>
          </Button>
        </div>
      ) : scan !== null && sources.length === 0 ? (
        <EmptySkills destination={scan.destination} />
      ) : scan === null ? (
        <div aria-busy className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : (
        <>
          <div className="max-h-[min(22rem,50dvh)] overflow-y-auto rounded-xl border border-border bg-card">
            {sources.map((source) => (
              <SourceGroup
                key={source.label}
                source={source}
                unchecked={unchecked}
                disabled={importing}
                onChange={setUnchecked}
              />
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheckIcon aria-hidden className="mt-px size-3.5 shrink-0" />
            <T>Copies only. Nothing is overwritten, and API keys and MCP servers stay behind.</T>
          </p>
        </>
      )}
    </OnboardingPage>
  );
}

function SourceGroup({
  source,
  unchecked,
  disabled,
  onChange,
}: {
  readonly source: SkillImportSource;
  readonly unchecked: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly onChange: (next: ReadonlySet<string>) => void;
}) {
  const allChecked = source.skills.every((skill) =>
    isSkillChecked(unchecked, source.label, skill.name),
  );
  return (
    <section className="border-b border-border last:border-b-0" aria-label={source.label}>
      <header className="sticky top-0 z-[1] flex items-center gap-3 bg-card px-4 pt-3 pb-1">
        <h2 className="text-sm font-medium">{source.label}</h2>
        <code className="min-w-0 truncate text-xs text-muted-foreground">{source.path}</code>
        <span className="ml-auto text-xs">
          <InlineButton
            disabled={disabled}
            onClick={() => onChange(setSourceChecked(unchecked, source, !allChecked))}
          >
            {allChecked ? <T>Clear selection</T> : <T>Select all</T>}
          </InlineButton>
        </span>
      </header>
      <ul className="pb-1">
        {source.skills.map((skill) => (
          <li key={skill.name}>
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,12rem)_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 hover:bg-accent/50">
              <Checkbox
                checked={isSkillChecked(unchecked, source.label, skill.name)}
                disabled={disabled}
                onCheckedChange={() => onChange(toggleSkill(unchecked, source.label, skill.name))}
              />
              <span className="truncate text-sm">{skill.name}</span>
              <span className="line-clamp-2 text-xs text-muted-foreground">
                {skill.description}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmptySkills({ destination }: { readonly destination: string }) {
  return (
    <div className="flex gap-4 rounded-xl bg-muted p-6">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card">
        <PuzzleIcon aria-hidden className="size-4.5 text-muted-foreground" />
      </span>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">
          <T>No skills from other agents on this computer yet.</T>
        </p>
        <p className="text-xs text-muted-foreground">
          <T>
            You can go on without them. Skills you put in <Var>{destination}</Var> later are picked
            up too.
          </T>
        </p>
      </div>
    </div>
  );
}
