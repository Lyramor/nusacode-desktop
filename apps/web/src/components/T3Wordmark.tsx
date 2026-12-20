import { NusaGateMark } from "./NusaGateMark";

// NusaGate's mark wherever upstream draws its wordmark (standalone pages, timeline rows).
// Named T3Wordmark to keep upstream merges easy; the old flat N drawing is gone.
export function T3Wordmark({
  className,
}: {
  readonly className?: string;
  readonly "aria-hidden"?: boolean;
}) {
  return <NusaGateMark className={className} />;
}
