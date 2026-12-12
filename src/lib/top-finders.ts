import type { FieldProduction, SizeUnit } from "../types";
import { knownName } from "./discovery-name";
import type { Well } from "./wells";

export type FinderMode = "recoverable" | "produced";

export interface FinderRow {
  place: number;
  wellName: string;
  year: number;
  /** Operatør på brønnbanen da den ble boret. */
  operator: string;
  discovery: string;
  field: string | null;
  /** mill Sm³ o.e. */
  oe: number;
  /** wlbWell, slik brønnkartet velger brønnen. */
  wellId: string;
}

/**
 * Hele feltet krediteres brønnen som fant hovedfunnet.
 * Den regelen ligger allerede i størrelsene: eldste hovedfunn er wellName.
 * Mest produsert er summen av hele års netto, felt for felt.
 * Sleipner Øst, Sleipner Vest og Gungne slås ikke sammen her.
 */
export function topFinders(
  sizes: readonly SizeUnit[],
  wells: readonly Well[],
  fields: readonly FieldProduction[],
  mode: FinderMode,
  limit = 10,
): FinderRow[] {
  const produced = mode === "produced" ? producedByName(fields) : null;
  const tracks = trackIndex(wells);
  const rows = sizes
    .map((row) => toRow(row, tracks, produced))
    .filter((row) => row.oe > 0 && row.wellName !== "");
  rows.sort(
    (a, b) => b.oe - a.oe || a.year - b.year || a.wellName.localeCompare(b.wellName, "nb"),
  );
  return rows.slice(0, limit).map((row, index) => ({ ...row, place: index + 1 }));
}

function trackIndex(wells: readonly Well[]): Map<string, { well: Well; track: Well["tracks"][number] }> {
  const index = new Map<string, { well: Well; track: Well["tracks"][number] }>();
  for (const well of wells) {
    for (const track of well.tracks) {
      if (!index.has(track.name)) index.set(track.name, { well, track });
    }
  }
  return index;
}

function toRow(
  row: SizeUnit,
  tracks: Map<string, { well: Well; track: Well["tracks"][number] }>,
  produced: Map<string, number> | null,
): FinderRow {
  const located = row.wellName ? tracks.get(row.wellName) ?? null : null;
  const main = row.mainNames[0];
  const oe = produced ? (produced.get(fieldKey(row.fieldName ?? "")) ?? 0) : row.oe;
  return {
    place: 0,
    wellName: row.wellName,
    year: row.year,
    operator: located?.track.operator || row.operator,
    discovery: knownName(main) ?? main ?? row.wellName,
    field: row.kind === "felt" ? row.fieldName || row.name : null,
    oe: Math.round(oe * 1000) / 1000,
    wellId: located?.well.name ?? row.wellName,
  };
}

function fieldKey(name: string): string {
  return name.trim().toLocaleLowerCase("nb");
}

function producedByName(fields: readonly FieldProduction[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const field of fields) {
    const key = fieldKey(field.name);
    if (!key) continue;
    const total = field.years.reduce((sum, year) => sum + year.oe, 0);
    sums.set(key, (sums.get(key) ?? 0) + total);
  }
  return sums;
}
