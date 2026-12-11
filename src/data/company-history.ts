import { operatorGroup } from "./operator-groups";

/**
 * Kort merknad om et selskap som er kjøpt, fusjonert, har skiftet navn
 * eller ikke finnes lenger.
 *
 * `gone` er sant når selskapet ikke finnes lenger. Da er stolpen lysere.
 * Phillips og Norsk Hydro Produksjon finnes fortsatt, og beholder fargen.
 * BP Norway Limited U.A. og Mobil Exploration Norway INC har ingen merknad.
 */
export interface CompanyHistory {
  note: string;
  gone: boolean;
}

const BY_NAME = new Map<string, CompanyHistory>();

function add(names: readonly string[], note: string, gone: boolean) {
  const history = { note, gone };
  for (const name of names) {
    BY_NAME.set(name, history);
    BY_NAME.set(operatorGroup(name), history);
  }
}

// Kjøpt av Norsk Hydro i 1999.
// https://ec.europa.eu/competition/mergers/cases/decisions/m1573_en.pdf
add(["Saga Petroleum ASA"], "kjøpt av Norsk Hydro 1999", true);

// Fusjonert inn i Aker BP i 2022. Gjelder også gruppenavnet Lundin Energy.
// https://akerbp.com/en/borsmelding/merger-with-wholly-owned-subsidiary-completed-4/
add(
  ["Lundin Energy", "Lundin Norway AS", "Lundin Energy Norway AS"],
  "fusjonert inn i Aker BP 2022",
  true,
);

// Fusjonert inn i BP Amoco Norge i 1999.
// https://www.domstol.no/globalassets/upload/hret/avgjorelser/2006/mai/hr-2006-00792-a.pdf
add(["Amoco Norway Oil Company"], "fusjonert inn i BP Amoco Norge 1999", true);

// Fusjonert inn i Vår Energi i 2024. Gruppenavnet kommer fra operatorGroup.
// https://news.cision.com/var-energi-asa/r/var-energi-asa--completion-of-intra-group-merger-with-var-energi-norge-as,c3997594
add(
  [
    "Neptune Energy Norge AS",
    "GDF SUEZ E&P Norge AS",
    "ENGIE E&P Norge AS",
    "Vår Energi Norge AS",
  ],
  "fusjonert inn i Vår Energi 2024",
  true,
);

// Virksomheten overtatt av Repsol i 2015.
// https://www.sec.gov/Archives/edgar/data/201283/000110465915078643/a15-22622_1ex99d2.htm
add(["Talisman Energy Norge AS"], "virksomheten overtatt av Repsol 2015", true);

// Slettet i Enhetsregisteret 1. oktober 2003.
// https://data.brreg.no/enhetsregisteret/api/enheter/934527410
add(["Conoco Norway Inc."], "selskapet finnes ikke lenger", true);

// Samme foretak heter i dag ConocoPhillips Norge, og er ikke slettet.
// https://data.brreg.no/enhetsregisteret/api/enheter/948138646
add(["Phillips Petroleum Company Norway"], "heter i dag ConocoPhillips Norge", false);

// Olje og gass ble skilt ut og overført til det fusjonerte selskapet, som fikk
// navnet StatoilHydro 1. oktober 2007. Foretaket finnes fortsatt.
// https://www.hydro.com/globalassets/06-investors/reports-and-presentations/capital-markets-day/statoils-form-f-4-registration-statement-us-prospectus.pdf
// https://www.hydro.com/en/global/media/news/2007/statoilhydro-merger-completed/
add(
  ["Norsk Hydro Produksjon AS"],
  "olje og gass overført til StatoilHydro (nå Equinor) 2007",
  false,
);

/** Merknad for navnet i grafen, eller for rånavnet via samme organisasjonsnummer. */
export function companyHistory(name: string): CompanyHistory | null {
  return BY_NAME.get(name) ?? BY_NAME.get(operatorGroup(name)) ?? null;
}

/**
 * Tekst i parentes etter operatørnavnet i brønnkortet.
 * Merknaden er forklaringen. Gruppenavnet vises bare når det ikke finnes en merknad.
 */
export function operatorAside(operator: string, groupNote: string | null): string | null {
  const note = companyHistory(operator)?.note;
  if (note) return note;
  if (groupNote) return `samlet per selskap: ${groupNote}`;
  return null;
}
