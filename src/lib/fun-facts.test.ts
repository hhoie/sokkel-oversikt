import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { ProductionFile } from "../types.ts";
import { shelfProductionOeMill, volumeFacts } from "./fun-facts.ts";

test("Troll på 1 816 mill Sm³ o.e. er en kube på rundt 1,2 km og sju–åtte år", () => {
  const file = JSON.parse(
    readFileSync(fileURLToPath(new URL("../../public/data/production.json", import.meta.url)), "utf8"),
  ) as ProductionFile;
  const annual = shelfProductionOeMill(file);
  const ratio = 1816 / annual;
  assert.ok(ratio > 7 && ratio < 8, `forventet 7–8 år med dagens produksjon, fikk ${ratio}`);

  const lines = volumeFacts({
    name: "Troll",
    millSm3Oe: 1816,
    shelf: { oeMill: annual },
  });
  assert.ok(lines);
  assert.equal(lines.length, 3);
  const text = lines.join("\n");
  assert.match(text, /Én Sm³ er en kube på 1 × 1 × 1 meter\. Troll tilsvarer 1 816 millioner slike/);
  assert.match(text, /rundt 1,2 km/);
  assert.match(text, /sju–åtte år med all produksjon på norsk sokkel i dag/);
  assert.doesNotMatch(text, /liter|fat|strøm|basseng/);
});
