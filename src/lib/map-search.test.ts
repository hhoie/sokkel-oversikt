import assert from "node:assert/strict";
import test from "node:test";
import type { SizeUnit, Wellbore } from "../types.ts";
import { foldSearch } from "./search-text.ts";
import { groupWells } from "./wells.ts";
import {
  hitStatus,
  searchMap,
  sizeSearchItems,
  wellSearchItems,
  type SearchItem,
} from "./map-search.ts";

function bore(
  partial: Pick<Wellbore, "id" | "name" | "well" | "track" | "year"> & Partial<Wellbore>,
): Wellbore {
  return {
    operator: "Operatør",
    content: "OIL",
    discovery: false,
    discoveryName: null,
    discoveryId: null,
    licence: null,
    licenceId: null,
    area: "NORTH SEA",
    reentry: partial.track === "re-entry",
    lng: 2,
    lat: 60,
    url: "https://factpages.sodir.no",
    ...partial,
  };
}

function item(id: string, label: string, kind: SearchItem["texts"][number]["kind"], year: number, visible = true): SearchItem {
  return {
    id,
    visible,
    lng: 3,
    lat: 60,
    texts: [{ value: label, kind, label, year }],
  };
}

function size(partial: Pick<SizeUnit, "id" | "name" | "kind" | "year"> & Partial<SizeUnit>): SizeUnit {
  return {
    status: "Producing",
    area: "NORTH SEA",
    hc: "olje",
    operator: "Operatør",
    oil: 1,
    gas: 1,
    ngl: 0,
    condensate: 0,
    oe: 1,
    lng: 3,
    lat: 60,
    wellName: "",
    fieldName: null,
    mainNames: [],
    members: [],
    url: "https://factpages.sodir.no",
    ...partial,
  };
}

test("foldSearch gjør æ, ø og å om til varianter uten de bokstavene", () => {
  assert.equal(foldSearch("Oseberg Øst"), "oseberg ost");
  assert.equal(foldSearch("Ærfugl"), "aerfugl");
  assert.equal(foldSearch("Såheim"), "saheim");
  assert.equal(foldSearch("  SØR "), "sor");
});

test("søk ignorerer store og små bokstaver og æ, ø og å", () => {
  const items = [
    item("ost", "Oseberg Øst", "felt", 1981),
    item("aer", "Ærfugl", "felt", 2012),
    item("saa", "Såheim", "funn", 2000),
    item("sor", "Sør", "felt", 1991),
  ];

  assert.equal(searchMap(items, "oseberg")[0]?.id, "ost");
  assert.equal(searchMap(items, "OSEBERG")[0]?.label, "Oseberg Øst");
  assert.equal(searchMap(items, "ost")[0]?.id, "ost");
  assert.equal(searchMap(items, "aerfugl")[0]?.label, "Ærfugl");
  assert.equal(searchMap(items, "ÆRFUGL")[0]?.id, "aer");
  assert.equal(searchMap(items, "saheim")[0]?.label, "Såheim");
  assert.equal(searchMap(items, "SÅHEIM")[0]?.id, "saa");
  assert.equal(searchMap(items, "sor")[0]?.label, "Sør");
});

test("eksakt navn rangeres foran et lengre navn", () => {
  const hits = searchMap(
    [item("ost", "Oseberg Øst", "felt", 1990), item("os", "Oseberg", "felt", 1979)],
    "oseberg",
  );
  assert.equal(hits[0]?.id, "os");
});

test("søket viser maks åtte forslag", () => {
  const items = Array.from({ length: 12 }, (_, index) =>
    item(String(index), `Treff ${index}`, "brønn", 2000 + index),
  );
  const hits = searchMap(items, "treff");
  assert.equal(hits.length, 8);
  assert.equal(hits[0]?.id, "11");
});

test("brønnsøk finner brønnbane, brønn og funn, og merker treff utenfor filteret", () => {
  const wells = groupWells([
    bore({
      id: 1,
      name: "34/10-1",
      well: "34/10-1",
      track: "initial",
      year: 1974,
      discovery: true,
      discoveryName: "34/10-1 (Alpehumle)",
    }),
    bore({ id: 2, name: "34/10-1 A", well: "34/10-1", track: "sidetrack", year: 1975 }),
    bore({
      id: 3,
      name: "30/6-5",
      well: "30/6-5",
      track: "initial",
      year: 1981,
      discovery: true,
      discoveryName: "30/6-5 Oseberg Øst",
      lng: 4,
      lat: 61,
    }),
  ]);
  const items = wellSearchItems(wells, new Set(["34/10-1"]));

  const well = searchMap(items, "34/10-1");
  assert.equal(well[0]?.id, "34/10-1");
  assert.equal(well[0]?.kind, "brønn");
  assert.equal(well[0]?.outside, false);

  const track = searchMap(items, "34/10-1 A");
  assert.equal(track[0]?.id, "34/10-1");
  assert.equal(track[0]?.kind, "brønn");
  assert.equal(track[0]?.label, "34/10-1 A");
  assert.equal(track[0]?.year, 1975);

  const find = searchMap(items, "alpehumle");
  assert.equal(find[0]?.label, "Alpehumle");
  assert.equal(find[0]?.kind, "funn");
  assert.equal(find[0]?.year, 1974);
  assert.equal(find[0]?.outside, false);

  const hidden = searchMap(items, "oseberg");
  assert.equal(hidden[0]?.id, "30/6-5");
  assert.equal(hidden[0]?.label, "Oseberg Øst");
  assert.equal(hidden[0]?.kind, "funn");
  assert.equal(hidden[0]?.outside, true);
  assert.equal(hitStatus(hidden[0]?.outside ?? false), "utenfor filteret");
  assert.equal(hidden[0]?.lng, 4);
});

test("funnsøk treffer funnavn og feltnavn, også utenfor filteret", () => {
  const items = sizeSearchItems(
    [
      size({
        id: "felt-1",
        name: "Oseberg Øst",
        kind: "felt",
        year: 1981,
        fieldName: "Oseberg Øst",
        mainNames: ["30/6-5 Oseberg Øst"],
        members: [
          { name: "30/6-5 Oseberg Øst", year: 1981 },
          { name: "36/4-2 (Alpehumle)", year: 2022 },
        ],
      }),
      size({
        id: "funn-2",
        name: "Ærfugl",
        kind: "funn",
        year: 2012,
        fieldName: null,
        members: [{ name: "6507/5-3 Ærfugl", year: 2012 }],
      }),
    ],
    new Set(["felt-1"]),
  );

  const field = searchMap(items, "oseberg");
  assert.equal(field[0]?.id, "felt-1");
  assert.equal(field[0]?.kind, "felt");
  assert.equal(field[0]?.outside, false);

  const find = searchMap(items, "alpehumle");
  assert.equal(find[0]?.id, "felt-1");
  assert.equal(find[0]?.label, "Alpehumle");
  assert.equal(find[0]?.kind, "funn");
  assert.equal(find[0]?.year, 2022);

  const outside = searchMap(items, "aerfugl");
  assert.equal(outside[0]?.id, "funn-2");
  assert.equal(outside[0]?.kind, "funn");
  assert.equal(outside[0]?.outside, true);
  assert.equal(hitStatus(true), "utenfor filteret");
});
