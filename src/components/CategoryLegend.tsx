import type { ReactNode } from "react";
import { categoryOn, type CategoryItem } from "../lib/category-filter";
import { formatNumber } from "../lib/format";

interface CategoryLegendProps {
  items: readonly CategoryItem[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onOnly: (id: string) => void;
  onShowAll: () => void;
  footer?: ReactNode;
}

export function CategoryLegend({
  items,
  hidden,
  onToggle,
  onOnly,
  onShowAll,
  footer,
}: CategoryLegendProps) {
  if (items.length === 0 && !footer && hidden.size === 0) return null;

  return (
    <div className="pointer-events-auto max-w-full rounded-xl bg-white/95 text-xs shadow-sm ring-1 ring-line">
      {items.length > 0 && (
        <ul
          className="flex max-w-full gap-0.5 overflow-x-auto p-1 sm:flex-col sm:overflow-visible sm:p-1.5"
          aria-label="Fargeforklaring"
        >
          {items.map((item) => {
            const on = categoryOn(hidden, item.id);
            return (
              <li key={item.id} className="flex shrink-0 items-center gap-0.5 sm:shrink">
                <button
                  type="button"
                  aria-pressed={on}
                  className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 ${
                    on ? "text-ink" : "text-muted line-through decoration-ink decoration-2"
                  }`}
                  onClick={() => onToggle(item.id)}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color, opacity: on ? 1 : 0.35 }}
                    aria-hidden
                  />
                  <span className="whitespace-nowrap">
                    {item.label} ({formatNumber(item.count)})
                  </span>
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded-md px-1 py-1 text-[11px] font-medium whitespace-nowrap text-fjord hover:bg-paper"
                  aria-label={`Bare ${item.label}`}
                  onClick={() => onOnly(item.id)}
                >
                  bare denne
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {footer}
      {hidden.size > 0 && (
        <button
          type="button"
          className="w-full border-t border-line px-2 py-1 text-left text-[11px] font-medium text-fjord hover:bg-paper"
          onClick={onShowAll}
        >
          Vis alle
        </button>
      )}
    </div>
  );
}
