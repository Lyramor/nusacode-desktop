import nusaGateMarkUrl from "../assets/brand/nusagate-mark.png";
import { cn } from "../lib/utils";

/**
 * NusaGate's own mark (the 3D N with its ring, from nusagate.com). It has a transparent ground,
 * so it sits on light and dark surfaces alike; size it with a `size-*` class.
 */
export function NusaGateMark({
  className,
  launchTarget,
}: {
  readonly className?: string | undefined;
  /** The launch splash's mark flies here when the app takes over (launchSplash.ts). */
  readonly launchTarget?: boolean;
}) {
  return (
    <img
      src={nusaGateMarkUrl}
      alt=""
      aria-hidden
      draggable={false}
      data-launch-target={launchTarget ? "" : undefined}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}
