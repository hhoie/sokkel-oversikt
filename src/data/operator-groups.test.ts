import assert from "node:assert/strict";
import test from "node:test";
import { operatorGroupNote } from "./operator-groups.ts";

test("konsernnavn som allerede står i operatørnavnet vises ikke", () => {
  assert.equal(operatorGroupNote("Aker BP ASA"), null);
  assert.equal(operatorGroupNote("aker bp as"), null);
  assert.equal(operatorGroupNote("Vår Energi ASA"), null);
  assert.equal(operatorGroupNote("Vår Energi AS"), null);
  assert.equal(operatorGroupNote("Harbour Energy Norge AS"), null);
  assert.equal(operatorGroupNote("Equinor Energy AS"), null);
  assert.equal(operatorGroupNote("Repsol Norge AS"), null);
  assert.equal(operatorGroupNote("Lundin Energy Norway AS"), null);
});

test("et annet konsernnavn vises i parentes", () => {
  assert.equal(operatorGroupNote("Statoil Petroleum AS"), "Equinor");
  assert.equal(operatorGroupNote("Det norske oljeselskap ASA"), "Aker BP");
  assert.equal(operatorGroupNote("Total E&P Norge AS"), "TotalEnergies");
  assert.equal(operatorGroupNote("Esso Exploration and Production Norway A/S"), "ExxonMobil");
  assert.equal(operatorGroupNote("Neptune Energy Norge AS"), "Neptune Energy (nå Vår Energi Norge)");
  assert.equal(operatorGroupNote("Norsk Hydro Produksjon AS"), null);
});
