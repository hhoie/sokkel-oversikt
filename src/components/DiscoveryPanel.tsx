import { useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Filters } from "./Filters";
import { DiscoveryList } from "./DiscoveryList";
import { DiscoveryMap } from "./DiscoveryMap";
import { FinderList } from "./FinderList";
import { MapBoundary } from "./ErrorBoundary";
import { DiscoveryTimeline } from "./DiscoveryTimeline";
import { MethodLink, type MethodAnchor } from "./MethodNotes";
import { TermInfo } from "./TermInfo";
import type { AreaId } from "../lib/areas";
import {
  activeCategoryLabels,
  applyCategoryFilter,
  categoryLegend,
  formatFilterSummary,
  onlyCategory,
  showAllCategories,
  toggleCategory,
} from "../lib/category-filter";
import {
  DISCOVERY_CATEGORIES,
  SIZE_MEASURES,
  discoveryCategory,
  measureOf,
  type SizeMeasure,
} from "../lib/discoveries";
import { formatNumber, formatVolume, formatWholePercent } from "../lib/format";
import type { ShelfYear } from "../lib/fun-facts";
import { type MapFocus, type MapSearchHit, sizeSearchItems } from "../lib/map-search";
import type { Well } from "../lib/wells";
import type { DiscoveryFile, FieldProduction, SizeUnit } from "../types";

const CATEGORY_IDS = DISCOVERY_CATEGORIES.map((group) => group.id);

interface DiscoveryPanelProps {
  file: DiscoveryFile | null;
  wells: Well[];
  fields: FieldProduction[];
  productionReady: boolean;
  onOpenAbout: (anchor: MethodAnchor) => void;
  onOpenWell: (wellId: string) => void;
  shelf: ShelfYear | null;
  years: [number, number] | null;
  onYears: (next: [number, number]) => void;
  area: AreaId;
  onArea: (next: AreaId) => void;
  measure: SizeMeasure;
  onMeasure: (next: SizeMeasure) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  hiddenHc: ReadonlySet<string>;
  onHiddenHc: Dispatch<SetStateAction<ReadonlySet<string>>>;
  shareHref: string;
  addressFocus: MapFocus | null;
  onAddressFocusHandled: () => void;
  onMapReady?: () => void;
}

export function DiscoveryPanel({
  file,
  wells,
  fields,
  productionReady,
  onOpenAbout,
  onOpenWell,
  shelf,
  years,
  onYears,
  area,
  onArea,
  measure,
  onMeasure,
  selectedId,
  onSelect,
  hiddenHc,
  onHiddenHc,
  shareHref,
  addressFocus,
  onAddressFocusHandled,
  onMapReady,
}: DiscoveryPanelProps) {
  const bounds = useMemo(
    () => (file ? yearBounds(file.discoveries) : { min: 1966, max: 2026 }),
    [file],
  );
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const focusToken = useRef(0);

  const activeFocus = focus ?? addressFocus;

  const inView = useMemo(() => {
    if (!file || !years) return [];
    return file.discoveries.filter((row) => inSelection(row.year, row.area, years, area));
  }, [file, years, area]);
  const counted = useMemo(
    () => applyCategoryFilter(inView, hiddenHc, (row) => discoveryCategory(row.hc)),
    [inView, hiddenHc],
  );
  const sizedAll = useMemo(() => {
    if (!file || !years) return [];
    return file.sizes.filter((row) => inSelection(row.year, row.area, years, area));
  }, [file, years, area]);
  const sized = useMemo(
    () => applyCategoryFilter(sizedAll, hiddenHc, (row) => discoveryCategory(row.hc)),
    [sizedAll, hiddenHc],
  );
  const ranked = useMemo(
    () =>
      sized
        .filter((row) => measureOf(row, measure) > 0)
        .sort(
          (a, b) =>
            measureOf(b, measure) - measureOf(a, measure) || a.name.localeCompare(b.name, "nb"),
        ),
    [sized, measure],
  );
  const visibleSelection = sized.some((row) => row.id === selectedId) ? selectedId : null;
  const visibleSizeIds = useMemo(() => new Set(sized.map((row) => row.id)), [sized]);
  const searchItems = useMemo(
    () => (file ? sizeSearchItems(file.sizes, visibleSizeIds) : []),
    [file, visibleSizeIds],
  );
  const legend = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of sizedAll) {
      if (measureOf(row, measure) <= 0) continue;
      const category = discoveryCategory(row.hc);
      if (category === "uten-type") continue;
      counts[category] = (counts[category] ?? 0) + 1;
    }
    // Uten type har ofte ingen størrelse, og vises da ikke som sirkel.
    counts["uten-type"] = inView.filter((row) => discoveryCategory(row.hc) === "uten-type").length;
    return categoryLegend(DISCOVERY_CATEGORIES, counts);
  }, [sizedAll, measure, inView]);
  const fieldCount = sized.filter((row) => row.kind === "felt").length;
  const undevelopedCount = sized.filter((row) => row.kind === "funn").length;
  const developed = counted.filter((row) => row.fieldId != null).length;
  const sumOe = sized.reduce((sum, row) => sum + row.oe, 0);
  const largest = ranked[0] ?? null;
  const labeled = useMemo(() => new Set(ranked.slice(0, 10).map((row) => row.id)), [ranked]);
  const needle = query.trim().toLocaleLowerCase("nb");
  const searched = needle
    ? ranked.filter((row) => matchesQuery(row, needle))
    : ranked;

  function pickSize(hit: MapSearchHit) {
    if (hit.outside) {
      onYears([bounds.min, bounds.max]);
      onArea("alle");
      onHiddenHc(showAllCategories());
    }
    onSelect(hit.id);
    focusToken.current += 1;
    setFocus({ id: hit.id, lng: hit.lng, lat: hit.lat, token: focusToken.current });
  }

  return (
    <>
      {file && years && (
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <Filters
            minYear={bounds.min}
            maxYear={bounds.max}
            years={years}
            onYears={onYears}
            area={area}
            onArea={onArea}
            summary={formatFilterSummary(
              `${formatNumber(counted.length)} funn i utvalget`,
              activeCategoryLabels(hiddenHc, DISCOVERY_CATEGORIES),
            )}
          >
            <div className="flex flex-wrap gap-1 rounded-lg bg-paper p-1" role="radiogroup" aria-label="Størrelse">
              {SIZE_MEASURES.map((option) => {
                const active = option.id === measure;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`rounded-md px-2.5 py-1 text-sm ${
                      active ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"
                    }`}
                    onClick={() => onMeasure(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </Filters>
        </div>
      </div>
      )}

      <main className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6">
        {file?.source === "factpages-csv" && (
          <p className="rounded-xl bg-white px-4 py-2 text-sm text-muted ring-1 ring-line">
            Koordinatene kommer fra FactPages-CSV fordi API-et ikke svarte. Desimalgradene er
            ofte ED50, ikke WGS84.
          </p>
        )}
        {file && years && (
        <>
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Nøkkeltall">
          <Kpi
            label="Antall funn"
            value={formatNumber(counted.length)}
            hint="Alle funn registrert hos Sodir, også fra andre brønntyper"
          />
          <Kpi
            label={
              <>
                Bygget ut
                <TermInfo
                  text="Et funn er bygget ut når det inngår i et felt som produserer, er godkjent for produksjon eller har vært i produksjon. Resten er funn som er under vurdering, for små eller ikke lønnsomme."
                  label="bygget ut"
                />
              </>
            }
            value={counted.length === 0 ? "–" : formatWholePercent(developed / counted.length)}
            hint={`${formatNumber(developed)} av ${formatNumber(counted.length)} funn er blitt en del av et felt`}
          />
          <Kpi
            label={
              <>
                Sum o.e.
                <TermInfo term="Oljeekvivalenter (o.e.)" label="o.e." />
              </>
            }
            value={formatVolume(sumOe)}
            hint={
              <>
                mill Sm³ o.e., opprinnelig utvinnbart
                <TermInfo term="Opprinnelig utvinnbart" label="opprinnelig utvinnbart" />
              </>
            }
          />
          <Kpi
            label="Største"
            value={largest?.name ?? "–"}
            hint={
              largest
                ? `${formatVolume(measureOf(largest, measure))} ${
                    SIZE_MEASURES.find((item) => item.id === measure)?.unit ?? ""
                  }`
                : "Ingen størrelse i utvalget"
            }
            compact
          />
        </section>
        <MethodLink anchor="tall-funn" onOpen={onOpenAbout} />
        <p className="text-sm text-muted">
          Vist på kartet: {formatNumber(sized.length)} ({formatNumber(fieldCount)} felt og{" "}
          {formatNumber(undevelopedCount)} funn som ikke er bygget ut)
        </p>
        </>
        )}
        <MapBoundary>
          <DiscoveryMap
            rows={sized}
            dataReady={file != null && years != null}
            measure={measure}
            selectedId={visibleSelection}
            onSelect={onSelect}
            area={area}
            shelf={shelf}
            searchItems={searchItems}
            onSearchPick={pickSize}
            focus={activeFocus}
            onFocusHandled={() => {
              setFocus(null);
              onAddressFocusHandled();
            }}
            legend={legend}
            hiddenCategories={hiddenHc}
            onToggleCategory={(id) => onHiddenHc((current) => toggleCategory(current, id))}
            onOnlyCategory={(id) => onHiddenHc(onlyCategory(id, CATEGORY_IDS))}
            onShowAllCategories={() => onHiddenHc(showAllCategories())}
            shareHref={shareHref}
            onReady={onMapReady}
          />
        </MapBoundary>
        {file && years && (
        <>
        <FinderList
          rows={sizedAll}
          wells={wells}
          fields={fields}
          productionReady={productionReady}
          onOpenWell={onOpenWell}
        />
        <div className="grid gap-3 lg:grid-cols-2">
          <DiscoveryTimeline rows={ranked} measure={measure} labeledIds={labeled} />
          <DiscoveryList
            rows={searched.slice(0, 20)}
            measure={measure}
            total={searched.length}
            query={query}
            onQuery={setQuery}
            selectedId={visibleSelection}
            onSelect={onSelect}
          />
        </div>
        </>
        )}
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
  label: ReactNode;
  value: string;
  hint: ReactNode;
  compact?: boolean;
}) {
  return (
    <article className="rounded-2xl border border-line bg-white px-4 py-3">
      <div className="text-sm text-muted">{label}</div>
      <p
        className={`mt-1 font-semibold text-ink ${
          compact ? "line-clamp-2 text-xl leading-snug" : "text-3xl tabular-nums"
        }`}
      >
        {value}
      </p>
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </article>
  );
}

function inSelection(year: number, areaName: string, years: [number, number], area: AreaId): boolean {
  if (year < years[0] || year > years[1]) return false;
  if (area !== "alle" && areaName !== area) return false;
  return true;
}

function matchesQuery(row: SizeUnit, needle: string): boolean {
  if (row.name.toLocaleLowerCase("nb").includes(needle)) return true;
  if (row.wellName.toLocaleLowerCase("nb").includes(needle)) return true;
  return row.members.some((member) => member.name.toLocaleLowerCase("nb").includes(needle));
}

function yearBounds(rows: { year: number }[]): { min: number; max: number } {
  return rows.reduce(
    (acc, row) => ({
      min: Math.min(acc.min, row.year),
      max: Math.max(acc.max, row.year),
    }),
    { min: Infinity, max: -Infinity },
  );
}
