import { volumeFacts, type ShelfYear } from "../lib/fun-facts";

interface VolumeFactsProps {
  name: string;
  /** mill Sm³ o.e., feltets eller funnets eget volum. */
  millSm3Oe: number;
  shelf: ShelfYear | null;
}

/** Utvidbar forklaring av hvor stort et volum i mill Sm³ o.e. er. */
export function VolumeFacts({ name, millSm3Oe, shelf }: VolumeFactsProps) {
  const lines = volumeFacts({ name, millSm3Oe, shelf });
  if (!lines) return null;

  return (
    <details className="mt-3 rounded-xl bg-paper px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium text-ink">Hvor mye er dette?</summary>
      <div className="mt-2 space-y-2 text-sm text-ink">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </details>
  );
}
