/** wlbMainArea slik det står i API-et, med norske visningsnavn. */
export const AREA_OPTIONS = [
  { id: "alle", label: "Alle havområder" },
  { id: "NORTH SEA", label: "Nordsjøen" },
  { id: "NORWEGIAN SEA", label: "Norskehavet" },
  { id: "BARENTS SEA", label: "Barentshavet" },
] as const;

export type AreaId = (typeof AREA_OPTIONS)[number]["id"];

export function areaLabel(area: string): string {
  const match = AREA_OPTIONS.find((option) => option.id === area);
  return match?.label ?? (area || "Ukjent område");
}
