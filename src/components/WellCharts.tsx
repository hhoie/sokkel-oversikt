import { useEffect, useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type YAxisTickContentProps,
} from "recharts";
import { companyHistory } from "../data/company-history";
import type { OperatorNaming } from "../data/operator-groups";
import { tipAmount, tipHeading } from "../lib/chart-tip";
import { formatNumber } from "../lib/format";
import { RESULT_GROUPS, type ResultId } from "../lib/results";
import type { OperatorCount, YearPoint } from "../lib/stats";
import { startedTracksByYear, type Well } from "../lib/wells";
import { CompactTip, TipFigures, useNarrowChart, usePinnedYear, YearClickCatch, YearMark } from "./ChartTip";

interface WellChartsProps {
  years: YearPoint[];
  /** Brønner i valgt havområde. Årsfilteret gjelder ikke her, fordi Sodir teller etter banens boreår. */
  wells: Well[];
  operators: OperatorCount[];
  naming: OperatorNaming;
  onNaming: (naming: OperatorNaming) => void;
  /** Resultater som fortsatt er slått på i fargeforklaringen. */
  results: readonly ResultId[];
}

interface YearRow extends YearPoint {
  sodir: number;
}

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #d5dee5",
  fontSize: 13,
};

const TICK_FONT = '11px "Segoe UI", "Helvetica Neue", sans-serif';
const NOTE_FONT = '10px "Segoe UI", "Helvetica Neue", sans-serif';
const NAME_LH = 15;
const NOTE_LH = 15;
const NOTE_GAP = 3;
const NOTE_WRAP = 188;
const BAR = "#0c3d4e";
const BAR_GONE = "#9bb8c4";

interface OperatorRow {
  name: string;
  count: number;
  note: string | null;
  gone: boolean;
}

/** Hele navnet, på én linje når det er kort og ellers delt ved et mellomrom. */
function operatorLines(name: string): string[] {
  if (name.length <= 18) return [name];
  const words = name.split(" ");
  if (words.length < 2) return [name];

  let splitAt = 1;
  let best = Number.POSITIVE_INFINITY;
  for (let index = 1; index < words.length; index += 1) {
    const longer = Math.max(
      words.slice(0, index).join(" ").length,
      words.slice(index).join(" ").length,
    );
    if (longer < best) {
      best = longer;
      splitAt = index;
    }
  }

  return [words.slice(0, splitAt).join(" "), words.slice(splitAt).join(" ")];
}

function wrapText(text: string, maxWidth: number, font: string): string[] {
  const words = text.split(" ");
  const context =
    typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (context) context.font = font;

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    const fits = context ? context.measureText(next).width <= maxWidth : next.length <= 34;
    if (fits || !current) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function noteLines(name: string): string[] {
  const note = companyHistory(name)?.note;
  return note ? wrapText(note, NOTE_WRAP, NOTE_FONT) : [];
}

function labelSpan(name: string): number {
  const names = operatorLines(name);
  const notes = noteLines(name).length;
  return Math.max(names.length - 1, 0) * NAME_LH + (notes > 0 ? NOTE_GAP : 0) + notes * NOTE_LH + 12;
}

function axisWidthFor(names: string[]): number {
  const tickRoom = 16;
  if (typeof document === "undefined") return 200;
  const nameContext = document.createElement("canvas").getContext("2d");
  const noteContext = document.createElement("canvas").getContext("2d");
  if (!nameContext || !noteContext) return 200;
  nameContext.font = TICK_FONT;
  noteContext.font = NOTE_FONT;
  const widest = names.reduce((max, name) => {
    const nameWidth = Math.max(
      ...operatorLines(name).map((line) => nameContext.measureText(line).width),
    );
    const noteWidth = noteLines(name).reduce(
      (widestNote, line) => Math.max(widestNote, noteContext.measureText(line).width),
      0,
    );
    return Math.max(max, nameWidth, noteWidth);
  }, 0);
  return Math.ceil(widest + tickRoom);
}

function OperatorTick({ x = 0, y = 0, payload, className }: YAxisTickContentProps) {
  const name = String(payload?.value ?? "");
  const lines = operatorLines(name);
  const notes = noteLines(name);
  const anchorX = Number(x);
  const span =
    Math.max(lines.length - 1, 0) * NAME_LH +
    (notes.length > 0 ? NOTE_GAP : 0) +
    notes.length * NOTE_LH;
  const firstBaseline = Number(y) - span / 2 + 4;
  const explanation = companyHistory(name)?.note;

  return (
    <text
      x={anchorX}
      y={firstBaseline}
      textAnchor="end"
      fill="#142033"
      fontSize={11}
      fontFamily='"Segoe UI", "Helvetica Neue", sans-serif'
      className={className}
    >
      {explanation && <title>{`${name}: ${explanation}`}</title>}
      {lines.map((line, index) => (
        <tspan key={index} x={anchorX} dy={index === 0 ? 0 : NAME_LH}>
          {line}
        </tspan>
      ))}
      {notes.map((line, index) => (
        <tspan
          key={`note-${index}`}
          x={anchorX}
          dy={index === 0 ? NOTE_LH + NOTE_GAP : NOTE_LH}
          fontSize={10}
          style={{ fill: "#5c6b7a" }}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}

function YearTip({
  row,
  groups,
  docked = false,
}: {
  row: YearRow;
  groups: readonly { id: ResultId; label: string }[];
  docked?: boolean;
}) {
  const lines = groups
    .map((group) => ({ key: group.id, name: group.label, value: row[group.id] }))
    .filter((line) => line.value > 0);
  const total = lines.reduce((sum, line) => sum + line.value, 0);
  return (
    <CompactTip
      heading={tipHeading(row.year, "brønner")}
      docked={docked}
      footer={
        <p className="mt-1 border-t border-line pt-1 text-muted">
          Sodirs telling: {formatNumber(row.sodir)} påbegynte brønnbaner
        </p>
      }
    >
      {lines.map((line) => (
        <li key={line.key}>
          <TipFigures name={line.name} amount={tipAmount(line.value, total, formatNumber)} />
        </li>
      ))}
    </CompactTip>
  );
}

function OperatorTooltip({ active, payload }: TooltipContentProps) {
  if (!active || payload.length === 0) return null;
  const row = payload[0]?.payload as Partial<OperatorRow> | undefined;
  if (!row || typeof row.name !== "string" || typeof row.count !== "number") return null;

  return (
    <div style={{ ...tooltipStyle, background: "#fff", padding: "8px 10px" }}>
      <p className="font-medium text-ink">{row.name}</p>
      {row.note && <p className="mt-1 max-w-xs text-muted">{row.note}</p>}
      <p className="mt-1">{formatNumber(row.count)} letebrønner</p>
    </div>
  );
}

function NamingOption({
  pressed,
  onSelect,
  children,
}: {
  pressed: boolean;
  onSelect: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={pressed}
      className={
        pressed
          ? "whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-center font-medium text-ink shadow-sm"
          : "whitespace-nowrap rounded-md px-2.5 py-1 text-center text-muted hover:text-ink"
      }
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

export function WellCharts({ years, wells, operators, naming, onNaming, results }: WellChartsProps) {
  const groups = RESULT_GROUPS.filter((group) => results.includes(group.id));
  const narrow = useNarrowChart();
  const { rootRef, year, onChartClick, clear } = usePinnedYear(narrow);
  const yearRows = useMemo(() => {
    const sodir = startedTracksByYear(wells);
    return years.map((point) => ({ ...point, sodir: sodir.get(point.year) ?? 0 }));
  }, [years, wells]);
  const rows = useMemo<OperatorRow[]>(
    () =>
      operators.map((operator) => {
        const history = companyHistory(operator.name);
        return {
          name: operator.name,
          count: operator.count,
          note: history?.note ?? null,
          gone: history?.gone ?? false,
        };
      }),
    [operators],
  );
  const operatorAxisWidth = useMemo(
    () => axisWidthFor(rows.map((operator) => operator.name)),
    [rows],
  );
  const operatorChartHeight = useMemo(() => {
    const tallest = rows.reduce((max, row) => Math.max(max, labelSpan(row.name)), 28);
    return Math.max(384, rows.length * (tallest + 18));
  }, [rows]);
  const pinnedYear = yearRows.find((row) => row.year === year);

  useEffect(() => {
    if (year != null && !yearRows.some((row) => row.year === year)) clear();
  }, [yearRows, year, clear]);

  return (
    <section className="grid gap-3 lg:grid-cols-2 lg:items-start">
      <article className="rounded-2xl border border-line bg-white p-4">
        <h2 className="text-base font-semibold text-ink">Letebrønner per år</h2>
        <p className="mb-3 text-sm text-muted">Stablet etter resultat</p>
        <div ref={rootRef}>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={yearRows}
                margin={{ top: 4, right: 4, left: -12, bottom: 0 }}
                onClick={onChartClick}
              >
                <CartesianGrid vertical={false} stroke="#e6eef2" />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#5c6b7a" }} width={36} />
                {narrow ? (
                  <YearClickCatch />
                ) : (
                  <Tooltip
                    content={(props) => {
                      if (!props.active || !props.payload?.length) return null;
                      const row = props.payload[0]?.payload as YearRow | undefined;
                      if (!row || typeof row.sodir !== "number") return null;
                      return <YearTip row={row} groups={groups} />;
                    }}
                  />
                )}
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {groups.map((group) => (
                  <Bar
                    key={group.id}
                    dataKey={group.id}
                    name={group.label}
                    stackId="resultat"
                    fill={group.color}
                  />
                ))}
                {narrow && <YearMark year={year} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
          {narrow && pinnedYear && <YearTip row={pinnedYear} groups={groups} docked />}
        </div>
        <p className="mt-3 text-sm leading-snug text-muted">
          Teller brønner. Sodirs statistikk teller påbegynte brønnbaner med sidesteg, og viser
          derfor høyere tall enkelte år.
        </p>
      </article>

      <article className="@container rounded-2xl border border-line bg-white p-4">
        <h2 className="text-base font-semibold text-ink">Topp 10 operatører</h2>
        <p className="mb-3 text-sm text-muted">
          Antall brønner. Operatøren er den som boret brønnen.
        </p>
        <div
          className="mb-3 flex w-max max-w-full flex-col rounded-lg bg-paper p-0.5 text-sm @[20rem]:w-fit @[20rem]:flex-row"
          role="radiogroup"
          aria-label="Operatørnavn"
        >
          <NamingOption
            pressed={naming === "historical"}
            onSelect={() => onNaming("historical")}
          >
            Navn på boretidspunktet
          </NamingOption>
          <NamingOption pressed={naming === "current"} onSelect={() => onNaming("current")}>
            Samlet per selskap
          </NamingOption>
        </div>
        <div style={{ height: operatorChartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              layout="vertical"
              margin={{ top: 12, right: 12, left: 4, bottom: 12 }}
            >
              <CartesianGrid horizontal={false} stroke="#e6eef2" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#5c6b7a" }} />
              <YAxis
                type="category"
                dataKey="name"
                width={operatorAxisWidth}
                interval={0}
                tick={OperatorTick}
                tickMargin={4}
              />
              <Tooltip content={OperatorTooltip} />
              <Bar dataKey="count" name="Letebrønner" radius={[0, 4, 4, 0]} maxBarSize={18}>
                {rows.map((row) => (
                  <Cell key={row.name} fill={row.gone ? BAR_GONE : BAR} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>
    </section>
  );
}
