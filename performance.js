// Display times consistently down to the second, including long races.
function clockTime(seconds) {
  const t = Math.round(seconds);
  return (
    (t >= 3600 ? Math.floor(t / 3600) + ":" : "") +
    pad(Math.floor(t / 60) % 60) +
    ":" +
    pad(t % 60)
  );
}
function runFigures(items) {
  return (
    '<div class="figures">' +
    items
      .map(
        ([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`,
      )
      .join("") +
    "</div>"
  );
}
function simulatedSensors(run) {
  const samples = [],
    heart = {},
    splits = [];
  const avg = run.t / run.km;
  for (let j = 0; j <= 360; j++) {
    const u = j / 360,
      a = 2 * Math.PI * u;
    const hr = Math.round(
      123 +
        26 * Math.min(u * 6, 1) +
        6 * Math.sin(a * 4) +
        3 * Math.cos(a * 15),
    );
    const radius =
      1 +
      0.22 * Math.sin(5 * a) +
      0.035 * Math.cos(23 * a) +
      0.025 * Math.sin(a * 31);
    const speed = 1000 / avg + 0.16 * Math.sin(a * 7) + 0.12 * Math.cos(a * 24);
    samples.push([
      run.t *
        (u +
          0.025 * Math.sin(a) * Math.cos(run.km) +
          0.007 * Math.sin(4 * a) +
          0.003 * Math.sin(8 * a)),
      run.km * u * 1000,
      hr,
      70 + 13 * Math.cos(a * 1.8) + 5 * Math.sin(6 * a),
      speed,
      85 + 4 * Math.sin(a * 4),
      48 + 0.012 * radius * Math.sin(a),
      2 + 0.025 * radius * Math.cos(a) + 0.002 * Math.sin(a * 6),
    ]);
    if (j) heart[hr] = (heart[hr] || 0) + run.t / 360;
  }
  for (let i = 0; i < run.km; i++) {
    const meters = Math.min(run.km - i, 1) * 1000;
    splits.push({
      meters,
      seconds: ((avg + Math.sin(i * 2) * 12) * meters) / 1000,
      hr: Math.round(133 + 18 * Math.min(i / 4, 1) + 3 * Math.sin(i)),
      gain: Math.cos(i) * 8,
    });
  }
  const scale = run.t / splits.reduce((a, b) => a + b.seconds, 0);
  splits.forEach((s) => (s.seconds *= scale));
  return {
    samples,
    splits,
    heart,
    laps:
      run.name === "Fractionné"
        ? Array.from({ length: 12 }, (_, i) => ({
            meters: i % 2 ? 200 : 400,
            seconds: i % 2 ? 85 + i : 91 + i * 0.8,
            hr: i % 2 ? 142 : 161 + i,
            gain: i % 3,
          }))
        : [],
    maxHr: 158,
    cadence: 85,
    elapsed: run.t + 32,
  };
}
function validMax(value) {
  return Number.isInteger(value) && value >= 100 && value <= 250;
}
function zoneTable(container, hist, max) {
  const bins = [0, 0, 0, 0, 0];
  for (const [hr, t] of Object.entries(hist))
    bins[
      [0.6, 0.7, 0.8, 0.9].filter(
        (v) => Number(hr) >= Math.ceil(max * v),
      ).length
    ] += t;
  const total = bins.reduce((a, b) => a + b, 0);
  const thresholds = [
    0,
    ...[0.6, 0.7, 0.8, 0.9].map((v) => Math.ceil(v * max)),
  ];
  container.innerHTML = bins
    .map((t, i) => {
      const pct = (100 * t) / total;
      const label =
        i === 0
          ? "&lt; " + thresholds[1]
          : i === 4
            ? "≥ " + thresholds[i]
            : thresholds[i] + "–" + (thresholds[i + 1] - 1);
      return `<div class="zoneLine" style="--ink:${["#81aaff", "#57eabc", "#fcd369", "#ff966f", "#ff6f94"][i]}"><b>Z${i + 1}</b><small>${label} bpm</small><span class="meter"><i style="width:${pct}%"></i></span><span>${clockTime(t)}</span><small>${Math.round(pct)} %</small></div>`;
    })
    .join("");
}
function attachZones(panel, heart) {
  if (!Object.keys(heart).length) return;
  panel.innerHTML = `<h3>Zones cardiaques</h3><form id="zones"><label>FC maximale (bpm)<input type="number" min="100" max="250" required value="${validMax(db.maxHr) ? db.maxHr : db.demo ? 190 : ""}" name="maxHr"></label><button>Appliquer</button></form><div id="bins"></div><small>Seuils à 60, 70, 80 et 90 % de ta FC maximale. Seul le temps mesuré est réparti, hors pauses identifiées et trous de plus de 30 secondes.</small>`;
  const form = panel.querySelector("form");
  function render() {
    const max = +form.elements.maxHr.value;
    if (validMax(max)) zoneTable(panel.querySelector("#bins"), heart, max);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    db.maxHr = +form.elements.maxHr.value;
    try {
      localStorage.runMetrics = JSON.stringify(db);
    } catch {
      alert("Stockage local indisponible.");
    }
    render();
  };
  render();
}
function projectRoute(samples) {
  const coords = samples.filter(
    (s) => Number.isFinite(s[6]) && Number.isFinite(s[7]),
  );
  if (coords.length < 2) return [];
  const cos = Math.cos((coords[0][6] * Math.PI) / 180);
  const x = coords.map((s) => s[7] * cos),
    y = coords.map((s) => s[6]);
  const mid = (a) => (Math.min(...a) + Math.max(...a)) / 2;
  const dx = Math.max(...x) - Math.min(...x),
    dy = Math.max(...y) - Math.min(...y);
  if (!dx && !dy) return [];
  const factor = Math.min(319 / dx, 188 / dy),
    cx = mid(x),
    cy = mid(y);
  return samples.map((s) =>
    Number.isFinite(s[6]) && Number.isFinite(s[7])
      ? [
          +(180 + (s[7] * cos - cx) * factor).toFixed(2),
          +(110 - (s[6] - cy) * factor).toFixed(2),
        ]
      : null,
  );
}
function drawSensors(el, samples) {
  const coords = projectRoute(samples);
  const route = coords.filter(Boolean);
  const columns = [
    [2, "Cardio", "bpm", "#ff7697"],
    [4, "Allure", "/km", colors[0]],
    [3, "Altitude", "m", colors[1]],
    [5, "Cadence", "pas/min", colors[2]],
  ].filter(([key]) =>
    samples.some((s) => Number.isFinite(s[key]) && (key === 3 || s[key] > 0)),
  );
  if (!columns.length && !route.length) return;
  const start = route.at(0),
    finish = route.at(-1);
  el.innerHTML = `<div class="sensorGrid">${route.length ? `<div class="routeMap"><span>Tracé GPS</span><svg viewBox="0 0 360 220" role="img" aria-label="Tracé, nord en haut"><polyline points="${route.join(" ")}" fill="none" stroke="#57eabc" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><circle cx="${start[0]}" cy="${start[1]}" r="6" fill="#57eabc" stroke="#101720" stroke-width="2"/><circle cx="${finish[0]}" cy="${finish[1]}" r="4" fill="#ff9971"/><circle id="pin" r="5" fill="#fff" stroke="#101720" stroke-width="2"/></svg></div>` : ""}
 <div class="sensorPlot"><div class="flex"><select aria-label="Mesure de la sortie">${columns.map(([, label]) => "<option>" + label + "</option>").join("") || "<option>Distance</option>"}</select><b class="push" id="reading"></b></div>
 <div id="sensorChart"></div><input type="range" min="0" max="${samples.length - 1}" value="0" aria-label="Explorer la séance"><div class="flex"><small id="cursor"></small><small class="push">Fin · ${clockTime(samples.at(-1)[0])}</small></div></div></div>`;
  const select = el.querySelector("select"),
    slider = el.querySelector("input"),
    chart = el.querySelector("#sensorChart");
  function plot() {
    const [key, , unit, ink] = columns[select.selectedIndex] || [
      1,
      "Distance",
      "m",
      colors[0],
    ];
    const ys = samples.map((s) =>
      Number.isFinite(s[key]) && (key === 3 || s[key] > 0)
        ? key === 4
          ? 1000 / s[key]
          : key === 5
            ? s[key] * 2
            : s[key]
        : null,
    );
    const vals = ys.filter((v) => v != null);
    const low = Math.min(...vals),
      high = Math.max(...vals);
    const x = (i) => (i * 500) / (samples.length - 1);
    const y = (v) => 138 - 120 * ((v - low) / (high - low || 1));
    let d = "",
      pen = false;
    ys.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += (pen ? "L" : "M") + x(i).toFixed(2) + " " + y(v).toFixed(2);
      pen = true;
    });
    chart.innerHTML = `<svg viewBox="0 0 500 154" preserveAspectRatio="none"><path d="M0 18H500 M0 78H500 M0 138H500" stroke="#303b4b" stroke-dasharray="4 4"/><path d="${d}" stroke="${ink}" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/><path id="cross" stroke="#eef3fc" stroke-dasharray="5 3"/></svg>`;
    function update() {
      const i = +slider.value,
        v = ys[i],
        s = samples[i];
      el.querySelector("#reading").textContent =
        v === null
          ? "—"
          : (key === 4 ? time(v, true) : Math.round(v)) + " " + unit;
      el.querySelector("#cursor").textContent =
        clockTime(s[0]) +
        (Number.isFinite(s[1]) ? " · " + num(s[1] / 1000) + " km" : "");
      el.querySelector("#cross").setAttribute("d", "M" + x(i) + " 0V154");
      const pin = el.querySelector("#pin");
      if (pin) {
        pin.style.display = coords[i] ? "" : "none";
        if (coords[i]) {
          pin.setAttribute("cx", coords[i][0]);
          pin.setAttribute("cy", coords[i][1]);
        }
      }
    }
    slider.oninput = update;
    chart.onpointerdown = chart.onpointermove = (e) => {
      if (e.pointerType === "touch" && e.type === "pointermove") return;
      const box = chart.getBoundingClientRect();
      slider.value = Math.round(
        ((e.clientX - box.left) / box.width) * (samples.length - 1),
      );
      update();
    };
    update();
  }
  select.onchange = plot;
  plot();
}
function showSplits(rows) {
  if (!rows.length) return "";
  const pace = (s) => (s.seconds * 1000) / s.meters,
    fastest = Math.min(...rows.filter((s) => s.meters >= 980).map(pace));
  const barMax = Math.max(...rows.map((s) => 1 / pace(s)));
  return `<h3>Temps de passage</h3><div class="splitRow"><small>Km</small><small>Durée</small><small>Allure</small><small>Vitesse</small><small>Alt. ±</small><small>FC</small></div>${rows.map((r, j) => `<div class="splitRow"><b>${r.meters < 980 ? num(r.meters / 1000) : j + 1}</b><span>${clockTime(r.seconds)}</span><span>${time(pace(r), true)}</span><span class="meter" style="--ink:${pace(r) === fastest ? colors[0] : colors[1]}"><i style="width:${100 / pace(r) / barMax}%"></i></span><span>${Number.isFinite(r.gain) ? (r.gain > 0 ? "+" : "") + Math.round(r.gain) : "—"}</span><span>${bpm(r.hr) || "—"}</span></div>`).join("")}<small>Allure en min/km, variation d’altitude en mètres et FC en bpm. Le vert indique le kilomètre complet le plus rapide.</small>`;
}
function workoutLaps(laps) {
  if (!laps || laps.length < 2) return "";
  return `<details class="lapTable"><summary>Tours enregistrés · ${laps.length}</summary><div class="splitRow"><small>Tour</small><small>Mètres</small><small>Durée</small><small>Min/km</small><small>D+</small><small>FC</small></div>${laps.map((l, i) => `<div class="splitRow"><b>${i + 1}</b><span>${Math.round(l.meters)}</span><span>${clockTime(l.seconds)}</span><span>${time((1000 * l.seconds) / l.meters, true)}</span><span>${Number.isFinite(l.gain) ? Math.round(l.gain) : "—"}</span><span>${bpm(l.hr) || "—"}</span></div>`).join("")}</details>`;
}
async function sensors(r, el) {
  const id =
    typeof r.external === "string" && /^strava-\d+$/.test(r.external)
      ? r.external.slice(7)
      : null;
  if (!canReplay(r)) {
    el.innerHTML =
      '<small class="note">Les courbes et le tracé sont disponibles pour les sorties synchronisées depuis Strava dans la version privée.</small>';
    return;
  }
  el.innerHTML = "<p>Chargement des données de la sortie…</p>";
  try {
    const data = await readSession(r);
    if (!el.isConnected || !modal.open) return;
    const { samples, splits, heart } = data;
    const extras = [
      ["Temps écoulé", data.elapsed ? clockTime(data.elapsed) : null],
      ["FC maximale", bpm(data.maxHr) ? bpm(data.maxHr) + " bpm" : null],
      [
        "Cadence",
        data.cadence ? Math.round(2 * data.cadence) + " pas/min" : null,
      ],
      ["Énergie", data.calories ? Math.round(data.calories) + " kcal" : null],
    ].filter(([, v]) => v);
    el.innerHTML =
      (extras.length ? runFigures(extras) : "") +
      '<div class="streams"></div><div class="zones"></div>' +
      sessionBests(data) +
      workoutLaps(data.laps) +
      showSplits(splits) +
      (id
        ? `<p><a target="_blank" rel="noopener noreferrer" href="https://www.strava.com/activities/${id}">Voir sur Strava</a></p>`
        : "") +
      (!samples.length && !splits.length
        ? "<p>Aucune série détaillée disponible pour cette activité.</p>"
        : "");
    if (samples.length > 1) drawSensors(el.querySelector(".streams"), samples);
    attachZones(el.querySelector(".zones"), heart);
  } catch (e) {
    el.textContent = "Détails indisponibles. " + e.message;
  }
}
function detail(i) {
  const r = runs[i];
  const plan = plannedRuns(r.date).find((p) => matched(p) === r);
  const metrics = [
    ["Distance", num(r.km) + " km"],
    ["Durée", clockTime(r.t)],
    ["Allure", time(r.t / r.km, true) + " /km"],
    ["Dénivelé +", r.up + " m"],
    ["FC moyenne", bpm(r.hr) ? bpm(r.hr) + " bpm" : "—"],
    ["Effort", r.rpe ? esc(r.rpe) + "/10" : "—"],
  ];
  openBox(
    esc(r.name),
    `<p>${date(r.date, true)} · ${db.demo ? "Démonstration · signaux simulés" : esc(r.source || "Saisie manuelle")}</p>
 ${runFigures(metrics)}${plan ? `<p>Prévu · ${esc(plan.name)} · ${summary(plan)}</p>` : ""}
 ${r.note ? `<p>${esc(r.note)}</p>` : ""}
 ${autoReview(r)}${assignGear(r, i)}
 ${db.demo ? "" : `<div class="actions"><button onclick="add(${i})">Modifier</button><button id="remove">Supprimer</button></div>`}
 ${canReplay(r) ? `<div class="detailLab"><button onclick="openStudio(${i})">${icon("play")} Rejouer</button><button onclick="openStudio(${i},3)">Analyser les tours</button></div>` : ""}
 <div id="sensorBody"></div>`,
  );
  modal.className = "analysisDialog";
  if (!db.demo)
    $("#remove").onclick = () => {
      if (
        confirm(
          "Supprimer cette sortie du navigateur ? Une sortie liée à Strava pourra revenir à la prochaine synchronisation.",
        )
      ) {
        const idx = db.runs.findIndex((item) => item.id === r.id);
        if (idx < 0) return;
        db.runs.splice(idx, 1);
        for (const p of db.plans) if (p.runId === r.id) delete p.runId;
        save();
      }
    };
  sensors(r, $("#sensorBody"));
}
const effort = (r) => Number.isInteger(r.rpe) && r.rpe >= 1 && r.rpe <= 10;
const loadFor = (list) =>
  Math.round(list.filter(effort).reduce((s, r) => s + (r.t * r.rpe) / 60, 0));
const inPeriod = (a, b) => {
  const from = ago(b),
    to = ago(a);
  return runs.filter((r) => r.date >= from && r.date <= to);
};
let analysisMetric = 0,
  selectedWeek = 0;
function weekSummary(index) {
  const rows = inPeriod(index * 7, index * 7 + 6),
    [km, t, pace, up] = totals(rows);
  const withHr = rows.filter((r) => bpm(r.hr)),
    rated = rows.filter(effort);
  const hr = withHr.length
    ? Math.round(withHr.reduce((s, r) => s + r.hr * r.t, 0) / totals(withHr)[1])
    : null;
  return {
    rows,
    km,
    t,
    pace,
    up,
    hr,
    rated,
    load: rated.length ? loadFor(rated) : null,
    from: ago(index * 7 + 6),
    to: ago(index * 7),
  };
}
function insights() {
  const data = Array.from({ length: 12 }, (_, i) => weekSummary(11 - i)),
    recent = inPeriod(0, 27);
  const metrics = [
    ["Distance", "km", "km"],
    ["Charge", "load", "UA"],
    ["FC moyenne", "hr", "bpm"],
    ["Allure", "pace", "/km"],
    ["Dénivelé", "up", "m"],
  ];
  const [, key, unit] = metrics[analysisMetric];
  const show = (v) =>
    v == null || (key === "pace" && !v)
      ? "—"
      : (key === "pace" ? time(v, true) : num(v)) + " " + unit;
  const max = Math.max(1, ...data.map((w) => w[key]));
  const w = data[11 - selectedWeek];
  const tasks = plans().filter((p) => p.date >= ago(27) && p.date <= ago(0));
  const completed = tasks.filter(matched);
  const total = totals(recent);
  const days = new Set(recent.map((r) => r.date)).size;
  const rated = recent.filter(effort);
  const previous = inPeriod(28, 55),
    prevKm = totals(previous)[0];
  const variation = prevKm
    ? Math.round((100 * (total[0] - prevKm)) / prevKm)
    : null;
  return `<section class="summaryBlock"><div class="flex"><h2>Les 28 derniers jours</h2><button class="link push" onclick="moveWeek(0)">Planning</button></div>
 ${runFigures([
   ["Volume", num(total[0]) + " km"],
   [
     "Sur 28 j précédents",
     variation == null ? "—" : (variation > 0 ? "+" : "") + variation + " %",
   ],
   ["Jours courus", days + " / 28"],
   ["Durée", time(total[1])],
   [
     "Plan réalisé",
     tasks.length ? completed.length + " / " + tasks.length : "—",
   ],
   ["Charge renseignée", rated.length ? num(loadFor(rated)) + " UA" : "—"],
 ])}</section>
 <div class="insightGrid"><section><div class="flex"><h2>Évolution sur 12 semaines</h2><select aria-label="Mesure hebdomadaire" class="push" onchange="analysisMetric=this.selectedIndex;go(4)">${metrics.map(([label], i) => `<option ${i === analysisMetric ? "selected" : ""}>${label}</option>`).join("")}</select></div>
 <div class="weekBars">${data.map((v, i) => `<button aria-label="Du ${date(v.from)} au ${date(v.to)}, ${show(v[key])}" title="${date(v.from)} · ${show(v[key])}" aria-pressed="${11 - i === selectedWeek}" onclick="selectedWeek=${11 - i};go(4)"><i style="height:${v[key] ? Math.max(3, (100 * v[key]) / max) : 1}%"></i><small>${i % 2 === 0 ? date(v.from) : ""}</small></button>`).join("")}</div>
 <div class="flex"><b>${date(w.from)} – ${date(w.to)}</b><b class="push mint">${show(w[key])}</b></div>
 ${runFigures([
   ["Sorties", w.rows.length],
   ["Durée", time(w.t)],
   ["Distance", num(w.km) + " km"],
   ["Allure", w.pace ? time(w.pace, true) + " /km" : "—"],
   ["FC moyenne", w.hr ? w.hr + " bpm" : "—"],
   ["Charge", w.load == null ? "—" : w.load + " UA"],
 ])}
 ${w.rows.map((r) => compactRun(r)).join("") || "<p>Aucune sortie sur cette période.</p>"}
 <small class="note">Semaines glissantes. FC pondérée par la durée des sorties avec cardio. Charge calculée pour ${w.rated.length} sortie(s) sur ${w.rows.length}.</small></section>
 <section><h2>Ressenti et charge</h2><p class="muted">Pour chaque séance, note la difficulté globale de 1 à 10. La durée en minutes multipliée par cette note donne la charge en unités arbitraires (UA).</p>
 <div class="coverage"><b>${rated.length} / ${recent.length}</b> sorties notées sur 28 jours</div>
 ${
   recent
     .filter((r) => !effort(r))
     .slice(0, 5)
     .map((r) => compactRun(r, true))
     .join("") || "<p>Aucun ressenti à compléter.</p>"
 }
 <small class="note">Une séance sans note est exclue du calcul. La charge ne mesure pas directement ta fatigue.</small>
 <button class="outline" onclick="offset=0;report()">${icon("clipboard-list")} Préparer le bilan coach</button></section>
 </div>${consistency()}`;
}
function compactRun(r, edit = false) {
  return `<button class="miniRow" onclick="${edit ? "add" : "detail"}(${runs.indexOf(r)})"><span><small>${date(r.date)}</small>${esc(r.name)}</span><b>${num(r.km)} km</b>${icon(edit ? "pencil" : "chevron-right")}</button>`;
}
function consistency() {
  const count = 91,
    grid = Array.from({ length: count }, (_, i) => ago(count - 1 - i));
  const values = grid.map((d) => totals(doneRuns(d))[0]);
  return `<section class="heat"><div class="flex"><h2>Régularité</h2><small class="push">${values.filter(Boolean).length} jours de course sur 91</small></div>
 <div class="cells">${grid.map((d, i) => `<button style="--level:${values[i] ? Math.min(100, 24 + values[i] * 4) : 0}%" title="${date(d)} · ${num(values[i])} km" aria-label="${date(d)} · ${num(values[i])} km" onclick="focusWeek('${d}');go(3)"></button>`).join("")}</div>
 <div class="flex"><small>${date(grid[0])}</small><small class="push">Plus la teinte est claire, plus la distance est longue.</small></div></section>`;
}
const raceDistances = [
  [5, "5 km"],
  [10, "10 km"],
  [21.0975, "Semi-marathon"],
  [42.195, "Marathon"],
];
const validRace = (r) =>
  r &&
  typeof r.name === "string" &&
  validDay(r.date) &&
  Number.isFinite(r.km) &&
  r.km > 0 &&
  r.km <= 500 &&
  Number.isInteger(r.t) &&
  r.t > 0 &&
  r.t <= 604800;
const raceDays = (r) =>
  Math.round((Date.parse(r.date) - Date.parse(ago(0))) / 86400000);
const raceDateLabel = (r) =>
  raceDays(r) > 0
    ? "J−" + raceDays(r)
    : raceDays(r) === 0
      ? "Aujourd’hui"
      : "Terminée";
function raceBox() {
  const r = db.race || {};
  openBox(
    "Objectif de course",
    `<form id="raceForm"><label>Épreuve<input name="title" maxlength="80" required placeholder="Nom de la course" value="${esc(r.name || "")}"></label><label>Date<input type="date" name="date" required value="${r.date || ""}"></label>
 <label>Distance en km<input type="number" step="any" min=".01" max="500" required name="km" value="${r.km || 10}"></label><div class="preset">${raceDistances.map(([d, l]) => `<button type="button" class="link" onclick="this.form.elements.km.value=${d}">${l}</button>`).join("")}</div>
 <label>Temps visé (h:mm:ss)<input name="time" required pattern="[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]" placeholder="0:45:00" value="${r.t ? raceClock(r.t) : ""}"></label>
 <button class="primary">Enregistrer mon objectif</button></form>
 ${r.name ? '<button id="clearRace">Retirer mon objectif</button>' : ""}`,
  );
  $("#raceForm").onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const goal = {
      km: +v.km,
      t: readClock(v.time),
      name: v.title.trim(),
      date: v.date,
    };
    if (!validRace(goal) || !goal.name) return alert("Vérifie les champs.");
    db.race = goal;
    save();
  };
  if (r.name)
    $("#clearRace").onclick = () => {
      if (confirm("Retirer cet objectif ?")) {
        delete db.race;
        save();
      }
    };
}
const raceClock = (t) =>
  Math.floor(t / 3600) + ":" + pad(Math.floor(t / 60) % 60) + ":" + pad(t % 60);
const readClock = (s) => s.split(":").reduce((n, v) => n * 60 + Number(v), 0);
function racePanel() {
  const r = db.race;
  return `<section class="racePanel"><div class="flex"><span class="icon" style="--c:#57eabc">${icon("flag")}</span><h2>${r ? esc(r.name) : "Prochaine compétition"}</h2><button class="link push" onclick="raceBox()">${r ? "Modifier" : "Définir un objectif"}</button></div>
 ${
   r
     ? `<p>${date(r.date, true)} · ${raceDateLabel(r)}</p>` +
       runFigures([
         ["Distance", num(r.km) + " km"],
         ["Objectif", clockTime(r.t)],
         ["Allure cible", time(r.t / r.km, true) + " /km"],
       ]) +
       `<details><summary>Temps de passage à allure constante</summary>${Array.from(
         { length: Math.ceil(r.km / (r.km > 15 ? 5 : 1)) },
         (_, j) => Math.min(r.km, (j + 1) * (r.km > 15 ? 5 : 1)),
       )
         .map(
           (k) =>
             `<div class="passage"><span>${num(k)} km</span><b>${clockTime((r.t * k) / r.km)}</b></div>`,
         )
         .join("")}</details>`
     : "<p>Choisis ta course et ton chrono pour préparer tes temps de passage.</p>"
 }</section>`;
}
function races() {
  return (
    racePanel() +
    `<section class="predict"><h2>Estimer mes chronos</h2><p>Choisis une compétition courue à fond ou saisis un chrono de référence.</p>
 <form id="predictor"><label>Sortie de référence<select id="reference"><option value="">Saisie libre</option>${runs.map((r, i) => `<option value="${i}">${date(r.date, true)} · ${esc(r.name)} · ${num(r.km)} km</option>`).join("")}</select></label>
 <div class="fields"><label>Distance (km)<input name="km" type="number" min=".01" max="500" step="any" required value="${db.demo ? "10" : ""}"></label>
 <label>Chrono (h:mm:ss)<input name="time" required pattern="[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]" value="${db.demo ? "0:47:00" : ""}" placeholder="0:45:00"></label></div>
 <button class="primary">Calculer mes estimations</button></form>
 <div id="estimates"></div><small class="note">Formule de Riegel, exposant 1,06. Le terrain, la météo et la préparation spécifique ne sont pas pris en compte. Les estimations sont moins fiables quand les distances sont très différentes.</small></section><h2 class="sectionHead">Records sur sorties entières</h2>`
  );
}
function initPredictor() {
  const f = $("#predictor"),
    v = f.elements;
  $("#reference").onchange = (e) => {
    const r = runs[e.target.value];
    v.km.value = r?.km || "";
    v.time.value = r ? raceClock(Math.round(r.t)) : "";
    $("#estimates").innerHTML = "";
    if (r) compute();
  };
  function compute() {
    const seconds = readClock(v.time.value);
    if (!seconds || !(+v.km.value > 0)) {
      $("#estimates").textContent = "Indique un chrono supérieur à zéro.";
      return;
    }
    $("#estimates").innerHTML = raceDistances
      .map(([km, label]) => {
        const t = seconds * (km / +v.km.value) ** 1.06;
        return `<div class="passage"><span>${label}</span><small>${time(t / km, true)} /km</small><b class="mint">${clockTime(t)}</b></div>`;
      })
      .join("");
  }
  f.oninput = () => $("#estimates").replaceChildren();
  f.onsubmit = (e) => {
    e.preventDefault();
    compute();
  };
  if (db.demo) compute();
}
function latestBlock() {
  const r = runs[0];
  if (!r) return "";
  const goal = db.race;
  return `<div class="focusGrid">
 <button class="latest" onclick="detail(0)">
 <svg class="terrain" viewBox="0 0 680 180" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="tint"><stop stop-color="#57eabc" stop-opacity="0"/><stop offset="1" stop-color="#57eabc" stop-opacity=".46"/></linearGradient></defs><g fill="none" stroke="url(#tint)" stroke-width=".85">${Array.from({ length: 42 }, (_, i) => `<path d="M${120 + i * 12} -20 Q${420 + i * 6} 12 ${400 + i * 9} 72 T${260 + i * 9} 200"/>`).join("")}</g></svg>
 <span class="eyebrow">${icon("activity")} Dernière sortie · ${date(r.date)}</span>
 <b>${esc(r.name)}</b>
 <span class="headlineStats"><span>${num(r.km)} <small>km</small></span><span>${clockTime(r.t)}</span><span>${time(r.t / r.km, true)} <small>/km</small></span>${bpm(r.hr) ? `<span>${bpm(r.hr)} <small>bpm</small></span>` : ""}</span>
 <span class="inspect">Analyser la sortie ${icon("chart-no-axes-combined")}</span>
 </button>
 <div class="focusSide">${nextSession() || `<button class="next" onclick="moveWeek(0)"><span class="icon">${icon("calendar-days")}</span><div><small>Planning du coach</small><b>Voir ma semaine</b></div></button>`}
 <button class="next raceNext" onclick="${goal ? "go(2)" : "raceBox()"}"><span class="icon">${icon("flag")}</span><div><small>${goal ? raceDateLabel(goal) + " · " + date(goal.date, true) : "Compétition"}</small><b>${goal ? esc(goal.name) : "Définir un objectif"}</b></div><span class="push">${goal ? time(goal.t / goal.km, true) + " /km" : icon("plus")}</span></button></div></div>`;
}
let filter = { text: "", distance: "", order: "date", start: "", end: "" },
  comparison = [];
function historyControls() {
  const years = [...new Set(runs.map((r) => r.date.slice(0, 4)))];
  return `<div class="yearBar"><label>Historique <select id="yearFilter" aria-label="Année des activités"><option value="">Toutes les années</option><option value="custom" hidden>Dates choisies</option>${years.map((y) => `<option value="${y}">${y}</option>`).join("")}</select></label>
  ${runs.length ? `<small>Du ${date(runs.at(-1).date, true)} au ${date(runs[0].date, true)}</small>` : ""}</div><div class="historyFilters">
 <input id="findRun" type="search" placeholder="Rechercher une sortie" aria-label="Rechercher une sortie" value="${esc(filter.text)}">
 <select aria-label="Distance" id="kmFilter"><option value="">Toute distance</option><option value="5">Moins de 5 km</option><option value="10">5 à moins de 10 km</option><option value="20">10 à moins de 20 km</option><option value="long">20 km et plus</option></select>
 <select aria-label="Trier par" id="sort"><option value="date">Plus récentes</option><option value="oldest">Plus anciennes</option><option value="km">Plus longues</option><option value="t">Durée décroissante</option><option value="pace">Meilleure allure</option></select>
 <label>Du<input type="date" id="from" value="${filter.start}"></label><label>Au<input type="date" id="to" value="${filter.end}"></label>
 <button class="link" onclick="resetSearch()">Réinitialiser</button></div>
 <div class="compareBar"><small id="found"></small><button class="link" id="compareRuns" onclick="compareRuns()"></button></div><div id="results"></div>`;
}
function resetSearch() {
  filter = { text: "", distance: "", order: "date", start: "", end: "" };
  comparison = [];
  limit = 50;
  go(1);
}
function runRow(r, index, check = false) {
  const key = check
    ? `<input type="checkbox" class="pick" aria-label="Comparer ${esc(r.name)} du ${date(r.date, true)}" onchange="pickRun(${index},this)" ${comparison.includes(r) ? "checked" : ""}>`
    : "";
  return `<div class="activityLine">${key}<button class="row" onclick="detail(${index})"><div class="flex"><span class="icon" style="--c:${colors[index % 4]}">${icon("footprints")}</span><div>${esc(r.name)}<small>${date(r.date, true)}${r.source ? " · " + esc(r.source) : ""}</small></div></div>
 <div>${num(r.km)} km<small>Distance</small></div><div>${clockTime(r.t)}<small>Durée</small></div><div>${time(r.t / r.km, true)} /km<small>Allure</small></div><div>${r.up} m<small>Dénivelé +</small></div>${icon("chevron-right")}</button></div>`;
}
function pickRun(i, box) {
  if (box.checked && comparison.length === 2) {
    box.checked = false;
    return;
  }
  comparison = box.checked
    ? [...comparison, runs[i]]
    : comparison.filter((r) => r !== runs[i]);
  compareButton();
}
function compareButton() {
  $("#compareRuns").textContent = "Comparer (" + comparison.length + "/2)";
  $("#compareRuns").disabled = comparison.length !== 2;
  document
    .querySelectorAll(".pick")
    .forEach((el) => (el.disabled = comparison.length === 2 && !el.checked));
}
function compareRuns() {
  const [a, b] = comparison;
  if (!a || !b) return;
  openBox(
    "Comparer deux sorties",
    `<div class="duel"><small>Mesure</small>${comparison.map((r) => `<span>${esc(r.name)}<small>${date(r.date, true)}</small></span>`).join("")}
 ${[
   ["Distance", (r) => num(r.km) + " km"],
   ["Durée", (r) => clockTime(r.t)],
   ["Allure", (r) => time(r.t / r.km, true) + " /km"],
   ["Dénivelé +", (r) => r.up + " m"],
   ["FC moy.", (r) => (bpm(r.hr) ? bpm(r.hr) + " bpm" : "—")],
   ["Ressenti", (r) => (effort(r) ? r.rpe + "/10" : "—")],
 ]
   .map(
     ([label, fn]) => `<small>${label}</small><b>${fn(a)}</b><b>${fn(b)}</b>`,
   )
   .join("")}</div>
 <p>Écart d’allure · ${Math.round(Math.abs(a.t / a.km - b.t / b.km))} s/km</p>${canReplay(a) && canReplay(b) ? `<button class="primary" onclick="openStudio(${runs.indexOf(a)},0,${runs.indexOf(b)})">Rejouer les deux sorties</button>` : ""}`,
  );
  modal.className = "wide";
}
function bindHistory() {
  comparison = comparison.filter((r) => runs.includes(r));
  $("#kmFilter").value = filter.distance;
  $("#sort").value = filter.order;
  function show() {
    const year = filter.start.slice(0, 4);
    $("#yearFilter").value =
      filter.start === year + "-01-01" && filter.end === year + "-12-31"
        ? year
        : filter.start || filter.end
          ? "custom"
          : "";
    const q = clean(filter.text);
    const selected = runs
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          (!q || clean([r.name, r.source, r.note].join(" ")).includes(q)) &&
          (!filter.start || r.date >= filter.start) &&
          (!filter.end || r.date <= filter.end) &&
          (!filter.distance ||
            (filter.distance === "long"
              ? r.km >= 20
              : r.km < +filter.distance &&
                r.km >= { 5: 0, 10: 5, 20: 10 }[filter.distance])),
      );
    if (filter.order !== "date")
      selected.sort(({ r: a }, { r: b }) =>
        filter.order === "oldest"
          ? a.date.localeCompare(b.date)
          : filter.order === "pace"
            ? a.t / a.km - b.t / b.km
            : b[filter.order] - a[filter.order],
      );
    const sum = totals(selected.map((o) => o.r));
    comparison = comparison.filter((r) => selected.some((o) => o.r === r));
    $("#found").textContent =
      selected.length + " sorties · " + num(sum[0]) + " km · " + time(sum[1]);
    $("#results").innerHTML =
      selected
        .slice(0, limit)
        .map(({ r, i }) => runRow(r, i, true))
        .join("") +
        (limit < selected.length
          ? '<button id="moreRows">Afficher plus</button>'
          : "") || "<p>Aucune sortie pour ces critères.</p>";
    if ($("#moreRows"))
      $("#moreRows").onclick = () => {
        limit += 50;
        show();
      };
    lucide.createIcons();
    compareButton();
  }
  $("#yearFilter").onchange = (e) => {
    const year = e.target.value;
    $("#from").value = filter.start = year ? year + "-01-01" : "";
    $("#to").value = filter.end = year ? year + "-12-31" : "";
    limit = 50;
    show();
  };
  for (const [id, key] of Object.entries({
    findRun: "text",
    kmFilter: "distance",
    sort: "order",
    from: "start",
    to: "end",
  })) {
    $("#" + id).oninput = (e) => {
      filter[key] = e.target.value;
      limit = 50;
      show();
    };
  }
  show();
}
