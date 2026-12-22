import { test } from "node:test";
import assert from "node:assert/strict";
import math from "../engine.js";
test("Passage interpolé, pauses et pertes de signal", () => {
  assert.deepEqual(
    math.bests([0, 20, 40, 60, 80], [0, 100, 210, 310, 410])[400],
    { seconds: 78, start: 0 },
  );
  assert.deepEqual(
    math.bests([0, 20, 40, 60, 80], [0, 50, 175, 300, 425])[400],
    { seconds: 70, start: 25 },
  );
  assert.equal(
    math.bests([0, 20, 40, 50, 70, 90], [0, 100, 200, 200, 300, 400])[400]
      .seconds,
    90,
  );
  assert.equal(
    math.bests(
      [0, 20, 40, 50, 70, 90, 110, 130],
      [0, 100, 200, 200, 300, 400, 500, 600],
    )[400].seconds,
    80,
  );
  for (const d of [
    [0, 100, 200, 300, 400],
    [0, 100, null, 300, 400],
    [0, 100, 90, 300, 400],
  ]) {
    assert.deepEqual(math.bests([0, 20, 40, 90, 110], d), {});
  }
  assert.deepEqual(
    math.bests([0, 20, 40, 60, 80], [0, 100, 200, 300, 399.99]),
    {},
  );
  assert.deepEqual(math.bests([0, 1], [0, 500]), {});
});
test("Interpolation du duel et sélection de répétitions", () => {
  const tr = math.track([
    [3, 5, 120],
    [13, 55, 130],
    [23, 55, 140],
    [33, 105, 150],
  ]);
  assert.deepEqual(math.atDistance(tr, 50), [10, 50, 130]);
  assert.deepEqual(math.atDistance(tr, 75), [25, 75, 145]);
  assert.equal(math.atDistance(tr, 101), null);
  const reps = math.repeats(
    [100, 100, 110, 110, 120, 120].map((seconds) => ({ seconds, meters: 400 })),
  );
  assert.equal(reps.mean, 275);
  assert.equal(reps.delta, 50);
  assert.equal(math.repeats([]), null);
  assert.equal(math.median([10, 1, 3, 7]), 5);
});
test("Efficacité à vitesse stable, données incomplètes et échauffement", () => {
  const tr = Array.from({ length: 1801 }, (_, i) => [
    i,
    4 * i,
    i <= 900 ? 135 : 150,
  ]);
  assert.ok(Math.abs(math.efficiency(tr, 300).drift - 10) < 1e-8);
  assert.equal(math.efficiency(tr, 301), null);
  for (let i = 1; i < 110; i++) tr[i][2] = null;
  assert.equal(math.efficiency(tr, 0), null);
});
