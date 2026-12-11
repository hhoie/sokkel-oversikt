/**
 * Henter letebrønnbaner og skriver public/data/wellbores.json.
 *
 * Lag og felt er slått opp i Metadata/FeatureServer, ikke gjettet:
 *   tabell 10: lag 5000, TableName = wellbore
 *   tabell 11: attributtene under
 *
 * Vi beholder bare feltene appen viser:
 *   wlbNpdidWellbore, wlbWellboreName, wlbWell, wlbDiskosWellboreType,
 *   wlbEntryYear, wlbDrillingOperator, wlbContent, wlbDiscoveryWellbore,
 *   wlbDiscovery, dscNpdidDiscovery, wlbMainArea, wlbReentry, wlbFactPageUrl,
 *   wlbProductionLicence, prlNpdidProductionLicence
 * wlbDiskosWellboreType trimmes. Geometri hentes i WGS84 med outSR=4326.
 *
 * Filter: wlbWellType = EXPLORATION, borestart fra 1966, og ikke
 * status WILL NEVER BE DRILLED. wlbStatus brukes bare til filteret.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { writeDiscoveries } from "./fetch-discoveries.ts";
import { writeProduction } from "./fetch-production.ts";

/** Samme form som src/types.ts. Skriptet står alene så det kan kjøres med tsx. */
interface Wellbore {
  id: number;
  name: string;
  /** wlbWell. Brønnen denne brønnbanen tilhører. */
  well: string;
  /** wlbDiskosWellboreType, trimmet: initial, sidetrack eller re-entry. */
  track: string;
  year: number;
  operator: string;
  /** wlbProductionLicence, rå verdi som «065» eller «038 D». */
  licence: string | null;
  /** prlNpdidProductionLicence. */
  licenceId: number | null;
  content: string | null;
  discovery: boolean;
  discoveryName: string | null;
  discoveryId: number | null;
  area: string;
  reentry: boolean;
  lng: number | null;
  lat: number | null;
  url: string;
}

interface WellFile {
  fetchedAt: string;
  source: "sodir-api" | "factpages-csv";
  count: number;
  wells: Wellbore[];
}

const LAYER_QUERY =
  "https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer/5000/query";

/** FactPages: Wellbore → Table view → Exploration → All → Export CSV. */
const CSV_URL =
  "https://factpages.sodir.no/public?/Factpages/external/tableview/wellbore_exploration_all&rs:Command=Render&rc:Toolbar=false&rc:Parameters=f&IpAddress=not_used&CultureCode=en&rs:Format=CSV&Top100=false";

const WHERE =
  "wlbWellType = 'EXPLORATION' AND wlbEntryYear >= 1966 AND (wlbStatus IS NULL OR wlbStatus <> 'WILL NEVER BE DRILLED')";

const OUT_FIELDS = [
  "wlbWellboreName",
  "wlbNpdidWellbore",
  "wlbWell",
  "wlbDiskosWellboreType",
  "wlbEntryYear",
  "wlbDrillingOperator",
  "wlbContent",
  "wlbDiscoveryWellbore",
  "wlbDiscovery",
  "dscNpdidDiscovery",
  "wlbMainArea",
  "wlbFactPageUrl",
  "wlbReentry",
  "wlbStatus",
  "wlbProductionLicence",
  "prlNpdidProductionLicence",
].join(",");

/** Tjenesten oppgir MaxRecordCount = 2000, så vi blar side for side. */
const PAGE_SIZE = 2000;
const FIRST_YEAR = 1966;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "public", "data", "wellbores.json");

interface ApiFeature {
  attributes: Record<string, string | number | null>;
  geometry?: { x?: number; y?: number } | null;
}

function blankToNull(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

function roundCoord(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

function factPageUrl(id: number, raw: string | null): string {
  if (raw && raw.startsWith("http")) return raw;
  return `https://factpages.sodir.no/wellbore/pageview/exploration/all/${id}`;
}

function toWell(input: {
  id: number | null;
  name: string | null;
  well: string | null;
  track: string | null;
  year: number | null;
  operator: string | null;
  content: string | null;
  discovery: string | null;
  discoveryName: string | null;
  discoveryId: number | null;
  area: string | null;
  reentry: string | null;
  status: string | null;
  licence: string | null;
  licenceId: number | null;
  lng: number | null;
  lat: number | null;
  url: string | null;
}): Wellbore | null {
  if (input.id == null || !input.name || input.year == null) return null;
  if (input.year < FIRST_YEAR) return null;
  if (input.status === "WILL NEVER BE DRILLED") return null;
  if (!input.operator) return null;

  return {
    id: input.id,
    name: input.name,
    well: input.well?.trim() || input.name,
    track: input.track?.trim() ?? "",
    year: input.year,
    operator: input.operator,
    licence: input.licence,
    licenceId: input.licenceId,
    content: input.content,
    discovery: input.discovery === "YES",
    discoveryName: input.discoveryName,
    discoveryId: input.discoveryId,
    area: input.area ?? "",
    reentry: input.reentry === "YES",
    lng: input.lng == null ? null : roundCoord(input.lng),
    lat: input.lat == null ? null : roundCoord(input.lat),
    url: factPageUrl(input.id, input.url),
  };
}

async function fetchFromApi(): Promise<Wellbore[]> {
  const wells: Wellbore[] = [];
  const seen = new Set<number>();
  let offset = 0;

  for (let page = 0; page < 20; page += 1) {
    const url = new URL(LAYER_QUERY);
    url.searchParams.set("where", WHERE);
    url.searchParams.set("outFields", OUT_FIELDS);
    url.searchParams.set("returnGeometry", "true");
    url.searchParams.set("outSR", "4326");
    url.searchParams.set("orderByFields", "wlbNpdidWellbore");
    url.searchParams.set("resultOffset", String(offset));
    url.searchParams.set("resultRecordCount", String(PAGE_SIZE));
    url.searchParams.set("f", "json");

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`API svarte ${response.status} på side ${page + 1}.`);
    }
    const json = (await response.json()) as {
      error?: { message?: string };
      features?: ApiFeature[];
    };
    if (json.error) {
      throw new Error(json.error.message ?? "API returnerte en feil.");
    }

    const features = json.features ?? [];
    if (features.length === 0) break;

    const firstId = Number(features[0]?.attributes.wlbNpdidWellbore);
    if (seen.has(firstId)) {
      throw new Error("Pagineringen gjentok samme side. Avbryter.");
    }

    for (const feature of features) {
      const attrs = feature.attributes;
      const id = Number(attrs.wlbNpdidWellbore);
      if (!Number.isFinite(id)) continue;
      seen.add(id);
      const well = toWell({
        id,
        name: blankToNull(attrs.wlbWellboreName),
        well: blankToNull(attrs.wlbWell),
        track: blankToNull(attrs.wlbDiskosWellboreType),
        year: attrs.wlbEntryYear == null ? null : Number(attrs.wlbEntryYear),
        operator: blankToNull(attrs.wlbDrillingOperator),
        content: blankToNull(attrs.wlbContent),
        discovery: blankToNull(attrs.wlbDiscoveryWellbore),
        discoveryName: blankToNull(attrs.wlbDiscovery),
        discoveryId: numberOrNull(attrs.dscNpdidDiscovery),
        area: blankToNull(attrs.wlbMainArea),
        reentry: blankToNull(attrs.wlbReentry),
        status: blankToNull(attrs.wlbStatus),
        licence: blankToNull(attrs.wlbProductionLicence),
        licenceId: numberOrNull(attrs.prlNpdidProductionLicence),
        lng: feature.geometry?.x ?? null,
        lat: feature.geometry?.y ?? null,
        url: blankToNull(attrs.wlbFactPageUrl),
      });
      if (well) wells.push(well);
    }

    console.log(`Side ${page + 1}: ${features.length} rader.`);
    offset += features.length;
    if (features.length < PAGE_SIZE) break;
  }

  return wells;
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

function numberOrNull(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function fetchFromCsv(): Promise<Wellbore[]> {
  const response = await fetch(CSV_URL);
  if (!response.ok) throw new Error(`CSV svarte ${response.status}.`);
  const records = parseCsv(await response.text());

  return records.flatMap((record) => {
    const wellType = record.wlbWellType?.toUpperCase();
    if (wellType && wellType !== "EXPLORATION") return [];
    const well = toWell({
      id: numberOrNull(record.wlbNpdidWellbore),
      name: record.wlbWellboreName || null,
      well: record.wlbWell || null,
      track: record.wlbDiskosWellboreType || null,
      year: numberOrNull(record.wlbEntryYear),
      operator: record.wlbDrillingOperator || null,
      content: record.wlbContent || null,
      discovery: record.wlbDiscoveryWellbore || null,
      discoveryName: record.wlbDiscovery || null,
      discoveryId: numberOrNull(record.dscNpdidDiscovery),
      area: record.wlbMainArea || null,
      reentry: record.wlbReentry || null,
      status: record.wlbStatus || null,
      licence: record.wlbProductionLicence || null,
      licenceId: numberOrNull(record.prlNpdidProductionLicence),
      lng: numberOrNull(record.wlbEwDecDeg),
      lat: numberOrNull(record.wlbNsDecDeg),
      url: record.wlbFactPageUrl || null,
    });
    return well ? [well] : [];
  });
}

function sortWells(wells: Wellbore[]): Wellbore[] {
  return [...wells].sort(
    (a, b) => a.year - b.year || a.name.localeCompare(b.name, "nb") || a.id - b.id,
  );
}

function readPrevious(): Wellbore[] | null {
  try {
    const parsed = JSON.parse(readFileSync(outFile, "utf8")) as Partial<WellFile>;
    return Array.isArray(parsed.wells) ? parsed.wells : null;
  } catch {
    return null;
  }
}

async function writeWells(): Promise<void> {
  let source: WellFile["source"] = "sodir-api";
  let wells: Wellbore[];

  try {
    console.log("Henter brønnbaner fra lag wellbore (5000)…");
    wells = await fetchFromApi();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`API feilet (${message}). Prøver FactPages-CSV.`);
    source = "factpages-csv";
    wells = await fetchFromCsv();
  }

  wells = sortWells(wells);
  if (wells.length < 500) {
    throw new Error(
      `Bare ${wells.length} brønnbaner. Avbryter så vi ikke overskriver med et ufullstendig uttrekk.`,
    );
  }

  const previous = readPrevious();
  if (previous && JSON.stringify(previous) === JSON.stringify(wells)) {
    console.log("Ingen endring i brønnbanene. Filen ble ikke oppdatert.");
    return;
  }

  const file: WellFile = {
    fetchedAt: new Date().toISOString(),
    source,
    count: wells.length,
    wells,
  };

  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(file, null, 2)}\n`, "utf8");
  console.log(`${wells.length} brønnbaner skrevet til public/data/wellbores.json (${source}).`);
}

/** Oppdaterer bare tillatelse i eksisterende fil, uten å hente funn og produksjon på nytt. */
async function patchLicences(): Promise<void> {
  const parsed = JSON.parse(readFileSync(outFile, "utf8")) as WellFile;
  if (!Array.isArray(parsed.wells) || parsed.wells.length < 500) {
    throw new Error("wellbores.json mangler brønnbaner. Kjør full henting først.");
  }

  const licences = new Map<number, { licence: string | null; licenceId: number | null }>();
  let offset = 0;
  for (let page = 0; page < 20; page += 1) {
    const url = new URL(LAYER_QUERY);
    url.searchParams.set("where", WHERE);
    url.searchParams.set(
      "outFields",
      "wlbNpdidWellbore,wlbProductionLicence,prlNpdidProductionLicence",
    );
    url.searchParams.set("returnGeometry", "false");
    url.searchParams.set("orderByFields", "wlbNpdidWellbore");
    url.searchParams.set("resultOffset", String(offset));
    url.searchParams.set("resultRecordCount", String(PAGE_SIZE));
    url.searchParams.set("f", "json");

    const response = await fetch(url);
    if (!response.ok) throw new Error(`API svarte ${response.status} på side ${page + 1}.`);
    const json = (await response.json()) as {
      error?: { message?: string };
      features?: ApiFeature[];
    };
    if (json.error) throw new Error(json.error.message ?? "API returnerte en feil.");
    const features = json.features ?? [];
    if (features.length === 0) break;
    for (const feature of features) {
      const id = Number(feature.attributes.wlbNpdidWellbore);
      if (!Number.isFinite(id)) continue;
      licences.set(id, {
        licence: blankToNull(feature.attributes.wlbProductionLicence),
        licenceId: numberOrNull(feature.attributes.prlNpdidProductionLicence),
      });
    }
    console.log(`Tillatelser, side ${page + 1}: ${features.length} rader.`);
    offset += features.length;
    if (features.length < PAGE_SIZE) break;
  }

  if (licences.size < 500) {
    throw new Error(`Bare ${licences.size} tillatelser. Avbryter så filen ikke blir tømt.`);
  }

  let matched = 0;
  for (const well of parsed.wells) {
    const found = licences.get(well.id);
    well.licence = found?.licence ?? null;
    well.licenceId = found?.licenceId ?? null;
    if (found) matched += 1;
  }

  writeFileSync(outFile, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  console.log(`Tillatelse satt på ${matched} av ${parsed.wells.length} brønnbaner.`);
}

async function main(): Promise<void> {
  const failures: string[] = [];
  try {
    await writeWells();
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  }
  try {
    await writeDiscoveries();
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  }
  try {
    await writeProduction();
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  }
  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
}

const run = process.argv.includes("--licences") ? patchLicences : main;
run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
