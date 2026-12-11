export interface GlossaryEntry {
  term: string;
  meaning: string;
}

export interface GlossarySection {
  title: string;
  intro: string[];
  columns: [string, string];
  entries: GlossaryEntry[];
}

/** Leser ordliste.md. Tittel og byline foran første tema tas ikke med. */
export function parseGlossary(source: string): GlossarySection[] {
  const sections: GlossarySection[] = [];
  let title = "";
  let intro: string[] = [];
  let paragraph: string[] = [];
  let columns: [string, string] | null = null;
  let entries: GlossaryEntry[] = [];
  let started = false;

  function flushParagraph() {
    const text = paragraph.join(" ").replace(/\s+/g, " ").trim();
    paragraph = [];
    if (text) intro.push(text);
  }

  function flushSection() {
    flushParagraph();
    if (started && columns && entries.length > 0) {
      sections.push({ title, intro, columns, entries });
    }
    intro = [];
    columns = null;
    entries = [];
  }

  for (const raw of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      flushSection();
      started = true;
      title = line.slice(3).trim();
      continue;
    }
    if (!started || line.startsWith("# ")) continue;
    if (line.startsWith("|")) {
      flushParagraph();
      const cells = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      if (cells.length < 2 || cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;
      if (!columns) columns = [cells[0], cells[1]];
      else entries.push({ term: cells[0], meaning: cells[1] });
      continue;
    }
    if (!line) {
      flushParagraph();
      continue;
    }
    paragraph.push(line);
  }
  flushSection();
  return sections;
}

export interface GlossaryFacts {
  /** Settes inn etter «brønner (hull)». Tom streng før dataene er lastet. */
  wellCounts: string;
  /** Settes inn etter funnrate-setningen. Tom streng før dataene er lastet. */
  rates: string;
}

/** Setter inn tall fra de samme tellingene som nøkkeltallene. Uten tall fjernes plassholderne. */
export function fillGlossary(text: string, facts: GlossaryFacts | null): string {
  return text
    .replaceAll("{wellCounts}", facts?.wellCounts ?? "")
    .replaceAll("{rates}", facts?.rates ?? "");
}

export function meaningOf(sections: GlossarySection[], term: string): string | null {
  const key = term.trim().toLocaleLowerCase("nb");
  for (const section of sections) {
    const hit = section.entries.find((entry) => entry.term.toLocaleLowerCase("nb") === key);
    if (hit) return hit.meaning;
  }
  return null;
}

/** Tomt søk gir hele ordlisten. Ellers ord der ordet, forklaringen eller temaet treffer. */
export function filterGlossary(sections: GlossarySection[], query: string): GlossarySection[] {
  const needle = query.trim().toLocaleLowerCase("nb");
  if (!needle) return sections;
  return sections.flatMap((section) => {
    if (section.title.toLocaleLowerCase("nb").includes(needle)) return [section];
    const entries = section.entries.filter(
      (entry) =>
        entry.term.toLocaleLowerCase("nb").includes(needle) ||
        entry.meaning.toLocaleLowerCase("nb").includes(needle),
    );
    return entries.length > 0 ? [{ ...section, entries }] : [];
  });
}
