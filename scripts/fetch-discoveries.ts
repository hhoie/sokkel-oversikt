/**
 * Henter funn og skriver public/data/discoveries.json.
 *
 * Lag og felt er slått opp i Metadata/FeatureServer:
 *   7000 discovery          – funn, status, havområde, type, operatør, flate
 *   7008 discovery_reserves – utvinnbart for funn som ikke er bokført på et felt
 *   7113 field_reserves     – opprinnelig utvinnbart for felt, bare fldVersion 2025
 *
 * Senteret av flaten hentes i WGS84 med outSR=4326. Mangler flaten, brukes
 * funnbrønnens punkt fra lag 5000, også i WGS84.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDiscoveries,
  type RawDiscovery,
  type RawDiscoveryReserve,
  type RawFieldReserve,
} from "../src/lib/discoveries.ts";
import type { DiscoveryFile } from "../src/types.ts";

const DATA = "https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer";

function tableUrl(name: string): string {
  return `https://factpages.sodir.no/public?/Factpages/external/tableview/${name}&rs:Command=Render&rc:Toolbar=false&rc:Parameters=f&IpAddress=not_used&CultureCode=en&rs:Format=CSV&Top100=false`;
}

/** Under dette avviser vi uttrekket, så en halvfil ikke overskriver den forrige. */
const MIN_DISCOVERIES = 500;
const MIN_DISCOVERY_RESERVES = 40;
const MIN_FIELD_RESERVES = 80;

const PAGE_SIZE = 2000;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "public", "data", "discoveries.json");

interface ApiFeature {
  attributes: Record<string, string | number | null>;
  centroid?: { x?: number; y?: number } | null;
  geometry?: { x?: number; y?: number } | null;
}

function blankToNull(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

function finite(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  const normalized = text.includes(",") && !text.includes(".") ? text.replace(",", ".") : text;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function amount(value: string | number | null | undefined): number {
  return finite(value) ?? 0;
}

function idOf(value: string | number | null | undefined): number | null {
  const parsed = finite(value);
  if (parsed == null || parsed <= 0) return null;
  return parsed;
}

function roundCoord(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

function isoDate(value: string | number | null | undefined): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
  }
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

/** Liten CSV-leser som tåler anførselstegn. FactPages skiller felt med komma. */
function parseCsv(text: string): Record<string, string>[] {
  if (text.trimStart().startsWith("<")) {
    throw new Error("FactPages returnerte HTML, ikke CSV.");
  }

  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = (rows[0] ?? []).map((cell) => cell.trim());
  return rows.slice(1).flatMap((cells) => {
    if (cells.every((cell) => cell.trim() === "")) return [];
    const record: Record<string, string> = {};
    header.forEach((key, cellIndex) => {
      record[key] = (cells[cellIndex] ?? "").trim();
    });
    return [record];
  });
}

async function queryLayer(
  layer: number,
  params: Record<string, string>,
): Promise<ApiFeature[]> {
  const features: ApiFeature[] = [];
  let offset = 0;

  for (let page = 0; page < 20; page += 1) {
    const url = new URL(`${DATA}/${layer}/query`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("resultOffset", String(offset));
    url.searchParams.set("resultRecordCount", String(PAGE_SIZE));
    url.searchParams.set("f", "json");

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Lag ${layer} svarte ${response.status} på side ${page + 1}.`);
    const json = (await response.json()) as {
      error?: { message?: string };
      exceededTransferLimit?: boolean;
      features?: ApiFeature[];
    };
    if (json.error) throw new Error(json.error.message ?? `Lag ${layer} returnerte en feil.`);

    const batch = json.features ?? [];
    if (batch.length === 0) break;
    features.push(...batch);
    offset += batch.length;
    if (batch.length < PAGE_SIZE && !json.exceededTransferLimit) break;
  }

  return features;
}

function pointOf(feature: ApiFeature): { lng: number | null; lat: number | null } {
  const x = feature.centroid?.x ?? feature.geometry?.x;
  const y = feature.centroid?.y ?? feature.geometry?.y;
  if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) {
    return { lng: null, lat: null };
  }
  return { lng: roundCoord(x), lat: roundCoord(y) };
}

async function fetchDiscoveriesFromApi(): Promise<RawDiscovery[]> {
  const features = await queryLayer(7000, {
    where: "1=1",
    outFields: [
      "dscNpdidDiscovery",
      "dscName",
      "dscDiscoveryYear",
      "dscCurrentActivityStatus",
      "nmaName",
      "dscHcType",
      "cmpLongName",
      "wlbName",
      "wlbNpdidWellbore",
      "fldNpdidField",
      "fldName",
      "dscFactPageUrl",
      "fldFactPageUrl",
    ].join(","),
    returnGeometry: "false",
    returnCentroid: "true",
    outSR: "4326",
    orderByFields: "dscNpdidDiscovery",
  });

  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const id = idOf(attrs.dscNpdidDiscovery);
    const name = blankToNull(attrs.dscName);
    const year = finite(attrs.dscDiscoveryYear);
    if (id == null || !name || year == null) return [];
    const point = pointOf(feature);
    return [
      {
        id,
        name,
        year,
        status: blankToNull(attrs.dscCurrentActivityStatus) ?? "",
        area: blankToNull(attrs.nmaName),
        hc: blankToNull(attrs.dscHcType),
        operator: blankToNull(attrs.cmpLongName),
        wellName: blankToNull(attrs.wlbName),
        wellId: idOf(attrs.wlbNpdidWellbore),
        fieldId: idOf(attrs.fldNpdidField),
        fieldName: blankToNull(attrs.fldName),
        lng: point.lng,
        lat: point.lat,
        url: blankToNull(attrs.dscFactPageUrl),
        fieldUrl: blankToNull(attrs.fldFactPageUrl),
      } satisfies RawDiscovery,
    ];
  });
}

async function fetchDiscoveryReservesFromApi(): Promise<RawDiscoveryReserve[]> {
  const features = await queryLayer(7008, {
    where: "1=1",
    outFields:
      "dscNpdidDiscovery,dscRecoverableOil,dscRecoverableGas,dscRecoverableNGL,dscRecoverableCondensate,dscRecoverableOe",
    returnGeometry: "false",
    orderByFields: "OBJECTID",
  });
  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const discoveryId = idOf(attrs.dscNpdidDiscovery);
    if (discoveryId == null) return [];
    return [
      {
        discoveryId,
        oil: amount(attrs.dscRecoverableOil),
        gas: amount(attrs.dscRecoverableGas),
        ngl: amount(attrs.dscRecoverableNGL),
        condensate: amount(attrs.dscRecoverableCondensate),
        oe: amount(attrs.dscRecoverableOe),
      },
    ];
  });
}

async function fetchFieldReservesFromApi(): Promise<RawFieldReserve[]> {
  const features = await queryLayer(7113, {
    where: "fldVersion = 2025",
    outFields:
      "fldNpdidField,fldVersion,fldRecoverableOil,fldRecoverableGas,fldRecoverableNGL,fldRecoverableCondensate,fldRecoverableOE,fldDateOffResEstDisplay",
    returnGeometry: "false",
    orderByFields: "fldNpdidField",
  });
  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const fieldId = idOf(attrs.fldNpdidField);
    const version = finite(attrs.fldVersion);
    if (fieldId == null || version == null) return [];
    return [
      {
        fieldId,
        version,
        oil: amount(attrs.fldRecoverableOil),
        gas: amount(attrs.fldRecoverableGas),
        ngl: amount(attrs.fldRecoverableNGL),
        condensate: amount(attrs.fldRecoverableCondensate),
        oe: amount(attrs.fldRecoverableOE),
        asOf: isoDate(attrs.fldDateOffResEstDisplay),
      },
    ];
  });
}

async function fillWellboreCoordinates(discoveries: RawDiscovery[]): Promise<void> {
  const missing = discoveries.filter(
    (discovery) => (discovery.lng == null || discovery.lat == null) && discovery.wellId != null,
  );
  if (missing.length === 0) return;

  const ids = [...new Set(missing.map((discovery) => discovery.wellId))];
  const features = await queryLayer(5000, {
    where: `wlbNpdidWellbore IN (${ids.join(",")})`,
    outFields: "wlbNpdidWellbore",
    returnGeometry: "true",
    outSR: "4326",
  });

  const points = new Map<number, { lng: number; lat: number }>();
  for (const feature of features) {
    const id = idOf(feature.attributes.wlbNpdidWellbore);
    const point = pointOf(feature);
    if (id == null || point.lng == null || point.lat == null) continue;
    points.set(id, { lng: point.lng, lat: point.lat });
  }

  let filled = 0;
  for (const discovery of missing) {
    const point = discovery.wellId == null ? undefined : points.get(discovery.wellId);
    if (!point) continue;
    discovery.lng = point.lng;
    discovery.lat = point.lat;
    filled += 1;
  }
  console.log(`Manglet flate: ${missing.length}. Fikk brønnpunkt for ${filled}.`);
}

async function readCsv(name: string): Promise<Record<string, string>[]> {
  const response = await fetch(tableUrl(name));
  if (!response.ok) throw new Error(`CSV ${name} svarte ${response.status}.`);
  return parseCsv(await response.text());
}

async function fetchFromCsv(): Promise<{
  discoveries: RawDiscovery[];
  discoveryReserves: RawDiscoveryReserve[];
  fieldReserves: RawFieldReserve[];
}> {
  const [discoveryRows, reserveRows, fieldRows, wellRows] = await Promise.all([
    readCsv("discovery"),
    readCsv("discovery_reserves"),
    readCsv("field_reserves"),
    readCsv("wellbore_exploration_all"),
  ]);

  const wells = new Map<number, { lng: number; lat: number }>();
  for (const row of wellRows) {
    const id = idOf(row.wlbNpdidWellbore);
    const lng = finite(row.wlbEwDecDeg);
    const lat = finite(row.wlbNsDecDeg);
    if (id == null || lng == null || lat == null) continue;
    wells.set(id, { lng: roundCoord(lng), lat: roundCoord(lat) });
  }

  const discoveries = discoveryRows.flatMap((row) => {
    const id = idOf(row.dscNpdidDiscovery);
    const name = blankToNull(row.dscName);
    const year = finite(row.dscDiscoveryYear);
    if (id == null || !name || year == null) return [];
    const wellId = idOf(row.wlbNpdidWellbore);
    const point = wellId == null ? undefined : wells.get(wellId);
    return [
      {
        id,
        name,
        year,
        status: blankToNull(row.dscCurrentActivityStatus) ?? "",
        area: blankToNull(row.nmaName),
        hc: blankToNull(row.dscHcType),
        operator: blankToNull(row.cmpLongName),
        wellName: blankToNull(row.wlbName),
        wellId,
        fieldId: idOf(row.fldNpdidField),
        fieldName: blankToNull(row.fldName),
        lng: point?.lng ?? null,
        lat: point?.lat ?? null,
        url: blankToNull(row.dscFactPageUrl),
        fieldUrl: null,
      } satisfies RawDiscovery,
    ];
  });

  const discoveryReserves = reserveRows.flatMap((row) => {
    const discoveryId = idOf(row.dscNpdidDiscovery);
    if (discoveryId == null) return [];
    return [
      {
        discoveryId,
        oil: amount(row.dscRecoverableOil),
        gas: amount(row.dscRecoverableGas),
        ngl: amount(row.dscRecoverableNGL),
        condensate: amount(row.dscRecoverableCondensate),
        oe: amount(row.dscRecoverableOe),
      },
    ];
  });

  const fieldReserves = fieldRows.flatMap((row) => {
    const fieldId = idOf(row.fldNpdidField);
    const version = finite(row.fldVersion);
    if (fieldId == null || version == null || version !== 2025) return [];
    return [
      {
        fieldId,
        version,
        oil: amount(row.fldRecoverableOil),
        gas: amount(row.fldRecoverableGas),
        ngl: amount(row.fldRecoverableNGL),
        condensate: amount(row.fldRecoverableCondensate),
        oe: amount(row.fldRecoverableOE),
        asOf: isoDate(row.fldDateOffResEstDisplay),
      },
    ];
  });

  return { discoveries, discoveryReserves, fieldReserves };
}

function assertComplete(
  discoveries: RawDiscovery[],
  discoveryReserves: RawDiscoveryReserve[],
  fieldReserves: RawFieldReserve[],
): void {
  const fields2025 = fieldReserves.filter((row) => row.version === 2025).length;
  if (
    discoveries.length < MIN_DISCOVERIES ||
    discoveryReserves.length < MIN_DISCOVERY_RESERVES ||
    fields2025 < MIN_FIELD_RESERVES
  ) {
    throw new Error(
      `Ufullstendig uttrekk (${discoveries.length} funn, ${discoveryReserves.length} funnanslag, ${fields2025} felt i 2025). Avbryter så vi ikke overskriver med en halvfil.`,
    );
  }
}

function readPrevious(): DiscoveryFile | null {
  try {
    const parsed = JSON.parse(readFileSync(outFile, "utf8")) as Partial<DiscoveryFile>;
    if (!Array.isArray(parsed.discoveries) || !Array.isArray(parsed.sizes)) return null;
    return parsed as DiscoveryFile;
  } catch {
    return null;
  }
}

function bodyOf(file: Pick<DiscoveryFile, "discoveries" | "sizes" | "heldOut" | "source" | "reservesAsOf">): string {
  return JSON.stringify({
    source: file.source,
    reservesAsOf: file.reservesAsOf,
    discoveries: file.discoveries,
    sizes: file.sizes,
    heldOut: file.heldOut,
  });
}

export async function writeDiscoveries(): Promise<void> {
  let source: DiscoveryFile["source"] = "sodir-api";
  let discoveries: RawDiscovery[];
  let discoveryReserves: RawDiscoveryReserve[];
  let fieldReserves: RawFieldReserve[];

  try {
    console.log("Henter funn fra lag 7000, 7008 og 7113…");
    [discoveries, discoveryReserves, fieldReserves] = await Promise.all([
      fetchDiscoveriesFromApi(),
      fetchDiscoveryReservesFromApi(),
      fetchFieldReservesFromApi(),
    ]);
    await fillWellboreCoordinates(discoveries);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`API feilet (${message}). Prøver FactPages-CSV.`);
    source = "factpages-csv";
    const csv = await fetchFromCsv();
    discoveries = csv.discoveries;
    discoveryReserves = csv.discoveryReserves;
    fieldReserves = csv.fieldReserves;
  }

  assertComplete(discoveries, discoveryReserves, fieldReserves);
  const built = buildDiscoveries(discoveries, discoveryReserves, fieldReserves);
  const placed = built.sizes.filter((row) => row.lng != null && row.lat != null).length;
  const withoutPoint = built.sizes.length - placed;
  if (withoutPoint > 0) {
    console.log(`${withoutPoint} størrelser mangler koordinat og vises ikke på kartet.`);
  }

  const top = built.sizes.slice(0, 3).map((row) => row.name);
  const largestFind = built.sizes.find((row) => row.kind === "funn");
  const oseberg = built.sizes.filter((row) => row.name === "Oseberg");
  console.log(`Funn: ${built.discoveries.length}. Med størrelse: ${built.sizes.length}. På kart: ${placed}.`);
  console.log(`Topp 3 o.e.: ${top.join(", ")}.`);
  console.log(`Største funn som ikke er bygget ut: ${largestFind?.name ?? "ingen"} (${largestFind?.oe ?? 0}).`);
  console.log(`Oseberg-rader: ${oseberg.length}. Holdt utenfor: ${built.heldOut.map((row) => row.name).join("; ")}.`);

  const next: DiscoveryFile = {
    fetchedAt: new Date().toISOString(),
    source,
    reservesAsOf: built.reservesAsOf,
    count: built.discoveries.length,
    discoveries: built.discoveries,
    sizes: built.sizes,
    heldOut: built.heldOut,
  };

  const previous = readPrevious();
  if (previous && bodyOf(previous) === bodyOf(next)) {
    console.log("Ingen endring i funnene. Filen ble ikke oppdatert.");
    return;
  }

  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  console.log(`${next.count} funn skrevet til public/data/discoveries.json (${source}).`);
}
