import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { ProductionFile } from "../types.ts";
import {
  buildProduction,
  displayFieldName,
  fieldColors,
  lifetimeRows,
  productionGaps,
  shutdownGapLabel,
  normalizeArea,
  productionKpis,
  productionShares,
  earlyProductionYear,
  reserveBars,
  stackedYears,
  throughMonthText,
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

test("siste måned med produksjon blir t.o.m. september 2026", () => {
  assert.equal(throughMonthText(2026, 9), "t.o.m. september 2026");
  assert.equal(throughMonthText(2026, 2), "t.o.m. februar 2026");
  assert.equal(throughMonthText(null, 9), null);
  assert.equal(throughMonthText(2026, null), null);
  assert.equal(throughMonthText(2026, 0), null);
  const built = buildProduction({
    nowYear: 2026,
    profiles: [
      year(1, "EKOFISK", 2025, 12),
      month(1, "EKOFISK", 2026, 9, 4),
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
  assert.equal(built.ytdYear, 2026);
  assert.equal(built.throughMonth, 9);
  assert.equal(throughMonthText(built.ytdYear, built.throughMonth), "t.o.m. september 2026");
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
  const lives = lifetimeRows(built.fields, "alle", 1970, 2026, "2026-12-11");
  assert.deepEqual(lives.find((row) => row.name === "Frigg")?.gaps, []);
  assert.deepEqual(lives.find((row) => row.name === "Troll")?.gaps, []);
});

test("Yme har hull i levetiden fra nedstengning til ny oppstart", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [year(43807, "YME", 1996, 1), year(43807, "YME", 2021, 1)],
    fields: [
      { id: 43807, name: "YME", status: "Producing", area: "North sea", operator: "Repsol Norge AS" },
    ],
    statuses: [
      { fieldId: 43807, status: "Approved for production", from: "1995-01-06", to: "1996-02-26" },
      { fieldId: 43807, status: "Producing", from: "1996-02-27", to: "2001-04-16" },
      { fieldId: 43807, status: "Shut down", from: "2001-04-17", to: "2007-05-10" },
      { fieldId: 43807, status: "Approved for production", from: "2007-05-11", to: "2014-12-11" },
      { fieldId: 43807, status: "Shut down", from: "2014-12-12", to: "2018-03-22" },
      { fieldId: 43807, status: "Approved for production", from: "2018-03-23", to: "2021-10-24" },
      { fieldId: 43807, status: "Producing", from: "2021-10-25", to: null },
    ],
    reserves: [],
  });

  const yme = built.fields.find((field) => field.name === "Yme");
  assert.equal(yme?.status, "producing");
  assert.equal(yme?.start, "1996-02-27");
  assert.equal(yme?.shutdown, null);
  assert.equal(yme?.statusHistory?.length, 7);
  const gap = productionGaps(yme?.statusHistory)[0];
  assert.deepEqual(gap, { from: "2001-04-17", to: "2021-10-24" });
  assert.equal(gap ? shutdownGapLabel(gap) : "", "Nedstengt 17.04.2001–24.10.2021");

  const row = lifetimeRows(built.fields, "alle", 1966, 2026, "2026-12-11").find((item) => item.name === "Yme");
  assert.equal(row?.shutDown, false);
  assert.equal(row?.end, "2026-12-11");
  assert.deepEqual(row?.gaps, [{ from: "2001-04-17", to: "2021-10-24" }]);

  const file = JSON.parse(
    readFileSync(fileURLToPath(new URL("../../public/data/production.json", import.meta.url)), "utf8"),
  ) as ProductionFile;
  const stored = file.fields.find((field) => field.name === "Yme");
  assert.equal(stored?.status, "producing");
  assert.deepEqual(productionGaps(stored?.statusHistory), [{ from: "2001-04-17", to: "2021-10-24" }]);
  assert.ok(
    stored?.statusHistory?.some(
      (period) => period.status === "shut-down" && period.from === "2014-12-12",
    ),
  );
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
  assert.deepEqual(
    stack.others.map((field) => [field.name, field.value]),
    [
      ["Felt 11", 2],
      ["Felt 12", 1],
    ],
  );
  assert.deepEqual(
    stack.points[0]?.others.map((field) => field.name),
    ["Felt 11", "Felt 12"],
  );
});

test("Andre felt sorteres for perioden og på nytt for hvert år", () => {
  const leaders = Array.from({ length: 10 }, (_, index) =>
    [2023, 2024].map((yearNumber) => year(index + 1, `STOR ${index + 1}`, yearNumber, 100)),
  ).flat();
  const small = [
    year(11, "LITEN A", 2023, 9),
    year(11, "LITEN A", 2024, 1),
    year(12, "LITEN B", 2023, 1),
    year(12, "LITEN B", 2024, 8),
    year(13, "LITEN C", 2023, 4),
    year(13, "LITEN C", 2024, 4),
    year(14, "LITEN D", 2023, 3),
    year(14, "LITEN D", 2024, 3),
    year(15, "LITEN E", 2023, 2),
    year(15, "LITEN E", 2024, 2),
    year(16, "LITEN F", 2023, 6),
  ];
  const profiles = [...leaders, ...small];
  const built = buildProduction({
    nowYear: 2026,
    profiles,
    fields: Array.from({ length: 16 }, (_, index) => ({
      id: index + 1,
      name: profiles.find((row) => row.fieldId === index + 1)?.name ?? "",
      status: "Producing",
      area: "North sea",
      operator: "",
    })),
    statuses: [],
    reserves: [],
  });
  const stack = stackedYears(
    built.fields,
    built.lastCompleteYear,
    { area: "alle", product: "oe", from: 2023, to: 2024 },
    fieldColors(built.fields),
  );
  assert.deepEqual(
    stack.others.map((field) => [field.name, field.value]),
    [
      ["Liten A", 10],
      ["Liten B", 9],
      ["Liten C", 8],
      ["Liten D", 6],
      ["Liten F", 6],
      ["Liten E", 4],
    ],
  );
  assert.equal(
    stack.series.some((series) => series.name.startsWith("Liten")),
    false,
  );
  assert.deepEqual(
    stack.points.find((point) => point.year === 2023)?.others.map((field) => field.name),
    ["Liten A", "Liten F", "Liten C", "Liten D", "Liten E", "Liten B"],
  );
  assert.deepEqual(
    stack.points.find((point) => point.year === 2024)?.others.map((field) => field.name),
    ["Liten B", "Liten C", "Liten D", "Liten E", "Liten A"],
  );
  assert.equal(stack.points.find((point) => point.year === 2024)?.values.other, 18);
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

test("Sleipner Øst, Vest og Gungne blir én stolpe, og topp 15 følger samlet utvinnbart", () => {
  const others = Array.from({ length: 16 }, (_, index) => ({
    id: 10 + index,
    name: `FELT ${String(index).padStart(2, "0")}`,
    recoverable: 50,
    produced: 10,
    remaining: 40,
  }));
  const sleipner = [
    { id: 1, name: "SLEIPNER ØST", recoverable: 120, produced: 250, remaining: 0 },
    { id: 2, name: "SLEIPNER VEST", recoverable: 210, produced: 90, remaining: 9 },
    { id: 3, name: "GUNGNE", recoverable: 30, produced: 11, remaining: 1 },
  ];
  const rows = [...sleipner, ...others];
  const built = buildProduction({
    nowYear: 2026,
    profiles: rows.map((row) => year(row.id, row.name, 2025, row.produced)),
    fields: rows.map((row) => ({
      id: row.id,
      name: row.name,
      status: "Producing",
      area: "North sea",
      operator: "",
    })),
    statuses: rows.map((row) => ({
      fieldId: row.id,
      status: "Producing",
      from: "2000-01-01",
      to: null,
    })),
    reserves: rows.map((row) => ({
      fieldId: row.id,
      recoverableOe: row.recoverable,
      remainingOe: row.remaining,
      asOf: "2025-12-31",
    })),
  });

  const bars = reserveBars(built.fields, "alle");
  assert.equal(bars.length, 15);
  assert.equal(bars[0]?.name, "Sleipner-området (Øst, Vest og Gungne)");
  assert.equal(bars[0]?.combined, true);
  assert.equal(bars[0]?.recoverable, 360);
  assert.equal(bars[0]?.produced, 351);
  assert.equal(bars[0]?.remaining, 10);
  assert.equal(bars[0]?.deviation, false);
  assert.equal(bars[0]?.producedLength, 351);
  assert.equal(bars[0]?.remainingLength, 9);
  assert.equal(
    bars.some((bar) => bar.name === "Sleipner Øst" || bar.name === "Sleipner Vest" || bar.name === "Gungne"),
    false,
  );
  assert.equal(bars.filter((bar) => bar.name.startsWith("Felt")).length, 14);
  assert.equal(bars.some((bar) => bar.name === "Felt 15"), false);

  const stack = stackedYears(
    built.fields,
    built.lastCompleteYear,
    { area: "alle", product: "oe", from: 2025, to: 2025 },
    fieldColors(built.fields),
  );
  assert.deepEqual(
    stack.series.slice(0, 3).map((series) => series.name),
    ["Sleipner Øst", "Sleipner Vest", "Gungne"],
  );
  const lives = lifetimeRows(built.fields, "alle", 1990, 2026, "2026-12-11");
  assert.equal(lives.some((row) => row.name === "Sleipner Øst"), true);
  assert.equal(lives.some((row) => row.name === "Sleipner Vest"), true);
  assert.equal(lives.some((row) => row.name === "Gungne"), true);
  assert.equal(lives.some((row) => row.name.includes("Sleipner-området")), false);
  assert.equal(
    productionShares(built.fields, "alle", "oe").some((row) => row.name === "Sleipner Øst"),
    true,
  );
});

test("stolpen er opprinnelig utvinnbart, og avvik over 5 % flagges", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [
      year(1, "NÆR", 2025, 70),
      year(2, "OVER", 2025, 70),
      year(3, "LANG", 2025, 130),
    ],
    fields: [
      { id: 1, name: "NÆR", status: "Producing", area: "North sea", operator: "" },
      { id: 2, name: "OVER", status: "Producing", area: "North sea", operator: "" },
      { id: 3, name: "LANG", status: "Producing", area: "North sea", operator: "" },
    ],
    statuses: [],
    reserves: [
      { fieldId: 1, recoverableOe: 100, remainingOe: 25, asOf: "2025-12-31" },
      { fieldId: 2, recoverableOe: 100, remainingOe: 24, asOf: "2025-12-31" },
      { fieldId: 3, recoverableOe: 100, remainingOe: 0, asOf: "2025-12-31" },
    ],
  });
  const bars = reserveBars(built.fields, "alle");
  const near = bars.find((bar) => bar.name === "Nær");
  const over = bars.find((bar) => bar.name === "Over");
  const long = bars.find((bar) => bar.name === "Lang");
  assert.equal(near?.deviation, false);
  assert.equal(near?.producedLength, 70);
  assert.equal(near?.remainingLength, 30);
  assert.equal(over?.deviation, true);
  assert.equal(over?.producedLength, 70);
  assert.equal(over?.remainingLength, 30);
  assert.equal(long?.deviation, true);
  assert.equal(long?.producedLength, 100);
  assert.equal(long?.remainingLength, 0);
  for (const bar of bars) {
    assert.equal(bar.producedLength + bar.remainingLength, bar.recoverable);
    assert.equal(bar.combined, false);
  }
});

test("Sleipner-felt vises hver for seg når ikke alle tre er med", () => {
  const built = buildProduction({
    nowYear: 2026,
    profiles: [year(1, "SLEIPNER ØST", 2025, 250), year(2, "SLEIPNER VEST", 2025, 90)],
    fields: [
      { id: 1, name: "SLEIPNER ØST", status: "Producing", area: "North sea", operator: "" },
      { id: 2, name: "SLEIPNER VEST", status: "Producing", area: "North sea", operator: "" },
    ],
    statuses: [],
    reserves: [
      { fieldId: 1, recoverableOe: 120, remainingOe: 0, asOf: "2025-12-31" },
      { fieldId: 2, recoverableOe: 210, remainingOe: 9, asOf: "2025-12-31" },
    ],
  });
  const bars = reserveBars(built.fields, "alle");
  assert.deepEqual(
    bars.map((bar) => bar.name),
    ["Sleipner Vest", "Sleipner Øst"],
  );
  assert.equal(bars.every((bar) => bar.combined === false && bar.deviation === true), true);
});

test("faktiske Sleipner-felt summerer innenfor 1 % og ligger i topp 15", () => {
  const file = JSON.parse(
    readFileSync(fileURLToPath(new URL("../../public/data/production.json", import.meta.url)), "utf8"),
  ) as ProductionFile;
  const bars = reserveBars(file.fields, "alle");
  assert.equal(bars.length, 15);
  for (let index = 1; index < bars.length; index += 1) {
    assert.ok((bars[index - 1]?.recoverable ?? 0) >= (bars[index]?.recoverable ?? 0));
    assert.ok(
      Math.abs((bars[index]?.producedLength ?? 0) + (bars[index]?.remainingLength ?? 0) - (bars[index]?.recoverable ?? 0)) <
        1e-6,
    );
  }
  assert.equal(
    bars.some((bar) => bar.name === "Sleipner Øst" || bar.name === "Sleipner Vest" || bar.name === "Gungne"),
    false,
  );
  const group = bars.find((bar) => bar.combined);
  assert.equal(group?.name, "Sleipner-området (Øst, Vest og Gungne)");
  const gap =
    Math.abs((group?.produced ?? 0) + (group?.remaining ?? 0) - (group?.recoverable ?? 0)) /
    (group?.recoverable ?? 1);
  assert.ok(gap > 0 && gap < 0.01);
  assert.equal(group?.deviation, false);
  const shares = productionShares(file.fields, "alle", "oe");
  assert.equal(shares.some((row) => row.name === "Sleipner Øst"), true);
  assert.equal(shares.some((row) => row.name === "Sleipner Vest"), true);
  assert.equal(shares.some((row) => row.name === "Gungne"), true);
  assert.equal(shares.some((row) => row.name.includes("Sleipner-området")), false);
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
