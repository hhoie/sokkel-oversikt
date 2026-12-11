import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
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

const CLICK_DELAY_MS = 480;
const HOLD_MS = 500;

function startsOpen(): boolean {
  return window.matchMedia("(min-width: 640px)").matches;
}

export function CategoryLegend({
  items,
  hidden,
  onToggle,
  onOnly,
  onShowAll,
  footer,
}: CategoryLegendProps) {
  const [open, setOpen] = useState(startsOpen);
  const panelId = useId();
  if (items.length === 0 && !footer && hidden.size === 0) return null;

  return (
    <div className="pointer-events-auto w-max max-w-full rounded-xl bg-white/95 text-xs shadow-sm ring-1 ring-line">
      <button
        type="button"
        className="flex items-center gap-1 rounded-xl px-1.5 py-1 text-[11px] font-medium text-muted hover:text-ink"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        Forklaring {open ? "▾" : "▸"}
      </button>
      {open && (
        <div id={panelId}>
          {items.length > 0 && (
            <ul className="flex flex-col px-1 pb-0.5" aria-label="Fargeforklaring">
              {items.map((item) => (
                <li key={item.id}>
                  <CategoryRow
                    item={item}
                    on={categoryOn(hidden, item.id)}
                    onToggle={onToggle}
                    onOnly={onOnly}
                  />
                </li>
              ))}
            </ul>
          )}
          {footer}
          <p className="w-0 min-w-full px-1.5 pt-1 pb-1 text-[10px] leading-snug text-muted">
            Klikk for å skjule. Dobbeltklikk for å vise bare én.
          </p>
          {hidden.size > 0 && (
            <button
              type="button"
              className="w-full border-t border-line px-1.5 py-1 text-left text-[11px] font-medium text-fjord hover:bg-paper"
              onClick={onShowAll}
            >
              Vis alle
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CategoryRow({
  item,
  on,
  onToggle,
  onOnly,
}: {
  item: CategoryItem;
  on: boolean;
  onToggle: (id: string) => void;
  onOnly: (id: string) => void;
}) {
  const clickTimer = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);
  const skipClick = useRef(false);
  const pointerType = useRef("");

  useEffect(
    () => () => {
      if (clickTimer.current != null) window.clearTimeout(clickTimer.current);
      if (holdTimer.current != null) window.clearTimeout(holdTimer.current);
    },
    [],
  );

  function clearClick() {
    if (clickTimer.current == null) return;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
  }

  function clearHold() {
    if (holdTimer.current == null) return;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }

  function showOnly() {
    clearClick();
    clearHold();
    onOnly(item.id);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    pointerType.current = event.pointerType;
    if (event.pointerType === "mouse") return;
    skipClick.current = false;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      skipClick.current = true;
      showOnly();
    }, HOLD_MS);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" || skipClick.current) return;
    clearHold();
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      className={`flex w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left whitespace-nowrap select-none ${
        on ? "text-ink" : "text-muted line-through decoration-ink decoration-2 opacity-60"
      }`}
      style={{ WebkitTouchCallout: "none" }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={clearHold}
      onPointerLeave={clearHold}
      onContextMenu={(event) => event.preventDefault()}
      onDoubleClick={(event) => {
        event.preventDefault();
        showOnly();
      }}
      onClick={(event) => {
        if (skipClick.current) {
          skipClick.current = false;
          return;
        }
        if (event.detail === 0 || pointerType.current !== "mouse") {
          onToggle(item.id);
          return;
        }
        clearClick();
        clickTimer.current = window.setTimeout(() => {
          clickTimer.current = null;
          onToggle(item.id);
        }, CLICK_DELAY_MS);
      }}
    >
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: item.color, opacity: on ? 1 : 0.35 }}
        aria-hidden
      />
      <span>
        {item.label} {formatNumber(item.count)}
      </span>
    </button>
  );
}
