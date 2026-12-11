/**
 * Henter maritime grenser én gang og skriver public/data/borders.geojson.
 *
 * Kilde: Kartverkets WFS «Norges maritime grenser».
 *   app:AvtaltAvgrensningslinjeSokkel – avtalt avgrensningslinje for kontinentalsokkel
 *   app:YttergrenseSokkel – yttergrense for kontinentalsokkel
 *   app:AvtaltAvgrensningslinje – grensene i Nordsjøen, mot Storbritannia og Danmark
 * WFS 2.0 med EPSG:4326 gir breddegrad først. GeoJSON lagres som lengde, bredde (WGS84).
 *
 * Grensene endres nesten aldri, så skriptet kjøres ikke i nattjobben.
 * Kreditering: Grenser: Kartverket (CC BY 3.0).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const WFS = "https://wfs.geonorge.no/skwms1/wfs.norgesmaritimegrenser";
const NAMESPACE =
  "xmlns(app,http://skjema.geonorge.no/SOSI/produktspesifikasjon/NorgesMaritimeGrenser/20211115)";

const LAYERS: { typeName: string; kind: "avtalt" | "yttergrense" }[] = [
  { typeName: "app:AvtaltAvgrensningslinjeSokkel", kind: "avtalt" },
  { typeName: "app:YttergrenseSokkel", kind: "yttergrense" },
  // Nordsjø-grensene mot Storbritannia og Danmark ligger her, ikke i sokkel-laget.
  { typeName: "app:AvtaltAvgrensningslinje", kind: "avtalt" },
];

const COUNTRY: Record<string, string> = {
  GB: "Storbritannia",
  UK: "Storbritannia",
  DK: "Danmark",
  SE: "Sverige",
  RU: "Russland",
  IS: "Island",
  FO: "Færøyene",
  GL: "Grønland",
  FI: "Finland",
  DE: "Tyskland",
  NL: "Nederland",
};

const NAME_LABELS: [string, string][] = [
  ["storbritannia", "Storbritannia"],
  ["danmark", "Danmark"],
  ["sverige", "Sverige"],
  ["russland", "Russland"],
  ["færøyene", "Færøyene"],
  ["grønland", "Grønland"],
  ["island", "Island"],
];

/** Under ca. 200 KB etter forenkling. */
const MAX_BYTES = 200 * 1024;

interface RawLine {
  kind: "avtalt" | "yttergrense";
  name: string;
  label: string;
  lines: [number, number][][];
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "public", "data", "borders.geojson");

function featureUrl(typeName: string): string {
  const url = new URL(WFS);
  url.searchParams.set("service", "WFS");
  url.searchParams.set("version", "2.0.0");
  url.searchParams.set("request", "GetFeature");
  url.searchParams.set("typeNames", typeName);
  url.searchParams.set("srsName", "urn:ogc:def:crs:EPSG::4326");
  url.searchParams.set("namespaces", NAMESPACE);
  return url.toString();
}

function tagValues(xml: string, tag: string): string[] {
  const pattern = new RegExp(`<(?:\\w+:)?${tag}[^>]*>([^<]*)</(?:\\w+:)?${tag}>`, "g");
  return [...xml.matchAll(pattern)].map((match) => match[1].trim());
}

/** EPSG:4326 fra denne WFS-en er breddegrad, lengdegrad. */
function latLonPairs(text: string): [number, number][] {
  const nums = text.trim().split(/\s+/).map(Number);
  const points: [number, number][] = [];
  for (let index = 0; index + 1 < nums.length; index += 2) {
    const lat = nums[index];
    const lon = nums[index + 1];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    points.push([lon, lat]);
  }
  return points;
}

function linesIn(member: string): [number, number][][] {
  const lists = [...member.matchAll(/<(?:\w+:)?posList[^>]*>([^<]+)<\/(?:\w+:)?posList>/g)];
  if (lists.length > 0) {
    return lists.map((match) => latLonPairs(match[1])).filter((line) => line.length >= 2);
  }
  const singles = [...member.matchAll(/<(?:\w+:)?pos[^>]*>([^<]+)<\/(?:\w+:)?pos>/g)];
  const line = singles.flatMap((match) => latLonPairs(match[1]));
  return line.length >= 2 ? [line] : [];
}

function party(raw: string): string {
  const text = raw.trim().replace(/[."]+$/g, "");
  const paren = text.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (paren && /færøy|grønland/i.test(paren[2])) {
    return /færøy/i.test(paren[2]) ? "Færøyene" : "Grønland";
  }
  const bare = (paren ? paren[1] : text).replace(/\s+i\s+.*/i, "").trim();
  const known = NAME_LABELS.find(([needle]) => bare.toLocaleLowerCase("nb") === needle);
  return known ? known[1] : bare;
}

/** Nabolandet i navnet, f.eks. «Norge-Storbritannia» eller «Norge (Jan Mayen)-Island». */
function labelFromName(name: string): string {
  const dashed = name.match(/Norge(?:\s*\([^)]*\))?\s*[-–]\s*(.+)$/i);
  if (dashed) return party(dashed[1]);
  const list = name.match(/Norge,\s*(.+)$/i);
  if (!list) return "";
  const parties = list[1]
    .split(/\s+og\s+/i)
    .map((part) => party(part))
    .filter((part) => part && part.toLocaleLowerCase("nb") !== "norge");
  return [...new Set(parties)].join(" og ");
}

function neighborLabel(member: string, name: string): string {
  const fromName = labelFromName(name);
  if (fromName) return fromName;
  const codes = tagValues(member, "land").filter((code) => code && code !== "NO");
  return [...new Set(codes.map((code) => COUNTRY[code] ?? code))].join(" og ");
}

function onShelf(lines: [number, number][][]): boolean {
  return lines.some((line) => line.some((point) => point[1] >= 50));
}

async function fetchLayer(typeName: string, kind: RawLine["kind"]): Promise<RawLine[]> {
  const response = await fetch(featureUrl(typeName));
  if (!response.ok) throw new Error(`${typeName} svarte ${response.status}.`);
  const xml = await response.text();
  if (xml.includes("ExceptionReport")) {
    throw new Error(`${typeName} returnerte en feil.`);
  }
  const members = xml.split(/<wfs:member>/).slice(1);
  const lines: RawLine[] = [];
  for (const member of members) {
    const geometry = linesIn(member);
    if (!onShelf(geometry)) continue;
    const name = (tagValues(member, "virkeområdenavn")[0] ?? "").replace(/^"+|"+$/g, "");
    lines.push({
      kind,
      name,
      label: kind === "avtalt" ? neighborLabel(member, name) : "",
      lines: geometry,
    });
  }
  console.log(`${typeName}: ${lines.length} linjer på sokkelen.`);
  return lines;
}

function perpendicularDistance(
  point: [number, number],
  start: [number, number],
  end: [number, number],
): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(point[0] - start[0], point[1] - start[1]);
  return Math.abs(dy * point[0] - dx * point[1] + end[0] * start[1] - end[1] * start[0]) / length;
}

function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length <= 2) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!next) break;
    const [start, end] = next;
    let max = 0;
    let index = start;
    for (let cursor = start + 1; cursor < end; cursor += 1) {
      const distance = perpendicularDistance(points[cursor], points[start], points[end]);
      if (distance > max) {
        max = distance;
        index = cursor;
      }
    }
    if (max > tolerance) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  const result: [number, number][] = [];
  for (let index = 0; index < points.length; index += 1) {
    if (keep[index]) result.push(points[index]);
  }
  return result;
}

function roundPoint(point: [number, number]): [number, number] {
  return [Math.round(point[0] * 1e4) / 1e4, Math.round(point[1] * 1e4) / 1e4];
}

function toCollection(raw: RawLine[], tolerance: number) {
  const features = raw.flatMap((item) => {
    const lines = item.lines
      .map((line) => simplify(line, tolerance).map(roundPoint))
      .filter((line) => line.length >= 2);
    if (lines.length === 0) return [];
    const geometry =
      lines.length === 1
        ? { type: "LineString" as const, coordinates: lines[0] }
        : { type: "MultiLineString" as const, coordinates: lines };
    return [
      {
        type: "Feature" as const,
        properties: { label: item.label, kind: item.kind, name: item.name },
        geometry,
      },
    ];
  });
  return { type: "FeatureCollection" as const, features };
}

async function main(): Promise<void> {
  const raw = (await Promise.all(LAYERS.map((layer) => fetchLayer(layer.typeName, layer.kind)))).flat();
  if (raw.length === 0) throw new Error("Ingen grenselinjer.");

  let tolerance = 0.004;
  let collection = toCollection(raw, tolerance);
  let text = JSON.stringify(collection);
  while (Buffer.byteLength(text) > MAX_BYTES && tolerance < 0.25) {
    tolerance = Math.round(tolerance * 1.45 * 1000) / 1000;
    collection = toCollection(raw, tolerance);
    text = JSON.stringify(collection);
  }

  const bytes = Buffer.byteLength(text);
  if (bytes > MAX_BYTES) {
    throw new Error(`Filen er ${bytes} byte, over grensen på ${MAX_BYTES}.`);
  }

  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, text, "utf8");
  const labels = [...new Set(collection.features.map((feature) => feature.properties.label).filter(Boolean))];
  console.log(
    `${collection.features.length} linjer, toleranse ${tolerance}°, ${bytes} byte. Etiketter: ${labels.join(", ")}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
