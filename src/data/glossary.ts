import source from "./ordliste.md?raw";
import { meaningOf as findMeaning, parseGlossary } from "../lib/glossary";

export const GLOSSARY = parseGlossary(source);

export function meaningOf(term: string): string | null {
  return findMeaning(GLOSSARY, term);
}
