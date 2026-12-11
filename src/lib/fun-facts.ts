/**
 * Gjør et volum i mill Sm³ o.e. om til tre mål som kan regnes ut
 * fra volumet selv og siste hele års produksjon.
 */
import type { ProductionFile } from "../types.ts";

/** 1 mill Sm³ = 1 000 000 Sm³. */
const SM3_PER_MILL = 1_000_000;

export interface ShelfYear {
  /** Sum o.e. i siste hele år, mill Sm³. */
  oeMill: number;
}

/** Sum o.e. i siste hele år, mill Sm³. Årsradene er allerede netto. */
export function shelfProductionOeMill(
  file: Pick<ProductionFile, "fields" | "lastCompleteYear">,
): number {
  let sum = 0;
  for (const field of file.fields) {
    const row = field.years.find((item) => item.year === file.lastCompleteYear);
    if (row) sum += row.oe;
  }
  return sum;
}

/** Tre setninger, eller null når volumet mangler. Produksjonslinjen krever shelf. */
export function volumeFacts(input: {
  name: string;
  /** mill Sm³ o.e. */
  millSm3Oe: number;
  shelf: ShelfYear | null;
}): string[] | null {
  const mill = input.millSm3Oe;
  if (!(mill > 0)) return null;

  const cubicMeters = mill * SM3_PER_MILL;
  const lines = [cubeCountSentence(input.name, mill), stackedCubeSentence(cubicMeters)];
  const annual = input.shelf?.oeMill ?? 0;
  if (annual > 0) {
    lines.push(
      `Det tilsvarer ${yearText(mill / annual)} med all produksjon på norsk sokkel i dag.`,
    );
  }
  return lines;
}

function cubeCountSentence(name: string, mill: number): string {
  const intro = "Én Sm³ er en kube på 1 × 1 × 1 meter.";
  return `${intro} ${name} tilsvarer ${formatMillion(mill)} slike.`;
}

function stackedCubeSentence(cubicMeters: number): string {
  const side = Math.cbrt(cubicMeters);
  const length = side >= 1_000 ? formatKm(side / 1_000) : formatMeters(side);
  return `Stablet sammen blir det en kube på ${length} i hver retning.`;
}

function yearText(years: number): string {
  if (!(years >= 1)) return "under ett år";
  if (years >= 19.5) {
    const rounded = years >= 100 ? sigFigs(years, 2) : Math.round(years);
    return `rundt ${formatNb(rounded)} år`;
  }
  const nearest = Math.round(years);
  if (nearest >= 1 && Math.abs(years - nearest) <= 0.12) {
    return `rundt ${countWord(nearest)} år`;
  }
  const low = Math.floor(years);
  return `${countWord(low)}–${countWord(low + 1)} år`;
}

const COUNT_WORDS = [
  "null",
  "ett",
  "to",
  "tre",
  "fire",
  "fem",
  "seks",
  "sju",
  "åtte",
  "ni",
  "ti",
  "elleve",
  "tolv",
  "tretten",
  "fjorten",
  "femten",
  "seksten",
  "sytten",
  "atten",
  "nitten",
  "tjue",
] as const;

function countWord(count: number): string {
  return COUNT_WORDS[count] ?? formatNb(count);
}

function formatKm(km: number): string {
  const rounded = km >= 10 ? Math.round(km) : Math.round(km * 10) / 10;
  const decimals = km >= 10 || Number.isInteger(rounded) ? 0 : 1;
  return `rundt ${formatNb(rounded, decimals)} km`;
}

function formatMeters(meters: number): string {
  const rounded = meters >= 100 ? Math.round(meters / 10) * 10 : Math.max(1, Math.round(meters));
  return `rundt ${formatNb(rounded)} meter`;
}

function formatMillion(millions: number): string {
  const rounded = millions >= 100 ? Math.round(millions) : Math.round(millions * 10) / 10;
  const decimals = millions >= 100 || Number.isInteger(rounded) ? 0 : 1;
  const word = Math.abs(rounded - 1) < 0.05 ? "million" : "millioner";
  return `${formatNb(rounded, decimals)} ${word}`;
}

function sigFigs(value: number, figs: number): number {
  const exp = Math.floor(Math.log10(value));
  const mag = 10 ** (exp - figs + 1);
  return Math.round(value / mag) * mag;
}

function formatNb(value: number, decimals = 0): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole = "0", frac] = fixed.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return frac ? `${grouped},${frac}` : grouped;
}
