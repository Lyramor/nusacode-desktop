import type { CSSProperties } from "react";

const DIGITS = "0123456789";

/** A formatted number whose digits roll to their new value; units and separators stand still. */
export function RollingNumber({ text }: { readonly text: string }) {
  return (
    <span className="tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex whitespace-pre">
        {Array.from(text, (character, index) => {
          // Counted from the end, so a digit keeps its column when the number grows.
          const key = text.length - index;
          if (!DIGITS.includes(character))
            return <span key={`${key}:${character}`}>{character}</span>;
          return (
            <span key={key} className="inline-block h-[1lh] overflow-hidden">
              <span
                className="block translate-y-[calc(var(--digit)*-10%)] transition-[translate] duration-700 ease-drawer starting:translate-y-0 motion-reduce:transition-none"
                style={{ "--digit": character } as CSSProperties}
              >
                {Array.from(DIGITS, (digit) => (
                  <span key={digit} className="block h-[1lh]">
                    {digit}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
