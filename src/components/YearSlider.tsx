interface YearSliderProps {
  min: number;
  max: number;
  value: [number, number];
  onChange: (next: [number, number]) => void;
}

/** To range-felt over samme spor. Tommelen fanger klikk, sporet gjør det ikke. */
export function YearSlider({ min, max, value, onChange }: YearSliderProps) {
  const [from, to] = value;

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink">År</span>
        <span className="text-sm font-semibold tabular-nums text-ink">
          {from}–{to}
        </span>
      </div>
      <div className="relative h-8">
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-line" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-fjord"
          style={{
            left: `${((from - min) / Math.max(max - min, 1)) * 100}%`,
            width: `${((to - from) / Math.max(max - min, 1)) * 100}%`,
          }}
        />
        <input
          className="year-range"
          type="range"
          min={min}
          max={max}
          value={from}
          aria-label="Fra år"
          onChange={(event) => {
            const next = Number(event.target.value);
            onChange([Math.min(next, to), to]);
          }}
        />
        <input
          className="year-range"
          type="range"
          min={min}
          max={max}
          value={to}
          aria-label="Til år"
          onChange={(event) => {
            const next = Number(event.target.value);
            onChange([from, Math.max(next, from)]);
          }}
        />
      </div>
    </div>
  );
}
