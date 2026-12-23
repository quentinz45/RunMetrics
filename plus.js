const spaces = [
  ["Assistant", "sparkles", "Tes tendances et ton dernier débrief"],
  ["Forme", "activity", "Charge, fraîcheur et journal de récupération"],
  ["Laboratoire", "flask-conical", "Vitesse critique et potentiel de course"],
  ["Compétition", "flag", "Stratégie de course et ravitaillement"],
  ["Chaussures", "footprints", "Rotation, kilométrage et performances"],
  ["Parcours", "map", "Carte thermique et itinéraires habituels"],
  ["Ma carrière", "medal", "Saisons et records personnels"],
];
const demoExtra = { wellness: {}, shoes: [] };
const extra = () =>
  db.demo ? demoExtra : (db.extra ??= { wellness: {}, shoes: [] });
function restoreExtra(o) {
  const data = { wellness: {}, shoes: [] };
  if (Array.isArray(o?.shoes))
    data.shoes = o.shoes.filter(
      (s) =>
        typeof s?.name === "string" &&
        typeof s.id === "string" &&
        Number.isFinite(s.start) &&
        Number.isFinite(s.max) &&
        s.max > 0,
    );
  for (const [d, w] of Object.entries(o?.wellness || {}))
    if (validDay(d) && w && typeof w === "object")
      data.wellness[d] = Object.fromEntries(
        wFields.map(([key]) => [
          key,
          key === "text"
            ? String(w.text || "")
            : Number.isFinite(w[key])
              ? w[key]
              : null,
        ]),
      );
  return data;
}
const round = (x) => num(Math.round(x * 10) / 10);
const toolLinks = () =>
  spaces
    .map(
      ([name, ic], i) =>
        `<button data-tool="${i + 6}" onclick="enterSpace(${i + 6})">${icon(ic)}${name}</button>`,
    )
    .join("");
function enterSpace(i) {
  if (modal.open) modal.close();
  go(i);
}
function showTools() {
  openBox(
    "Mes outils",
    `<div class="spaceMenu">${toolLinks()}<button onclick="enterSpace(3)">${icon("calendar-days")}Coach</button></div>`,
  );
}
function renderSuite(p) {
  document.body.dataset.view = p;
  $("#suite").innerHTML = `<small>Mes outils</small>${toolLinks()}`;
  document
    .querySelectorAll("nav button,[data-tool]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        p === Number(b.dataset.page ?? b.dataset.tool),
      ),
    );
}
function shortcut(p) {
  const [title, ic, desc] = spaces[p - 6];
  return `<button class="shortcut" onclick="go(${p})">${icon(ic)}<span>${title} · ${desc}</span>${icon("arrow-up-right")}</button>`;
}
function renderPlus(p) {
  const [title, ic, desc] = spaces[p - 6];
  main.innerHTML = `<div class="top flex"><div><h1>${title}</h1><p>${db.demo ? "Démonstration · " : ""}${desc}</p></div><button class="push" onclick="showTools()">${icon("grid-2x2")}Mes outils</button></div><div class="pro" id="workspace"></div>`;
  const view = $("#workspace");
  [
    assistantView,
    formView,
    labView,
    racingView,
    shoesView,
    atlasView,
    careerView,
  ][p - 6](view);
  lucide.createIcons();
}
function heading(name, caption) {
  return `<div class="proHead"><h2>${name}</h2><small>${caption || ""}</small></div>`;
}
function tile(title, value, sub = "", color = 0) {
  return `<div class="tile" style="--ink:${colors[color]}"><small>${title}</small><b>${value}</b><small>${sub}</small></div>`;
}
function row(name, value, note = "") {
  return `<div class="proRow"><span>${name}${note ? `<small>${note}</small>` : ""}</span><b>${value}</b></div>`;
}
const empty = (s) => `<p class="muted">${s}</p>`;
function sessionRows(list) {
  return (
    list
      .slice(0, 100)
      .map((r) => compactRun(r))
      .join("") +
      (list.length > 100
        ? '<button onclick="go(1)">Toutes les activités</button>'
        : "") || empty("Aucune sortie sur cette période.")
  );
}
function lineChart(data, sets, format = round) {
  if (!data.length) return empty("Pas encore de données.");
  const values = sets
    .flatMap(([k]) => data.map((d) => d[k]))
    .filter(Number.isFinite);
  if (!values.length) return empty("Mesures manquantes.");
  const hi = Math.max(...values),
    lo = Math.min(...values);
  const x = (i) => 14 + (772 * i) / Math.max(1, data.length - 1);
  const y = (v) => 172 - (146 * (v - lo)) / (hi - lo || 1);
  const el = document.createElement("div");
  el.className = "proChart";
  el.innerHTML = `<div class="series"></div><svg viewBox="0 0 800 195" preserveAspectRatio="none" aria-hidden="true">
 ${[26, 62, 99, 135, 172].map((v) => `<path stroke="#304050" stroke-dasharray="4 5" d="M14 ${v}h772"/>`).join("")}
 ${sets.map(([k, label, c]) => `<path fill="none" stroke="${colors[c]}" stroke-linejoin="round" stroke-width="2.6" vector-effect="non-scaling-stroke" d="${data.map((d, i) => (Number.isFinite(d[k]) ? (Number.isFinite(data[i - 1]?.[k]) ? "L" : "M") + x(i) + " " + y(d[k]) : "")).join(" ")}"/>`).join("")}
 <line y1="8" y2="185" stroke="#90a5bb" stroke-dasharray="5 4"/><g></g></svg>
 <input type="range" min="0" max="${data.length - 1}" value="${data.length - 1}" aria-label="Parcourir les dates">
 <div class="proHead"><small>${date(data[0].date, true)}</small><small>${date(data.at(-1).date, true)}</small></div>`;
  const slider = el.querySelector("input"),
    svg = el.querySelector("svg");
  slider.oninput = () => {
    const i = +slider.value,
      d = data[i];
    el.querySelector(".series").innerHTML =
      `<b>${date(d.date, true)}</b>` +
      sets
        .map(
          ([k, label, c]) =>
            `<span style="color:${colors[c]}">${label} · ${Number.isFinite(d[k]) ? format(d[k]) : "—"}</span>`,
        )
        .join("");
    for (const attr of ["x1", "x2"])
      svg.querySelector("line").setAttribute(attr, x(i));
    svg.querySelector("g").innerHTML = sets
      .filter(([k]) => Number.isFinite(d[k]))
      .map(
        ([k, , c]) =>
          `<circle cx="${x(i)}" cy="${y(d[k])}" r="5" fill="${colors[c]}"/>`,
      )
      .join("");
  };
  svg.onpointermove = svg.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect();
    slider.value =
      ((((e.clientX - box.left) / box.width) * 800 - 14) / 772) *
      (data.length - 1);
    slider.oninput();
  };
  slider.oninput();
  return el;
}
const layoutKeys = {
  brief: "Synthèse du jour",
  focusGrid: "Dernière sortie et planning",
  studioBanner: "Studio",
  stats: "Indicateurs",
  grid: "Courbes et objectif",
  list: "Activités récentes",
};
function arrangeHome() {
  for (const key of db.layout || [])
    if (Object.hasOwn(layoutKeys, key)) {
      const node = main.querySelector("." + key);
      if (node) node.hidden = true;
    }
}
function editHome() {
  openBox(
    "Personnaliser l’accueil",
    `<form id="layout">${Object.entries(layoutKeys)
      .map(
        ([k, name]) =>
          `<label class="tick"><input type="checkbox" name="${k}" ${db.layout?.includes(k) ? "" : "checked"}>${name}</label>`,
      )
      .join("")}<button class="primary">Enregistrer</button></form>`,
  );
  $("#layout").onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    db.layout = Object.keys(layoutKeys).filter((k) => !form.has(k));
    save();
  };
}
function briefHome() {
  const last = inPeriod(0, 6),
    prior = inPeriod(7, 13);
  const km = totals(last)[0],
    before = totals(prior)[0],
    pct = before ? (km / before - 1) * 100 : null;
  return `<button id="layoutToggle" class="link" onclick="editHome()">${icon("sliders-horizontal")}Personnaliser</button>
 <div class="brief"><button onclick="go(6)"><small>${icon("sparkles")} Synthèse · 7 jours</small><span>${round(km)} <em>km</em></span><small>${last.length} sorties${pct !== null ? " · " + signed(Math.round(pct), " %") + " en une semaine" : ""}</small></button>
 <div class="briefWave">${wave(last)}</div>
 <div class="briefLinks">${[7, 8, 9, 12].map((i) => `<button onclick="go(${i})">${icon(spaces[i - 6][1])}${spaces[i - 6][0]}</button>`).join("")}</div></div>`;
}
function wave(list) {
  const days = Array.from({ length: 7 }, (_, i) => ago(6 - i)),
    a = days.map((d) => totals(list.filter((r) => r.date === d))[0]);
  return days
    .map(
      (d, i) =>
        `<button onclick="focusWeek('${d}');go(3)" title="${date(d)} · ${num(a[i])} km"><i style="height:${3 + (54 * a[i]) / Math.max(...a, 1)}px"></i>${"DLMMJVS"[new Date(d + "T12:00").getDay()]}</button>`,
    )
    .join("");
}
function autoReview(r) {
  const peers = runs.filter(
    (v) =>
      v.date < r.date &&
      v.date >= Train.shift(r.date, -120) &&
      Math.abs(v.km / r.km - 1) <= 0.2 &&
      Math.abs(v.up / v.km - r.up / r.km) < 8 &&
      (!bpm(r.hr) || (bpm(v.hr) && Math.abs(v.hr - r.hr) <= 6)),
  );
  const ref = RunMath.median(peers.map((v) => v.t / v.km)),
    delta = Math.round(r.t / r.km - ref);
  const msg =
    peers.length >= 3
      ? `${Math.abs(delta)} s/km ${delta > 0 ? "plus lent" : delta < 0 ? "plus rapide" : "d’écart"} par rapport à la médiane de ${peers.length} sorties similaires en 120 jours${bpm(r.hr) ? ", à ±6 bpm" : ""}.`
      : "Il faut trois sorties antérieures de distance et de relief proches pour situer cette allure.";
  return `<div class="coachMsg">${icon("sparkles")}<span>${msg} ${r.rpe >= 8 ? "Effort ressenti élevé. Note comment tu récupères." : ""}</span></div>`;
}
function trend(end = 0) {
  const groups = [inPeriod(end + 28, end + 55), inPeriod(end, end + 27)];
  const center = RunMath.median(
    groups
      .flat()
      .filter((r) => bpm(r.hr))
      .map((r) => r.hr),
  );
  const stats = groups.map((group) =>
    group.filter(
      (r) =>
        bpm(r.hr) &&
        Math.abs(r.hr - center) <= 6 &&
        r.t >= 1200 &&
        r.up / r.km <= 15,
    ),
  );
  if (stats.some((l) => l.length < 3)) return null;
  const [a, b] = stats.map((l) => RunMath.median(l.map((r) => r.t / r.km)));
  return {
    delta: Math.round(b - a),
    center: Math.round(center),
    count: stats.flat().length,
    pace: b,
  };
}
function trendText(d) {
  return d
    ? `${Math.abs(d.delta) < 3 ? "Allure stable à 3 s/km près" : Math.abs(d.delta) + " s/km " + (d.delta < 0 ? "plus rapide" : "plus lente")} · ${d.count} sorties autour de ${d.center} bpm`
    : "Pas assez de sorties comparables.";
}
function assistantView(el) {
  const best = references(runs)[5000];
  const block = best
    ? runs.filter(
        (r) => r.date < best.r.date && r.date >= Train.shift(best.r.date, -28),
      )
    : [];
  el.innerHTML = `<div class="pair"><section>${heading("Évolution à cardio proche", "Blocs de 28 jours")}
 ${[0, 28, 56, 84].map((n) => row(date(ago(n), true), trendText(trend(n)))).join("")}
 ${empty("Deux blocs successifs avec trois sorties chacun au minimum, FC médiane ±6 bpm, 20 min ou plus et 15 m de D+ par km maximum. Un plateau court ne suffit pas à conclure.")}<button onclick="studioTab=2;go(5)">Affiner les critères</button></section>
 <section>${heading("Points de vigilance", "7 derniers jours")}${empty(vigilance())}${shortcut(7)}<button onclick="offset=0;report()">Bilan de la semaine</button></section></div>
 <section>${heading("Avant ton meilleur 5 km", best ? date(best.r.date, true) : "")}
 ${
   best
     ? `<div class="tiles">${tile("Chrono estimé", clockTime(best.t))}${tile("4 semaines avant", round(totals(block)[0]) + " km", block.length + " sorties", 1)}${tile("Sortie la plus longue", round(Math.max(0, ...block.map((r) => r.km))) + " km", "Hors jour du record", 2)}</div>
 ${empty("Les séances ci-dessous précèdent ce chrono. Leur présence ne prouve pas qu’elles en sont la cause.")}${sessionRows(
   block
     .slice()
     .sort((a, b) => b.km - a.km)
     .slice(0, 4),
 )}`
     : empty(
         "Un passage de 5 km mesuré ou une sortie sur cette distance est nécessaire.",
       )
 }</section>
 <section>${heading("Débrief automatique", "Dernière activité")}${runs.length ? compactRun(runs[0]) + autoReview(runs[0]) : empty("Ajoute une sortie.")}</section>`;
}
function references(list) {
  const idx = db.demo ? demoRecords() : effortIndex;
  const records = {};
  for (const r of list) {
    const data = idx?.records?.[runKey(r)];
    for (const m of RunMath.distances) {
      const fromFile = Math.abs(r.km * 1000 - m) < 0.51;
      const t = data?.[m]?.seconds || (fromFile ? r.t : null);
      if (t > 0 && (!records[m] || records[m].t > t))
        records[m] = { km: m / 1000, t, r, measured: !!data?.[m] };
    }
  }
  return records;
}
function predictions(list) {
  const candidates = Object.values(references(list)).filter(
    (p) => p.km >= 1 && p.t >= 180,
  );
  const ref = candidates.sort(
    (a, b) => Train.equivalent(a.km, a.t, 5) - Train.equivalent(b.km, b.t, 5),
  )[0];
  return ref;
}
function scenarios(ref, km) {
  if (!ref) return "—";
  const t = Train.equivalent(ref.km, ref.t, km);
  return [1.04, 1, 0.98].map((f) => clockTime(t * f)).join(" · ");
}

const wFields = [
  ["sleep", "Sommeil (h)", 0, 24],
  ["hrv", "VFC (ms)", 1, 500],
  ["rest", "FC au repos (bpm)", 25, 200],
  ["fatigue", "Fatigue /10", 1, 10],
  ["pain", "Douleur /10", 0, 10],
  ["text", "Sensations et localisation"],
];
function diary() {
  const w = extra().wellness;
  return Object.keys(w)
    .sort()
    .map((date) => ({ date, ...w[date] }));
}
function vigilance() {
  const current = totals(inPeriod(0, 6))[0],
    past = totals(inPeriod(7, 34))[0] / 4;
  const notes = [];
  if (past > 0 && current > 1.3 * past)
    notes.push(
      "Ton volume sur 7 jours dépasse de " +
        round(current - past) +
        " km la moyenne des quatre semaines précédentes.",
    );
  const entries = diary().filter((w) => w.date >= ago(30)),
    last = entries.at(-1);
  if (last && last.date >= ago(2)) {
    if (last.fatigue >= 8 || last.pain >= 4)
      notes.push(
        "Fatigue ou douleur marquée dans ton journal. Parle-en à ton coach et demande un avis médical si ça persiste.",
      );
    for (const [k, name, dir] of [
      ["rest", "FC de repos", 1],
      ["hrv", "VFC", -1],
      ["sleep", "Durée de sommeil", -1],
    ]) {
      const past = entries
        .slice(0, -1)
        .map((w) => w[k])
        .filter(Number.isFinite);
      if (past.length < 7 || !Number.isFinite(last[k])) continue;
      const med = RunMath.median(past);
      if (med && dir * (last[k] / med - 1) > (k === "rest" ? 0.1 : 0.2))
        notes.push(
          name +
            " " +
            (dir === 1 ? "au-dessus" : "en dessous") +
            " de ta médiane récente (" +
            num(last[k]) +
            " contre " +
            num(med) +
            ").",
        );
    }
  } else notes.push("Renseigne ton journal pour suivre la récupération.");
  if (inPeriod(0, 6).filter((r) => r.rpe >= 8).length >= 3)
    notes.push("Au moins trois efforts notés 8/10 ou plus cette semaine.");
  return (
    (notes.join(" ") || "Aucun écart marqué sur les mesures disponibles.") +
    " Ces repères ne constituent pas un diagnostic."
  );
}
function journalBox(d = ago(0)) {
  openBox(
    "Journal de récupération",
    `<form id="well"><label>Jour<input type="date" name="date" value="${d}" max="${ago(0)}" required></label>
 <div class="wellFields">${wFields.map(([key, label, min, max]) => `<label>${label}${key === "text" ? ' <textarea name="text" maxlength="800"></textarea>' : `<input type="number" step="${key === "sleep" || key === "hrv" ? ".01" : "1"}" min="${min}" max="${max}" name="${key}">`}</label>`).join("")}</div><button class="primary">Enregistrer</button><button type="button" id="deleteWell">Supprimer cette journée</button></form>
 ${empty("Données locales. En démonstration, les essais disparaissent au rechargement.")}`,
  );
  const f = $("#well"),
    w = extra().wellness;
  function populate() {
    const value = w[f.elements.date.value] || {};
    for (const [k] of wFields) f.elements[k].value = value[k] ?? "";
    $("#deleteWell").hidden = !w[f.elements.date.value];
  }
  f.elements.date.onchange = populate;
  populate();
  $("#deleteWell").onclick = () => {
    if (confirm("Supprimer cette journée du journal ?")) {
      delete w[f.elements.date.value];
      save();
    }
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(f),
      value = {};
    for (const [k] of wFields)
      if (form.get(k) !== "")
        value[k] = k === "text" ? form.get(k) : +form.get(k);
    if (!Object.keys(value).length) return alert("Ajoute au moins une mesure.");
    w[form.get("date")] = value;
    save();
  };
}
async function importWell(file) {
  if (!file) return;
  try {
    if (file.size > 5e6) throw Error();
    const parsed = Readers.Papa.parse(await file.text(), {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: clean,
    });
    const incoming = {};
    for (const r of parsed.data) {
      let d = r.date || r.day || r.jour;
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(d)) d = d.split("/").reverse().join("-");
      if (!validDay(d) || d > ago(0)) continue;
      for (const [k, keys] of [
        ["sleep", ["sleep", "sommeil", "sleep duration", "sommeil h"]],
        ["hrv", ["hrv", "vfc", "vfc ms", "overnight hrv"]],
        ["rest", ["rest", "resting heart rate", "fc repos", "fc au repos"]],
      ]) {
        const raw = keys.map((key) => r[key]).find(Boolean);
        if (!raw) continue;
        const v =
          k === "sleep" && /^\d\d?:[0-5]\d$/.test(raw)
            ? readClock(raw) / 60
            : decimal(raw);
        const [, , min, max] = wFields.find((a) => a[0] === k);
        if (Number.isFinite(v) && v >= min && v <= max)
          (incoming[d] ??= {})[k] = +v.toFixed(2);
      }
    }
    const count = Object.keys(incoming).length;
    if (!count) throw Error();
    if (
      !confirm(
        "Importer " +
          count +
          " jours et actualiser les mesures correspondantes dans ce navigateur ?",
      )
    )
      return;
    for (const [date, value] of Object.entries(incoming))
      Object.assign((extra().wellness[date] ??= {}), value);
    save();
  } catch {
    alert("Aucune mesure lisible. Vérifie le format CSV et les dates.");
  }
}
let loadMode = "time",
  loadPeriod = 84;
function formView(el) {
  const history = Train.loads(runs, ago(0), loadPeriod, loadMode),
    d = history.at(-1);
  const recent = inPeriod(0, 41),
    rated = recent.filter(effort);
  const unit = loadMode === "time" ? "min/j" : "UA/j";
  const max = validMax(db.maxHr) ? db.maxHr : null;
  const zones = Array(5).fill(0);
  for (const r of recent)
    if (max && bpm(r.hr))
      zones[[0.6, 0.7, 0.8, 0.9].filter((v) => r.hr >= max * v).length] += r.t;
  const t = zones.reduce((a, b) => a + b, 0);
  const w = diary().reverse();
  el.innerHTML = `<section>${heading("Charge et fraîcheur", "Moyennes glissantes")}
 <div class="tools"><select aria-label="Calcul de charge" onchange="loadMode=this.value;go(7)"><option value="time">Durée de course</option><option value="rpe" ${loadMode === "rpe" ? "selected" : ""}>Durée × ressenti</option></select>
 <select aria-label="Historique de charge" onchange="loadPeriod=+this.value;go(7)">${[42, 84, 180, 365].map((v) => `<option value="${v}" ${loadPeriod === v ? "selected" : ""}>${v} jours</option>`).join("")}</select></div>
 <div class="tiles">${tile("Charge aiguë · 7 j", round(d.fast), unit + " · fatigue", 3)}${tile("Charge chronique · 42 j", round(d.slow), unit + " · forme", 0)}${tile("Fraîcheur", signed(+d.balance.toFixed(1)), unit + " · chronique − aiguë", 2)}</div>
 <div id="loadPlot"></div>
 ${empty("Une valeur négative indique une charge récente plus forte. Les jours absents valent zéro. " + (loadMode === "rpe" ? rated.length + " sorties notées sur " + recent.length + " en 42 jours. Les autres ne contribuent pas à cette courbe." : "La durée ne tient pas compte de l’intensité.") + " Ces courbes ne mesurent pas ton état physiologique.")}</section>
 <div class="pair"><section>${heading("Intensité des sorties", "42 jours")}
 ${t ? zones.map((v, i) => bar("Z" + (i + 1), (100 * v) / t, Math.round(v / 60) + " min · " + Math.round((v / t) * 100) + " %", i % 4)).join("") + empty("Classement de chaque séance entière selon sa FC moyenne. Seuils à 60, 70, 80 et 90 % de ta FC maximale. Ouvre une sortie pour le temps réel par zone.") : empty("Renseigne ta FC maximale et synchronise des activités avec cardio.")}
 <button onclick="settings()">Paramètres cardio</button></section>
 <section>${heading("Récupération", w.length ? date(w[0].date, true) : "Journal")}
 ${empty(vigilance())}<button class="primary" onclick="journalBox()">Remplir mon journal</button>
 <details><summary>Importer mes mesures CSV</summary>${empty("Garmin Santé n’est pas connecté. CSV jusqu’à 5 Mo avec les colonnes date, sommeil, vfc, fc repos. Date AAAA-MM-JJ, heures décimales ou h:mm, millisecondes et bpm. Les colonnes absentes sont conservées.")}<input type="file" accept=".csv" onchange="importWell(this.files[0])"></details></section></div>
 <section>${heading("Mon journal", "Stockage local")}<div id="wellPlot"></div><div class="proScroll">${w.map((v) => `<button class="journalRow" onclick="journalBox('${v.date}')"><b>${date(v.date, true)}</b><span>${[v.sleep != null ? v.sleep + " h" : "", v.hrv ? v.hrv + " ms" : "", v.rest ? v.rest + " bpm" : "", v.fatigue ? "Fatigue " + v.fatigue + "/10" : "", v.pain != null ? "Douleur " + v.pain + "/10" : "", esc(v.text || "")].filter(Boolean).join(" · ")}</span></button>`).join("") || empty("Les mesures et ressentis s’afficheront ici.")}</div></section>`;
  $("#loadPlot").append(
    lineChart(history, [
      ["fast", "Aiguë", 3],
      ["slow", "Chronique", 0],
      ["balance", "Fraîcheur", 2],
    ]),
  );
  if (w.length > 1)
    $("#wellPlot").append(
      lineChart(w.slice(0, 60).reverse(), [
        ["sleep", "Sommeil (h)", 1],
        ["hrv", "VFC (ms)", 0],
        ["rest", "Repos (bpm)", 3],
        ["fatigue", "Fatigue /10", 2],
      ]),
    );
}
function bar(label, pct, value, i = 0) {
  return `<div class="proBar"><b>${label}</b><span><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${colors[i]}"></i></span><small>${value}</small></div>`;
}
let recentDays = 90;
function labView(el) {
  const now = inPeriod(0, recentDays - 1),
    ref = predictions(now),
    best = predictions(runs);
  const pts = Object.values(references(now)),
    cs = Train.critical(pts);
  const estimates = (p) => (p ? Train.level(p.km, p.t) : null);
  const vo = estimates(ref),
    peak = estimates(best);
  const six = ref ? ref.km * (360 / ref.t) ** (1 / 1.06) * 10 : null;
  const threshold = ref ? 3600 / (ref.km * (3600 / ref.t) ** (1 / 1.06)) : null;
  const med = RunMath.median(
    now
      .filter((r) => bpm(r.hr) && r.up / r.km <= 15)
      .map((r) => (r.km * 60000) / r.t / r.hr),
  );
  const label = (p) =>
    p
      ? `${num(p.km)} km · ${clockTime(p.t)} · ${date(p.r.date, true)} · ${p.measured ? "passage" : "sortie entière"}`
      : "Aucune référence";
  const tiles = `<div class="tiles">${tile("VMA indicative", six ? round(six) : "—", "km/h · projection sur 6 min")}${tile("VO₂max estimée", vo > 0 ? round(vo) : "—", "Indice VDOT · équivalent terrain", 1)}${tile("Seuil indicatif", threshold ? paceText(threshold) : "—", "Allure projetée sur 1 h", 2)}</div>`;
  el.innerHTML = `<section>${heading("Profil de course", "Estimations de terrain")}<select aria-label="Référence récente" onchange="recentDays=+this.value;go(8)">${[30, 90, 180, 365].map((n) => `<option value="${n}" ${recentDays === n ? "selected" : ""}>${n} derniers jours</option>`).join("")}</select>${tiles}
 ${row("Référence récente", ref ? round(vo) + " pts" : "—", label(ref))}${row("Meilleur niveau historique", best ? round(peak) + " pts" : "—", label(best))}
 ${empty("Référence la plus rapide en équivalent 5 km, parmi les passages analysés ou sorties aux distances standard à partir de 1 km et 3 min. Le VDOT estime un niveau de performance, sans mesurer la consommation d’oxygène. Hypothèse d’effort maximal sur terrain plat.")}
 <button onclick="studioTab=1;go(5)">Vérifier mes passages</button></section>
 <div class="pair"><section>${heading("Vitesse critique", "Régression distance / temps")}
 ${cs ? row("Vitesse", round(cs.speed * 3.6) + " km/h") + row("Réserve D′", round(cs.reserve) + " m") : empty("Il faut au moins deux efforts distincts de 2 à 20 minutes, avec des durées du simple au double et une réserve positive.")}
 ${pts
   .filter((p) => p.t >= 120 && p.t <= 1200)
   .map((p) => row(num(p.km) + " km", clockTime(p.t), date(p.r.date, true)))
   .join("")}
 ${empty("Modèle linéaire sur les meilleurs temps disponibles. Les efforts sous-maximaux et les côtes réduisent sa fiabilité.")}</section>
 <section>${heading("Efficacité de course", "Distance par battement")}
 ${row("Médiane récente", med ? round(med) + " m/batt." : "—", "Sorties avec cardio et D+ ≤ 15 m/km")}
 <div id="eco"></div>${empty("Indicateur indirect de l’économie de course. Les variations d’intensité, la météo et le terrain peuvent modifier le résultat.")}</section></div>
 <section>${heading("Chronos potentiels", "Prudent · central · ambitieux")}
 ${raceDistances.map(([km, label]) => row(label, scenarios(ref, km))).join("")}
 ${empty("Formule de Riegel avec exposant 1,06. Les scénarios ajoutent 4 % ou retirent 2 % au temps central. Ce ne sont pas des intervalles de confiance.")}${shortcut(9)}</section>`;
  const eco = Array.from({ length: 12 }, (_, i) => {
    const a = (11 - i) * 28,
      rs = inPeriod(a, a + 27).filter((r) => bpm(r.hr) && r.up / r.km <= 15);
    return {
      date: ago(a),
      v: RunMath.median(rs.map((r) => (r.km * 60000) / r.t / r.hr)),
    };
  });
  $("#eco").append(lineChart(eco, [["v", "m/batt.", 0]]));
}
let courseFile = null;
function racingView(el) {
  const race = db.race;
  if (!race) {
    el.innerHTML = `<section>${heading("Ta prochaine ligne de départ")}${empty("Enregistre l’épreuve, la date et ton objectif pour préparer le parcours, les temps de passage et le ravitaillement.")}<button class="primary" onclick="raceBox()">Définir un objectif</button></section>${shortcut(8)}`;
    return;
  }
  const history = runs.filter(
    (r) => Math.abs(r.km / race.km - 1) <= 0.1 && r.date < race.date,
  );
  const ref = predictions(inPeriod(0, 89));
  el.innerHTML = `<section>${heading(esc(race.name), date(race.date, true))}<div class="tiles">${tile("Départ", raceDateLabel(race), num(race.km) + " km")}${tile("Objectif", clockTime(race.t), paceText(race.t / race.km), 1)}</div>
 ${row("Prudent · central · ambitieux", scenarios(ref, race.km), "Référence sur 90 jours, terrain plat · Riegel +4 %, central, −2 %")}
 <div class="tools"><button onclick="raceBox()">Modifier</button><button onclick="go(2)">Passages à allure constante</button></div></section>
 <div class="pair"><section>${heading("Plan de passage GPX", "Calcul local")}
 <label>Parcours de l’épreuve<input id="raceGPX" type="file" accept=".gpx"></label>
 <div id="routeStrategy"></div></section>
 <section>${heading("Ravitaillement", "À valider à l’entraînement")}
 ${empty("Renseigne ton protocole testé avec ton coach. Le calcul répartit des portions entières sur ton temps cible. Déduis les glucides des boissons si nécessaire.")}
 <form id="nutrition"><label>Glucides visés (g/h)<input type="number" min="0" max="150" name="grams" required></label>
 <label>Glucides par portion (g)<input type="number" min="1" max="150" name="size" required></label>
 <label>Boisson prévue (ml/h)<input type="number" min="0" max="2000" name="fluid" required></label><button class="primary">Calculer mon plan</button></form>
 <div id="fuel"></div></section></div>
 <section>${heading("Comparer mes préparations", "8 semaines avant le départ")}
 ${history.length ? `<select aria-label="Ancienne préparation" id="prep">${history.map((r, i) => `<option value="${i}">${date(r.date, true)} · ${esc(r.name)} · ${num(r.km)} km</option>`).join("")}</select><div id="blocks"></div>` : empty("Pas de sortie antérieure à ±10 % de la distance visée.")}</section>`;
  if (history.length) {
    const sel = $("#prep");
    sel.onchange = () => {
      const old = history[+sel.value];
      const weeksBefore = (d) =>
        Array.from({ length: 8 }, (_, i) => {
          const a = Train.shift(d, -56 + 7 * i),
            b = Train.shift(a, 7);
          return a > ago(0)
            ? null
            : totals(runs.filter((r) => r.date >= a && r.date < b))[0];
        });
      const a = weeksBefore(race.date),
        b = weeksBefore(old.date);
      $("#blocks").innerHTML =
        row(
          "Objectif · Référence",
          date(race.date, true) + " · " + date(old.date, true),
        ) +
        a
          .map((v, i) =>
            row(
              "S−" + (8 - i),
              (v == null ? "À venir" : round(v) + " km") +
                " · " +
                round(b[i]) +
                " km",
            ),
          )
          .join("") +
        empty(
          "Semaines avant chaque course. Les semaines entamées sont partielles.",
        );
    };
    sel.onchange();
  }
  $("#nutrition").onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)),
      hours = race.t / 3600,
      n = Math.round((hours * f.grams) / f.size);
    if (n > 200) return alert("Vérifie les unités avant de continuer.");
    $("#fuel").innerHTML =
      row(
        "À emporter",
        n + " portions · " + round(hours * f.fluid) + " ml",
        round(n * f.size) + " g de glucides",
      ) +
      empty(
        Array.from({ length: n }, (_, i) =>
          clockTime(((i + 0.5) * race.t) / n),
        ).join(" · "),
      );
  };
  function strategy() {
    const out = $("#routeStrategy");
    if (!courseFile) {
      out.innerHTML = empty(
        "Ajoute un GPX avec altitude pour répartir le temps cible selon les pentes.",
      );
      return;
    }
    try {
      const { splits, dist } = Train.kmPlan(courseFile, race.t);
      const err = Math.abs(dist / (1000 * race.km) - 1);
      if (err > 0.05)
        throw Error(
          "Le tracé fait " +
            round(dist / 1000) +
            " km, soit plus de 5 % d’écart. Vérifie ton objectif.",
        );
      out.innerHTML =
        empty(
          round(dist / 1000) +
            " km · modulation indicative du temps par km selon la pente nette, +4 % par point de montée et −1,5 % par point de descente, puis recalage sur l’objectif. Les variations internes au km ne sont pas prises en compte.",
        ) +
        `<div class="proScroll">${splits.map((p, i) => row("Km " + round(i + p.meters / 1000), clockTime(p.clock), signed(Math.round(p.gain), " m") + " · " + paceText((1000 * p.seconds) / p.meters))).join("")}</div>`;
    } catch (e) {
      out.textContent = e.message;
    }
  }
  strategy();
  $("#raceGPX").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 32 * 1024 * 1024) throw Error();
      const doc = new DOMParser().parseFromString(
        await file.text(),
        "application/xml",
      );
      const pts = Array.from(doc.querySelectorAll("trkpt,rtept"), (p) => [
        Number(p.getAttribute("lat") ?? NaN),
        Number(p.getAttribute("lon") ?? NaN),
        Number(p.querySelector("ele")?.textContent ?? NaN),
      ]);
      if (pts.length < 2 || pts.some((p) => !p.every(Number.isFinite)))
        throw Error();
      courseFile = pts;
      strategy();
    } catch {
      courseFile = null;
      $("#routeStrategy").textContent =
        "GPX invalide, trop volumineux ou sans altitude.";
    }
  };
}
function gearOf(r) {
  return (
    r.shoeOverride ??
    (db.demo ? (samples.indexOf(r) % 3 ? "demo-a" : "demo-b") : r.gear)
  );
}
function shoeList() {
  const known = new Map(extra().shoes.map((s) => [s.id, s]));
  for (const r of runs) {
    const id = gearOf(r);
    if (id && !known.has(id))
      known.set(id, {
        id,
        name: db.demo
          ? id === "demo-a"
            ? "Entraînement"
            : "Compétition"
          : "Strava · " + id,
        max: 700,
        start: 0,
      });
  }
  return [...known.values()];
}
function assignGear(r, i) {
  const shoes = shoeList(),
    id = gearOf(r);
  return `<label>Chaussures<select id="chooseShoe" onchange="changeShoe(${i},this.value)"><option value="-2">Automatique · Strava</option><option value="-1" ${id === "" ? "selected" : ""}>Aucune</option>${shoes.map((s, j) => `<option value="${j}" ${s.id === id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>`;
}
function changeShoe(i, j) {
  const r = runs[i];
  if (+j === -2) delete r.shoeOverride;
  else r.shoeOverride = +j === -1 ? "" : shoeList()[+j].id;
  save();
}
function shoeBox(index) {
  const s = shoeList()[index] || {
    id: crypto.randomUUID(),
    name: "",
    max: 700,
    start: 0,
  };
  openBox(
    "Ma paire",
    `<form id="newShoe"><label>Modèle<input name="model" maxlength="64" required value="${esc(s.name)}"></label><label>Km antérieurs non enregistrés<input type="number" name="start" min="0" step=".1" value="${s.start}" required></label><label>Seuil de suivi (km)<input type="number" name="max" min="1" max="20000" value="${s.max}" required></label><button class="primary">Enregistrer</button></form>`,
  );
  $("#newShoe").onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (!f.model.trim()) return;
    extra().shoes = extra()
      .shoes.filter((x) => x.id !== s.id)
      .concat({ id: s.id, name: f.model.trim(), start: +f.start, max: +f.max });
    save();
  };
}
let shoeHR = 145;
function shoesView(el) {
  const shoes = shoeList(),
    free = runs.filter((r) => !gearOf(r));
  el.innerHTML = `<section>${heading("Ma rotation", shoes.length + " paires")}
 <div class="tools"><button class="primary" onclick="shoeBox()">Ajouter une paire</button><label>FC comparable ±5 bpm<input id="shoeHR" type="number" value="${shoeHR}" min="50" max="235" onchange="if(this.value&&this.checkValidity()){shoeHR=+this.value;go(10)}"></label></div>
 ${empty("Les identifiants fournis par Strava sont associés automatiquement. Renomme chaque paire et ajuste son seuil. Le kilométrage est un repère, pas une mesure d’usure. L’allure médiane filtre la FC moyenne et un D+ de 15 m/km maximum.")}
 <small>Ouvre une activité pour lui affecter une paire. ${db.demo ? "Essais temporaires en démonstration." : ""}</small></section>
 <div class="pair">${shoes
   .map((s, i) => {
     const list = runs.filter((r) => gearOf(r) === s.id),
       km = totals(list)[0] + s.start;
     const same = list.filter(
       (r) => bpm(r.hr) && Math.abs(shoeHR - r.hr) <= 5 && r.up / r.km <= 15,
     );
     const best = references(list);
     return `<section>${heading(esc(s.name), list.length + " courses")}${bar(round(km) + " km", (km / s.max) * 100, num(s.max) + " km", km >= s.max ? 3 : 0)}${row("Seuil", km >= s.max ? "Atteint" : round(s.max - km) + " km restants")}${row("Allure médiane", paceText(RunMath.median(same.map((r) => r.t / r.km))), same.length + " sorties comparables")}<button onclick="shoeBox(${i})">Modifier la paire</button><details><summary>Records et sorties</summary>${Object.values(
       best,
     )
       .sort((a, b) => a.km - b.km)
       .map((v) =>
         row(distanceText(v.km * 1000), clockTime(v.t), date(v.r.date, true)),
       )
       .join(
         "",
       )}<div class="proScroll">${sessionRows(list)}</div></details></section>`;
   })
   .join("")}</div>
 <section>${heading("Sans paire", free.length + " sorties")}<div class="proScroll">${sessionRows(free)}</div></section>`;
}
function planDelta(p, r) {
  const { km, pace } = Train.prescribed(p),
    d = [];
  if (km) d.push("Distance " + signed(+(r.km - km).toFixed(2), " km"));
  if (p.t) d.push("Durée " + signed(Math.round((r.t - p.t) / 60), " min"));
  if (pace) d.push("Allure " + signed(Math.round(r.t / r.km - pace), " s/km"));
  return d.join(" · ") || "Pas de cible globale chiffrée.";
}
function coachNotes(days, list, all) {
  const lines = list
    .filter(matched)
    .map((p) => date(p.date) + " · " + planDelta(p, matched(p)));
  const previous = runs.filter((r) => days.includes(Train.shift(r.date, 7)));
  const delta = totals(all)[0] - totals(previous)[0];
  lines.unshift(
    "Volume par rapport à la semaine précédente · " +
      signed(+delta.toFixed(1), " km"),
  );
  const recent = diary().filter((w) => days.includes(w.date));
  for (const w of recent)
    lines.push(
      [
        date(w.date),
        w.fatigue ? "Fatigue " + w.fatigue + "/10" : "",
        w.pain != null ? "Douleur " + w.pain + "/10" : "",
        w.text,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  const tough = all.filter((r) => r.rpe >= 8);
  if (tough.length)
    lines.push(
      "Efforts élevés à revoir · " + tough.map((r) => r.name).join(", "),
    );
  return lines;
}
function coachWeek(days, list, all) {
  return `<section class="pro">${heading("Débrief de la semaine", "Prévu et réalisé")}
 ${coachNotes(days, list, all)
   .map((l) => empty(esc(l)))
   .join("")}
 ${empty("Écarts du réalisé par rapport aux objectifs globaux. Une allure négative indique un rythme plus rapide. Les cibles peuvent être déduites de la distance et de la durée. Pour des répétitions, utilise le Studio.")}
 <div class="tools"><button onclick="journalBox()">Journal</button><button onclick="report()">Préparer le PDF</button></div></section>`;
}
async function exportWeek() {
  const btn = $("#weekPDF"),
    text = $("#recap").value;
  btn.disabled = true;
  try {
    if (!window.PDFLib)
      await new Promise((ok, no) => {
        const script = document.createElement("script");
        script.onload = ok;
        script.onerror = no;
        script.src = "pdf.min.js";
        document.head.append(script);
      });
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica),
      bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const valid = new Set(font.getCharacterSet());
    let sheet, y;
    function next() {
      sheet = doc.addPage([595, 842]);
      y = 735;
      sheet.drawRectangle({
        x: 0,
        y: 770,
        width: 595,
        height: 72,
        color: rgb(0.05, 0.1, 0.16),
      });
      sheet.drawText("RunMetrics", {
        x: 40,
        y: 798,
        size: 21,
        font: bold,
        color: rgb(0.34, 0.92, 0.75),
      });
      sheet.drawText("BILAN HEBDOMADAIRE", {
        x: 360,
        y: 798,
        size: 12,
        font: bold,
        color: rgb(1, 1, 1),
      });
      sheet.drawText("Journal personnel   /   " + doc.getPageCount(), {
        x: 40,
        y: 26,
        font,
        size: 9,
      });
    }
    next();
    for (const paragraph of text.split("\n")) {
      let line = "";
      function flush() {
        if (y < 60) next();
        sheet.drawText(line, {
          x: 40,
          y,
          size: 11,
          font,
          color: rgb(0.06, 0.12, 0.19),
        });
        line = "";
        y -= 16;
      }
      for (const ch of paragraph.normalize().replace(/\s/g, " ")) {
        const c = valid.has(ch.codePointAt(0)) ? ch : "?";
        if (font.widthOfTextAtSize(line + c, 11) > 512) flush();
        line += c;
      }
      flush();
      y -= 5;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([await doc.save()], { type: "application/pdf" }),
    );
    a.download = "RunMetrics-" + weekDates()[0] + ".pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch {
    alert("Création du PDF impossible. Le texte reste disponible.");
  } finally {
    btn.disabled = false;
  }
}
let season = null,
  compareYear = null,
  careerMetric = 0,
  careerDistance = 5000;
function careerView(el) {
  if (!runs.length) {
    el.innerHTML = empty(
      "Ajoute une première activité pour construire ton historique.",
    );
    return;
  }
  const years = [...new Set(runs.map((r) => r.date.slice(0, 4)))];
  if (!years.includes(season)) season = years[0];
  if (!years.includes(compareYear)) compareYear = years[1] || years[0];
  const groups = [new Map(), new Map(), new Map()];
  const dates = new Map(),
    best = new Map();
  const records = [];
  for (let i = runs.length - 1; i >= 0; i--) {
    const r = runs[i],
      d = r.date;
    const keys = [
      Train.shift(d, -((new Date(d + "T12:00").getDay() + 6) % 7)),
      d.slice(0, 7),
      d.slice(0, 4),
    ];
    keys.forEach((key, j) => {
      if (!groups[j].has(key)) groups[j].set(key, []);
      groups[j].get(key).push(r);
    });
    dates.set(d, (dates.get(d) || 0) + r.km);
    const effort = references([r])[careerDistance];
    if (effort) {
      const old = best.get(keys[2]);
      if (!old || effort.t < old.t) best.set(keys[2], effort);
      if (!records.length || records.at(-1).t > effort.t)
        records.push({ i, t: effort.t, r });
    }
  }
  const [km, t, , up] = totals(runs);
  const yearPicker = (key, val) =>
    `<select aria-label="${key === "season" ? "Année principale" : "Année de comparaison"}" onchange="${key}=this.value;go(12)">${years.map((y) => `<option ${y === val ? "selected" : ""}>${y}</option>`).join("")}</select>`;
  const a = totals(groups[2].get(season)),
    b = totals(groups[2].get(compareYear));
  const days = Array.from(
    { length: Train.diff(season + "-12-31", season + "-01-01") + 1 },
    (_, i) => Train.shift(season + "-01-01", i),
  );
  const units = [" km", " h", " /km", " m", " sorties"];
  const val = (v, j) =>
    j === 2 ? paceText(v) : round(v / (j === 1 ? 3600 : 1)) + units[j];
  const volumes = years.map((y) => totals(groups[2].get(y)));
  const high = Math.max(...volumes.map((v) => v[careerMetric]));
  el.innerHTML = `<section>${heading("Depuis le " + date(runs.at(-1).date, true), dates.size + " jours de course")}
 <div class="tiles">${tile("Distance totale", round(km) + " km", runs.length + " sorties")}${tile("Temps de course", round(t / 3600) + " h", round(t / 86400) + " jours", 1)}${tile("Dénivelé positif", num(up) + " m", "Cumul", 2)}</div>
 ${groups
   .map((g, j) => {
     const [key, value] = [...g]
       .map(([k, l]) => [k, totals(l)[0]])
       .sort((a, b) => b[1] - a[1])[0];
     return row(
       ["Meilleure semaine", "Meilleur mois", "Meilleure année"][j],
       round(value) + " km",
       j === 0 ? "Lundi " + date(key, true) : key,
     );
   })
   .join("")}</section>
 <div class="pair"><section>${heading("Comparer deux saisons")}<div class="tools">${yearPicker("season", season)}${yearPicker("compareYear", compareYear)}</div>
 ${["Distance", "Temps", "Allure", "D+", "Sorties"].map((name, i) => row(name, val(a[i], i) + " · " + val(b[i], i))).join("")}</section>
 <section>${heading("Année par année")}<select aria-label="Indicateur annuel" onchange="careerMetric=+this.value;go(12)">${["Distance", "Temps", "Allure", "D+", "Sorties"].map((n, i) => `<option value="${i}" ${careerMetric === i ? "selected" : ""}>${n}</option>`).join("")}</select>
 ${years.map((y, i) => bar(y, high ? (volumes[i][careerMetric] / high) * 100 : 0, val(volumes[i][careerMetric], careerMetric), i % 4)).join("")}</section></div>
 <section>${heading("Régularité · " + season, groups[2].get(season).length + " sorties")}
 <div class="calendarClip"><div class="annualCells" style="--skip:${(new Date(days[0] + "T12:00").getDay() + 6) % 7}">${days.map((d) => `<button aria-label="${date(d, true)} · ${round(dates.get(d) || 0)} km" title="${date(d, true)} · ${round(dates.get(d) || 0)} km" onclick="focusWeek('${d}');go(3)" style="--fill:${Math.min(100, (dates.get(d) || 0) * 5)}%"></button>`).join("")}</div></div>
 ${empty("Une colonne par semaine, du lundi au dimanche. La teinte augmente jusqu’à 20 km par jour. Clique pour ouvrir le planning.")}</section>
 <section>${heading("Chronologie des records", "Passages analysés et sorties entières")}
 <select aria-label="Distance de référence" onchange="careerDistance=+this.value;go(12)">${RunMath.distances.map((m) => `<option value="${m}" ${m === careerDistance ? "selected" : ""}>${distanceText(m)}</option>`).join("")}</select>
 <div class="pair"><div>${years.map((y) => row(y, best.has(y) ? clockTime(best.get(y).t) : "—")).join("")}</div>
 <div class="proScroll">${
   records
     .reverse()
     .map(
       (v) =>
         `<button class="journalRow" onclick="detail(${v.i})"><b>${clockTime(v.t)}</b>${date(v.r.date, true)} · ${esc(v.r.name)}</button>`,
     )
     .join("") || empty("Aucun passage sur cette distance.")
 }</div></div></section>`;
}
