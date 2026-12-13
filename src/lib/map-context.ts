/** Kartfeil som betyr at WebGL-konteksten er borte, ikke at en flis mangler. */
export function graphicsFailed(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return /webgl|context lost|context_lost|shader|gpu/i.test(text);
}

export interface LossState {
  pending: boolean;
  shown: boolean;
}

/**
 * Worker-restart fyrer webglcontextlost og webglcontextrestored i samme omgang.
 * Da skal meldingen ikke vises. En ekte tapt kontekst blir stående til kartet lastes på nytt.
 */
export function reduceLoss(state: LossState, event: "lost" | "restored" | "failure"): LossState {
  if (event === "failure") return { pending: false, shown: true };
  if (event === "restored") return { ...state, pending: false };
  if (state.shown) return state;
  return { ...state, pending: true };
}

export function flushLoss(state: LossState): LossState {
  if (state.shown || !state.pending) return { ...state, pending: false };
  return { pending: false, shown: true };
}

interface MapEvents {
  on(type: string, listener: (event: { error?: unknown }) => void): void;
  off(type: string, listener: (event: { error?: unknown }) => void): void;
}

/** Lytter på kartet. show kalles én gang når grafikken faktisk er borte. */
export function watchGraphics(map: MapEvents, show: (error: unknown) => void): () => void {
  let state: LossState = { pending: false, shown: false };
  const reveal = (error: unknown) => {
    const before = state.shown;
    state = flushLoss(state);
    if (state.shown && !before) {
      console.error(error);
      show(error);
    }
  };
  const onLost = () => {
    state = reduceLoss(state, "lost");
    const error = new Error("webglcontextlost");
    queueMicrotask(() => reveal(error));
  };
  const onRestored = () => {
    state = reduceLoss(state, "restored");
  };
  const onError = (event: { error?: unknown }) => {
    console.error(event.error);
    if (!graphicsFailed(event.error)) return;
    const before = state.shown;
    state = reduceLoss(state, "failure");
    if (state.shown && !before) show(event.error);
  };
  map.on("webglcontextlost", onLost);
  map.on("webglcontextrestored", onRestored);
  map.on("error", onError);
  return () => {
    map.off("webglcontextlost", onLost);
    map.off("webglcontextrestored", onRestored);
    map.off("error", onError);
  };
}

/** Fanger feil fra kartkall slik at de ikke tar med seg hele fanen. */
export function guardMap(work: () => void, onFail: (error: unknown) => void): void {
  try {
    work();
  } catch (error) {
    console.error(error);
    onFail(error);
  }
}
