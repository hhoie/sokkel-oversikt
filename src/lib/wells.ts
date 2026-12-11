import type { Wellbore } from "../types";

/** En brønn, samlet fra brønnbanene som har samme wlbWell. */
export interface Well {
  name: string;
  tracks: Wellbore[];
  /** Hovedbanen. År, operatør og kartpunkt kommer herfra. */
  representative: Wellbore;
  /** Funnbanen som gir farge. Uten funn er den den representative banen. */
  colorSource: Wellbore;
  year: number;
  operator: string;
  area: string;
  /** Innholdet fargen følger. */
  content: string | null;
  /** Minst én brønnbane har wlbDiscoveryWellbore = YES. */
  discovery: boolean;
  discoveryName: string | null;
  lng: number | null;
  lat: number | null;
}

function byAge(a: Wellbore, b: Wellbore): number {
  return a.year - b.year || a.name.localeCompare(b.name, "nb") || a.id - b.id;
}

function earliest(tracks: Wellbore[]): Wellbore {
  return tracks.reduce((best, track) => (byAge(track, best) < 0 ? track : best));
}

/** Initial-banen, også når den heter S. Tidligste hvis det er to. Ellers tidligste bane. */
export function representativeTrack(tracks: Wellbore[]): Wellbore {
  const initials = tracks.filter((track) => track.track === "initial");
  return earliest(initials.length > 0 ? initials : tracks);
}

/** Tidligste bane med funn. Uten funn brukes den representative banen. */
export function colorTrack(tracks: Wellbore[], representative: Wellbore): Wellbore {
  const finds = tracks.filter((track) => track.discovery);
  return finds.length > 0 ? earliest(finds) : representative;
}

export function trackLabel(track: string): string {
  switch (track) {
    case "initial":
      return "Hovedbane";
    case "sidetrack":
      return "Sidesteg";
    case "re-entry":
      return "Gjenåpning";
    default:
      return "Brønnbane";
  }
}

export function groupWells(wellbores: Wellbore[]): Well[] {
  const groups = new Map<string, Wellbore[]>();
  for (const wellbore of wellbores) {
    const key = wellbore.well?.trim() || wellbore.name;
    const list = groups.get(key);
    if (list) list.push(wellbore);
    else groups.set(key, [wellbore]);
  }

  const wells: Well[] = [];
  for (const [name, tracks] of groups) {
    tracks.sort(byAge);
    const representative = representativeTrack(tracks);
    const colorSource = colorTrack(tracks, representative);
    wells.push({
      name,
      tracks,
      representative,
      colorSource,
      year: representative.year,
      operator: representative.operator,
      area: representative.area,
      content: colorSource.content,
      discovery: tracks.some((track) => track.discovery),
      discoveryName: colorSource.discoveryName,
      lng: representative.lng,
      lat: representative.lat,
    });
  }
  return wells;
}

/**
 * Påbegynte brønnbaner per år, slik Sodir teller:
 * hovedbane og sidesteg med borestart det året. Gjenåpninger er ikke med.
 */
export function startedTracksByYear(wells: Well[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const well of wells) {
    for (const track of well.tracks) {
      if (track.track !== "initial" && track.track !== "sidetrack") continue;
      counts.set(track.year, (counts.get(track.year) ?? 0) + 1);
    }
  }
  return counts;
}

/** Samme telling som nøkkeltallene for letebrønner, funnbrønner og funnrate. */
export function explorationCounts(wells: Well[]) {
  const wellbores = wells.reduce((sum, well) => sum + well.tracks.length, 0);
  const discoveries = wells.filter((well) => well.discovery).length;
  const discoveryTracks = wells.reduce(
    (sum, well) => sum + well.tracks.filter((track) => track.discovery).length,
    0,
  );
  const severalFinds = wells.filter(
    (well) => well.tracks.filter((track) => track.discovery).length > 1,
  ).length;
  return {
    wells: wells.length,
    wellbores,
    discoveries,
    discoveryTracks,
    severalFinds,
    wellRate: wells.length === 0 ? 0 : discoveries / wells.length,
    trackRate: wellbores === 0 ? 0 : discoveryTracks / wellbores,
  };
}
