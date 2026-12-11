import { useEffect, useMemo, useState } from "react";
import { AboutPage } from "./components/AboutPage";
import { DiscoveryPanel } from "./components/DiscoveryPanel";
import { ErrorBoundary, MapBoundary } from "./components/ErrorBoundary";
import { Filters } from "./components/Filters";
import { KpiCards } from "./components/KpiCards";
import { MethodLink, type MethodAnchor } from "./components/MethodNotes";
import { ProductionPanel } from "./components/ProductionPanel";
import { WellCharts } from "./components/WellCharts";
import { WellMap } from "./components/WellMap";
import { operatorName, type OperatorNaming } from "./data/operator-groups";
import type { AreaId } from "./lib/areas";
import { shelfProductionOeMill, type ShelfYear } from "./lib/fun-facts";
import { formatNumber, formatUpdated } from "./lib/format";
import { summarize, topOperators, wellsPerYear } from "./lib/stats";
import { groupWells, type Well } from "./lib/wells";
import type { DiscoveryFile, ProductionFile, WellFile } from "./types";

type Tab = "bronn" | "funn" | "produksjon" | "om";

const TAB_UNAVAILABLE = "Denne fanen kunne ikke vises.";

export default function App() {
  const [tab, setTab] = useState<Tab>("bronn");
  const [aboutJump, setAboutJump] = useState<{ id: string; n: number } | null>(null);
  const [data, setData] = useState<WellFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discoveries, setDiscoveries] = useState<DiscoveryFile | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [production, setProduction] = useState<ProductionFile | null>(null);
  const [productionError, setProductionError] = useState<string | null>(null);
  const [years, setYears] = useState<[number, number] | null>(null);
  const [area, setArea] = useState<AreaId>("alle");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [naming, setNaming] = useState<OperatorNaming>("current");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/wellbores.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Kunne ikke lese brønndata.");
        return response.json() as Promise<WellFile>;
      })
      .then((file) => {
        if (!Array.isArray(file.wells)) throw new Error("Uventet filformat.");
        const span = yearBounds(groupWells(file.wells));
        setData(file);
        setYears([span.min, span.max]);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError("Fant ikke brønndata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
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
        setDiscoveries(file);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setDiscoveryError("Fant ikke funndata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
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
        setProduction(file);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setProductionError("Fant ikke produksjonsdata. Kjør npm run fetch-data og last siden på nytt.");
      });
    return () => controller.abort();
  }, []);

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

  const visibleSelection = filtered.some((well) => well.name === selectedId) ? selectedId : null;

  const nameOf = useMemo(
    () => (well: { operator: string }) => operatorName(well.operator, naming),
    [naming],
  );
  const stats = useMemo(() => summarize(filtered, nameOf), [filtered, nameOf]);
  const yearPoints = useMemo(
    () => (years ? wellsPerYear(filtered, years[0], years[1]) : []),
    [filtered, years],
  );
  const areaWells = useMemo(
    () => wells.filter((well) => area === "alle" || well.area === area),
    [wells, area],
  );
  const operators = useMemo(() => topOperators(filtered, 10, nameOf), [filtered, nameOf]);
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

  function openAbout(anchor: MethodAnchor) {
    setAboutJump({ id: anchor, n: Date.now() });
    setTab("om");
  }

  function chooseTab(next: Tab) {
    if (next === "om") setAboutJump(null);
    setTab(next);
  }

  return (
    <div className="min-h-svh bg-paper text-ink">
      <header className="bg-fjord text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Sokkeloversikt</h1>
            <p className="mt-2 max-w-xl text-balance text-sm leading-snug text-white/85 sm:text-base">
              Leting, funn og produksjon på norsk sokkel siden 1966
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Visning">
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

          {!error && (!data || !years) && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted sm:px-6">Henter letebrønner…</p>
          )}

          {data && years && (
            <>
              <div className="border-b border-line bg-white">
                <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
                  <Filters
                    minYear={yearBounds(wells).min}
                    maxYear={yearBounds(wells).max}
                    years={years}
                    onYears={setYears}
                    area={area}
                    onArea={setArea}
                    summary={`${formatNumber(filtered.length)} brønner i utvalget`}
                  />
                </div>
              </div>

              <main className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6">
                {data.source === "factpages-csv" && (
                  <p className="rounded-xl bg-white px-4 py-2 text-sm text-muted ring-1 ring-line">
                    Kartpunktene kommer fra FactPages-CSV fordi API-et ikke svarte. Desimalgradene
                    er ofte ED50, ikke WGS84.
                  </p>
                )}
                <KpiCards
                  total={stats.total}
                  wellbores={stats.wellbores}
                  discoveries={stats.discoveries}
                  rate={stats.rate}
                  operator={stats.top}
                  operatorHint={naming === "current" ? "samlet per selskap" : "navn på boretidspunktet"}
                />
                <MethodLink anchor="tall-bronner" onOpen={openAbout} />
                <MapBoundary>
                  <WellMap
                    wells={filtered}
                    selectedId={visibleSelection}
                    onSelect={setSelectedId}
                    area={area}
                  />
                </MapBoundary>
                <WellCharts
                  years={yearPoints}
                  wells={areaWells}
                  operators={operators}
                  naming={naming}
                  onNaming={setNaming}
                />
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

          {!discoveryError && !discoveries && (
            <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted sm:px-6">Henter funn…</p>
          )}

          {discoveries && (
            <DiscoveryPanel file={discoveries} onOpenAbout={openAbout} shelf={shelf} />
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

          {production && <ProductionPanel file={production} onOpenAbout={openAbout} />}
        </ErrorBoundary>
      )}

      {tab === "om" && (
        <ErrorBoundary message={TAB_UNAVAILABLE} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <AboutPage
            wells={data ? wells : null}
            reservesAsOf={discoveries?.reservesAsOf ?? null}
            discoveryCount={discoveries?.discoveries.length ?? null}
            sizeCount={discoveries?.sizes.length ?? null}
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

function yearBounds(wells: Well[]): { min: number; max: number } {
  return wells.reduce(
    (acc, well) => ({
      min: Math.min(acc.min, well.year),
      max: Math.max(acc.max, well.year),
    }),
    { min: Infinity, max: -Infinity },
  );
}
