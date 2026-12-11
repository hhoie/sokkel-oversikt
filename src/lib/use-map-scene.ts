import { useRef, useState } from "react";
import { canRevealMap } from "./map-ready.ts";

export interface MapSceneTarget {
  on(type: "idle", listener: () => void): void;
  off(type: "idle", listener: () => void): void;
  getSource(id: string): unknown;
  areTilesLoaded(): boolean;
  loaded(): boolean;
}

interface SceneSession {
  token: number;
  armed: boolean;
  revealed: boolean;
  listener: (() => void) | null;
  sourceId: string | null;
  map: MapSceneTarget | null;
}

/**
 * Holder lasteren oppe til et idle-øyeblikk etter at data er skrevet til kilden
 * og bakgrunnsflisene er lastet. `arm` kalles etter at data er lagt på kartet.
 */
export function useMapScene(): {
  sceneReady: boolean;
  arm: (map: MapSceneTarget, sourceId: string) => void;
  invalidate: () => void;
} {
  const [sceneReady, setSceneReady] = useState(false);
  const session = useRef<SceneSession>({
    token: 0,
    armed: false,
    revealed: false,
    listener: null,
    sourceId: null,
    map: null,
  });

  const controls = useRef<{
    arm: (map: MapSceneTarget, sourceId: string) => void;
    invalidate: () => void;
  } | null>(null);

  if (!controls.current) {
    const dropListener = () => {
      const current = session.current;
      if (current.map && current.listener) current.map.off("idle", current.listener);
      current.listener = null;
    };

    controls.current = {
      invalidate() {
        dropListener();
        const current = session.current;
        current.token += 1;
        current.armed = false;
        current.revealed = false;
        current.sourceId = null;
        current.map = null;
      },
      arm(map, sourceId) {
        const current = session.current;
        if (current.revealed) return;
        dropListener();
        current.token += 1;
        current.armed = true;
        current.sourceId = sourceId;
        current.map = map;
        const token = current.token;
        const onIdle = () => {
          const live = session.current;
          if (token !== live.token || live.revealed || live.sourceId == null) return;
          const show = canRevealMap({
            dataReady: live.armed,
            hasSource: map.getSource(live.sourceId) != null,
            tilesLoaded: map.areTilesLoaded() && map.loaded(),
          });
          if (!show) return;
          live.revealed = true;
          dropListener();
          performance.mark("sokkel:map");
          setSceneReady(true);
        };
        current.listener = onIdle;
        map.on("idle", onIdle);
        onIdle();
      },
    };
  }

  return {
    sceneReady,
    arm: controls.current.arm,
    invalidate: controls.current.invalidate,
  };
}
