import assert from "node:assert/strict";
import test from "node:test";
import { errorDetail } from "../components/ErrorBoundary.tsx";

test("feilteksten viser navn og melding", () => {
  assert.equal(errorDetail(new TypeError("kan ikke lese cx")), "TypeError: kan ikke lese cx");
  assert.equal(errorDetail(new Error("")), "Error");
  assert.equal(errorDetail("  rast  "), "rast");
  assert.equal(errorDetail(null), "Ukjent feil");
});
