import assert from "node:assert/strict";
import test from "node:test";
import { logDomain } from "./chart-domain.ts";

test("log-aksen tåler tomt utvalg, ett punkt og ørsmå verdier", () => {
  assert.deepEqual(logDomain([]), [1, 10]);
  assert.deepEqual(logDomain([Number.NaN, Number.POSITIVE_INFINITY]), [1, 10]);

  const one = logDomain([100]);
  assert.ok(one[0] < 100 && 100 < one[1]);
  assert.ok(one[0] > 0 && one[1] > one[0]);

  const tiny = logDomain([0.01]);
  assert.ok(tiny[0] < 0.01 && 0.01 < tiny[1], `domenet ${tiny.join("…")} snur eller slipper punktet`);
  assert.ok(tiny[0] > 0 && Number.isFinite(tiny[1]));

  const span = logDomain([4, 800]);
  assert.deepEqual(span, [2, 1360]);
});
