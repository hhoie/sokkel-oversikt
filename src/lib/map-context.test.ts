import assert from "node:assert/strict";
import test from "node:test";
import { flushLoss, graphicsFailed, guardMap, reduceLoss, watchGraphics, type LossState } from "./map-context.ts";

const idle: LossState = { pending: false, shown: false };

test("grafikkfeil skilles fra en flis som ikke ble lastet", () => {
  assert.equal(graphicsFailed(new Error("webglcontextlost")), true);
  const gpu = new Error("denne nettleseren mangler grafikken");
  gpu.name = "GPUInitializationError";
  assert.equal(graphicsFailed(gpu), true);
  assert.equal(graphicsFailed(new Error("AJAXError: Failed to fetch")), false);
});

test("tapt kontekst vises, men en worker som kommer tilbake med en gang gjør det ikke", () => {
  const restarted = flushLoss(reduceLoss(reduceLoss(idle, "lost"), "restored"));
  assert.equal(restarted.shown, false);

  const lost = flushLoss(reduceLoss(idle, "lost"));
  assert.equal(lost.shown, true);
  assert.equal(reduceLoss(lost, "restored").shown, true);

  assert.equal(reduceLoss(idle, "failure").shown, true);
});

test("kartet varsler én gang, og en feil i setData blir fanget", async () => {
  const events = new Map<string, (event: { error?: unknown }) => void>();
  const map = {
    on(type: string, listener: (event: { error?: unknown }) => void) {
      events.set(type, listener);
    },
    off(type: string) {
      events.delete(type);
    },
  };
  const shown: unknown[] = [];
  const stop = watchGraphics(map, (error) => shown.push(error));

  events.get("error")?.({ error: new Error("AJAXError: Failed to fetch") });
  events.get("webglcontextlost")?.({});
  events.get("webglcontextrestored")?.({});
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(shown.length, 0);

  events.get("webglcontextlost")?.({});
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(shown.length, 1);
  assert.equal(shown[0] instanceof Error && (shown[0] as Error).message, "webglcontextlost");

  events.get("error")?.({ error: new Error("shaderSource failed, WebGL context lost") });
  assert.equal(shown.length, 1);
  stop();

  let failed = 0;
  guardMap(
    () => {
      throw new TypeError("style er borte");
    },
    () => {
      failed += 1;
    },
  );
  assert.equal(failed, 1);
  guardMap(() => {}, () => {
    failed += 1;
  });
  assert.equal(failed, 1);
});
