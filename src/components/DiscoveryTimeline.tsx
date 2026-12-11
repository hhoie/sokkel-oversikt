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
import {
  placeLabels,
  type LabelSpot,
  type PlacedLabel,
  type PlotBox,
} from "../lib/timeline-labels";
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
  const spots = useRef(new Map<string, Omit<LabelSpot, "width">>());
  const chartRef = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<PlacedLabel[]>([]);
  const placeNow = useCallback(() => {
    const box = chartRef.current;
    if (!box) return;
    const next = placeLabels(
      [...spots.current.values()].map((spot) => ({ ...spot, width: labelWidth(spot.label) })),
      plotBox(box),
    );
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
    const box = chartRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => placeNow());
    observer.observe(box);
    return () => observer.disconnect();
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
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {placed.map(
            (label) =>
              label.leader && (
                <line
                  key={label.id}
                  x1={label.leader.x1}
                  y1={label.leader.y1}
                  x2={label.leader.x2}
                  y2={label.leader.y2}
                  stroke="#5c6b7a"
                  strokeWidth={1}
                />
              ),
          )}
        </svg>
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
  spots?: Map<string, Omit<LabelSpot, "width">>;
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

function plotBox(container: HTMLElement): PlotBox {
  const grid = container.querySelector(".recharts-cartesian-grid");
  const box = container.getBoundingClientRect();
  const gridBox = grid?.getBoundingClientRect();
  if (!gridBox || gridBox.width < 1 || gridBox.height < 1) {
    return { left: 52, top: 28, right: container.clientWidth - 8, bottom: container.clientHeight - 24 };
  }
  return {
    left: gridBox.left - box.left,
    top: gridBox.top - box.top,
    right: gridBox.right - box.left,
    bottom: gridBox.bottom - box.top,
  };
}

function labelWidth(label: string): number {
  const probe = measure();
  if (!probe) return label.length * 6.6 + 4;
  probe.font = "600 11px ui-sans-serif, system-ui, sans-serif";
  return Math.ceil(probe.measureText(label).width) + 2;
}

function measure(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  return canvas.getContext("2d");
}

function sameLabels(current: PlacedLabel[], next: PlacedLabel[]): boolean {
  if (current.length !== next.length) return false;
  return current.every((label, index) => {
    const other = next[index];
    return (
      label.id === other?.id &&
      label.x === other.x &&
      label.y === other.y &&
      label.label === other.label &&
      label.leader?.x1 === other.leader?.x1 &&
      label.leader?.y1 === other.leader?.y1
    );
  });
}
