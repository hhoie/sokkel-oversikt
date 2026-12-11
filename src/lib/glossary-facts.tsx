import { createContext, useContext, type ReactNode } from "react";
import type { GlossaryFacts } from "./glossary";

const GlossaryFactsContext = createContext<GlossaryFacts | null>(null);

export function GlossaryFactsProvider({
  facts,
  children,
}: {
  facts: GlossaryFacts | null;
  children: ReactNode;
}) {
  return <GlossaryFactsContext.Provider value={facts}>{children}</GlossaryFactsContext.Provider>;
}

export function useGlossaryFacts(): GlossaryFacts | null {
  return useContext(GlossaryFactsContext);
}
