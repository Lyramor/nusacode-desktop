import {
  renderSplashFrame,
  SPLASH_BACKGROUND,
  SPLASH_MS,
  SPLASH_STILL_MS,
  TAGLINE_FADE_MS,
  TAGLINE_START_MS,
} from "./launchSplash.logic";

const FADE_MS = 200;
const REDUCED_MOTION_HOLD_MS = 900;
/** A tagline that arrives late still gets this long on screen before the splash leaves. */
const TAGLINE_READ_MS = 600;
/** A slow boot gives up the splash here and falls back to the boot shell, which shows progress. */
const MAX_WAIT_MS = 6_000;
const FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

export interface LaunchSplash {
  readonly showTagline: (tagline: Promise<string>) => void;
  readonly leaveWhenReady: (appReady: Promise<unknown>) => void;
}

interface Grid {
  readonly columns: number;
  readonly rows: number;
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly fontSize: number;
  readonly left: number;
  readonly top: number;
}

function measureGrid(context: CanvasRenderingContext2D, width: number, height: number): Grid {
  const cellHeight = Math.min(24, Math.max(12, Math.floor(height / 36)));
  // Terminal cells are about twice as tall as they are wide, and the halo's geometry assumes it.
  const cellWidth = cellHeight / 2;
  context.font = `100px ${FONT}`;
  const advance = context.measureText("M").width / 100 || 0.6;
  const columns = Math.max(1, Math.floor(width / cellWidth));
  const rows = Math.max(1, Math.floor(height / cellHeight));
  return {
    columns,
    rows,
    cellWidth,
    cellHeight,
    fontSize: Math.min(cellHeight * 0.85, cellWidth / advance),
    left: (width - columns * cellWidth) / 2,
    top: (height - rows * cellHeight) / 2,
  };
}

/**
 * Plays NusaCode's opening scene over the booting app, once per launch. index.html decides whether
 * it plays before the first paint (and darkens the page so nothing flashes); this draws it.
 */
export function startLaunchSplash(): LaunchSplash | null {
  // Unit tests boot the entry with a stub document and no DOM classes.
  if (typeof HTMLCanvasElement === "undefined") return null;
  const root = document.documentElement;
  if (root.dataset.launchSplash === undefined) return null;

  const canvas = document.createElement("canvas");
  canvas.id = "launch-splash";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) {
    delete root.dataset.launchSplash;
    return null;
  }
  document.body.append(canvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startedAt = performance.now();
  const sinceStart = () => performance.now() - startedAt;
  let grid: Grid | null = null;
  let tagline: string | null = null;
  let taglineArrivedMs = 0;
  let appReady = false;
  let leaving = false;
  let frameRequest = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (callback: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, ms);
    timers.add(timer);
  };

  // Reduced motion skips straight to the settled scene, without the glint.
  const sceneTime = () => (reducedMotion ? SPLASH_STILL_MS : sinceStart());
  const taglineStartMs = () =>
    reducedMotion ? TAGLINE_START_MS : Math.max(TAGLINE_START_MS, taglineArrivedMs);

  const resize = () => {
    const ratio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    grid = measureGrid(context, width, height);
  };

  const draw = (elapsed: number) => {
    if (!grid) resize();
    if (!grid) return;
    const { columns, rows, cellWidth, cellHeight, fontSize, left, top } = grid;
    context.fillStyle = SPLASH_BACKGROUND;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    const frame = renderSplashFrame(columns, rows, elapsed, {
      tagline,
      taglineStartMs: taglineStartMs(),
    });
    for (const bold of [false, true]) {
      context.font = `${bold ? "bold " : ""}${fontSize}px ${FONT}`;
      frame.forEach((cells, row) => {
        cells.forEach((cell, column) => {
          if (!cell || cell.bold !== bold) return;
          context.fillStyle = cell.color;
          context.fillText(
            cell.char,
            left + (column + 0.5) * cellWidth,
            top + (row + 0.5) * cellHeight,
          );
        });
      });
    }
  };

  const moving = (elapsed: number) =>
    !reducedMotion &&
    (elapsed < SPLASH_STILL_MS ||
      (tagline !== null && elapsed < taglineStartMs() + TAGLINE_FADE_MS));

  // One draw per animation frame while something moves; once the scene is still the loop stops.
  const tick = () => {
    frameRequest = 0;
    if (leaving) return;
    const elapsed = sceneTime();
    draw(elapsed);
    if (moving(elapsed)) frameRequest = requestAnimationFrame(tick);
  };
  const requestDraw = () => {
    if (!leaving && frameRequest === 0) frameRequest = requestAnimationFrame(tick);
  };

  const onResize = () => {
    grid = null;
    requestDraw();
  };

  const leave = () => {
    if (leaving) return;
    leaving = true;
    cancelAnimationFrame(frameRequest);
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("pointerdown", leave);
    delete root.dataset.launchSplash;
    canvas.dataset.leaving = "";
    setTimeout(() => canvas.remove(), FADE_MS);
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

  const maybeLeave = () => {
    if (leaving || !appReady) return;
    const readableAt =
      tagline === null
        ? 0
        : reducedMotion
          ? taglineArrivedMs + TAGLINE_READ_MS
          : taglineStartMs() + TAGLINE_FADE_MS + TAGLINE_READ_MS;
    const wait =
      Math.max(reducedMotion ? REDUCED_MOTION_HOLD_MS : SPLASH_MS, readableAt) - sinceStart();
    if (wait <= 0) leave();
    else later(maybeLeave, wait);
  };

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("resize", onResize);
  canvas.addEventListener("pointerdown", leave);
  later(leave, MAX_WAIT_MS);
  resize();
  draw(sceneTime());
  requestDraw();

  return {
    showTagline: (pending) => {
      void pending.then(
        (text) => {
          if (leaving) return;
          tagline = text;
          taglineArrivedMs = sinceStart();
          requestDraw();
        },
        () => undefined,
      );
    },
    leaveWhenReady: (pending) => {
      const ready = () => {
        // Two frames, so React's first commit is on screen before the splash fades off it.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            appReady = true;
            maybeLeave();
          }),
        );
      };
      void pending.then(ready, ready);
    },
  };
}
