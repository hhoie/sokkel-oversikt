/** Plasserer etiketter ved sirklene i «Funnår og størrelse». */

export interface CircleMark {
  id: string;
  cx: number;
  cy: number;
  radius: number;
}

export interface LabelSpot extends CircleMark {
  label: string;
  width: number;
}

export interface PlotBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface LabelLeader {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlacedLabel {
  id: string;
  x: number;
  y: number;
  label: string;
  leader: LabelLeader | null;
}

const LABEL_HEIGHT = 14;
const GAP = 4;
const NUDGE = 15;

/**
 * Største sirkel først. Etiketten settes inntil sirkelen, inne i plottet.
 * Ved kollisjon flyttes den litt, med strek tilbake. Får den ikke plass, skjules den.
 */
export function placeLabels(
  spots: LabelSpot[],
  plot: PlotBox,
  circles: readonly CircleMark[] = spots,
): PlacedLabel[] {
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const placed: PlacedLabel[] = [];
  const ordered = [...spots].sort(
    (a, b) => b.radius - a.radius || a.label.localeCompare(b.label, "nb") || a.id.localeCompare(b.id),
  );

  for (const spot of ordered) {
    const choice = candidates(spot).find((candidate) =>
      inside(candidate.x, candidate.y, spot.width, plot) &&
      !hitsBoxes(candidate.x, candidate.y, spot.width, boxes) &&
      !hitsOtherCircles(candidate.x, candidate.y, spot.width, spot.id, circles),
    );
    if (!choice) continue;
    boxes.push({ x: choice.x, y: choice.y, w: spot.width, h: LABEL_HEIGHT });
    placed.push({
      id: spot.id,
      x: choice.x,
      y: choice.y,
      label: spot.label,
      leader: choice.nudged ? leader(spot, choice.x, choice.y) : null,
    });
  }
  return placed;
}

function candidates(spot: LabelSpot): { x: number; y: number; nudged: boolean }[] {
  const homeY = spot.cy - LABEL_HEIGHT / 2;
  const rightX = spot.cx + spot.radius + GAP;
  const leftX = spot.cx - spot.radius - GAP - spot.width;
  const aboveY = spot.cy - spot.radius - GAP - LABEL_HEIGHT;
  const belowY = spot.cy + spot.radius + GAP;
  const centeredX = spot.cx - spot.width / 2;
  const list = [
    { x: rightX, y: homeY, nudged: false },
    { x: leftX, y: homeY, nudged: false },
    { x: centeredX, y: aboveY, nudged: true },
    { x: centeredX, y: belowY, nudged: true },
  ];
  for (const step of [1, -1, 2, -2, 3, -3, 4, -4]) {
    list.push({ x: rightX, y: homeY + step * NUDGE, nudged: true });
    list.push({ x: leftX, y: homeY + step * NUDGE, nudged: true });
  }
  return list;
}

function inside(x: number, y: number, width: number, plot: PlotBox): boolean {
  return (
    x >= plot.left &&
    y >= plot.top &&
    x + width <= plot.right &&
    y + LABEL_HEIGHT <= plot.bottom
  );
}

function hitsBoxes(
  x: number,
  y: number,
  width: number,
  boxes: { x: number; y: number; w: number; h: number }[],
): boolean {
  return boxes.some(
    (box) => x < box.x + box.w && x + width > box.x && y < box.y + box.h && y + LABEL_HEIGHT > box.y,
  );
}

function hitsOtherCircles(
  x: number,
  y: number,
  width: number,
  selfId: string,
  circles: readonly CircleMark[],
): boolean {
  return circles.some(
    (circle) =>
      circle.id !== selfId && circleHitsRect(circle.cx, circle.cy, circle.radius, x, y, width),
  );
}

function circleHitsRect(
  cx: number,
  cy: number,
  radius: number,
  x: number,
  y: number,
  width: number,
): boolean {
  const nearestX = Math.max(x, Math.min(cx, x + width));
  const nearestY = Math.max(y, Math.min(cy, y + LABEL_HEIGHT));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  const limit = radius + 1;
  return dx * dx + dy * dy < limit * limit;
}

function leader(spot: LabelSpot, x: number, y: number): LabelLeader {
  const nearestX = Math.max(x, Math.min(spot.cx, x + spot.width));
  const nearestY = Math.max(y, Math.min(spot.cy, y + LABEL_HEIGHT));
  const dx = nearestX - spot.cx;
  const dy = nearestY - spot.cy;
  const distance = Math.hypot(dx, dy) || 1;
  return {
    x1: spot.cx + (dx / distance) * spot.radius,
    y1: spot.cy + (dy / distance) * spot.radius,
    x2: nearestX,
    y2: nearestY,
  };
}
