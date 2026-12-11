import { formatNumber, formatPercent, formatShortDate, formatWholePercent } from "../lib/format";
import { monthName } from "../lib/production";
import { explorationCounts, type Well } from "../lib/wells";

export type MethodAnchor = "tall-bronner" | "tall-funn" | "tall-produksjon";

export interface ProductionNote {
  lastCompleteYear: number;
  ytdYear: number | null;
  throughMonth: number | null;
  reservesAsOf: string;
}

export function MethodLink({
  anchor,
  onOpen,
}: {
  anchor: MethodAnchor;
  onOpen: (anchor: MethodAnchor) => void;
}) {
  return (
    <p className="text-sm">
      <a
        href={`#${anchor}`}
        className="font-medium text-fjord underline-offset-2 hover:underline"
        onClick={(event) => {
          event.preventDefault();
          onOpen(anchor);
        }}
      >
        Slik er tallene regnet
      </a>
    </p>
  );
}

export function MethodNotes({
  wells,
  reservesAsOf,
  production,
  discoveryCount,
  developedCount,
  sizes,
}: {
  wells: Well[] | null;
  reservesAsOf: string | null;
  production: ProductionNote | null;
  discoveryCount: number | null;
  developedCount: number | null;
  sizes: { kind: "felt" | "funn" }[] | null;
}) {
  return (
    <div className="space-y-6">
      <section id="tall-bronner" className="scroll-mt-6">
        <h3 className="text-base font-semibold text-ink">Brønner</h3>
        {wells && wells.length > 0 ? (
          <WellNotes wells={wells} />
        ) : (
          <p className="mt-2 text-sm text-muted">Henter forklaringen for brønnene…</p>
        )}
      </section>
      <section id="tall-funn" className="scroll-mt-6">
        <h3 className="text-base font-semibold text-ink">Funn</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
          {wells && discoveryCount != null && developedCount != null && sizes != null && (
            <li>
              Funnbrønner, antall funn, bygget ut og vist på kartet teller ulike ting. Funnbrønner
              er letebrønner som påviste et nytt funn:{" "}
              {formatNumber(explorationCounts(wells).discoveries)}. Flere funn i samme brønn
              teller som én brønn. Antall funn er alle funn registrert hos Sodir, også fra andre
              brønntyper: {formatNumber(discoveryCount)}. Bygget ut er andelen som inngår i et
              felt:{" "}
              {discoveryCount === 0 ? "–" : formatWholePercent(developedCount / discoveryCount)}.{" "}
              {formatNumber(developedCount)} av {formatNumber(discoveryCount)} funn er blitt en del
              av et felt. Vist på kartet er {formatNumber(sizes.length)} (
              {formatNumber(sizes.filter((row) => row.kind === "felt").length)} felt og{" "}
              {formatNumber(sizes.filter((row) => row.kind === "funn").length)} funn som ikke er
              bygget ut). Funn som er bygget ut sammen, vises som ett felt, så feltet telles én
              gang.
            </li>
          )}
          <li>
            Størrelse er opprinnelig utvinnbare ressurser, inkludert det som er produsert. Tallene
            er Sokkeldirektoratets anslag
            {reservesAsOf ? ` per ${formatShortDate(reservesAsOf)}` : ""}.
          </li>
          <li>
            Utbygde funn vises med hele feltets volum, regnet én gang. Flere funn kan inngå i samme
            felt. «Brønnene som fant mest» krediterer hele feltet til brønnen som fant
            hovedfunnet. Ved to hovedfunn brukes det eldste. Mest produsert er samlet netto
            produksjon, og Sleipner-feltene står hver for seg.
          </li>
          <li>
            Funn som ikke er bygget ut, er anslag med usikkerhet, i ressursklasse 4–7. Heltrukken
            kant på kartet er et felt. Stiplet kant er et funn som ikke er bygget ut.
          </li>
          <li>
            Oljeekvivalenter: 1000 Sm³ gass = 1 Sm³ o.e., og 1 tonn NGL = 1,9 Sm³ o.e. Olje og
            kondensat er 1 Sm³ = 1 Sm³ o.e. Gass i figuren er milliarder Sm³, og det tallet er likt
            millioner Sm³ o.e.
          </li>
        </ul>
      </section>
      <section id="tall-produksjon" className="scroll-mt-6">
        <h3 className="text-base font-semibold text-ink">Produksjon</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
          <li>
            Tallene er netto produksjon, altså det som er solgt. Gass som er brent eller brukt på
            feltet, ligger i brutto og er ikke med.
          </li>
          <li>
            Grafene stopper ved siste hele år
            {production ? ` (${production.lastCompleteYear})` : ""}.
            {production?.ytdYear != null && production.throughMonth != null
              ? ` ${production.ytdYear} er bare med som hittil i år, til og med ${monthName(production.throughMonth)}.`
              : " Det ufullstendige året vises for seg som hittil i år."}
          </li>
          <li>
            Produksjonsstart er datoen feltet først fikk statusen «i produksjon». Mangler den
            datoen, brukes 1. januar i første år med netto produksjon. Linjen slutter ved
            nedstengning når dagens status er nedstengt, ellers ved i dag. Var feltet stengt
            og startet igjen, er den perioden et hull i linjen.
          </li>
          <li>
            Sokkeldirektoratet publiserer ikke prognoser for framtidig produksjon per felt.
            Framtiden vises som gjenværende ressurser
            {production?.reservesAsOf ? ` per ${formatShortDate(production.reservesAsOf)}` : ""}.
          </li>
          <li>
            Gass fra Sleipner Vest og Gungne prosesseres og selges via Sleipner Øst, og salgbar
            produksjon er derfor ført der. I «Produsert mot gjenværende» vises de tre feltene
            samlet, fordi tallene bare går opp samlet. Andre grafer viser dem hver for seg.
          </li>
          <li>
            «Hvor mye er dette?» regner sammenligningene fra feltets volum og produksjonen i siste
            hele år. Antall år er volumet delt på all produksjon på norsk sokkel det året. Kubene
            følger av volumet alene.
          </li>
        </ul>
      </section>
    </div>
  );
}

function WellNotes({ wells }: { wells: Well[] }) {
  const counts = explorationCounts(wells);
  const { severalFinds, wellRate, trackRate } = counts;

  return (
    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
      <li>
        En brønn kan ha flere brønnbaner, som sidesteg og gjenåpninger. Appen teller brønner
        (hull). Sodirs offisielle statistikk teller påbegynte brønnbaner med sidesteg, uten
        gjenåpninger, og viser derfor høyere tall enkelte år. Begge tallene vises når du holder
        musen over et år. Med er letebrønnbaner med borestart fra 1966. Brønnbaner som aldri ble
        boret, er holdt utenfor.
      </li>
      <li>
        En funnbrønn er en letebrønn der minst én brønnbane har Funnbrønnbane = YES. Det betyr at
        brønnbanen påviste et nytt funn. En avgrensningsbrønnbane kan inneholde olje uten å telle
        som nytt funn. Funnrate er funnbrønner delt på brønner. For alle letebrønner fra 1966 er den{" "}
        {formatPercent(wellRate)} per brønn, mot {formatPercent(trackRate)} per brønnbane. Raten
        er høyere per brønn fordi sidesteg og gjenåpninger sjelden er nye funn, og de lå i
        nevneren da hver brønnbane ble telt.
      </li>
      <li>
        {formatNumber(severalFinds)} brønner er knyttet til mer enn ett funn, men telles som én
        funnbrønn.
      </li>
      <li>
        Fargen viser hva brønnen fant: innholdet på den første brønnbanen som gjorde et funn. Fant
        brønnen ingenting, brukes hovedbanen. År og operatør er fra da brønnen ble boret. Fargene
        er olje, gass (også kondensat), olje/gass, spor, tørr (tørr eller vann) og ikke rapportert.
      </li>
      <li>
        Navnet vises når brønnen er knyttet til et funn. Prospektnavn på tørre brønner finnes ikke
        i Sodirs data.
      </li>
      <li>
        Samlet per selskap slår sammen navn på samme selskap (samme organisasjonsnummer), under
        siste navn i Sodirs data. Oppkjøpte selskaper står med eget navn, fordi det var de som
        boret brønnene, og har en merknad om hva som skjedde, f.eks. Lundin: fusjonert inn i Aker
        BP 2022. Bryteren over topp 10 velger navnet på boretidspunktet eller Samlet per selskap.
        Begge teller brønner, med operatøren fra da brønnen ble boret. Brønnkortet viser alltid
        navnet fra boretidspunktet, og merknaden når selskapet er slått sammen eller kjøpt opp.
      </li>
    </ul>
  );
}
