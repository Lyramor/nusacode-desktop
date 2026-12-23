import { skyColors, startSplashSky } from "./sky/sky";
import { OPEN_MS } from "./sky/skyProtocol";

const TAGLINE_KEY = "nusacode:launch-tagline";
/** A slow boot gives up the splash here and falls back to the boot shell, which shows progress. */
const MAX_WAIT_MS = 6_000;
/** The mark's flight: it draws in a little, then recedes into its place. */
const INHALE_MS = 110;
const TRAVEL_MS = 780;
const INHALED = 0.955;
const FLIGHT_STEPS = 24;
/** Where the mark stands: height of the planet's crest, as in .launch-stage in index.html. */
const SPLASH_HORIZON = 0.42;
const CELL_PX = 6;
/** The very first launch compiles the sky's shader; the light does not wait longer than this. */
const MAX_SKY_WAIT_MS = 700;
/** Above this many pixels the sky is drawn smaller and scaled up; it is soft enough not to show. */
const MAX_SKY_PIXELS = 2_300_000;

export interface LaunchSplash {
  readonly showTagline: (tagline: Promise<string>) => void;
  readonly leaveWhenReady: (appReady: Promise<unknown>) => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Where the mark lands: the first visible NusaCode mark the app drew under the splash. */
function findLandingMark(): DOMRect | null {
  for (const target of document.querySelectorAll("[data-launch-target]")) {
    const rect = target.getBoundingClientRect();
    if (rect.width > 0 && rect.right > 0 && getComputedStyle(target).visibility !== "hidden") {
      return rect;
    }
  }
  return null;
}

/**
 * The mark shrinks about one fixed point, the way a camera pulls back, eased in the logarithm of its
 * size so the shrink reads evenly. The curve is Sable's (MIT, (c) 2026 Leonxlnx).
 */
function flight(from: DOMRect, to: DOMRect): Keyframe[] {
  const x = to.left + to.width / 2 - from.left - from.width / 2;
  const y = to.top + to.height / 2 - from.top - from.height / 2;
  const landed = to.width / from.width;
  const total = INHALE_MS + TRAVEL_MS;
  const frames: Keyframe[] = [{ transform: "none", easing: "cubic-bezier(0.4, 0, 0.6, 1)" }];
  for (let step = 0; step <= FLIGHT_STEPS; step++) {
    const progress = step / FLIGHT_STEPS;
    const eased = 1 - (1 - progress ** 1.5) ** 3;
    const scale = INHALED * (landed / INHALED) ** eased;
    const way = (scale - INHALED) / (landed - INHALED);
    frames.push({
      transform: `translate(${x * way}px, ${y * way}px) scale(${scale})`,
      offset: (INHALE_MS + TRAVEL_MS * progress) / total,
    });
  }
  return frames;
}

/** Puts the planet and its aurora behind the mark; null where a worker cannot draw. */
function drawSky(splash: HTMLElement) {
  const style = getComputedStyle(splash);
  const { innerWidth: width, innerHeight: height } = window;
  const scale = Math.min(1, Math.sqrt(MAX_SKY_PIXELS / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.className = "launch-sky";
  let markDrawn = () => {};
  const drawn = new Promise<void>((resolve) => (markDrawn = resolve));
  const open = startSplashSky(
    canvas,
    {
      look: {
        ...skyColors(
          style.getPropertyValue("--launch-bg"),
          style.getPropertyValue("--launch-accent"),
        ),
        scene: "horizon",
        style: "smooth",
        horizon: SPLASH_HORIZON,
        sag: 0.24,
        glow: 1,
        aurora: 1,
        reach: 2,
        calm: 0,
      },
      size: {
        width: Math.round(width * scale),
        height: Math.round(height * scale),
        cell: CELL_PX * scale,
      },
      origin: [0.5, 1 - SPLASH_HORIZON - 0.12],
    },
    () => {
      if (canvas.isConnected) splash.dataset.sky = "";
      markDrawn();
    },
  );
  if (!open) return null;
  splash.querySelector(".launch-backdrop")?.after(canvas);
  return { drawn, open };
}

/** Last launch's tagline, already translated, so it can show before the app's language loads. */
function readSavedTagline(): string {
  try {
    return localStorage.getItem(TAGLINE_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Plays NusaCode's opening scene over the booting app, once per launch. index.html holds the scene
 * and decides whether it plays; this starts it once the mark can be drawn, then hands the mark over
 * to the app.
 */
export function startLaunchSplash(): LaunchSplash | null {
  // Unit tests boot the entry with a stub document and no DOM classes.
  if (typeof HTMLImageElement === "undefined") return null;
  const root = document.documentElement;
  const splash = document.getElementById("launch-splash");
  const mark = splash?.querySelector(".launch-mark");
  const tagline = splash?.querySelector(".launch-tagline");
  if (root.dataset.launchSplash === undefined || !splash || !mark || !tagline) {
    splash?.remove();
    return null;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sky = reducedMotion ? null : drawSky(splash);
  let leaving = false;
  tagline.textContent = readSavedTagline();

  const play = async () => {
    const image = splash.querySelector("img");
    await image?.decode().catch(() => undefined);
    splash.dataset.playing = "";
    await Promise.race([sky?.drawn, wait(MAX_SKY_WAIT_MS)]);
    splash.dataset.lit = "";
    const intro = splash
      .getAnimations({ subtree: true })
      .filter((animation) => (animation as CSSAnimation).animationName !== "launch-idle");
    await Promise.allSettled(intro.map((animation) => animation.finished));
  };

  const leave = () => {
    if (leaving) return;
    leaving = true;
    clearTimeout(giveUp);
    window.removeEventListener("keydown", onKeyDown, true);
    splash.removeEventListener("pointerdown", leave);
    // A skipped scene jumps to its end, so the mark leaves from where it rests.
    for (const animation of splash.getAnimations({ subtree: true })) animation.finish();
    splash.dataset.leaving = "";
    delete root.dataset.launchSplash;

    const drawn = splash.dataset.sky !== undefined;
    if (drawn) sky?.open();
    // The app beat the shader: a sky that appears now would only cover it again.
    else splash.querySelector(".launch-sky")?.remove();
    const from = mark.getBoundingClientRect();
    const to = reducedMotion ? null : findLandingMark();
    if (to) mark.animate(flight(from, to), { duration: INHALE_MS + TRAVEL_MS, fill: "forwards" });
    // Landing on a mark fades late, over it; with nowhere to land it dissolves in place.
    mark.animate(
      { opacity: [1, 0] },
      to
        ? { duration: 140, delay: INHALE_MS + TRAVEL_MS - 140, fill: "forwards" }
        : { duration: 260, easing: "ease-out", fill: "forwards" },
    );
    const leaveMs = Math.max(to ? INHALE_MS + TRAVEL_MS : 360, drawn ? OPEN_MS : 0);
    setTimeout(() => splash.remove(), leaveMs + 40);
  };

  function onKeyDown(event: KeyboardEvent) {
    // A plain key only dismisses the splash and must not reach the app behind it. Shortcuts
    // (quit, reload, devtools) still go through.
    if (!event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    leave();
  }

  window.addEventListener("keydown", onKeyDown, true);
  splash.addEventListener("pointerdown", leave);
  const giveUp = setTimeout(leave, MAX_WAIT_MS);
  const played = play();

  return {
    showTagline: (pending) => {
      void pending.then(
        (text) => {
          // Saved text stays up even if the language changed; swapping it mid-scene would jump.
          if (!tagline.textContent) tagline.textContent = text;
          try {
            localStorage.setItem(TAGLINE_KEY, text);
          } catch {
            // Without storage the tagline waits for the language on every launch.
          }
        },
        () => undefined,
      );
    },
    leaveWhenReady: (pending) => {
      // Two frames, so React's first commit is on screen before the splash fades off it.
      const painted = () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
      void Promise.all([pending.then(painted, painted), played]).then(leave);
    },
  };
}
