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

/**
 * De ti største får en etikett med strek til sin egen sirkel.
 * En tett klynge får en kolonne rett over grafen, sortert etter x, så strekene ikke krysser.
 * Får en av dem ikke en fri bane, står den likevel i kolonnen med en strek.
 */
export function placeLabels(
  spots: LabelSpot[],
  plot: PlotBox,
  circles: readonly CircleMark[] = spots,
  frame: PlotBox = plot,
): Placement {
  const previousGrid = circleGrid;
  const previousOccupancy = occupancy;
  circleGrid = buildCircleGrid(circles);
  occupancy = buildOccupancy(circles);
  try {
    return arrangeLabels(spots, plot, circles, frame);
  } finally {
    circleGrid = previousGrid;
    occupancy = previousOccupancy;
  }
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
  const slots = packed.reduce((max, group) => Math.max(max, group.length), 0);
  const fullLane = slots > 0 ? slots * ROW + 4 : 0;
  const laneReady = plot.top >= fullLane;

  const boxes: Box[] = [];
  const taken: LeaderPoint[][] = [];
  const labels: PlacedLabel[] = [];

  if (laneReady) {
    for (const group of packed) {
      labels.push(...placeColumn(group, plot, frame, circles, boxes, taken));
    }
  }

  const claimed = new Set([...labels.map((label) => label.id), ...packed.flat().map((spot) => spot.id)]);
  const pending = [...loose, ...packed.flat().filter((spot) => !claimed.has(spot.id))].sort(
    (a, b) => b.radius - a.radius || a.cx - b.cx || a.id.localeCompare(b.id),
  );
  for (const spot of pending) {
    labels.push(placeLoose(spot, plot, frame, circles, boxes, taken));
  }

  const topLane = laneReady ? laneUsed(labels, plot, fullLane) : fullLane;
  return { labels, topLane };
}

/** Piksler fra øverste etikett over plottet ned til plottet. */
function laneUsed(labels: PlacedLabel[], plot: PlotBox, fallback: number): number {
  const above = labels.filter((label) => label.y + LABEL_HEIGHT <= plot.top + 1);
  if (above.length === 0) return fallback;
  const top = Math.min(...above.map((label) => label.y));
  return Math.max(0, Math.ceil(plot.top - top));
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
  const width = Math.max(...sorted.map((spot) => spot.width));
  const height = sorted.length * ROW;
  const clusterRight = Math.max(...sorted.map((spot) => spot.cx + spot.radius));
  const rightEdge = Math.max(
    clusterRight,
    ...circles.filter((circle) => circle.cx <= clusterRight + 36).map((circle) => circle.cx + circle.radius),
  );
  let x = clamp(rightEdge + RUN, frame.left, frame.right - width);
  const y0 = Math.max(frame.top, plot.top - height - 4);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const blocked = sorted.some((spot, index) => hitsCircles(x, y0 + index * ROW, spot.width, circles, spot.id));
    const stacked = sorted.some((_, index) => hitsBoxes(x, y0 + index * ROW, width, boxes));
    if (!blocked && !stacked) break;
    const next = Math.max(frame.left, x - 10);
    if (next >= x) break;
    x = next;
  }

  const slots = sorted.map((spot, index) => ({
    spot,
    y: y0 + index * ROW,
    mid: y0 + index * ROW + LABEL_HEIGHT / 2,
  }));
  const sky = skyColumn(slots, x, circles, taken, frame);
  const chosen = sky ?? greedyColumn(slots, x, circles, taken, frame);
  if (!sky) {
    for (const slot of slots) {
      if (chosen.has(slot.spot.id)) continue;
      const leader = leaderFor(slot, x, circles, taken, frame);
      if (!leader) continue;
      chosen.set(slot.spot.id, leader);
      taken.push(leader);
    }
  }
  return slots.flatMap((slot) => {
    let leader = chosen.get(slot.spot.id);
    if (!leader) {
      const fallback = columnFallback(slot, x, circles, taken, frame);
      if (!fallback) return [];
      leader = fallback;
      taken.push(leader);
    }
    boxes.push({ x, y: slot.y, w: slot.spot.width, h: LABEL_HEIGHT });
    return [{ id: slot.spot.id, x, y: slot.y, label: slot.spot.label, leader }];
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
    const lane = laneChoices(slot, frame.left, labelX, circles, [...taken, ...local], frame)[0];
    if (!lane) continue;
    chosen.set(slot.spot.id, lane.leader);
    local.push(lane.leader);
  }
  for (const path of local) taken.push(path);
  return chosen;
}

/** Strek opp i kolonnen når ingen fri bane finnes. Den følger samme form som de andre. */
function columnFallback(
  slot: ColumnSlot,
  labelX: number,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  frame: PlotBox,
): LeaderPoint[] | null {
  const spot = slot.spot;
  const minUp = Math.min(spot.cx, labelX - 4);
  const maxUp = Math.max(spot.cx, labelX - 4);
  const accept = (leader: LeaderPoint[]) => (pathFits(leader, spot, circles, taken) ? leader : null);
  for (let upX = maxUp; upX >= minUp; upX -= 8) {
    const risen = accept(riseLeader(spot, upX, labelX, slot.mid));
    if (risen) return risen;
  }
  const around = aroundLeader(slot, labelX, circles, taken, frame);
  if (around) return around;
  const risen = riseLeader(spot, clamp(maxUp, frame.left + 2, labelX - 4), labelX, slot.mid);
  return pathFits(risen, spot, circles, taken) ? risen : null;
}

/** Geometrisk sjekk, brukt når rasteret er for grovt for den siste streken. */
function pathFits(
  points: LeaderPoint[],
  spot: LabelSpot,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
): boolean {
  if (points.length < 2 || !missesSelf(points, spot) || pathsCross(points, taken)) return false;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) continue;
    for (const circle of circles) {
      if (circle.id === spot.id) continue;
      if (segmentDistance(circle.cx, circle.cy, from.x, from.y, to.x, to.y) < circle.radius - 0.2) return false;
    }
  }
  return true;
}

/** Går under og utenfor klyngen når sirklene ligger oppå hverandre. */
function aroundLeader(
  slot: ColumnSlot,
  labelX: number,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  frame: PlotBox,
): LeaderPoint[] | null {
  const spot = slot.spot;
  let low = spot.cy + spot.radius + 8;
  let side = spot.cx - spot.radius - 8;
  let high = slot.mid - 8;
  for (const circle of circles) {
    if (circle.id === spot.id) continue;
    low = Math.max(low, circle.cy + circle.radius + 6);
    side = Math.min(side, circle.cx - circle.radius - 6);
  }
  for (const path of taken) {
    for (const point of path) {
      low = Math.max(low, point.y + 6);
      side = Math.min(side, point.x - 6);
      high = Math.min(high, point.y - 6);
    }
  }
  low = clamp(low, frame.top + 8, frame.bottom - 4);
  side = clamp(side, frame.left + 2, labelX - 8);
  high = clamp(high, frame.top + 2, slot.mid - 4);
  const straight = dedupePoints([
    pointOnCircle(spot, spot.cx, low),
    { x: spot.cx, y: low },
    { x: side, y: low },
    { x: side, y: high },
    { x: labelX, y: high },
    { x: labelX, y: slot.mid },
    { x: labelX + 1, y: slot.mid },
  ]);
  if (pathFits(straight, spot, circles, taken)) return straight;
  const exits = [low, spot.cy + spot.radius + 4, spot.cy, spot.cy - spot.radius - 4];
  for (let exitY = spot.cy - spot.radius; exitY <= low; exitY += 8) exits.push(exitY);
  for (const exitY of exits) {
    const y = clamp(exitY, frame.top + 2, low);
    const rim = pointOnCircle(spot, side, y);
    const leader = dedupePoints([
      rim,
      { x: side, y: rim.y },
      { x: side, y: high },
      { x: labelX, y: high },
      { x: labelX, y: slot.mid },
      { x: labelX + 1, y: slot.mid },
    ]);
    if (pathFits(leader, spot, circles, taken)) return leader;
  }
  return null;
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
  let attempts = 0;
  const search = (index: number, previousLane: number): boolean => {
    if (index >= slots.length) return true;
    if (attempts > 300) return false;
    const slot = slots[index];
    if (!slot) return false;
    for (const lane of laneChoices(slot, previousLane, labelX, circles, [...taken, ...local], frame)) {
      attempts += 1;
      chosen.set(slot.spot.id, lane.leader);
      local.push(lane.leader);
      if (search(index + 1, lane.x)) return true;
      local.pop();
      chosen.delete(slot.spot.id);
    }
    return false;
  };
  if (!search(0, frame.left)) return null;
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
      const leader =
        risen && pathOk(risen, spot, circles, paths, 0.2)
          ? risen
          : shelfLeader(spot, upX, labelX, slot.mid, circles, paths);
      if (leader) found.push({ x: upX, leader });
    }
  }
  return found;
}

function shelfLeader(
  spot: LabelSpot,
  upX: number,
  labelX: number,
  labelMid: number,
  circles: readonly CircleMark[],
  paths: LeaderPoint[][],
): LeaderPoint[] | null {
  const floor = spot.cy + spot.radius + 2;
  for (let shelf = floor; shelf <= floor + 36; shelf += 2) {
    if (
      rasterHits({ x: spot.cx, y: shelf }, { x: upX, y: shelf }, spot.id) ||
      rasterHits({ x: upX, y: shelf }, { x: upX, y: labelMid }, spot.id) ||
      rasterHits({ x: upX, y: labelMid }, { x: labelX, y: labelMid }, spot.id)
    ) {
      continue;
    }
    const rim = pointOnCircle(spot, spot.cx, shelf + 20);
    const leader = dedupePoints([
      rim,
      { x: spot.cx, y: shelf },
      { x: upX, y: shelf },
      { x: upX, y: labelMid },
      { x: labelX, y: labelMid },
    ]);
    if (pathOk(leader, spot, circles, paths, 0.2)) return leader;
  }
  return null;
}

function riseLeader(spot: LabelSpot, upX: number, labelX: number, labelMid: number): LeaderPoint[] {
  const above = labelMid < spot.cy;
  const rim = pointOnCircle(spot, upX, above ? spot.cy - spot.radius - 20 : spot.cy + spot.radius + 20);
  return dedupePoints([rim, { x: upX, y: rim.y }, { x: upX, y: labelMid }, { x: labelX, y: labelMid }]);
}

/** Rett strek fra sirkelkanten til venstre kant av etiketten. */
function directLeader(spot: LabelSpot, labelX: number, labelMid: number): LeaderPoint[] {
  return [pointOnCircle(spot, labelX, labelMid), { x: labelX, y: labelMid }];
}

type ColumnSlot = { spot: LabelSpot; y: number; mid: number };

function leaderFor(
  slot: ColumnSlot,
  labelX: number,
  circles: readonly CircleMark[],
  paths: LeaderPoint[][],
  frame: PlotBox,
): LeaderPoint[] | null {
  const direct = directLeader(slot.spot, labelX, slot.mid);
  if (pathOk(direct, slot.spot, circles, paths, 0.4)) return direct;
  return gridLeader(slot.spot, labelX, slot.mid, circles, paths, frame);
}

/** Finner en strek gjennom ledig plass når den rette linjen treffer en annen sirkel. */
function gridLeader(
  spot: LabelSpot,
  labelX: number,
  labelMid: number,
  circles: readonly CircleMark[],
  taken: LeaderPoint[][],
  frame: PlotBox,
): LeaderPoint[] | null {
  const span = Math.max(labelX - frame.left, frame.bottom - frame.top, 1);
  // Ett piksel per rute gjør søket til titalls sekunder på et bredt skrivebord.
  const step = Math.max(4, Math.ceil(span / 72));
  const minX = frame.left;
  const minY = frame.top;
  const cols = Math.max(1, Math.floor((labelX - minX) / step));
  const rows = Math.max(1, Math.floor((frame.bottom - minY) / step) + 1);
  const at = (col: number, row: number) => ({ x: minX + col * step, y: minY + row * step });
  const index = (col: number, row: number) => row * cols + col;
  const blocked = new Uint8Array(cols * rows);
  const mark = (x: number, y: number) => {
    const col = Math.round((x - minX) / step);
    const row = Math.round((y - minY) / step);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    blocked[index(col, row)] = 1;
  };
  for (const circle of circles) {
    if (circle.id === spot.id) continue;
    const pad = Math.max(0, circle.radius - 0.05);
    for (let y = circle.cy - pad; y <= circle.cy + pad; y += step) {
      for (let x = circle.cx - pad; x <= circle.cx + pad; x += step) {
        if ((x - circle.cx) ** 2 + (y - circle.cy) ** 2 <= pad * pad) mark(x, y);
      }
    }
  }
  for (const path of taken) {
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1];
      const to = path[i];
      if (!from || !to) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const pieces = Math.max(1, Math.ceil(length / (step / 2)));
      for (let piece = 0; piece <= pieces; piece += 1) {
        const t = piece / pieces;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        mark(x, y);
      }
    }
  }
  for (let y = spot.cy - spot.radius + step; y <= spot.cy + spot.radius - step; y += step) {
    for (let x = spot.cx - spot.radius + step; x <= spot.cx + spot.radius - step; x += step) {
      if ((x - spot.cx) ** 2 + (y - spot.cy) ** 2 < (spot.radius - 1) ** 2) mark(x, y);
    }
  }

  const goalC = cols - 1;
  const goalR = clamp(Math.round((labelMid - minY) / step), 0, rows - 1);
  const starts: number[] = [];
  for (let turn = 0; turn < 16; turn += 1) {
    const angle = (turn / 16) * Math.PI * 2;
    const px = spot.cx + Math.cos(angle) * (spot.radius + step);
    const py = spot.cy + Math.sin(angle) * (spot.radius + step);
    const rim = pointOnCircle(spot, px, py);
    const buried = circles.some(
      (circle) => circle.id !== spot.id && Math.hypot(rim.x - circle.cx, rim.y - circle.cy) < circle.radius - 0.15,
    );
    if (buried) continue;
    const col = Math.round((px - minX) / step);
    const row = Math.round((py - minY) / step);
    if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
    const id = index(col, row);
    if (blocked[id]) continue;
    starts.push(id);
  }
  if (starts.length === 0) return null;
  let goal = index(goalC, goalR);
  if (blocked[goal]) {
    let found = -1;
    for (let delta = 1; delta < 8 && found < 0; delta += 1) {
      for (const row of [goalR - delta, goalR + delta]) {
        if (row < 0 || row >= rows || blocked[index(goalC, row)]) continue;
        found = index(goalC, row);
        break;
      }
    }
    if (found < 0) return null;
    goal = found;
  }

  const dist = new Float64Array(cols * rows).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(cols * rows).fill(-1);
  const heap: { id: number; cost: number }[] = [];
  const push = (id: number, cost: number) => {
    heap.push({ id, cost });
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const parentItem = heap[parent];
      const item = heap[i];
      if (!parentItem || !item || parentItem.cost <= item.cost) break;
      heap[parent] = item;
      heap[i] = parentItem;
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (!top || !last || heap.length === 0) return top;
    heap[0] = last;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let best = i;
      if (left < heap.length && (heap[left]?.cost ?? 0) < (heap[best]?.cost ?? 0)) best = left;
      if (right < heap.length && (heap[right]?.cost ?? 0) < (heap[best]?.cost ?? 0)) best = right;
      if (best === i) break;
      const swap = heap[best];
      const current = heap[i];
      if (!swap || !current) break;
      heap[best] = current;
      heap[i] = swap;
      i = best;
    }
    return top;
  };

  for (const start of starts) {
    dist[start] = 0;
    push(start, 0);
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  let guard = cols * rows * 8;
  while (heap.length > 0 && guard > 0) {
    const nextItem = pop();
    if (!nextItem || nextItem.cost !== dist[nextItem.id]) continue;
    guard -= 1;
    const current = nextItem.id;
    if (current === goal) break;
    const col = current % cols;
    const row = Math.floor(current / cols);
    const base = nextItem.cost;
    for (const [dc, dr] of dirs) {
      const nextC = col + dc;
      const nextR = row + dr;
      if (nextC < 0 || nextR < 0 || nextC >= cols || nextR >= rows) continue;
      const next = index(nextC, nextR);
      if (blocked[next]) continue;
      if (!stepClears(at(col, row), at(nextC, nextR), spot, circles)) continue;
      const nextX = minX + nextC * step;
      const nextY = minY + nextR * step;
      const yGap = Math.abs(nextY - labelMid);
      const rightOfStart = Math.max(0, nextX - spot.cx - spot.radius);
      const cost = base + 1 + yGap * 0.2 + (yGap < 6 ? 0 : rightOfStart * 0.8);
      if (cost >= (dist[next] ?? Number.POSITIVE_INFINITY)) continue;
      dist[next] = cost;
      prev[next] = current;
      push(next, cost);
    }
  }
  if ((dist[goal] ?? Number.POSITIVE_INFINITY) === Number.POSITIVE_INFINITY) return null;
  const cells: LeaderPoint[] = [];
  for (let cursor = goal; cursor >= 0; cursor = prev[cursor] ?? -1) {
    cells.push(at(cursor % cols, Math.floor(cursor / cols)));
    if (prev[cursor] === -1) break;
  }
  cells.reverse();
  const first = cells[0];
  if (!first) return null;
  const start = pointOnCircle(spot, first.x, first.y);
  const leader = dedupePoints([start, ...cells, { x: labelX, y: labelMid }]);
  return pathOk(leader, spot, circles, taken, -0.2) ? leader : null;
}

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

interface CircleGrid {
  cell: number;
  maxRadius: number;
  buckets: Map<number, CircleMark[]>;
}

/** Bygges én gang per plassering. Søket spør bare bøtter nær streken, ikke alle sirklene. */
let circleGrid: CircleGrid | null = null;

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

function buildOccupancy(circles: readonly CircleMark[]): Occupancy {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const circle of circles) {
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
  const owners = new Uint16Array(cols * rows);
  const shared = new Uint8Array(cols * rows);
  const ids = circles.map((circle) => circle.id);
  circles.forEach((circle, circleIndex) => {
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
  const nextX = new Int32Array(cols * rows);
  const nextY = new Int32Array(cols * rows);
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

function buildCircleGrid(circles: readonly CircleMark[]): CircleGrid {
  const cell = 32;
  const buckets = new Map<number, CircleMark[]>();
  let maxRadius = 0;
  for (const circle of circles) {
    if (circle.radius > maxRadius) maxRadius = circle.radius;
    const key = bucketKey(circle.cx, circle.cy, cell);
    const list = buckets.get(key);
    if (list) list.push(circle);
    else buckets.set(key, [circle]);
  }
  return { cell, maxRadius, buckets };
}

function bucketKey(x: number, y: number, cell: number): number {
  return (Math.floor(x / cell) + 10000) * 20001 + (Math.floor(y / cell) + 10000);
}

function hitsNearby(
  grid: CircleGrid,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  selfId: string,
  hit: (circle: CircleMark) => boolean,
): boolean {
  const { cell } = grid;
  const col0 = Math.floor(minX / cell) - 1;
  const col1 = Math.floor(maxX / cell) + 1;
  const row0 = Math.floor(minY / cell) - 1;
  const row1 = Math.floor(maxY / cell) + 1;
  for (let row = row0; row <= row1; row += 1) {
    for (let col = col0; col <= col1; col += 1) {
      const list = grid.buckets.get((col + 10000) * 20001 + (row + 10000));
      if (!list) continue;
      for (const circle of list) {
        if (circle.id === selfId) continue;
        if (hit(circle)) return true;
      }
    }
  }
  return false;
}

function stepClears(from: LeaderPoint, to: LeaderPoint, spot: LabelSpot, circles: readonly CircleMark[]): boolean {
  if (segmentDistance(spot.cx, spot.cy, from.x, from.y, to.x, to.y) < spot.radius - 0.35) return false;
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const near = (circle: CircleMark) => {
    if (Math.hypot(midX - circle.cx, midY - circle.cy) > circle.radius + 4) return false;
    return segmentDistance(circle.cx, circle.cy, from.x, from.y, to.x, to.y) < circle.radius - 0.05;
  };
  const grid = circleGrid;
  if (!grid) {
    for (const circle of circles) {
      if (circle.id === spot.id) continue;
      if (near(circle)) return false;
    }
    return true;
  }
  const reach = grid.maxRadius + 4;
  return !hitsNearby(grid, midX - reach, midY - reach, midX + reach, midY + reach, spot.id, near);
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
