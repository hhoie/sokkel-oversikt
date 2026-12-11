/**
 * Henter produksjon og skriver public/data/production.json.
 *
 * Lag og felt er slått opp i Metadata/FeatureServer:
 *   7300 profiles                    – historisk netto produksjon, år og måned
 *   7100 field                       – navn, status, havområde, operatør
 *   7101 field_activity_status_hst   – hele statushistorikken, også ny oppstart
 *   7113 field_reserves              – opprinnelig og gjenværende o.e., fldVersion 2025
 *
 * Årsrader og månedsrader summeres ikke sammen. Måneder brukes bare for
 * det ufullstendige året. Nullrader etter siste år med produksjon tas ikke med.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildProduction,
  monthName,
  productionGaps,
  productionKpis,
  reserveBars,
  type RawField,
  type RawProfile,
  type RawReserve,
  type RawStatus,
} from "../src/lib/production.ts";
import type { ProductionFile } from "../src/types.ts";

const DATA = "https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer";

function tableUrl(name: string): string {
  return `https://factpages.sodir.no/public?/Factpages/external/tableview/${name}&rs:Command=Render&rc:Toolbar=false&rc:Parameters=f&IpAddress=not_used&CultureCode=en&rs:Format=CSV&Top100=false`;
}

const MIN_FIELDS = 120;
const MIN_PRODUCING = 100;
const MIN_YEAR_ROWS = 1500;
const MIN_RESERVES = 80;
const MIN_STATUSES = 200;

const PAGE_SIZE = 2000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "public", "data", "production.json");

interface ApiFeature {
  attributes: Record<string, string | number | null>;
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

function isoDate(value: string | number | null | undefined): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
  }
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const dotted = text.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (dotted) return `${dotted[3]}-${dotted[2]}-${dotted[1]}`;
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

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

async function queryLayer(layer: number, params: Record<string, string>): Promise<ApiFeature[]> {
  const features: ApiFeature[] = [];
  let offset = 0;

  for (let page = 0; page < 40; page += 1) {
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

const PROFILE_FIELDS = [
  "prfNpdidInformationCarrier",
  "prfInformationCarrier",
  "prfYear",
  "prfMonth",
  "prfPeriod",
  "prfPrdOilNetMillSm3",
  "prfPrdGasNetBillSm3",
  "prfPrdNGLNetMillSm3",
  "prfPrdCondensateNetMillSm3",
  "prfPrdOeNetMillSm3",
].join(",");

function profileFrom(attrs: Record<string, string | number | null | undefined>): RawProfile | null {
  const fieldId = idOf(attrs.prfNpdidInformationCarrier);
  const yearNumber = finite(attrs.prfYear);
  const period = blankToNull(attrs.prfPeriod)?.toLowerCase();
  if (fieldId == null || yearNumber == null) return null;
  if (period !== "year" && period !== "month") return null;
  return {
    fieldId,
    name: blankToNull(attrs.prfInformationCarrier) ?? "",
    year: yearNumber,
    month: finite(attrs.prfMonth) ?? 0,
    period,
    oil: amount(attrs.prfPrdOilNetMillSm3),
    gas: amount(attrs.prfPrdGasNetBillSm3),
    ngl: amount(attrs.prfPrdNGLNetMillSm3),
    condensate: amount(attrs.prfPrdCondensateNetMillSm3),
    oe: amount(attrs.prfPrdOeNetMillSm3),
  };
}

async function fetchProfilesFromApi(nowYear: number): Promise<RawProfile[]> {
  const [years, months] = await Promise.all([
    queryLayer(7300, {
      where: `prfInformationCarrierKind = 'FIELD' AND prfPeriod = 'year' AND prfYear >= 1970 AND prfYear <= ${nowYear}`,
      outFields: PROFILE_FIELDS,
      returnGeometry: "false",
      orderByFields: "prfNpdidInformationCarrier,prfYear",
    }),
    queryLayer(7300, {
      where: `prfInformationCarrierKind = 'FIELD' AND prfPeriod = 'month' AND prfYear >= ${nowYear - 1} AND prfYear <= ${nowYear}`,
      outFields: PROFILE_FIELDS,
      returnGeometry: "false",
      orderByFields: "prfNpdidInformationCarrier,prfYear,prfMonth",
    }),
  ]);
  return [...years, ...months].flatMap((feature) => {
    const row = profileFrom(feature.attributes);
    return row ? [row] : [];
  });
}

async function fetchFieldsFromApi(): Promise<RawField[]> {
  const features = await queryLayer(7100, {
    where: "fldNpdidField > 0",
    outFields: "fldNpdidField,fldName,fldCurrentActivitySatus,fldMainArea,cmpLongName",
    returnGeometry: "false",
    orderByFields: "fldNpdidField",
  });
  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const id = idOf(attrs.fldNpdidField);
    const name = blankToNull(attrs.fldName);
    if (id == null || !name) return [];
    return [
      {
        id,
        name,
        status: blankToNull(attrs.fldCurrentActivitySatus) ?? "",
        area: blankToNull(attrs.fldMainArea) ?? "",
        operator: blankToNull(attrs.cmpLongName) ?? "",
      },
    ];
  });
}

async function fetchStatusesFromApi(): Promise<RawStatus[]> {
  const features = await queryLayer(7101, {
    where: "fldNpdidField > 0",
    outFields: "fldNpdidField,fldStatus,fldStatusFromDate,fldStatusToDate",
    returnGeometry: "false",
    orderByFields: "fldNpdidField",
  });
  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const fieldId = idOf(attrs.fldNpdidField);
    const status = blankToNull(attrs.fldStatus);
    if (fieldId == null || !status) return [];
    return [
      {
        fieldId,
        status,
        from: isoDate(attrs.fldStatusFromDate),
        to: isoDate(attrs.fldStatusToDate),
      },
    ];
  });
}

async function fetchReservesFromApi(): Promise<RawReserve[]> {
  const features = await queryLayer(7113, {
    where: "fldVersion = 2025",
    outFields: "fldNpdidField,fldRecoverableOE,fldRemainingOE,fldDateOffResEstDisplay",
    returnGeometry: "false",
    orderByFields: "fldNpdidField",
  });
  return features.flatMap((feature) => {
    const attrs = feature.attributes;
    const fieldId = idOf(attrs.fldNpdidField);
    if (fieldId == null) return [];
    return [
      {
        fieldId,
        recoverableOe: amount(attrs.fldRecoverableOE),
        remainingOe: amount(attrs.fldRemainingOE),
        asOf: isoDate(attrs.fldDateOffResEstDisplay),
      },
    ];
  });
}

async function readCsv(name: string): Promise<Record<string, string>[]> {
  const response = await fetch(tableUrl(name));
  if (!response.ok) throw new Error(`CSV ${name} svarte ${response.status}.`);
  return parseCsv(await response.text());
}

async function fetchFromCsv(nowYear: number): Promise<{
  profiles: RawProfile[];
  fields: RawField[];
  statuses: RawStatus[];
  reserves: RawReserve[];
}> {
  const [profileRows, fieldRows, statusRows, reserveRows] = await Promise.all([
    readCsv("profiles"),
    readCsv("field"),
    readCsv("field_activity_status_hst"),
    readCsv("field_reserves"),
  ]);
  if (!profileRows[0] || !("prfPrdOeNetMillSm3" in profileRows[0])) {
    throw new Error("CSV profiles mangler nettofeltet prfPrdOeNetMillSm3.");
  }

  const profiles = profileRows.flatMap((row) => {
    const kind = (row.prfInformationCarrierKind ?? "").toUpperCase();
    const yearNumber = finite(row.prfYear);
    if (kind !== "FIELD" || yearNumber == null || yearNumber < 1970 || yearNumber > nowYear) return [];
    const period = (row.prfPeriod ?? "").toLowerCase();
    if (period === "month" && yearNumber < nowYear - 1) return [];
    const parsed = profileFrom(row);
    return parsed ? [parsed] : [];
  });

  const fields = fieldRows.flatMap((row) => {
    const id = idOf(row.fldNpdidField);
    const name = blankToNull(row.fldName);
    if (id == null || !name) return [];
    return [
      {
        id,
        name,
        status: blankToNull(row.fldCurrentActivitySatus) ?? "",
        area: blankToNull(row.fldMainArea) ?? "",
        operator: blankToNull(row.cmpLongName) ?? "",
      },
    ];
  });

  const statuses = statusRows.flatMap((row) => {
    const fieldId = idOf(row.fldNpdidField);
    const status = blankToNull(row.fldStatus);
    if (fieldId == null || !status) return [];
    return [
      {
        fieldId,
        status,
        from: isoDate(row.fldStatusFromDate),
        to: isoDate(row.fldStatusToDate),
      },
    ];
  });

  const reserves = reserveRows.flatMap((row) => {
    const fieldId = idOf(row.fldNpdidField);
    const version = finite(row.fldVersion);
    if (fieldId == null || version !== 2025) return [];
    return [
      {
        fieldId,
        recoverableOe: amount(row.fldRecoverableOE),
        remainingOe: amount(row.fldRemainingOE),
        asOf: isoDate(row.fldDateOffResEstDisplay),
      },
    ];
  });

  return { profiles, fields, statuses, reserves };
}

function assertComplete(
  fields: RawField[],
  reserves: RawReserve[],
  statuses: RawStatus[],
  profiles: RawProfile[],
  lastCompleteYear: number,
  nowYear: number,
): void {
  const positiveYears = profiles.filter(
    (row) => row.period === "year" && row.year <= lastCompleteYear && row.oe > 0,
  );
  const producing = new Set(positiveYears.map((row) => row.fieldId)).size;
  if (
    fields.length < MIN_FIELDS ||
    reserves.length < MIN_RESERVES ||
    statuses.length < MIN_STATUSES ||
    positiveYears.length < MIN_YEAR_ROWS ||
    producing < MIN_PRODUCING ||
    lastCompleteYear < 2000 ||
    lastCompleteYear > nowYear
  ) {
    throw new Error(
      `Ufullstendig uttrekk (${fields.length} felt, ${positiveYears.length} årsrader, ${producing} felt med produksjon, ${reserves.length} reserveanslag, ${statuses.length} statusrader, siste hele år ${lastCompleteYear}). Avbryter så vi ikke overskriver med en halvfil.`,
    );
  }
}

function readPrevious(): ProductionFile | null {
  try {
    const parsed = JSON.parse(readFileSync(outFile, "utf8")) as Partial<ProductionFile>;
    if (!Array.isArray(parsed.fields)) return null;
    return parsed as ProductionFile;
  } catch {
    return null;
  }
}

function bodyOf(file: Omit<ProductionFile, "fetchedAt">): string {
  return JSON.stringify({
    source: file.source,
    reservesAsOf: file.reservesAsOf,
    lastCompleteYear: file.lastCompleteYear,
    ytdYear: file.ytdYear,
    throughMonth: file.throughMonth,
    fields: file.fields,
  });
}

function logChecks(file: ProductionFile): void {
  const kpis = productionKpis(file, "alle", "oe");
  const bars = reserveBars(file.fields, "alle");
  const ekofisk = bars.find((bar) => bar.name === "Ekofisk");
  const johan = bars.find((bar) => bar.name === "Johan Sverdrup");
  const troll = file.fields.find((field) => field.name === "Troll");
  const trollOe =
    (troll?.years.reduce((sum, year) => sum + year.oe, 0) ?? 0) + (troll?.ytd?.oe ?? 0);
  const month = file.throughMonth == null ? "ukjent måned" : monthName(file.throughMonth);
  console.log(
    `Samlet netto o.e. ${kpis.total.toFixed(1)}. ${file.lastCompleteYear}: ${kpis.completeYear.toFixed(1)}. Hittil ${file.ytdYear ?? "–"} t.o.m. ${month}: ${kpis.ytd.toFixed(1)}.`,
  );
  console.log(
    `Felt i produksjon: ${kpis.producing}. Størst i ${file.lastCompleteYear}: ${kpis.largest?.name ?? "ingen"} (${kpis.largest?.value.toFixed(1) ?? 0}). Troll samlet: ${trollOe.toFixed(1)}.`,
  );
  console.log(
    `Ekofisk ${((ekofisk?.share ?? 0) * 100).toFixed(1)} % (${ekofisk?.produced.toFixed(1) ?? 0} av ${ekofisk?.recoverable.toFixed(1) ?? 0}). Johan Sverdrup ${((johan?.share ?? 0) * 100).toFixed(1)} %.`,
  );
  const restarted = file.fields.filter((field) => productionGaps(field.statusHistory).length > 0);
  console.log(
    restarted.length === 0
      ? "Ingen felt er startet igjen etter nedstengning."
      : `Startet igjen etter nedstengning: ${restarted.map((field) => field.name).join(", ")}.`,
  );
}

export async function writeProduction(): Promise<void> {
  const nowYear = new Date().getFullYear();
  let source: ProductionFile["source"] = "sodir-api";
  let profiles: RawProfile[];
  let fields: RawField[];
  let statuses: RawStatus[];
  let reserves: RawReserve[];

  try {
    console.log("Henter produksjon fra lag 7300, 7100, 7101 og 7113…");
    [profiles, fields, statuses, reserves] = await Promise.all([
      fetchProfilesFromApi(nowYear),
      fetchFieldsFromApi(),
      fetchStatusesFromApi(),
      fetchReservesFromApi(),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`API feilet (${message}). Prøver FactPages-CSV.`);
    source = "factpages-csv";
    const csv = await fetchFromCsv(nowYear);
    profiles = csv.profiles;
    fields = csv.fields;
    statuses = csv.statuses;
    reserves = csv.reserves;
  }

  const built = buildProduction({ profiles, fields, statuses, reserves, nowYear });
  assertComplete(fields, reserves, statuses, profiles, built.lastCompleteYear, nowYear);

  const next: ProductionFile = {
    fetchedAt: new Date().toISOString(),
    source,
    reservesAsOf: built.reservesAsOf,
    lastCompleteYear: built.lastCompleteYear,
    ytdYear: built.ytdYear,
    throughMonth: built.throughMonth,
    fields: built.fields,
  };
  logChecks(next);

  const previous = readPrevious();
  if (previous && bodyOf(previous) === bodyOf(next)) {
    console.log("Ingen endring i produksjonen. Filen ble ikke oppdatert.");
    return;
  }

  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  console.log(`${next.fields.length} felt skrevet til public/data/production.json (${source}).`);
}

const calledDirectly =
  process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;
if (calledDirectly) {
  writeProduction().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
