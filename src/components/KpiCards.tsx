import { formatNumber, formatPercent } from "../lib/format";
import { TermInfo } from "./TermInfo";
import type { OperatorCount } from "../lib/stats";

interface KpiCardsProps {
  total: number;
  wellbores: number;
  discoveries: number;
  rate: number;
  operator: OperatorCount | null;
  operatorHint: string;
}

export function KpiCards({
  total,
  wellbores,
  discoveries,
  rate,
  operator,
  operatorHint,
}: KpiCardsProps) {
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Nøkkeltall">
      <article className="rounded-2xl border border-line bg-white px-4 py-3">
        <p className="text-sm text-muted">Letebrønner</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-ink">{formatNumber(total)}</p>
        <p className="mt-1 text-xs text-muted">{formatNumber(wellbores)} brønnbaner i utvalget</p>
      </article>
      <article className="rounded-2xl border border-line bg-white px-4 py-3">
        <p className="text-sm text-muted">Funnbrønner</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-ink">
          {formatNumber(discoveries)}
        </p>
        <p className="mt-1 text-xs text-muted">Letebrønner som påviste et nytt funn</p>
      </article>
      <article className="rounded-2xl border border-line bg-white px-4 py-3">
        <div className="text-sm text-muted">
          Funnrate
          <TermInfo term="Funnrate" label="funnrate" />
        </div>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-ink">
          {total === 0 ? "–" : formatPercent(rate)}
        </p>
        <p className="mt-1 text-xs text-muted">Funnbrønner delt på letebrønner</p>
      </article>
      <article className="rounded-2xl border border-line bg-white px-4 py-3">
        <p className="text-sm text-muted">Mest aktive operatør</p>
        <p className="mt-1 text-xl font-semibold leading-snug text-ink">
          {operator?.name ?? "–"}
        </p>
        <p className="mt-1 text-xs text-muted">
          {operator ? `${formatNumber(operator.count)} brønner · ${operatorHint}` : "Ingen brønner"}
        </p>
      </article>
    </section>
  );
}
