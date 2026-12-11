import type { ReactNode } from "react";

/** Søket ligger øverst til venstre. På mobil tar overlegget bare toppen av kartet. */
export function MapFrame({
  unavailable,
  canvas,
  search,
  legend,
  card,
}: {
  unavailable: boolean;
  canvas: ReactNode;
  search: ReactNode;
  legend: ReactNode;
  card: ReactNode;
}) {
  if (unavailable) {
    return (
      <section className="flex flex-col gap-3" aria-label="Kart">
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
    >
      {canvas}
      <div className="pointer-events-none absolute top-2 left-2 z-10 flex max-h-[42%] w-[min(18.5rem,calc(100%-4.25rem))] flex-col gap-1.5 sm:top-3 sm:left-3 sm:max-h-[68%]">
        {search}
        <div className="min-h-0 overflow-y-auto overscroll-contain">{legend}</div>
      </div>
      {card}
    </section>
  );
}
