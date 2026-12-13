import { useEffect, useRef, useState } from "react";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import {
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapMouseEvent,
} from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import { areaLabel, type AreaId } from "../lib/areas";
import type { CategoryItem } from "../lib/category-filter";
import {
  DISCOVERY_CATEGORIES,
  measureOf,
  measureUnit,
  statusLabel,
  type SizeMeasure,
} from "../lib/discoveries";
import { type MapFocus, type MapSearchHit, type SearchItem } from "../lib/map-search";
import { SEARCH_ZOOM, useSearchFocus } from "../lib/map-focus";
import { useMapSupport } from "../lib/map-support";
import { useMapScene } from "../lib/use-map-scene";
import { guardMap, watchGraphics } from "../lib/map-context";
import { CategoryLegend } from "./CategoryLegend";
import { CalmNotice, errorDetail, MAP_UNAVAILABLE } from "./ErrorBoundary";
import { CopyLink } from "./CopyLink";
import { MapFrame } from "./MapFrame";
import { MapSearch } from "./MapSearch";
import { formatVolume } from "../lib/format";
import type { ShelfYear } from "../lib/fun-facts";
import type { SizeUnit } from "../types";
import { VolumeFacts } from "./VolumeFacts";

setWorkerUrl(maplibreWorkerUrl);

const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

/** Zoom må ligge ytterst. Inni hvert trinn er radiusen kvadratroten av størrelsen. */
function radiusAt(scale: number): ExpressionSpecification {
  return ["*", ["sqrt", ["get", "measure"]], scale];
}

function radiusByZoom(): ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], 3, radiusAt(0.72), 6, radiusAt(1.05), 8, radiusAt(1.3)];
}

/** Ringen er tegnet med radius 30,5 px i et bilde på 64 px. */
const RING_RADIUS = 30.5;

interface DiscoveryMapProps {
  rows: SizeUnit[];
  /** False til funndataene er hentet. Kartet kan likevel starte bakgrunnen. */
  dataReady: boolean;
  measure: SizeMeasure;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  area: AreaId;
  shelf: ShelfYear | null;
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

function tipNode(title: string, sub: string): HTMLElement {
  const root = document.createElement("div");
  const heading = document.createElement("div");
  heading.style.fontWeight = "600";
  heading.textContent = title;
  root.append(heading);
  const line = document.createElement("div");
  line.style.color = "#5c6b7a";
  line.textContent = sub;
  root.append(line);
  return root;
}

function dashedRing(): ImageData {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return new ImageData(size, size);
  context.beginPath();
  context.arc(size / 2, size / 2, RING_RADIUS, 0, Math.PI * 2);
  context.strokeStyle = "#142033";
  context.lineWidth = 2.5;
  context.setLineDash([5, 4]);
  context.stroke();
  return context.getImageData(0, 0, size, size);
}

function toCollection(rows: SizeUnit[], measure: SizeMeasure): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: rows.flatMap((row) => {
      if (row.lng == null || row.lat == null) return [];
      const value = measureOf(row, measure);
      if (value <= 0) return [];
      return [
        {
          type: "Feature" as const,
          id: row.id,
          geometry: { type: "Point" as const, coordinates: [row.lng, row.lat] },
          properties: {
            id: row.id,
            kind: row.kind,
            hc: row.hc,
            measure: value,
            name: row.name,
            tip: `${formatVolume(value)} ${measureUnit(measure)}`,
          },
        },
      ];
    }),
  };
}

export function DiscoveryMap({
  rows,
  dataReady,
  measure,
  selectedId,
  onSelect,
  area,
  shelf,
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
}: DiscoveryMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const rowsRef = useRef(rows);
  const dataReadyRef = useRef(dataReady);
  dataReadyRef.current = dataReady;
  const measureRef = useRef(measure);
  const [mapEpoch, setMapEpoch] = useState(0);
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
    rowsRef.current = rows;
    measureRef.current = measure;
  });

  const selected = rows.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    if (support !== true) return;
    const container = containerRef.current;
    if (!container) return;

    fittedArea.current = null;
    let removeMap = () => {};
    let unwatch = () => {};
    try {
      const map = new MapLibreMap({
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
        const collection = toCollection(rowsRef.current, measureRef.current);
        map.addSource("discoveries", {
          type: "geojson",
          data: collection,
          promoteId: "id",
        });

        const colorMatch: unknown[] = ["match", ["get", "hc"]];
        for (const group of DISCOVERY_CATEGORIES) colorMatch.push(group.id, group.color);
        colorMatch.push(DISCOVERY_CATEGORIES[DISCOVERY_CATEGORIES.length - 1].color);

        map.addLayer({
          id: "discoveries-hit",
          type: "circle",
          source: "discoveries",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3,
              ["max", 12, radiusAt(0.72)],
              6,
              ["max", 14, radiusAt(1.05)],
              8,
              ["max", 16, radiusAt(1.3)],
            ],
            "circle-color": "#000000",
            "circle-opacity": 0.01,
          },
        });

        map.addLayer({
          id: "discoveries",
          type: "circle",
          source: "discoveries",
          layout: { "circle-sort-key": ["*", ["get", "measure"], -1] },
          paint: {
            "circle-radius": radiusByZoom(),
            "circle-color": colorMatch as ExpressionSpecification,
            "circle-opacity": 0.88,
            "circle-stroke-color": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              "#142033",
              ["==", ["get", "kind"], "felt"],
              "#142033",
              "#ffffff",
            ],
            "circle-stroke-width": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              3,
              ["==", ["get", "kind"], "felt"],
              2,
              1.25,
            ],
          },
        });

        if (!map.hasImage("dashed-ring")) map.addImage("dashed-ring", dashedRing());
        map.addLayer({
          id: "discoveries-dash",
          type: "symbol",
          source: "discoveries",
          filter: ["==", ["get", "kind"], "funn"],
          layout: {
            "icon-image": "dashed-ring",
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3,
              ["/", radiusAt(0.72), RING_RADIUS],
              6,
              ["/", radiusAt(1.05), RING_RADIUS],
              8,
              ["/", radiusAt(1.3), RING_RADIUS],
            ],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        });

        const popup = new Popup({
          closeButton: false,
          closeOnClick: false,
          offset: 16,
          maxWidth: "240px",
          className: "well-tip",
        });

        const pick = (event: MapMouseEvent) =>
          map.queryRenderedFeatures(event.point, { layers: ["discoveries-hit", "discoveries"] })[0];

        map.on("click", (event: MapMouseEvent) => {
          const hit = pick(event);
          const id = hit?.properties?.id;
          onSelectRef.current(typeof id === "string" && id ? id : null);
        });
        map.on("mousemove", (event: MapMouseEvent) => {
          const hit = pick(event);
          const name = hit?.properties?.name;
          if (!name) {
            popup.remove();
            map.getCanvas().style.cursor = "";
            return;
          }
          map.getCanvas().style.cursor = "pointer";
          popup
            .setLngLat(event.lngLat)
            .setDOMContent(tipNode(String(name), String(hit.properties.tip ?? "")))
            .addTo(map);
        });
        map.getCanvas().addEventListener("mouseleave", () => {
          popup.remove();
          map.getCanvas().style.cursor = "";
        });

        performance.mark("sokkel:style");
        if (dataReadyRef.current) arm(map, "discoveries");
        setMapEpoch((epoch) => epoch + 1);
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
    const source = map?.getSource("discoveries") as GeoJSONSource | undefined;
    if (!map || !source) return;
    guardMap(() => {
      if (markedId.current) {
        map.setFeatureState({ source: "discoveries", id: markedId.current }, { selected: false });
        markedId.current = null;
      }
      source.setData(toCollection(rows, measure));
      const marked = rows.find((row) => row.id === selectedId);
      if (marked && marked.lng != null && marked.lat != null && measureOf(marked, measure) > 0) {
        map.setFeatureState({ source: "discoveries", id: marked.id }, { selected: true });
        markedId.current = marked.id;
      }
      arm(map, "discoveries");
    }, (error) => setMapProblem(errorDetail(error)));
  }, [arm, dataReady, mapEpoch, measure, rows, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (focus || !map || mapEpoch === 0 || fittedArea.current === area) return;
    const points = rows.filter(
      (row) => row.lng != null && row.lat != null && measureOf(row, measure) > 0,
    );
    if (points.length === 0) return;
    guardMap(() => {
      const bounds = new LngLatBounds();
      for (const row of points) {
        if (row.lng == null || row.lat == null) continue;
        bounds.extend([row.lng, row.lat]);
      }
      fittedArea.current = area;
      map.fitBounds(bounds, { padding: 48, maxZoom: 6.2, duration: sceneReady ? 700 : 0 });
    }, (error) => setMapProblem(errorDetail(error)));
  }, [area, focus, mapEpoch, measure, rows, sceneReady]);

  useEffect(() => {
    if (sceneReady || !dataReady || !focus || mapEpoch === 0) return;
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
  }, [area, dataReady, focus, mapEpoch, sceneReady]);

  const floating = support !== false;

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
          label="Søk i funnkartet"
          placeholder="Søk funn eller felt"
        />
      }
      legend={
        <CategoryLegend
          items={legend}
          hidden={hiddenCategories}
          onToggle={onToggleCategory}
          onOnly={onOnlyCategory}
          onShowAll={onShowAllCategories}
          footer={<ShapeKey />}
        />
      }
      card={
        selected ? (
          <DiscoveryCard
            row={selected}
            shelf={shelf}
            floating={floating}
            shareHref={shareHref}
            onClose={() => onSelect(null)}
          />
        ) : null
      }
    />
  );
}

function ShapeKey() {
  return (
    <div className="space-y-0.5 border-t border-line px-1.5 py-1 text-[11px] text-ink">
      <span className="flex items-center gap-1.5 whitespace-nowrap">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-ink" />
        Felt
      </span>
      <span className="flex items-center gap-1.5 whitespace-nowrap">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-dashed border-ink" />
        Funn, ikke bygget ut
      </span>
    </div>
  );
}

function DiscoveryCard({
  row,
  shelf,
  floating,
  shareHref,
  onClose,
}: {
  row: SizeUnit;
  shelf: ShelfYear | null;
  floating: boolean;
  shareHref: string;
  onClose: () => void;
}) {
  const severalMains = row.mainNames.length > 1;
  const severalMembers = row.members.length > 1;
  return (
    <article
      className={
        floating
          ? "absolute right-3 bottom-8 left-3 z-20 flex max-h-[min(16rem,52%)] flex-col overflow-y-auto rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line sm:right-auto sm:max-h-[min(28rem,calc(100%-17rem))] sm:w-96"
          : "flex max-h-[28rem] flex-col overflow-y-auto rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">
            {row.kind === "felt" ? "Felt" : "Funn"}
          </p>
          <h2 className="text-lg font-semibold text-ink">{row.name}</h2>
        </div>
        <div className="flex shrink-0 items-center">
          <CopyLink href={shareHref} />
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm text-muted hover:bg-paper"
            onClick={onClose}
          >
            Lukk
          </button>
        </div>
      </div>
      <dl className="mt-2 space-y-1 text-sm">
        <CardRow label="Funnår" value={String(row.year)} />
        <CardRow label="Funnbrønn" value={row.wellName || "Ikke oppgitt"} />
        <CardRow label="Status" value={statusLabel(row.status)} />
        <CardRow label="Operatør" value={row.operator || "Ikke oppgitt"} />
        <CardRow label="Havområde" value={areaLabel(row.area)} />
        <CardRow label="Felt" value={row.kind === "felt" ? row.name : "Ikke bygget ut"} />
      </dl>
      {severalMains && (
        <p className="mt-2 text-sm text-ink">
          <span className="text-muted">Hovedfunn: </span>
          {row.mainNames.join(" og ")}
        </p>
      )}
      {severalMembers && (
        <>
          <h3 className="mt-3 text-xs font-medium tracking-wide text-muted uppercase">
            Funn i feltet ({row.members.length})
          </h3>
          <ul className="mt-1 min-h-0 flex-1 space-y-1 overflow-y-auto">
            {row.members.map((member) => (
              <li key={`${member.name}-${member.year}`} className="flex justify-between gap-3 text-sm">
                <span>{member.name}</span>
                <span className="shrink-0 tabular-nums text-muted">{member.year}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mt-3 text-xs font-medium tracking-wide text-muted uppercase">
        Opprinnelig utvinnbart
      </h3>
      <dl className="mt-1 space-y-1 text-sm">
        <CardRow label="Olje" value={`${formatVolume(row.oil)} mill Sm³`} />
        <CardRow label="Gass" value={`${formatVolume(row.gas)} mrd Sm³`} />
        <CardRow label="NGL" value={`${formatVolume(row.ngl)} mill tonn`} />
        <CardRow label="Kondensat" value={`${formatVolume(row.condensate)} mill Sm³`} />
        <CardRow label="Oljeekvivalenter" value={`${formatVolume(row.oe)} mill Sm³ o.e.`} />
      </dl>
      <div className="shrink-0">
        <VolumeFacts name={row.name} millSm3Oe={row.oe} shelf={shelf} />
      </div>
      <a
        className="mt-3 text-sm font-medium text-fjord underline-offset-2 hover:underline"
        href={row.url}
        target="_blank"
        rel="noreferrer"
      >
        Åpne i FactPages
      </a>
    </article>
  );
}

function CardRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium break-words">{value}</dd>
    </div>
  );
}
