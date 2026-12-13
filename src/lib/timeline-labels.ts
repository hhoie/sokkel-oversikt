/** Plasserer etiketter for «Funnår og størrelse». */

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

export interface LeaderPoint {
  x: number;
  y: number;
}

export interface PlacedLabel {
  id: string;
  x: number;
  y: number;
  label: string;
  /** Alltid minst to punkter, fra sirkelkanten til etiketten. */
  leader: LeaderPoint[];
}

export interface Placement {
  labels: PlacedLabel[];
  /** Ekstra luft over rutenettet, til kolonnen for en tett klynge. */
  topLane: number;
}

const LABEL_HEIGHT = 14;
const ROW = 18;
const GAP = 6;
/** Sirkler nærmere enn dette (mellom kantene) hører til samme klynge. */
const CLUSTER_GAP = 18;
/** Omtrent så mange år kan skille to sirkler som fortsatt står i samme tette klynge. */
const CLUSTER_YEARS = 4.25;
/** Synlig vannrett strek fra klyngen bort til kolonnen. */
const RUN = 36;

/** Tak på kolonneforsøk i ett kall. Blir det brukt opp, vises bare etikettene som alt er plassert. */
const ATTEMPT_LIMIT = 800;
/** Hvor mange ganger grafhøyden får flyttes for samme utvalg. Deretter beholdes det som er plassert. */
export const LANE_ADJUST_LIMIT = 3;
/** Største rutenett. Større enn dette tegnes uten kollisjonssjekk, i stedet for å gå tom for minne. */
const MAX_CELLS = 1_500_000;

export function laneShouldAdjust(current: number, next: number, moves: number): boolean {
  return (
    Number.isFinite(current) &&
    Number.isFinite(next) &&
    Math.abs(next - current) > 4 &&
    moves < LANE_ADJUST_LIMIT
  );
}

/**
 * Samme høydejustering som «Funnår og størrelse»: plasser, flytt toppmargen, plasser igjen.
 * Stopper etter LANE_ADJUST_LIMIT, så et vippende layout ikke kan gå i loop.
 */
export function settleChartLane(
  placeAt: (plotTop: number) => Placement,
  startTop = 28,
): Placement & { moves: number } {
  let top = Number.isFinite(startTop) ? startTop : 28;
  let moves = 0;
  let last = placeAt(top);
  while (laneShouldAdjust(top, last.topLane, moves)) {
    moves += 1;
    top = last.topLane;
    last = placeAt(top);
  }
  return { ...last, moves };
}
let attemptsLeft = ATTEMPT_LIMIT;

function spendAttempt(): boolean {
  if (attemptsLeft <= 0) return false;
  attemptsLeft -= 1;
  return true;
}

/**
 * De ti største får en etikett med strek til sin egen sirkel.
 * En tett klynge får en kolonne rett over grafen, sortert etter x, så strekene ikke krysser.
 * Uten en kort strek opp til kolonnen vises ikke etiketten. Den kan ses ved hover.
 */
export function placeLabels(
  spots: LabelSpot[],
  plot: PlotBox,
  circles: readonly CircleMark[] = spots,
  frame: PlotBox = plot,
): Placement {
  if (!finitePlot(plot) || !finitePlot(frame)) return { labels: [], topLane: 0 };
  const safeSpots = spots.filter(usableSpot);
  const safeCircles = circles.filter(usableCircle);
  const previousOccupancy = occupancy;
  const previousAttempts = attemptsLeft;
  occupancy = buildOccupancy(safeCircles);
  attemptsLeft = ATTEMPT_LIMIT;
  try {
    return arrangeLabels(safeSpots, plot, safeCircles, frame);
  } finally {
    occupancy = previousOccupancy;
    attemptsLeft = previousAttempts;
  }
}

function finitePlot(box: PlotBox): boolean {
  return [box.left, box.top, box.right, box.bottom].every((value) => Number.isFinite(value));
}

function usableCircle(circle: CircleMark): boolean {
  return (
    Number.isFinite(circle.cx) &&
    Number.isFinite(circle.cy) &&
    Number.isFinite(circle.radius) &&
    circle.radius >= 0 &&
    circle.radius < 1_000_000
  );
}

function usableSpot(spot: LabelSpot): boolean {
  return usableCircle(spot) && typeof spot.label === "string" && Number.isFinite(spot.width) && spot.width >= 0 && spot.width < 10_000;
}

function arrangeLabels(
  spots: LabelSpot[],
  plot: PlotBox,
  circles: readonly CircleMark[],
  frame: PlotBox,
): Placement {
  const groups = clusterSpots(spots, circles);
  const packed = groups.filter((group) => group.length >= 3);
  const loose = groups.filter((group) => group.length < 3).flat();

  const boxes: Box[] = [];
  const taken: LeaderPoint[][] = [];
  const labels: PlacedLabel[] = [];

  for (const group of packed) {
    labels.push(...placeColumn(group, plot, frame, circles, boxes, taken));
  }

  const claimed = new Set([...labels.map((label) => label.id), ...packed.flat().map((spot) => spot.id)]);
  const pending = [...loose, ...packed.flat().filter((spot) => !claimed.has(spot.id))].sort(
    (a, b) => b.radius - a.radius || a.cx - b.cx || a.id.localeCompare(b.id),
  );
  for (const spot of pending) {
    labels.push(placeLoose(spot, plot, frame, circles, boxes, taken));
  }

  const topLane = laneUsed(labels, plot, 0);
  return { labels, topLane };
}

/** Piksler fra øverste etikett over plottet ned til plottet. */
function laneUsed(labels: PlacedLabel[], plot: PlotBox, fallback: number): number {
  const above = labels.filter((label) => Number.isFinite(label.y) && label.y + LABEL_HEIGHT <= plot.top + 1);
  if (above.length === 0) return fallback;
  const top = Math.min(...above.map((label) => label.y));
  const lane = Math.max(0, Math.ceil(plot.top - top));
  return Number.isFinite(lane) ? lane : fallback;
}

function placeColumn(
  group: LabelSpot[],
  plot: PlotBox,
  frame: PlotBox,
  circles: readonly CircleMark[],
  boxes: Box[],
  taken: LeaderPoint[][],
): PlacedLabel[] {
  const sorted = [...group].sort((a, b) => a.cx - b.cx || a.cy - b.cy || a.id.localeCompare(b.id));
  let labels = layoutColumn(sorted, plot, frame, circles, boxes, taken);
  if (labels.length > 0 && labels.length < sorted.length) {
    const keptIds = new Set(labels.map((label) => label.id));
    const kept = sorted.filter((spot) => keptIds.has(spot.id));
    const again = layoutColumn(kept, plot, frame, circles, boxes, taken);
    labels = packColumn(again.length > 0 ? again : labels, plot);
  }
  for (const label of labels) {
    const spot = sorted.find((item) => item.id === label.id);
    boxes.push({ x: label.x, y: label.y, w: spot?.width ?? 0, h: LABEL_HEIGHT });
    taken.push(label.leader);
  }
  return labels;
}

/** Kolonne tett over plottet. Bare etiketter med en kort strek opp blir med. */
function layoutColumn(
  sorted: LabelSpot[],
  plot: PlotBox,
  frame: PlotBox,
  circles: readonly CircleMark[],
  boxes: Box[],
  taken: LeaderPoint[][],
): PlacedLabel[] {
  const height = sorted.length * ROW;
  const y0 = plot.top - height - 4;
  const x = columnX(sorted, frame, circles, boxes, y0);
  const slots = sorted.map((spot, index) => ({
    spot,
    y: y0 + index * ROW,
    mid: y0 + index * ROW + LABEL_HEIGHT / 2,
  }));
  const local = [...taken];
  const sky = skyColumn(slots, x, circles, local, frame);
  const chosen = sky ?? greedyColumn(slots, x, circles, local, frame);
  return slots.flatMap((slot) => {
    const leader = chosen.get(slot.spot.id);
    if (!leader) return [];
    return [{ id: slot.spot.id, x, y: slot.y, label: slot.spot.label, leader }];
  });
}

function columnX(
  sorted: LabelSpot[],
  frame: PlotBox,
  circles: readonly CircleMark[],
  boxes: Box[],
  y0: number,
): number {
  const width = Math.max(...sorted.map((spot) => spot.width));
  const clusterRight = Math.max(...sorted.map((spot) => spot.cx + spot.radius));
  const rightEdge = Math.max(
    clusterRight,
    ...circles.filter((circle) => circle.cx <= clusterRight + 36).map((circle) => circle.cx + circle.radius),
  );
  let x = clamp(rightEdge + RUN, frame.left, frame.right - width);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const blocked = sorted.some((spot, index) => hitsCircles(x, y0 + index * ROW, spot.width, circles, spot.id));
    const stacked = sorted.some((_, index) => hitsBoxes(x, y0 + index * ROW, width, boxes));
    if (!blocked && !stacked) break;
    const next = Math.max(frame.left, x - 10);
    if (next >= x) break;
    x = next;
  }
  return x;
}

/** Lukker hull etter etiketter som ikke fikk strek, uten å lete på nytt. */
function packColumn(labels: PlacedLabel[], plot: PlotBox): PlacedLabel[] {
  const ordered = [...labels].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const y0 = plot.top - ordered.length * ROW - 4;
  return ordered.map((label, index) => {
    const y = y0 + index * ROW;
    const oldMid = label.y + LABEL_HEIGHT / 2;
    const mid = y + LABEL_HEIGHT / 2;
    for (const point of label.leader) {
      if (Math.abs(point.y - oldMid) < 0.5) point.y = mid;
    }
    return { ...label, y };
  });
}

/**
 * Samme søk som kolonnen, men en sirkel uten fri bane hopper over.
 * De andre beholder streken sin.
 */
function greedyColumn(
  slots: ColumnSlot[],
  labelX: number,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  frame: PlotBox,
): Map<string, LeaderPoint[]> {
  const chosen = new Map<string, LeaderPoint[]>();
  const local: LeaderPoint[][] = [];
  const order = [...slots].sort(
    (a, b) => b.spot.radius - a.spot.radius || a.spot.cx - b.spot.cx || a.y - b.y,
  );
  for (const slot of order) {
    if (!spendAttempt()) break;
    const lane = laneChoices(slot, frame.left, labelX, circles, [...taken, ...local], frame)[0];
    if (!lane) continue;
    chosen.set(slot.spot.id, lane.leader);
    local.push(lane.leader);
  }
  for (const path of local) taken.push(path);
  return chosen;
}

function pointOnCircle(spot: CircleMark, x: number, y: number): LeaderPoint {
  const dx = x - spot.cx;
  const dy = y - spot.cy;
  const distance = Math.hypot(dx, dy) || 1;
  return { x: spot.cx + (dx / distance) * spot.radius, y: spot.cy + (dy / distance) * spot.radius };
}

/**
 * Hver etikett får sin egen loddrette strek opp i ledig høyde, så bort til navnet.
 * Banene står i samme rekkefølge som sirklene, så strekene ikke krysser.
 */
function skyColumn(
  slots: ColumnSlot[],
  labelX: number,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  frame: PlotBox,
): Map<string, LeaderPoint[]> | null {
  const chosen = new Map<string, LeaderPoint[]>();
  const local: LeaderPoint[][] = [];
  const search = (index: number, previousLane: number): boolean => {
    if (index >= slots.length) return true;
    const slot = slots[index];
    if (!slot || !spendAttempt()) return false;
    for (const lane of laneChoices(slot, previousLane, labelX, circles, [...taken, ...local], frame)) {
      if (!spendAttempt()) return false;
      chosen.set(slot.spot.id, lane.leader);
      local.push(lane.leader);
      if (search(index + 1, lane.x)) return true;
      if (attemptsLeft <= 0) return false;
      local.pop();
      chosen.delete(slot.spot.id);
    }
    return false;
  };
  const solved = search(0, frame.left);
  if (!solved && attemptsLeft > 0) return null;
  if (chosen.size === 0) return null;
  for (const path of local) taken.push(path);
  return chosen;
}

function laneChoices(
  slot: ColumnSlot,
  previousLane: number,
  labelX: number,
  circles: readonly CircleMark[],
  paths: LeaderPoint[][],
  frame: PlotBox,
): { x: number; leader: LeaderPoint[] }[] {
  const spot = slot.spot;
  const minX = Math.max(frame.left + 2, previousLane + 4);
  const maxX = labelX - 4;
  const found: { x: number; leader: LeaderPoint[] }[] = [];
  if (minX > maxX) return found;
  const preferred = clamp(spot.cx, minX, maxX);
  for (let delta = 0; delta <= maxX - minX && found.length < 8; delta += 4) {
    const candidates = delta === 0 ? [preferred] : [preferred - delta, preferred + delta];
    for (const upX of candidates) {
      if (upX < minX || upX > maxX || found.length >= 8) continue;
      const above = slot.mid < spot.cy;
      const outerY = above ? spot.cy - spot.radius - 20 : spot.cy + spot.radius + 20;
      const riseClear =
        !rasterHits({ x: upX, y: outerY }, { x: upX, y: slot.mid }, spot.id) &&
        !rasterHits({ x: upX, y: slot.mid }, { x: labelX, y: slot.mid }, spot.id);
      const risen = riseClear ? riseLeader(spot, upX, labelX, slot.mid) : null;
      if (risen && pathOk(risen, spot, circles, paths, 0.2)) found.push({ x: upX, leader: risen });
    }
  }
  return found;
}

function riseLeader(spot: LabelSpot, upX: number, labelX: number, labelMid: number): LeaderPoint[] {
  const above = labelMid < spot.cy;
  const rim = pointOnCircle(spot, upX, above ? spot.cy - spot.radius - 20 : spot.cy + spot.radius + 20);
  return dedupePoints([rim, { x: upX, y: rim.y }, { x: upX, y: labelMid }, { x: labelX, y: labelMid }]);
}

type ColumnSlot = { spot: LabelSpot; y: number; mid: number };

function pathOk(
  points: LeaderPoint[],
  spot: LabelSpot,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  padding: number,
): boolean {
  if (points.length < 2) return false;
  if (!missesSelf(points, spot)) return false;
  if (!leaderClears(points, spot.id, circles, padding)) return false;
  if (pathsCross(points, taken)) return false;
  return true;
}

function placeLoose(
  spot: LabelSpot,
  plot: PlotBox,
  frame: PlotBox,
  circles: readonly CircleMark[],
  boxes: Box[],
  taken: LeaderPoint[][],
): PlacedLabel {
  const homeY = spot.cy - LABEL_HEIGHT / 2;
  const rightX = spot.cx + spot.radius + GAP;
  const leftX = spot.cx - spot.radius - GAP - spot.width;
  const candidates: LeaderPoint[] = [];
  for (let step = 0; step <= 8; step += 1) {
    const shift = step * ROW;
    candidates.push(
      { x: rightX, y: homeY - shift },
      { x: rightX, y: homeY + shift },
      { x: leftX, y: homeY - shift },
      { x: leftX, y: homeY + shift },
      { x: spot.cx - spot.width / 2, y: spot.cy - spot.radius - GAP - LABEL_HEIGHT - shift },
      { x: spot.cx - spot.width / 2, y: spot.cy + spot.radius + GAP + shift },
    );
  }
  for (let y = frame.top; y < plot.top - LABEL_HEIGHT; y += ROW) {
    candidates.push({ x: frame.right - spot.width, y }, { x: spot.cx - spot.width / 2, y });
  }
  for (const candidate of candidates) {
    const placed = acceptLoose(spot, candidate.x, candidate.y, frame, circles, boxes, taken);
    if (placed) return placed;
  }
  const x = clamp(rightX, frame.left, frame.right - spot.width);
  const y = clamp(homeY, frame.top, frame.bottom - LABEL_HEIGHT);
  return commitLoose(spot, x, y, boxes, taken);
}

function acceptLoose(
  spot: LabelSpot,
  x: number,
  y: number,
  frame: PlotBox,
  circles: readonly CircleMark[],
  boxes: Box[],
  taken: LeaderPoint[][],
): PlacedLabel | null {
  if (!boxInside(x, y, spot.width, frame)) return null;
  if (hitsBoxes(x, y, spot.width, boxes) || hitsCircles(x, y, spot.width, circles, spot.id)) return null;
  const leader = straightLeader(spot, x, y);
  if (!pathOk(leader, spot, circles, taken, 0.25)) return null;
  return commitLoose(spot, x, y, boxes, taken, leader);
}

function commitLoose(
  spot: LabelSpot,
  x: number,
  y: number,
  boxes: Box[],
  taken: LeaderPoint[][],
  leader = straightLeader(spot, x, y),
): PlacedLabel {
  boxes.push({ x, y, w: spot.width, h: LABEL_HEIGHT });
  taken.push(leader);
  return { id: spot.id, x, y, label: spot.label, leader };
}

function straightLeader(spot: LabelSpot, x: number, y: number): LeaderPoint[] {
  const nearestX = clamp(spot.cx, x, x + spot.width);
  const nearestY = clamp(spot.cy, y, y + LABEL_HEIGHT);
  const dx = nearestX - spot.cx;
  const dy = nearestY - spot.cy;
  const distance = Math.hypot(dx, dy) || 1;
  return [
    { x: spot.cx + (dx / distance) * spot.radius, y: spot.cy + (dy / distance) * spot.radius },
    { x: nearestX, y: nearestY },
  ];
}

function missesSelf(points: LeaderPoint[], spot: LabelSpot): boolean {
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) continue;
    if (segmentDistance(spot.cx, spot.cy, from.x, from.y, to.x, to.y) < spot.radius - 0.35) return false;
  }
  return true;
}

function leaderClears(
  points: LeaderPoint[],
  selfId: string,
  circles: readonly CircleMark[],
  padding: number,
): boolean {
  return segmentClear(points[0] ?? { x: 0, y: 0 }, points[0] ?? { x: 0, y: 0 }, circles, selfId, padding) && pointsOk(points, selfId, circles, padding);
}

function pointsOk(points: LeaderPoint[], selfId: string, circles: readonly CircleMark[], padding: number): boolean {
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) continue;
    if (!segmentClear(from, to, circles, selfId, padding)) return false;
  }
  return true;
}


interface Occupancy {
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  /** 0 er ledig. Ellers er verdien indeksen i ids, pluss 1. */
  owners: Uint16Array;
  shared: Uint8Array;
  ids: string[];
  /** Neste fylte piksel til høyre på raden, eller cols. */
  nextX: Int32Array;
  /** Neste fylte piksel nedover i kolonnen, eller rows. */
  nextY: Int32Array;
}

/** Piksler som ligger i en sirkel. Streksjekken leser raden i stedet for å måle hver sirkel. */
let occupancy: Occupancy | null = null;

function blankOccupancy(): Occupancy {
  return {
    minX: 0,
    minY: 0,
    cols: 1,
    rows: 1,
    owners: new Uint16Array(1),
    shared: new Uint8Array(1),
    ids: [],
    nextX: new Int32Array([1]),
    nextY: new Int32Array([1]),
  };
}

function buildOccupancy(circles: readonly CircleMark[]): Occupancy {
  const usable = circles.filter(usableCircle);
  if (usable.length === 0) return blankOccupancy();
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const circle of usable) {
    const pad = circle.radius + 2;
    minX = Math.min(minX, circle.cx - pad);
    minY = Math.min(minY, circle.cy - pad);
    maxX = Math.max(maxX, circle.cx + pad);
    maxY = Math.max(maxY, circle.cy + pad);
  }
  minX = Math.floor(minX);
  minY = Math.floor(minY);
  const cols = Math.max(1, Math.ceil(maxX) - minX + 1);
  const rows = Math.max(1, Math.ceil(maxY) - minY + 1);
  if (!Number.isFinite(cols) || !Number.isFinite(rows) || cols < 1 || rows < 1 || cols * rows > MAX_CELLS) {
    return blankOccupancy();
  }
  let owners: Uint16Array;
  let shared: Uint8Array;
  let nextX: Int32Array;
  let nextY: Int32Array;
  try {
    owners = new Uint16Array(cols * rows);
    shared = new Uint8Array(cols * rows);
    nextX = new Int32Array(cols * rows);
    nextY = new Int32Array(cols * rows);
  } catch (error) {
    console.error(error);
    return blankOccupancy();
  }
  const ids = usable.map((circle) => circle.id);
  usable.forEach((circle, circleIndex) => {
    const limit = circle.radius + 1;
    const limit2 = limit * limit;
    const id = circleIndex + 1;
    const x0 = Math.max(0, Math.floor(circle.cx - limit) - minX);
    const x1 = Math.min(cols - 1, Math.ceil(circle.cx + limit) - minX);
    const y0 = Math.max(0, Math.floor(circle.cy - limit) - minY);
    const y1 = Math.min(rows - 1, Math.ceil(circle.cy + limit) - minY);
    for (let y = y0; y <= y1; y += 1) {
      const dy = y + minY - circle.cy;
      const dy2 = dy * dy;
      const row = y * cols;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + minX - circle.cx;
        if (dx * dx + dy2 > limit2) continue;
        const cell = row + x;
        const owner = owners[cell] ?? 0;
        if (owner === 0) owners[cell] = id;
        else if (owner !== id) shared[cell] = 1;
      }
    }
  });
  for (let y = 0; y < rows; y += 1) {
    let next = cols;
    const row = y * cols;
    for (let x = cols - 1; x >= 0; x -= 1) {
      if ((owners[row + x] ?? 0) !== 0) next = x;
      nextX[row + x] = next;
    }
  }
  for (let x = 0; x < cols; x += 1) {
    let next = rows;
    for (let y = rows - 1; y >= 0; y -= 1) {
      const cell = y * cols + x;
      if ((owners[cell] ?? 0) !== 0) next = y;
      nextY[cell] = next;
    }
  }
  return { minX, minY, cols, rows, owners, shared, ids, nextX, nextY };
}

function cellBlocks(grid: Occupancy, cell: number, selfId: string): boolean {
  const owner = grid.owners[cell] ?? 0;
  if (owner === 0) return false;
  return grid.shared[cell] === 1 || grid.ids[owner - 1] !== selfId;
}

function rasterHits(from: LeaderPoint, to: LeaderPoint, selfId: string): boolean {
  const grid = occupancy;
  if (!grid) return false;
  const { minX, minY, cols, rows, nextX, nextY } = grid;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dy) <= 0.75) {
    const y = Math.round(from.y) - minY;
    const x0 = Math.round(Math.min(from.x, to.x)) - minX;
    const x1 = Math.round(Math.max(from.x, to.x)) - minX;
    for (let row = y - 1; row <= y + 1; row += 1) {
      if (row < 0 || row >= rows) continue;
      let x = Math.max(0, x0);
      const end = Math.min(cols - 1, x1);
      const base = row * cols;
      while (x <= end) {
        const next = nextX[base + x] ?? cols;
        if (next > end) break;
        if (cellBlocks(grid, base + next, selfId)) return true;
        x = next + 1;
      }
    }
    return false;
  }
  if (Math.abs(dx) <= 0.75) {
    const x = Math.round(from.x) - minX;
    const y0 = Math.round(Math.min(from.y, to.y)) - minY;
    const y1 = Math.round(Math.max(from.y, to.y)) - minY;
    for (let col = x - 1; col <= x + 1; col += 1) {
      if (col < 0 || col >= cols) continue;
      let y = Math.max(0, y0);
      const end = Math.min(rows - 1, y1);
      while (y <= end) {
        const next = nextY[y * cols + col] ?? rows;
        if (next > end) break;
        if (cellBlocks(grid, next * cols + col, selfId)) return true;
        y = next + 1;
      }
    }
    return false;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const x = Math.round(from.x + dx * t) - minX;
    const y = Math.round(from.y + dy * t) - minY;
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    if (cellBlocks(grid, y * cols + x, selfId)) return true;
  }
  return false;
}

function segmentClear(
  from: LeaderPoint,
  to: LeaderPoint,
  circles: readonly CircleMark[],
  selfId: string,
  padding: number,
): boolean {
  if (occupancy) return !rasterHits(from, to, selfId);
  for (const circle of circles) {
    if (circle.id === selfId) continue;
    if (segmentDistance(circle.cx, circle.cy, from.x, from.y, to.x, to.y) < circle.radius + padding) return false;
  }
  return true;
}

function pathsCross(path: LeaderPoint[], taken: LeaderPoint[][]): boolean {
  for (const other of taken) {
    for (let i = 1; i < path.length; i += 1) {
      for (let j = 1; j < other.length; j += 1) {
        const a1 = path[i - 1];
        const a2 = path[i];
        const b1 = other[j - 1];
        const b2 = other[j];
        if (!a1 || !a2 || !b1 || !b2) continue;
        if (properCross(a1, a2, b1, b2)) return true;
      }
    }
  }
  return false;
}

function properCross(a1: LeaderPoint, a2: LeaderPoint, b1: LeaderPoint, b2: LeaderPoint): boolean {
  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function cross(a: LeaderPoint, b: LeaderPoint, c: LeaderPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / length, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function clusterSpots(spots: LabelSpot[], circles: readonly CircleMark[]): LabelSpot[][] {
  const step = yearStep(circles.length > 0 ? circles : spots);
  const xLimit = step * CLUSTER_YEARS + 0.5;
  const parent = spots.map((_, index) => index);
  const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index] ?? index)));
  const unite = (left: number, right: number) => {
    parent[find(left)] = find(right);
  };
  for (let i = 0; i < spots.length; i += 1) {
    for (let j = i + 1; j < spots.length; j += 1) {
      const a = spots[i];
      const b = spots[j];
      if (!a || !b) continue;
      const edge = Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.radius - b.radius;
      if (edge < CLUSTER_GAP || Math.abs(a.cx - b.cx) <= xLimit) unite(i, j);
    }
  }
  const groups = new Map<number, LabelSpot[]>();
  spots.forEach((spot, index) => {
    const root = find(index);
    const list = groups.get(root);
    if (list) list.push(spot);
    else groups.set(root, [spot]);
  });
  return [...groups.values()];
}

/** Minste positive x-steg mellom sirkler. Ett funnår er ett slikt steg når årene er heltall. */
function yearStep(circles: readonly CircleMark[]): number {
  const xs = circles.map((circle) => circle.cx).sort((a, b) => a - b);
  let step = Infinity;
  for (let index = 1; index < xs.length; index += 1) {
    const gap = (xs[index] ?? 0) - (xs[index - 1] ?? 0);
    if (gap > 2 && gap < step) step = gap;
  }
  return Number.isFinite(step) ? step : 8;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxInside(x: number, y: number, width: number, frame: PlotBox): boolean {
  return x >= frame.left && y >= frame.top && x + width <= frame.right && y + LABEL_HEIGHT <= frame.bottom;
}

function hitsBoxes(x: number, y: number, width: number, boxes: Box[]): boolean {
  return boxes.some((box) => x < box.x + box.w && x + width > box.x && y < box.y + box.h && y + LABEL_HEIGHT > box.y);
}

function hitsCircles(x: number, y: number, width: number, circles: readonly CircleMark[], selfId: string): boolean {
  return circles.some((circle) => circle.id !== selfId && circleHitsRect(circle, x, y, width));
}

function circleHitsRect(circle: CircleMark, x: number, y: number, width: number): boolean {
  const nearestX = clamp(circle.cx, x, x + width);
  const nearestY = clamp(circle.cy, y, y + LABEL_HEIGHT);
  const limit = circle.radius + 1;
  return (circle.cx - nearestX) ** 2 + (circle.cy - nearestY) ** 2 < limit * limit;
}

function dedupePoints(points: LeaderPoint[]): LeaderPoint[] {
  const result: LeaderPoint[] = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (last && Math.hypot(last.x - point.x, last.y - point.y) < 0.2) continue;
    result.push(point);
  }
  return result;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
