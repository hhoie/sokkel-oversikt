import assert from "node:assert/strict";
import test from "node:test";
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
