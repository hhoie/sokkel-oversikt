import { useEffect, useRef, type RefObject } from "react";
import type { MapFocus } from "./map-search";

interface Flyable {
  flyTo(options: {
    center: [number, number];
    zoom: number;
    duration: number;
    essential: boolean;
  }): void;
}

/** Ett treff skal fylle kartet uten å havne under søket. */
export const SEARCH_ZOOM = 8.4;

/**
 * Flytter kartet til søketreffet. Hopper over områdefokus så en nullstilling
 * av filteret ikke zoomer ut igjen med en gang.
 */
export function useSearchFocus(
  mapRef: RefObject<Flyable | null>,
  ready: boolean,
  area: string,
  fittedArea: RefObject<string | null>,
  focus: MapFocus | null,
  onFocusHandled: () => void,
) {
  const onHandled = useRef(onFocusHandled);
  useEffect(() => {
    onHandled.current = onFocusHandled;
  });

  useEffect(() => {
    if (!focus || !ready) return;
    const map = mapRef.current;
    if (!map) return;
    if (focus.lng == null || focus.lat == null) {
      onHandled.current();
      return;
    }
    fittedArea.current = area;
    map.flyTo({
      center: [focus.lng, focus.lat],
      zoom: SEARCH_ZOOM,
      duration: 900,
      essential: true,
    });
    onHandled.current();
  }, [area, fittedArea, focus, mapRef, ready]);
}
