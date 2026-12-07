import type { Well } from "./wells";
import { RESULT_GROUPS, resultOf, type ResultId } from "./results";

export interface OperatorCount {
  name: string;
  count: number;
}

export interface YearPoint {
  year: number;
  olje: number;
  gass: number;
  "olje-gass": number;
  spor: number;
  torr: number;
  ukjent: number;
}

export function summarize(
  wells: Well[],
  nameOf: (well: Well) => string = (well) => well.operator,
) {
  let discoveries = 0;
  let wellbores = 0;
  const operators = new Map<string, number>();

  for (const well of wells) {
    if (well.discovery) discoveries += 1;
    wellbores += well.tracks.length;
    const name = nameOf(well);
    operators.set(name, (operators.get(name) ?? 0) + 1);
  }

  let top: OperatorCount | null = null;
  for (const [name, count] of operators) {
    if (
      !top ||
      count > top.count ||
      (count === top.count && name.localeCompare(top.name, "nb") < 0)
    ) {
      top = { name, count };
    }
  }

  return {
    total: wells.length,
    wellbores,
    discoveries,
    rate: wells.length === 0 ? 0 : discoveries / wells.length,
    top,
  };
}

export function countByResult(wells: Well[]): Record<ResultId, number> {
  const counts: Record<ResultId, number> = {
    olje: 0,
    gass: 0,
    "olje-gass": 0,
    spor: 0,
    torr: 0,
    ukjent: 0,
  };
  for (const well of wells) counts[resultOf(well.content)] += 1;
  return counts;
}

/** Ett punkt per år i slider-intervallet, også år uten boring. */
export function wellsPerYear(wells: Well[], from: number, to: number): YearPoint[] {
  const rows = new Map<number, YearPoint>();
  for (let year = from; year <= to; year += 1) {
    rows.set(year, {
      year,
      olje: 0,
      gass: 0,
      "olje-gass": 0,
      spor: 0,
      torr: 0,
      ukjent: 0,
    });
  }

  for (const well of wells) {
    const row = rows.get(well.year);
    if (!row) continue;
    row[resultOf(well.content)] += 1;
  }

  return [...rows.values()];
}

export function topOperators(
  wells: Well[],
  limit = 10,
  nameOf: (well: Well) => string = (well) => well.operator,
): OperatorCount[] {
  const counts = new Map<string, number>();
  for (const well of wells) {
    const name = nameOf(well);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "nb"))
    .slice(0, limit);
}

export const stackedResultOrder = RESULT_GROUPS;
