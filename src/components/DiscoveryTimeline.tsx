import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { logDomain } from "../lib/chart-domain";
import { knownName } from "../lib/discovery-name";
import { hcColor, measureOf, measureUnit, type SizeMeasure } from "../lib/discoveries";
import { formatVolume } from "../lib/format";
import {
  laneShouldAdjust,
  placeLabels,
  type CircleMark,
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

export const DiscoveryTimeline = memo(function DiscoveryTimeline({ rows, measure, labeledIds }: DiscoveryTimelineProps) {
  const points = useMemo<TimelinePoint[]>(
    () =>
      rows.flatMap((row) => {
        const value = measureOf(row, measure);
        if (!(value > 0)) return [];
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
      }),
    [rows, measure, labeledIds],
  );
  const spots = useRef(new Map<string, Omit<LabelSpot, "width">>());
  const circles = useRef(new Map<string, CircleMark>());
  const chartRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | null>(null);
  const placeQueued = useRef(false);
  const topLaneRef = useRef(0);
  const widthRef = useRef(0);
  const laneMoves = useRef(0);
  const layoutKey = useRef("");
  const [placed, setPlaced] = useState<PlacedLabel[]>([]);
  const [topLane, setTopLane] = useState(0);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const pointAt = useCallback((id: string | null) => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    if (id) setHoverId(id);
    else {
      hoverTimer.current = window.setTimeout(() => {
        setHoverId(null);
      }, 60);
    }
  }, []);

  const unit = measureUnit(measure);
  const yDomain = logDomain(points.map((point) => point.measure));
  const parked =
    hoverId && !placed.some((label) => label.id === hoverId) ? spots.current.get(hoverId) ?? null : null;

  const placeNow = useCallback(() => {
    if (placeQueued.current) return;
    placeQueued.current = true;
    queueMicrotask(() => {
      placeQueued.current = false;
      const box = chartRef.current;
      if (!box) return;
      try {
        // Bredden kan vippe når scrollbar dukker opp på mobil. Den skal ikke nullstille
        // høydejusteringene, ellers kan setTopLane gå i loop til fanen krasjer.
        const key = points.map((point) => point.id).join("\0");
        if (layoutKey.current !== key) {
          layoutKey.current = key;
          laneMoves.current = 0;
        }
        if (circles.current.size === 0) return;
        const keep = new Set(points.map((point) => point.id));
        const labeled = new Set(points.filter((point) => point.showLabel).map((point) => point.id));
        for (const id of circles.current.keys()) {
          if (!keep.has(id)) circles.current.delete(id);
        }
        for (const id of spots.current.keys()) {
          if (!labeled.has(id)) spots.current.delete(id);
        }
        const plot = plotBox(box);
        const frame: PlotBox = { left: plot.left, top: 2, right: box.clientWidth - 4, bottom: plot.bottom };
        const next = placeLabels(
          [...spots.current.values()].map((spot) => ({ ...spot, width: labelWidth(spot.label) })),
          plot,
          [...circles.current.values()],
          frame,
        );
        if (laneShouldAdjust(topLaneRef.current, next.topLane, laneMoves.current)) {
          laneMoves.current += 1;
          topLaneRef.current = next.topLane;
          setTopLane(next.topLane);
          return;
        }
        setPlaced((current) => (sameLabels(current, next.labels) ? current : next.labels));
      } catch (error) {
        console.error(error);
      }
    });
  }, [points]);

  useLayoutEffect(() => {
    const box = chartRef.current;
    if (!box) return;
    const sync = () => {
      const next = box.clientWidth;
      if (next === widthRef.current) return;
      widthRef.current = next;
      placeNow();
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(box);
    return () => observer.disconnect();
  }, [placeNow]);

  useLayoutEffect(() => {
    if (points.length > 0) return;
    circles.current.clear();
    spots.current.clear();
    layoutKey.current = "";
    laneMoves.current = 0;
    if (topLaneRef.current !== 0) {
      topLaneRef.current = 0;
      setTopLane(0);
    }
    setPlaced((current) => (current.length === 0 ? current : []));
  }, [points]);

  return (
    <article id="tidslinje" className="scroll-mt-6 rounded-2xl border border-line bg-white p-4">
      <h2 className="text-base font-semibold text-ink">Funnår og størrelse</h2>
      <p className="mb-2 text-sm text-muted">
        Logaritmisk skala. De største funnene har navn. Hold musen over en sirkel for å se resten.
      </p>
      <div ref={chartRef} className="relative" style={{ height: 360 + topLane }}>
        {points.length === 0 ? (
          <p className="text-sm text-muted">Ingen størrelser i utvalget.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: topLane + 4, right: 12, left: 0, bottom: 0 }}>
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
                // Animasjon flytter sirklene hvert bilde og plasserer etikettene på nytt.
                isAnimationActive={false}
                shape={(props) => (
                  <Bubble
                    {...props}
                    spots={spots.current}
                    circles={circles.current}
                    hoverId={hoverId}
                    onHover={pointAt}
                    onPlace={placeNow}
                  />
                )}
              />
            </ScatterChart>
          </ResponsiveContainer>
        )}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {parked && (
            <polyline
              points={`${parked.cx + parked.radius},${parked.cy} ${parked.cx + parked.radius + 6},${parked.cy}`}
              fill="none"
              stroke="#142033"
              strokeWidth={1.75}
              strokeLinecap="butt"
            />
          )}
          {placed.map((label) => {
            const dim = hoverId != null && hoverId !== label.id;
            const hot = hoverId === label.id;
            const tip = label.leader[0];
            return (
              <g key={label.id} opacity={dim ? 0.15 : 0.95}>
                <polyline
                  points={label.leader.map((point) => `${point.x},${point.y}`).join(" ")}
                  fill="none"
                  stroke={hot ? "#142033" : "#5c6b7a"}
                  strokeWidth={hot ? 1.75 : 1}
                  strokeLinecap="butt"
                  strokeLinejoin="round"
                />
                {tip && (
                  <circle cx={tip.x} cy={tip.y} r={hot ? 3.4 : 2.8} fill="#142033" stroke="#fff" strokeWidth={1.4} />
                )}
              </g>
            );
          })}
          {parked && (
            <circle
              cx={parked.cx + parked.radius}
              cy={parked.cy}
              r={3}
              fill="#142033"
              stroke="#fff"
              strokeWidth={1}
            />
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0">
          {parked && (
            <span
              className="pointer-events-auto absolute cursor-pointer text-[11px] font-semibold whitespace-nowrap text-ink underline"
              style={{
                left: parked.cx + parked.radius + 6,
                top: parked.cy - 7,
                height: 14,
                lineHeight: "14px",
                textShadow: "0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff",
              }}
              onMouseEnter={() => pointAt(parked.id)}
              onMouseLeave={() => pointAt(null)}
            >
              {parked.label}
            </span>
          )}
          {placed.map((label) => {
            const dim = hoverId != null && hoverId !== label.id;
            const hot = hoverId === label.id;
            return (
              <span
                key={label.id}
                className="pointer-events-auto absolute cursor-pointer text-[11px] font-semibold whitespace-nowrap text-ink"
                style={{
                  left: label.x,
                  top: label.y,
                  height: 14,
                  lineHeight: "14px",
                  opacity: dim ? 0.2 : 1,
                  textShadow: "0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff",
                  textDecoration: hot ? "underline" : undefined,
                }}
                onMouseEnter={() => pointAt(label.id)}
                onMouseLeave={() => pointAt(null)}
                onClick={() => setHoverId((current) => (current === label.id ? null : label.id))}
              >
                {label.label}
              </span>
            );
          })}
        </div>
      </div>
    </article>
  );
});

function Bubble(props: {
  cx?: number;
  cy?: number;
  payload?: TimelinePoint;
  spots?: Map<string, Omit<LabelSpot, "width">>;
  circles?: Map<string, CircleMark>;
  hoverId?: string | null;
  onHover?: (id: string | null) => void;
  onPlace?: () => void;
}) {
  const { cx, cy, payload, spots, circles, hoverId, onHover, onPlace } = props;
  useLayoutEffect(() => {
    if (!payload || cx == null || cy == null) return;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const radius = Math.sqrt(payload.measure) * CHART_SCALE;
    circles?.set(payload.id, { id: payload.id, cx, cy, radius });
    if (payload.showLabel) {
      spots?.set(payload.id, { id: payload.id, cx, cy, radius, label: payload.label });
    } else {
      spots?.delete(payload.id);
    }
    onPlace?.();
  }, [circles, cx, cy, onPlace, payload, spots]);
  if (cx == null || cy == null || !payload || payload.measure <= 0) return null;
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const radius = Math.sqrt(payload.measure) * CHART_SCALE;
  const hot = payload.showLabel && hoverId === payload.id;
  const dim = hoverId != null && !hot;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={radius}
      fill={hcColor(payload.hc)}
      fillOpacity={dim ? 0.12 : 0.9}
      stroke="#142033"
      strokeOpacity={dim ? 0.2 : 1}
      strokeWidth={hot ? 2.5 : 1.25}
      strokeDasharray={payload.kind === "funn" ? "3 2" : undefined}
      style={payload.showLabel ? { cursor: "pointer" } : undefined}
      onMouseEnter={payload.showLabel ? () => onHover?.(payload.id) : undefined}
      onMouseLeave={payload.showLabel ? () => onHover?.(null) : undefined}
      onClick={
        payload.showLabel
          ? (event) => {
              event.stopPropagation();
              onHover?.(hoverId === payload.id ? null : payload.id);
            }
          : undefined
      }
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

let textProbe: CanvasRenderingContext2D | null | undefined;

function labelWidth(label: string): number {
  const fallback = label.length * 6.6 + 4;
  const probe = textMeasure();
  if (!probe) return fallback;
  try {
    probe.font = "600 11px ui-sans-serif, system-ui, sans-serif";
    const width = probe.measureText(label).width;
    if (!Number.isFinite(width) || width <= 0) return fallback;
    return Math.ceil(width) + 2;
  } catch (error) {
    console.error(error);
    textProbe = null;
    return fallback;
  }
}

function textMeasure(): CanvasRenderingContext2D | null {
  if (textProbe !== undefined) return textProbe;
  if (typeof document === "undefined") {
    textProbe = null;
    return null;
  }
  textProbe = document.createElement("canvas").getContext("2d");
  return textProbe;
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
      label.leader.length === other.leader.length &&
      label.leader.every(
        (point, pointIndex) => point.x === other.leader[pointIndex]?.x && point.y === other.leader[pointIndex]?.y,
      )
    );
  });
}
