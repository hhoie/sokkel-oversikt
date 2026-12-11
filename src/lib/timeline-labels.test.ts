import assert from "node:assert/strict";
import test from "node:test";
import { placeLabels, type LabelSpot, type PlotBox } from "./timeline-labels.ts";

const plot: PlotBox = { left: 52, top: 28, right: 560, bottom: 290 };

function spot(id: string, cx: number, cy: number, radius: number, label = id): LabelSpot {
  return { id, cx, cy, radius, label, width: label.length * 6.6 + 4 };
}

function boxOf(label: { x: number; y: number; label: string }) {
  return { x: label.x, y: label.y, r: label.x + label.label.length * 6.6 + 4, b: label.y + 14 };
}

test("etiketten settes inntil sin egen sirkel og blir innenfor plottet", () => {
  const placed = placeLabels([spot("Troll", 200, 80, 12)], plot);
  const label = placed[0];
  assert.ok(label);
  assert.equal(label.leader, null);
  assert.ok(label.x >= plot.left && label.y >= plot.top);
  assert.ok(label.x + label.label.length * 6.6 + 4 <= plot.right);
  assert.ok(label.y + 14 <= plot.bottom);
  assert.ok(Math.abs(label.y + 7 - 80) < 2);
  assert.ok(label.x > 200);
});

test("sirkel nær høyre kant får etiketten til venstre, fortsatt innenfor", () => {
  const placed = placeLabels([spot("Johan Sverdrup", 530, 80, 12)], plot);
  const label = placed[0];
  assert.ok(label);
  assert.ok(label.x + label.label.length * 6.6 + 4 <= plot.right);
  assert.ok(label.x + label.label.length * 6.6 + 4 <= 530);
});

test("etiketten unngår en mindre sirkel som ikke har eget navn", () => {
  const troll = spot("Troll", 200, 140, 16);
  const neighbor = { id: "liten", cx: 250, cy: 140, radius: 8 };
  const placed = placeLabels([troll], plot, [troll, neighbor]);
  const label = placed[0];
  assert.ok(label);
  assert.equal(circleHits(neighbor, label), false);
  assert.ok(gapToCircle(troll, label) < 64);
});

test("kollisjon flytter etiketten litt og tegner strek", () => {
  const sverdrup = spot("Johan Sverdrup", 520, 140, 16);
  const blocker = spot("Ormen Lange", 450, 140, 12);
  const placed = placeLabels([sverdrup, blocker], plot);
  const label = placed.find((item) => item.id === "Johan Sverdrup");
  assert.ok(label);
  assert.ok(label.leader);
  assert.equal(circleHits(blocker, label), false);
  assert.ok(label.y >= plot.top && label.y + 14 <= plot.bottom);
  assert.ok(label.x + sverdrup.width <= plot.right);
});

test("ingen etikett legges utenfor plottet eller oppå en annen sirkel", () => {
  const spots = [
    spot("Ekofisk", 120, 160, 14),
    spot("Statfjord", 160, 150, 14),
    spot("Troll", 200, 60, 22),
    spot("Ormen Lange", 340, 140, 10),
    spot("Johan Sverdrup", 500, 50, 12),
  ];
  const placed = placeLabels(spots, plot);
  for (const label of placed) {
    const box = boxOf(label);
    assert.ok(box.x >= plot.left && box.y >= plot.top && box.r <= plot.right && box.b <= plot.bottom);
    const own = spots.find((item) => item.id === label.id);
    assert.ok(own);
    for (const other of spots) {
      if (other.id === label.id) continue;
      assert.equal(circleHits(other, label), false);
    }
    assert.ok(gapToCircle(own, label) < 64);
  }
  for (const name of ["Johan Sverdrup", "Ormen Lange", "Troll", "Statfjord", "Ekofisk"]) {
    assert.ok(placed.some((label) => label.id === name));
  }
});

function gapToCircle(spot: LabelSpot, label: { x: number; y: number; label: string }): number {
  const width = spot.width;
  const nearestX = Math.max(label.x, Math.min(spot.cx, label.x + width));
  const nearestY = Math.max(label.y, Math.min(spot.cy, label.y + 14));
  return Math.hypot(spot.cx - nearestX, spot.cy - nearestY) - spot.radius;
}

function circleHits(
  spot: LabelSpot,
  label: { x: number; y: number; label: string },
): boolean {
  const width = label.label.length * 6.6 + 4;
  const nearestX = Math.max(label.x, Math.min(spot.cx, label.x + width));
  const nearestY = Math.max(label.y, Math.min(spot.cy, label.y + 14));
  const dx = spot.cx - nearestX;
  const dy = spot.cy - nearestY;
  return dx * dx + dy * dy < (spot.radius + 1) ** 2;
}
