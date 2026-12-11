import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { DiscoveryFile } from "../types.ts";
import { DISCOVERY_CATEGORIES, UNTYPED_COLOR, discoveryCategory } from "./discoveries.ts";
import { RESULT_GROUPS } from "./results.ts";
import {
  activeCategoryLabels,
  applyCategoryFilter,
  categoryLegend,
  categoryOn,
  formatFilterSummary,
  onlyCategory,
  showAllCategories,
  toggleCategory,
} from "./category-filter.ts";

const IDS = RESULT_GROUPS.map((group) => group.id);

test("kategori kan slås av og på", () => {
  const rows = [
    { id: "a", hc: "olje" },
    { id: "b", hc: "gass" },
    { id: "c", hc: "olje" },
  ];
  const hidden = toggleCategory(new Set(), "olje");
  assert.equal(categoryOn(hidden, "olje"), false);
  assert.equal(categoryOn(hidden, "gass"), true);
  assert.deepEqual(
    applyCategoryFilter(rows, hidden, (row) => row.hc).map((row) => row.id),
    ["b"],
  );

  const shown = toggleCategory(hidden, "olje");
  assert.equal(categoryOn(shown, "olje"), true);
  assert.equal(applyCategoryFilter(rows, shown, (row) => row.hc).length, 3);
});

test("bare denne viser én kategori, og vis alle nullstiller", () => {
  const hidden = onlyCategory("gass", IDS);
  assert.equal(categoryOn(hidden, "gass"), true);
  assert.equal(categoryOn(hidden, "olje"), false);
  assert.equal(categoryOn(hidden, "torr"), false);
  assert.deepEqual(
    applyCategoryFilter(
      [
        { id: "olje" },
        { id: "gass" },
        { id: "torr" },
      ],
      hidden,
      (row) => row.id,
    ).map((row) => row.id),
    ["gass"],
  );

  const cleared = showAllCategories();
  assert.equal(cleared.size, 0);
  assert.equal(activeCategoryLabels(cleared, RESULT_GROUPS), null);
});

test("filteroppsummeringen nevner kategoriene som er på", () => {
  const base = "10 brønner i utvalget";
  assert.equal(formatFilterSummary(base, null), base);
  assert.equal(
    formatFilterSummary(base, activeCategoryLabels(onlyCategory("olje", IDS), RESULT_GROUPS)),
    "10 brønner i utvalget · Olje",
  );
  assert.equal(
    formatFilterSummary(base, activeCategoryLabels(toggleCategory(new Set(), "torr"), RESULT_GROUPS)),
    "10 brønner i utvalget · Olje, Olje/gass, Gass, Spor og Ikke rapportert",
  );
  assert.equal(
    formatFilterSummary(base, activeCategoryLabels(new Set(IDS), RESULT_GROUPS)),
    "10 brønner i utvalget · ingen kategorier",
  );
});

test("funn uten type kan slås av, og tallet følger filteret", () => {
  const rows = [
    { id: 1, hc: "olje" },
    { id: 2, hc: "gass" },
    { id: 3, hc: "uten-type" },
    { id: 4, hc: "uten-type" },
  ];
  assert.equal(applyCategoryFilter(rows, showAllCategories(), (row) => row.hc).length, 4);

  const hidden = toggleCategory(new Set(), "uten-type");
  assert.equal(categoryOn(hidden, "uten-type"), false);
  assert.deepEqual(
    applyCategoryFilter(rows, hidden, (row) => discoveryCategory(row.hc)).map((row) => row.id),
    [1, 2],
  );
  assert.deepEqual(
    applyCategoryFilter(rows, toggleCategory(new Set(), "gass"), (row) => row.hc).map((row) => row.id),
    [1, 3, 4],
  );

  const legend = categoryLegend(DISCOVERY_CATEGORIES, {
    olje: 1,
    gass: 1,
    "olje-gass": 0,
    "uten-type": 2,
  });
  const untyped = legend.find((item) => item.id === "uten-type");
  assert.equal(untyped?.label, "Ikke registrert type");
  assert.equal(untyped?.count, 2);
  assert.equal(untyped?.color, UNTYPED_COLOR);
  assert.equal(legend.some((item) => item.id === "olje-gass"), false);
});

test("antall funn er 651 når alle kategorier er på", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  const file = JSON.parse(readFileSync(join(root, "public/data/discoveries.json"), "utf8")) as DiscoveryFile;
  const rows = file.discoveries;
  assert.equal(rows.length, 651);
  assert.equal(rows.filter((row) => row.fieldId != null).length, 348);
  assert.equal(file.sizes.length, 218);
  assert.equal(file.sizes.filter((row) => row.kind === "felt").length, 137);
  assert.equal(file.sizes.filter((row) => row.kind === "funn").length, 81);
  assert.equal(
    applyCategoryFilter(rows, showAllCategories(), (row) => discoveryCategory(row.hc)).length,
    651,
  );

  const untyped = rows.filter((row) => discoveryCategory(row.hc) === "uten-type");
  assert.ok(untyped.length > 0);
  const sizedIds = new Set(file.sizes.map((row) => row.id));
  assert.ok(untyped.every((row) => !sizedIds.has(`funn-${row.id}`)));

  const withoutUntyped = applyCategoryFilter(
    rows,
    toggleCategory(new Set(), "uten-type"),
    (row) => discoveryCategory(row.hc),
  );
  assert.equal(withoutUntyped.length, 651 - untyped.length);

  const withoutGas = applyCategoryFilter(
    rows,
    toggleCategory(new Set(), "gass"),
    (row) => discoveryCategory(row.hc),
  );
  assert.ok(withoutGas.length < 651);
  assert.ok(withoutGas.every((row) => discoveryCategory(row.hc) !== "gass"));
});

test("forklaringen viser antall og utelater tomme kategorier", () => {
  assert.deepEqual(
    categoryLegend(
      [
        { id: "olje", label: "Olje", color: "#E69F00" },
        { id: "gass", label: "Gass", color: "#0072B2" },
      ],
      { olje: 312, gass: 0 },
    ),
    [{ id: "olje", label: "Olje", color: "#E69F00", count: 312 }],
  );
});
