export interface CategoryItem {
  id: string;
  label: string;
  color: string;
  count: number;
}

export function toggleCategory(hidden: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(hidden);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Skjuler alle oppgitte kategorier unntatt den ene. */
export function onlyCategory(id: string, ids: readonly string[]): Set<string> {
  return new Set(ids.filter((item) => item !== id));
}

export function showAllCategories(): Set<string> {
  return new Set();
}

export function categoryOn(hidden: ReadonlySet<string>, id: string): boolean {
  return !hidden.has(id);
}

export function applyCategoryFilter<T>(
  items: readonly T[],
  hidden: ReadonlySet<string>,
  categoryOf: (item: T) => string,
): T[] {
  if (hidden.size === 0) return items as T[];
  return items.filter((item) => !hidden.has(categoryOf(item)));
}

/**
 * Etiketter som fortsatt er på, i samme rekkefølge som katalogen.
 * Null når ingen av katalogens kategorier er skjult.
 */
export function activeCategoryLabels(
  hidden: ReadonlySet<string>,
  categories: readonly { id: string; label: string }[],
): string[] | null {
  if (hidden.size === 0) return null;
  if (!categories.some((category) => hidden.has(category.id))) return null;
  return categories.filter((category) => !hidden.has(category.id)).map((category) => category.label);
}

export function formatFilterSummary(base: string, labels: string[] | null): string {
  if (labels == null) return base;
  if (labels.length === 0) return `${base} · ingen kategorier`;
  if (labels.length === 1) return `${base} · ${labels[0]}`;
  const head = labels.slice(0, -1).join(", ");
  return `${base} · ${head} og ${labels[labels.length - 1]}`;
}

export function categoryLegend(
  groups: readonly { id: string; label: string; color: string }[],
  counts: { readonly [id: string]: number },
): CategoryItem[] {
  return groups
    .filter((group) => (counts[group.id] ?? 0) > 0)
    .map((group) => ({
      id: group.id,
      label: group.label,
      color: group.color,
      count: counts[group.id] ?? 0,
    }));
}
