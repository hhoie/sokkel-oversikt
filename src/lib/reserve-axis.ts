/** Tall på x-aksen i «Produsert mot gjenværende». */

export interface ReserveTickLabel {
  tick: number;
  /** Bredde på det formaterte tallet, i piksler. */
  width: number;
}

export type ReserveLabelAnchor = "start" | "middle" | "end";

/** Luft mellom to etiketter, så «1 000» og «1 500» ikke smelter sammen. */
const LABEL_GAP = 8;

/**
 * Første merke står til venstre, siste til høyre, resten er sentrert.
 * Ett merke på skalaens slutt rettes mot høyre, så det ikke stikker ut av aksen.
 */
export function reserveLabelAnchor(
  index: number,
  count: number,
  tick: number,
  domain: number,
): ReserveLabelAnchor {
  const atEnd = domain > 0 && tick >= domain * (1 - 1e-9);
  if (count <= 1) return atEnd ? "end" : "start";
  if (index <= 0) return "start";
  if (index >= count - 1) return "end";
  return "middle";
}

export function reserveLabelBox(
  tick: number,
  width: number,
  index: number,
  count: number,
  domain: number,
  plotWidth: number,
): { left: number; right: number } {
  const x = domain > 0 ? (tick / domain) * plotWidth : 0;
  const anchor = reserveLabelAnchor(index, count, tick, domain);
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { left, right: left + width };
}

/** Litt romslig bredde for 12px tabular-nums, brukt før nettleseren har målt. */
export function estimateReserveLabelWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const space = char === " " || char === "\u00a0" || char === "\u202f" || char === "\u2009";
    width += space ? 4 : 8;
  }
  return width + 2;
}

function coarsen(labels: readonly ReserveTickLabel[], stride: number): ReserveTickLabel[] {
  const step = Math.max(1, stride);
  const chosen: ReserveTickLabel[] = [];
  for (let index = 0; index < labels.length; index += step) {
    const label = labels[index];
    if (label) chosen.push(label);
  }
  const last = labels[labels.length - 1];
  if (last && chosen[chosen.length - 1] !== last) chosen.push(last);
  return chosen;
}

function fits(chosen: readonly ReserveTickLabel[], domain: number, plotWidth: number): boolean {
  if (!(plotWidth > 0) || !(domain > 0)) return false;
  let previousRight = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < chosen.length; index += 1) {
    const label = chosen[index];
    if (!label || !(label.width > 0)) return false;
    const box = reserveLabelBox(label.tick, label.width, index, chosen.length, domain, plotWidth);
    if (box.left < -0.5 || box.right > plotWidth + 0.5) return false;
    if (box.left < previousRight + LABEL_GAP) return false;
    previousRight = box.right;
  }
  return true;
}

/**
 * Velger merker som ikke ligger oppå hverandre.
 * Alle når det er plass, ellers annethvert (0, 1 000, 2 000), og til slutt bare endene.
 * Negativ bredde betyr at aksen ikke er målt ennå: annethvert merke, så tallene ikke blinker oppå hverandre.
 */
export function visibleReserveTicks(
  labels: readonly ReserveTickLabel[],
  domain: number,
  plotWidth: number,
): number[] {
  if (labels.length <= 1) return labels.map((label) => label.tick);
  if (plotWidth < 0 || !(domain > 0)) return coarsen(labels, 2).map((label) => label.tick);

  for (let stride = 1; stride < labels.length; stride *= 2) {
    const chosen = coarsen(labels, stride);
    if (fits(chosen, domain, plotWidth)) return chosen.map((label) => label.tick);
  }
  const ends = coarsen(labels, labels.length);
  if (fits(ends, domain, plotWidth)) return ends.map((label) => label.tick);
  const last = labels[labels.length - 1];
  return last ? [last.tick] : [];
}
