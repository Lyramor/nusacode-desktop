import { type StudioAnswer, type StudioQuestion } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { ArrowLeftIcon, ImagePlusIcon, XIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { prepareImageForAttachment } from "~/lib/imageCompression";
import { randomUUID } from "~/lib/utils";
import { textDirection } from "~/textDirection";

import { ComposerImageThumbnail } from "../chat/ComposerImageThumbnail";
import { Button, InlineButton } from "../ui/button";
import { Input } from "../ui/input";
import { studioReferenceLink } from "./studio.logic";

const MAX_PICTURES = 6;
// Every request sends the whole chat again, and gateways refuse one over about 10 MB.
const MAX_PICTURE_BYTES = 400_000;

export interface StudioReply {
  readonly answers: ReadonlyArray<StudioAnswer>;
  readonly pictures: ReadonlyArray<File>;
  readonly link: string | null;
}

/** Asks one question at a time, and always ends by asking for references. */
export function StudioQuestions({
  questions,
  onBack,
  onDone,
}: {
  readonly questions: ReadonlyArray<StudioQuestion>;
  readonly onBack: () => void;
  readonly onDone: (reply: StudioReply) => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<ReadonlyArray<string>>([]);
  const question = questions[index];
  const answer = (text: string) => {
    setAnswers(questions.map((_, at) => (at === index ? text.trim() : (answers[at] ?? ""))));
    setIndex(index + 1);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <InlineButton
          tone="muted"
          onClick={() => (index === 0 ? onBack() : setIndex(index - 1))}
          touchTarget="padded"
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
          <T>Back</T>
        </InlineButton>
        <span className="tabular-nums">
          {index + 1} / {questions.length + 1}
        </span>
      </div>
      {question === undefined ? (
        <References
          onDone={(references) =>
            onDone({
              ...references,
              answers: questions.flatMap((entry, at) => {
                const text = answers[at] ?? "";
                return text === "" ? [] : [{ question: entry.question, answer: text }];
              }),
            })
          }
        />
      ) : (
        <Question key={index} question={question} answer={answers[index] ?? ""} onAnswer={answer} />
      )}
    </div>
  );
}

function Question({
  question,
  answer,
  onAnswer,
}: {
  readonly question: StudioQuestion;
  readonly answer: string;
  /** An empty answer leaves the choice to the model. */
  readonly onAnswer: (text: string) => void;
}) {
  const gt = useGT();
  const titleId = useId();
  const choices = question.options;
  const [own, setOwn] = useState(choices.includes(answer) ? "" : answer);
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-4">
      <h3 id={titleId} className="text-base font-medium wrap-anywhere" dir="auto">
        {question.question}
      </h3>
      {choices.length === 0 ? null : (
        <div className="flex flex-col gap-1.5">
          {choices.map((choice, at) => (
            <button
              key={choice}
              type="button"
              autoFocus={at === 0}
              aria-pressed={choice === answer}
              dir={textDirection(choice)}
              onClick={() => onAnswer(choice)}
              className="cursor-pointer rounded-lg border border-border px-3 py-2.5 text-start text-sm wrap-anywhere outline-none hover:border-border-strong hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary-tint"
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      <Input
        autoFocus={choices.length === 0}
        aria-label={gt`Your own answer`}
        placeholder={choices.length === 0 ? gt`Type your answer` : gt`Or say it in your own words`}
        value={own}
        onChange={(event) => setOwn(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          // The form around this would start the video.
          event.preventDefault();
          if (own.trim() !== "") onAnswer(own);
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" onClick={() => onAnswer("")}>
          {choices.length === 0 ? <T>Skip</T> : <T>You decide</T>}
        </Button>
        <Button
          type="button"
          disabled={own.trim() === "" && answer === ""}
          onClick={() => onAnswer(own.trim() === "" ? answer : own)}
        >
          <T>Next</T>
        </Button>
      </div>
    </div>
  );
}

function References({
  onDone,
}: {
  readonly onDone: (given: Omit<StudioReply, "answers">) => void;
}) {
  const gt = useGT();
  const picker = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const [pictures, setPictures] = useState<ReadonlyArray<{ id: string; file: File }>>([]);
  const [unreadable, setUnreadable] = useState<ReadonlyArray<string>>([]);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState("");
  const link = studioReferenceLink(typed);
  const wrongLink = typed.trim() !== "" && link === null;

  const add = async (files: ReadonlyArray<File>) => {
    if (files.length === 0) return;
    setAdding(true);
    const room = MAX_PICTURES - pictures.length;
    const prepared = await Promise.all(
      files.slice(0, room).map(async (file) => {
        const result = await prepareImageForAttachment(file, MAX_PICTURE_BYTES, {
          resize: true,
        }).catch(() => null);
        return { name: file.name, file: result?.ok === true ? result.file : null };
      }),
    );
    setPictures([
      ...pictures,
      ...prepared.flatMap(({ file }) => (file === null ? [] : [{ id: randomUUID(), file }])),
    ]);
    setUnreadable(prepared.flatMap(({ name, file }) => (file === null ? [name] : [])));
    setAdding(false);
  };

  const none = pictures.length === 0 && typed.trim() === "";
  const finish = () => onDone({ pictures: pictures.map(({ file }) => file), link });
  return (
    <div
      role="group"
      aria-labelledby="studio-references"
      className="flex flex-col gap-4"
      onPaste={(event) => {
        const images = [...event.clipboardData.files].filter((file) =>
          file.type.startsWith("image/"),
        );
        if (images.length === 0) return;
        event.preventDefault();
        void add(images);
      }}
    >
      <div className="flex flex-col gap-1">
        <h3 id="studio-references" className="text-base font-medium">
          <T>Any references?</T>
        </h3>
        <p className="text-sm text-muted-foreground">
          <T>Photos, or a link to a video whose look or movement you like.</T>
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {pictures.map(({ id, file }) => (
          <div key={id} className="relative aspect-square">
            <span className="block size-full overflow-hidden rounded-lg bg-tone-1">
              <ComposerImageThumbnail
                file={file}
                alt={file.name}
                className="size-full object-cover"
                fallback={null}
              />
            </span>
            <span className="absolute top-1 right-1">
              <Button
                type="button"
                size="icon-xs"
                variant="media-close"
                aria-label={gt`Remove ${{ name: file.name }}`}
                onClick={() => setPictures(pictures.filter((entry) => entry.id !== id))}
              >
                <XIcon aria-hidden />
              </Button>
            </span>
          </div>
        ))}
        {pictures.length < MAX_PICTURES ? (
          <button
            type="button"
            disabled={adding}
            onClick={() => picker.current?.click()}
            className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong text-xs text-muted-foreground outline-none hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-64"
          >
            <ImagePlusIcon aria-hidden className="size-4" />
            <T>Add photos</T>
          </button>
        ) : null}
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            void add([...(event.currentTarget.files ?? [])]);
            event.currentTarget.value = "";
          }}
        />
      </div>
      {unreadable.length === 0 ? null : (
        <p role="alert" className="text-xs text-destructive-foreground wrap-anywhere">
          {gt`Could not add ${{ names: unreadable.join(", ") }}.`}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <Input
          inputMode="url"
          aria-label={gt`Link to a video`}
          aria-invalid={wrongLink}
          aria-describedby={wrongLink ? problemId : undefined}
          placeholder={gt`Paste a link to a video`}
          value={typed}
          onChange={(event) => setTyped(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!wrongLink && !adding) finish();
          }}
        />
        {wrongLink ? (
          <p id={problemId} className="text-xs text-destructive-foreground">
            <T>That does not look like a link.</T>
          </p>
        ) : null}
      </div>
      <Button type="button" size="lg" disabled={wrongLink || adding} onClick={finish}>
        {none ? <T>No, write the brief</T> : <T>Write the brief</T>}
      </Button>
    </div>
  );
}
