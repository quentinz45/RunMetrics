// Functions shared by the private Worker and the dashboard. Distances are metres, time is in seconds.
const RunMath = (() => {
  const distances = [
    400, 800, 1000, 1609.344, 3000, 5000, 10000, 15000, 21097.5, 42195,
  ];
  function median(values) {
    const a = values
        .filter(Number.isFinite)
        .slice()
        .sort((x, y) => x - y),
      n = a.length;
    return n ? (a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2 : null;
  }
  // A best interval on a piecewise linear trajectory has a start OR finish at a knot.
  // Scan both sets. At a stop, use the last departure and the first arrival time.
  function bests(times, meters) {
    const out = {};
    if (!times?.length || times.length !== meters?.length) return out;
    function scan(a, b) {
      for (const size of distances) {
        if (meters[b] - meters[a] < size) break;
        let l = a,
          h = a + 1;
        function consider(from, to, start) {
          const dt = to - from;
          if (dt > 0 && (!out[size] || dt < out[size].seconds))
            out[size] = { seconds: dt, start };
        }
        for (let i = a; i <= b; i++) {
          const target = meters[i] + size;
          while (h <= b && meters[h] < target) h++;
          if (h <= b) {
            const frac = (target - meters[h - 1]) / (meters[h] - meters[h - 1]);
            consider(
              times[i],
              times[h - 1] + frac * (times[h] - times[h - 1]),
              meters[i],
            );
          }
          const start = meters[i] - size;
          if (start < meters[a]) continue;
          while (l + 1 < i && meters[l + 1] <= start) l++;
          const frac = (start - meters[l]) / (meters[l + 1] - meters[l]);
          consider(
            times[l] + frac * (times[l + 1] - times[l]),
            times[i],
            start,
          );
        }
      }
    }
    let a = null;
    for (let i = 0; i < times.length; i++) {
      const good =
        Number.isFinite(times[i]) &&
        Number.isFinite(meters[i]) &&
        meters[i] >= 0;
      const dt = times[i] - times[i - 1],
        dx = meters[i] - meters[i - 1];
      if (
        a !== null &&
        (!good || dt <= 0 || dx < 0 || dt > 30 || dx > dt * 13)
      ) {
        scan(a, i - 1);
        a = null;
      }
      if (a === null && good) a = i;
    }
    if (a !== null) scan(a, times.length - 1);
    for (const record of Object.values(out)) {
      record.seconds = Math.round(record.seconds * 100) / 100;
      record.start = Math.round(record.start);
    }
    return out;
  }
  function track(samples) {
    const clean = [];
    for (const s of samples) {
      const last = clean.at(-1);
      if (
        Number.isFinite(s[0]) &&
        Number.isFinite(s[1]) &&
        (!last || (s[0] > last[0] && s[1] >= last[1]))
      )
        clean.push(s);
    }
    if (clean.length < 2) return [];
    const [t, d] = clean[0];
    return clean.map((s) => [s[0] - t, s[1] - d, ...s.slice(2)]);
  }
  function atDistance(trace, d) {
    if (!trace.length || d < 0 || d > trace.at(-1)[1]) return null;
    let lo = 0,
      hi = trace.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (trace[mid][1] >= d) hi = mid;
      else lo = mid + 1;
    }
    if (!lo) return [...trace[0]];
    const a = trace[lo - 1],
      b = trace[lo],
      f = (d - a[1]) / (b[1] - a[1]);
    return b.map((v, i) =>
      Number.isFinite(v) && Number.isFinite(a[i])
        ? a[i] + (v - a[i]) * f
        : null,
    );
  }
  // Compare average speed per heartbeat on two equal-duration moving portions.
  function efficiency(trace, trim) {
    const pieces = [];
    let total = 0;
    for (let i = 1; i < trace.length; i++) {
      const a = trace[i - 1],
        b = trace[i],
        dt = b[0] - a[0],
        dx = b[1] - a[1];
      if (!(dt > 0 && dt <= 30 && dx > 0 && dx / dt <= 10) || b[8] === false)
        continue;
      pieces.push({ at: total, dt, speed: dx / dt, hr: b[2] });
      total += dt;
    }
    if (total - 2 * trim < 1200) return null;
    function portion(start, end) {
      let t = 0,
        beats = 0,
        dist = 0;
      for (const p of pieces) {
        const sec = Math.min(end, p.at + p.dt) - Math.max(start, p.at);
        if (sec <= 0 || !Number.isFinite(p.hr) || p.hr < 40 || p.hr > 245)
          continue;
        t += sec;
        beats += p.hr * sec;
        dist += p.speed * sec;
      }
      if (t < 0.9 * (end - start)) return null;
      return { hr: beats / t, pace: (1000 * t) / dist, ratio: dist / beats };
    }
    const first = portion(trim, total / 2),
      last = portion(total / 2, total - trim);
    if (!first || !last) return null;
    return { first, last, drift: (1 - last.ratio / first.ratio) * 100 };
  }
  function repeats(rows) {
    if (rows.length < 2) return null;
    const paces = rows.map((r) => (r.seconds * 1000) / r.meters);
    const mean = paces.reduce((a, b) => a + b, 0) / paces.length;
    const spread = Math.sqrt(
      paces.reduce((s, p) => s + (p - mean) ** 2, 0) / paces.length,
    );
    const n = Math.max(1, Math.floor(rows.length / 3));
    return {
      paces,
      mean,
      cv: (spread / mean) * 100,
      delta: median(paces.slice(-n)) - median(paces.slice(0, n)),
      n,
    };
  }
  return { distances, median, bests, track, atDistance, efficiency, repeats };
})();
if (typeof module !== "undefined" && module.exports) module.exports = RunMath;
