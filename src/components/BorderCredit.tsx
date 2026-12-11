import { BORDER_CREDIT } from "../lib/map-borders";

/** Synlig kildehenvisning. Ligger bare oppå kartet når WebGL-kartet vises. */
export function BorderCredit() {
  return (
    <p
      className="pointer-events-none absolute bottom-1 left-8 z-10 text-[11px] leading-tight text-ink/80"
      style={{ textShadow: "0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff" }}
    >
      {BORDER_CREDIT}
    </p>
  );
}
