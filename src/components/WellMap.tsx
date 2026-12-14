import { useEffect, useRef, useState } from "react";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import {
  LngLatBounds,
  Map,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapMouseEvent,
} from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";

// Vite pakker biblioteket om, og da peker standard worker-adresse feil.
setWorkerUrl(maplibreWorkerUrl);
import { operatorAside } from "../data/company-history";
import { operatorGroupNote } from "../data/operator-groups";
import { areaLabel, type AreaId } from "../lib/areas";
import { cardLicence, extraTrackLicence } from "../lib/licence";
import {
  discoveryHeading,
  discoveryStatus,
  knownName,
  mapLabel,
  mapTipTitle,
  trackResultLine,
} from "../lib/discovery-name";
import type { CategoryItem } from "../lib/category-filter";
import { type MapFocus, type MapSearchHit, type SearchItem } from "../lib/map-search";
import { SEARCH_ZOOM, useSearchFocus } from "../lib/map-focus";
import { RESULT_GROUPS, resultLabel, resultOf } from "../lib/results";
import { trackLabel, type Well } from "../lib/wells";
import { guardMap, watchGraphics } from "../lib/map-context";
import { useMapSupport } from "../lib/map-support";
import { useMapScene } from "../lib/use-map-scene";
import { CategoryLegend } from "./CategoryLegend";
import { CalmNotice, errorDetail, MAP_UNAVAILABLE } from "./ErrorBoundary";
import { CopyLink } from "./CopyLink";
import { MapFrame } from "./MapFrame";
import { MapSearch } from "./MapSearch";
import { TermInfo } from "./TermInfo";

/** Gratis lys kartstil, ingen nøkkel. OpenFreeMap bygger på OpenStreetMap. */
const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

interface WellMapProps {
  wells: Well[];
  /** False til brønndataene er hentet. Kartet kan likevel starte bakgrunnen. */
  dataReady: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  area: AreaId;
  searchItems: readonly SearchItem[];
  onSearchPick: (hit: MapSearchHit) => void;
  focus: MapFocus | null;
  onFocusHandled: () => void;
  legend: readonly CategoryItem[];
  hiddenCategories: ReadonlySet<string>;
  onToggleCategory: (id: string) => void;
  onOnlyCategory: (id: string) => void;
  onShowAllCategories: () => void;
  shareHref: string;
  onReady?: () => void;
}

function TrackResult({
  content,
  discoveryName,
  discovery,
  wellLabel,
}: {
  content: string | null;
  discoveryName: string | null;
  discovery: boolean;
  wellLabel: string;
}) {
  const line = trackResultLine(content, discoveryName, discovery, wellLabel);
  const marker = " · Ga funnet";
  const at = line.indexOf(marker);
  if (at === -1) return line;
  return (
    <>
      {line.slice(0, at)}
      {" · "}
      <span className="font-semibold text-fjord">
        Ga funnet
        <TermInfo term="Ga funnet" label="ga funnet" />
        {line.slice(at + " · Ga funnet".length)}
      </span>
    </>
  );
}

function tipNode(title: string, sub: string): HTMLElement {
  const root = document.createElement("div");
  const heading = document.createElement("div");
  heading.style.fontWeight = "600";
  heading.textContent = title;
  root.append(heading);
  if (sub) {
    const line = document.createElement("div");
    line.style.color = "#5c6b7a";
    line.textContent = sub;
    root.append(line);
  }
  return root;
}

function featureName(raw: unknown): string | null {
  if (typeof raw === "string" && raw) return raw;
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  return null;
}

function toCollection(wells: Well[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: wells.flatMap((well) => {
      if (well.lng == null || well.lat == null) return [];
      return [
        {
          type: "Feature" as const,
          id: well.name,
          geometry: {
            type: "Point" as const,
            coordinates: [well.lng, well.lat],
          },
          properties: {
            id: well.name,
            result: resultOf(well.content),
            label: mapLabel(well.name, well.discoveryName, well.discovery),
            tipTitle: mapTipTitle(well.name, well.discoveryName, well.discovery),
            tipSub: knownName(well.discoveryName) ? well.name : "",
            labelRank: well.discovery && knownName(well.discoveryName) ? 0 : 1,
          },
        },
      ];
    }),
  };
}

export function WellMap({
  wells,
  dataReady,
  selectedId,
  onSelect,
  area,
  searchItems,
  onSearchPick,
  focus,
  onFocusHandled,
  legend,
  hiddenCategories,
  onToggleCategory,
  onOnlyCategory,
  onShowAllCategories,
  shareHref,
  onReady,
}: WellMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const onSelectRef = useRef(onSelect);
  const wellsRef = useRef(wells);
  const dataReadyRef = useRef(dataReady);
  dataReadyRef.current = dataReady;
  const [styleReady, setStyleReady] = useState(false);
  const [mapGeneration, setMapGeneration] = useState(0);
  const [mapProblem, setMapProblem] = useState<string | null>(null);
  const { sceneReady, arm, invalidate } = useMapScene();
  const support = useMapSupport();
  const fittedArea = useRef<string | null>(null);
  const markedId = useRef<string | null>(null);
  const ready = sceneReady && support === true;
  useSearchFocus(mapRef, ready, area, fittedArea, focus, onFocusHandled);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onFocusHandledRef = useRef(onFocusHandled);
  onFocusHandledRef.current = onFocusHandled;
  const toldReady = useRef(false);
  useEffect(() => {
    if (toldReady.current) return;
    if (support !== false && !sceneReady) return;
    toldReady.current = true;
    onReadyRef.current?.();
  }, [sceneReady, support]);

  useEffect(() => {
    onSelectRef.current = onSelect;
    wellsRef.current = wells;
  });

  const selected = wells.find((well) => well.name === selectedId) ?? null;
  const licence = selected ? cardLicence(selected) : null;
  const heading = selected ? discoveryHeading(selected.discoveryName, selected.discovery) : null;
  const operatorNote = selected
    ? operatorAside(selected.operator, operatorGroupNote(selected.operator))
    : null;
  const wellLabel = selected
    ? mapLabel(selected.name, selected.discoveryName, selected.discovery)
    : "";

  useEffect(() => {
    if (support !== true) return;
    const container = containerRef.current;
    if (!container) return;

    fittedArea.current = null;
    setStyleReady(false);
    let removeMap = () => {};
    let unwatch = () => {};
    try {
      const map = new Map({
        container,
        style: MAP_STYLE,
        center: [10, 65],
        zoom: 3.6,
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      removeMap = () => {
        removeMap = () => {};
        map.remove();
        mapRef.current = null;
      };
      unwatch = watchGraphics(map, (error) => setMapProblem(errorDetail(error)));
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;

      map.on("load", () => {
        map.addSource("wells", {
          type: "geojson",
          data: toCollection(wellsRef.current),
          promoteId: "id",
        });

        const colorMatch: unknown[] = ["match", ["get", "result"]];
        for (const group of RESULT_GROUPS) colorMatch.push(group.id, group.color);
        colorMatch.push("#56B4E9");

        // Usynlig, større treffflate. Selve prikken er liten, særlig på mobil.
        map.addLayer({
          id: "wells-hit",
          type: "circle",
          source: "wells",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 12, 7, 16, 10, 22],
            "circle-color": "#000000",
            "circle-opacity": 0.01,
          },
        });

        map.addLayer({
          id: "wells",
          type: "circle",
          source: "wells",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 4, 6, 7, 9, 11],
            "circle-color": colorMatch as ExpressionSpecification,
            "circle-opacity": 0.92,
            "circle-stroke-color": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              "#142033",
              "#ffffff",
            ],
            "circle-stroke-width": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              2.5,
              1,
            ],
          },
        });

        // Ett punkt per brønn, ikke per brønnbane. Overlappende etiketter droppes.
        // Funnbrønner med kjent navn får lavest sort-nøkkel og plasseres først.
        map.addLayer({
          id: "well-labels",
          type: "symbol",
          source: "wells",
          minzoom: 8,
          layout: {
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 12,
            "text-line-height": 1.15,
            "text-offset": [0, 0.9],
            "text-anchor": "top",
            "text-max-width": 12,
            "text-padding": 2,
            "text-allow-overlap": false,
            "text-optional": true,
            "symbol-sort-key": ["get", "labelRank"],
          },
          paint: {
            "text-color": "#142033",
            "text-halo-color": "#ffffff",
            "text-halo-width": 1.4,
          },
        });

        const popup = new Popup({
          closeButton: false,
          closeOnClick: false,
          offset: 14,
          maxWidth: "240px",
          className: "well-tip",
        });

        map.on("click", (event: MapMouseEvent) => {
          const hits = map.queryRenderedFeatures(event.point, { layers: ["wells-hit", "wells"] });
          const id = featureName(hits[0]?.id ?? hits[0]?.properties?.id);
          onSelectRef.current(id);
        });
        map.on("mousemove", (event: MapMouseEvent) => {
          const hit = map.queryRenderedFeatures(event.point, { layers: ["wells-hit"] })[0];
          const title = hit?.properties?.tipTitle;
          if (!title) {
            popup.remove();
            map.getCanvas().style.cursor = "";
            return;
          }
          map.getCanvas().style.cursor = "pointer";
          const sub = hit.properties.tipSub ? String(hit.properties.tipSub) : "";
          popup.setLngLat(event.lngLat).setDOMContent(tipNode(String(title), sub)).addTo(map);
        });
        map.getCanvas().addEventListener("mouseleave", () => {
          popup.remove();
          map.getCanvas().style.cursor = "";
        });

        performance.mark("sokkel:style");
        if (dataReadyRef.current) arm(map, "wells");
        setStyleReady(true);
      });
    } catch (error) {
      unwatch();
      removeMap();
      console.error(error);
      setMapProblem(errorDetail(error));
    }

    return () => {
      unwatch();
      invalidate();
      removeMap();
    };
  }, [arm, invalidate, mapGeneration, support]);

  useEffect(() => {
    if (!dataReady) return;
    const map = mapRef.current;
    const source = map?.getSource("wells") as GeoJSONSource | undefined;
    if (!map || !source) return;
    guardMap(() => {
      if (markedId.current) {
        map.setFeatureState({ source: "wells", id: markedId.current }, { selected: false });
        markedId.current = null;
      }
      source.setData(toCollection(wells));
      const marked = wells.find((well) => well.name === selectedId);
      if (marked && marked.lng != null && marked.lat != null) {
        map.setFeatureState({ source: "wells", id: marked.name }, { selected: true });
        markedId.current = marked.name;
      }
      arm(map, "wells");
    }, (error) => setMapProblem(errorDetail(error)));
  }, [arm, dataReady, selectedId, styleReady, wells]);

  useEffect(() => {
    const map = mapRef.current;
    if (focus || !map || !styleReady || fittedArea.current === area) return;
    const points = wells.filter((well) => well.lng != null && well.lat != null);
    if (points.length === 0) return;
    guardMap(() => {
      const bounds = new LngLatBounds();
      for (const well of points) {
        if (well.lng == null || well.lat == null) continue;
        bounds.extend([well.lng, well.lat]);
      }
      fittedArea.current = area;
      map.fitBounds(bounds, { padding: 48, maxZoom: 6.2, duration: sceneReady ? 700 : 0 });
    }, (error) => setMapProblem(errorDetail(error)));
  }, [area, focus, sceneReady, styleReady, wells]);

  useEffect(() => {
    if (sceneReady || !dataReady || !focus || !styleReady) return;
    const lng = focus.lng;
    const lat = focus.lat;
    if (lng == null || lat == null) return;
    const map = mapRef.current;
    if (!map) return;
    guardMap(() => {
      fittedArea.current = area;
      map.jumpTo({ center: [lng, lat], zoom: SEARCH_ZOOM });
      onFocusHandledRef.current();
    }, (error) => setMapProblem(errorDetail(error)));
  }, [area, dataReady, focus, sceneReady, styleReady]);

  const floating = support !== false;
  const cardClass = floating
    ? "absolute right-3 bottom-8 left-3 z-20 flex max-h-[min(16rem,52%)] flex-col overflow-y-auto rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line sm:right-auto sm:max-h-[min(28rem,calc(100%-17rem))] sm:w-96"
    : "flex max-h-[28rem] flex-col overflow-y-auto rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line";

  return (
    <MapFrame
      unavailable={support === false}
      loading={support !== false && !sceneReady}
      mapProblem={mapProblem}
      onReloadMap={() => {
        setMapProblem(null);
        setMapGeneration((generation) => generation + 1);
      }}
      canvas={
        support === false ? (
          <CalmNotice message={MAP_UNAVAILABLE} role="status" />
        ) : (
          <div ref={containerRef} className="h-[420px] sm:h-[560px]" />
        )
      }
      search={
        <MapSearch
          items={searchItems}
          onPick={onSearchPick}
          label="Søk i brønnkartet"
          placeholder="Søk brønn, funn eller PL"
        />
      }
      legend={
        <CategoryLegend
          items={legend}
          hidden={hiddenCategories}
          onToggle={onToggleCategory}
          onOnly={onOnlyCategory}
          onShowAll={onShowAllCategories}
        />
      }
      card={
        selected && (
        <article className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">{selected.name}</h2>
            <div className="flex shrink-0 items-center">
              <CopyLink href={shareHref} />
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-muted hover:bg-paper"
                onClick={() => onSelect(null)}
              >
                Lukk
              </button>
            </div>
          </div>
          {heading && (
            <div className="mt-1 text-sm font-semibold text-fjord">
              {heading}
              {heading.startsWith("Avgrensning") && (
                <TermInfo term="Avgrensning av funnet X" label="avgrensning" />
              )}
            </div>
          )}
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Borestart</dt>
              <dd className="font-medium tabular-nums">{selected.year}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Operatør</dt>
              <dd className="text-right font-medium break-words">
                {selected.operator}
                {operatorNote && (
                  <span className="font-normal text-muted"> ({operatorNote})</span>
                )}
              </dd>
            </div>
            {licence && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">
                  Tillatelse
                  <TermInfo term="Utvinningstillatelse (PL)" label="utvinningstillatelse" />
                </dt>
                <dd>
                  <a
                    className="font-medium text-fjord underline-offset-2 hover:underline"
                    href={licence.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {licence.label}
                  </a>
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Resultat</dt>
              <dd className="font-medium">{resultLabel(resultOf(selected.content))}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Nytt funn</dt>
              <dd className="text-right font-medium">
                {discoveryStatus(selected.discoveryName, selected.discovery)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Havområde</dt>
              <dd className="font-medium">{areaLabel(selected.area)}</dd>
            </div>
          </dl>
          {selected.tracks.length > 0 && (
            <div className="mt-3 shrink-0">
              <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                Brønnbaner
                <TermInfo term="Brønnbane" label="brønnbane" />
              </h3>
              <ul className="mt-1 space-y-1.5 overflow-visible">
                {selected.tracks.map((track) => {
                  const linkedName = track.discovery
                    ? track.discoveryName
                    : knownName(track.discoveryName)
                      ? track.discoveryName
                      : selected.discoveryName;
                  const trackPl = extraTrackLicence(track, selected.representative);
                  return (
                    <li
                      key={track.id}
                      className={
                        track.discovery
                          ? "rounded-lg bg-paper px-2 py-1.5 ring-1 ring-fjord/40"
                          : "rounded-lg px-2 py-1.5"
                      }
                    >
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <a
                          className="font-medium text-fjord underline-offset-2 hover:underline"
                          href={track.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {track.name}
                        </a>
                        <span className="shrink-0 tabular-nums text-muted">{track.year}</span>
                      </div>
                      <div className="text-xs text-muted">
                        {trackLabel(track.track)}
                        {trackPl && (
                          <>
                            {" · "}
                            <a
                              className="text-fjord underline-offset-2 hover:underline"
                              href={trackPl.href}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {trackPl.label}
                            </a>
                          </>
                        )}
                        {" · "}
                        <TrackResult
                          content={track.content}
                          discoveryName={linkedName}
                          discovery={track.discovery}
                          wellLabel={wellLabel}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </article>
        )
      }
    />
  );
}
