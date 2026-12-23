import type { MessageId } from "@t3tools/contracts";

// A sent message travels from the composer to its bubble while the arrow leaves the send button.
// The springs and the key's launch follow Sable's (MIT, (c) 2026 Leonxlnx).

/** A message that has not mounted by now went to the queue, or its thread is no longer shown. */
const LAND_WITHIN_MS = 1_500;

let flight: { readonly id: MessageId; readonly from: DOMRect; readonly at: number } | null = null;

/** A damped spring as a CSS easing, with the time it takes to settle. */
function spring(stiffness: number, damping: number): KeyframeAnimationOptions {
  const speed = Math.sqrt(stiffness);
  const ratio = Math.min(0.999, damping / (2 * speed));
  const swing = speed * Math.sqrt(1 - ratio * ratio);
  const settle = Math.log(500) / (ratio * speed);
  const steps = 32;
  const stops = Array.from({ length: steps + 1 }, (_, index) => {
    const time = (settle * index) / steps;
    const decay = Math.exp(-ratio * speed * time);
    const phase = Math.cos(swing * time) + ((ratio * speed) / swing) * Math.sin(swing * time);
    return index === steps ? 1 : Math.round((1 - decay * phase) * 1_000) / 1_000;
  });
  return { duration: settle * 1_000, easing: `linear(${stops.join(", ")})` };
}

function motionAllowed(view: Window | null): view is Window {
  return view !== null && !view.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The arrow shoots up out of the button, on a copy: the real button is already turning into Stop. */
function launchKey(stack: Element) {
  const key = stack.querySelector<HTMLButtonElement>('button[type="submit"]');
  const arrow = key?.querySelector("svg");
  if (!key || !arrow) return;
  const { left, top, width, height } = key.getBoundingClientRect();
  const copy = key.ownerDocument.createElement("div");
  const computed = getComputedStyle(key);
  Object.assign(copy.style, {
    position: "fixed",
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    borderRadius: "50%",
    background: computed.backgroundColor,
    color: computed.color,
    pointerEvents: "none",
    zIndex: "49",
  });
  const flying = arrow.cloneNode(true) as SVGElement;
  copy.append(flying);
  key.ownerDocument.body.append(copy);
  copy.animate({ scale: ["1", "0.88", "1"] }, { duration: 260, easing: "ease-out" });
  flying.animate(
    { transform: ["none", "translateY(-22px)"] },
    { duration: 190, easing: "cubic-bezier(0.55, 0, 0.8, 0.3)", fill: "forwards" },
  );
  copy
    .animate({ opacity: [1, 0] }, { duration: 140, delay: 180, fill: "forwards" })
    .finished.finally(() => copy.remove());
}

/**
 * Call as the message leaves the composer, before its bubble mounts. `docking` is a new thread's
 * first message: the composer itself is on its way down, so its button launches nothing.
 */
export function launchSentMessage(id: MessageId, { docking }: { readonly docking: boolean }) {
  // The composer in use: a pop-out and a side chat have their own.
  const stack = document.activeElement?.closest("[data-chat-composer-stack]");
  const editor = stack?.querySelector(".ProseMirror");
  if (!stack || !editor || !motionAllowed(stack.ownerDocument.defaultView)) return;
  flight = { id, from: editor.getBoundingClientRect(), at: performance.now() };
  if (!docking) launchKey(stack);
}

/** Ref for a message's bubble: brings the one just sent in from where it was typed. */
export function landSentMessage(bubble: HTMLElement | null, id: MessageId) {
  if (!bubble || flight?.id !== id) return;
  const { from, at } = flight;
  flight = null;
  if (performance.now() - at > LAND_WITHIN_MS) return;
  // The list positions the row a frame after it mounts.
  const hold = bubble.animate({ opacity: [0, 0] }, { duration: 200 });
  bubble.ownerDocument.defaultView?.requestAnimationFrame(() => {
    const to = bubble.getBoundingClientRect();
    hold.cancel();
    // Up first and across a little behind, so the words arc into place.
    bubble.animate({ translate: [`0 ${from.top - to.top}px`, "0 0"] }, spring(210, 26));
    bubble.animate(
      { transform: [`translateX(${from.left - to.left}px)`, "none"] },
      spring(150, 24),
    );
    bubble.animate({ opacity: [0.35, 1] }, { duration: 220, easing: "ease-out" });
  });
}
