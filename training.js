// Calculs indépendants du navigateur. Les dates civiles se comparent en UTC.
const Train = (() => {
  const dayMs = 86400000;
  const shift = (d, n) =>
    new Date(Date.parse(d) + n * dayMs).toISOString().slice(0, 10);
  const diff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / dayMs);
  const sum = (list, fn) => list.reduce((v, r) => v + fn(r), 0);
  function loads(rows, end, days, mode) {
    const bins = new Map();
    for (const r of rows) {
      const value = mode === "rpe" ? ((r.rpe || 0) * r.t) / 60 : r.t / 60;
      bins.set(r.date, (bins.get(r.date) || 0) + value);
    }
    const answer = [];
    let fast = 0,
      slow = 0;
    const val = (d) => bins.get(shift(end, d)) || 0;
    const start = 2 - days - 42;
    for (let i = start; i <= 0; i++) {
      const v = val(i);
      fast += v - (i - start >= 7 ? val(i - 7) : 0);
      slow += v - (i - start >= 42 ? val(i - 42) : 0);
      if (i > -days)
        answer.push({
          date: shift(end, i),
          fast: fast / 7,
          slow: slow / 42,
          balance: slow / 42 - fast / 7,
        });
    }
    return answer;
  }
  function equivalent(km, t, goal) {
    return t * (goal / km) ** 1.06;
  }
  function level(km, sec) {
    const min = sec / 60,
      v = (km * 1000) / min;
    return (
      (-4.6 + 0.182258 * v + 0.000104 * v * v) /
      (0.8 +
        0.1894393 * Math.exp(-0.012778 * min) +
        0.2989558 * Math.exp(-0.1932605 * min))
    );
  }
  function critical(points) {
    const pts = points.filter((p) => p.t >= 120 && p.t <= 1200);
    if (
      pts.length < 2 ||
      Math.max(...pts.map((p) => p.t)) < 2 * Math.min(...pts.map((p) => p.t))
    )
      return null;
    const t = sum(pts, (p) => p.t) / pts.length,
      d = sum(pts, (p) => p.km * 1000) / pts.length;
    const speed =
      sum(pts, (p) => (p.t - t) * (p.km * 1000 - d)) /
      sum(pts, (p) => (p.t - t) ** 2);
    const reserve = d - speed * t;
    return speed > 0 && reserve > 0 ? { speed, reserve } : null;
  }
  function kmPlan(points, seconds) {
    if (points.length < 2) throw Error("Tracé trop court.");
    const splits = [];
    let dist = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b, z] = points[i - 1],
        [x, y, h] = points[i];
      let length =
        111195 *
        Math.hypot(x - a, (y - b) * Math.cos(((a + x) * Math.PI) / 360));
      if (!Number.isFinite(length) || length > 20000 || dist + length > 1000000)
        throw Error("Vérifie la continuité et la longueur du GPX.");
      if (length < 0.01) continue;
      const incline =
        Number.isFinite(z) && Number.isFinite(h) ? (h - z) / length : 0;
      while (length > 0.0001) {
        const j = Math.floor(dist / 1000),
          m = Math.min((j + 1) * 1000 - dist, length);
        const part = (splits[j] ??= { meters: 0, gain: 0 });
        part.meters += m;
        part.gain += incline * m;
        dist += m;
        length -= m;
      }
    }
    if (dist < 50) throw Error("Il faut au moins 50 m de parcours.");
    if (splits.at(-1).meters < 0.5) splits.pop();
    for (const p of splits)
      p.weight =
        p.meters *
        (1 +
          Math.min(
            0.6,
            Math.max(-0.12, (p.gain / p.meters) * (p.gain > 0 ? 4 : 1.5)),
          ));
    const total = sum(splits, (p) => p.weight);
    let accum = 0;
    for (const p of splits) {
      p.seconds = (seconds * p.weight) / total;
      p.clock = accum += p.seconds;
    }
    return { splits, dist };
  }
  function prescribed(plan) {
    const note = [plan.name, plan.notes].join(" ");
    const km =
      Number(plan.km) ||
      Number(
        (
          note.match(
            /(?:^|\b(?:total|distance|prévu)\s*[:=]?\s*)(\d+(?:[.,]\d+)?)\s*km\b/i,
          )?.[1] || ""
        ).replace(",", "."),
      );
    const found = note.match(
      /(?:allure(?: moyenne| cible)?\s*[:=]?\s*|^)(\d{1,2})[:'’](\d{2})["”]?\s*(?:min)?\s*\/\s*km/i,
    );
    const pace = found && +found[2] < 60 ? +found[1] * 60 + +found[2] : 0;
    return {
      km,
      pace: /(?:\d+\s*[×x]\s*\d+|fractionné)/i.test(note)
        ? 0
        : pace || (km && plan.t ? plan.t / km : 0),
    };
  }
  function decode(s) {
    let lat = 0,
      lon = 0,
      i = 0;
    const out = [];
    function next() {
      let b,
        x = 0,
        k = 0;
      do {
        if (i >= s.length || k > 30) throw Error();
        b = s.charCodeAt(i++) - 63;
        if (b < 0 || b > 63) throw Error();
        x |= (b & 31) << k;
        k += 5;
      } while (b >= 32);
      return x & 1 ? ~(x >> 1) : x >> 1;
    }
    while (i < s.length) {
      lat += next();
      lon += next();
      if (Math.abs(lat) > 9000000 || Math.abs(lon) > 18000000) throw Error();
      out.push([lat / 1e5, lon / 1e5]);
    }
    return out;
  }
  return {
    shift,
    diff,
    sum,
    loads,
    equivalent,
    level,
    critical,
    kmPlan,
    prescribed,
    decode,
  };
})();
if (typeof module !== "undefined") module.exports = Train;
