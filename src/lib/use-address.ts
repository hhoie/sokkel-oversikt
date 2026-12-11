import { useEffect, useRef } from "react";
import { readView, writeView, type ViewState, type YearSpan } from "./view-url.ts";

function samePlace(a: ViewState, b: ViewState): boolean {
  return a.tab === b.tab && a.well === b.well && a.field === b.field && a.find === b.find;
}

function hrefFor(query: string, hash: string): string {
  return `${window.location.pathname}${query ? `?${query}` : ""}${hash}`;
}

/**
 * Skriver adressen når visningen endres.
 * Faner og kort legger igjen et historikksteg. Filter oppdaterer samme steg.
 */
export function useAddress(
  ready: boolean,
  view: ViewState,
  bounds: YearSpan | null,
  onPop: (view: ViewState) => void,
): string {
  const onPopRef = useRef(onPop);
  onPopRef.current = onPop;
  const last = useRef<string | null>(null);
  const skip = useRef(false);
  const query = writeView(view, bounds);

  useEffect(() => {
    const onPopState = () => {
      skip.current = true;
      onPopRef.current(readView(window.location.search));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const fromPop = skip.current;
    skip.current = false;
    if (fromPop) {
      last.current = query;
      const live = window.location.search.replace(/^\?/, "");
      if (live !== query) {
        window.history.replaceState(null, "", hrefFor(query, window.location.hash));
      }
      return;
    }
    if (last.current === query) return;
    const previous = last.current;
    last.current = query;
    const hash = previous == null ? window.location.hash : "";
    const nextView = readView(query);
    const previousView = previous == null ? readView(window.location.search) : readView(previous);
    const liveView = readView(window.location.search);
    const moved = previous != null && !samePlace(previousView, nextView);
    const alreadyThere = samePlace(liveView, nextView);
    const next = hrefFor(query, hash);
    if (moved && !alreadyThere) window.history.pushState(null, "", next);
    else window.history.replaceState(null, "", next);
  }, [ready, query]);

  if (!ready) return window.location.search.replace(/^\?/, "");
  return query;
}
