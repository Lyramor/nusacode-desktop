import { ChatBackground, DEFAULT_UNIFIED_SETTINGS } from "@t3tools/contracts/settings";
import * as Schema from "effect/Schema";
import { msg, useGT, useMessages, type Msg } from "gt-react";

import { cn } from "../../lib/utils";
import { Sky } from "../chat/ChatSky";
import { Radio, RadioGroup } from "../ui/radio-group";
import { Switch } from "../ui/switch";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

const BACKGROUNDS: ReadonlyArray<readonly [ChatBackground, string | Msg]> = [
  ["aurora", msg({ context: "chat background: a planet under northern lights" })`Aurora`],
  ["smooth", msg({ context: "chat background: the aurora without pixels" })`Smooth`],
  ["halftone", msg({ context: "chat background: the aurora as print dots" })`Halftone`],
  ["streaks", msg({ context: "chat background: diagonal bands of light" })`Streaks`],
  ["off", msg({ context: "chat background" })`Off`],
];

const isChatBackground = Schema.is(ChatBackground);

/** Picks the sky behind a chat, over a miniature of the app that shows the choice at once. */
export function ChatBackgroundSettings() {
  const gt = useGT();
  const m = useMessages();
  const searchableSetting = useSearchableSetting();
  const { chatBackground: background, chatBackgroundPulse: pulse } = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();

  return (
    <SettingsSection
      id="appearance-background"
      title={gt`Background`}
      headerAction={
        background === DEFAULT_UNIFIED_SETTINGS.chatBackground ? null : (
          <SettingResetButton
            ariaLabel={gt`Reset background to default`}
            onClick={() =>
              updateSettings({ chatBackground: DEFAULT_UNIFIED_SETTINGS.chatBackground })
            }
          />
        )
      }
    >
      <div id={searchableSetting("chat-background").id} className="flex flex-col gap-4 p-4">
        <div
          aria-hidden
          className="flex h-52 overflow-hidden rounded-lg border border-border bg-background"
        >
          <div className="flex w-1/4 shrink-0 flex-col gap-2 border-r border-border bg-sidebar p-3">
            <span className="h-1.5 w-3/5 rounded-full bg-foreground/20" />
            <span className="mb-2 h-4 rounded-sm bg-primary/70" />
            <span className="h-1.5 w-4/5 rounded-full bg-foreground/12" />
            <span className="h-1.5 w-3/5 rounded-full bg-foreground/12" />
            <span className="h-1.5 w-2/3 rounded-full bg-foreground/12" />
          </div>
          <div className="relative isolate flex min-w-0 flex-1 flex-col items-center justify-center gap-2.5 pb-8">
            {background === "off" ? null : (
              <div className="absolute inset-0 -z-10">
                <Sky background={background} place="home" cellPx={4} />
              </div>
            )}
            <span className="h-2 w-2/5 rounded-full bg-foreground/45" />
            <span className="h-11 w-3/5 rounded-md border border-border bg-card" />
          </div>
        </div>
        <RadioGroup
          aria-label={gt`Background`}
          value={background}
          onValueChange={(value) => {
            if (isChatBackground(value)) updateSettings({ chatBackground: value });
          }}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {BACKGROUNDS.map(([value, label]) => (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-card transition-colors",
                  value === background
                    ? "border-primary"
                    : "border-border hover:border-border-strong",
                )}
              >
                <span
                  aria-hidden
                  className="relative isolate h-16 border-b border-border bg-background"
                >
                  {value === "off" ? null : <Sky background={value} place="home" cellPx={3} />}
                </span>
                <span className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-foreground">
                  {m(label)}
                  <Radio value={value} />
                </span>
              </label>
            ))}
          </div>
        </RadioGroup>
      </div>
      {background === "off" ? null : (
        <SettingsRow
          {...searchableSetting("chat-background-pulse")}
          description={gt`Send a wave through the background when you send a message and when the reply is done.`}
          resetAction={
            pulse === DEFAULT_UNIFIED_SETTINGS.chatBackgroundPulse ? null : (
              <SettingResetButton
                ariaLabel={gt`Reset message pulse to default`}
                onClick={() =>
                  updateSettings({
                    chatBackgroundPulse: DEFAULT_UNIFIED_SETTINGS.chatBackgroundPulse,
                  })
                }
              />
            )
          }
          control={
            <Switch
              checked={pulse}
              onCheckedChange={(checked) =>
                updateSettings({ chatBackgroundPulse: Boolean(checked) })
              }
              aria-label={gt`Message pulse`}
            />
          }
        />
      )}
    </SettingsSection>
  );
}
