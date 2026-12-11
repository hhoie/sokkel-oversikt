/**
 * Navneendringer i samme selskap, fra wlbDrillingOperator til visningsnavn.
 *
 * Samme organisasjonsnummer i Brønnøysund er samme selskap, også når navnet
 * ble byttet i en fusjon. Fusjoner mellom ulike organisasjonsnumre er ikke med.
 * Rådataene i wellbores.json endres ikke.
 * "(old)" er Sokkeldirektoratets merking av et tidligere navn.
 */
export const OPERATOR_GROUPS: Record<string, string> = {
  // Equinor ASA, org.nr. 923609016
  "Den norske stats oljeselskap a.s": "Equinor",
  "Statoil ASA (old)": "Equinor",
  "StatoilHydro ASA": "Equinor",

  // Equinor Energy AS, org.nr. 990888213
  "Norsk Hydro Petroleum AS": "Equinor",
  "StatoilHydro Petroleum AS": "Equinor",
  "Statoil Petroleum AS": "Equinor",
  "Equinor Energy AS": "Equinor",

  // Vår Energi ASA, org.nr. 919160675
  "Norsk Agip AS": "Vår Energi",
  "Eni Norge AS": "Vår Energi",
  "Vår Energi AS": "Vår Energi",
  "Vår Energi ASA": "Vår Energi",

  // ExxonMobil Exploration and Production Norway AS, org.nr. 914048990
  "Esso Exploration and Production Norway A/S": "ExxonMobil",
  "ExxonMobil Exploration and Production Norway AS": "ExxonMobil",

  // Lundin Energy Norway AS, org.nr. 986209409. Senere fusjonert inn i Aker BP, et annet selskap.
  "Lundin Norway AS": "Lundin Energy",
  "Lundin Energy Norway AS": "Lundin Energy",

  // Org.nr. 983426417, slettet 2024. Navnet skiller selskapet fra Vår Energi ASA.
  "GDF SUEZ E&P Norge AS": "Neptune Energy (nå Vår Energi Norge)",
  "ENGIE E&P Norge AS": "Neptune Energy (nå Vår Energi Norge)",
  "Neptune Energy Norge AS": "Neptune Energy (nå Vår Energi Norge)",
  "Vår Energi Norge AS": "Neptune Energy (nå Vår Energi Norge)",

  // Harbour Energy Norge AS, org.nr. 985224323. Revus Energy ASA er bekreftet her.
  "Revus Energy ASA": "Harbour Energy",
  "Wintershall Norge ASA": "Harbour Energy",
  "Wintershall Norge AS": "Harbour Energy",
  "Wintershall Dea Norge AS": "Harbour Energy",
  "Harbour Energy Norge AS": "Harbour Energy",

  // Aker BP ASA, org.nr. 989795848
  "Det norske oljeselskap ASA": "Aker BP",
  "Aker BP ASA": "Aker BP",

  // TotalEnergies EP Norge AS, org.nr. 927066440
  "Elf Petroleum Norge AS": "TotalEnergies",
  "Total E&P Norge AS": "TotalEnergies",

  // Repsol Norge AS, org.nr. 993787787
  "Repsol Exploration Norge AS": "Repsol",
  "Repsol Norge AS": "Repsol",
};

/** Samlet per selskap, eller det opprinnelige navnet når selskapet ikke er mappet. */
export function operatorGroup(name: string): string {
  return OPERATOR_GROUPS[name] ?? name;
}

/** Uten selskapsform, slik at «Aker BP ASA» og «Aker BP» er samme navn. */
function withoutCompanyForm(name: string): string {
  return name
    .replace(/\b(?:ASA|AS)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Konsernnavn til parentes i brønnkortet.
 * Tomt når navnet allerede står i operatørnavnet, sett bort fra AS, ASA og store bokstaver.
 */
export function operatorGroupNote(operator: string): string | null {
  const group = operatorGroup(operator);
  const groupText = withoutCompanyForm(group);
  const operatorText = withoutCompanyForm(operator);
  if (!groupText || operatorText.includes(groupText)) return null;
  return group;
}

export type OperatorNaming = "current" | "historical";

export function operatorName(original: string, naming: OperatorNaming): string {
  return naming === "current" ? operatorGroup(original) : original;
}
