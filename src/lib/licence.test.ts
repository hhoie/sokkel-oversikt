import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { WellFile } from "../types.ts";
import { cardLicence, extraTrackLicence, licenceLabel } from "./licence.ts";
import { searchMap, wellSearchItems } from "./map-search.ts";
import { groupWells } from "./wells.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const file = JSON.parse(readFileSync(join(root, "public/data/wellbores.json"), "utf8")) as WellFile;
const wells = groupWells(file.wells);

test("PL 065 og PL 038 D lenkes til FactPages", () => {
  const troll = wells.find((well) => well.name === "1/3-4");
  assert.ok(troll);
  const card = cardLicence(troll);
  assert.equal(card?.label, "PL 065");
  assert.equal(card?.href, `https://factpages.sodir.no/licence/pageview/all/${troll.representative.licenceId}`);
  assert.equal(troll.representative.licence, "065");

  const varg = wells.find((well) => well.tracks.some((track) => track.name === "15/12-21 A"));
  assert.ok(varg);
  const sidetrack = varg.tracks.find((track) => track.name === "15/12-21 A");
  assert.ok(sidetrack);
  const extra = extraTrackLicence(sidetrack, varg.representative);
  assert.equal(extra?.label, "PL 038 D");
  assert.equal(extra?.href, `https://factpages.sodir.no/licence/pageview/all/${sidetrack.licenceId}`);
  assert.notEqual(licenceLabel(varg.representative.licence), "PL 038 D");
});

test("søk på 065 finner brønner i PL 065", () => {
  const items = wellSearchItems(wells, new Set(wells.map((well) => well.name)));
  for (const query of ["065", "PL 065"]) {
    const hits = searchMap(items, query, 40);
    assert.ok(hits.length > 0, query);
    assert.ok(
      hits.every((hit) => {
        const well = wells.find((item) => item.name === hit.id);
        return well?.tracks.some((track) => licenceLabel(track.licence) === "PL 065");
      }),
      query,
    );
  }
  const wide = searchMap(items, "065", 400);
  assert.ok(wide.some((hit) => hit.id === "1/3-4"));
});
