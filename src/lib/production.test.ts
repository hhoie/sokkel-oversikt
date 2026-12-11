import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProduction,
  displayFieldName,
  fieldColors,
  normalizeArea,
  productionKpis,
  earlyProductionYear,
  reserveBars,
  stackedYears,
  type RawProfile,
} from "./production.ts";

function year(
  fieldId: number,
  name: string,
  yearNumber: number,
  oe: number,
  oil = oe,
  gas = 0,
): RawProfile {
  return {
    fieldId,
    name,
    year: yearNumber,
    month: 0,
    period: "year",
    oil,
    gas,
    ngl: 0,
    condensate: 0,
    oe,
  };
}

function month(
  fieldId: number,
  name: string,
  yearNumber: number,
  monthNumber: number,
  oe: number,
): RawProfile {
  return {
    fieldId,
    name,
    year: yearNumber,
    month: monthNumber,
    period: "month",
    oil: oe,
    gas: 0,
    ngl: 0,
    condensate: 0,
    oe,
  };
}

test("feltnavn og havområde får vanlig skrivemåte", () => {
  assert.equal(displayFieldName("JOHAN SVERDRUP"), "Johan Sverdrup");
  assert.equal(displayFieldName("ÅSGARD"), "Åsgard");
  assert.equal(displayFieldName("SLEIPNER ØST"), "Sleipner Øst");
  assert.equal(displayFieldName("FRAM H-NORD"), "Fram H-Nord");
  assert.equal(normalizeArea("North sea"), "NORTH SEA");
  assert.equal(normalizeArea("Norwegian sea"), "NORWEGIAN SEA");
  assert.equal(normalizeArea("Barents sea"), "BARENTS SEA");
});

test("ufullstendig år blir hittil i år, og nullår droppes", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [
      year(1, "EKOFISK", 1970, 0),
      year(1, "EKOFISK", 2024, 10),
      year(1, "EKOFISK", 2025, 12),
      year(1, "EKOFISK", 2026, 9),
      year(1, "EKOFISK", 2100, 0),
      month(1, "EKOFISK", 2026, 1, 2),
      month(1, "EKOFISK", 2026, 2, 3),
      month(1, "EKOFISK", 2025, 1, 99),
    ],
    fields: [
      {
        id: 1,
        name: "EKOFISK",
        status: "Producing",
        area: "North sea",
        operator: "ConocoPhillips Skandinavia AS",
      },
    ],
    statuses: [{ fieldId: 1, status: "Producing", from: "1971-06-15", to: null }],
    reserves: [{ fieldId: 1, recoverableOe: 708, remainingOe: 21, asOf: "2025-12-31" }],
  });

  assert.equal(built.lastCompleteYear, 2025);
  assert.equal(built.ytdYear, 2026);
  assert.equal(built.throughMonth, 2);
  const ekofisk = built.fields[0];
  assert.equal(ekofisk?.name, "Ekofisk");
  assert.equal(ekofisk?.area, "NORTH SEA");
  assert.deepEqual(
    ekofisk?.years.map((row) => row.year),
    [2024, 2025],
  );
  assert.equal(ekofisk?.years.find((row) => row.year === 2025)?.oe, 12);
  assert.equal(ekofisk?.ytd?.oe, 5);
  assert.equal(ekofisk?.start, "1971-06-15");
});

test("produksjonsstart faller tilbake til første år, og nedstengt krever dagens status", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [year(1, "FRIGG", 1977, 4), year(2, "TROLL", 1990, 8)],
    fields: [
      { id: 1, name: "FRIGG", status: "Shut down", area: "North sea", operator: "Equinor" },
      { id: 2, name: "TROLL", status: "Producing", area: "North sea", operator: "Equinor" },
    ],
    statuses: [
      { fieldId: 1, status: "Producing", from: "1977-09-01", to: "2004-10-25" },
      { fieldId: 1, status: "Shut down", from: "2004-10-26", to: null },
      { fieldId: 2, status: "Shut down", from: "1980-01-01", to: "1981-01-01" },
    ],
    reserves: [],
  });

  const frigg = built.fields.find((field) => field.name === "Frigg");
  const troll = built.fields.find((field) => field.name === "Troll");
  assert.equal(frigg?.start, "1977-09-01");
  assert.equal(frigg?.shutdown, "2004-10-26");
  assert.equal(troll?.start, "1990-01-01");
  assert.equal(troll?.shutdown, null);
});

test("de ti største får egne serier og resten blir Andre felt", () => {
  const profiles = Array.from({ length: 12 }, (_, index) =>
    year(index + 1, `FELT ${index + 1}`, 2024, 12 - index),
  );
  const built = buildProduction({
    nowYear: 2026,
    profiles,
    fields: profiles.map((row) => ({
      id: row.fieldId,
      name: row.name,
      status: "Producing",
      area: "North sea",
      operator: "Equinor",
    })),
    statuses: [],
    reserves: [],
  });
  const colors = fieldColors(built.fields);
  const stack = stackedYears(
    built.fields,
    built.lastCompleteYear,
    { area: "alle", product: "oe", from: 2024, to: 2024 },
    colors,
  );
  assert.equal(stack.series.length, 11);
  assert.equal(stack.series[0]?.name, "Felt 1");
  assert.equal(stack.series[10]?.name, "Andre felt");
  assert.equal(stack.points[0]?.values.other, 1 + 2);
  assert.equal(stack.series[0]?.color, colors.get(1));
  assert.notEqual(stack.series[0]?.color, stack.series[1]?.color);
});

test("prosent produsert er produsert til siste hele år delt på opprinnelig utvinnbart", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [year(1, "EKOFISK", 2025, 687), year(2, "JOHAN SVERDRUP", 2025, 250.5)],
    fields: [
      { id: 1, name: "EKOFISK", status: "Producing", area: "North sea", operator: "" },
      { id: 2, name: "JOHAN SVERDRUP", status: "Producing", area: "North sea", operator: "" },
    ],
    statuses: [],
    reserves: [
      { fieldId: 1, recoverableOe: 708, remainingOe: 21, asOf: "2025-12-31" },
      { fieldId: 2, recoverableOe: 422, remainingOe: 201, asOf: "2025-12-31" },
    ],
  });
  const file = { fields: built.fields, lastCompleteYear: built.lastCompleteYear };
  const kpis = productionKpis(file, "alle", "oe");
  assert.equal(kpis.total, 937.5);
  assert.equal(kpis.completeYear, 937.5);
  assert.equal(kpis.producing, 2);
  assert.equal(kpis.largest?.name, "Ekofisk");
  assert.equal(kpis.gasShare, 0);
  const bars = reserveBars(built.fields, "alle");
  assert.equal(bars[0]?.name, "Ekofisk");
  assert.ok(Math.abs((bars.find((bar) => bar.name === "Ekofisk")?.share ?? 0) - 687 / 708) < 1e-9);
  assert.ok(
    Math.abs((bars.find((bar) => bar.name === "Johan Sverdrup")?.share ?? 0) - 250.5 / 422) < 1e-9,
  );
});

test("andel gass følger ikke olje- eller gassvelgeren", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [
      year(1, "A", 2025, 100, 40, 60),
      year(2, "B", 2025, 50, 50, 0),
    ],
    fields: [
      { id: 1, name: "A", status: "Producing", area: "North sea", operator: "" },
      { id: 2, name: "B", status: "Producing", area: "North sea", operator: "" },
    ],
    statuses: [],
    reserves: [],
  });
  const file = { fields: built.fields, lastCompleteYear: built.lastCompleteYear };
  const asOil = productionKpis(file, "alle", "oil");
  const asGas = productionKpis(file, "alle", "gas");
  assert.equal(asOil.completeYear, 90);
  assert.equal(asGas.completeYear, 60);
  assert.equal(asOil.gasShare, 60 / 150);
  assert.equal(asGas.gasShare, asOil.gasShare);
});

test("stolpene utelater hittil i år, så produsert og gjenværende har samme dato", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [
      year(1, "EKOFISK", 2025, 687.3),
      month(1, "EKOFISK", 2026, 6, 2.3),
    ],
    fields: [{ id: 1, name: "EKOFISK", status: "Producing", area: "North sea", operator: "" }],
    statuses: [{ fieldId: 1, status: "Producing", from: "1971-06-15", to: null }],
    reserves: [{ fieldId: 1, recoverableOe: 708, remainingOe: 20.75, asOf: "2025-12-31" }],
  });
  const bar = reserveBars(built.fields, "alle")[0];
  assert.equal(bar?.produced, 687.3);
  assert.equal(bar?.remaining, 20.75);
  assert.ok(Math.abs((bar?.produced ?? 0) + (bar?.remaining ?? 0) - 708) < 0.1);
  assert.equal(earlyProductionYear(built.fields[0]), null);
});

test("tidlig produksjon når volumet starter før statusdatoen", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [year(1, "TROLL", 1990, 1), year(1, "TROLL", 1995, 8)],
    fields: [{ id: 1, name: "TROLL", status: "Producing", area: "North sea", operator: "" }],
    statuses: [{ fieldId: 1, status: "Producing", from: "1995-09-19", to: null }],
    reserves: [],
  });
  assert.equal(earlyProductionYear(built.fields[0]), 1990);
});
