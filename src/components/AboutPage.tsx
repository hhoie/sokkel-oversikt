import { useEffect, useMemo, useState } from "react";
import { GLOSSARY } from "../data/glossary";
import { fillGlossary, filterGlossary } from "../lib/glossary";
import { useGlossaryFacts } from "../lib/glossary-facts";
import { formatUpdated } from "../lib/format";
import type { Well } from "../lib/wells";
import { MethodNotes, type ProductionNote } from "./MethodNotes";

interface AboutPageProps {
  wells: Well[] | null;
  reservesAsOf: string | null;
  production: ProductionNote | null;
  discoveryCount: number | null;
  developedCount: number | null;
  sizes: { kind: "felt" | "funn" }[] | null;
  updatedAt: string | null;
  jump: { id: string; n: number } | null;
}

export function AboutPage({
  wells,
  reservesAsOf,
  production,
  discoveryCount,
  developedCount,
  sizes,
  updatedAt,
  jump,
}: AboutPageProps) {
  const [query, setQuery] = useState("");
  const facts = useGlossaryFacts();
  const sections = useMemo(() => filterGlossary(GLOSSARY, query), [query]);
  const hits = sections.reduce((sum, section) => sum + section.entries.length, 0);
  const searching = query.trim().length > 0;

  useEffect(() => {
    if (jump) {
      document.getElementById(jump.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    window.scrollTo({ top: 0 });
  }, [jump]);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-6 sm:px-6">
      <section>
        <h2 className="text-xl font-semibold text-ink">Om appen</h2>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
          <p>
            Appen viser letebrønner, funn og produksjon på norsk sokkel siden 1966: hvor det er
            boret, hva brønnene fant, hvor store funnene er, og hva som er hentet opp. Den er laget
            for folk som vil ha oversikt uten å kjenne bransjen. Tallene er åpne data fra
            Sokkeldirektoratet (NLOD) og oppdateres hver natt. Grenselinjene i kartet er
            Kartverket (CC BY 3.0).
          </p>
          {updatedAt && (
            <p>
              Sist oppdatert:{" "}
              <span className="font-medium text-ink">{formatUpdated(updatedAt)}</span>
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-ink">Slik er tallene regnet</h2>
        <div className="mt-3">
          <MethodNotes
            wells={wells}
            reservesAsOf={reservesAsOf}
            production={production}
            discoveryCount={discoveryCount}
            developedCount={developedCount}
            sizes={sizes}
          />
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-ink">Ordliste</h2>
        <label className="mt-3 block">
          <span className="sr-only">Søk i ordlisten</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Søk etter ord eller forklaring"
            aria-label="Søk i ordlisten"
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          />
        </label>
        {searching && (
          <p className="mt-2 text-sm text-muted" aria-live="polite">
            {hits === 0 ? `Ingen ord treffer «${query.trim()}».` : `${hits} ord`}
          </p>
        )}
        <div className="mt-4 space-y-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h3 className="text-base font-semibold text-ink">{section.title}</h3>
              {!searching &&
                section.intro.map((paragraph) => (
                  <p key={paragraph} className="mt-2 text-sm leading-relaxed text-muted">
                    {fillGlossary(paragraph, facts)}
                  </p>
                ))}
              <div className="mt-3 max-w-full overflow-hidden rounded-2xl border border-line bg-white">
                <table className="w-full table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-line text-left">
                      <th className="w-[38%] px-3 py-2 text-xs font-medium text-muted">
                        {section.columns[0]}
                      </th>
                      <th className="px-3 py-2 text-xs font-medium text-muted">
                        {section.columns[1]}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.entries.map((entry) => (
                      <tr key={entry.term} className="border-b border-line/80 last:border-0">
                        <th
                          scope="row"
                          className="px-3 py-2 text-left align-top font-medium text-ink [overflow-wrap:anywhere]"
                        >
                          {entry.term}
                        </th>
                        <td className="px-3 py-2 align-top leading-relaxed text-muted [overflow-wrap:anywhere]">
                          {fillGlossary(entry.meaning, facts)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
