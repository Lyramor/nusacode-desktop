import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthProvidersManageScope,
  type EnvironmentId,
  STUDIO_BUILT_IN_SKILL,
  StudioCatalogSkillName,
  type StudioQuestion,
  type StudioSkill,
} from "@t3tools/contracts";
import { T, msg, useGT, useMessages } from "gt-react";
import { RectangleHorizontalIcon, RectangleVerticalIcon, SquareIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import * as Schema from "effect/Schema";

import { useComposerDraftStore } from "~/composerDraftStore";
import { isElectron } from "~/env";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import {
  setLocalStorageItem,
  useLocalStorage,
  writeLocalStorageValue,
} from "~/hooks/useLocalStorage";
import { previewPanelWidthStorageKey } from "~/hooks/usePreviewPanelInlineSize";
import { useScratchProject } from "~/hooks/useScratchProject";
import { randomUUID } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useRightPanelStore } from "~/rightPanelStore";
import { useProjects } from "~/state/entities";
import { useConnectedEnvironmentIds, usePrimaryEnvironmentId } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { useEnvironmentScope } from "~/state/session";
import {
  askStudioQuestions,
  installStudioSkill,
  removeStudioSkill,
  studioSkills,
  writeStudioBrief,
} from "~/state/studio";
import { useAtomCommand } from "~/state/use-atom-command";

import { Button, InlineButton } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "../ui/empty";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { Skeleton } from "../ui/skeleton";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  NO_STUDIO_VIDEOS,
  rememberStudioVideo,
  STUDIO_FORMATS,
  STUDIO_VIDEOS_KEY,
  type StudioFormat,
  studioPrompt,
  studioVideoFolder,
  StudioVideoList,
} from "./studio.logic";
import {
  isStudioSkillReady,
  StudioSkillMenu,
  studioSkillTitle,
  USE_LABELS,
} from "./StudioSkillMenu";
import { StudioQuestions, type StudioReply } from "./StudioQuestions";
import { StudioVideos } from "./StudioVideos";

const QUIET = { reportFailure: false, reportDefect: false } as const;
const NEW_FOLDER = "new-folder";
const isCatalogSkill = Schema.is(StudioCatalogSkillName);
const ASK_KEY = "nusacode:studio-ask";
const NO_REPLY: StudioReply = { answers: [], pictures: [], link: null };

const FORMATS = [
  ["9:16", RectangleVerticalIcon],
  ["16:9", RectangleHorizontalIcon],
  ["1:1", SquareIcon],
] as const;
const FORMAT_USES = {
  "9:16": msg("Reels, TikTok, Shorts"),
  "16:9": msg("YouTube, websites"),
  "1:1": msg("Feed posts"),
} satisfies Record<StudioFormat, string>;

const EXAMPLES = [
  {
    use: "launch",
    format: "16:9",
    text: msg(
      "A 20-second launch video for our budgeting app. Open on a wallet bursting with receipts, let them fold into one clean screen, and end on the logo.",
    ),
  },
  {
    use: "motion",
    format: "1:1",
    text: msg(
      "A 10-second loop for our coffee brand. Beans fall in slow motion, land as the letters of the name, then scatter back to the start.",
    ),
  },
  {
    use: "reel",
    format: "9:16",
    text: msg(
      "A 15-second reel with three tips for better phone photos. One tip per shot, big moving type, and a surprise in the first second.",
    ),
  },
  {
    use: "explainer",
    format: "16:9",
    text: msg(
      "A 40-second explainer on how QR payments work. Follow one payment from the phone to the shop and back, with a short label at each stop.",
    ),
  },
] as const;

export function StudioPage() {
  const gt = useGT();
  const primary = usePrimaryEnvironmentId();
  const connected = useConnectedEnvironmentIds();
  // shortcut: one computer, the local one or else the first connected; add a picker when people
  // make videos on several.
  const environmentId =
    primary !== null && connected.includes(primary) ? primary : (connected[0] ?? null);
  const canManage = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const area = workspaceAreaProps("studio", 1, gt`Studio`);
  return (
    <SidebarInset {...area} role="main" className="h-dvh min-h-0 overflow-hidden">
      <WorkspacePageHeader electron={isElectron}>
        <h1 className="text-sm font-medium">
          <T>Studio</T>
        </h1>
      </WorkspacePageHeader>
      {environmentId !== null && canManage ? (
        <StudioForm key={environmentId} environmentId={environmentId} />
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <T>Studio is not available</T>
            </EmptyTitle>
            <EmptyDescription>
              {environmentId === null ? (
                <T>Connect to a computer that runs NusaCode to make videos on it.</T>
              ) : (
                <T>Your access to this computer does not include managing its skills.</T>
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </SidebarInset>
  );
}

function StudioForm({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const m = useMessages();
  const query = useEnvironmentQuery(studioSkills({ environmentId, input: {} }), m);
  const install = useAtomCommand(installStudioSkill, QUIET);
  const remove = useAtomCommand(removeStudioSkill, QUIET);
  const askQuestions = useAtomCommand(askStudioQuestions, QUIET);
  const writeBrief = useAtomCommand(writeStudioBrief, QUIET);
  const handleNewThread = useNewThreadHandler();
  const { scratchWorkspaceRootFor, openScratchProject } = useScratchProject();
  const projects = useProjects().filter(
    (project) =>
      project.environmentId === environmentId &&
      project.archivedAt == null &&
      project.isScratch !== true,
  );
  const canStartFolder = scratchWorkspaceRootFor(environmentId) !== null;

  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<StudioFormat>("9:16");
  const [pickedPlace, setPickedPlace] = useState<string | null>(null);
  const [pickedSkill, setPickedSkill] = useState<string>(STUDIO_BUILT_IN_SKILL);
  const [askFirst, setAskFirst] = useLocalStorage(ASK_KEY, true, Schema.Boolean);
  const [step, setStep] = useState<"asking" | "answering" | "writing" | "opening" | null>(null);
  const [interview, setInterview] = useState<{
    readonly questions: ReadonlyArray<StudioQuestion>;
    readonly resolve: (reply: StudioReply | null) => void;
  } | null>(null);
  const skipModel = useRef<(() => void) | null>(null);
  const left = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- lets a model that is still working know the page is gone
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  const [busySkill, setBusySkill] = useState<string | null>(null);

  const places = [
    ...(canStartFolder ? [{ value: NEW_FOLDER, label: gt`New folder` }] : []),
    ...projects.map((project) => ({ value: project.id as string, label: project.title })),
  ];
  const place = places.find((entry) => entry.value === pickedPlace) ?? places[0];
  const skills = query.data?.skills ?? [];
  // A skill that was removed or is not installed falls back to the built-in one.
  const chosen = skills.find((skill) => skill.name === pickedSkill && skill.skillFile !== null);

  const fail = (title: string, cause?: unknown) =>
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        ...(cause === undefined ? {} : { description: thrownErrorMessage(cause, m) }),
      }),
    );

  const changeSkill = async (skill: StudioSkill, action: "install" | "remove") => {
    if (!isCatalogSkill(skill.name)) return;
    const name = skill.name;
    setBusySkill(name);
    const run = action === "install" ? install : remove;
    const result = await run({ environmentId, input: { name } });
    setBusySkill(null);
    if (result._tag === "Success") {
      query.refresh();
      if (action === "install") setPickedSkill(name);
    } else if (!isAtomCommandInterrupted(result)) {
      fail(
        action === "install" ? gt`Could not install the skill` : gt`Could not remove the skill`,
        squashAtomCommandFailure(result),
      );
    }
  };

  /** Waits for a model, or gives null when it fails or the user would rather go on without it. */
  const waitFor = async <A, E>(command: Promise<AtomCommandResult<A, E>>): Promise<A | null> => {
    const skipped = new Promise<null>((resolve) => {
      skipModel.current = () => resolve(null);
    });
    const result = await Promise.race([command, skipped]);
    skipModel.current = null;
    if (result === null) return null;
    if (result._tag === "Success") return result.value;
    if (!isAtomCommandInterrupted(result)) {
      toastManager.add(
        stackedThreadToast({
          type: "warning",
          title: gt`Your description was not improved`,
          description: thrownErrorMessage(squashAtomCommandFailure(result), m),
        }),
      );
    }
    return null;
  };

  const openVideo = async () => {
    let reply: StudioReply = NO_REPLY;
    let brief: string | null = null;
    if (askFirst) {
      const idea = {
        description: description.trim(),
        format,
        skill: chosen === undefined ? null : { name: chosen.name, description: chosen.description },
      };
      setStep("asking");
      const asked = await waitFor(askQuestions({ environmentId, input: idea }));
      // Whoever left while a model was working is doing something else now.
      if (left.current) return;
      if (asked !== null) {
        setStep("answering");
        const given = await new Promise<StudioReply | null>((resolve) =>
          setInterview(() => ({ questions: asked.questions, resolve })),
        );
        setInterview(null);
        if (given === null) return;
        reply = given;
        setStep("writing");
        const { answers, link } = reply;
        const references = { pictures: reply.pictures.length, link };
        const written = await waitFor(
          writeBrief({ environmentId, input: { ...idea, answers, references } }),
        );
        if (left.current) return;
        brief = written?.brief ?? null;
      }
    }
    setStep("opening");
    const builtIn = await install({ environmentId, input: { name: STUDIO_BUILT_IN_SKILL } });
    if (builtIn._tag === "Failure") {
      if (!isAtomCommandInterrupted(builtIn)) {
        fail(gt`Could not start the video`, squashAtomCommandFailure(builtIn));
      }
      return;
    }
    const project =
      place?.value === NEW_FOLDER
        ? await openScratchProject(environmentId, gt`Could not start the video`)
        : projects.find((entry) => entry.id === place?.value);
    // openScratchProject says why itself.
    if (!project) return;
    const folder = studioVideoFolder(description, randomUUID().slice(0, 4));
    const opened = await handleNewThread(scopeProjectRef(environmentId, project.id), {
      prompt: studioPrompt({
        description,
        answers: reply.answers,
        brief,
        references: { pictures: reply.pictures.length, link: reply.link },
        format,
        folder,
        skillFiles: [
          builtIn.value.skillFile,
          ...(chosen?.skillFile == null ? [] : [chosen.skillFile]),
        ],
      }),
    }).catch(() => null);
    if (opened === null) return void fail(gt`NusaCode could not open a new thread.`);
    useComposerDraftStore.getState().addImages(
      opened.draftId,
      reply.pictures.map((file) => ({
        type: "image",
        id: randomUUID(),
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        previewUrl: URL.createObjectURL(file),
        file,
      })),
    );
    const threadRef = scopeThreadRef(environmentId, opened.threadId);
    setLocalStorageItem(
      previewPanelWidthStorageKey(scopedThreadKey(threadRef)),
      STUDIO_FORMATS[format].panelWidth,
      Schema.Finite,
    );
    writeLocalStorageValue(
      STUDIO_VIDEOS_KEY,
      rememberStudioVideo({ environmentId, threadId: opened.threadId, folder, format }),
      NO_STUDIO_VIDEOS,
      StudioVideoList,
    );
    useRightPanelStore.getState().openFile(threadRef, `${folder}/index.html`);
  };

  const start = (event: FormEvent) => {
    event.preventDefault();
    void openVideo().finally(() => setStep(null));
  };

  const example = EXAMPLES.find((entry) => m(entry.text) === description);
  const ready = skills.filter(isStudioSkillReady);
  return (
    <div className="@container scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-10 px-3 pt-4 pb-16 @4xl:grid-cols-[22rem_minmax(0,1fr)] @4xl:gap-8 @4xl:items-start">
        <form className="flex flex-col gap-4 @4xl:sticky @4xl:top-4" onSubmit={start}>
          <h2 className="text-2xl font-normal tracking-tight">
            <T>What video should we make?</T>
          </h2>
          <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 has-[textarea:focus-visible]:border-ring">
            {interview === null ? null : (
              <>
                <p className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere" dir="auto">
                  {description}
                </p>
                <StudioQuestions
                  questions={interview.questions}
                  onBack={() => interview.resolve(null)}
                  onDone={(reply) => interview.resolve(reply)}
                />
              </>
            )}
            <fieldset
              disabled={step !== null}
              className={interview === null ? "contents" : "hidden"}
            >
              <div className="-mx-3 -mt-1.5 flex flex-col text-sm **:[textarea]:resize-none">
                <Textarea
                  unstyled
                  aria-label={gt`What the video is about`}
                  placeholder={gt`Say what it is for, what should happen, and how long it runs.`}
                  rows={6}
                  value={description}
                  onChange={(event) => setDescription(event.currentTarget.value)}
                />
              </div>
              {/* Examples replace the text, so they leave once there are words of the user's own. */}
              {description === "" || example !== undefined ? (
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-muted-foreground">
                    <T>Start from an example</T>
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {EXAMPLES.map((entry) => (
                      <Button
                        key={entry.use}
                        type="button"
                        size="xs"
                        variant="secondary"
                        data-pressed={entry === example ? "" : undefined}
                        onClick={() => {
                          setDescription(m(entry.text));
                          setFormat(entry.format);
                        }}
                      >
                        {m(USE_LABELS[entry.use])}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
              <Field label={gt`Format`} hint={m(FORMAT_USES[format])}>
                <ToggleGroup
                  aria-label={gt`Format`}
                  className="w-full *:flex-1"
                  value={[format]}
                  onValueChange={([next]) => {
                    if (next !== undefined) setFormat(next as StudioFormat);
                  }}
                >
                  {FORMATS.map(([name, Icon]) => (
                    <Toggle key={name} value={name}>
                      <Icon aria-hidden />
                      {name}
                    </Toggle>
                  ))}
                </ToggleGroup>
              </Field>
              <Field label={gt`Skill`}>
                <Select
                  items={ready.map((skill) => ({
                    value: skill.name,
                    label: studioSkillTitle(skill.name),
                  }))}
                  value={chosen?.name ?? STUDIO_BUILT_IN_SKILL}
                  onValueChange={(next) => {
                    if (next !== null) setPickedSkill(next);
                  }}
                >
                  <SelectTrigger aria-label={gt`Skill`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {ready.map((skill) => (
                      <SelectItem key={skill.name} value={skill.name}>
                        {studioSkillTitle(skill.name)}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>
              <Field label={gt`Save in`}>
                <Select
                  items={places}
                  value={place?.value ?? null}
                  onValueChange={(next) => setPickedPlace(next)}
                >
                  <SelectTrigger aria-label={gt`Save in`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {places.map((entry) => (
                      <SelectItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>
              <label className="flex cursor-pointer items-start justify-between gap-3">
                <span className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    <T>Ask me a few questions first</T>
                  </span>
                  <T>Then a model writes the brief: shots, timing, look and sound.</T>
                </span>
                <Switch
                  aria-label={gt`Ask me a few questions first`}
                  checked={askFirst}
                  onCheckedChange={setAskFirst}
                />
              </label>
            </fieldset>
            <div className={interview === null ? "flex flex-col gap-2 pt-1" : "hidden"}>
              <Button
                type="submit"
                size="lg"
                disabled={step !== null || place === undefined || description.trim() === ""}
              >
                {step === "asking" ? (
                  <T>Thinking of questions…</T>
                ) : step === "writing" ? (
                  <T>Writing the brief…</T>
                ) : step === "opening" ? (
                  <T>Opening…</T>
                ) : (
                  <T>Start video</T>
                )}
              </Button>
              <p className="text-center text-xs text-muted-foreground" role="status">
                {step === "asking" || step === "writing" ? (
                  <>
                    <T>Usually under half a minute.</T>{" "}
                    <InlineButton onClick={() => skipModel.current?.()}>
                      <T>Skip and use my words</T>
                    </InlineButton>
                  </>
                ) : (
                  <T>Opens a chat, where you can read it before you send it.</T>
                )}
              </p>
            </div>
          </div>
        </form>
        <div className="flex min-w-0 flex-col gap-10">
          <StudioVideos environmentId={environmentId} />
          {query.data === null ? (
            query.error === null ? (
              <Skeleton className="h-96 w-full" />
            ) : (
              <div role="alert" className="flex flex-col items-start gap-3 text-sm">
                <p>{query.error}</p>
                <Button size="sm" variant="outline" onClick={() => query.refresh()}>
                  <T>Try again</T>
                </Button>
              </div>
            )
          ) : (
            <StudioSkillMenu
              skills={skills}
              selected={chosen?.name ?? STUDIO_BUILT_IN_SKILL}
              busy={busySkill}
              onSelect={setPickedSkill}
              onInstall={(skill) => void changeSkill(skill, "install")}
              onRemove={(skill) => void changeSkill(skill, "remove")}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{label}</span>
        {hint}
      </span>
      {children}
    </div>
  );
}
