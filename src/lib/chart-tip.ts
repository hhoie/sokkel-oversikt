import { formatPercent } from "./format.ts";

/** Like mange felt som infoboksen viser før resten samles som Andre felt. */
export const MOBILE_FIELD_LIMIT = 5;

export interface TipField {
  key: string;
  name: string;
  value: number;
}

/**
 * Alle felt med produksjon det året, størst først.
 * Serien Andre felt er splittet i enkeltfelt, så et felt kan ligge i topp fem
 * ett år selv om det er samlet i grafen for perioden.
 */
export function fieldsInYear(
  series: readonly { key: string; name: string }[],
  values: Readonly<Record<string, number>>,
  others: readonly { id: number; name: string; value: number }[],
): TipField[] {
  const rows: TipField[] = [];
  for (const item of series) {
    if (item.key === "other") continue;
    const value = values[item.key] ?? 0;
    if (value > 0) rows.push({ key: item.key, name: item.name, value });
  }
  for (const field of others) {
    if (field.value > 0) rows.push({ key: String(field.id), name: field.name, value: field.value });
  }
  rows.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "nb"));
  return rows;
}

/** De største feltene, og resten samlet. */
export function mobileYearRows(
  fields: readonly TipField[],
  limit = MOBILE_FIELD_LIMIT,
): { shown: TipField[]; rest: TipField[]; restSum: number; total: number } {
  const shown = fields.slice(0, limit);
  const rest = fields.slice(limit);
  const restSum = rest.reduce((sum, field) => sum + field.value, 0);
  const total = shown.reduce((sum, field) => sum + field.value, 0) + restSum;
  return { shown, rest, restSum, total };
}

/** «2002 · mill Sm³ o.e.» */
export function tipHeading(year: number | string, unit: string): string {
  return `${year} · ${unit}`;
}

/** «47,5 · 18,4 %». Uten total står bare tallet. */
export function tipAmount(
  value: number,
  total: number,
  formatValue: (value: number) => string,
): string {
  const number = formatValue(value);
  if (!(total > 0)) return number;
  return `${number} · ${formatPercent(value / total)}`;
}

/** Årstall fra grafens klikk. Ugyldig treff gir null, så boksen ikke toggler i blinde. */
export function yearFromLabel(label: string | number | undefined | null): number | null {
  if (typeof label === "number") return Number.isFinite(label) ? label : null;
  if (typeof label !== "string" || label.trim() === "") return null;
  const year = Number(label);
  return Number.isFinite(year) ? year : null;
}
