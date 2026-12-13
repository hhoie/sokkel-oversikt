import assert from "node:assert/strict";
import test from "node:test";
import { formatNumber, formatVolume, norwegianNumber } from "./format.ts";

test("volumer og tall bruker komma, ikke punktum", () => {
  assert.equal(formatVolume(299.596), "299,6");
  assert.equal(formatVolume(1473.82), "1\u00a0473,8");
  assert.equal(formatNumber(299.6), "299,6");
  assert.equal(formatNumber(1815.9), "1\u00a0815,9");
  for (const text of [formatVolume(299.596), formatVolume(1473.82), formatNumber(299.6)]) {
    assert.equal(/\d\.\d/.test(text), false, text);
  }
});

test("engelsk tilbakefall rettes til norsk", () => {
  assert.equal(norwegianNumber("299.6"), "299,6");
  assert.equal(norwegianNumber("1,815.9"), "1\u00a0815,9");
  assert.equal(norwegianNumber("18.4\u00a0%"), "18,4\u00a0%");
  assert.equal(norwegianNumber("299,6"), "299,6");
});
