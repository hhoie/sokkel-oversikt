import { resultLabel, resultOf } from "./results";

/**
 * Kjent navn i wlbDiscovery.
 *
 * Strengen er enten bare en brønnbetegnelse ("30/6-9", "30/8-7 S"),
 * betegnelsen pluss navn ("30/6-1 Oseberg") eller navn i parentes
 * ("36/4-2 (Alpehumle)"). Tekniske suffikser som S, A og EC-2 er ikke navn.
 */

/** Korte ledd i brønnbetegnelsen: S, A, H, AH, EC-2, CD-1. */
const WELL_SUFFIX = /^(?:[A-Z]{1,2}|[A-Z]{1,2}-\d+|\d+[A-Z]?)$/;

function isWellSuffix(text: string): boolean {
  return text.split(/\s+/).every((token) => WELL_SUFFIX.test(token));
}

export function knownName(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  if (!text) return null;

  const parenthesis = text.match(/\(([^)]+)\)\s*$/);
  if (parenthesis) {
    const name = parenthesis[1].trim();
    return name || null;
  }

  const withSerial = text.match(/^(\d{1,4}\/\d{1,2}-[0-9A-Z]+(?:-[0-9A-Z]+)*)(?:\s+(.*))?$/);
  if (withSerial) {
    const tokens = (withSerial[2] ?? "").trim().split(/\s+/).filter(Boolean);
    while (tokens.length > 1 && WELL_SUFFIX.test(tokens[0])) tokens.shift();
    const rest = tokens.join(" ");
    if (!rest || isWellSuffix(rest)) return null;
    return rest;
  }

  const blockOnly = text.match(/^\d{1,4}\/\d{1,2}\s+(.+)$/);
  if (!blockOnly) return null;
  const rest = blockOnly[1].trim();
  if (!rest || isWellSuffix(rest)) return null;
  return rest;
}

/** Etikett på kartet. Bare funnbrønnen får det kjente navnet. */
export function mapLabel(wellName: string, discoveryName: string | null, isDiscoveryWell: boolean): string {
  const name = knownName(discoveryName);
  if (name && isDiscoveryWell) return `${name}\n${wellName}`;
  return wellName;
}

/** Første linje i tooltip. En brønn som ikke selv gjorde funnet, sier hvilket funn den avgrenser. */
export function mapTipTitle(wellName: string, discoveryName: string | null, isDiscoveryWell: boolean): string {
  const name = knownName(discoveryName);
  if (!name) return wellName;
  if (isDiscoveryWell) return name;
  return `Avgrensning av ${name}`;
}

/** Linje over detaljene i brønnkortet. */
export function discoveryHeading(discoveryName: string | null, isDiscoveryWell: boolean): string | null {
  const name = knownName(discoveryName);
  if (!name) return null;
  return isDiscoveryWell ? `Funn: ${name}` : `Avgrensning av funnet ${name}`;
}

/** Raden «Nytt funn» i brønnkortet. */
export function discoveryStatus(discoveryName: string | null, isDiscoveryWell: boolean): string {
  if (isDiscoveryWell) return "Ja";
  const name = knownName(discoveryName);
  return name ? `Nei – avgrensning av ${name}` : "Nei";
}

/**
 * Funnavn på en brønnbane som ga funnet.
 * Tomt når navnet allerede står i brønnens etikett.
 */
export function trackFindName(
  discoveryName: string | null | undefined,
  isDiscoveryTrack: boolean,
  wellLabel: string,
): string | null {
  if (!isDiscoveryTrack) return null;
  const name = knownName(discoveryName);
  if (!name || wellLabel.split("\n").includes(name)) return null;
  return name;
}

const HYDROCARBON = new Set(["olje", "gass", "olje-gass"]);

/**
 * Resultatlinje på en brønnbane.
 * Olje eller gass i en avgrensning av et kjent funn er ikke et tørt «ikke nytt funn».
 */
export function trackResultLine(
  content: string | null,
  discoveryName: string | null | undefined,
  isDiscoveryTrack: boolean,
  wellLabel: string,
): string {
  const label = resultLabel(resultOf(content));
  if (isDiscoveryTrack) {
    const findName = trackFindName(discoveryName, true, wellLabel);
    return findName ? `${label} · Ga funnet · ${findName}` : `${label} · Ga funnet`;
  }
  if (knownName(discoveryName) && HYDROCARBON.has(resultOf(content))) {
    return `${label} i kjent funn`;
  }
  if (resultOf(content) === "torr") return label;
  return `${label} · Ikke nytt funn`;
}
