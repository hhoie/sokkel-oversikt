/**
 * Søketekst uten skille på store og små bokstaver, og uten æ/ø/å.
 * æ skrives ae, ø skrives o og å skrives a, slik at «oseberg» treffer «Oseberg Øst»
 * og «aerfugl» treffer «Ærfugl».
 */
export function foldSearch(value: string): string {
  let folded = "";
  for (const char of value.toLocaleLowerCase("nb")) {
    folded += FOLD[char] ?? char;
  }
  return folded.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
}

const FOLD: Record<string, string> = {
  æ: "ae",
  ø: "o",
  å: "a",
};

export function searchIncludes(haystack: string, needle: string): boolean {
  const foldedNeedle = foldSearch(needle);
  if (!foldedNeedle) return false;
  return foldSearch(haystack).includes(foldedNeedle);
}
