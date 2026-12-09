import { useEffect, useState } from "react";
import * as maplibre from "maplibre-gl";
import { browserCanvasSupportsWebGL, mapSupport } from "./webgl";

interface SupportState {
  value: boolean | null;
  pending: Promise<boolean> | null;
}

/**
 * maplibre-gl 6 eksporterer ikke supported(). Da tester vi webgl2, og webgl
 * hvis webgl2 mangler. Resultatet leses før kartet får lov til å starte.
 */
function probeMapSupport(): boolean | Promise<boolean> {
  const supported = (maplibre as { supported?: unknown }).supported;
  return mapSupport(supported, browserCanvasSupportsWebGL);
}

function readSupport(): boolean | Promise<boolean> {
  try {
    return probeMapSupport();
  } catch (error) {
    console.error(error);
    return false;
  }
}

export function useMapSupport(): boolean | null {
  const [state, setState] = useState<SupportState>(() => {
    const result = readSupport();
    if (typeof result === "boolean") return { value: result, pending: null };
    return { value: null, pending: result };
  });

  useEffect(() => {
    const job = state.pending;
    if (!job) return;
    let live = true;
    void job.then((ok) => {
      if (live) setState({ value: ok, pending: null });
    });
    return () => {
      live = false;
    };
  }, [state.pending]);

  return state.value;
}
