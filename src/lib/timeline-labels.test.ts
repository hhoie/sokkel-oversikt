import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { knownName } from "./discovery-name.ts";
import { logDomain } from "./chart-domain.ts";
import {
  laneShouldAdjust,
  LANE_ADJUST_LIMIT,
  placeLabels,
  settleChartLane,
  type CircleMark,
  type LabelSpot,
  type PlacedLabel,
  type PlotBox,
} from "./timeline-labels.ts";

/**
 * De ti største, med funnår. Avstander og radier følger grafen:
 * Troll, Oseberg og Snorre ligger oppå hverandre i 1979.
 * Åsgard er feltet som også rommer Midgard.
 */
const FIELDS = [
  { id: "Troll", year: 1979, radius: 17.9, cy: 13 },
  { id: "Statfjord", year: 1974, radius: 11.2, cy: 37 },
  { id: "Ekofisk", year: 1969, radius: 11.2, cy: 37 },
  { id: "Oseberg", year: 1979, radius: 10.1, cy: 42 },
  { id: "Åsgard", year: 1981, radius: 9, cy: 48 },
  { id: "Gullfaks", year: 1978, radius: 8.6, cy: 50 },
  { id: "Snorre", year: 1979, radius: 7.7, cy: 56 },
  { id: "Snøhvit", year: 1984, radius: 6.9, cy: 61 },
  { id: "Ormen Lange", year: 1997, radius: 7.9, cy: 55 },
  { id: "Johan Sverdrup", year: 2010, radius: 8.6, cy: 50 },
] as const;

/** Umerkede sirkler som etiketter og streker ikke får legge seg på. */
const NEARBY = [
  { id: "Sleipner Vest", year: 1974, radius: 6.1, cy: 67 },
  { id: "Valhall", year: 1975, radius: 5.9, cy: 69 },
  { id: "Gullfaks Sør", year: 1978, radius: 6, cy: 68 },
  { id: "Sleipner Øst", year: 1981, radius: 4.6, cy: 81 },
  { id: "liten-1983", year: 1983, radius: 4.1, cy: 87 },
  { id: "Draugen", year: 1984, radius: 5.4, cy: 74 },
  { id: "Heidrun", year: 1985, radius: 6.9, cy: 62 },
] as const;

const CLUSTER = ["Statfjord", "Gullfaks", "Troll", "Oseberg", "Snorre", "Åsgard", "Snøhvit"] as const;

test("alle ti peker på sin egen sirkel, innenfor rammen, uten å ligge på en annen", () => {
  for (const width of [960, 720, 420, 360]) {
    const laid = layout(width);
    assert.ok(laid.placement.topLane > 0, `mangler kolonne ved bredde ${width}`);
    try {
      assertTen(laid, width);
    } catch (error) {
      throw new Error(`bredde ${width}: ${error instanceof Error ? error.message : error}`);
    }
  }
});

test("klyngen står i en kolonne sortert etter x, så strekene ikke krysser", () => {
  for (const width of [960, 720, 420, 360]) {
    const laid = layout(width);
    const anchor = laid.placement.labels.find((label) => label.id === "Troll");
    assert.ok(anchor);
    const column = laid.placement.labels.filter((label) => Math.abs(label.x - anchor.x) < 1.5);
    for (const id of CLUSTER) {
      if (id === "Snorre" || id === "Snøhvit" || id === "Åsgard" || (id === "Gullfaks" && width <= 420)) continue;
      assert.ok(
        column.some((label) => label.id === id),
        `${id} er ikke i kolonnen ved bredde ${width}`,
      );
    }
    const byCircleX = [...column].sort(
      (a, b) => (laid.byId.get(a.id)?.cx ?? 0) - (laid.byId.get(b.id)?.cx ?? 0) || (laid.byId.get(a.id)?.cy ?? 0) - (laid.byId.get(b.id)?.cy ?? 0),
    );
    for (let index = 1; index < byCircleX.length; index += 1) {
      const previous = byCircleX[index - 1];
      const current = byCircleX[index];
      assert.ok(previous && current);
      assert.ok(current.y >= previous.y - 0.5, `${current.id} står over ${previous.id} ved bredde ${width}`);
    }
  }
});

test("Gullfaks peker ikke på den lille sirkelen fra 1983", () => {
  const { placement, byId, obstacles } = layout(720);
  const gullfaks = placement.labels.find((label) => label.id === "Gullfaks");
  const decoy = obstacles.find((circle) => circle.id === "liten-1983");
  assert.ok(gullfaks);
  assert.ok(decoy);
  assert.equal(hitsCircle(decoy, gullfaks), false);
  assert.equal(pathHits(gullfaks, decoy), false);
  assert.ok(onOwnCircle(gullfaks, byId.get("Gullfaks")));
  const start = gullfaks.leader[0];
  assert.ok(start);
  assert.ok(Math.hypot(start.x - decoy.cx, start.y - decoy.cy) > decoy.radius + 2);
});

test("Snorre og Snøhvit har egen strek eller vises ved hover, aldri på feil sirkel", () => {
  for (const width of [720, 360]) {
    const { placement, byId } = layout(width);
    const troll = byId.get("Troll");
    assert.ok(troll);
    for (const id of ["Snorre", "Snøhvit"] as const) {
      const label = placement.labels.find((item) => item.id === id);
      if (!label) continue;
      assert.ok(onOwnCircle(label, byId.get(id)), `${id} @ ${width}`);
      const start = label.leader[0];
      assert.ok(start);
      assert.ok(Math.hypot(start.x - troll.cx, start.y - troll.cy) > troll.radius + 0.4, `${id} starter i Troll @ ${width}`);
      assert.ok(leaderLength(label) > 8, `${id} sin strek er usynlig @ ${width}`);
    }
  }
});

test("bred graf med mange sirkler plasserer etikettene med en gang", () => {
  const width = 1280;
  const probe = placeLabels(fields(width, 40), box(width, 40));
  const top = probe.topLane + 16;
  const plot = box(width, top);
  const frame: PlotBox = { left: plot.left, top: 2, right: plot.right, bottom: plot.bottom };
  const spots = fields(width, top);
  const circles: CircleMark[] = [...spots];
  // Tett nok til at rette streker treffer andre sirkler, som på Funn-fanen.
  let index = 0;
  for (let x = plot.left + 8; x < plot.right - 8; x += 22) {
    for (let y = plot.top + 10; y < plot.bottom - 8; y += 22) {
      circles.push({ id: `ekstra-${index}`, cx: x, cy: y, radius: 8 });
      index += 1;
    }
  }
  const started = performance.now();
  const placement = placeLabels(spots, plot, circles, frame);
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 500, `tok ${elapsed.toFixed(0)} ms`);
  assert.ok(placement.labels.length >= 6, `bare ${placement.labels.length} etiketter`);
});

test("de 218 størrelsene på sokkelen plasseres med en gang", () => {
  const file = JSON.parse(readFileSync(new URL("../../public/data/discoveries.json", import.meta.url), "utf8")) as {
    sizes: { id: string; name: string; year: number; oe: number }[];
  };
  const width = 1280;
  const ranked = file.sizes.filter((row) => row.oe > 0).sort((a, b) => b.oe - a.oe);
  const labeled = new Set(ranked.slice(0, 10).map((row) => row.id));
  const min = Math.min(...ranked.map((row) => row.oe));
  const max = Math.max(...ranked.map((row) => row.oe));
  const y0 = Math.log(Math.max(min / 2, 0.05));
  const y1 = Math.log(max * 1.7);
  const yearMin = Math.min(...ranked.map((row) => row.year)) - 2;
  const yearMax = Math.max(...ranked.map((row) => row.year)) + 2;
  const plot: PlotBox = { left: 52, top: 150, right: width - 12, bottom: 476 };
  const frame: PlotBox = { left: plot.left, top: 2, right: width - 4, bottom: plot.bottom };
  const circles: CircleMark[] = [];
  const spots: LabelSpot[] = [];
  for (const row of ranked) {
    const cx = plot.left + ((row.year - yearMin) / (yearMax - yearMin)) * (plot.right - plot.left);
    const cy = plot.bottom - ((Math.log(row.oe) - y0) / (y1 - y0)) * (plot.bottom - plot.top);
    const radius = Math.sqrt(row.oe) * 0.42;
    const circle = { id: row.id, cx, cy, radius };
    circles.push(circle);
    if (!labeled.has(row.id)) continue;
    const label = knownName(row.name) ?? row.name;
    spots.push({ ...circle, label, width: label.length * 6.6 + 4 });
  }
  const started = performance.now();
  const placement = placeLabels(spots, plot, circles, frame);
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 50, `tok ${elapsed.toFixed(0)} ms`);
  for (const label of placement.labels) {
    const spot = spots.find((item) => item.id === label.id);
    assert.ok(spot, label.label);
    assert.ok(staysAbove(label, spot), `${label.label} går under eller rundt sirklene`);
  }
  const above = placement.labels.filter((label) => label.y + 14 <= plot.top + 1);
  const anchor = above[0];
  assert.ok(anchor, "kolonnen mangler");
  const column = above.filter((label) => Math.abs(label.x - anchor.x) < 1.5);
  const bottom = Math.max(...column.map((label) => label.y + 14));
  assert.ok(plot.top - bottom <= 20, `tomrom under kolonnen er ${plot.top - bottom} px`);
});

test("produkt, havområde og bredde plasseres på under 50 ms", () => {
  const file = JSON.parse(readFileSync(new URL("../../public/data/discoveries.json", import.meta.url), "utf8")) as {
    sizes: { id: string; name: string; year: number; area: string; oil: number; gas: number; oe: number }[];
  };
  const products = [
    { id: "olje", key: "oil" },
    { id: "gass", key: "gas" },
    { id: "totalt", key: "oe" },
  ] as const;
  const areas = [
    { id: "alle", label: "alle" },
    { id: "NORTH SEA", label: "Nordsjøen" },
    { id: "NORWEGIAN SEA", label: "Norskehavet" },
    { id: "BARENTS SEA", label: "Barentshavet" },
  ] as const;
  const widths = [360, 390, 768, 1280];
  const slow: string[] = [];
  for (const product of products) {
    for (const area of areas) {
      const ranked = file.sizes.filter((row) => {
        if (row[product.key] <= 0) return false;
        return area.id === "alle" || row.area === area.id;
      });
      for (const width of widths) {
        const name = `${product.id} × ${area.label} × ${width} px`;
        let plotTop = 28;
        let previousLane = -1;
        let slowest = 0;
        let settled: ReturnType<typeof timeChart> | null = null;
        let steps = 0;
        for (; steps < 5; steps += 1) {
          const run = timeChart(ranked, product.key, width, plotTop);
          slowest = Math.max(slowest, run.ms);
          settled = run;
          if (steps > 0 && Math.abs(run.topLane - previousLane) <= 4) break;
          previousLane = run.topLane;
          plotTop = Math.max(28, run.topLane + 4);
        }
        if (slowest >= 50) slow.push(`${name}: ${slowest.toFixed(1)} ms`);
        if (steps >= 5) slow.push(`${name}: marginen stabiliserte seg ikke`);
        if (!settled) continue;
        const above = settled.labels.filter((label) => label.y + 14 <= settled.plot.top + 1);
        for (const label of above) {
          const spot = settled.spots.find((item) => item.id === label.id);
          if (!spot) continue;
          if (!staysAbove(label, spot)) slow.push(`${name}: ${label.label} går under eller rundt sirklene`);
        }
        if (above.length > 1) {
          const ordered = [...above].sort((a, b) => a.y - b.y);
          for (let index = 1; index < ordered.length; index += 1) {
            const previous = ordered[index - 1];
            const current = ordered[index];
            if (!previous || !current || Math.abs(previous.x - current.x) > 1.5) continue;
            if (current.y - previous.y > 22) slow.push(`${name}: tomrom mellom ${previous.label} og ${current.label}`);
          }
          const bottom = Math.max(...above.map((label) => label.y + 14));
          if (settled.plot.top - bottom > 20) slow.push(`${name}: tomrom under kolonnen er ${settled.plot.top - bottom} px`);
        }
      }
    }
  }
  assert.deepEqual(slow, [], slow.join("\n"));
});

function staysAbove(label: PlacedLabel, spot: { cy: number; radius: number }): boolean {
  const floor = spot.cy + spot.radius + 8;
  return label.leader.every((point) => point.y <= floor);
}

function timeChart(
  ranked: { id: string; name: string; year: number; oil: number; gas: number; oe: number }[],
  key: "oil" | "gas" | "oe",
  width: number,
  plotTop: number,
): { ms: number; topLane: number; labels: PlacedLabel[]; spots: LabelSpot[]; plot: PlotBox } {
  const plot: PlotBox = { left: 52, top: plotTop, right: width - 12, bottom: plotTop + 308 };
  if (ranked.length === 0) return { ms: 0, topLane: 0, labels: [], spots: [], plot };
  const labeled = new Set([...ranked].sort((a, b) => b[key] - a[key]).slice(0, 10).map((row) => row.id));
  const values = ranked.map((row) => row[key]);
  const low = Math.log(Math.max(Math.min(...values) / 2, 0.05));
  const high = Math.log(Math.max(...values) * 1.7);
  const yearMin = Math.min(...ranked.map((row) => row.year)) - 2;
  const yearMax = Math.max(...ranked.map((row) => row.year)) + 2;
  const frame: PlotBox = { left: plot.left, top: 2, right: width - 4, bottom: plot.bottom };
  const span = Math.max(yearMax - yearMin, 1);
  const circles: CircleMark[] = [];
  const spots: LabelSpot[] = [];
  for (const row of ranked) {
    const value = row[key];
    const cx = plot.left + ((row.year - yearMin) / span) * (plot.right - plot.left);
    const cy = plot.bottom - ((Math.log(value) - low) / (high - low)) * (plot.bottom - plot.top);
    const circle = { id: row.id, cx, cy, radius: Math.sqrt(value) * 0.42 };
    circles.push(circle);
    if (!labeled.has(row.id)) continue;
    const label = knownName(row.name) ?? row.name;
    spots.push({ ...circle, label, width: label.length * 6.6 + 4 });
  }
  const started = performance.now();
  const placement = placeLabels(spots, plot, circles, frame);
  return { ms: performance.now() - started, topLane: placement.topLane, labels: placement.labels, spots, plot };
}

function layout(width: number) {
  const probe = placeLabels(fields(width, 40), box(width, 40), undefined, box(width, 40));
  const top = probe.topLane + 16;
  const plot = box(width, top);
  const frame: PlotBox = { left: plot.left, top: 2, right: plot.right, bottom: plot.bottom };
  const spots = fields(width, top);
  const obstacles = nearby(width, top);
  const placement = placeLabels(spots, plot, [...spots, ...obstacles], frame);
  const byId = new Map(spots.map((spot) => [spot.id, spot]));
  return { placement, byId, obstacles, plot, frame };
}

function assertTen(
  {
    placement,
    byId,
    obstacles,
    frame,
  }: {
    placement: ReturnType<typeof placeLabels>;
    byId: Map<string, LabelSpot>;
    obstacles: CircleMark[];
    frame: PlotBox;
  },
  width: number,
) {
  const optional = new Set(width <= 420 ? ["Snorre", "Snøhvit", "Gullfaks", "Åsgard"] : ["Snorre", "Snøhvit", "Åsgard"]);
  const required = FIELDS.filter((field) => !optional.has(field.id));
  for (const field of required) {
    assert.ok(
      placement.labels.some((label) => label.id === field.id),
      `${field.id} mangler ved bredde ${width}`,
    );
  }
  for (const field of FIELDS) {
    if (!placement.labels.some((label) => label.id === field.id)) continue;
    const label = placement.labels.find((item) => item.id === field.id);
    const spot = byId.get(field.id);
    assert.ok(label, field.id);
    assert.ok(spot);
    assert.ok(label.leader.length >= 2, field.id);
    assert.ok(leaderLength(label) >= 4, `${field.id} mangler synlig strek`);
    assert.ok(onOwnCircle(label, spot), `${field.id} er ikke koblet til sin sirkel`);
    assert.ok(staysAbove(label, spot), `${field.id} går under eller rundt sirklene`);
    assert.ok(onLabelEdge(label, spot), `${field.id} sin strek treffer ikke etiketten`);
    assert.ok(label.x >= frame.left - 1 && label.y >= frame.top - 1, `${field.id} utenfor rammen`);
    assert.ok(label.x + spot.width <= frame.right + 1 && label.y + 14 <= frame.bottom + 1, `${field.id} utenfor rammen`);
    for (const other of [...byId.values(), ...obstacles]) {
      if (other.id === spot.id) continue;
      assert.equal(hitsCircle(other, label), false, `${field.id} ligger på ${other.id}`);
      assert.equal(pathHits(label, other), false, `${field.id} sin strek går gjennom ${other.id}`);
      const start = label.leader[0];
      assert.ok(start);
      assert.ok(
        Math.hypot(start.x - other.cx, start.y - other.cy) > other.radius - 0.2,
        `${field.id} starter inni ${other.id}`,
      );
    }
  }
  for (let i = 0; i < placement.labels.length; i += 1) {
    for (let j = i + 1; j < placement.labels.length; j += 1) {
      const a = placement.labels[i];
      const b = placement.labels[j];
      if (!a || !b) continue;
      const aw = (byId.get(a.id)?.width ?? 0);
      const bw = (byId.get(b.id)?.width ?? 0);
      const overlap = a.x < b.x + bw && a.x + aw > b.x && a.y < b.y + 14 && a.y + 14 > b.y;
      assert.equal(overlap, false, `${a.id} overlapper ${b.id}`);
    }
  }
  const crossing = crossingPair(placement.labels);
  assert.equal(crossing, "", crossing);
}

test("den målte grafen ved 576 px har korte streker, eller ingen etikett", () => {
  const plot: PlotBox = { left: 52, top: 150, right: 564, bottom: 428 };
  const frame: PlotBox = { left: 52, top: 2, right: 572, bottom: 428 };
  const named = [
    { id: "Troll", cx: 167.6, cy: 163.4, radius: 17.9, width: 21 },
    { id: "Statfjord", cx: 126.3, cy: 186.8, radius: 11.2, width: 43 },
    { id: "Ekofisk", cx: 85, cy: 187.1, radius: 11.2, width: 35 },
    { id: "Oseberg", cx: 167.6, cy: 192.3, radius: 10.1, width: 42 },
    { id: "Åsgard", cx: 184.1, cy: 198.1, radius: 9, width: 40 },
    { id: "Johan Sverdrup", cx: 423.6, cy: 200.2, radius: 8.6, width: 77 },
    { id: "Gullfaks", cx: 159.4, cy: 200.3, radius: 8.6, width: 40 },
    { id: "Ormen Lange", cx: 316.3, cy: 204.8, radius: 7.9, width: 67 },
    { id: "Snorre", cx: 167.6, cy: 205.9, radius: 7.7, width: 33 },
    { id: "Snøhvit", cx: 208.9, cy: 211.4, radius: 6.9, width: 38 },
  ];
  const obstacles: CircleMark[] = [
    { id: "eld", cx: 93.3, cy: 217.5, radius: 6.1 },
    { id: "sleipner-vest", cx: 126.3, cy: 217.2, radius: 6.1 },
    { id: "valhall", cx: 134.6, cy: 219.2, radius: 5.9 },
    { id: "gullfaks-sor", cx: 159.4, cy: 218.3, radius: 6 },
    { id: "sleipner-ost", cx: 184.1, cy: 231.5, radius: 4.6 },
    { id: "liten-1983", cx: 200.6, cy: 237.2, radius: 4.1 },
    { id: "draugen", cx: 208.9, cy: 224, radius: 5.4 },
    { id: "heidrun", cx: 217.2, cy: 211.6, radius: 6.9 },
    { id: "ormen-small", cx: 291.5, cy: 225.3, radius: 5.2 },
  ];
  const spots: LabelSpot[] = named.map((field) => ({ ...field, label: field.id }));
  const circles = [...spots.map(({ width: _width, label: _label, ...circle }) => circle), ...obstacles];
  const placement = placeLabels(spots, plot, circles, frame);
  for (const field of spots) {
    const label = placement.labels.find((item) => item.id === field.id);
    if (!label) continue;
    assert.ok(onOwnCircle(label, field), field.id);
    assert.ok(staysAbove(label, field), `${field.id} går under eller rundt sirklene`);
    assert.equal(pathHits(label, field), false, field.id);
    for (const other of [...spots, ...obstacles]) {
      if (other.id === field.id) continue;
      assert.equal(hitsCircle(other, label), false, `${field.id} ligger på ${other.id}`);
      assert.equal(pathHits(label, other), false, `${field.id} sin strek går gjennom ${other.id}`);
    }
  }
  assert.equal(crossingPair(placement.labels), "");
  for (const id of CLUSTER) {
    const label = placement.labels.find((item) => item.id === id);
    if (!label) continue;
    const end = label.leader.at(-1);
    const before = label.leader.at(-2);
    assert.ok(end && before);
    assert.ok(Math.abs(end.y - before.y) < 0.5, `${id} mangler vannrett strek inn til etiketten`);
  }
});

function fields(width: number, plotTop: number): LabelSpot[] {
  const plot = box(width, plotTop);
  return FIELDS.map((field) => ({
    id: field.id,
    label: field.id,
    cx: xOf(field.year, plot),
    cy: plotTop + field.cy,
    radius: field.radius,
    width: field.id.length * 6.6 + 4,
  }));
}

function nearby(width: number, plotTop: number): CircleMark[] {
  const plot = box(width, plotTop);
  return NEARBY.map((field) => ({
    id: field.id,
    cx: xOf(field.year, plot),
    cy: plotTop + field.cy,
    radius: field.radius,
  }));
}

function box(width: number, top: number): PlotBox {
  return { left: 48, top, right: width - 12, bottom: top + 250 };
}

function xOf(year: number, plot: PlotBox): number {
  return plot.left + ((year - 1965) / 62) * (plot.right - plot.left);
}

function onOwnCircle(label: PlacedLabel, spot: LabelSpot | undefined): boolean {
  const start = label.leader[0];
  if (!start || !spot) return false;
  return Math.abs(Math.hypot(start.x - spot.cx, start.y - spot.cy) - spot.radius) < 1.5;
}

function onLabelEdge(label: PlacedLabel, spot: LabelSpot): boolean {
  const end = label.leader[label.leader.length - 1];
  if (!end) return false;
  const left = label.x - 1;
  const right = label.x + spot.width + 1;
  const top = label.y - 1;
  const bottom = label.y + 15;
  const onSide = Math.abs(end.x - label.x) < 1.5 || Math.abs(end.x - (label.x + spot.width)) < 1.5;
  const onTop = Math.abs(end.y - label.y) < 1.5 || Math.abs(end.y - (label.y + 14)) < 1.5;
  return end.x >= left && end.x <= right && end.y >= top && end.y <= bottom && (onSide || onTop);
}

function hitsCircle(circle: { cx: number; cy: number; radius: number }, label: PlacedLabel): boolean {
  const width = label.label.length * 6.6 + 4;
  const nearestX = Math.max(label.x, Math.min(circle.cx, label.x + width));
  const nearestY = Math.max(label.y, Math.min(circle.cy, label.y + 14));
  return (circle.cx - nearestX) ** 2 + (circle.cy - nearestY) ** 2 < (circle.radius + 1) ** 2;
}

function pathHits(label: PlacedLabel, spot: { cx: number; cy: number; radius: number }): boolean {
  for (let index = 1; index < label.leader.length; index += 1) {
    const from = label.leader[index - 1];
    const to = label.leader[index];
    if (!from || !to) continue;
    if (distance(spot.cx, spot.cy, from.x, from.y, to.x, to.y) < spot.radius - 0.25) return true;
  }
  return false;
}

function leaderLength(label: PlacedLabel): number {
  let length = 0;
  for (let index = 1; index < label.leader.length; index += 1) {
    const from = label.leader[index - 1];
    const to = label.leader[index];
    if (!from || !to) continue;
    length += Math.hypot(to.x - from.x, to.y - from.y);
  }
  return length;
}

function crossingPair(labels: PlacedLabel[]): string {
  const segments = labels.flatMap((label) =>
    label.leader.slice(1).map((to, index) => ({ from: label.leader[index], to, id: label.id })),
  );
  for (let i = 0; i < segments.length; i += 1) {
    for (let j = i + 1; j < segments.length; j += 1) {
      const a = segments[i];
      const b = segments[j];
      if (!a?.from || !a.to || !b?.from || !b.to || a.id === b.id) continue;
      if (crosses(a.from, a.to, b.from, b.to)) return `${a.id} krysser ${b.id}`;
    }
  }
  return "";
}

function crosses(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): boolean {
  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function cross(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

test("tomt utvalg, ett punkt og ugyldige tall kaster ikke", () => {
  const plot: PlotBox = { left: 40, top: 40, right: 320, bottom: 320 };
  assert.deepEqual(placeLabels([], plot), { labels: [], topLane: 0 });

  const one: LabelSpot = { id: "A", cx: 120, cy: 180, radius: 8, label: "Alene", width: 40 };
  const single = placeLabels([one], plot);
  assert.equal(single.labels.length, 1);
  assert.ok((single.labels[0]?.leader.length ?? 0) >= 2);
  assert.ok(Number.isFinite(single.topLane));

  const broken: LabelSpot = { id: "x", cx: Number.NaN, cy: 10, radius: 4, label: "X", width: 20 };
  assert.deepEqual(placeLabels([broken], plot).labels, []);
  assert.deepEqual(placeLabels([one], { ...plot, left: Number.NaN }).labels, []);

  const huge: LabelSpot = { id: "h", cx: 0, cy: 0, radius: 900_000, label: "H", width: 20 };
  const oversized = placeLabels([huge], plot);
  assert.ok(Array.isArray(oversized.labels));
  assert.ok(Number.isFinite(oversized.topLane));
});

test("sikkerhetsgrensen stopper plasseringen uten å kaste, og neste kall starter på nytt", () => {
  const plot: PlotBox = { left: 52, top: 40, right: 360, bottom: 340 };
  const frame: PlotBox = { left: 8, top: 2, right: 370, bottom: 340 };
  const spots: LabelSpot[] = Array.from({ length: 12 }, (_, index) => ({
    id: `s${index}`,
    cx: 80 + index * 6,
    cy: 220,
    radius: 12,
    label: `Navn ${index}`,
    width: 52,
  }));
  const started = performance.now();
  const placed = placeLabels(spots, plot, spots, frame);
  assert.ok(performance.now() - started < 50, "plasseringen brukte mer enn 50 ms");
  assert.ok(Number.isFinite(placed.topLane) && placed.topLane >= 0);
  for (const label of placed.labels) {
    assert.ok(label.leader.length >= 2);
    for (const point of label.leader) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
    }
  }
  const again = placeLabels(spots, plot, spots, frame);
  assert.deepEqual(
    again.labels.map((label) => label.id),
    placed.labels.map((label) => label.id),
  );
});

test("høyden justeres bare et fast antall ganger", () => {
  assert.equal(laneShouldAdjust(0, 20, 0), true);
  assert.equal(laneShouldAdjust(20, 22, 0), false);
  assert.equal(laneShouldAdjust(20, 80, LANE_ADJUST_LIMIT), false);
  assert.equal(laneShouldAdjust(20, Number.NaN, 0), false);
  let calls = 0;
  const settled = settleChartLane((plotTop) => {
    calls += 1;
    return { labels: [], topLane: plotTop + 40 };
  }, 28);
  assert.equal(settled.moves, LANE_ADJUST_LIMIT);
  assert.equal(calls, LANE_ADJUST_LIMIT + 1);
  assert.equal(settled.topLane, 28 + 40 * (LANE_ADJUST_LIMIT + 1));
});

test("Funnår og størrelse tåler filterbytter og vippende bredde uten å gå i loop", () => {
  const file = JSON.parse(readFileSync(new URL("../../public/data/discoveries.json", import.meta.url), "utf8")) as {
    sizes: { id: string; name: string; year: number; area: string; oil: number; gas: number; oe: number }[];
  };
  const products = ["oil", "gas", "oe"] as const;
  const areas = ["alle", "NORTH SEA", "NORWEGIAN SEA", "BARENTS SEA"] as const;
  const years = file.sizes.map((row) => row.year);
  const yearMin = Math.min(...years);
  const yearMax = Math.max(...years);
  const spans: [number, number][] = [
    [yearMin, yearMax],
    [yearMin, yearMin + 10],
    [1990, 2000],
    [2010, yearMax],
    [2000, 2000],
  ];
  const widths = [360, 390, 375];
  let runs = 0;
  for (let round = 0; round < 3; round += 1) {
    for (const product of products) {
      for (const area of areas) {
        for (const [from, to] of spans) {
          const ranked = file.sizes.filter((row) => {
            if (row[product] <= 0) return false;
            if (row.year < from || row.year > to) return false;
            return area === "alle" || row.area === area;
          });
          const domain = logDomain(ranked.map((row) => row[product]));
          assert.ok(domain[1] > domain[0] && domain[0] > 0);
          const width = widths[(runs + round) % widths.length] ?? 390;
          const settled = settleChartLane((plotTop) => {
            const run = timeChart(ranked, product, width, plotTop);
            return { labels: run.labels, topLane: run.topLane };
          }, 28);
          assert.ok(settled.moves <= LANE_ADJUST_LIMIT, `${product} ${area} ${from}-${to}: ${settled.moves} justeringer`);
          assert.ok(Number.isFinite(settled.topLane) && settled.topLane >= 0);
          for (const label of settled.labels) {
            assert.ok(label.leader.length >= 2);
            for (const point of label.leader) {
              assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
            }
          }
          runs += 1;
        }
      }
    }
  }
  assert.ok(runs >= 100, `bare ${runs} filterkombinasjoner`);
});

function distance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / length));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
