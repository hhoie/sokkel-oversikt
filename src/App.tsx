import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AboutPage } from "./components/AboutPage";
import { CopyLink } from "./components/CopyLink";
import { DiscoveryPanel } from "./components/DiscoveryPanel";
import { ErrorBoundary, MapBoundary } from "./components/ErrorBoundary";
import { Filters } from "./components/Filters";
import { KpiCards } from "./components/KpiCards";
import { MethodLink, type MethodAnchor } from "./components/MethodNotes";
import { ProductionPanel, productionYearSpan } from "./components/ProductionPanel";
import { WellCharts } from "./components/WellCharts";
import { WellMap } from "./components/WellMap";
import { operatorName, type OperatorNaming } from "./data/operator-groups";
import type { AreaId } from "./lib/areas";
import {
  activeCategoryLabels,
  applyCategoryFilter,
  categoryLegend,
  formatFilterSummary,
  onlyCategory,
  showAllCategories,
  toggleCategory,
} from "./lib/category-filter";
import { DISCOVERY_CATEGORIES, discoveryCategory, type SizeMeasure } from "./lib/discoveries";
import { shelfProductionOeMill, type ShelfYear } from "./lib/fun-facts";
import { formatNumber, formatPercent, formatUpdated } from "./lib/format";
import { GlossaryFactsProvider } from "./lib/glossary-facts";
import { type MapFocus, type MapSearchHit, wellSearchItems } from "./lib/map-search";
import { criticalDatasets, datasetsToStart, type DatasetId } from "./lib/load-plan";
import { lifetimeRows, type Product } from "./lib/production";
import { RESULT_GROUPS, resultOf } from "./lib/results";
import { countByResult, summarize, topOperators, wellsPerYear } from "./lib/stats";
import { useAddress } from "./lib/use-address";
import {
  clampSpan,
  fluidToMeasure,
  linkToken,
  matchNamed,
  matchWell,
  measureToFluid,
  readView,
  type AppTab,
  type ViewState,
} from "./lib/view-url";
import { explorationCounts, groupWells } from "./lib/wells";
import type { DiscoveryFile, FieldProduction, ProductionFile, SizeUnit, WellFile } from "./types";

const NO_FIELDS: FieldProduction[] = [];

type Tab = AppTab;

const TAB_UNAVAILABLE = "Denne fanen kunne ikke vises.";
const WELL_IDS = new Set<string>(RESULT_GROUPS.map((group) => group.id));
const FIND_IDS = new Set<string>(DISCOVERY_CATEGORIES.map((group) => group.id));

export default function App() {
  const addressRef = useRef<ViewState | null>(null);
  if (addressRef.current == null) addressRef.current = readView(window.location.search);
  const initialAddress = addressRef.current;

  const [tab, setTab] = useState<Tab>(initialAddress.tab);
  const [aboutJump, setAboutJump] = useState<{ id: string; n: number } | null>(null);
  const [data, setData] = useState<WellFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discoveries, setDiscoveries] = useState<DiscoveryFile | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [production, setProduction] = useState<ProductionFile | null>(null);
  const [productionError, setProductionError] = useState<string | null>(null);
  const [years, setYears] = useState<[number, number] | null>(null);
  const [wellSpan, setWellSpan] = useState<{ min: number; max: number } | null>(null);
  const [area, setArea] = useState<AreaId>(initialAddress.tab === "bronn" ? initialAddress.area : "alle");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [naming, setNaming] = useState<OperatorNaming>(
    initialAddress.names === "boretid" ? "historical" : "current",
  );
  const [hiddenResults, setHiddenResults] = useState<ReadonlySet<string>>(
    () => new Set(initialAddress.tab === "bronn" ? initialAddress.hidden.filter((id) => WELL_IDS.has(id)) : []),
  );
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const focusToken = useRef(0);
  const [findYears, setFindYears] = useState<[number, number] | null>(null);
  const [findSpan, setFindSpan] = useState<{ min: number; max: number } | null>(null);
  const [findArea, setFindArea] = useState<AreaId>(initialAddress.tab === "funn" ? initialAddress.area : "alle");
  const [findMeasure, setFindMeasure] = useState<SizeMeasure>(
    fluidToMeasure(initialAddress.tab === "funn" ? initialAddress.fluid : "totalt"),
  );
  const [findHidden, setFindHidden] = useState<ReadonlySet<string>>(
    () => new Set(initialAddress.tab === "funn" ? initialAddress.hidden.filter((id) => FIND_IDS.has(id)) : []),
  );
  const [findSelected, setFindSelected] = useState<string | null>(null);
  const [findFocus, setFindFocus] = useState<MapFocus | null>(null);
  const findFocusToken = useRef(0);
  const [prodYears, setProdYears] = useState<[number, number] | null>(null);
  const [prodSpan, setProdSpan] = useState<{ min: number; max: number } | null>(null);
  const [prodArea, setProdArea] = useState<AreaId>(
    initialAddress.tab === "produksjon" ? initialAddress.area : "alle",
  );
  const [prodProduct, setProdProduct] = useState<Product>(
    fluidToMeasure(initialAddress.tab === "produksjon" ? initialAddress.fluid : "totalt"),
  );
  const [prodSelected, setProdSelected] = useState<number | null>(null);
  const [prodLocate, setProdLocate] = useState(0);
  const clearFindFocus = useCallback(() => setFindFocus(null), []);
  const clearProdLocate = useCallback(() => setProdLocate(0), []);
  const [started, setStarted] = useState<ReadonlySet<DatasetId>>(
    () => new Set(criticalDatasets(initialAddress.tab)),
  );
  const [mapReady, setMapReady] = useState(
    () => initialAddress.tab !== "funn" && initialAddress.tab !== "bronn",
  );
  const releaseDeferred = useCallback(() => setMapReady(true), []);
  const settled = useMemo(() => {
    const next = new Set<DatasetId>();
    if (data || error) next.add("wells");
    if (discoveries || discoveryError) next.add("discoveries");
    if (production || productionError) next.add("production");
    return next;
  }, [data, discoveries, discoveryError, error, production, productionError]);

  useEffect(() => {
    const allowDeferred = mapReady || tab === "om" || tab === "produksjon";
    const wanted = datasetsToStart(tab, settled, allowDeferred);
    setStarted((current) => {
      let changed = false;
      const next = new Set(current);
      for (const id of wanted) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [mapReady, settled, tab]);

  useEffect(() => {
    if (mapReady || (tab !== "funn" && tab !== "bronn")) return;
    const timer = window.setTimeout(() => setMapReady(true), 5000);
    return () => window.clearTimeout(timer);
  }, [mapReady, tab]);

  const wellsOn = started.has("wells");
  const discoveriesOn = started.has("discoveries");
  const productionOn = started.has("production");

  useEffect(() => {
    if (!wellsOn) return;
    const controller = new AbortController();
    fetch("/data/wellbores.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Kunne ikke lese brønndata.");
        return response.json() as Promise<WellFile>;
      })
      .then((file) => {
        if (!Array.isArray(file.wells)) throw new Error("Uventet filformat.");
        const grouped = groupWells(file.wells);
        const span = yearBounds(grouped);
        const spec = addressRef.current?.tab === "bronn" ? addressRef.current : null;
        setData(file);
        performance.mark("sokkel:wells");
        setWellSpan(span);
        setYears(clampSpan(spec?.from ?? null, spec?.to ?? null, span));
        const well = spec ? matchWell(grouped, spec.well) : null;
        if (!well) return;
        setSelectedId(well.name);
        if (well.lng != null && well.lat != null) {
          focusToken.current += 1;
          setFocus({ id: well.name, lng: well.lng, lat: well.lat, token: focusToken.current });
        }
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError("Fant ikke brønndata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, [wellsOn]);

  useEffect(() => {
    if (!discoveriesOn) return;
    const controller = new AbortController();
    fetch("/data/discoveries.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Kunne ikke lese funndata.");
        return response.json() as Promise<DiscoveryFile>;
      })
      .then((file) => {
        if (!Array.isArray(file.discoveries) || !Array.isArray(file.sizes)) {
          throw new Error("Uventet filformat.");
        }
        const span = yearBounds(file.discoveries);
        const spec = addressRef.current?.tab === "funn" ? addressRef.current : null;
        setDiscoveries(file);
        performance.mark("sokkel:discoveries");
        setFindSpan(span);
        setFindYears(clampSpan(spec?.from ?? null, spec?.to ?? null, span));
        if (!spec) return;
        setFindArea(spec.area);
        setFindMeasure(fluidToMeasure(spec.fluid));
        setFindHidden(new Set(spec.hidden.filter((id) => FIND_IDS.has(id))));
        const row = resolveSize(file.sizes, spec);
        if (!row) return;
        setFindSelected(row.id);
        if (row.lng != null && row.lat != null) {
          findFocusToken.current += 1;
          setFindFocus({ id: row.id, lng: row.lng, lat: row.lat, token: findFocusToken.current });
        }
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setDiscoveryError("Fant ikke funndata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, [discoveriesOn]);

  useEffect(() => {
    if (!productionOn) return;
    const controller = new AbortController();
    fetch("/data/production.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Kunne ikke lese produksjonsdata.");
        return response.json() as Promise<ProductionFile>;
      })
      .then((file) => {
        if (!Array.isArray(file.fields) || typeof file.lastCompleteYear !== "number") {
          throw new Error("Uventet filformat.");
        }
        const span = productionYearSpan(file);
        const spec = addressRef.current?.tab === "produksjon" ? addressRef.current : null;
        setProduction(file);
        performance.mark("sokkel:production");
        setProdSpan(span);
        setProdYears(clampSpan(spec?.from ?? null, spec?.to ?? null, span));
        if (!spec) return;
        setProdArea(spec.area);
        setProdProduct(fluidToMeasure(spec.fluid));
        const field = matchNamed(file.fields, spec.field, (item) => item.name, (item) => String(item.id));
        if (!field) return;
        setProdSelected(field.id);
        setProdLocate((current) => current + 1);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setProductionError("Fant ikke produksjonsdata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, [productionOn]);

  const wells = useMemo(() => (data ? groupWells(data.wells) : []), [data]);

  const filtered = useMemo(() => {
    if (!years) return [];
    const [from, to] = years;
    return wells.filter((well) => {
      if (well.year < from || well.year > to) return false;
      if (area !== "alle" && well.area !== area) return false;
      return true;
    });
  }, [wells, years, area]);

  const shown = useMemo(
    () => applyCategoryFilter(filtered, hiddenResults, (well) => resultOf(well.content)),
    [filtered, hiddenResults],
  );
  const visibleSelection = shown.some((well) => well.name === selectedId) ? selectedId : null;
  const visibleWellIds = useMemo(() => new Set(shown.map((well) => well.name)), [shown]);
  const searchItems = useMemo(
    () => wellSearchItems(wells, visibleWellIds),
    [wells, visibleWellIds],
  );
  const legend = useMemo(() => categoryLegend(RESULT_GROUPS, countByResult(filtered)), [filtered]);

  const nameOf = useMemo(
    () => (well: { operator: string }) => operatorName(well.operator, naming),
    [naming],
  );
  const stats = useMemo(() => summarize(shown, nameOf), [shown, nameOf]);
  const yearPoints = useMemo(
    () => (years ? wellsPerYear(shown, years[0], years[1]) : []),
    [shown, years],
  );
  const areaWells = useMemo(
    () =>
      applyCategoryFilter(
        wells.filter((well) => area === "alle" || well.area === area),
        hiddenResults,
        (well) => resultOf(well.content),
      ),
    [wells, area, hiddenResults],
  );
  const operators = useMemo(() => topOperators(shown, 10, nameOf), [shown, nameOf]);
  const glossaryFacts = useMemo(() => {
    if (!data) return null;
    const counts = explorationCounts(wells);
    return {
      wellCounts: `: ${formatNumber(counts.wells)} brønner og ${formatNumber(counts.wellbores)} brønnbaner`,
      rates: ` For alle letebrønner fra 1966 er den ${formatPercent(counts.wellRate)} per brønn, mot ${formatPercent(counts.trackRate)} per brønnbane.`,
    };
  }, [data, wells]);
  const shelf = useMemo<ShelfYear | null>(
    () =>
      production
        ? { oeMill: shelfProductionOeMill(production) }
        : null,
    [production],
  );
  const updatedAt =
    tab === "funn"
      ? discoveries?.fetchedAt ?? data?.fetchedAt
      : tab === "produksjon"
        ? production?.fetchedAt ?? data?.fetchedAt
        : data?.fetchedAt ?? discoveries?.fetchedAt ?? production?.fetchedAt;

  const openSize = (() => {
    if (!discoveries || !findYears || !findSelected) return null;
    const [from, to] = findYears;
    return (
      discoveries.sizes.find((row) => {
        if (row.id !== findSelected) return false;
        if (row.year < from || row.year > to) return false;
        if (findArea !== "alle" && row.area !== findArea) return false;
        return !findHidden.has(discoveryCategory(row.hc));
      }) ?? null
    );
  })();
  const sizeToken = openSize
    ? linkToken(
        openSize.name,
        openSize.id,
        discoveries?.sizes.filter((row) => row.kind === openSize.kind) ?? [],
      )
    : null;
  const openField =
    production && prodYears && prodSelected != null
      ? (lifetimeRows(
          production.fields,
          prodArea,
          prodYears[0],
          prodYears[1],
          production.fetchedAt.slice(0, 10),
        ).find((row) => row.id === prodSelected) ?? null)
      : null;
  const fieldToken =
    openField && production
      ? linkToken(
          openField.name,
          String(openField.id),
          production.fields.map((field) => ({ name: field.name, id: String(field.id) })),
        )
      : null;
  const view: ViewState =
    tab === "funn"
      ? {
          tab,
          well: null,
          field: openSize?.kind === "felt" ? sizeToken : null,
          find: openSize?.kind === "funn" ? sizeToken : null,
          from: findYears?.[0] ?? null,
          to: findYears?.[1] ?? null,
          area: findArea,
          fluid: measureToFluid(findMeasure),
          hidden: [...findHidden].filter((id) => FIND_IDS.has(id)),
          names: "selskap",
        }
      : tab === "produksjon"
        ? {
            tab,
            well: null,
            field: fieldToken,
            find: null,
            from: prodYears?.[0] ?? null,
            to: prodYears?.[1] ?? null,
            area: prodArea,
            fluid: measureToFluid(prodProduct),
            hidden: [],
            names: "selskap",
          }
        : tab === "om"
          ? {
              tab,
              well: null,
              field: null,
              find: null,
              from: null,
              to: null,
              area: "alle",
              fluid: "totalt",
              hidden: [],
              names: "selskap",
            }
          : {
              tab: "bronn",
              well: visibleSelection,
              field: null,
              find: null,
              from: years?.[0] ?? null,
              to: years?.[1] ?? null,
              area,
              fluid: "totalt",
              hidden: [...hiddenResults].filter((id) => WELL_IDS.has(id)),
              names: naming === "historical" ? "boretid" : "selskap",
            };
  const tabReady =
    tab === "om" ||
    (tab === "bronn" && years != null) ||
    (tab === "funn" && findYears != null) ||
    (tab === "produksjon" && prodYears != null);
  const bounds =
    tab === "bronn" ? wellSpan : tab === "funn" ? findSpan : tab === "produksjon" ? prodSpan : null;

  function applyAddress(next: ViewState) {
    addressRef.current = next;
    setTab(next.tab);
    if (next.tab === "om") {
      setAboutJump(null);
      return;
    }
    if (next.tab === "bronn") {
      setArea(next.area);
      setNaming(next.names === "boretid" ? "historical" : "current");
      setHiddenResults(new Set(next.hidden.filter((id) => WELL_IDS.has(id))));
      if (wellSpan) setYears(clampSpan(next.from, next.to, wellSpan));
      const well = matchWell(wells, next.well);
      setSelectedId(well?.name ?? null);
      if (well && well.lng != null && well.lat != null) {
        focusToken.current += 1;
        setFocus({ id: well.name, lng: well.lng, lat: well.lat, token: focusToken.current });
      }
      return;
    }
    if (next.tab === "funn") {
      setFindArea(next.area);
      setFindMeasure(fluidToMeasure(next.fluid));
      setFindHidden(new Set(next.hidden.filter((id) => FIND_IDS.has(id))));
      if (findSpan) setFindYears(clampSpan(next.from, next.to, findSpan));
      const row = discoveries ? resolveSize(discoveries.sizes, next) : null;
      setFindSelected(row?.id ?? null);
      if (row && row.lng != null && row.lat != null) {
        findFocusToken.current += 1;
        setFindFocus({ id: row.id, lng: row.lng, lat: row.lat, token: findFocusToken.current });
      }
      return;
    }
    setProdArea(next.area);
    setProdProduct(fluidToMeasure(next.fluid));
    if (prodSpan) setProdYears(clampSpan(next.from, next.to, prodSpan));
    const field = production
      ? matchNamed(production.fields, next.field, (item) => item.name, (item) => String(item.id))
      : null;
    setProdSelected(field?.id ?? null);
    if (field) setProdLocate((current) => current + 1);
  }

  const query = useAddress(tabReady, view, bounds, applyAddress);
  const shareHref = `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ""}`;

  useEffect(() => {
    if (!tabReady) return;
    const id = window.location.hash.replace(/^#/, "");
    if (!id) return;
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [tabReady, tab, findSelected, prodSelected, prodLocate]);

  function openAbout(anchor: MethodAnchor) {
    setAboutJump({ id: anchor, n: Date.now() });
    setTab("om");
  }

  function chooseTab(next: Tab) {
    if (next === "om") setAboutJump(null);
    setTab(next);
  }

  function resetWellFilters() {
    const span = yearBounds(wells);
    setYears([span.min, span.max]);
    setArea("alle");
    setHiddenResults(showAllCategories());
  }

  function pickWell(hit: MapSearchHit) {
    if (hit.outside) resetWellFilters();
    setSelectedId(hit.id);
    focusToken.current += 1;
    setFocus({ id: hit.id, lng: hit.lng, lat: hit.lat, token: focusToken.current });
  }

  function openDiscoveryWell(wellName: string) {
    const well = wells.find(
      (item) => item.name === wellName || item.tracks.some((track) => track.name === wellName),
    );
    if (!well) return;
    if (!shown.some((item) => item.name === well.name)) resetWellFilters();
    setSelectedId(well.name);
    focusToken.current += 1;
    setFocus({ id: well.name, lng: well.lng, lat: well.lat, token: focusToken.current });
    setTab("bronn");
  }

  return (
    <GlossaryFactsProvider facts={glossaryFacts}>
    <div className="min-h-svh bg-paper text-ink">
      <header className="bg-fjord text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Sokkeloversikt</h1>
            <p className="mt-2 max-w-xl text-balance text-sm leading-snug text-white/85 sm:text-base">
              Leting, funn og produksjon på norsk sokkel siden 1966
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Visning">
                <TabButton selected={tab === "bronn"} onSelect={() => chooseTab("bronn")}>
                  Brønner
                </TabButton>
                <TabButton selected={tab === "funn"} onSelect={() => chooseTab("funn")}>
                  Funn
                </TabButton>
                <TabButton selected={tab === "produksjon"} onSelect={() => chooseTab("produksjon")}>
                  Produksjon
                </TabButton>
                <TabButton selected={tab === "om"} onSelect={() => chooseTab("om")}>
                  Om
                </TabButton>
              </div>
              <CopyLink href={shareHref} tone="dark" />
            </div>
          </div>
          {updatedAt && (
            <p className="text-sm text-white/80">
              Sist oppdatert:{" "}
              <span className="font-semibold text-white">{formatUpdated(updatedAt)}</span>
            </p>
          )}
        </div>
      </header>

      {tab === "bronn" && (
        <ErrorBoundary message={TAB_UNAVAILABLE} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {error && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-ink sm:px-6" role="alert">
              {error}
            </p>
          )}

          {!error && (
            <>
              {data && years && (
                <div className="border-b border-line bg-white">
                  <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
                    <Filters
                      minYear={yearBounds(wells).min}
                      maxYear={yearBounds(wells).max}
                      years={years}
                      onYears={setYears}
                      area={area}
                      onArea={setArea}
                      summary={formatFilterSummary(
                        `${formatNumber(shown.length)} brønner i utvalget`,
                        activeCategoryLabels(hiddenResults, RESULT_GROUPS),
                      )}
                    />
                  </div>
                </div>
              )}

              <main className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6">
                {data?.source === "factpages-csv" && (
                  <p className="rounded-xl bg-white px-4 py-2 text-sm text-muted ring-1 ring-line">
                    Kartpunktene kommer fra FactPages-CSV fordi API-et ikke svarte. Desimalgradene
                    er ofte ED50, ikke WGS84.
                  </p>
                )}
                {data && years && (
                  <>
                    <KpiCards
                      total={stats.total}
                      wellbores={stats.wellbores}
                      discoveries={stats.discoveries}
                      rate={stats.rate}
                      operator={stats.top}
                      operatorHint={naming === "current" ? "samlet per selskap" : "navn på boretidspunktet"}
                    />
                    <MethodLink anchor="tall-bronner" onOpen={openAbout} />
                  </>
                )}
                <MapBoundary>
                  <WellMap
                    wells={shown}
                    dataReady={data != null && years != null}
                    selectedId={visibleSelection}
                    onSelect={setSelectedId}
                    area={area}
                    searchItems={searchItems}
                    onSearchPick={pickWell}
                    focus={focus}
                    onFocusHandled={() => setFocus(null)}
                    legend={legend}
                    hiddenCategories={hiddenResults}
                    onToggleCategory={(id) => setHiddenResults((current) => toggleCategory(current, id))}
                    onOnlyCategory={(id) =>
                      setHiddenResults(onlyCategory(id, RESULT_GROUPS.map((group) => group.id)))
                    }
                    onShowAllCategories={() => setHiddenResults(showAllCategories())}
                    shareHref={shareHref}
                    onReady={releaseDeferred}
                  />
                </MapBoundary>
                {data && years && (
                  <WellCharts
                    years={yearPoints}
                    wells={areaWells}
                    operators={operators}
                    naming={naming}
                    onNaming={setNaming}
                    results={RESULT_GROUPS.filter((group) => !hiddenResults.has(group.id)).map(
                      (group) => group.id,
                    )}
                  />
                )}
              </main>
            </>
          )}
        </ErrorBoundary>
      )}

      {tab === "funn" && (
        <ErrorBoundary message={TAB_UNAVAILABLE} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {discoveryError && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-ink sm:px-6" role="alert">
              {discoveryError}
            </p>
          )}

          {!discoveryError && (
            <DiscoveryPanel
              file={discoveries}
              wells={wells}
              fields={production?.fields ?? NO_FIELDS}
              productionReady={production != null}
              onOpenAbout={openAbout}
              onOpenWell={openDiscoveryWell}
              shelf={shelf}
              years={findYears}
              onYears={setFindYears}
              area={findArea}
              onArea={setFindArea}
              measure={findMeasure}
              onMeasure={setFindMeasure}
              selectedId={findSelected}
              onSelect={setFindSelected}
              hiddenHc={findHidden}
              onHiddenHc={setFindHidden}
              shareHref={shareHref}
              addressFocus={findFocus}
              onAddressFocusHandled={clearFindFocus}
              onMapReady={releaseDeferred}
            />
          )}
        </ErrorBoundary>
      )}

      {tab === "produksjon" && (
        <ErrorBoundary message={TAB_UNAVAILABLE} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {productionError && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-ink sm:px-6" role="alert">
              {productionError}
            </p>
          )}

          {!productionError && !production && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted sm:px-6">
              Henter produksjon…
            </p>
          )}

          {production && prodYears && (
            <ProductionPanel
              file={production}
              onOpenAbout={openAbout}
              years={prodYears}
              onYears={setProdYears}
              area={prodArea}
              onArea={setProdArea}
              product={prodProduct}
              onProduct={setProdProduct}
              selectedId={prodSelected}
              onSelect={setProdSelected}
              shareHref={shareHref}
              locate={prodLocate}
              onLocateHandled={clearProdLocate}
            />
          )}
        </ErrorBoundary>
      )}

      {tab === "om" && (
        <ErrorBoundary message={TAB_UNAVAILABLE} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <AboutPage
            wells={data ? wells : null}
            reservesAsOf={discoveries?.reservesAsOf ?? null}
            discoveryCount={discoveries?.discoveries.length ?? null}
            developedCount={
              discoveries == null
                ? null
                : discoveries.discoveries.filter((row) => row.fieldId != null).length
            }
            sizes={discoveries?.sizes ?? null}
            production={
              production
                ? {
                    lastCompleteYear: production.lastCompleteYear,
                    ytdYear: production.ytdYear,
                    throughMonth: production.throughMonth,
                    reservesAsOf: production.reservesAsOf,
                  }
                : null
            }
            updatedAt={data?.fetchedAt ?? discoveries?.fetchedAt ?? production?.fetchedAt ?? null}
            jump={aboutJump}
          />
        </ErrorBoundary>
      )}

      {updatedAt && (
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              Data:{" "}
              <a
                className="font-medium text-ink underline-offset-2 hover:underline"
                href="https://www.sodir.no"
              >
                Sokkeldirektoratet
              </a>{" "}
              (NLOD)
            </p>
            <p>Sist oppdatert: {formatUpdated(updatedAt)}</p>
          </div>
        </footer>
      )}
    </div>
    </GlossaryFactsProvider>
  );
}

function TabButton({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={`rounded-full px-2.5 py-1.5 text-sm font-medium sm:px-3 ${
        selected ? "bg-white text-fjord" : "bg-white/15 text-white hover:bg-white/25"
      }`}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

function resolveSize(sizes: readonly SizeUnit[], next: ViewState): SizeUnit | null {
  if (next.field) {
    return matchNamed(
      sizes.filter((row) => row.kind === "felt"),
      next.field,
      (row) => row.name,
      (row) => row.id,
    );
  }
  if (next.find) {
    return matchNamed(
      sizes.filter((row) => row.kind === "funn"),
      next.find,
      (row) => row.name,
      (row) => row.id,
    );
  }
  return null;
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
