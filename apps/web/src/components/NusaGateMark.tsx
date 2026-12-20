import nusaGateMarkUrl from "../assets/brand/nusagate-mark.png";
import { cn } from "../lib/utils";

/**
 * NusaGate's own mark (the 3D N with its ring, from nusagate.com). It has a transparent ground,
 * so it sits on light and dark surfaces alike; size it with a `size-*` class.
 */
export function NusaGateMark({ className }: { readonly className?: string | undefined }) {
  return (
    <img
      src={nusaGateMarkUrl}
      alt=""
      aria-hidden
      draggable={false}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}
