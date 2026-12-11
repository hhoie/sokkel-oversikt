import type { Map } from "maplibre-gl";

export const BORDER_CREDIT = "Grenser: Kartverket (CC BY 3.0)";

/**
 * Stiplet grense under brønn- og funnsymbolene.
 * Kalles bare fra kartet som allerede er opprettet, altså når WebGL finnes.
 * Feil ved lasting gjør ingenting: kartet virker uten linjene.
 */
export function addMaritimeBorders(map: Map, beforeId: string): void {
  let cancelled = false;
  map.once("remove", () => {
    cancelled = true;
  });

  void fetch("/data/borders.geojson")
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then((data) => {
      if (cancelled || map.getSource("maritime-borders")) return;
      map.addSource("maritime-borders", { type: "geojson", data });
      const before = map.getLayer(beforeId) ? beforeId : undefined;
      map.addLayer(
        {
          id: "maritime-borders",
          type: "line",
          source: "maritime-borders",
          paint: {
            "line-color": "#3d4c5c",
            "line-width": 1.15,
            "line-dasharray": [1.4, 1.6],
            "line-opacity": 0.9,
          },
        },
        before,
      );
      map.addLayer(
        {
          id: "maritime-border-labels",
          type: "symbol",
          source: "maritime-borders",
          filter: ["all", ["has", "label"], ["!=", ["get", "label"], ""]],
          layout: {
            "symbol-placement": "line",
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "symbol-spacing": 220,
            "text-max-angle": 25,
            "text-padding": 2,
            "text-keep-upright": true,
            "text-allow-overlap": false,
            "text-optional": true,
          },
          paint: {
            "text-color": "#243044",
            "text-halo-color": "#ffffff",
            "text-halo-width": 1.4,
          },
        },
        before,
      );
    })
    .catch(() => {
      // Kartet virker uten grenselinjene.
    });
}
