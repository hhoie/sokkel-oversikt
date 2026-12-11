/**
 * Bygger størrelsene til Funn-fanen.
 *
 * Felt: én rad med opprinnelig utvinnbart fra field_reserves, versjon 2025.
 * Raden knyttes til hovedfunnet, det funnet i feltet som ikke har status
 * «Included in other discovery». Ved to hovedfunn brukes det eldste.
 *
 * Funn uten felt: summen av discovery_reserves, alle ressursklasser.
 * Funn som har både felt og eget anslag, holdes utenfor størrelsene.
 * «Included in other discovery» og funn uten tall får ingen rad.
 */
import type {
  DiscoveryCount,
  HeldOutDiscovery,
  HydrocarbonGroup,
  SizeMember,
  SizeUnit,
} from "../types.ts";
import { RESULT_GROUPS } from "./results.ts";

export const INCLUDED_IN_OTHER = "Included in other discovery";

export type SizeMeasure = "oil" | "gas" | "oe";

export const SIZE_MEASURES: { id: SizeMeasure; label: string; unit: string }[] = [
  { id: "oil", label: "Olje", unit: "mill Sm³" },
  { id: "gas", label: "Gass", unit: "mrd Sm³" },
  { id: "oe", label: "Totalt o.e.", unit: "mill Sm³ o.e." },
];

/** Nøytral grå. Funn uten registrert type er ikke en av brønnfargene. */
export const UNTYPED_COLOR = "#8C8C8C";

/** Fargeforklaringen på Funn-fanen. */
export const DISCOVERY_CATEGORIES = [
  ...RESULT_GROUPS.filter(
    (group) => group.id === "olje" || group.id === "olje-gass" || group.id === "gass",
  ),
  { id: "uten-type" as const, label: "Ikke registrert type", color: UNTYPED_COLOR },
];

const STATUS_LABELS: Record<string, string> = {
  Producing: "I produksjon",
  "Shut down": "Nedstengt",
  "Approved for production": "Godkjent for produksjon",
  "Production in clarification phase": "Produksjon i avklaringsfase",
  "Production likely but unclarified": "Produksjon sannsynlig, men uavklart",
  "Production not evaluated": "Produksjon ikke evaluert",
  "Production is unlikely": "Produksjon lite sannsynlig",
  "Included in other discovery": "Inkludert i annet funn",
};

export interface RawDiscovery {
  id: number;
  name: string;
  year: number;
  status: string;
  area: string | null;
  hc: string | null;
  operator: string | null;
  wellName: string | null;
  wellId: number | null;
  fieldId: number | null;
  fieldName: string | null;
  lng: number | null;
  lat: number | null;
  url: string | null;
  fieldUrl: string | null;
}

export interface RawDiscoveryReserve {
  discoveryId: number;
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
}

export interface RawFieldReserve {
  fieldId: number;
  version: number;
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
  /** YYYY-MM-DD når kilden har dato. */
  asOf: string | null;
}

export interface BuiltDiscoveries {
  discoveries: DiscoveryCount[];
  sizes: SizeUnit[];
  heldOut: HeldOutDiscovery[];
  reservesAsOf: string;
}

interface Volume {
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
}

const EMPTY: Volume = { oil: 0, gas: 0, ngl: 0, condensate: 0, oe: 0 };

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundVolume(volume: Volume): Volume {
  return {
    oil: round3(volume.oil),
    gas: round3(volume.gas),
    ngl: round3(volume.ngl),
    condensate: round3(volume.condensate),
    oe: round3(volume.oe),
  };
}

export function hasVolume(volume: Volume): boolean {
  return (
    volume.oe > 0 ||
    volume.oil > 0 ||
    volume.gas > 0 ||
    volume.ngl > 0 ||
    volume.condensate > 0
  );
}

function add(left: Volume, right: Volume): Volume {
  return {
    oil: left.oil + right.oil,
    gas: left.gas + right.gas,
    ngl: left.ngl + right.ngl,
    condensate: left.condensate + right.condensate,
    oe: left.oe + right.oe,
  };
}

/** «North sea» blir «NORTH SEA», samme skrivemåte som brønnlaget. */
export function normalizeArea(area: string | null | undefined): string {
  return (area ?? "").trim().toUpperCase().replace(/\s+/g, " ");
}

/**
 * dscHcType gruppert som wlbContent.
 * GAS/CONDENSATE er gass. OIL/CONDENSATE er olje/gass, den ene verdien
 * som ikke finnes på brønnlaget.
 */
export function hydrocarbonGroup(hc: string | null | undefined): HydrocarbonGroup {
  switch ((hc ?? "").trim().toUpperCase()) {
    case "OIL":
      return "olje";
    case "GAS":
    case "GAS/CONDENSATE":
      return "gass";
    case "OIL/GAS":
    case "OIL/GAS/CONDENSATE":
    case "OIL/CONDENSATE":
      return "olje-gass";
    default:
      return "uten-type";
  }
}

export function hcColor(group: HydrocarbonGroup): string {
  return DISCOVERY_CATEGORIES.find((item) => item.id === group)?.color ?? UNTYPED_COLOR;
}

/** Tom eller ukjent type hører til «Ikke registrert type». */
export function discoveryCategory(hc: string | null | undefined): HydrocarbonGroup {
  if (hc === "olje" || hc === "gass" || hc === "olje-gass") return hc;
  return "uten-type";
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? (status || "Ukjent status");
}

/** JOHAN SVERDRUP blir Johan Sverdrup. Æ, Ø og Å beholdes. */
export function fieldDisplayName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase("nb")
    .replace(/(^|[\s-])(\p{L})/gu, (_match, separator: string, letter: string) => {
      return separator + letter.toLocaleUpperCase("nb");
    });
}

export function measureOf(row: Pick<SizeUnit, SizeMeasure>, measure: SizeMeasure): number {
  return row[measure];
}

export function measureUnit(measure: SizeMeasure): string {
  return SIZE_MEASURES.find((item) => item.id === measure)?.unit ?? "";
}

function byAge(a: RawDiscovery, b: RawDiscovery): number {
  return a.year - b.year || a.name.localeCompare(b.name, "nb") || a.id - b.id;
}

function fieldPage(id: number, url: string | null): string {
  if (url && url.startsWith("http")) return url;
  return `https://factpages.sodir.no/field/pageview/all/${id}`;
}

function discoveryPage(id: number, url: string | null): string {
  if (url && url.startsWith("http")) return url;
  return `https://factpages.sodir.no/discovery/pageview/all/${id}`;
}

function volumeFrom(row: RawDiscoveryReserve | RawFieldReserve): Volume {
  return {
    oil: row.oil,
    gas: row.gas,
    ngl: row.ngl,
    condensate: row.condensate,
    oe: row.oe,
  };
}

export function buildDiscoveries(
  rawDiscoveries: RawDiscovery[],
  discoveryReserves: RawDiscoveryReserve[],
  fieldReserves: RawFieldReserve[],
): BuiltDiscoveries {
  const own = new Map<number, Volume>();
  for (const row of discoveryReserves) {
    own.set(row.discoveryId, add(own.get(row.discoveryId) ?? EMPTY, volumeFrom(row)));
  }

  const fields = new Map<number, RawFieldReserve>();
  const dates: string[] = [];
  for (const row of fieldReserves) {
    if (row.version !== 2025) continue;
    fields.set(row.fieldId, row);
    if (row.asOf) dates.push(row.asOf);
  }
  const reservesAsOf = dates.sort().at(-1) ?? "2025-12-31";

  const byField = new Map<number, RawDiscovery[]>();
  for (const discovery of rawDiscoveries) {
    if (discovery.fieldId == null) continue;
    const list = byField.get(discovery.fieldId);
    if (list) list.push(discovery);
    else byField.set(discovery.fieldId, [discovery]);
  }

  const heldOutIds = new Set<number>();
  const heldOut: HeldOutDiscovery[] = [];
  for (const discovery of rawDiscoveries) {
    if (discovery.fieldId == null) continue;
    const volume = own.get(discovery.id);
    if (!volume || !hasVolume(volume)) continue;
    heldOutIds.add(discovery.id);
    const rounded = roundVolume(volume);
    heldOut.push({
      name: discovery.name,
      fieldName: fieldDisplayName(discovery.fieldName ?? ""),
      year: discovery.year,
      status: discovery.status,
      oe: rounded.oe,
    });
  }
  heldOut.sort((a, b) => b.oe - a.oe || a.name.localeCompare(b.name, "nb"));

  const sizes: SizeUnit[] = [];

  for (const [fieldId, reserve] of fields) {
    const members = byField.get(fieldId);
    if (!members || members.length === 0) continue;
    const volume = roundVolume(volumeFrom(reserve));
    if (!hasVolume(volume)) continue;

    const mains = members.filter((discovery) => discovery.status !== INCLUDED_IN_OTHER);
    const pool = mains.length > 0 ? mains : members;
    const ordered = [...pool].sort(byAge);
    const primary = ordered[0];
    const mainNames = (mains.length > 0 ? [...mains].sort(byAge) : [primary]).map(
      (discovery) => discovery.name,
    );
    const memberList: SizeMember[] = [...members]
      .sort(byAge)
      .map((discovery) => ({ name: discovery.name, year: discovery.year }));

    sizes.push({
      id: `felt-${fieldId}`,
      name: fieldDisplayName(primary.fieldName || members[0].fieldName || String(fieldId)),
      year: primary.year,
      kind: "felt",
      status: primary.status,
      area: normalizeArea(primary.area),
      hc: hydrocarbonGroup(primary.hc),
      operator: primary.operator?.trim() ?? "",
      ...volume,
      lng: primary.lng,
      lat: primary.lat,
      wellName: primary.wellName?.trim() ?? "",
      fieldName: fieldDisplayName(primary.fieldName || members[0].fieldName || ""),
      mainNames,
      members: memberList,
      url: fieldPage(fieldId, primary.fieldUrl),
    });
  }

  for (const discovery of rawDiscoveries) {
    if (discovery.fieldId != null) continue;
    if (discovery.status === INCLUDED_IN_OTHER) continue;
    if (heldOutIds.has(discovery.id)) continue;
    const volume = own.get(discovery.id);
    if (!volume || !hasVolume(volume)) continue;
    const rounded = roundVolume(volume);
    sizes.push({
      id: `funn-${discovery.id}`,
      name: discovery.name,
      year: discovery.year,
      kind: "funn",
      status: discovery.status,
      area: normalizeArea(discovery.area),
      hc: hydrocarbonGroup(discovery.hc),
      operator: discovery.operator?.trim() ?? "",
      ...rounded,
      lng: discovery.lng,
      lat: discovery.lat,
      wellName: discovery.wellName?.trim() ?? "",
      fieldName: null,
      mainNames: [discovery.name],
      members: [{ name: discovery.name, year: discovery.year }],
      url: discoveryPage(discovery.id, discovery.url),
    });
  }

  sizes.sort((a, b) => b.oe - a.oe || a.name.localeCompare(b.name, "nb") || a.id.localeCompare(b.id));

  const discoveries: DiscoveryCount[] = rawDiscoveries
    .map((discovery) => ({
      id: discovery.id,
      year: discovery.year,
      area: normalizeArea(discovery.area),
      hc: hydrocarbonGroup(discovery.hc),
      fieldId: discovery.fieldId,
    }))
    .sort((a, b) => a.id - b.id);

  return { discoveries, sizes, heldOut, reservesAsOf };
}
