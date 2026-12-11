import type { AppTab } from "./view-url.ts";

export type DatasetId = "wells" | "discoveries" | "production";

const ALL: readonly DatasetId[] = ["wells", "discoveries", "production"];

/** Det fanen må ha før kartet eller hovedtallene kan tegnes. */
export function criticalDatasets(tab: AppTab): readonly DatasetId[] {
  if (tab === "bronn") return ["wells"];
  if (tab === "funn") return ["discoveries"];
  if (tab === "produksjon") return ["production"];
  return ALL;
}

/**
 * Henter bare det som trengs nå. Funn venter ikke på produksjon eller brønner.
 * På kartfanene startes resten først når kartet er tegnet, så tolkingen ikke
 * blokkerer bakgrunnskartet.
 */
export function datasetsToStart(
  tab: AppTab,
  settled: ReadonlySet<DatasetId>,
  allowDeferred: boolean,
): DatasetId[] {
  const pendingCritical = criticalDatasets(tab).filter((id) => !settled.has(id));
  if (pendingCritical.length > 0) return [...pendingCritical];
  const mapTab = tab === "funn" || tab === "bronn";
  if (mapTab && !allowDeferred) return [];
  return ALL.filter((id) => !settled.has(id));
}
