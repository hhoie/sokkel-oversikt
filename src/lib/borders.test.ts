import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const file = join(dirname(fileURLToPath(import.meta.url)), "../../public/data/borders.geojson");

test("grensefilen er forenklet GeoJSON under 200 KB", () => {
  const bytes = statSync(file).size;
  assert.ok(bytes < 200 * 1024, `${bytes} byte`);
  const json = JSON.parse(readFileSync(file, "utf8")) as {
    type: string;
    features: {
      properties: { label?: string; kind?: string };
      geometry: { type: string; coordinates: number[] | number[][] | number[][][] };
    }[];
  };
  assert.equal(json.type, "FeatureCollection");
  assert.ok(json.features.length > 0);
  const labels = new Set(json.features.map((feature) => feature.properties.label));
  assert.ok(labels.has("Storbritannia"));
  assert.ok(labels.has("Danmark"));
  assert.ok(json.features.some((feature) => feature.properties.kind === "avtalt"));
  assert.ok(json.features.some((feature) => feature.properties.kind === "yttergrense"));

  const geometry = json.features[0]?.geometry;
  assert.ok(geometry);
  const point = firstPoint(geometry.coordinates);
  assert.ok(point[0] > -30 && point[0] < 50, `lengdegrad ${point[0]}`);
  assert.ok(point[1] >= 50 && point[1] < 90, `breddegrad ${point[1]}`);
});

function firstPoint(coordinates: number[] | number[][] | number[][][]): [number, number] {
  let cursor: unknown = coordinates;
  while (Array.isArray(cursor) && Array.isArray(cursor[0])) cursor = cursor[0];
  const point = cursor as number[];
  return [point[0], point[1]];
}
