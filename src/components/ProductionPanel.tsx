import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from "recharts";
import { AREA_OPTIONS, areaLabel, type AreaId } from "../lib/areas";
import { formatNumber, formatPercent, formatShortDate, formatVolume } from "../lib/format";
import {
  AREA_COLORS,
  OTHER_FIELDS_COLOR,
  PRODUCTS,
  fieldColors,
  earlyProductionYear,
  fieldCurve,
  fieldsInSelection,
  lifetimeRows,
  monthName,
  productUnit,
  productValue,
  productionKpis,
  productionShares,
  reserveBars,
  shelfSeries,
  stackedYears,
  statusLabel,
  yearFraction,
  type Product,
} from "../lib/production";
import type { FieldProduction, ProductionFile } from "../types";
import { Filters } from "./Filters";
import { MethodLink, type MethodAnchor } from "./MethodNotes";

const wholePercent = new Intl.NumberFormat("nb-NO", {
  style: "percent",
  maximumFractionDigits: 0,
});

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #d5dee5",
  fontSize: 13,
};

interface ProductionPanelProps {
  file: ProductionFile;
  onOpenAbout: (anchor: MethodAnchor) => void;
}

export function ProductionPanel({ file, onOpenAbout }: ProductionPanelProps) {
  const bounds = useMemo(() => yearBounds(file), [file]);
  const [years, setYears] = useState<[number, number]>([bounds.min, bounds.max]);
  const [area, setArea] = useState<AreaId>("alle");
  const [product, setProduct] = useState<Product>("oe");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const today = file.fetchedAt.slice(0, 10);

  const colors = useMemo(() => fieldColors(file.fields), [file]);
  const kpis = useMemo(() => productionKpis(file, area, product), [file, area, product]);
  const stack = useMemo(
    () =>
      stackedYears(
        file.fields,
        file.lastCompleteYear,
        { area, product, from: years[0], to: years[1] },
        colors,
      ),
    [file, area, product, years, colors],
  );
  const bars = useMemo(() => reserveBars(file.fields, area), [file, area]);
  const lives = useMemo(
    () => lifetimeRows(file.fields, area, years[0], years[1], today),
    [file, area, years, today],
  );
  const shelf = useMemo(
    () => shelfSeries(file.fields, area, years[0], years[1], file.lastCompleteYear),
    [file, area, years],
  );
  const shares = useMemo(() => productionShares(file.fields, area, product), [file, area, product]);
  const unit = productUnit(product);
  const fieldCount = fieldsInSelection(file.fields, area, product, years[0], years[1]);
  const selected = lives.some((row) => row.id === selectedId) ? selectedId : null;
  const selectedField = file.fields.find((field) => field.id === selected) ?? null;
  const ytdLabel =
    file.ytdYear != null && file.throughMonth != null
      ? `${unit}, t.o.m. ${monthName(file.throughMonth)}`
      : "ikke rapportert";

  const stackData = stack.points.map((point) => ({ year: point.year, ...point.values }));

  return (
    <>
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <Filters
            minYear={bounds.min}
            maxYear={bounds.max}
            years={years}
            onYears={setYears}
            area={area}
            onArea={setArea}
            summary={`${formatNumber(fieldCount)} felt i utvalget`}
          >
            <div
              className="flex flex-wrap gap-1 rounded-lg bg-paper p-1"
              role="radiogroup"
              aria-label="Produkt"
            >
              {PRODUCTS.map((option) => {
                const active = option.id === product;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`rounded-md px-2.5 py-1 text-sm ${
                      active ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"
                    }`}
                    onClick={() => setProduct(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </Filters>
        </div>
      </div>

      <main className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6">
        {file.source === "factpages-csv" && (
          <p className="rounded-xl bg-white px-4 py-2 text-sm text-muted ring-1 ring-line">
            Tallene kommer fra FactPages-CSV fordi API-et ikke svarte.
          </p>
        )}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Nøkkeltall">
          <Kpi
            label="Samlet produsert"
            value={formatVolume(kpis.total)}
            hint={`${unit}, inkludert hittil i år`}
          />
          <Kpi
            label={`Produksjon ${file.lastCompleteYear}`}
            value={formatVolume(kpis.completeYear)}
            hint={unit}
          />
          <Kpi
            label={file.ytdYear ? `Hittil i ${file.ytdYear}` : "Hittil i år"}
            value={file.ytdYear ? formatVolume(kpis.ytd) : "–"}
            hint={ytdLabel}
          />
          <Kpi
            label="Felt i produksjon"
            value={formatNumber(kpis.producing)}
            hint="Dagens status"
          />
          <Kpi
            label={`Størst i ${file.lastCompleteYear}`}
            value={kpis.largest?.name ?? "–"}
            hint={
              kpis.largest
                ? `${formatVolume(kpis.largest.value)} ${unit}`
                : "Ingen produksjon"
            }
            compact
          />
          <Kpi
            label={`Andel gass i ${file.lastCompleteYear}`}
            value={kpis.gasShare == null ? "–" : formatPercent(kpis.gasShare)}
            hint="% av o.e."
          />
        </section>
        <MethodLink anchor="tall-produksjon" onOpen={onOpenAbout} />

        <article className="rounded-2xl border border-line bg-white p-4">
          <h2 className="text-base font-semibold text-ink">Produksjon per år</h2>
          <p className="mb-3 text-sm text-muted">
            De 10 største feltene i perioden, resten som Andre felt. Til og med{" "}
            {file.lastCompleteYear}, i {unit}
          </p>
          <div className="h-96">
            {stack.series.length === 0 ? (
              <p className="text-sm text-muted">Ingen produksjon i utvalget.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stackData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e6eef2" />
                  <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#5c6b7a" }}
                    width={48}
                    tickFormatter={(value) => formatNumber(Number(value))}
                  />
                  <Tooltip
                    content={(props) => (
                      <StackTip
                        active={props.active}
                        label={typeof props.label === "number" || typeof props.label === "string" ? props.label : undefined}
                        payload={props.payload?.map((item) => ({
                          name: item.name == null ? undefined : String(item.name),
                          value: Number(item.value ?? 0),
                          color: typeof item.color === "string" ? item.color : undefined,
                          dataKey:
                            typeof item.dataKey === "string" || typeof item.dataKey === "number"
                              ? item.dataKey
                              : undefined,
                        }))}
                        unit={unit}
                        series={stack.series}
                      />
                    )}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {stack.series.map((item) => (
                    <Area
                      key={item.key}
                      type="linear"
                      dataKey={item.key}
                      name={item.name}
                      stackId="produksjon"
                      stroke={item.color}
                      fill={item.color}
                      fillOpacity={item.key === "other" ? 0.55 : 0.9}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        <section className="grid gap-3 lg:grid-cols-2">
          <article className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Produsert mot gjenværende</h2>
            <p className="mb-3 text-sm text-muted">
              Topp 15 etter opprinnelig utvinnbart. Mørkt er produsert til og med{" "}
              {file.reservesAsOf ? formatShortDate(file.reservesAsOf) : "siste hele år"}. Lyst er
              gjenværende per samme dato. Prosenten er produsert delt på opprinnelig utvinnbart.
            </p>
            <div className="h-[34rem]">
              {bars.length === 0 ? (
                <p className="text-sm text-muted">Ingen felt med anslag i utvalget.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bars.map((bar) => ({
                      ...bar,
                      label: `${bar.name} ${wholePercent.format(bar.share)} produsert`,
                    }))}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                    barCategoryGap={6}
                  >
                    <CartesianGrid horizontal={false} stroke="#e6eef2" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 12, fill: "#5c6b7a" }}
                      tickFormatter={(value) => formatNumber(Number(value))}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={188}
                      tick={{ fontSize: 11, fill: "#142033" }}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name) => [
                        `${formatVolume(Number(value ?? 0))} mill Sm³ o.e.`,
                        String(name),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="produced" name="Produsert" stackId="volum" fill="#0c3d4e" />
                    <Bar dataKey="remaining" name="Gjenværende" stackId="volum" fill="#c5dbe3" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </article>

          <article className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Olje og gass</h2>
            <p className="mb-3 text-sm text-muted">
              Netto olje (mill Sm³) og netto gass (mrd Sm³) for feltene i utvalget. De to enhetene
              er like store som oljeekvivalenter. NGL og kondensat ligger utenfor linjene.
            </p>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={shelf} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e6eef2" />
                  <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#5c6b7a" }}
                    width={48}
                    tickFormatter={(value) => formatNumber(Number(value))}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value, name) => [formatVolume(Number(value ?? 0)), String(name)]}
                    labelFormatter={(label) => `År ${label}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="linear"
                    dataKey="oil"
                    name="Olje"
                    stroke="#E69F00"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="linear"
                    dataKey="gas"
                    name="Gass"
                    stroke="#0072B2"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </article>
        </section>

        <article className="rounded-2xl border border-line bg-white p-4">
          <h2 className="text-base font-semibold text-ink">Levetid</h2>
          <p className="mb-3 text-sm text-muted">
            Fra produksjonsstart til i dag, eller til nedstengning. Klikk et felt for å se
            produksjonskurven.
          </p>
          <div className="mb-3 flex flex-wrap gap-3 text-sm text-muted">
            {AREA_OPTIONS.filter((option) => option.id !== "alle").map((option) => (
              <span key={option.id} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: AREA_COLORS[option.id] }}
                />
                {option.label}
              </span>
            ))}
          </div>
          <LifetimeChart
            rows={lives}
            from={years[0]}
            to={years[1]}
            lastCompleteYear={file.lastCompleteYear}
            today={today}
            selectedId={selected}
            onSelect={setSelectedId}
          />
          <FieldCurve field={selectedField} product={product} unit={unit} file={file} />
        </article>

        <article className="rounded-2xl border border-line bg-white p-4">
          <h2 className="text-base font-semibold text-ink">Andel av produksjonen hittil</h2>
          <p className="mb-3 text-sm text-muted">
            Samlet {product === "oe" ? "oljeekvivalenter" : product === "oil" ? "olje" : "gass"} til
            nå, inkludert hittil i år, i {unit}
          </p>
          <div className="h-96">
            {shares.length === 0 ? (
              <p className="text-sm text-muted">Ingen produksjon i utvalget.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <Treemap
                  data={shares.map((slice) => ({
                    name: slice.name,
                    value: slice.value,
                    share: slice.share,
                    fill: colors.get(slice.id) ?? OTHER_FIELDS_COLOR,
                  }))}
                  dataKey="value"
                  nameKey="name"
                  stroke="#fff"
                  isAnimationActive={false}
                >
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value, _name, item) => {
                      const share = (item.payload as { share?: number } | undefined)?.share ?? 0;
                      return [
                        `${formatVolume(Number(value ?? 0))} ${unit} · ${formatPercent(share)}`,
                        String(item.payload?.name ?? ""),
                      ];
                    }}
                  />
                </Treemap>
              </ResponsiveContainer>
            )}
          </div>
        </article>
      </main>
    </>
  );
}

function Kpi({
  label,
  value,
  hint,
  compact = false,
}: {
  label: string;
  value: string;
  hint: string;
  compact?: boolean;
}) {
  return (
    <article className="rounded-2xl border border-line bg-white px-4 py-3">
      <p className="text-sm text-muted">{label}</p>
      <p
        className={`mt-1 font-semibold text-ink ${
          compact ? "line-clamp-2 text-xl leading-snug" : "text-3xl tabular-nums"
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </article>
  );
}

function StackTip({
  active,
  payload,
  label,
  unit,
  series,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name?: string; value?: number; color?: string; dataKey?: string | number }>;
  label?: string | number;
  unit: string;
  series: { key: string; name: string }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload
    .map((item) => ({
      name: item.name ?? series.find((entry) => entry.key === String(item.dataKey))?.name ?? "",
      value: Number(item.value ?? 0),
      color: item.color ?? OTHER_FIELDS_COLOR,
    }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) return null;
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-medium text-ink">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((row) => (
          <li key={row.name} className="flex items-baseline justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
              {row.name}
            </span>
            <span className="tabular-nums text-muted">
              {formatVolume(row.value)} {unit} · {formatPercent(row.value / total)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LifetimeChart({
  rows,
  from,
  to,
  lastCompleteYear,
  today,
  selectedId,
  onSelect,
}: {
  rows: ReturnType<typeof lifetimeRows>;
  from: number;
  to: number;
  lastCompleteYear: number;
  today: string;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const todayYear = Number(today.slice(0, 4));
  const axisEnd = to >= lastCompleteYear ? todayYear + 1 : to + 1;
  const span = Math.max(axisEnd - from, 1);
  const endLabel = axisEnd - 1;

  if (rows.length === 0) {
    return <p className="text-sm text-muted">Ingen felt i utvalget.</p>;
  }

  return (
    <div>
      <div className="mb-1 grid grid-cols-[7.5rem_1fr] gap-2 text-xs text-muted sm:grid-cols-[9rem_1fr]">
        <span />
        <span className="flex justify-between tabular-nums">
          <span>{from}</span>
          <span>{endLabel}</span>
        </span>
      </div>
      <div className="max-h-[28rem] space-y-0.5 overflow-y-auto pr-1">
        {rows.map((row) => {
          const start = Math.max(yearFraction(row.start), from);
          const end = Math.min(yearFraction(row.end), axisEnd);
          const left = ((start - from) / span) * 100;
          const width = Math.max(((end - start) / span) * 100, 0.7);
          const selected = row.id === selectedId;
          const endText = row.shutDown ? row.end.slice(0, 4) : "i dag";
          return (
            <button
              key={row.id}
              type="button"
              className={`grid w-full grid-cols-[7.5rem_1fr] items-center gap-2 rounded-md px-1 py-0.5 text-left sm:grid-cols-[9rem_1fr] ${
                selected ? "bg-paper" : "hover:bg-paper"
              }`}
              aria-pressed={selected}
              title={`${row.name}, ${row.start.slice(0, 4)}–${endText}, ${areaLabel(row.area)}`}
              onClick={() => onSelect(row.id)}
            >
              <span className="truncate text-xs font-medium text-ink">{row.name}</span>
              <span className="relative h-3">
                <span
                  className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: AREA_COLORS[row.area] ?? OTHER_FIELDS_COLOR,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FieldCurve({
  field,
  product,
  unit,
  file,
}: {
  field: FieldProduction | null;
  product: Product;
  unit: string;
  file: ProductionFile;
}) {
  if (!field) {
    return (
      <p className="mt-3 text-sm text-muted">Klikk et felt for å se produksjonskurven.</p>
    );
  }
  const points = fieldCurve(field, product);
  const ytd = field.ytd ? productValue(field.ytd, product) : 0;
  const early = earlyProductionYear(field);
  return (
    <div id="feltkurve" className="mt-4 border-t border-line pt-3">
      <h3 className="text-sm font-semibold text-ink">{field.name}</h3>
      {early != null && (
        <p className="text-sm text-ink">Tidlig produksjon fra {early}</p>
      )}
      <p className="text-sm text-muted">
        {statusLabel(field.status)}
        {field.operator ? ` · ${field.operator}` : ""}. Kurven er hele år, i {unit}
        {file.ytdYear != null && ytd > 0
          ? ` Hittil i ${file.ytdYear}: ${formatVolume(ytd)} ${unit}`
          : ""}
      </p>
      {points.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Feltet har ingen produksjon i et helt år.</p>
      ) : (
        <div className="mt-2 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e6eef2" />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
              <YAxis
                tick={{ fontSize: 12, fill: "#5c6b7a" }}
                width={40}
                tickFormatter={(value) => formatNumber(Number(value))}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value) => [`${formatVolume(Number(value ?? 0))} ${unit}`, field.name]}
                labelFormatter={(label) => `År ${label}`}
              />
              <Line
                type="linear"
                dataKey="value"
                name={field.name}
                stroke="#0072B2"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function yearBounds(file: ProductionFile): { min: number; max: number } {
  let min = Infinity;
  for (const field of file.fields) {
    for (const year of field.years) min = Math.min(min, year.year);
  }
  return {
    min: Number.isFinite(min) ? min : file.lastCompleteYear,
    max: file.lastCompleteYear,
  };
}
