/**
 * Gruppering av wlbContent. Verdiene er de som faktisk finnes på lag 5000,
 * ikke bare lovlige verdier fra attributtbeskrivelsen.
 * Fargevalget er Okabe–Ito, som skiller kategoriene også for fargeblinde.
 */
export const RESULT_GROUPS = [
  { id: "olje", label: "Olje", color: "#E69F00" },
  { id: "olje-gass", label: "Olje/gass", color: "#009E73" },
  { id: "gass", label: "Gass", color: "#0072B2" },
  { id: "spor", label: "Spor", color: "#CC79A7" },
  { id: "torr", label: "Tørr", color: "#6E6E6E" },
  { id: "ukjent", label: "Ikke rapportert", color: "#56B4E9" },
] as const;

export type ResultId = (typeof RESULT_GROUPS)[number]["id"];

const CONTENT_TO_RESULT: Record<string, ResultId> = {
  OIL: "olje",
  GAS: "gass",
  "GAS/CONDENSATE": "gass",
  "WATER/GAS": "gass",
  "OIL/GAS": "olje-gass",
  "OIL/GAS/CONDENSATE": "olje-gass",
  DRY: "torr",
  WATER: "torr",
  SHOWS: "spor",
  "OIL SHOWS": "spor",
  "GAS SHOWS": "spor",
  "OIL/GAS SHOWS": "spor",
  "NOT AVAILABLE": "ukjent",
  "NOT APPLICABLE": "ukjent",
};

export function resultOf(content: string | null): ResultId {
  if (!content) return "ukjent";
  return CONTENT_TO_RESULT[content.trim().toUpperCase()] ?? "ukjent";
}

export function resultLabel(id: ResultId): string {
  return RESULT_GROUPS.find((group) => group.id === id)?.label ?? "Ikke rapportert";
}
