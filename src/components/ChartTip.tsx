import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ReferenceLine, Tooltip, type MouseHandlerDataParam } from "recharts";
import { yearFromLabel } from "../lib/chart-tip";

/** Under 600 px, samme grense som min-[600px] i layouten. */
const NARROW_CHART_QUERY = "(max-width: 599px)";

const YEAR_LINE = "#142033";

export function useNarrowChart(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia(NARROW_CHART_QUERY).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(NARROW_CHART_QUERY);
    const apply = () => setNarrow(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  return narrow;
}

/**
 * På smale skjermer velges året med trykk. Samme år igjen, eller trykk utenfor
 * grafen og infoboksen, lukker den. Hover på brede skjermer rører ikke valget.
 */
export function usePinnedYear(enabled: boolean) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) setYear(null);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || year == null) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root || !(event.target instanceof Node) || root.contains(event.target)) return;
      setYear(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [enabled, year]);

  const onChartClick = useCallback(
    (state: MouseHandlerDataParam) => {
      if (!enabled) return;
      const next = yearFromLabel(state.activeLabel);
      if (next == null) return;
      setYear((current) => (current === next ? null : next));
    },
    [enabled],
  );

  const clear = useCallback(() => setYear(null), []);

  return { rootRef, year, onChartClick, clear };
}

/**
 * Uten denne leser klikket hover-tilstanden, som ikke finnes på berøring.
 * Innholdet tegnes ikke her. Boksen ligger under grafen.
 */
export function YearClickCatch() {
  return (
    <Tooltip
      trigger="click"
      cursor={false}
      content={() => null}
      wrapperStyle={{ display: "none" }}
    />
  );
}

export function YearMark({ year }: { year: number | null }) {
  if (year == null) return null;
  return <ReferenceLine x={year} stroke={YEAR_LINE} strokeWidth={1} />;
}

export function CompactTip({
  heading,
  docked = false,
  footer,
  children,
}: {
  heading: string;
  docked?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-xl border border-line bg-white px-2.5 py-1.5 text-sm leading-snug ${
        docked ? "mt-2" : "shadow-sm"
      }`}
    >
      <p className="font-medium text-ink">{heading}</p>
      <ul className="mt-0.5 space-y-0.5">{children}</ul>
      {footer}
    </div>
  );
}

export function TipFigures({ name, amount }: { name: string; amount: string }) {
  return (
    <span className="flex w-full items-baseline justify-between gap-3">
      <span className="text-ink">{name}</span>
      <span className="shrink-0 tabular-nums text-muted">{amount}</span>
    </span>
  );
}
