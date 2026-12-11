import type { Wellbore } from "../types";
import type { Well } from "./wells";

const FACTPAGE = "https://factpages.sodir.no/licence/pageview/all";

export interface LicenceLink {
  label: string;
  href: string;
}

/** «065» og «038 D» vises som PL 065 og PL 038 D. */
export function licenceLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  const rest = code.trim().replace(/\s+/g, " ").replace(/^pl\s+/i, "");
  if (!rest) return null;
  return `PL ${rest}`;
}

export function licenceHref(id: number | null | undefined): string | null {
  if (id == null || !Number.isFinite(id)) return null;
  return `${FACTPAGE}/${id}`;
}

export function licenceLink(track: {
  licence: string | null;
  licenceId: number | null;
}): LicenceLink | null {
  const label = licenceLabel(track.licence);
  const href = licenceHref(track.licenceId);
  if (!label || !href) return null;
  return { label, href };
}

function sameLicence(
  left: { licence: string | null; licenceId: number | null },
  right: { licence: string | null; licenceId: number | null },
): boolean {
  if (left.licenceId != null && right.licenceId != null) return left.licenceId === right.licenceId;
  return licenceLabel(left.licence) === licenceLabel(right.licence);
}

/** Tillatelsen til hovedbanen. */
export function cardLicence(well: Well): LicenceLink | null {
  return licenceLink(well.representative);
}

/** Tillatelse på en bane bare når den skiller seg fra hovedbanen. */
export function extraTrackLicence(track: Wellbore, main: Wellbore): LicenceLink | null {
  if (sameLicence(track, main)) return null;
  return licenceLink(track);
}
