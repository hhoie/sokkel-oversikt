import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  clampSpan,
  linkToken,
  matchNamed,
  matchWell,
  readView,
  writeView,
  type ViewState,
} from "./view-url.ts";

const BOUNDS = { min: 1966, max: 2026 };

function view(partial: Partial<ViewState> = {}): ViewState {
  return {
    tab: "bronn",
    well: null,
    field: null,
    find: null,
    from: null,
    to: null,
    area: "alle",
    fluid: "totalt",
    hidden: [],
    names: "selskap",
    ...partial,
  };
}

test("leser fane, felt og brønn fra lenken", () => {
  const troll = readView("?fane=funn&felt=troll");
  assert.equal(troll.tab, "funn");
  assert.equal(troll.field, "troll");
  assert.equal(troll.well, null);

  const well = readView("?fane=bronner&bronn=31%2F2-1");
  assert.equal(well.tab, "bronn");
  assert.equal(well.well, "31/2-1");

  const written = writeView(view({ tab: "bronn", well: "31/2-1" }), BOUNDS);
  assert.equal(written, "fane=bronner&bronn=31/2-1");
  assert.equal(readView(written).well, "31/2-1");
});

test("skriver lesbare verdier og leser dem tilbake", () => {
  const full = view({
    tab: "produksjon",
    field: "ekofisk",
    from: 1980,
    to: 2000,
    area: "NORTH SEA",
    fluid: "gass",
    hidden: ["olje", "torr"],
    names: "boretid",
  });
  const query = writeView(full, BOUNDS);
  assert.equal(
    query,
    "fane=produksjon&felt=ekofisk&fra=1980&til=2000&hav=nordsjoen&vis=gass&skjul=olje,torr&navn=boretid",
  );
  const again = readView(query);
  assert.equal(again.tab, "produksjon");
  assert.equal(again.field, "ekofisk");
  assert.equal(again.from, 1980);
  assert.equal(again.to, 2000);
  assert.equal(again.area, "NORTH SEA");
  assert.equal(again.fluid, "gass");
  assert.deepEqual(again.hidden, ["olje", "torr"]);
  assert.equal(again.names, "boretid");
  assert.equal(writeView(again, BOUNDS), query);
});

test("standardvisning er bare fanen, og full årsperiode tas bort", () => {
  assert.equal(writeView(view({ from: 1966, to: 2026 }), BOUNDS), "fane=bronner");
  assert.equal(writeView(view({ tab: "om" }), null), "fane=om");
});

test("ugyldige og utdaterte verdier ignoreres", () => {
  const parsed = readView(
    "?fane=ukjent&hav=manen&vis=vann&fra=abc&til=1700&skjul=finnes-ikke,tørr&navn=tull&bronn=&felt=!!!&funn=",
  );
  assert.equal(parsed.tab, "bronn");
  assert.equal(parsed.area, "alle");
  assert.equal(parsed.fluid, "totalt");
  assert.equal(parsed.from, null);
  assert.equal(parsed.to, null);
  assert.deepEqual(parsed.hidden, ["torr"]);
  assert.equal(parsed.names, "selskap");
  assert.equal(parsed.well, null);
  assert.equal(parsed.field, null);
  assert.equal(parsed.find, null);
});

test("kjente alias og snudd årsperiode godtas", () => {
  const parsed = readView("?fane=brønner&hav=Nordsjøen&vis=Olje&fra=2010&til=1990&navn=boretidspunkt");
  assert.equal(parsed.tab, "bronn");
  assert.equal(parsed.area, "NORTH SEA");
  assert.equal(parsed.fluid, "olje");
  assert.equal(parsed.from, 1990);
  assert.equal(parsed.to, 2010);
  assert.equal(parsed.names, "boretid");
});

test("år utenfor dataspennet klemmes inn", () => {
  assert.deepEqual(clampSpan(1950, 2040, BOUNDS), [1966, 2026]);
  assert.deepEqual(clampSpan(null, 1990, BOUNDS), [1966, 1990]);
  assert.deepEqual(clampSpan(2010, 1990, BOUNDS), [1990, 2010]);
});

test("felt og funn treffer på navn, og ukjent eller tvetydig verdi ignoreres", () => {
  const items = [
    { id: "felt-1", name: "Troll" },
    { id: "felt-2", name: "Ekofisk" },
    { id: "felt-3", name: "Sleipner Øst" },
    { id: "felt-4", name: "Tvilling" },
    { id: "felt-5", name: "Tvilling" },
    { id: "funn-9", name: "7324/8-1 (Wisting)" },
  ];
  assert.equal(linkToken("Troll", "felt-1", items), "troll");
  assert.equal(linkToken("Sleipner Øst", "felt-3", items), "sleipner-ost");
  assert.equal(linkToken("7324/8-1 (Wisting)", "funn-9", items), "wisting");
  assert.equal(linkToken("Tvilling", "felt-4", items), "felt-4");

  assert.equal(matchNamed(items, "troll", (item) => item.name, (item) => item.id)?.id, "felt-1");
  assert.equal(matchNamed(items, "Ekofisk", (item) => item.name, (item) => item.id)?.id, "felt-2");
  assert.equal(matchNamed(items, "felt-2", (item) => item.name, (item) => item.id)?.id, "felt-2");
  assert.equal(matchNamed(items, "wisting", (item) => item.name, (item) => item.id)?.id, "funn-9");
  assert.equal(matchNamed(items, "ikke-et-felt", (item) => item.name, (item) => item.id), null);
  assert.equal(matchNamed(items, "felt-999", (item) => item.name, (item) => item.id), null);
  assert.equal(matchNamed(items, "tvilling", (item) => item.name, (item) => item.id), null);
  assert.equal(matchNamed(items, null, (item) => item.name, (item) => item.id), null);
});

test("brønn treffer på navn, og ukjent brønn ignoreres", () => {
  const wells = [
    { name: "31/2-1", tracks: [{ name: "31/2-1" }, { name: "31/2-1 A" }] },
    { name: "2/4-2", tracks: [{ name: "2/4-2" }] },
  ];
  assert.equal(matchWell(wells, "31/2-1")?.name, "31/2-1");
  assert.equal(matchWell(wells, "31/2-1 A")?.name, "31/2-1");
  assert.equal(matchWell(wells, "99/1-1"), null);
  assert.equal(matchWell(wells, null), null);
});

test("vercel sender appen for adresser som ikke er filer", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const config = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
    rewrites?: { source: string; destination: string }[];
  };
  const rewrite = config.rewrites?.find((rule) => rule.destination === "/index.html");
  assert.ok(rewrite);
  assert.match(rewrite.source, /\.\*/);
});
