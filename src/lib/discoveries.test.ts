import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDiscoveries,
  fieldDisplayName,
  hydrocarbonGroup,
  normalizeArea,
  type RawDiscovery,
  type RawDiscoveryReserve,
  type RawFieldReserve,
} from "./discoveries.ts";

function discovery(overrides: Partial<RawDiscovery> & Pick<RawDiscovery, "id" | "name" | "year">): RawDiscovery {
  return {
    status: "Producing",
    area: "North sea",
    hc: "OIL",
    operator: "Equinor Energy AS",
    wellName: overrides.name,
    wellId: overrides.id,
    fieldId: null,
    fieldName: null,
    lng: 2,
    lat: 60,
    url: null,
    fieldUrl: null,
    ...overrides,
  };
}

function fieldReserve(fieldId: number, oe: number, oil = oe): RawFieldReserve {
  return {
    fieldId,
    version: 2025,
    oil,
    gas: 0,
    ngl: 0,
    condensate: 0,
    oe,
    asOf: "2025-12-31",
  };
}

function ownReserve(discoveryId: number, oe: number): RawDiscoveryReserve {
  return { discoveryId, oil: oe, gas: 0, ngl: 0, condensate: 0, oe };
}

test("felt blir én rad på det eldste hovedfunnet", () => {
  const built = buildDiscoveries(
    [
      discovery({
        id: 1,
        name: "30/6-1 Oseberg",
        year: 1979,
        fieldId: 10,
        fieldName: "OSEBERG",
        status: "Producing",
      }),
      discovery({
        id: 2,
        name: "30/6-18 (Kappa)",
        year: 1985,
        fieldId: 10,
        fieldName: "OSEBERG",
        status: "Included in other discovery",
      }),
      discovery({
        id: 3,
        name: "30/6-9",
        year: 1982,
        fieldId: 10,
        fieldName: "OSEBERG",
        status: "Included in other discovery",
      }),
    ],
    [],
    [fieldReserve(10, 576.326, 406.263)],
  );

  assert.equal(built.sizes.length, 1);
  const row = built.sizes[0];
  assert.equal(row.kind, "felt");
  assert.equal(row.name, "Oseberg");
  assert.equal(row.year, 1979);
  assert.equal(row.oe, 576.326);
  assert.equal(row.oil, 406.263);
  assert.equal(row.area, "NORTH SEA");
  assert.deepEqual(row.mainNames, ["30/6-1 Oseberg"]);
  assert.equal(row.members.length, 3);
  assert.equal(built.discoveries.length, 3);
  assert.ok(built.discoveries.every((item) => item.fieldId === 10));
});

test("to hovedfunn: eldste år, begge navn", () => {
  const built = buildDiscoveries(
    [
      discovery({
        id: 1,
        name: "7220/8-1 Johan Castberg",
        year: 2011,
        fieldId: 20,
        fieldName: "JOHAN CASTBERG",
        status: "Producing",
      }),
      discovery({
        id: 2,
        name: "7220/7-CD-1 H",
        year: 2022,
        fieldId: 20,
        fieldName: "JOHAN CASTBERG",
        status: "Production not evaluated",
      }),
    ],
    [ownReserve(2, 2.683)],
    [fieldReserve(20, 95.416)],
  );

  assert.equal(built.sizes.length, 1);
  assert.equal(built.sizes[0].year, 2011);
  assert.equal(built.sizes[0].oe, 95.416);
  assert.deepEqual(built.sizes[0].mainNames, ["7220/8-1 Johan Castberg", "7220/7-CD-1 H"]);
  assert.equal(built.heldOut.length, 1);
  assert.equal(built.heldOut[0].name, "7220/7-CD-1 H");
  assert.equal(built.heldOut[0].oe, 2.683);
});

test("funn uten felt summerer alle ressursklasser", () => {
  const built = buildDiscoveries(
    [discovery({ id: 7, name: "7324/8-1 (Wisting)", year: 2013, status: "Production in clarification phase", area: "Barents sea", hc: "OIL" })],
    [
      { discoveryId: 7, oil: 70, gas: 1, ngl: 0.1, condensate: 0, oe: 71.19 },
      { discoveryId: 7, oil: 4.423, gas: 0, ngl: 0, condensate: 0, oe: 4.423 },
    ],
    [],
  );

  assert.equal(built.sizes.length, 1);
  assert.equal(built.sizes[0].kind, "funn");
  assert.equal(built.sizes[0].oe, 75.613);
  assert.equal(built.sizes[0].oil, 74.423);
  assert.equal(built.sizes[0].hc, "olje");
  assert.equal(built.sizes[0].area, "BARENTS SEA");
  assert.equal(built.heldOut.length, 0);
  assert.equal(built.discoveries[0]?.fieldId, null);
});

test("inkludert i annet funn og funn uten tall får ingen størrelse", () => {
  const built = buildDiscoveries(
    [
      discovery({ id: 1, name: "31/6-1 (Troll Øst)", year: 1983, status: "Included in other discovery" }),
      discovery({ id: 2, name: "15/12 (Flemming)", year: 1991, status: "Production is unlikely", lng: null, lat: null, hc: null, area: null }),
    ],
    [ownReserve(1, 4)],
    [],
  );

  assert.equal(built.sizes.length, 0);
  assert.equal(built.discoveries.length, 2);
  assert.equal(built.discoveries.find((row) => row.id === 2)?.hc, "uten-type");
});

test("eldre feltversjoner brukes ikke", () => {
  const built = buildDiscoveries(
    [discovery({ id: 1, name: "2/4-2 Ekofisk", year: 1969, fieldId: 5, fieldName: "EKOFISK" })],
    [],
    [
      { ...fieldReserve(5, 100), version: 2007 },
      fieldReserve(5, 708.025, 526.585),
    ],
  );

  assert.equal(built.sizes.length, 1);
  assert.equal(built.sizes[0].oe, 708.025);
  assert.equal(built.reservesAsOf, "2025-12-31");
});

test("havområde, hydrokarbon og feltnavn", () => {
  assert.equal(normalizeArea("North sea"), "NORTH SEA");
  assert.equal(normalizeArea("Norwegian sea"), "NORWEGIAN SEA");
  assert.equal(normalizeArea("Barents sea"), "BARENTS SEA");
  assert.equal(hydrocarbonGroup("GAS/CONDENSATE"), "gass");
  assert.equal(hydrocarbonGroup("OIL/GAS"), "olje-gass");
  assert.equal(hydrocarbonGroup("OIL/CONDENSATE"), "olje-gass");
  assert.equal(hydrocarbonGroup(null), "uten-type");
  assert.equal(hydrocarbonGroup(""), "uten-type");
  assert.equal(fieldDisplayName("JOHAN SVERDRUP"), "Johan Sverdrup");
  assert.equal(fieldDisplayName("GULLFAKS SØR"), "Gullfaks Sør");
  assert.equal(fieldDisplayName("ÅSGARD"), "Åsgard");
  assert.equal(fieldDisplayName("SNØHVIT"), "Snøhvit");
  assert.equal(fieldDisplayName("OSEBERG ØST"), "Oseberg Øst");
});
