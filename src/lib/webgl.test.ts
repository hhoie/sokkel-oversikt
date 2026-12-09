import assert from "node:assert/strict";
import test from "node:test";
import { canvasSupportsWebGL, mapSupport } from "./webgl.ts";

test("canvas-sjekken godtar webgl2 eller webgl", () => {
  const seen: string[] = [];
  assert.equal(
    canvasSupportsWebGL((kind) => {
      seen.push(kind);
      return kind === "webgl2" ? {} : null;
    }),
    true,
  );
  assert.deepEqual(seen, ["webgl2"]);

  assert.equal(
    canvasSupportsWebGL((kind) => (kind === "webgl" ? {} : null)),
    true,
  );
  assert.equal(
    canvasSupportsWebGL(() => null),
    false,
  );
  assert.equal(
    canvasSupportsWebGL(() => {
      throw new Error("blokkert");
    }),
    false,
  );
});

test("maplibre.supported brukes når den finnes", async () => {
  assert.equal(await mapSupport(() => true, () => false), true);
  assert.equal(await mapSupport(() => false, () => true), false);
  assert.equal(await mapSupport(() => Promise.resolve(false), () => true), false);
  assert.equal(await mapSupport(() => Promise.reject(new Error("nei")), () => true), false);
  assert.equal(
    await mapSupport(() => {
      throw new Error("nei");
    }, () => true),
    false,
  );
  assert.equal(await mapSupport(undefined, () => true), true);
  assert.equal(await mapSupport(undefined, () => false), false);
});
