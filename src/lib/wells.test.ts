import assert from "node:assert/strict";
import test from "node:test";
import type { Wellbore } from "../types.ts";
import { colorTrack, groupWells, representativeTrack } from "./wells.ts";

function bore(partial: Pick<Wellbore, "id" | "name" | "well" | "track" | "year"> & Partial<Wellbore>): Wellbore {
  return {
    operator: "Operatør",
    content: null,
    discovery: false,
    discoveryName: null,
    discoveryId: null,
    area: "NORTH SEA",
    reentry: partial.track === "re-entry",
    lng: 2,
    lat: 59,
    url: `https://factpages.sodir.no/wellbore/pageview/exploration/all/${partial.id}`,
    ...partial,
  };
}

test("S er hovedbane, og tidligste initial vinner når det er to", () => {
  const tracks = [
    bore({ id: 1, name: "34/8-14 A", well: "34/8-14", track: "sidetrack", year: 2007 }),
    bore({ id: 2, name: "34/8-14 S", well: "34/8-14", track: "initial", year: 2008, content: "OIL/GAS", discovery: true }),
    bore({ id: 3, name: "34/8-14", well: "34/8-14", track: "initial", year: 2009 }),
  ];
  assert.equal(representativeTrack(tracks).name, "34/8-14 S");
});

test("uten initial brukes den tidligste banen", () => {
  const tracks = [
    bore({ id: 2, name: "31/4-A-23 G", well: "31/4-A-23", track: "sidetrack", year: 2010 }),
    bore({ id: 1, name: "31/4-A-23 F", well: "31/4-A-23", track: "sidetrack", year: 2009 }),
  ];
  assert.equal(representativeTrack(tracks).name, "31/4-A-23 F");
});

test("Veslefrikk får år fra hovedbanen og farge fra gjenåpningen", () => {
  const tracks = [
    bore({
      id: 1,
      name: "30/3-2",
      well: "30/3-2",
      track: "initial",
      year: 1980,
      content: "DRY",
      operator: "Statoil",
      lng: 2.1,
      lat: 60.1,
    }),
    bore({
      id: 2,
      name: "30/3-2 R",
      well: "30/3-2",
      track: "re-entry",
      year: 1980,
      content: "OIL/GAS",
      discovery: true,
      discoveryName: "30/3-2 Veslefrikk",
      lng: 2.2,
      lat: 60.2,
    }),
  ];
  const [well] = groupWells(tracks);
  assert.equal(well.year, 1980);
  assert.equal(well.operator, "Statoil");
  assert.equal(well.lng, 2.1);
  assert.equal(well.content, "OIL/GAS");
  assert.equal(well.discovery, true);
  assert.equal(well.discoveryName, "30/3-2 Veslefrikk");
  assert.equal(colorTrack(tracks, well.representative).name, "30/3-2 R");
});

test("Volve ligger i boreåret og farges av den første funnbanen", () => {
  const tracks = [
    bore({ id: 1, name: "15/9-19 S", well: "15/9-19", track: "initial", year: 1992, content: "DRY" }),
    bore({
      id: 2,
      name: "15/9-19 SR",
      well: "15/9-19",
      track: "re-entry",
      year: 1993,
      content: "OIL",
      discovery: true,
      discoveryName: "15/9-19 S Volve",
    }),
    bore({ id: 3, name: "15/9-19 A", well: "15/9-19", track: "sidetrack", year: 1997, content: "OIL" }),
    bore({ id: 4, name: "15/9-19 B", well: "15/9-19", track: "sidetrack", year: 1997, content: "SHOWS" }),
    bore({ id: 5, name: "15/9-19 SR2", well: "15/9-19", track: "re-entry", year: 1997, content: "OIL" }),
  ];
  const [well] = groupWells(tracks);
  assert.equal(well.representative.name, "15/9-19 S");
  assert.equal(well.year, 1992);
  assert.equal(well.colorSource.name, "15/9-19 SR");
  assert.equal(well.content, "OIL");
  assert.equal(well.tracks.filter((track) => track.discovery).length, 1);
});

test("flere funn samme år: den tidligste i navnerekkefølge gir fargen", () => {
  const tracks = [
    bore({ id: 1, name: "25/1-14", well: "25/1-14", track: "initial", year: 2025, content: "OIL/GAS", discovery: true, operator: "Aker BP ASA" }),
    bore({ id: 2, name: "25/1-14 A", well: "25/1-14", track: "sidetrack", year: 2025, content: "OIL", discovery: true }),
    bore({ id: 3, name: "25/1-14 B", well: "25/1-14", track: "sidetrack", year: 2025, content: "SHOWS" }),
    bore({ id: 4, name: "25/1-14 G", well: "25/1-14", track: "sidetrack", year: 2025, content: "OIL", discovery: true }),
  ];
  const [well] = groupWells(tracks);
  assert.equal(well.representative.name, "25/1-14");
  assert.equal(well.colorSource.name, "25/1-14");
  assert.equal(well.content, "OIL/GAS");
  assert.equal(well.operator, "Aker BP ASA");
  assert.equal(well.tracks.filter((track) => track.discovery).length, 3);
});
