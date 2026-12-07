import assert from "node:assert/strict";
import test from "node:test";
import {
  discoveryHeading,
  discoveryStatus,
  knownName,
  mapLabel,
  mapTipTitle,
  trackFindName,
  trackResultLine,
} from "./discovery-name.ts";

test("henter navn i parentes", () => {
  assert.equal(knownName("36/4-2 (Alpehumle)"), "Alpehumle");
  assert.equal(knownName("25/7-13 (Linga)"), "Linga");
  assert.equal(knownName("31/2-1 (Troll Vest)"), "Troll Vest");
  assert.equal(knownName("30/8-7 S (Grimsnes)"), "Grimsnes");
  assert.equal(knownName("7220/5-EC-2 H (Skrugard Nord)"), "Skrugard Nord");
  assert.equal(knownName("34/7-E-4 AH (Lomre)"), "Lomre");
});

test("henter navn etter brønnbetegnelsen", () => {
  assert.equal(knownName("30/6-1 Oseberg"), "Oseberg");
  assert.equal(knownName("6407/1-3 Tyrihans Nord"), "Tyrihans Nord");
  assert.equal(knownName("15/6-3 Sleipner Vest"), "Sleipner Vest");
  assert.equal(knownName("1/9-4 Tommeliten Gamma"), "Tommeliten Gamma");
  assert.equal(knownName("15/5 Enoch"), "Enoch");
  assert.equal(knownName("6608/10-17 S Verdande"), "Verdande");
  assert.equal(knownName("15/9-19 S Volve"), "Volve");
  assert.equal(knownName("30/9-16 K Oseberg Sør"), "Oseberg Sør");
  assert.equal(knownName("35/11-15 S Fram H-Nord"), "Fram H-Nord");
  assert.equal(knownName("25/1-11 R Skogul"), "Skogul");
});

test("bare brønnbetegnelse gir ingen kjent navn", () => {
  assert.equal(knownName("30/6-9"), null);
  assert.equal(knownName("30/8-7 S"), null);
  assert.equal(knownName("36/4-2 A"), null);
  assert.equal(knownName("7220/7-CD-1 H"), null);
  assert.equal(knownName("1/9-6 S"), null);
  assert.equal(knownName(null), null);
  assert.equal(knownName("  "), null);
});

test("etikett og tooltip skiller funnbrønn fra avgrensning", () => {
  assert.equal(mapLabel("36/4-2", "36/4-2 (Alpehumle)", true), "Alpehumle\n36/4-2");
  assert.equal(mapLabel("36/4-2 A", "36/4-2 (Alpehumle)", false), "36/4-2 A");
  assert.equal(mapLabel("30/6-9", "30/6-9", true), "30/6-9");
  assert.equal(mapTipTitle("36/4-2", "36/4-2 (Alpehumle)", true), "Alpehumle");
  assert.equal(mapTipTitle("36/4-2 A", "36/4-2 (Alpehumle)", false), "Avgrensning av Alpehumle");
  assert.equal(discoveryHeading("36/4-2 (Alpehumle)", true), "Funn: Alpehumle");
  assert.equal(discoveryHeading("36/4-2 (Alpehumle)", false), "Avgrensning av funnet Alpehumle");
  assert.equal(discoveryHeading("30/6-9", true), null);
});

test("25/1-14 viser funnavn som ikke allerede er brønnens etikett", () => {
  const label = mapLabel("25/1-14", "25/1-14 (Omega)", true);
  assert.equal(label, "Omega\n25/1-14");
  assert.equal(trackFindName("25/1-14 (Omega)", true, label), null);
  assert.equal(trackFindName("25/1-14 A (Alfa)", true, label), "Alfa");
  assert.equal(trackFindName("25/1-14 C (Sigma NE)", true, label), "Sigma NE");
  assert.equal(trackFindName("25/1-14 G (Sigma)", true, label), "Sigma");
  assert.equal(trackFindName("25/1-14 A (Alfa)", false, label), null);
});

test("olje eller gass i en avgrensning er et kjent funn", () => {
  assert.equal(trackResultLine("OIL", "30/6-5 Oseberg Øst", false, "30/6-5 A"), "Olje i kjent funn");
  assert.equal(trackResultLine("GAS", "36/4-2 (Alpehumle)", false, "36/4-2 A"), "Gass i kjent funn");
  assert.equal(trackResultLine("OIL/GAS", "15/9-19 S Volve", false, "15/9-19 B"), "Olje/gass i kjent funn");
  assert.equal(trackResultLine("GAS/CONDENSATE", "31/2-1 (Troll Vest)", false, "31/2-14"), "Gass i kjent funn");
  assert.equal(trackResultLine("DRY", "36/4-2 (Alpehumle)", false, "36/4-2 A"), "Tørr");
  assert.equal(trackResultLine("WATER", null, false, "7/12-12 S"), "Tørr");
  assert.equal(trackResultLine("SHOWS", "36/4-2 (Alpehumle)", false, "36/4-2 A"), "Spor · Ikke nytt funn");
  assert.equal(trackResultLine("OIL", "30/6-9", false, "30/6-9"), "Olje · Ikke nytt funn");
  assert.equal(trackResultLine("OIL", null, false, "30/6-9"), "Olje · Ikke nytt funn");
  assert.equal(trackResultLine("OIL", "30/6-5 Oseberg Øst", true, "Oseberg Øst\n30/6-5"), "Olje · Ga funnet");
  assert.equal(
    trackResultLine("OIL", "25/1-14 A (Alfa)", true, "Omega\n25/1-14"),
    "Olje · Ga funnet · Alfa",
  );
  assert.equal(discoveryStatus("30/6-5 Oseberg Øst", false), "Nei – avgrensning av Oseberg Øst");
  assert.equal(discoveryStatus("36/4-2 (Alpehumle)", true), "Ja");
  assert.equal(discoveryStatus("30/6-9", false), "Nei");
  assert.equal(discoveryStatus(null, false), "Nei");
});
