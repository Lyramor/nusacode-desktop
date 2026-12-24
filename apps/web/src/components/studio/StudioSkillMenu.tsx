import { STUDIO_BUILT_IN_SKILL, type StudioSkill, type StudioSkillUse } from "@t3tools/contracts";
import { T, msg, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { cn } from "~/lib/utils";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Radio, RadioGroup } from "../ui/radio-group";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { StudioPoster } from "./StudioPoster";
import type { STUDIO_POSTERS } from "./studioPosters";

export const USE_LABELS = {
  launch: msg("Launch video"),
  motion: msg("Motion video"),
  reel: msg("Reel"),
  explainer: msg("Explainer"),
} satisfies Record<StudioSkillUse, string>;
const USES = Object.keys(USE_LABELS) as StudioSkillUse[];

interface KnownSkill {
  readonly productName: string;
  readonly poster: keyof typeof STUDIO_POSTERS;
  readonly description: string;
  readonly terms: string;
  readonly source?: string;
}

/** What Studio says about the skills it offers. Others show their own name and description. */
const KNOWN_SKILLS: Readonly<Record<string, KnownSkill>> = {
  [STUDIO_BUILT_IN_SKILL]: {
    productName: "NusaCode Studio",
    poster: "depth",
    description: msg(
      "The built-in way: direction rules, camera moves with real depth, and MP4 export.",
    ),
    terms: msg("Export needs Node 22, FFmpeg, and Chrome or Edge."),
  },
  "cinetic-studio": {
    productName: "Cinetic v3",
    poster: "type",
    description: msg("Launch films, product updates and moving type, cut to music."),
    terms: msg("By Leonxlnx, MIT licence. Needs Python 3.10 and FFmpeg."),
    source: "https://github.com/Leonxlnx/cinetic",
  },
  "lemo-opuscar": {
    productName: "Lemo-Opuscar",
    poster: "styles",
    description: msg(
      "Short films and explainers in dozens of styles, such as oil paint, ukiyo-e, satellite briefing and product teardown.",
    ),
    terms: msg(
      "By Lemomo (LemoLab). Guides CC BY-NC 4.0, code MIT; the films you make are yours. Needs Git, Node 20, Python 3.11 and FFmpeg 7, and downloads its style library the first time.",
    ),
    source: "https://github.com/lemomo-ai/lemo-opuscar",
  },
  "motion-studio": {
    productName: "Motion Studio",
    poster: "passes",
    description: msg(
      "Cinematic 3D shots and product films. It studies its own frames and keeps fixing what looks fake.",
    ),
    terms: msg(
      "By seeconever (Senyo Labs), MIT licence. Needs Python 3.9 with Playwright, Chrome and FFmpeg.",
    ),
    source: "https://github.com/seeconever/motion-studio",
  },
};

export const studioSkillTitle = (name: string) => KNOWN_SKILLS[name]?.productName ?? name;
export const isStudioSkillReady = (skill: StudioSkill) =>
  skill.name === STUDIO_BUILT_IN_SKILL || skill.skillFile !== null;

interface SkillActions {
  /** The skill being installed or removed. */
  readonly busy: string | null;
  readonly onInstall: (skill: StudioSkill) => void;
  readonly onRemove: (skill: StudioSkill) => void;
}

export function StudioSkillMenu({
  skills,
  selected,
  onSelect,
  ...actions
}: SkillActions & {
  readonly skills: ReadonlyArray<StudioSkill>;
  readonly selected: string;
  readonly onSelect: (name: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [use, setUse] = useState<StudioSkillUse | "all">("all");
  const shown = skills.filter((skill) => use === "all" || skill.uses.includes(use));
  const offered = shown.filter((skill) => KNOWN_SKILLS[skill.name] !== undefined);
  const others = shown.filter((skill) => KNOWN_SKILLS[skill.name] === undefined);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="studio-skills">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="studio-skills" className="text-base font-medium">
          <T>Skills</T>
        </h2>
        <div className="max-w-full overflow-x-auto">
          <ToggleGroup
            aria-label={gt`Show skills for`}
            value={[use]}
            onValueChange={([next]) => {
              if (next !== undefined) setUse(next as StudioSkillUse | "all");
            }}
          >
            <Toggle value="all">{gt({ context: "filter: every skill" })`All`}</Toggle>
            {USES.map((entry) => (
              <Toggle key={entry} value={entry}>
                {m(USE_LABELS[entry])}
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
      </div>
      <RadioGroup
        aria-labelledby="studio-skills"
        value={selected}
        onValueChange={(next) => onSelect(next as string)}
      >
        <div className="grid gap-3 @2xl:grid-cols-2">
          {offered.map((skill, at) => {
            const known = KNOWN_SKILLS[skill.name];
            return known === undefined ? null : (
              <SkillCard
                key={skill.name}
                skill={skill}
                known={known}
                // An odd number of cards starts with a wide one, so the last row is full.
                wide={at === 0 && offered.length % 2 === 1}
                {...actions}
              />
            );
          })}
        </div>
        {others.length === 0 ? null : (
          <div className="mt-5 flex flex-col gap-3">
            <h3 className="text-sm text-muted-foreground">
              <T>Also installed on this computer</T>
            </h3>
            <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
              {others.map((skill) => (
                <label
                  key={skill.name}
                  className="flex items-start gap-3 px-4 py-3 first:rounded-t-xl last:rounded-b-xl hover:bg-surface-2"
                >
                  <Radio
                    aria-labelledby={`studio-skill-${skill.name}`}
                    value={skill.name}
                    className="mt-0.5"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span id={`studio-skill-${skill.name}`} className="font-medium wrap-anywhere">
                        {skill.name}
                      </span>
                      <SkillUses uses={skill.uses} />
                    </span>
                    <span className="line-clamp-2 text-muted-foreground">{skill.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </RadioGroup>
    </section>
  );
}

function SkillUses({ uses }: { readonly uses: ReadonlyArray<StudioSkillUse> }) {
  const m = useMessages();
  return uses.map((use) => (
    <Badge key={use} size="sm" variant="secondary">
      {m(USE_LABELS[use])}
    </Badge>
  ));
}

function SkillCard({
  skill,
  known,
  wide,
  busy,
  onInstall,
  onRemove,
}: SkillActions & {
  readonly skill: StudioSkill;
  readonly known: KnownSkill;
  readonly wide: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const [hovered, setHovered] = useState(false);
  const ready = isStudioSkillReady(skill);
  const title = known.productName;
  const titleId = `studio-skill-${skill.name}`;
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-border bg-card has-data-checked:border-primary",
        wide && "@2xl:col-span-full",
      )}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <label
        className={cn(
          "flex flex-1 flex-col",
          ready && "cursor-pointer",
          wide && "@2xl:grid @2xl:grid-cols-2 @2xl:*:h-full",
        )}
      >
        <StudioPoster film={known.poster} playing={hovered} />
        <span className="flex flex-col justify-center gap-2 p-4">
          <span className="flex items-center gap-2.5">
            {ready ? <Radio aria-labelledby={titleId} value={skill.name} /> : null}
            <span id={titleId} className="font-medium">
              {title}
            </span>
          </span>
          <span className="flex flex-wrap gap-1">
            <SkillUses uses={skill.uses} />
          </span>
          <span className="text-sm">{m(known.description)}</span>
          <span className="text-xs text-muted-foreground">{m(known.terms)}</span>
        </span>
      </label>
      {known.source === undefined ? null : (
        <div className="flex items-center gap-1 px-4 pb-4">
          {ready ? null : (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => onInstall(skill)}
              aria-label={gt`Install ${{ title }}`}
            >
              {busy === skill.name ? <T>Installing…</T> : <T>Install</T>}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            render={<a href={known.source} target="_blank" rel="noreferrer" />}
            aria-label={gt`Source of ${{ title }}`}
          >
            {gt({ context: "link to source code" })`Source`}
          </Button>
          {skill.removable ? (
            <span className="ml-auto">
              <Button
                size="sm"
                variant="ghost-destructive"
                disabled={busy !== null}
                onClick={() => onRemove(skill)}
                aria-label={gt`Remove ${{ title }}`}
              >
                <T>Remove</T>
              </Button>
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
