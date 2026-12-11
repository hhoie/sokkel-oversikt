/**
 * Adressen husker fanen og utvalget med lesbare verdier.
 * Ugyldige eller utdaterte verdier droppes, så siden alltid åpner.
 */
import type { AreaId } from "./areas.ts";
import { knownName } from "./discovery-name.ts";
import { foldSearch } from "./search-text.ts";

export type AppTab = "bronn" | "funn" | "produksjon" | "om";
export type FluidChoice = "olje" | "gass" | "totalt";
export type NameChoice = "selskap" | "boretid";

export interface ViewState {
  tab: AppTab;
  /** Brønnnavn, for eksempel 31/2-1. */
  well: string | null;
  /** Feltnavn som slug, for eksempel troll. */
  field: string | null;
  /** Funn som ikke er bygget ut, som slug. */
  find: string | null;
  from: number | null;
  to: number | null;
  area: AreaId;
  fluid: FluidChoice;
  /** Avslåtte kategorier i fargeforklaringen. */
  hidden: string[];
  names: NameChoice;
}

export interface YearSpan {
  min: number;
  max: number;
}

const TAB_PARAM: Record<AppTab, string> = {
  bronn: "bronner",
  funn: "funn",
  produksjon: "produksjon",
  om: "om",
};

const AREA_PARAM: Record<AreaId, string | null> = {
  alle: null,
  "NORTH SEA": "nordsjoen",
  "NORWEGIAN SEA": "norskehavet",
  "BARENTS SEA": "barentshavet",
};

const AREA_BY_SLUG: Record<string, AreaId> = {
  alle: "alle",
  nordsjoen: "NORTH SEA",
  "north-sea": "NORTH SEA",
  norskehavet: "NORWEGIAN SEA",
  "norwegian-sea": "NORWEGIAN SEA",
  barentshavet: "BARENTS SEA",
  "barents-sea": "BARENTS SEA",
};

const CATEGORY_ALIAS: Record<string, string> = {
  olje: "olje",
  "olje-gass": "olje-gass",
  gass: "gass",
  spor: "spor",
  torr: "torr",
  ukjent: "ukjent",
  "ikke-rapportert": "ukjent",
  "uten-type": "uten-type",
  "ikke-registrert": "uten-type",
  "ikke-registrert-type": "uten-type",
};

export function slug(value: string): string {
  return foldSearch(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function readView(search: string): ViewState {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  let from = readYear(params.get("fra"));
  let to = readYear(params.get("til"));
  if (from != null && to != null && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }
  return {
    tab: readTab(params.get("fane")),
    well: readToken(params.get("bronn")),
    field: readToken(params.get("felt")),
    find: readToken(params.get("funn")),
    from,
    to,
    area: readArea(params.get("hav")),
    fluid: readFluid(params.get("vis")),
    hidden: readHidden(params.get("skjul")),
    names: readNames(params.get("navn")),
  };
}

/** Søkestring uten spørsmålstegn. Full årsperiode skrives ikke. */
export function writeView(view: ViewState, bounds: YearSpan | null): string {
  const params = new URLSearchParams();
  params.set("fane", TAB_PARAM[view.tab]);
  if (view.well) params.set("bronn", view.well);
  if (view.field) params.set("felt", view.field);
  if (view.find) params.set("funn", view.find);
  if (
    bounds &&
    view.from != null &&
    view.to != null &&
    (view.from !== bounds.min || view.to !== bounds.max)
  ) {
    params.set("fra", String(view.from));
    params.set("til", String(view.to));
  }
  const area = AREA_PARAM[view.area];
  if (area) params.set("hav", area);
  if (view.fluid !== "totalt") params.set("vis", view.fluid);
  if (view.hidden.length > 0) {
    params.set("skjul", [...view.hidden].sort((a, b) => a.localeCompare(b, "nb")).join(","));
  }
  if (view.names === "boretid") params.set("navn", "boretid");
  return params.toString().replaceAll("%2C", ",").replaceAll("%2F", "/");
}

export function clampSpan(from: number | null, to: number | null, bounds: YearSpan): [number, number] {
  let start = from ?? bounds.min;
  let end = to ?? bounds.max;
  if (start > end) {
    const swap = start;
    start = end;
    end = swap;
  }
  start = Math.min(bounds.max, Math.max(bounds.min, start));
  end = Math.min(bounds.max, Math.max(bounds.min, end));
  if (start > end || !Number.isFinite(start) || !Number.isFinite(end)) {
    return [bounds.min, bounds.max];
  }
  return [start, end];
}

export function fluidToMeasure(fluid: FluidChoice): "oil" | "gas" | "oe" {
  if (fluid === "olje") return "oil";
  if (fluid === "gass") return "gas";
  return "oe";
}

export function measureToFluid(measure: "oil" | "gas" | "oe"): FluidChoice {
  if (measure === "oil") return "olje";
  if (measure === "gas") return "gass";
  return "totalt";
}

/** Lesbart navn når det er entydig. Ellers id-en, så en utdatert lenke kan ignoreres. */
export function linkToken(
  name: string,
  id: string,
  peers: readonly { name: string; id: string }[],
): string {
  const readable = readableToken(name);
  if (!readable) return id;
  const hits = peers.filter((peer) => readableToken(peer.name) === readable);
  if (hits.length === 1 && hits[0]?.id === id) return readable;
  return id;
}

export function matchNamed<T>(
  items: readonly T[],
  token: string | null,
  nameOf: (item: T) => string,
  idOf: (item: T) => string,
): T | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (!trimmed) return null;
  const byId = items.filter((item) => idOf(item) === trimmed);
  if (byId.length === 1) return byId[0] ?? null;
  const needle = slug(trimmed);
  if (!needle) return null;
  const hits = items.filter(
    (item) => readableToken(nameOf(item)) === needle || slug(nameOf(item)) === needle,
  );
  if (hits.length === 1) return hits[0] ?? null;
  return null;
}

export function matchWell<T extends { name: string; tracks?: readonly { name: string }[] }>(
  wells: readonly T[],
  token: string | null,
): T | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (!trimmed) return null;
  const exact = wells.filter((well) => well.name === trimmed);
  if (exact.length === 1) return exact[0] ?? null;
  const folded = foldSearch(trimmed);
  const byFold = wells.filter((well) => foldSearch(well.name) === folded);
  if (byFold.length === 1) return byFold[0] ?? null;
  const byTrack = wells.filter((well) =>
    (well.tracks ?? []).some((track) => track.name === trimmed || foldSearch(track.name) === folded),
  );
  if (byTrack.length === 1) return byTrack[0] ?? null;
  return null;
}

function readableToken(name: string): string {
  return slug(knownName(name) ?? name);
}

function readTab(value: string | null): AppTab {
  const key = slug(value ?? "");
  if (key === "bronn" || key === "bronner") return "bronn";
  if (key === "funn") return "funn";
  if (key === "produksjon") return "produksjon";
  if (key === "om") return "om";
  return "bronn";
}

function readArea(value: string | null): AreaId {
  if (!value) return "alle";
  return AREA_BY_SLUG[slug(value)] ?? "alle";
}

function readFluid(value: string | null): FluidChoice {
  const key = slug(value ?? "");
  if (key === "olje" || key === "oil") return "olje";
  if (key === "gass" || key === "gas") return "gass";
  if (key === "totalt" || key === "oe" || key === "totalt-oe" || key === "totalt-o-e") return "totalt";
  return "totalt";
}

function readNames(value: string | null): NameChoice {
  const key = slug(value ?? "");
  if (key === "boretid" || key === "boretidspunkt" || key === "historisk") return "boretid";
  return "selskap";
}

function readYear(value: string | null): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  if (year < 1900 || year > 2200) return null;
  return year;
}

function readToken(value: string | null): string | null {
  if (!value) return null;
  const text = value.trim();
  if (!text || text.length > 80) return null;
  if (!/^[\p{L}\p{N}/._()\- ]+$/u.test(text)) return null;
  return text;
}

function readHidden(value: string | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(",")) {
    const id = CATEGORY_ALIAS[slug(part)];
    if (id) seen.add(id);
  }
  return [...seen].sort((a, b) => a.localeCompare(b, "nb"));
}
