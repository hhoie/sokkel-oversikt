type SupportFn = () => unknown;

function isPromise(value: unknown): value is Promise<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Promise<unknown>).then === "function"
  );
}

/** webgl2 først. webgl er reserve for eldre nettlesere. */
export function canvasSupportsWebGL(
  getContext: (kind: "webgl2" | "webgl") => unknown,
): boolean {
  for (const kind of ["webgl2", "webgl"] as const) {
    try {
      if (getContext(kind) != null) return true;
    } catch {
      // Neste variant kan likevel finnes.
    }
  }
  return false;
}

/**
 * Bruker maplibre sin supported() når biblioteket har den.
 * Ellers faller vi tilbake til en canvas-test.
 */
export function mapSupport(
  librarySupported: unknown,
  canvasSupported: () => boolean,
): boolean | Promise<boolean> {
  if (typeof librarySupported === "function") {
    try {
      const value = (librarySupported as SupportFn)();
      if (typeof value === "boolean") return value;
      if (isPromise(value)) {
        return value.then((ok) => ok === true).catch(() => false);
      }
      return false;
    } catch {
      return false;
    }
  }
  try {
    return canvasSupported();
  } catch {
    return false;
  }
}

/** Slipp prøve-konteksten igjen, så kartet får en ledig plass. */
export function browserCanvasSupportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return canvasSupportsWebGL((kind) => {
      const gl = canvas.getContext(kind);
      if (gl && "getExtension" in gl) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      return gl;
    });
  } catch {
    return false;
  }
}
