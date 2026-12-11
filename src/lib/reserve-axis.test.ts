import assert from "node:assert/strict";
import test from "node:test";
import { formatNumber } from "./format.ts";
import {
  estimateReserveLabelWidth,
  reserveLabelBox,
  visibleReserveTicks,
  type ReserveTickLabel,
} from "./reserve-axis.ts";

/** Skalaen for Troll: 0, 500, 1 000, 1 500, 2 000. */
const TROLL = [0, 500, 1000, 1500, 2000];

function labelsFor(
  ticks: number[],
  widthOf: (tick: number) => number = (tick) => estimateReserveLabelWidth(formatNumber(tick)),
): ReserveTickLabel[] {
  return ticks.map((tick) => ({ tick, width: widthOf(tick) }));
}

function gapsOk(ticks: number[], shown: number[], domain: number, plotWidth: number, widthOf: (tick: number) => number): void {
  const widths = new Map(ticks.map((tick) => [tick, widthOf(tick)]));
  const boxes = shown.map((tick, index) =>
    reserveLabelBox(tick, widths.get(tick) ?? 0, index, shown.length, domain, plotWidth),
  );
  for (let index = 1; index < boxes.length; index += 1) {
    const previous = boxes[index - 1];
    const current = boxes[index];
    assert.ok(previous && current);
    assert.ok(
      current.left >= previous.right + 8 - 0.01,
      `bredde ${plotWidth}: ${shown.map((tick) => formatNumber(tick)).join(", ")}`,
    );
  }
}

test("0, 500, 1 000, 1 500 og 2 000 når det er plass", () => {
  const labels = labelsFor(TROLL);
  assert.deepEqual(visibleReserveTicks(labels, 2000, 360), TROLL);
});

test("0, 1 000 og 2 000 når fem merker ikke får plass", () => {
  const labels = labelsFor(TROLL);
  assert.deepEqual(visibleReserveTicks(labels, 2000, 220), [0, 1000, 2000]);
});

test("bare endene når også 1 000 kolliderer med 2 000", () => {
  const labels = labelsFor(TROLL);
  assert.deepEqual(visibleReserveTicks(labels, 2000, 100), [0, 2000]);
});

test("umålt akse viser annethvert merke", () => {
  const labels = labelsFor(TROLL);
  assert.deepEqual(visibleReserveTicks(labels, 2000, -1), [0, 1000, 2000]);
});

test("målt akse uten bredde viser bare skalaens slutt", () => {
  const labels = labelsFor(TROLL);
  assert.deepEqual(visibleReserveTicks(labels, 2000, 0), [2000]);
  assert.deepEqual(visibleReserveTicks(labels, 2000, 4), [2000]);
});

test("valgte merker overlapper ikke", () => {
  const labels = labelsFor(TROLL);
  for (const width of [40, 80, 100, 120, 160, 200, 220, 260, 320, 480, 800]) {
    const shown = visibleReserveTicks(labels, 2000, width);
    assert.ok(shown.length > 0);
    gapsOk(TROLL, shown, 2000, width, (tick) => estimateReserveLabelWidth(formatNumber(tick)));
  }
});

test("trangere tall, som 250-steg, tynnes på samme måte", () => {
  const ticks = [0, 250, 500, 750, 1000];
  const labels = labelsFor(ticks, () => 36);
  assert.deepEqual(visibleReserveTicks(labels, 1000, 400), ticks);
  assert.deepEqual(visibleReserveTicks(labels, 1000, 160), [0, 500, 1000]);
  gapsOk(ticks, visibleReserveTicks(labels, 1000, 160), 1000, 160, () => 36);
});
