import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { hitStatus, searchMap, type MapSearchHit, type SearchItem } from "../lib/map-search";

const KIND_LABEL: Record<MapSearchHit["kind"], string> = {
  brønn: "Brønn",
  funn: "Funn",
  felt: "Felt",
};

interface MapSearchProps {
  items: readonly SearchItem[];
  onPick: (hit: MapSearchHit) => void;
  label: string;
  placeholder: string;
}

export function MapSearch({ items, onPick, label, placeholder }: MapSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => searchMap(items, query), [items, query]);
  const shown = open && query.trim().length > 0;

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function choose(hit: MapSearchHit) {
    setQuery("");
    setOpen(false);
    onPick(hit);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, Math.max(hits.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && shown) {
      const hit = hits[active];
      if (!hit) return;
      event.preventDefault();
      choose(hit);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="pointer-events-auto relative shrink-0">
      <input
        type="search"
        value={query}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && hits[active] ? `${listId}-${active}` : undefined}
        className="box-border max-w-full rounded-xl border border-line bg-white/95 px-3 py-1.5 text-base text-ink shadow-sm outline-none placeholder:text-muted sm:text-sm"
        style={{ width: `min(100%, calc(${placeholder.length}ch + 1.5rem))` }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute top-full right-0 left-0 z-30 mt-1 max-h-36 overflow-y-auto overscroll-contain rounded-xl bg-white py-1 text-sm shadow-lg ring-1 ring-line sm:max-h-56"
        >
          {hits.length === 0 ? (
            <li className="px-3 py-2 text-muted">Ingen treff</li>
          ) : (
            hits.map((hit, index) => {
              const status = hitStatus(hit.outside);
              const selected = index === active;
              return (
                <li key={hit.id} id={`${listId}-${index}`} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    className={`flex w-full flex-col px-3 py-1.5 text-left ${
                      selected ? "bg-paper" : "hover:bg-paper/80"
                    }`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(hit)}
                  >
                    <span className="truncate font-medium text-ink">{hit.label}</span>
                    <span className="truncate text-xs text-muted">
                      {KIND_LABEL[hit.kind]} · {hit.year}
                      {status ? ` · ${status}` : ""}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
