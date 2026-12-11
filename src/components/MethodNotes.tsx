import { formatNumber, formatPercent, formatShortDate } from "../lib/format";
import { monthName } from "../lib/production";
import type { Well } from "../lib/wells";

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
  sizeCount,
}: {
  wells: Well[] | null;
  reservesAsOf: string | null;
  production: ProductionNote | null;
  discoveryCount: number | null;
  sizeCount: number | null;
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
          {wells && discoveryCount != null && sizeCount != null && (
            <li>
              Funnbrønner, antall funn og kjent størrelse teller ulike ting. Funnbrønner er
              letebrønner som påviste et nytt funn:{" "}
              {formatNumber(wells.filter((well) => well.discovery).length)}. Flere funn i samme
              brønn teller som én brønn. Antall funn er alle funn registrert hos Sodir, også funn
              påvist av utvinningsbrønner: {formatNumber(discoveryCount)}. Med kjent størrelse er{" "}
              {formatNumber(sizeCount)}: hvert felt én gang, pluss funn som ikke er bygget ut og har
              eget anslag.
            </li>
          )}
          <li>
            Størrelse er opprinnelig utvinnbare ressurser, inkludert det som er produsert. Tallene
            er Sokkeldirektoratets anslag
            {reservesAsOf ? ` per ${formatShortDate(reservesAsOf)}` : ""}.
          </li>
          <li>
            Utbygde funn vises med hele feltets volum, regnet én gang. Flere funn kan inngå i samme
            felt. Oseberg har 13.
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
            nedstengning når dagens status er nedstengt, ellers ved i dag.
          </li>
          <li>
            Sokkeldirektoratet publiserer ikke prognoser for framtidig produksjon per felt.
            Framtiden vises som gjenværende ressurser
            {production?.reservesAsOf ? ` per ${formatShortDate(production.reservesAsOf)}` : ""}.
          </li>
        </ul>
      </section>
    </div>
  );
}

function WellNotes({ wells }: { wells: Well[] }) {
  const wellbores = wells.reduce((sum, well) => sum + well.tracks.length, 0);
  const discoveries = wells.filter((well) => well.discovery).length;
  const discoveryTracks = wells.reduce(
    (sum, well) => sum + well.tracks.filter((track) => track.discovery).length,
    0,
  );
  const severalFinds = wells.filter(
    (well) => well.tracks.filter((track) => track.discovery).length > 1,
  ).length;
  const wellRate = discoveries / wells.length;
  const trackRate = wellbores === 0 ? 0 : discoveryTracks / wellbores;

  return (
    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
      <li>
        En brønn kan ha flere brønnbaner, som sidesteg og gjenåpninger. Appen teller brønner. Med
        er letebrønnbaner med borestart fra 1966. Brønnbaner som aldri ble boret, er holdt utenfor.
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
        Samme organisasjonsnummer i Brønnøysund regnes som samme selskap, også når navnet ble
        byttet i en fusjon. Norsk Hydro Produksjon og Saga Petroleum er ikke slått inn i Equinor,
        fordi de var andre selskaper, selv om virksomheten i dag ligger i Equinor-konsernet.
        Bryteren over topp 10 velger om grafen og «Mest aktive operatør» bruker navnet på
        boretidspunktet eller dagens selskap. Begge teller brønner, med operatøren fra da brønnen
        ble boret. Brønnkortet viser alltid det navnet, og dagens selskap i parentes når det er et
        annet.
      </li>
    </ul>
  );
}
