import assert from "node:assert/strict";
import test from "node:test";
import { datasetsToStart } from "./load-plan.ts";

test("funn venter ikke på produksjonsdata", () => {
  assert.deepEqual(datasetsToStart("funn", new Set(), false), ["discoveries"]);
  assert.deepEqual(datasetsToStart("funn", new Set(["discoveries"]), false), []);
  assert.deepEqual(datasetsToStart("funn", new Set(["discoveries"]), true), ["wells", "production"]);
});

test("brønner og produksjon starter hver for seg", () => {
  assert.deepEqual(datasetsToStart("bronn", new Set(), false), ["wells"]);
  assert.deepEqual(datasetsToStart("produksjon", new Set(["discoveries"]), true), ["production"]);
  assert.deepEqual(datasetsToStart("produksjon", new Set(["production"]), true), ["wells", "discoveries"]);
});

test("om-fanen henter alt med en gang", () => {
  assert.deepEqual(datasetsToStart("om", new Set(), true), ["wells", "discoveries", "production"]);
});
