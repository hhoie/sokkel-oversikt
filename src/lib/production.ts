/**
 * Bygger produksjonsseriene til Produksjon-fanen.
 *
 * Historikken er årsrader fra lag 7300, bare felt og bare netto.
 * Månedsrader brukes bare til det ufullstendige året, og summeres.
 * Årsrader og månedsrader legges aldri sammen.
 * Prognoser finnes ikke i laget. Gjenværende kommer fra lag 7113, versjon 2025.
 */
import type { AreaId } from "./areas.ts";
import { formatShortDate } from "./format.ts";
import type {
  FieldProduction,
  FieldStatusPeriod,
  ProductionFile,
  ProductionStatus,
  ProductionVolume,
} from "../types.ts";

export type Product = "oil" | "gas" | "oe";

export const PRODUCTS: { id: Product; label: string; unit: string }[] = [
  { id: "oil", label: "Olje", unit: "mill Sm³" },
  { id: "gas", label: "Gass", unit: "mrd Sm³" },
  { id: "oe", label: "Totalt o.e.", unit: "mill Sm³ o.e." },
];

/**
 * Faste farger per felt. De seks første er Okabe–Ito.
 * De fire siste er Paul Tol, så ti felt kan skilles i samme flate.
 */
export const FIELD_PALETTE = [
  "#0072B2",
  "#E69F00",
  "#009E73",
  "#D55E00",
  "#CC79A7",
  "#56B4E9",
  "#882255",
  "#44AA99",
  "#117733",
  "#332288",
] as const;

export const OTHER_FIELDS_COLOR = "#6E6E6E";

export const AREA_COLORS: Record<string, string> = {
  "NORTH SEA": "#0072B2",
  "NORWEGIAN SEA": "#009E73",
  "BARENTS SEA": "#E69F00",
};

const MONTH_NAMES = [
  "januar",
  "februar",
  "mars",
  "april",
  "mai",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "desember",
] as const;

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? "";
}

/** «t.o.m. september 2026» fra siste måned med produksjon. */
export function throughMonthText(year: number | null, month: number | null): string | null {
  if (year == null || month == null) return null;
  const name = monthName(month);
  if (!name) return null;
  return `t.o.m. ${name} ${year}`;
}

export function productUnit(product: Product): string {
  return PRODUCTS.find((item) => item.id === product)?.unit ?? "mill Sm³ o.e.";
}

export function statusLabel(status: ProductionStatus): string {
  if (status === "producing") return "I produksjon";
  if (status === "shut-down") return "Nedstengt";
  return "Godkjent for produksjon";
}

export interface RawProfile {
  fieldId: number;
  name: string;
  year: number;
  month: number;
  period: "year" | "month";
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
}

export interface RawField {
  id: number;
  name: string;
  status: string;
  area: string;
  operator: string;
}

export interface RawStatus {
  fieldId: number;
  status: string;
  from: string | null;
  to: string | null;
}

export interface RawReserve {
  fieldId: number;
  recoverableOe: number;
  remainingOe: number;
  asOf: string | null;
}

export interface BuiltProduction {
  reservesAsOf: string;
  lastCompleteYear: number;
  ytdYear: number | null;
  throughMonth: number | null;
  fields: FieldProduction[];
}

/** JOHAN SVERDRUP blir Johan Sverdrup. ÅSGARD blir Åsgard. */
export function displayFieldName(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase("nb")
    .replace(/\p{L}+/gu, (word) => word.charAt(0).toLocaleUpperCase("nb") + word.slice(1));
}

/** fldMainArea er «North sea». Appen bruker samme koder som brønnene. */
export function normalizeArea(raw: string | null): string {
  const key = (raw ?? "").trim().toLocaleLowerCase("nb").replace(/\s+/g, " ");
  if (key === "north sea") return "NORTH SEA";
  if (key === "norwegian sea") return "NORWEGIAN SEA";
  if (key === "barents sea") return "BARENTS SEA";
  return (raw ?? "").trim().toUpperCase();
}

export function normalizeStatus(raw: string | null): ProductionStatus {
  const key = (raw ?? "").trim().toLocaleLowerCase("nb");
  if (key === "producing") return "producing";
  if (key === "shut down") return "shut-down";
  return "approved";
}

function roundVolume(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function hasVolume(volume: {
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
}): boolean {
  return (
    volume.oil > 0 || volume.gas > 0 || volume.ngl > 0 || volume.condensate > 0 || volume.oe > 0
  );
}

function blankVolume(year: number): ProductionVolume {
  return { year, oil: 0, gas: 0, ngl: 0, condensate: 0, oe: 0 };
}

function addVolume(target: ProductionVolume, row: RawProfile): void {
  target.oil += row.oil;
  target.gas += row.gas;
  target.ngl += row.ngl;
  target.condensate += row.condensate;
  target.oe += row.oe;
}

function finishVolume(volume: ProductionVolume): ProductionVolume {
  return {
    year: volume.year,
    oil: roundVolume(volume.oil),
    gas: roundVolume(volume.gas),
    ngl: roundVolume(volume.ngl),
    condensate: roundVolume(volume.condensate),
    oe: roundVolume(volume.oe),
  };
}

function earliestDate(dates: (string | null)[]): string | null {
  const valid = dates.filter((date): date is string => !!date && /^\d{4}-\d{2}-\d{2}/.test(date));
  valid.sort();
  return valid[0] ?? null;
}

function latestDate(dates: (string | null)[]): string | null {
  const valid = dates.filter((date): date is string => !!date && /^\d{4}-\d{2}-\d{2}/.test(date));
  valid.sort();
  return valid[valid.length - 1] ?? null;
}

function classifyPeriods(
  rows: RawProfile[],
  nowYear: number,
): { lastCompleteYear: number; ytdYear: number | null; throughMonth: number | null } {
  const positiveYears = new Set<number>();
  const months = new Map<number, Set<number>>();

  for (const row of rows) {
    if (row.year > nowYear + 1 || !hasVolume(row)) continue;
    if (row.period === "year") {
      positiveYears.add(row.year);
      continue;
    }
    if (row.month < 1 || row.month > 12) continue;
    const set = months.get(row.year) ?? new Set<number>();
    set.add(row.month);
    months.set(row.year, set);
  }

  const candidates = new Set<number>([...positiveYears, ...months.keys()]);
  const latest = candidates.size > 0 ? Math.max(...candidates) : nowYear - 1;
  const monthSet = months.get(latest) ?? new Set<number>();
  const maxMonth = monthSet.size > 0 ? Math.max(...monthSet) : 0;
  const completeMonths = maxMonth === 12 && monthSet.size === 12;

  if (completeMonths || (maxMonth === 0 && latest < nowYear)) {
    return { lastCompleteYear: latest, ytdYear: null, throughMonth: null };
  }

  const earlier = [...positiveYears].filter((year) => year < latest);
  const lastCompleteYear = earlier.length > 0 ? Math.max(...earlier) : latest - 1;
  if (maxMonth === 0) {
    return { lastCompleteYear, ytdYear: null, throughMonth: null };
  }
  return { lastCompleteYear, ytdYear: latest, throughMonth: maxMonth };
}

export function buildProduction(input: {
  profiles: RawProfile[];
  fields: RawField[];
  statuses: RawStatus[];
  reserves: RawReserve[];
  nowYear: number;
}): BuiltProduction {
  const periods = classifyPeriods(input.profiles, input.nowYear);
  const byId = new Map<number, FieldProduction>();

  for (const field of input.fields) {
    byId.set(field.id, {
      id: field.id,
      name: displayFieldName(field.name),
      status: normalizeStatus(field.status),
      area: normalizeArea(field.area),
      operator: field.operator.trim(),
      start: null,
      shutdown: null,
      statusHistory: [],
      recoverableOe: null,
      remainingOe: null,
      years: [],
      ytd: null,
    });
  }

  const names = new Map<number, string>();
  const yearBuckets = new Map<number, Map<number, ProductionVolume>>();
  const monthBuckets = new Map<number, ProductionVolume>();

  for (const row of input.profiles) {
    if (!names.has(row.fieldId) && row.name.trim()) names.set(row.fieldId, row.name);
    if (row.period === "year") {
      if (row.year > periods.lastCompleteYear || !hasVolume(row)) continue;
      const years = yearBuckets.get(row.fieldId) ?? new Map<number, ProductionVolume>();
      const bucket = years.get(row.year) ?? blankVolume(row.year);
      addVolume(bucket, row);
      years.set(row.year, bucket);
      yearBuckets.set(row.fieldId, years);
      continue;
    }
    if (periods.ytdYear == null || row.year !== periods.ytdYear) continue;
    if (row.month < 1 || row.month > 12 || !hasVolume(row)) continue;
    const bucket = monthBuckets.get(row.fieldId) ?? blankVolume(periods.ytdYear);
    addVolume(bucket, row);
    monthBuckets.set(row.fieldId, bucket);
  }

  for (const [fieldId, years] of yearBuckets) {
    const field = ensureField(byId, fieldId, names);
    field.years = [...years.values()].map(finishVolume).sort((a, b) => a.year - b.year);
  }
  for (const [fieldId, volume] of monthBuckets) {
    const finished = finishVolume(volume);
    if (!hasVolume(finished)) continue;
    ensureField(byId, fieldId, names).ytd = finished;
  }

  const statusByField = new Map<number, RawStatus[]>();
  for (const row of input.statuses) {
    const list = statusByField.get(row.fieldId) ?? [];
    list.push(row);
    statusByField.set(row.fieldId, list);
  }

  for (const field of byId.values()) {
    const history = statusByField.get(field.id) ?? [];
    field.statusHistory = history
      .map((row) => ({
        status: normalizeStatus(row.status),
        from: row.from,
        to: row.to,
      }))
      .sort((a, b) => (a.from ?? "9999").localeCompare(b.from ?? "9999"));
    const producingFrom = earliestDate(
      history
        .filter((row) => normalizeStatus(row.status) === "producing")
        .map((row) => row.from),
    );
    const firstYear = field.years[0]?.year ?? field.ytd?.year ?? null;
    field.start = producingFrom ?? (firstYear == null ? null : `${firstYear}-01-01`);
    if (field.status === "shut-down") {
      field.shutdown = latestDate(
        history
          .filter((row) => normalizeStatus(row.status) === "shut-down")
          .map((row) => row.from),
      );
    }
  }

  let reservesAsOf = "";
  for (const reserve of input.reserves) {
    const field = byId.get(reserve.fieldId);
    if (!field) continue;
    field.recoverableOe = roundVolume(reserve.recoverableOe);
    field.remainingOe = roundVolume(reserve.remainingOe);
    if (reserve.asOf && reserve.asOf > reservesAsOf) reservesAsOf = reserve.asOf;
  }

  const fields = [...byId.values()].sort(
    (a, b) => a.name.localeCompare(b.name, "nb") || a.id - b.id,
  );

  return { ...periods, reservesAsOf, fields };
}

function ensureField(
  byId: Map<number, FieldProduction>,
  fieldId: number,
  names: Map<number, string>,
): FieldProduction {
  const existing = byId.get(fieldId);
  if (existing) return existing;
  const created: FieldProduction = {
    id: fieldId,
    name: displayFieldName(names.get(fieldId) ?? String(fieldId)),
    status: "approved",
    area: "",
    operator: "",
    start: null,
    shutdown: null,
    statusHistory: [],
    recoverableOe: null,
    remainingOe: null,
    years: [],
    ytd: null,
  };
  byId.set(fieldId, created);
  return created;
}

export function productValue(
  volume: { oil: number; gas: number; oe: number },
  product: Product,
): number {
  if (product === "oil") return volume.oil;
  if (product === "gas") return volume.gas;
  return volume.oe;
}

function inArea(area: string, selected: AreaId): boolean {
  return selected === "alle" || area === selected;
}

function producedToDate(field: FieldProduction, product: Product): number {
  const yearly = field.years.reduce((sum, year) => sum + productValue(year, product), 0);
  return yearly + (field.ytd ? productValue(field.ytd, product) : 0);
}

/** Farge etter samlet o.e., så samme felt beholder fargen når perioden endres. */
export function fieldColors(fields: FieldProduction[]): Map<number, string> {
  const ranked = [...fields].sort(
    (a, b) => producedToDate(b, "oe") - producedToDate(a, "oe") || a.id - b.id,
  );
  const map = new Map<number, string>();
  ranked.forEach((field, index) => {
    map.set(field.id, FIELD_PALETTE[index] ?? FIELD_PALETTE[index % FIELD_PALETTE.length]);
  });
  return map;
}

export interface StackSeries {
  key: string;
  name: string;
  color: string;
}

/** Ett felt i Andre felt, enten for ett år eller summert for perioden. */
export interface StackFieldAmount {
  id: number;
  name: string;
  value: number;
}

export interface StackPoint {
  year: number;
  total: number;
  values: Record<string, number>;
  /** Felt som ligger i Andre felt dette året, størst først. */
  others: StackFieldAmount[];
}

export function stackedYears(
  fields: FieldProduction[],
  lastCompleteYear: number,
  selection: { area: AreaId; product: Product; from: number; to: number },
  colors: Map<number, string>,
): { series: StackSeries[]; points: StackPoint[]; others: StackFieldAmount[] } {
  const from = selection.from;
  const to = Math.min(selection.to, lastCompleteYear);
  if (from > to) return { series: [], points: [], others: [] };

  const chosen = fields.filter((field) => inArea(field.area, selection.area));
  const totals = chosen
    .map((field) => ({
      field,
      total: field.years.reduce((sum, year) => {
        if (year.year < from || year.year > to) return sum;
        return sum + productValue(year, selection.product);
      }, 0),
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || a.field.name.localeCompare(b.field.name, "nb"));

  const leaders = totals.slice(0, 10);
  const rest = new Set(totals.slice(10).map((row) => row.field.id));
  const leaderIds = leaders.map((row) => row.field.id);
  const assigned = distinctColors(leaderIds, colors);
  const series: StackSeries[] = leaders.map((row) => ({
    key: `f${row.field.id}`,
    name: row.field.name,
    color: assigned.get(row.field.id) ?? OTHER_FIELDS_COLOR,
  }));
  if (rest.size > 0) {
    series.push({ key: "other", name: "Andre felt", color: OTHER_FIELDS_COLOR });
  }
  const others: StackFieldAmount[] = totals.slice(10).map((row) => ({
    id: row.field.id,
    name: row.field.name,
    value: row.total,
  }));

  const points: StackPoint[] = [];
  for (let year = from; year <= to; year += 1) {
    const values: Record<string, number> = {};
    const yearOthers: StackFieldAmount[] = [];
    for (const item of series) values[item.key] = 0;
    for (const row of totals) {
      const volume = row.field.years.find((item) => item.year === year);
      const amount = volume ? productValue(volume, selection.product) : 0;
      if (amount === 0) continue;
      const key = rest.has(row.field.id) ? "other" : `f${row.field.id}`;
      values[key] = (values[key] ?? 0) + amount;
      if (key === "other") {
        yearOthers.push({ id: row.field.id, name: row.field.name, value: amount });
      }
    }
    yearOthers.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "nb"));
    const total = Object.values(values).reduce((sum, value) => sum + value, 0);
    points.push({ year, total, values, others: yearOthers });
  }

  return { series, points, others };
}

/** De ti største beholder fargen sin. Et nytt felt i topp 10 får en ledig farge. */
function distinctColors(ids: number[], preferred: Map<number, string>): Map<number, string> {
  const rank = new Map<number, number>();
  let index = 0;
  for (const id of preferred.keys()) rank.set(id, index++);
  const ordered = [...ids].sort((a, b) => (rank.get(a) ?? 9999) - (rank.get(b) ?? 9999) || a - b);
  const used = new Set<string>();
  const assigned = new Map<number, string>();
  for (const id of ordered) {
    const want = preferred.get(id);
    if (want && !used.has(want)) {
      assigned.set(id, want);
      used.add(want);
    }
  }
  for (const id of ordered) {
    if (assigned.has(id)) continue;
    const free = FIELD_PALETTE.find((color) => !used.has(color)) ?? OTHER_FIELDS_COLOR;
    assigned.set(id, free);
    used.add(free);
  }
  return assigned;
}

export interface ReserveBar {
  id: number;
  name: string;
  /** Netto o.e. til og med siste hele år, samme dato som gjenværende. */
  produced: number;
  remaining: number;
  recoverable: number;
  /** Produsert til siste hele år delt på opprinnelig utvinnbart. */
  share: number;
  /** Mørk del. Produsert, avgrenset til stolpelengden. */
  producedLength: number;
  /** Lys del. Resten av stolpen, som alltid er opprinnelig utvinnbart. */
  remainingLength: number;
  /** Sleipner Øst, Sleipner Vest og Gungne vist som én stolpe. */
  combined: boolean;
  /** Produsert + gjenværende avviker mer enn 5 % fra opprinnelig utvinnbart. */
  deviation: boolean;
}

/**
 * Gass fra Sleipner Vest og Gungne prosesseres på Sleipner A.
 * Salgbar produksjon er ført på Sleipner Øst, så de tre bare stemmer samlet.
 */
const SLEIPNER_RESERVE_FIELDS = new Set(["Sleipner Øst", "Sleipner Vest", "Gungne"]);
const RESERVE_DEVIATION = 0.05;

export function reserveBars(fields: FieldProduction[], area: AreaId): ReserveBar[] {
  const chosen = fields.filter((field) => inArea(field.area, area));
  const members = chosen.filter((field) => SLEIPNER_RESERVE_FIELDS.has(field.name));
  const grouped = sleipnerReserveBar(members);
  const hidden = grouped ? new Set(members.map((field) => field.id)) : new Set<number>();
  const bars = chosen
    .filter(
      (field) => !hidden.has(field.id) && field.recoverableOe != null && field.recoverableOe > 0,
    )
    .map((field) =>
      toReserveBar(
        field.id,
        field.name,
        producedOe(field),
        Math.max(field.remainingOe ?? 0, 0),
        field.recoverableOe ?? 0,
        false,
      ),
    );
  if (grouped) bars.push(grouped);
  return bars
    .sort((a, b) => b.recoverable - a.recoverable || a.name.localeCompare(b.name, "nb"))
    .slice(0, 15);
}

function producedOe(field: FieldProduction): number {
  return field.years.reduce((sum, year) => sum + year.oe, 0);
}

function sleipnerReserveBar(members: FieldProduction[]): ReserveBar | null {
  const names = new Set(members.map((field) => field.name));
  const complete = [...SLEIPNER_RESERVE_FIELDS].every((name) => names.has(name));
  if (!complete) return null;
  const recoverable = members.reduce((sum, field) => sum + (field.recoverableOe ?? 0), 0);
  if (recoverable <= 0) return null;
  const produced = members.reduce((sum, field) => sum + producedOe(field), 0);
  const remaining = members.reduce((sum, field) => sum + Math.max(field.remainingOe ?? 0, 0), 0);
  return toReserveBar(
    Math.min(...members.map((field) => field.id)),
    "Sleipner-området (Øst, Vest og Gungne)",
    produced,
    remaining,
    recoverable,
    true,
  );
}

function toReserveBar(
  id: number,
  name: string,
  produced: number,
  remaining: number,
  recoverable: number,
  combined: boolean,
): ReserveBar {
  const producedLength = Math.min(Math.max(produced, 0), recoverable);
  const gap = recoverable > 0 ? Math.abs(produced + remaining - recoverable) / recoverable : 0;
  return {
    id,
    name,
    produced,
    remaining,
    recoverable,
    share: recoverable > 0 ? produced / recoverable : 0,
    producedLength,
    remainingLength: recoverable - producedLength,
    combined,
    deviation: gap > RESERVE_DEVIATION,
  };
}

/** Første år med volum, når det året er slutt før statusdatoen for produksjonsstart. */
export function earlyProductionYear(field: FieldProduction): number | null {
  if (!field.start) return null;
  const first = field.years[0]?.year ?? field.ytd?.year ?? null;
  const statusYear = Number(field.start.slice(0, 4));
  if (first == null || !Number.isFinite(statusYear) || first >= statusYear) return null;
  return first;
}

export interface LifetimeGap {
  /** Første dag feltet var stengt, YYYY-MM-DD. */
  from: string;
  /** Siste dag før produksjonen startet igjen, YYYY-MM-DD. */
  to: string;
}

export interface LifetimeRow {
  id: number;
  name: string;
  area: string;
  start: string;
  end: string;
  shutDown: boolean;
  /** Hull mellom to produksjonsperioder. Tom når feltet ikke er startet igjen. */
  gaps: LifetimeGap[];
}

/** Nedstengning som senere er fulgt av en ny produksjonsperiode. Godkjent tid imellom hører med i hullet. */
export function productionGaps(history: readonly FieldStatusPeriod[] | undefined): LifetimeGap[] {
  const rows = (history ?? [])
    .filter((row): row is FieldStatusPeriod & { from: string } => !!row.from && /^\d{4}-\d{2}-\d{2}/.test(row.from))
    .slice()
    .sort((a, b) => a.from.localeCompare(b.from));
  const producing = rows.filter((row) => row.status === "producing");
  const gaps: LifetimeGap[] = [];
  for (let index = 0; index < producing.length - 1; index += 1) {
    const previous = producing[index];
    const next = producing[index + 1];
    if (!previous || !next || next.from <= previous.from) continue;
    const shutdowns = rows.filter(
      (row) =>
        row.status === "shut-down" && row.from >= previous.from && row.from < next.from,
    );
    const firstShutdown = shutdowns[0]?.from;
    if (!firstShutdown) continue;
    const to = shiftIsoDate(next.from, -1);
    if (to < firstShutdown) continue;
    gaps.push({ from: firstShutdown, to });
  }
  return gaps;
}

export function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shutdownGapLabel(gap: LifetimeGap): string {
  return `Nedstengt ${formatShortDate(gap.from)}–${formatShortDate(gap.to)}`;
}

export function lifetimeRows(
  fields: FieldProduction[],
  area: AreaId,
  from: number,
  to: number,
  today: string,
): LifetimeRow[] {
  return fields
    .flatMap((field) => {
      if (!inArea(field.area, area) || !field.start) return [];
      const end = field.shutdown ?? today;
      const startYear = Number(field.start.slice(0, 4));
      const endYear = Number(end.slice(0, 4));
      if (endYear < from || startYear > to) return [];
      return [
        {
          id: field.id,
          name: field.name,
          area: field.area,
          start: field.start,
          end,
          shutDown: field.shutdown != null,
          gaps: productionGaps(field.statusHistory),
        },
      ];
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, "nb"));
}

export function yearFraction(isoDate: string): number {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7)) || 1;
  const day = Number(isoDate.slice(8, 10)) || 1;
  if (!Number.isFinite(year)) return 0;
  return year + (month - 1 + (day - 1) / 31) / 12;
}

export interface ShelfPoint {
  year: number;
  oil: number;
  gas: number;
}

export function shelfSeries(
  fields: FieldProduction[],
  area: AreaId,
  from: number,
  to: number,
  lastCompleteYear: number,
): ShelfPoint[] {
  const end = Math.min(to, lastCompleteYear);
  if (from > end) return [];
  const chosen = fields.filter((field) => inArea(field.area, area));
  const points: ShelfPoint[] = [];
  for (let year = from; year <= end; year += 1) {
    let oil = 0;
    let gas = 0;
    for (const field of chosen) {
      const volume = field.years.find((item) => item.year === year);
      if (!volume) continue;
      oil += volume.oil;
      gas += volume.gas;
    }
    points.push({ year, oil, gas });
  }
  return points;
}

export interface ShareSlice {
  id: number;
  name: string;
  value: number;
  share: number;
}

export function productionShares(
  fields: FieldProduction[],
  area: AreaId,
  product: Product,
): ShareSlice[] {
  const rows = fields
    .filter((field) => inArea(field.area, area))
    .map((field) => ({ id: field.id, name: field.name, value: producedToDate(field, product) }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "nb"));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return rows.map((row) => ({ ...row, share: total === 0 ? 0 : row.value / total }));
}

export interface ProductionKpis {
  total: number;
  completeYear: number;
  ytd: number;
  producing: number;
  largest: { name: string; value: number } | null;
  /** Gass delt på o.e. i siste hele år. Uavhengig av olje/gass/o.e.-velgeren. */
  gasShare: number | null;
}

export function productionKpis(
  file: Pick<ProductionFile, "fields" | "lastCompleteYear">,
  area: AreaId,
  product: Product,
): ProductionKpis {
  const chosen = file.fields.filter((field) => inArea(field.area, area));
  let total = 0;
  let completeYear = 0;
  let ytd = 0;
  let yearGas = 0;
  let yearOe = 0;
  let largest: { name: string; value: number } | null = null;
  for (const field of chosen) {
    total += producedToDate(field, product);
    const year = field.years.find((item) => item.year === file.lastCompleteYear);
    const yearValue = year ? productValue(year, product) : 0;
    completeYear += yearValue;
    if (year) {
      yearGas += year.gas;
      yearOe += year.oe;
    }
    if (field.ytd) ytd += productValue(field.ytd, product);
    if (yearValue > 0 && (largest == null || yearValue > largest.value)) {
      largest = { name: field.name, value: yearValue };
    }
  }
  const producing = chosen.filter((field) => field.status === "producing").length;
  return {
    total,
    completeYear,
    ytd,
    producing,
    largest,
    gasShare: yearOe > 0 ? yearGas / yearOe : null,
  };
}

export function fieldsInSelection(
  fields: FieldProduction[],
  area: AreaId,
  product: Product,
  from: number,
  to: number,
): number {
  return fields.filter((field) => {
    if (!inArea(field.area, area)) return false;
    return field.years.some(
      (year) => year.year >= from && year.year <= to && productValue(year, product) > 0,
    );
  }).length;
}

export function fieldCurve(field: FieldProduction, product: Product): { year: number; value: number }[] {
  if (field.years.length === 0) return [];
  const first = field.years[0].year;
  const last = field.years[field.years.length - 1].year;
  const byYear = new Map(field.years.map((year) => [year.year, productValue(year, product)]));
  const points: { year: number; value: number }[] = [];
  for (let year = first; year <= last; year += 1) {
    points.push({ year, value: byYear.get(year) ?? 0 });
  }
  return points;
}
