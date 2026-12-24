import { useEffect, useRef } from "react";

import { useMediaQuery } from "~/hooks/useMediaQuery";

import { POSTER_HEIGHT, POSTER_WIDTH, STUDIO_POSTERS } from "./studioPosters";

const SCALE = 1.5;

/** A skill card's film: one still frame, playing only while `playing`. */
export function StudioPoster({
  film,
  playing,
}: {
  readonly film: keyof typeof STUDIO_POSTERS;
  readonly playing: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const moving = playing && !reducedMotion;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draws the film into its canvas
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const { draw, duration, still } = STUDIO_POSTERS[film];
    context.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    draw(context, still);
    let current = true;
    let frame = 0;
    if (moving) {
      const start = performance.now();
      const tick = (now: number) => {
        draw(context, (still + Math.max(now - start, 0) / 1000) % duration);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } else {
      // The first still may be drawn before the app's typeface arrives.
      void document.fonts.ready.then(() => {
        if (current) draw(context, still);
      });
    }
    return () => {
      current = false;
      cancelAnimationFrame(frame);
    };
  }, [film, moving]);
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      width={POSTER_WIDTH * SCALE}
      height={POSTER_HEIGHT * SCALE}
      className="aspect-video w-full object-cover"
    />
  );
}
