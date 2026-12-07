import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { knownName } from "../lib/discovery-name";
import { hcColor, measureOf, measureUnit, type SizeMeasure } from "../lib/discoveries";
import { formatVolume } from "../lib/format";
import type { SizeUnit } from "../types";

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #d5dee5",
  fontSize: 13,
  background: "#fff",
  padding: "8px 10px",
};

interface TimelinePoint {
  id: string;
  name: string;
  label: string;
  year: number;
  measure: number;
  kind: SizeUnit["kind"];
  hc: SizeUnit["hc"];
  showLabel: boolean;
}

interface LabelSpot {
  id: string;
  cx: number;
  cy: number;
  radius: number;
  label: string;
}

interface DiscoveryTimelineProps {
  rows: SizeUnit[];
  measure: SizeMeasure;
  labeledIds: ReadonlySet<string>;
}

/** Mindre enn kartet, men samme forhold: arealet følger størrelsen. */
const CHART_SCALE = 0.42;

export function DiscoveryTimeline({ rows, measure, labeledIds }: DiscoveryTimelineProps) {
  const points: TimelinePoint[] = rows.flatMap((row) => {
    const value = measureOf(row, measure);
    if (value <= 0) return [];
    return [
      {
        id: row.id,
        name: row.name,
        label: knownName(row.name) ?? row.name,
        year: row.year,
        measure: value,
        kind: row.kind,
        hc: row.hc,
        showLabel: labeledIds.has(row.id),
      },
    ];
  });
  const spots = useRef(new Map<string, LabelSpot>());
  const chartRef = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<PlacedLabel[]>([]);
  const placeNow = useCallback(() => {
    const box = chartRef.current;
    if (!box) return;
    const next = placeLabels([...spots.current.values()], box.clientWidth, box.clientHeight);
    setPlaced((current) => (sameLabels(current, next) ? current : next));
  }, []);

  const unit = measureUnit(measure);
  const measures = points.map((point) => point.measure);
  const min = Math.min(...measures);
  const max = Math.max(...measures);
  const yDomain: [number, number] = [Math.max(min / 2, 0.05), max * 1.7];

  useLayoutEffect(() => {
    const keep = new Set(points.filter((point) => point.showLabel).map((point) => point.id));
    for (const id of spots.current.keys()) {
      if (!keep.has(id)) spots.current.delete(id);
    }
    placeNow();
  }, [points, placeNow]);

  return (
    <article className="rounded-2xl border border-line bg-white p-4">
      <h2 className="text-base font-semibold text-ink">Funnår og størrelse</h2>
      <p className="mb-3 text-sm text-muted">Logaritmisk skala. Etikett på de 10 største.</p>
      <div ref={chartRef} className="relative h-80">
        {points.length === 0 ? (
          <p className="text-sm text-muted">Ingen størrelser i utvalget.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 28, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#e6eef2" />
              <XAxis
                dataKey="year"
                type="number"
                domain={["dataMin - 2", "dataMax + 2"]}
                tick={{ fontSize: 12, fill: "#5c6b7a" }}
                name="Funnår"
              />
              <YAxis
                dataKey="measure"
                type="number"
                scale="log"
                domain={yDomain}
                tick={{ fontSize: 12, fill: "#5c6b7a" }}
                tickFormatter={(value) => formatVolume(Number(value))}
                width={52}
                name={unit}
              />
              <Tooltip
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as TimelinePoint | undefined;
                  if (!active || !point) return null;
                  return (
                    <div style={tooltipStyle}>
                      <div style={{ fontWeight: 600 }}>{point.name}</div>
                      <div style={{ color: "#5c6b7a" }}>
                        {point.year} · {formatVolume(point.measure)} {unit}
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter
                data={points}
                shape={(props) => <Bubble {...props} spots={spots.current} onPlace={placeNow} />}
              />
            </ScatterChart>
          </ResponsiveContainer>
        )}
        <div className="pointer-events-none absolute inset-0">
          {placed.map((label) => (
            <span
              key={label.id}
              className="absolute text-[11px] font-semibold whitespace-nowrap text-ink"
              style={{
                left: label.x,
                top: label.y,
                textShadow: "0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff",
              }}
            >
              {label.label}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

function Bubble(props: {
  cx?: number;
  cy?: number;
  payload?: TimelinePoint;
  spots?: Map<string, LabelSpot>;
  onPlace?: () => void;
}) {
  const { cx, cy, payload, spots, onPlace } = props;
  useLayoutEffect(() => {
    if (!spots || !payload?.showLabel || cx == null || cy == null) return;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    spots.set(payload.id, {
      id: payload.id,
      cx,
      cy,
      radius: Math.sqrt(payload.measure) * CHART_SCALE,
      label: payload.label,
    });
    onPlace?.();
  }, [cx, cy, onPlace, payload, spots]);
  if (cx == null || cy == null || !payload || payload.measure <= 0) return null;
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const radius = Math.sqrt(payload.measure) * CHART_SCALE;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={radius}
      fill={hcColor(payload.hc)}
      fillOpacity={0.88}
      stroke="#142033"
      strokeWidth={1.25}
      strokeDasharray={payload.kind === "funn" ? "3 2" : undefined}
    />
  );
}

interface PlacedLabel {
  id: string;
  x: number;
  y: number;
  label: string;
}

function placeLabels(spots: LabelSpot[], width: number, height: number): PlacedLabel[] {
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const placed: PlacedLabel[] = [];
  const ordered = [...spots].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  for (const spot of ordered) {
    const w = spot.label.length * 6.4 + 2;
    const h = 14;
    const preferRight = spot.cx + spot.radius + 4 + w < width - 4;
    const x = preferRight ? spot.cx + spot.radius + 4 : spot.cx - spot.radius - 4 - w;
    const base = spot.cy - h / 2;
    let y = base;
    for (let step = 0; step < 12; step += 1) {
      const direction = step % 2 === 0 ? 1 : -1;
      const distance = Math.ceil(step / 2) * (h + 1);
      const candidate = base + direction * distance;
      if (candidate < 2 || candidate + h > height - 2) continue;
      const hits = boxes.some(
        (box) =>
          x < box.x + box.w && x + w > box.x && candidate < box.y + box.h && candidate + h > box.y,
      );
      if (!hits) {
        y = candidate;
        break;
      }
    }
    boxes.push({ x, y, w, h });
    placed.push({ id: spot.id, x, y, label: spot.label });
  }
  return placed;
}

function sameLabels(current: PlacedLabel[], next: PlacedLabel[]): boolean {
  if (current.length !== next.length) return false;
  return current.every(
    (label, index) =>
      label.id === next[index]?.id &&
      label.x === next[index]?.x &&
      label.y === next[index]?.y &&
      label.label === next[index]?.label,
  );
}
