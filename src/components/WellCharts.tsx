import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type YAxisTickContentProps,
} from "recharts";
import type { OperatorNaming } from "../data/operator-groups";
import { formatNumber } from "../lib/format";
import { RESULT_GROUPS } from "../lib/results";
import type { OperatorCount, YearPoint } from "../lib/stats";

interface WellChartsProps {
  years: YearPoint[];
  operators: OperatorCount[];
  naming: OperatorNaming;
  onNaming: (naming: OperatorNaming) => void;
}

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #d5dee5",
  fontSize: 13,
};

const TICK_FONT = '11px "Segoe UI", "Helvetica Neue", sans-serif';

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

function axisWidthFor(names: string[]): number {
  const tickRoom = 16;
  if (typeof document === "undefined") return 168;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return 168;
  context.font = TICK_FONT;
  const widest = names.reduce((max, name) => {
    const width = Math.max(...operatorLines(name).map((line) => context.measureText(line).width));
    return Math.max(max, width);
  }, 0);
  return Math.ceil(widest + tickRoom);
}

function OperatorTick({ x = 0, y = 0, payload, className }: YAxisTickContentProps) {
  const lines = operatorLines(String(payload?.value ?? ""));
  const anchorX = Number(x);
  const lineHeight = 13;
  const firstBaseline = Number(y) - ((lines.length - 1) * lineHeight) / 2 + 4;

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
      {lines.map((line, index) => (
        <tspan key={index} x={anchorX} dy={index === 0 ? 0 : lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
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

export function WellCharts({ years, operators, naming, onNaming }: WellChartsProps) {
  const operatorAxisWidth = useMemo(
    () => axisWidthFor(operators.map((operator) => operator.name)),
    [operators],
  );

  return (
    <section className="grid gap-3 lg:grid-cols-2 lg:items-start">
      <article className="rounded-2xl border border-line bg-white p-4">
        <h2 className="text-base font-semibold text-ink">Letebrønner per år</h2>
        <p className="mb-3 text-sm text-muted">Stablet etter resultat</p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={years} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e6eef2" />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#5c6b7a" }} width={36} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value, name) => [formatNumber(Number(value ?? 0)), String(name)]}
                labelFormatter={(label) => `År ${label}`}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {RESULT_GROUPS.map((group) => (
                <Bar
                  key={group.id}
                  dataKey={group.id}
                  name={group.label}
                  stackId="resultat"
                  fill={group.color}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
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
            Dagens selskap
          </NamingOption>
        </div>
        <div className="h-96">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={operators}
              layout="vertical"
              margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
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
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value) => [formatNumber(Number(value ?? 0)), "Letebrønner"]}
              />
              <Bar dataKey="count" name="Letebrønner" fill="#0c3d4e" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>
    </section>
  );
}
