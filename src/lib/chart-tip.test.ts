import assert from "node:assert/strict";
import test from "node:test";
import { formatVolume } from "./format.ts";
import { fieldsInYear, mobileYearRows, tipAmount, tipHeading, yearFromLabel } from "./chart-tip.ts";

const series = [
  { key: "f1", name: "Troll" },
  { key: "f2", name: "Ekofisk" },
  { key: "other", name: "Andre felt" },
];

test("feltet sorteres etter året, også når det ligger i Andre felt i grafen", () => {
  const fields = fieldsInYear(
    series,
    { f1: 100, f2: 80, other: 224 },
    [
      { id: 3, name: "Gullfaks", value: 200 },
      { id: 4, name: "Statfjord", value: 10 },
      { id: 5, name: "Oseberg", value: 5 },
      { id: 6, name: "Frigg", value: 4 },
      { id: 7, name: "Valhall", value: 3 },
      { id: 8, name: "Eldfisk", value: 2 },
    ],
  );
  assert.deepEqual(
    fields.map((field) => field.name),
    ["Gullfaks", "Troll", "Ekofisk", "Statfjord", "Oseberg", "Frigg", "Valhall", "Eldfisk"],
  );
  const summary = mobileYearRows(fields);
  assert.deepEqual(
    summary.shown.map((field) => field.name),
    ["Gullfaks", "Troll", "Ekofisk", "Statfjord", "Oseberg"],
  );
  assert.deepEqual(
    summary.rest.map((field) => field.name),
    ["Frigg", "Valhall", "Eldfisk"],
  );
  assert.equal(summary.restSum, 9);
  assert.equal(summary.total, 404);
});

test("fem eller færre felt gir ingen Andre felt", () => {
  const fields = fieldsInYear(
    [
      { key: "f1", name: "Troll" },
      { key: "f2", name: "Ekofisk" },
    ],
    { f1: 10, f2: 0 },
    [],
  );
  assert.deepEqual(fields.map((field) => field.name), ["Troll"]);
  const summary = mobileYearRows(fields);
  assert.equal(summary.rest.length, 0);
  assert.equal(summary.restSum, 0);
  assert.equal(summary.total, 10);
});

test("like store felt sorteres på navn", () => {
  const fields = fieldsInYear(
    [
      { key: "f1", name: "Åsgard" },
      { key: "f2", name: "Brage" },
    ],
    { f1: 5, f2: 5 },
    [],
  );
  assert.deepEqual(
    fields.map((field) => field.name),
    ["Brage", "Åsgard"],
  );
});

test("overskrift og linje har enheten én gang", () => {
  assert.equal(tipHeading(2002, "mill Sm³ o.e."), "2002 · mill Sm³ o.e.");
  assert.equal(tipAmount(46, 250, formatVolume), "46,0 · 18,4\u00a0%");
  assert.equal(tipAmount(47.5, 0, formatVolume), "47,5");
});

test("årstallet fra et klikk er et tall eller null", () => {
  assert.equal(yearFromLabel(2002), 2002);
  assert.equal(yearFromLabel("2002"), 2002);
  assert.equal(yearFromLabel(undefined), null);
  assert.equal(yearFromLabel(null), null);
  assert.equal(yearFromLabel(""), null);
  assert.equal(yearFromLabel("mai"), null);
  assert.equal(yearFromLabel(Number.NaN), null);
});
