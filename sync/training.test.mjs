import test from "node:test";
import assert from "node:assert/strict";
import T from "../training.js";
test("Les charges correspondent aux sommes directes pour chaque date", () => {
  const end = "2025-01-03";
  const rows = Array.from({ length: 220 }, (_, i) => ({
    date: T.shift(end, -i),
    t: 60 * (i % 80),
    rpe: i % 10,
  }));
  for (const mode of ["rpe", "time"]) {
    const data = T.loads(rows, end, 84, mode);
    assert.equal(data.length, 84);
    for (const point of data) {
      const sum = (n) =>
        T.sum(
          rows.filter(
            (r) =>
              T.diff(point.date, r.date) >= 0 && T.diff(point.date, r.date) < n,
          ),
          (r) => (r.t / 60) * (mode === "rpe" ? r.rpe : 1),
        );
      assert.equal(point.fast, sum(7) / 7);
      assert.equal(point.slow, sum(42) / 42);
      assert.equal(point.balance, point.slow - point.fast);
    }
  }
});
test("Parcours en montée et descente, maintien du chrono visé", () => {
  const p = T.kmPlan(
    [
      [0, 0, 0],
      [0, 0.009, 90],
      [0, 0.018, 0],
    ],
    640,
  );
  assert.ok(p.splits[0].seconds > p.splits[1].seconds);
  assert.ok(Math.abs(p.splits.at(-1).clock - 640) < 0.001);
  assert.throws(() => T.kmPlan([[0, 0, 0]], 50));
});
test("Vitesse critique et correspondances", () => {
  assert.equal(T.critical([{ km: 1, t: 200 }]), null);
  assert.deepEqual(
    T.critical([
      { km: 1, t: 200 },
      { km: 3, t: 700 },
    ]),
    { speed: 4, reserve: 200 },
  );
  assert.ok(T.level(5, 1200) > 49 && T.level(5, 1200) < 51);
  assert.equal(T.equivalent(10, 2500, 10), 2500);
  assert.deepEqual(
    T.prescribed({ name: "10 km", notes: "Allure cible 4:30/km" }),
    { km: 10, pace: 270 },
  );
  assert.equal(
    T.prescribed({ name: "6 × 1 km", notes: "Allure 4:00/km" }).pace,
    0,
  );
});
test("Décodage des tracés GPS simplifiés", () => {
  assert.deepEqual(T.decode("_p~iF~ps|U_ulLnnqC_mqNvxq\u0060@"), [
    [38.5, -120.2],
    [40.7, -120.95],
    [43.252, -126.453],
  ]);
  assert.throws(() => T.decode("x"));
});
