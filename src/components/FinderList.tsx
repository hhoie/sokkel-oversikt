import { useMemo, useState } from "react";
import { formatVolume } from "../lib/format";
import { topFinders, type FinderMode } from "../lib/top-finders";
import type { Well } from "../lib/wells";
import type { FieldProduction, SizeUnit } from "../types";
import { TermInfo } from "./TermInfo";

interface FinderListProps {
  rows: SizeUnit[];
  wells: Well[];
  fields: FieldProduction[];
  productionReady: boolean;
  onOpenWell: (wellId: string) => void;
}

const MODES: { id: FinderMode; label: string }[] = [
  { id: "recoverable", label: "Størst funn" },
  { id: "produced", label: "Mest produsert" },
];

export function FinderList({ rows, wells, fields, productionReady, onOpenWell }: FinderListProps) {
  const [mode, setMode] = useState<FinderMode>("recoverable");
  const ranked = useMemo(
    () => topFinders(rows, wells, fields, mode),
    [rows, wells, fields, mode],
  );
  const waiting = mode === "produced" && !productionReady;

  return (
    <article className="rounded-2xl border border-line bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Brønnene som fant mest</h2>
          <p className="text-sm text-muted">
            {mode === "recoverable"
              ? "Opprinnelig utvinnbart, mill Sm³ o.e."
              : "Samlet netto produksjon, mill Sm³ o.e."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rangering">
          {MODES.map((item) => {
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                  active ? "bg-fjord text-white" : "bg-paper text-ink hover:bg-line"
                }`}
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {waiting ? (
        <p className="mt-4 text-sm text-muted">Henter produksjon…</p>
      ) : ranked.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Ingen brønner i utvalget.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm sm:min-w-0 sm:table-fixed">
            <caption className="sr-only">Brønnene som fant mest</caption>
            <thead>
              <tr className="text-xs text-muted">
                <th className="w-12 py-1 pr-2 font-medium">Plass</th>
                <th className="w-24 py-1 pr-2 font-medium">Brønn</th>
                <th className="w-14 py-1 pr-2 font-medium">År</th>
                <th className="py-1 pr-2 font-medium">Operatør ved boring</th>
                <th className="w-36 py-1 pr-2 font-medium">Funn</th>
                <th className="w-32 py-1 pr-2 font-medium">Felt</th>
                <th className="w-28 py-1 text-right font-medium">mill Sm³ o.e.</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((row) => (
                <tr
                  key={`${row.wellId}-${row.field ?? row.discovery}`}
                  tabIndex={0}
                  className="cursor-pointer border-t border-line hover:bg-paper"
                  onClick={() => onOpenWell(row.wellId)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    onOpenWell(row.wellId);
                  }}
                >
                  <td className="py-2 pr-2 tabular-nums text-muted">{row.place}</td>
                  <td className="py-2 pr-2 font-medium text-ink">{row.wellName}</td>
                  <td className="py-2 pr-2 tabular-nums text-muted">{row.year}</td>
                  <td className="truncate py-2 pr-2 text-ink" title={row.operator}>
                    {row.operator}
                  </td>
                  <td className="truncate py-2 pr-2 text-ink" title={row.discovery}>
                    {row.discovery}
                  </td>
                  <td className="truncate py-2 pr-2 text-muted" title={row.field ?? undefined}>
                    {row.field ?? "–"}
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums text-ink">
                    {formatVolume(row.oe)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-sm text-muted">
        Et felt med flere funn krediteres brønnen som fant hovedfunnet.
        <TermInfo term="Hovedfunn" label="hovedfunn" />
      </p>
    </article>
  );
}
