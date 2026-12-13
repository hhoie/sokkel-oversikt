import type { ReactNode } from "react";

/** Søket ligger øverst til venstre. På mobil tar overlegget bare toppen av kartet. */
export function MapFrame({
  unavailable,
  loading = false,
  canvas,
  search,
  legend,
  card,
  mapProblem,
  onReloadMap,
}: {
  unavailable: boolean;
  /** Dekker kartet til både bakgrunn og data er tegnet. */
  loading?: boolean;
  canvas: ReactNode;
  search: ReactNode;
  legend: ReactNode;
  card: ReactNode;
  /** Satt når WebGL-konteksten er borte. Vises på kartet, ikke i stedet for fanen. */
  mapProblem?: string | null;
  onReloadMap?: () => void;
}) {
  if (unavailable) {
    return (
      <section className="flex flex-col gap-3" aria-label="Kart" data-map-status="unavailable">
        {search}
        {legend}
        {canvas}
        {card}
      </section>
    );
  }

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-line bg-white"
      aria-label="Kart"
      data-map-status={loading ? "loading" : "ready"}
    >
      {canvas}
      <div className="pointer-events-none absolute top-2 left-2 z-10 flex max-h-[42%] w-max max-w-[calc(100%-4.25rem)] flex-col items-start gap-1.5 sm:top-3 sm:left-3 sm:max-h-[68%]">
        {search}
        <div className="min-h-0 w-max max-w-full overflow-y-auto overscroll-contain">{legend}</div>
      </div>
      {card}
      {loading && <MapLoading />}
      {mapProblem && onReloadMap && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-white px-4 text-center" role="alert">
          <div>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-ink">Grafikken i kartet sluttet å virke.</p>
            <button
              type="button"
              className="mt-4 rounded-full bg-fjord px-4 py-1.5 text-sm font-medium text-white hover:bg-fjord/90"
              onClick={onReloadMap}
            >
              Last kartet på nytt
            </button>
            <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-muted">Detaljer: {mapProblem}</p>
          </div>
        </div>
      )}
    </section>
  );
}

function MapLoading() {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-white"
      role="status"
      aria-live="polite"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <span
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-fjord"
          aria-hidden="true"
        />
        Laster kart …
      </p>
    </div>
  );
}
