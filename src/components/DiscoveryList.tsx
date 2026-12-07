import { measureOf, measureUnit, type SizeMeasure } from "../lib/discoveries";
import { formatVolume } from "../lib/format";
import type { SizeUnit } from "../types";

interface DiscoveryListProps {
  rows: SizeUnit[];
  measure: SizeMeasure;
  total: number;
  query: string;
  onQuery: (next: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function DiscoveryList({
  rows,
  measure,
  total,
  query,
  onQuery,
  selectedId,
  onSelect,
}: DiscoveryListProps) {
  const unit = measureUnit(measure);
  return (
    <article className="rounded-2xl border border-line bg-white p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Størst til minst</h2>
          <p className="text-sm text-muted">
            Topp 20 av {total} med {unit}
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Søk etter navn"
          aria-label="Søk etter navn"
          className="w-full rounded-lg border border-line bg-paper px-3 py-1.5 text-sm sm:w-56"
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Ingen treff.</p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {rows.map((row, index) => {
            const active = row.id === selectedId;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={`flex w-full items-baseline gap-3 py-2 text-left text-sm ${
                    active ? "bg-paper" : "hover:bg-paper/70"
                  }`}
                  onClick={() => onSelect(row.id)}
                >
                  <span className="w-6 shrink-0 tabular-nums text-muted">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{row.name}</span>
                    <span className="text-muted">{row.year}</span>
                  </span>
                  <span className="shrink-0 text-muted">{row.kind === "felt" ? "Felt" : "Funn"}</span>
                  <span className="w-24 shrink-0 text-right font-medium tabular-nums text-ink">
                    {formatVolume(measureOf(row, measure))}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}
