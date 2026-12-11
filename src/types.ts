/** Én letebrønnbane slik den ligger i public/data/wellbores.json. */
export interface Wellbore {
  id: number;
  name: string;
  /** wlbWell. Brønnen denne brønnbanen tilhører. */
  well: string;
  /** wlbDiskosWellboreType, trimmet: initial, sidetrack eller re-entry. */
  track: string;
  year: number;
  operator: string;
  /** wlbProductionLicence, rå verdi som «065» eller «038 D». */
  licence: string | null;
  /** prlNpdidProductionLicence. Nøkkel til FactPages. */
  licenceId: number | null;
  /** Råverdi fra wlbContent, for eksempel OIL eller DRY. */
  content: string | null;
  /** wlbDiscoveryWellbore = YES: brønnbanen påviste et nytt funn. */
  discovery: boolean;
  /** wlbDiscovery, rå funnnavn, for eksempel "36/4-2 (Alpehumle)". */
  discoveryName: string | null;
  /** dscNpdidDiscovery, nøkkel mot funn-laget. */
  discoveryId: number | null;
  /** wlbMainArea: NORTH SEA, NORWEGIAN SEA eller BARENTS SEA. */
  area: string;
  reentry: boolean;
  lng: number | null;
  lat: number | null;
  url: string;
}

export interface WellFile {
  fetchedAt: string;
  source: "sodir-api" | "factpages-csv";
  count: number;
  wells: Wellbore[];
}

/** Hydrokarbontype på et funn. Uten registrert type er den uten-type. */
export type HydrocarbonGroup = "olje" | "gass" | "olje-gass" | "uten-type";

/** Et funn som bare brukes til å telle «antall funn» og «bygget ut». */
export interface DiscoveryCount {
  id: number;
  year: number;
  area: string;
  hc: HydrocarbonGroup;
  /** fldNpdidField. Satt når funnet inngår i et felt. */
  fieldId: number | null;
}

export interface SizeMember {
  name: string;
  year: number;
}

/**
 * Én størrelse på kart, tidslinje og liste.
 * Et felt er én rad. Et funn som ikke er bygget ut, er én rad.
 */
export interface SizeUnit {
  id: string;
  name: string;
  year: number;
  kind: "felt" | "funn";
  status: string;
  area: string;
  hc: HydrocarbonGroup;
  operator: string;
  /** mill Sm³ */
  oil: number;
  /** mrd Sm³ */
  gas: number;
  /** mill tonn */
  ngl: number;
  /** mill Sm³ */
  condensate: number;
  /** mill Sm³ o.e. */
  oe: number;
  lng: number | null;
  lat: number | null;
  wellName: string;
  fieldName: string | null;
  /** Hovedfunn. Flere når feltet har mer enn ett som ikke er inkludert i et annet funn. */
  mainNames: string[];
  members: SizeMember[];
  url: string;
}

/** Funn som har både felt og eget anslag. Anslaget er ikke med i størrelsene. */
export interface HeldOutDiscovery {
  name: string;
  fieldName: string;
  year: number;
  status: string;
  oe: number;
}

export interface DiscoveryFile {
  fetchedAt: string;
  source: "sodir-api" | "factpages-csv";
  /** Dato for det offisielle anslaget, YYYY-MM-DD. */
  reservesAsOf: string;
  count: number;
  discoveries: DiscoveryCount[];
  sizes: SizeUnit[];
  heldOut: HeldOutDiscovery[];
}

/** producing = i produksjon, shut-down = nedstengt, approved = godkjent for produksjon. */
export type ProductionStatus = "producing" | "shut-down" | "approved";

/** Én periode i feltets statushistorikk fra lag 7101. */
export interface FieldStatusPeriod {
  status: ProductionStatus;
  /** YYYY-MM-DD. Null når kilden mangler dato. */
  from: string | null;
  /** YYYY-MM-DD. Null når perioden fortsatt varer. */
  to: string | null;
}

/** Netto produksjon. Olje, NGL, kondensat og o.e. i mill Sm³. Gass i mrd Sm³. */
export interface ProductionVolume {
  year: number;
  oil: number;
  gas: number;
  ngl: number;
  condensate: number;
  oe: number;
}

export interface FieldProduction {
  id: number;
  name: string;
  status: ProductionStatus;
  /** Samme koder som brønnene: NORTH SEA, NORWEGIAN SEA, BARENTS SEA. */
  area: string;
  operator: string;
  /** Produksjonsstart, YYYY-MM-DD. */
  start: string | null;
  /** Nedstengning, bare når dagens status er nedstengt. */
  shutdown: string | null;
  /** Hele statushistorikken, eldste først. Mangler i eldre filer. */
  statusHistory?: FieldStatusPeriod[];
  /** Opprinnelig utvinnbart, mill Sm³ o.e. Null når 2025-anslaget mangler. */
  recoverableOe: number | null;
  /** Gjenværende, mill Sm³ o.e. */
  remainingOe: number | null;
  /** Hele år med netto produksjon, til og med siste hele år. */
  years: ProductionVolume[];
  /** Ufullstendig år, summert fra måneder. */
  ytd: ProductionVolume | null;
}

export interface ProductionFile {
  fetchedAt: string;
  source: "sodir-api" | "factpages-csv";
  reservesAsOf: string;
  lastCompleteYear: number;
  ytdYear: number | null;
  throughMonth: number | null;
  fields: FieldProduction[];
}
