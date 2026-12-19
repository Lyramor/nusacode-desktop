/* oxlint-disable shadcn/no-raw-colors -- the brand mark keeps NusaGate's fixed greens */
import type { SVGProps } from "react";

// NusaGate's mark: an N with a tilted halo ring, the same drawing as assets/prod/logo.svg.
// The silver half follows currentColor so the letter stays readable on light themes; the
// green stem and the ring keep the brand colours. Named T3Wordmark to keep upstream merges easy.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="70 232 884 556" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse
        cx="512"
        cy="548"
        rx="420"
        ry="96"
        transform="rotate(-13 512 548)"
        stroke="#4ed899"
        strokeOpacity="0.45"
        strokeWidth="44"
      />
      <path d="M632 300 L676 250 H772 V770 H632 Z" fill="#2fbf7f" />
      <path
        d="M252 770 V330 Q252 270 312 270 H372 Q404 270 424 298 L728 770 H592 L392 458 V770 Z"
        fill="currentColor"
      />
      <path d="M102.8 642.5 A420 96 -13 0 0 921.2 453.5" stroke="#4ed899" strokeWidth="44" />
    </svg>
  );
}
