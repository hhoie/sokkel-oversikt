import assert from "node:assert/strict";
import test from "node:test";
import { companyHistory, operatorAside } from "./company-history.ts";

test("bekreftede merknader treffer rånavn og gruppenavn", () => {
  assert.equal(companyHistory("Saga Petroleum ASA")?.note, "kjøpt av Norsk Hydro 1999");
  assert.equal(companyHistory("Saga Petroleum ASA")?.gone, true);

  assert.equal(companyHistory("Lundin Energy")?.note, "fusjonert inn i Aker BP 2022");
  assert.equal(companyHistory("Lundin Norway AS")?.note, "fusjonert inn i Aker BP 2022");
  assert.equal(companyHistory("Lundin Energy Norway AS")?.gone, true);

  assert.equal(
    companyHistory("Amoco Norway Oil Company")?.note,
    "fusjonert inn i BP Amoco Norge 1999",
  );
  assert.equal(companyHistory("Amoco Norway Oil Company")?.gone, true);

  assert.equal(companyHistory("Neptune Energy Norge AS")?.note, "fusjonert inn i Vår Energi 2024");
  assert.equal(
    companyHistory("Neptune Energy (nå Vår Energi Norge)")?.note,
    "fusjonert inn i Vår Energi 2024",
  );
  assert.equal(companyHistory("GDF SUEZ E&P Norge AS")?.gone, true);
  assert.equal(companyHistory("Vår Energi Norge AS")?.gone, true);

  assert.equal(
    companyHistory("Talisman Energy Norge AS")?.note,
    "virksomheten overtatt av Repsol 2015",
  );
  assert.equal(companyHistory("Conoco Norway Inc.")?.note, "selskapet finnes ikke lenger");
  assert.equal(companyHistory("Conoco Norway Inc.")?.gone, true);

  assert.equal(
    companyHistory("Phillips Petroleum Company Norway")?.note,
    "heter i dag ConocoPhillips Norge",
  );
  assert.equal(companyHistory("Phillips Petroleum Company Norway")?.gone, false);

  assert.equal(
    companyHistory("Norsk Hydro Produksjon AS")?.note,
    "olje og gass overført til StatoilHydro (nå Equinor) 2007",
  );
  assert.equal(companyHistory("Norsk Hydro Produksjon AS")?.gone, false);
});

test("selskaper uten bekreftet merknad står tomme", () => {
  assert.equal(companyHistory("BP Norway Limited U.A."), null);
  assert.equal(companyHistory("Mobil Exploration Norway INC"), null);
  assert.equal(companyHistory("BP Amoco Norge AS"), null);
  assert.equal(companyHistory("Norske Conoco A/S"), null);
  assert.equal(companyHistory("Phillips Petroleum Norsk AS"), null);
  assert.equal(companyHistory("Norsk Hydro Petroleum AS"), null);
  assert.equal(companyHistory("Equinor Energy AS"), null);
});

test("brønnkortet viser merknaden etter navnet, og samlet navn med samme ord", () => {
  assert.equal(operatorAside("Lundin Norway AS", "Lundin Energy"), "fusjonert inn i Aker BP 2022");
  assert.equal(operatorAside("Statoil Petroleum AS", "Equinor"), "samlet per selskap: Equinor");
  assert.equal(
    operatorAside("Neptune Energy Norge AS", "Neptune Energy (nå Vår Energi Norge)"),
    "fusjonert inn i Vår Energi 2024",
  );
  assert.equal(operatorAside("BP Norway Limited U.A.", null), null);
});
