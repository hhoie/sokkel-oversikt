import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { filterGlossary, meaningOf, parseGlossary } from "./glossary.ts";

const source = readFileSync(new URL("../data/ordliste.md", import.meta.url), "utf8");
const glossary = parseGlossary(source);

test("ordlisten hopper over tittel og byline", () => {
  assert.equal(glossary[0]?.title, "Brønner og brønnbaner");
  assert.equal(
    glossary.some((section) => section.title.startsWith("Ordliste")),
    false,
  );
  assert.equal(glossary.length, 9);
  assert.equal(glossary[1]?.columns[0], "Del");
});

test("forklaringene til markørene finnes ett sted", () => {
  assert.match(meaningOf(glossary, "Funnrate") ?? "", /33,4 %/);
  assert.match(meaningOf(glossary, "Brønnbane") ?? "", /strekning/);
  assert.match(meaningOf(glossary, "Avgrensning av funnet X") ?? "", /arver/);
  assert.match(meaningOf(glossary, "Oljeekvivalenter (o.e.)") ?? "", /1000 Sm³ gass/);
  assert.match(meaningOf(glossary, "Opprinnelig utvinnbart") ?? "", /produsert/);
  assert.match(meaningOf(glossary, "Ga funnet") ?? "", /wlbDiscoveryWellbore/);
  assert.match(meaningOf(glossary, "Netto (salgbar) produksjon") ?? "", /solgt/);
  assert.match(meaningOf(glossary, "Produksjonsstart") ?? "", /i produksjon/);
  assert.match(meaningOf(glossary, "Gjenværende ressurser") ?? "", /prognose/);
  assert.match(meaningOf(glossary, "Nedstengt") ?? "", /stengt/);
});

test("søk treffer ord og forklaring", () => {
  const hits = filterGlossary(glossary, "alpehumle").flatMap((section) => section.entries);
  assert.ok(hits.some((entry) => entry.term === "Funnavn"));
  assert.equal(filterGlossary(glossary, "zzzz").length, 0);
  assert.equal(filterGlossary(glossary, "  ").length, glossary.length);
});
