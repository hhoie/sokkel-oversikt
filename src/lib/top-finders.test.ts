import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { DiscoveryFile, FieldProduction, ProductionFile, SizeUnit, WellFile } from "../types.ts";
import { groupWells } from "./wells.ts";
import { topFinders } from "./top-finders.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const discoveries = JSON.parse(
  readFileSync(join(root, "public/data/discoveries.json"), "utf8"),
) as DiscoveryFile;
const wellbores = JSON.parse(readFileSync(join(root, "public/data/wellbores.json"), "utf8")) as WellFile;
const production = JSON.parse(
  readFileSync(join(root, "public/data/production.json"), "utf8"),
) as ProductionFile;
const wells = groupWells(wellbores.wells);

test("størst funn starter med Troll, Statfjord og Ekofisk", () => {
  const rows = topFinders(discoveries.sizes, wells, production.fields, "recoverable");
  assert.deepEqual(
    rows.slice(0, 3).map((row) => [row.field, row.wellName, row.year]),
    [
      ["Troll", "31/2-1", 1979],
      ["Statfjord", "33/12-1", 1974],
      ["Ekofisk", "2/4-2", 1969],
    ],
  );
  const johan = rows.find((row) => row.field === "Johan Sverdrup");
  assert.ok(johan);
  assert.equal(johan.wellName, "16/2-6");
  assert.equal(johan.operator, "Lundin Norway AS");
  assert.equal(johan.year, 2010);
  assert.equal(rows.length, 10);
});

test("mest produsert holder Sleipner-feltene fra hverandre", () => {
  const sizes = [
    unit("Sleipner Øst", "15/9-9", 1981),
    unit("Sleipner Vest", "15/6-3", 1974),
    unit("Gungne", "15/9-15", 1982),
  ];
  const fields = [
    produced("Sleipner Øst", 80),
    produced("Sleipner Vest", 30),
    produced("Gungne", 12),
  ];
  const rows = topFinders(sizes, [], fields, "produced");
  assert.deepEqual(
    rows.map((row) => [row.field, row.wellName, row.oe]),
    [
      ["Sleipner Øst", "15/9-9", 80],
      ["Sleipner Vest", "15/6-3", 30],
      ["Gungne", "15/9-15", 12],
    ],
  );
});

function unit(field: string, wellName: string, year: number): SizeUnit {
  return {
    id: field,
    name: field,
    year,
    kind: "felt",
    status: "Producing",
    area: "NORTH SEA",
    hc: "gass",
    operator: "Equinor Energy AS",
    oil: 0,
    gas: 1,
    ngl: 0,
    condensate: 0,
    oe: 1,
    lng: 2,
    lat: 58,
    wellName,
    fieldName: field,
    mainNames: [wellName],
    members: [{ name: wellName, year }],
    url: "https://factpages.sodir.no",
  };
}

function produced(name: string, oe: number): FieldProduction {
  return {
    id: name.length,
    name,
    status: "producing",
    area: "NORTH SEA",
    operator: "Equinor Energy AS",
    start: "1993-01-01",
    shutdown: null,
    recoverableOe: oe,
    remainingOe: 0,
    years: [{ year: 2020, oil: 0, gas: oe, ngl: 0, condensate: 0, oe }],
    ytd: null,
  };
}
