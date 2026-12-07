import { useEffect, useMemo, useState } from "react";
import { DiscoveryPanel } from "./components/DiscoveryPanel";
import { Filters } from "./components/Filters";
import { KpiCards } from "./components/KpiCards";
import { WellCharts } from "./components/WellCharts";
import { WellMap } from "./components/WellMap";
import { operatorName, type OperatorNaming } from "./data/operator-groups";
import type { AreaId } from "./lib/areas";
import { formatNumber, formatPercent, formatUpdated } from "./lib/format";
import { summarize, topOperators, wellsPerYear } from "./lib/stats";
import { groupWells, type Well } from "./lib/wells";
import type { DiscoveryFile, WellFile } from "./types";

function About({ wells }: { wells: Well[] }) {
  const wellbores = wells.reduce((sum, well) => sum + well.tracks.length, 0);
  const discoveries = wells.filter((well) => well.discovery).length;
  const discoveryTracks = wells.reduce(
    (sum, well) => sum + well.tracks.filter((track) => track.discovery).length,
    0,
  );
  const severalFinds = wells.filter(
    (well) => well.tracks.filter((track) => track.discovery).length > 1,
  ).length;
  const wellRate = wells.length === 0 ? 0 : discoveries / wells.length;
  const trackRate = wellbores === 0 ? 0 : discoveryTracks / wellbores;

  return (
    <details className="rounded-2xl border border-line bg-white px-4 py-3 text-sm text-muted">
      <summary className="cursor-pointer font-medium text-ink">Slik er tallene regnet</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed">
        <li>
          En brønn kan ha flere brønnbaner, som sidesteg og gjenåpninger. Appen teller brønner.
          Med er letebrønnbaner med borestart fra 1966. Brønnbaner som aldri ble boret, er holdt
          utenfor.
        </li>
        <li>
          Et funn er en brønn der minst én brønnbane har Funnbrønnbane = YES. Det betyr at
          brønnbanen påviste et nytt funn. En avgrensningsbrønnbane kan inneholde olje uten å
          telle som nytt funn. Funnrate er funn delt på brønner. For alle letebrønner fra 1966 er
          den {formatPercent(wellRate)} per brønn, mot {formatPercent(trackRate)} per brønnbane.
          Raten er høyere per brønn fordi sidesteg og gjenåpninger sjelden er nye funn, og de lå i
          nevneren da hver brønnbane ble telt.
        </li>
        <li>
          {formatNumber(severalFinds)} brønner er knyttet til mer enn ett funn, men telles som én
          funnbrønn.
        </li>
        <li>
          Fargen viser hva brønnen fant: innholdet på den første brønnbanen som gjorde et funn.
          Fant brønnen ingenting, brukes hovedbanen. År og operatør er fra da brønnen ble boret.
          Fargene er olje, gass (også kondensat), olje/gass, spor, tørr (tørr eller vann) og ikke
          rapportert.
        </li>
        <li>
          Navnet vises når brønnen er knyttet til et funn. Prospektnavn på tørre brønner finnes
          ikke i Sodirs data.
        </li>
        <li>
          Samme organisasjonsnummer i Brønnøysund regnes som samme selskap, også når navnet ble
          byttet i en fusjon. Norsk Hydro Produksjon og Saga Petroleum er ikke slått inn i Equinor,
          fordi de var andre selskaper, selv om virksomheten i dag ligger i Equinor-konsernet.
          Bryteren over topp 10 velger om grafen og «Mest aktive operatør» bruker navnet på
          boretidspunktet eller dagens selskap. Begge teller brønner, med operatøren fra da
          brønnen ble boret. Brønnkortet viser alltid det navnet, og dagens selskap i parentes når
          det er et annet.
        </li>
      </ul>
    </details>
  );
}

export default function App() {
  const [tab, setTab] = useState<"bronn" | "funn">("bronn");
  const [data, setData] = useState<WellFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discoveries, setDiscoveries] = useState<DiscoveryFile | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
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
  const operators = useMemo(() => topOperators(filtered, 10, nameOf), [filtered, nameOf]);
  const updatedAt = tab === "funn" ? discoveries?.fetchedAt : data?.fetchedAt;

  return (
    <div className="min-h-svh bg-paper text-ink">
      <header className="bg-fjord text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <p className="text-sm font-medium text-white/70">Norsk sokkel</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              Leteboring på norsk sokkel
            </h1>
            <p className="mt-2 max-w-xl text-base text-white/85">
              {tab === "funn"
                ? "Hvor store er funnene, og når ble de gjort?"
                : "Hvor borer vi, hvem borer, og hvor ofte finner vi noe?"}
            </p>
            <div className="mt-4 flex gap-2" role="tablist" aria-label="Visning">
              <TabButton selected={tab === "bronn"} onSelect={() => setTab("bronn")}>
                Brønner
              </TabButton>
              <TabButton selected={tab === "funn"} onSelect={() => setTab("funn")}>
                Funn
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

      {tab === "bronn" && error && (
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-ink sm:px-6" role="alert">
          {error}
        </p>
      )}

      {tab === "bronn" && !error && (!data || !years) && (
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted sm:px-6">Henter letebrønner…</p>
      )}

      {tab === "funn" && discoveryError && (
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-ink sm:px-6" role="alert">
          {discoveryError}
        </p>
      )}

      {tab === "funn" && !discoveryError && !discoveries && (
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted sm:px-6">Henter funn…</p>
      )}

      {tab === "funn" && discoveries && <DiscoveryPanel file={discoveries} />}

      {tab === "bronn" && data && years && (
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
              operatorHint={naming === "current" ? "dagens selskap" : "navn på boretidspunktet"}
            />
            <WellMap
              wells={filtered}
              selectedId={visibleSelection}
              onSelect={setSelectedId}
              area={area}
            />
            <WellCharts
              years={yearPoints}
              operators={operators}
              naming={naming}
              onNaming={setNaming}
            />
            <About wells={wells} />
          </main>
        </>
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
      className={`rounded-full px-3 py-1.5 text-sm font-medium ${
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
