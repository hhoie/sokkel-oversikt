import assert from "node:assert/strict";
import test from "node:test";
import { canRevealMap } from "./map-ready.ts";

test("kartet vises først når data og bakgrunn er klare", () => {
  assert.equal(canRevealMap({ dataReady: false, hasSource: true, tilesLoaded: true }), false);
  assert.equal(canRevealMap({ dataReady: true, hasSource: false, tilesLoaded: true }), false);
  assert.equal(canRevealMap({ dataReady: true, hasSource: true, tilesLoaded: false }), false);
  assert.equal(canRevealMap({ dataReady: true, hasSource: true, tilesLoaded: true }), true);
});
