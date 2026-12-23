import type { ChatBackground } from "@t3tools/contracts/settings";
import { useEffect, useRef } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { useTheme } from "~/hooks/useTheme";
import { observeResize } from "~/lib/observeResize";
import { mountSkyField, skyColors, type SkyField, skyWave } from "~/sky/sky";
import type { SkyLook } from "~/sky/skyProtocol";

type DrawnBackground = Exclude<ChatBackground, "off">;
type SkyPlace = "home" | "thread" | "working";

const DRAWN: Record<DrawnBackground, Pick<SkyLook, "scene" | "style">> = {
  aurora: { scene: "horizon", style: "dither" },
  smooth: { scene: "horizon", style: "smooth" },
  halftone: { scene: "horizon", style: "halftone" },
  streaks: { scene: "streaks", style: "dither" },
};

/** A new thread floats over the planet; in a thread the horizon sinks to a line under the composer. */
const PLACES: Record<SkyPlace, Omit<SkyLook, "scene" | "style" | "dark" | "ground" | "turn">> = {
  home: { horizon: 0.12, sag: 0.2, glow: 0.85, aurora: 0.95, reach: 1.1, calm: 0.82 },
  thread: { horizon: 0.155, sag: 0.13, glow: 0.42, aurora: 0.1, reach: 0.16, calm: 0 },
  working: { horizon: 0.155, sag: 0.13, glow: 0.8, aurora: 0.32, reach: 0.15, calm: 0 },
};

interface SkyProps {
  readonly background: DrawnBackground;
  readonly place: SkyPlace;
  readonly cellPx?: number;
}

/** One sky filling its positioned parent, drawn off the main thread and still once it has settled. */
export function Sky(props: SkyProps) {
  const { theme, resolvedTheme, themeHalves } = useTheme();
  // The canvas takes its colours from the page when it mounts, so another theme is another canvas.
  const palette = [theme, resolvedTheme, themeHalves?.light, themeHalves?.dark].join("|");
  return <SkyCanvas key={palette} {...props} />;
}

function SkyCanvas({ background, place, cellPx = 6 }: SkyProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<SkyField | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the look and size to the worker that draws the canvas
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const colors = getComputedStyle(host);
    const look = {
      ...skyColors(colors.getPropertyValue("--background"), colors.getPropertyValue("--primary")),
      ...DRAWN[background],
      ...PLACES[place],
    };
    if (fieldRef.current) {
      fieldRef.current.setLook(look);
    } else {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      fieldRef.current = mountSkyField(host, { look, cellPx, still });
    }
    return observeResize(host, () => fieldRef.current?.measure());
  }, [background, place, cellPx]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- releases the worker's canvas on unmount
  useEffect(
    () => () => {
      fieldRef.current?.dispose();
      fieldRef.current = null;
    },
    [],
  );

  return (
    <div ref={hostRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {DRAWN[background].style === "dither" ? (
        <div className="sky-cells absolute inset-0 opacity-45" />
      ) : null}
    </div>
  );
}

/** The sky behind a chat. It answers the turn: a wave leaves the composer on send and comes home. */
export function ChatSky({
  hero,
  working,
  failed,
  threadKey,
}: {
  readonly hero: boolean;
  readonly working: boolean;
  readonly failed: boolean;
  readonly threadKey: string | null;
}) {
  const background = useClientSettings((settings) => settings.chatBackground);
  const pulse = useClientSettings((settings) => settings.chatBackgroundPulse);
  const rootRef = useRef<HTMLDivElement>(null);
  const seenRef = useRef({ threadKey, working });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays a one-shot wave in the worker when a turn starts or ends
  useEffect(() => {
    const seen = seenRef.current;
    seenRef.current = { threadKey, working };
    // Opening another thread is not a turn starting or ending.
    if (!pulse || seen.threadKey !== threadKey || seen.working === working) return;
    const composer = rootRef.current
      ?.closest("[data-chat-canvas]")
      ?.querySelector("[data-chat-composer-stack]");
    skyWave(working ? "out" : failed ? "dip" : "in", composer);
  }, [threadKey, working, failed, pulse]);

  if (background === "off") return null;
  return (
    <div ref={rootRef} className="absolute inset-0 -z-10">
      <Sky background={background} place={hero ? "home" : working ? "working" : "thread"} />
    </div>
  );
}
