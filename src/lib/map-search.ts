import { knownName } from "./discovery-name";
import { licenceLabel } from "./licence";
import { foldSearch } from "./search-text";
import type { SizeUnit } from "../types";
import type { Well } from "./wells";

export const MAP_SEARCH_LIMIT = 8;

export type MapHitKind = "brønn" | "funn" | "felt";

export interface SearchText {
  value: string;
  kind: MapHitKind;
  label: string;
  year: number;
}

export interface SearchItem {
  id: string;
  visible: boolean;
  lng: number | null;
  lat: number | null;
  texts: SearchText[];
}

export interface MapSearchHit {
  id: string;
  label: string;
  kind: MapHitKind;
  year: number;
  /** Skjult av år, havområde eller kategori. */
  outside: boolean;
  lng: number | null;
  lat: number | null;
}

export interface MapFocus {
  id: string;
  lng: number | null;
  lat: number | null;
  token: number;
}

export function hitStatus(outside: boolean): string | null {
  return outside ? "utenfor filteret" : null;
}

function matchScore(folded: string, needle: string): number | null {
  if (!folded || !needle) return null;
  if (folded === needle) return 0;
  if (folded.startsWith(needle)) return 1;
  if (folded.includes(needle)) return 2;
  return null;
}

/** Beste treff per punkt, maks åtte. Tomt søk gir ingen forslag. */
export function searchMap(
  items: readonly SearchItem[],
  query: string,
  limit = MAP_SEARCH_LIMIT,
): MapSearchHit[] {
  const needle = foldSearch(query);
  if (!needle) return [];

  const scored: { item: SearchItem; text: SearchText; score: number }[] = [];
  for (const item of items) {
    let best: { text: SearchText; score: number } | null = null;
    for (const text of item.texts) {
      const score = matchScore(foldSearch(text.value), needle);
      if (score == null) continue;
      const shorter = best != null && score === best.score && text.label.length < best.text.label.length;
      if (!best || score < best.score || shorter) best = { text, score };
    }
    if (best) scored.push({ item, text: best.text, score: best.score });
  }

  scored.sort((a, b) => {
    return (
      a.score - b.score ||
      Number(b.item.visible) - Number(a.item.visible) ||
      b.text.year - a.text.year ||
      a.text.label.localeCompare(b.text.label, "nb") ||
      a.item.id.localeCompare(b.item.id, "nb")
    );
  });

  return scored.slice(0, limit).map((entry) => ({
    id: entry.item.id,
    label: entry.text.label,
    kind: entry.text.kind,
    year: entry.text.year,
    outside: !entry.item.visible,
    lng: entry.item.lng,
    lat: entry.item.lat,
  }));
}

function pushText(
  texts: SearchText[],
  seen: Set<string>,
  value: string,
  kind: MapHitKind,
  label: string,
  year: number,
) {
  const trimmed = value.trim();
  const shown = label.trim();
  if (!trimmed || !shown) return;
  const key = `${kind}\0${foldSearch(trimmed)}\0${foldSearch(shown)}`;
  if (seen.has(key)) return;
  seen.add(key);
  texts.push({ value: trimmed, kind, label: shown, year });
}

/** Kjent funnavn, pluss råstrengen så brønnbetegnelsen foran navnet også treffer. */
function pushKnownDiscovery(
  texts: SearchText[],
  seen: Set<string>,
  raw: string | null | undefined,
  year: number,
) {
  if (!raw) return;
  const name = knownName(raw);
  if (!name) return;
  pushText(texts, seen, name, "funn", name, year);
  if (foldSearch(raw) !== foldSearch(name)) pushText(texts, seen, raw, "funn", name, year);
}

function pushNamed(
  texts: SearchText[],
  seen: Set<string>,
  raw: string,
  kind: MapHitKind,
  year: number,
) {
  const pretty = knownName(raw) ?? raw;
  pushText(texts, seen, raw, kind, pretty, year);
  if (foldSearch(pretty) !== foldSearch(raw)) pushText(texts, seen, pretty, kind, pretty, year);
}

export function wellSearchItems(wells: readonly Well[], visibleIds: ReadonlySet<string>): SearchItem[] {
  return wells.map((well) => {
    const texts: SearchText[] = [];
    const seen = new Set<string>();
    pushText(texts, seen, well.name, "brønn", well.name, well.year);
    for (const track of well.tracks) {
      pushText(texts, seen, track.name, "brønn", track.name, track.year);
      const code = track.licence?.trim();
      if (code) pushText(texts, seen, code, "brønn", well.name, well.year);
      const pretty = licenceLabel(code);
      if (pretty) pushText(texts, seen, pretty, "brønn", well.name, well.year);
      pushKnownDiscovery(texts, seen, track.discoveryName, track.year);
    }
    pushKnownDiscovery(texts, seen, well.discoveryName, well.year);
    return {
      id: well.name,
      visible: visibleIds.has(well.name),
      lng: well.lng,
      lat: well.lat,
      texts,
    };
  });
}

export function sizeSearchItems(rows: readonly SizeUnit[], visibleIds: ReadonlySet<string>): SearchItem[] {
  return rows.map((row) => {
    const texts: SearchText[] = [];
    const seen = new Set<string>();
    const unitKind: MapHitKind = row.kind === "felt" ? "felt" : "funn";
    pushNamed(texts, seen, row.name, unitKind, row.year);
    if (row.fieldName) pushNamed(texts, seen, row.fieldName, "felt", row.year);
    for (const member of row.members) pushNamed(texts, seen, member.name, "funn", member.year);
    for (const name of row.mainNames) pushNamed(texts, seen, name, "funn", row.year);
    return {
      id: row.id,
      visible: visibleIds.has(row.id),
      lng: row.lng,
      lat: row.lat,
      texts,
    };
  });
}
