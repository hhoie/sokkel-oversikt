import type { ReactNode } from "react";
import { AREA_OPTIONS, type AreaId } from "../lib/areas";
import { YearSlider } from "./YearSlider";

interface FiltersProps {
  minYear: number;
  maxYear: number;
  years: [number, number];
  onYears: (next: [number, number]) => void;
  area: AreaId;
  onArea: (next: AreaId) => void;
  summary: string;
  children?: ReactNode;
}

export function Filters({
  minYear,
  maxYear,
  years,
  onYears,
  area,
  onArea,
  summary,
  children,
}: FiltersProps) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="lg:w-72 lg:shrink-0">
        <YearSlider min={minYear} max={maxYear} value={years} onChange={onYears} />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Havområde">
        {AREA_OPTIONS.map((option) => {
          const active = option.id === area;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                active ? "bg-fjord text-white" : "bg-paper text-ink hover:bg-line"
              }`}
              onClick={() => onArea(option.id)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {children}
      <p className="text-sm tabular-nums text-muted lg:ml-auto" aria-live="polite">
        {summary}
      </p>
    </div>
  );
}
