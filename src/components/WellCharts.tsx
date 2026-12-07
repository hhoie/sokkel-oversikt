import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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

function shorten(name: string): string {
  return name.length > 26 ? `${name.slice(0, 24)}…` : name;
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
          ? "rounded-md bg-white px-2.5 py-1 font-medium text-ink shadow-sm"
          : "rounded-md px-2.5 py-1 text-muted hover:text-ink"
      }
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

export function WellCharts({ years, operators, naming, onNaming }: WellChartsProps) {
  return (
    <section className="grid gap-3 lg:grid-cols-2">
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

      <article className="rounded-2xl border border-line bg-white p-4">
        <h2 className="text-base font-semibold text-ink">Topp 10 operatører</h2>
        <p className="mb-3 text-sm text-muted">
          Antall brønner. Operatøren er den som boret brønnen.
        </p>
        <div
          className="mb-3 inline-flex rounded-lg bg-paper p-0.5 text-sm"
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
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={operators}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 8, bottom: 0 }}
            >
              <CartesianGrid horizontal={false} stroke="#e6eef2" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#5c6b7a" }} />
              <YAxis
                type="category"
                dataKey="name"
                width={148}
                tick={{ fontSize: 11, fill: "#142033" }}
                tickFormatter={shorten}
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
