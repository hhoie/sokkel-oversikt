import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  type TreemapNode,
} from "recharts";
import { AREA_OPTIONS, areaLabel, type AreaId } from "../lib/areas";
import { fieldsInYear, mobileYearRows, tipAmount, tipHeading } from "../lib/chart-tip";
import { formatNumber, formatPercent, formatShortDate, formatVolume } from "../lib/format";
import {
  estimateReserveLabelWidth,
  reserveLabelAnchor,
  visibleReserveTicks,
} from "../lib/reserve-axis";
import {
  AREA_COLORS,
  OTHER_FIELDS_COLOR,
  PRODUCTS,
  fieldColors,
  earlyProductionYear,
  fieldCurve,
  fieldsInSelection,
  lifetimeRows,
  throughMonthText,
  shiftIsoDate,
  shutdownGapLabel,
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
  type ReserveBar,
  type ShelfPoint,
  type StackFieldAmount,
  type StackPoint,
  type StackSeries,
} from "../lib/production";
import { shelfProductionOeMill } from "../lib/fun-facts";
import type { FieldProduction, ProductionFile } from "../types";
import {
  CompactTip,
  TipFigures,
  useNarrowChart,
  usePinnedYear,
  YearClickCatch,
  YearMark,
} from "./ChartTip";
import { CopyLink } from "./CopyLink";
import { Filters } from "./Filters";
import { MethodLink, type MethodAnchor } from "./MethodNotes";
import { VolumeFacts } from "./VolumeFacts";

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
  years: [number, number];
  onYears: (next: [number, number]) => void;
  area: AreaId;
  onArea: (next: AreaId) => void;
  product: Product;
  onProduct: (next: Product) => void;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  shareHref: string;
  /** Øker når adressen skal åpne kurven. Nullstilles etter scrolling. */
  locate: number;
  onLocateHandled: () => void;
}

export function ProductionPanel({
  file,
  onOpenAbout,
  years,
  onYears,
  area,
  onArea,
  product,
  onProduct,
  selectedId,
  onSelect,
  shareHref,
  locate,
  onLocateHandled,
}: ProductionPanelProps) {
  const bounds = useMemo(() => yearBounds(file), [file]);
  const today = file.fetchedAt.slice(0, 10);

  useEffect(() => {
    if (locate === 0) return;
    const timer = window.setTimeout(() => {
      document.getElementById("feltkurve")?.scrollIntoView({ block: "start" });
      onLocateHandled();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [locate, onLocateHandled]);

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
  const through = throughMonthText(file.ytdYear, file.throughMonth);
  const ytdLabel = through ? `${unit}, ${through}` : "ikke rapportert";

  return (
    <>
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <Filters
            minYear={bounds.min}
            maxYear={bounds.max}
            years={years}
            onYears={onYears}
            area={area}
            onArea={onArea}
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
                    onClick={() => onProduct(option.id)}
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
            hint={through ? `${unit}, ${through}` : unit}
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
            {file.lastCompleteYear}, i {unit}{unit.endsWith(".") ? "" : "."} Klikk et felt i forklaringen for å se bare det.
          </p>
          {stack.series.length === 0 ? (
            <p className="text-sm text-muted">Ingen produksjon i utvalget.</p>
          ) : (
            <YearStack series={stack.series} points={stack.points} others={stack.others} unit={unit} />
          )}
        </article>

        <section className="grid gap-3 lg:grid-cols-2">
          <article id="sleipner-omradet" className="scroll-mt-6 rounded-2xl border border-line bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Produsert mot gjenværende</h2>
            <p className="mb-3 text-sm text-muted">
              Topp 15 etter opprinnelig utvinnbart, og stolpen rekker til det volumet. Mørkt er
              produsert til og med{" "}
              {file.reservesAsOf ? formatShortDate(file.reservesAsOf) : "siste hele år"}. Lyst er
              gjenværende per samme dato. Prosenten er produsert delt på opprinnelig utvinnbart.
            </p>
            <div className="h-[34rem]">
              {bars.length === 0 ? (
                <p className="text-sm text-muted">Ingen felt med anslag i utvalget.</p>
              ) : (
                <ReserveChart bars={bars} />
              )}
            </div>
          </article>

          <article className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Olje og gass</h2>
            <p className="mb-3 text-sm text-muted">
              Netto olje (mill Sm³) og netto gass (mrd Sm³) for feltene i utvalget. De to enhetene
              er like store som oljeekvivalenter. NGL og kondensat ligger utenfor linjene.
            </p>
            <OilGasChart points={shelf} />
          </article>
        </section>

        <article className="rounded-2xl border border-line bg-white p-4">
          <h2 className="text-base font-semibold text-ink">Levetid</h2>
          <p className="mb-3 text-sm text-muted">
            Fra produksjonsstart til i dag, eller til nedstengning. Et hull er en periode
            feltet var stengt og startet igjen. Klikk et felt for å se produksjonskurven.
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
            onSelect={onSelect}
          />
          <FieldCurve field={selectedField} product={product} unit={unit} file={file} shareHref={shareHref} />
        </article>

        <article className="rounded-2xl border border-line bg-white p-4">
          <h2 className="text-base font-semibold text-ink">Andel av produksjonen hittil</h2>
          <p className="mb-3 text-sm text-muted">
            Samlet {product === "oe" ? "oljeekvivalenter" : product === "oil" ? "olje" : "gass"} til
            nå{through ? `, ${through}` : ""}, i {unit}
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
                  nodeGap={2}
                  content={ShareTile}
                  label={false}
                  isAnimationActive={false}
                >
                  <Tooltip
                    content={(props) => (
                      <ShareTip
                        active={props.active}
                        payload={props.payload?.map((item) => {
                          const row = item.payload as { name?: unknown; value?: unknown; share?: unknown } | undefined;
                          return {
                            name: typeof row?.name === "string" ? row.name : "",
                            value: Number(row?.value ?? item.value ?? 0),
                            share: typeof row?.share === "number" ? row.share : 0,
                          };
                        })}
                        unit={unit}
                      />
                    )}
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

function YearStack({
  series,
  points,
  others,
  unit,
}: {
  series: StackSeries[];
  points: StackPoint[];
  others: StackFieldAmount[];
  unit: string;
}) {
  const othersListId = useId();
  const [isolatedKey, setIsolatedKey] = useState<string | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);
  const [restYear, setRestYear] = useState<number | null>(null);
  const narrow = useNarrowChart();
  const { rootRef, year, onChartClick, clear } = usePinnedYear(narrow);
  const isolated = series.some((item) => item.key === isolatedKey) ? isolatedKey : null;
  const showOthers = othersOpen && others.length > 0;
  const drawn = isolated ? series.filter((item) => item.key === isolated) : series;
  const data = points.map((point) => {
    if (!isolated) return { year: point.year, ...point.values };
    return { year: point.year, [isolated]: point.values[isolated] ?? 0 };
  });
  const pinned = year == null ? undefined : points.find((point) => point.year === year);
  const restOpen = restYear === year && year != null;

  useEffect(() => {
    if (isolatedKey && !series.some((item) => item.key === isolatedKey)) setIsolatedKey(null);
  }, [isolatedKey, series]);

  useEffect(() => {
    if (year != null && !points.some((point) => point.year === year)) clear();
  }, [points, year, clear]);

  useEffect(() => {
    if (year == null) setRestYear(null);
  }, [year]);

  function onLegend(key: string) {
    if (key === "other") {
      setIsolatedKey(null);
      setOthersOpen((open) => !open);
      return;
    }
    setOthersOpen(false);
    setIsolatedKey((current) => (current === key ? null : key));
  }

  return (
    <>
      <div ref={rootRef}>
        <div className="h-96">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
            onClick={onChartClick}
          >
            <CartesianGrid vertical={false} stroke="#e6eef2" />
            <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
            <YAxis
              tick={{ fontSize: 12, fill: "#5c6b7a" }}
              width={48}
              tickFormatter={(value) => formatNumber(Number(value))}
            />
            {narrow ? (
              <YearClickCatch />
            ) : (
              <Tooltip
                cursor={{ stroke: "#142033", strokeWidth: 1 }}
                content={(props) => (
                  <StackTip
                    active={props.active}
                    label={
                      typeof props.label === "number" || typeof props.label === "string"
                        ? props.label
                        : undefined
                    }
                    payload={props.payload?.map((item) => ({
                      name: item.name == null ? undefined : String(item.name),
                      value: Number(item.value ?? 0),
                      dataKey:
                        typeof item.dataKey === "string" || typeof item.dataKey === "number"
                          ? item.dataKey
                          : undefined,
                    }))}
                    unit={unit}
                    series={series}
                    points={points}
                  />
                )}
              />
            )}
            {drawn.map((item) => (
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
            {narrow && <YearMark year={year} />}
          </AreaChart>
        </ResponsiveContainer>
        </div>
        {narrow && pinned && (
          <MobileYearTip
            year={pinned.year}
            unit={unit}
            series={drawn}
            point={pinned}
            splitOthers={isolated == null}
            restOpen={restOpen}
            onToggleRest={() => setRestYear((current) => (current === pinned.year ? null : pinned.year))}
          />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
        {isolated && (
          <button
            type="button"
            className="rounded-md px-1.5 py-1 text-xs font-medium text-fjord hover:bg-paper"
            onClick={() => setIsolatedKey(null)}
          >
            Vis alle
          </button>
        )}
        {series.map((item) => {
          const active = item.key === isolated || (item.key === "other" && showOthers);
          const dimmed = isolated != null && item.key !== isolated;
          return (
            <button
              key={item.key}
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs ${
                active ? "bg-paper font-medium text-ink ring-1 ring-line" : "text-ink hover:bg-paper"
              } ${dimmed ? "opacity-45" : ""}`}
              aria-pressed={item.key === "other" ? undefined : item.key === isolated}
              aria-expanded={item.key === "other" ? showOthers : undefined}
              aria-controls={item.key === "other" && showOthers ? othersListId : undefined}
              onClick={() => onLegend(item.key)}
            >
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: item.color, opacity: item.key === "other" ? 0.55 : 1 }}
              />
              {item.name}
            </button>
          );
        })}
      </div>
      {showOthers && (
        <div id={othersListId} className="mt-3 rounded-xl border border-line">
          <p className="border-b border-line px-3 py-2 text-sm font-medium text-ink">
            Andre felt i perioden ({formatNumber(others.length)})
          </p>
          <ul className="max-h-60 overflow-y-auto px-3 py-1">
            {others.map((field) => (
              <li
                key={field.id}
                className="flex items-baseline justify-between gap-3 py-0.5 text-sm"
              >
                <span className="text-ink">{field.name}</span>
                <span className="tabular-nums text-muted">
                  {formatVolume(field.value)} {unit}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function StackTip({
  active,
  payload,
  label,
  unit,
  series,
  points,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name?: string; value?: number; dataKey?: string | number }>;
  label?: string | number;
  unit: string;
  series: { key: string; name: string }[];
  points: StackPoint[];
}) {
  if (!active || !payload || payload.length === 0 || label == null) return null;
  const rows = payload
    .map((item) => ({
      key: String(item.dataKey ?? item.name ?? ""),
      name: item.name ?? series.find((entry) => entry.key === String(item.dataKey))?.name ?? "",
      value: Number(item.value ?? 0),
    }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) return null;
  const yearOthers = points.find((point) => point.year === Number(label))?.others ?? [];
  const topOthers = yearOthers.slice(0, 5);
  const restOthers = yearOthers.length - topOthers.length;
  return (
    <CompactTip heading={tipHeading(label, unit)}>
      {rows.map((row) => (
        <li key={row.key}>
          <TipFigures name={row.name} amount={tipAmount(row.value, total, formatVolume)} />
          {row.key === "other" && topOthers.length > 0 && (
            <ul className="mt-0.5 ml-3 space-y-0.5">
              {topOthers.map((field) => (
                <li key={field.id}>
                  <TipFigures name={field.name} amount={tipAmount(field.value, total, formatVolume)} />
                </li>
              ))}
              {restOthers > 0 && <li className="text-muted">+ {formatNumber(restOthers)} andre</li>}
            </ul>
          )}
        </li>
      ))}
    </CompactTip>
  );
}

function MobileYearTip({
  year,
  unit,
  series,
  point,
  splitOthers,
  restOpen,
  onToggleRest,
}: {
  year: number;
  unit: string;
  series: { key: string; name: string }[];
  point: StackPoint;
  splitOthers: boolean;
  restOpen: boolean;
  onToggleRest: () => void;
}) {
  const fields = fieldsInYear(series, point.values, splitOthers ? point.others : []);
  const { shown, rest, restSum, total } = mobileYearRows(fields);
  return (
    <CompactTip heading={tipHeading(year, unit)} docked>
      {shown.map((field) => (
        <li key={field.key}>
          <TipFigures name={field.name} amount={tipAmount(field.value, total, formatVolume)} />
        </li>
      ))}
      {rest.length > 0 && (
        <li>
          <button
            type="button"
            className="block w-full rounded-sm py-0.5 text-left hover:bg-paper"
            aria-expanded={restOpen}
            onClick={onToggleRest}
          >
            <TipFigures name="Andre felt" amount={tipAmount(restSum, total, formatVolume)} />
          </button>
          {restOpen && (
            <ul className="mt-0.5 max-h-48 space-y-0.5 overflow-y-auto pl-3">
              {rest.map((field) => (
                <li key={field.key}>
                  <TipFigures name={field.name} amount={tipAmount(field.value, total, formatVolume)} />
                </li>
              ))}
            </ul>
          )}
        </li>
      )}
    </CompactTip>
  );
}

function OilGasChart({ points }: { points: ShelfPoint[] }) {
  const narrow = useNarrowChart();
  const { rootRef, year, onChartClick, clear } = usePinnedYear(narrow);
  const pinned = year == null ? undefined : points.find((point) => point.year === year);

  useEffect(() => {
    if (year != null && !points.some((point) => point.year === year)) clear();
  }, [points, year, clear]);

  return (
    <div ref={rootRef}>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
            onClick={onChartClick}
          >
            <CartesianGrid vertical={false} stroke="#e6eef2" />
            <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#5c6b7a" }} minTickGap={28} />
            <YAxis
              tick={{ fontSize: 12, fill: "#5c6b7a" }}
              width={48}
              tickFormatter={(value) => formatNumber(Number(value))}
            />
            {narrow ? (
              <YearClickCatch />
            ) : (
              <Tooltip
                cursor={{ stroke: "#142033", strokeWidth: 1 }}
                content={(props) => {
                  if (!props.active) return null;
                  const row = props.payload?.[0]?.payload as ShelfPoint | undefined;
                  if (!row) return null;
                  return <OilGasTip year={row.year} oil={row.oil} gas={row.gas} />;
                }}
              />
            )}
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="linear" dataKey="oil" name="Olje" stroke="#E69F00" strokeWidth={2} dot={false} />
            <Line type="linear" dataKey="gas" name="Gass" stroke="#0072B2" strokeWidth={2} dot={false} />
            {narrow && <YearMark year={year} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {narrow && pinned && <OilGasTip year={pinned.year} oil={pinned.oil} gas={pinned.gas} docked />}
    </div>
  );
}

function OilGasTip({
  year,
  oil,
  gas,
  docked = false,
}: {
  year: number;
  oil: number;
  gas: number;
  docked?: boolean;
}) {
  const lines = [
    { key: "oil", name: "Olje", value: oil },
    { key: "gas", name: "Gass", value: gas },
  ].filter((line) => line.value > 0);
  const total = lines.reduce((sum, line) => sum + line.value, 0);
  return (
    <CompactTip heading={tipHeading(year, "mill Sm³ o.e.")} docked={docked}>
      {lines.map((line) => (
        <li key={line.key}>
          <TipFigures name={line.name} amount={tipAmount(line.value, total, formatVolume)} />
        </li>
      ))}
    </CompactTip>
  );
}

const TILE_FONT = '12px "Segoe UI", "Helvetica Neue", sans-serif';
const TILE_SIZE = 12;
const TILE_PAD_X = 6;
const TILE_PAD_Y = 4;
let tileMeasure: CanvasRenderingContext2D | null = null;

function tileLabelWidth(text: string): number {
  if (tileMeasure == null && typeof document !== "undefined") {
    tileMeasure = document.createElement("canvas").getContext("2d");
    if (tileMeasure) tileMeasure.font = TILE_FONT;
  }
  if (!tileMeasure) return text.length * 7;
  return tileMeasure.measureText(text).width;
}

function channelLuminance(pair: string): number {
  const value = parseInt(pair, 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function tileLuminance(fill: string): number {
  const hex = fill.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return 0;
  return (
    0.2126 * channelLuminance(hex.slice(0, 2)) +
    0.7152 * channelLuminance(hex.slice(2, 4)) +
    0.0722 * channelLuminance(hex.slice(4, 6))
  );
}

function tileTextFill(fill: string): string {
  const background = tileLuminance(fill);
  const white = 1.05 / (background + 0.05);
  const ink = (background + 0.05) / (tileLuminance("#142033") + 0.05);
  return white >= ink ? "#ffffff" : "#142033";
}

/** Andeler under 0,05 % ville ellers blitt avrundet til 0 %. */
function formatShare(share: number): string {
  if (share > 0 && share < 0.0005) return "< 0,1 %";
  return formatPercent(share);
}

function ShareTile(node: TreemapNode): ReactElement {
  if (node.depth !== 1 || node.width <= 0 || node.height <= 0) return <g />;
  const fill = typeof node.fill === "string" ? node.fill : OTHER_FIELDS_COLOR;
  const name = node.name;
  const share = typeof node.share === "number" ? node.share : 0;
  const showName =
    name.length > 0 &&
    tileLabelWidth(name) + TILE_PAD_X * 2 <= node.width &&
    TILE_SIZE + TILE_PAD_Y * 2 <= node.height;
  return (
    <g>
      <rect
        x={node.x}
        y={node.y}
        width={node.width}
        height={node.height}
        fill={fill}
        stroke="#ffffff"
        strokeWidth={2}
        role="img"
        aria-label={`${name}, ${formatShare(share)}`}
        data-recharts-item-index={String(node.tooltipIndex)}
      />
      {showName && (
        <text
          x={node.x + node.width / 2}
          y={node.y + node.height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={tileTextFill(fill)}
          fontSize={TILE_SIZE}
          fontFamily='Segoe UI, "Helvetica Neue", sans-serif'
          pointerEvents="none"
        >
          {name}
        </text>
      )}
    </g>
  );
}

function ShareTip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name: string; value: number; share: number }>;
  unit: string;
}) {
  const row = active ? payload?.[0] : undefined;
  if (!row || !row.name) return null;
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-medium text-ink">{row.name}</p>
      <p className="tabular-nums text-muted">
        {formatShare(row.share)} · {formatVolume(row.value)} {unit}
      </p>
    </div>
  );
}

function placeSpan(
  startIso: string,
  endIso: string,
  from: number,
  axisEnd: number,
  span: number,
  minWidth: number,
): { left: number; width: number } | null {
  const start = Math.max(yearFraction(startIso), from);
  const end = Math.min(yearFraction(endIso), axisEnd);
  if (end <= start) return null;
  return {
    left: ((start - from) / span) * 100,
    width: Math.max(((end - start) / span) * 100, minWidth),
  };
}

function lifetimeBars(
  row: ReturnType<typeof lifetimeRows>[number],
  from: number,
  axisEnd: number,
  span: number,
): { left: number; width: number }[] {
  const ranges: { start: string; end: string }[] = [];
  let cursor = row.start;
  for (const gap of row.gaps ?? []) {
    if (gap.from > cursor) ranges.push({ start: cursor, end: gap.from });
    const resume = shiftIsoDate(gap.to, 1);
    if (resume > cursor) cursor = resume;
  }
  if (cursor < row.end) ranges.push({ start: cursor, end: row.end });
  return ranges.flatMap((range) => {
    const bar = placeSpan(range.start, range.end, from, axisEnd, span, 0.7);
    return bar ? [bar] : [];
  });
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
          const selected = row.id === selectedId;
          const endText = row.shutDown ? row.end.slice(0, 4) : "i dag";
          const rowTitle = `${row.name}, ${row.start.slice(0, 4)}–${endText}, ${areaLabel(row.area)}`;
          const bars = lifetimeBars(row, from, axisEnd, span);
          return (
            <button
              key={row.id}
              type="button"
              className={`grid w-full grid-cols-[7.5rem_1fr] items-center gap-2 rounded-md px-1 py-0.5 text-left sm:grid-cols-[9rem_1fr] ${
                selected ? "bg-paper" : "hover:bg-paper"
              }`}
              aria-pressed={selected}
              onClick={() => onSelect(row.id)}
            >
              <span className="truncate text-xs font-medium text-ink" title={rowTitle}>
                {row.name}
              </span>
              <span className="relative h-3">
                {bars.map((bar) => (
                  <span
                    key={`${bar.left}-${bar.width}`}
                    className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full"
                    style={{
                      left: `${bar.left}%`,
                      width: `${bar.width}%`,
                      backgroundColor: AREA_COLORS[row.area] ?? OTHER_FIELDS_COLOR,
                    }}
                    title={rowTitle}
                  />
                ))}
                {(row.gaps ?? []).map((gap) => {
                  // Eget mål, så hover viser nedstengningen og ikke feltlinjen.
                  const hole = placeSpan(gap.from, shiftIsoDate(gap.to, 1), from, axisEnd, span, 0);
                  if (!hole) return null;
                  const label = shutdownGapLabel(gap);
                  return (
                    <span
                      key={gap.from}
                      className="absolute top-0 z-10 h-full"
                      style={{ left: `${hole.left}%`, width: `${hole.width}%` }}
                      title={label}
                      aria-label={label}
                    />
                  );
                })}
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
  shareHref,
}: {
  field: FieldProduction | null;
  product: Product;
  unit: string;
  file: ProductionFile;
  shareHref: string;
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
    <div id="feltkurve" className="mt-4 scroll-mt-6 border-t border-line pt-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{field.name}</h3>
        <CopyLink href={shareHref} />
      </div>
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
      {field.recoverableOe != null && field.recoverableOe > 0 && (
        <VolumeFacts
          name={field.name}
          millSm3Oe={field.recoverableOe}
          shelf={{ oeMill: shelfProductionOeMill(file) }}
        />
      )}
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

const PRODUCED_COLOR = "#0c3d4e";
const REMAINING_COLOR = "#c5dbe3";
/** Under 600 px ligger feltnavnet over stolpen, så stolpen og aksen får hele bredden. */
const RESERVE_COLUMNS =
  "grid-cols-1 min-[600px]:grid-cols-[minmax(11rem,18rem)_minmax(0,1fr)]";

const SLEIPNER_BAR_NOTE =
  "Gass fra Sleipner Vest og Gungne prosesseres og selges via Sleipner Øst. Feltene vises samlet fordi produksjonen er ført på tvers av dem.";

function barNotes(bar: ReserveBar): { key: string; label: string; text: string }[] {
  const notes: { key: string; label: string; text: string }[] = [];
  if (bar.combined) {
    notes.push({ key: "samlet", label: "Sleipner-området", text: SLEIPNER_BAR_NOTE });
  }
  if (bar.deviation) {
    notes.push({
      key: "avvik",
      label: bar.name,
      text: `Produsert ${formatVolume(bar.produced)}, gjenværende ${formatVolume(bar.remaining)} og opprinnelig utvinnbart ${formatVolume(bar.recoverable)} mill Sm³ o.e. Summen avviker mer enn 5 % fra opprinnelig utvinnbart.`,
    });
  }
  return notes;
}

function reserveAxis(max: number): { domain: number; ticks: number[] } {
  if (!(max > 0)) return { domain: 1, ticks: [0, 1] };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((factor) => factor * pow).find((value) => value >= rough) ?? pow * 10;
  const ticks: number[] = [];
  for (let value = 0; value <= max + step * 0.001; value += step) {
    ticks.push(Math.round(value * 1e6) / 1e6);
  }
  const last = ticks[ticks.length - 1] ?? 0;
  if (last <= max) ticks.push(Math.round((last + step) * 1e6) / 1e6);
  return { domain: ticks[ticks.length - 1] || max, ticks };
}

function sameWidths(left: ReadonlyMap<number, number>, right: ReadonlyMap<number, number>): boolean {
  if (left.size !== right.size) return false;
  for (const [tick, width] of right) {
    if (left.get(tick) !== width) return false;
  }
  return true;
}

function measureReserveLabels(track: HTMLElement, ticks: readonly number[]): Map<number, number> {
  const style = getComputedStyle(track);
  const probe = document.createElement("span");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.whiteSpace = "nowrap";
  probe.style.fontSize = style.fontSize;
  probe.style.fontFamily = style.fontFamily;
  probe.style.fontWeight = style.fontWeight;
  probe.style.letterSpacing = style.letterSpacing;
  probe.style.fontVariantNumeric = "tabular-nums";
  document.body.appendChild(probe);
  try {
    const widths = new Map<number, number>();
    for (const tick of ticks) {
      probe.textContent = formatNumber(tick);
      widths.set(tick, Math.ceil(probe.getBoundingClientRect().width));
    }
    return widths;
  } finally {
    probe.remove();
  }
}

function ReserveChart({ bars }: { bars: ReserveBar[] }) {
  const [hoverId, setHoverId] = useState<number | null>(null);
  const max = Math.max(...bars.map((bar) => bar.recoverable));
  const { domain, ticks } = useMemo(() => reserveAxis(max), [max]);
  const trackRef = useRef<HTMLDivElement>(null);
  const [axisMeasure, setAxisMeasure] = useState<{ width: number; labels: ReadonlyMap<number, number> }>({
    width: -1,
    labels: new Map(),
  });

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const apply = () => {
      const width = Math.floor(track.getBoundingClientRect().width);
      const labels = measureReserveLabels(track, ticks);
      setAxisMeasure((current) =>
        current.width === width && sameWidths(current.labels, labels) ? current : { width, labels },
      );
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(track);
    return () => observer.disconnect();
  }, [ticks]);

  const shown = useMemo(
    () =>
      visibleReserveTicks(
        ticks.map((tick) => ({
          tick,
          width: axisMeasure.labels.get(tick) ?? estimateReserveLabelWidth(formatNumber(tick)),
        })),
        domain,
        axisMeasure.width,
      ),
    [ticks, domain, axisMeasure],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ul className="flex min-h-0 flex-1 flex-col" aria-label="Produsert mot gjenværende">
        {bars.map((bar, index) => {
          const notes = barNotes(bar);
          const producedShare = bar.recoverable > 0 ? (bar.producedLength / bar.recoverable) * 100 : 0;
          return (
            <li
              key={`${bar.id}-${bar.name}`}
              className={`grid min-h-0 flex-1 items-center gap-x-2 gap-y-0.5 max-[599px]:grid-rows-[auto_minmax(0,1fr)] ${RESERVE_COLUMNS}`}
              onMouseEnter={() => setHoverId(bar.id)}
              onMouseMove={(event) => {
                const target = event.target;
                const overNote = target instanceof Element && Boolean(target.closest("[data-reserve-note]"));
                setHoverId(overNote ? null : bar.id);
              }}
              onMouseLeave={() => setHoverId((current) => (current === bar.id ? null : current))}
            >
              <p className="min-w-0 text-[11px] leading-tight text-ink min-[600px]:text-right">
                {bar.name}
                <span className="min-[600px]:hidden"> · </span>
                <span className="hidden min-[600px]:inline"> </span>
                {wholePercent.format(bar.share)} produsert
              </p>
              <div className="relative h-full min-h-3.5 w-full">
                <div className="absolute inset-y-0 right-6 left-0">
                  {ticks.map((tick) => (
                    <span
                      key={tick}
                      className="absolute inset-y-0 border-l border-[#e6eef2]"
                      style={{ left: `${(tick / domain) * 100}%` }}
                    />
                  ))}
                  <div
                    className="absolute top-1/2 flex h-3.5 -translate-y-1/2"
                    style={{ width: `${(bar.recoverable / domain) * 100}%` }}
                    role="img"
                    aria-label={`${bar.name}, ${wholePercent.format(bar.share)} produsert. Produsert ${formatVolume(bar.produced)}, gjenværende ${formatVolume(bar.remaining)}, opprinnelig utvinnbart ${formatVolume(bar.recoverable)} mill Sm³ o.e.`}
                  >
                    <span
                      className="h-full"
                      style={{ width: `${producedShare}%`, backgroundColor: PRODUCED_COLOR }}
                    />
                    <span
                      className="h-full"
                      style={{ width: `${100 - producedShare}%`, backgroundColor: REMAINING_COLOR }}
                    />
                  </div>
                  {notes.length > 0 && (
                    <span
                      className="absolute top-1/2 z-10 flex -translate-y-1/2 gap-0.5"
                      style={{ left: `calc(${(bar.recoverable / domain) * 100}% + 2px)` }}
                    >
                      {notes.map((note) => (
                        <BarNote key={note.key} label={note.label} text={note.text} />
                      ))}
                    </span>
                  )}
                  {hoverId === bar.id && (
                    <div
                      className={`pointer-events-none absolute left-0 z-20 w-max rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-sm ${
                        index < 2 ? "top-full mt-1" : "bottom-full mb-1"
                      }`}
                    >
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-ink">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PRODUCED_COLOR }} />
                          Produsert
                        </span>
                        <span className="tabular-nums text-muted">
                          {formatVolume(bar.produced)} mill Sm³ o.e.
                        </span>
                      </p>
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-ink">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: REMAINING_COLOR }} />
                          Gjenværende
                        </span>
                        <span className="tabular-nums text-muted">
                          {formatVolume(bar.remaining)} mill Sm³ o.e.
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className={`mt-1 grid gap-x-2 ${RESERVE_COLUMNS}`}>
        <span className="hidden min-[600px]:block" />
        <div className="relative h-5 text-xs text-muted">
          <div ref={trackRef} className="absolute inset-y-0 right-6 left-0">
            {shown.map((tick, index) => {
              const anchor = reserveLabelAnchor(index, shown.length, tick, domain);
              const transform =
                anchor === "end" ? "translateX(-100%)" : anchor === "middle" ? "translateX(-50%)" : "translateX(0)";
              return (
                <span
                  key={tick}
                  className="absolute top-0 tabular-nums whitespace-nowrap"
                  style={{ left: `${(tick / domain) * 100}%`, transform }}
                >
                  {formatNumber(tick)}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: PRODUCED_COLOR }} />
          Produsert
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: REMAINING_COLOR }} />
          Gjenværende
        </span>
      </div>
    </div>
  );
}

function BarNote({ label, text }: { label: string; text: string }) {
  const tipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 272 });
  const closeTimer = useRef<number | null>(null);
  const open = pinned || hover;

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  function keepOpen() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setHover(true);
  }

  function scheduleClose() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setHover(false), 160);
  }

  useEffect(() => {
    if (!pinned) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setPinned(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPinned(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pinned]);

  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const tip = tipRef.current;
    if (!button || !tip) return;
    const rect = button.getBoundingClientRect();
    const height = tip.offsetHeight;
    const width = Math.min(272, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - 12 - width));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    setCoords((prev) =>
      Math.abs(prev.top - top) < 1 && Math.abs(prev.left - left) < 1 && prev.width === width
        ? prev
        : { top, left, width },
    );
  }, [open, text]);

  return (
    <span ref={rootRef} data-reserve-note="" className="inline-flex">
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-line bg-white text-[10px] leading-none font-semibold text-muted hover:border-fjord hover:text-fjord"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        aria-label={`Merknad om ${label}`}
        onClick={(event) => {
          event.stopPropagation();
          setPinned((value) => !value);
        }}
        onMouseEnter={(event) => {
          event.stopPropagation();
          keepOpen();
        }}
        onMouseLeave={scheduleClose}
        onBlur={() => setHover(false)}
      >
        i
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={tipId}
            role="tooltip"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-50 rounded-lg bg-ink px-3 py-2 text-left text-xs leading-relaxed font-normal text-white shadow-lg"
            onMouseEnter={keepOpen}
            onMouseLeave={scheduleClose}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}

export function productionYearSpan(file: ProductionFile): { min: number; max: number } {
  return yearBounds(file);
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
