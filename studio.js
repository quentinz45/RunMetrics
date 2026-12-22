// The server stores only the best-effort table. Replays live in memory for the current page.
let syncedIDs = null;
let studioTab = 0,
  primaryID = null,
  challengerID = null,
  recordDistance = 1000,
  effortIndex = null;
const replayMemory = new Map();
const runKey = (r) =>
  r?.external || r?.id || (r ? "demo-" + samples.indexOf(r) : "");
const currentRun = () => runs.find((r) => runKey(r) === primaryID) || runs[0];
const canReplay = (r) =>
  db.demo ||
  (typeof call === "function" &&
    (!syncedIDs || syncedIDs.has(r?.external)) &&
    /^strava-\d+$/.test(r?.external));
const paceText = (p) =>
  Number.isFinite(p) && p > 0 ? time(p, true) + " /km" : "—";
const signed = (value, unit = "") => (value > 0 ? "+" : "") + num(value) + unit;
const distanceText = (m) =>
  m === 1609.344
    ? "1 mile"
    : m === 21097.5
      ? "Semi"
      : m === 42195
        ? "Marathon"
        : m >= 1000
          ? num(m / 1000) + " km"
          : m + " m";
const labTitles = ["Duel", "Meilleurs passages", "Endurance", "Fractionné"];
function resetStudio() {
  syncedIDs = new Set();
  replayMemory.clear();
  effortIndex = null;
  primaryID = null;
  challengerID = null;
  hrCenter = null;
}
function openStudio(i = 0, tab = 0, other = -1) {
  if (modal.open) modal.close();
  window.scrollTo(0, 0);
  primaryID = runKey(runs[i]);
  challengerID = other >= 0 ? runKey(runs[other]) : null;
  studioTab = tab;
  go(5);
}
function studioHome() {
  if (!runs.length) return "";
  const r = runs.find(canReplay);
  return `<button class="studioBanner" onclick="openStudio(${r ? runs.indexOf(r) : 0},${r ? 0 : 2})"><span class="labIcon">${icon("scan-line")}</span><span><b>Studio de performance</b><small>${r ? "Rejouer ma course · Comparer mes temps de passage" : "Comparer mes allures à fréquence cardiaque proche"}</small></span><span class="push">Ouvrir le Studio</span></button>`;
}
function studioPage() {
  return `<div id="lab"><div class="labNav">${labTitles.map((name, i) => `<button aria-pressed="${studioTab === i}" onclick="studioTab=${i};go(5)">${icon(["git-compare", "timer", "heart-pulse", "chart-column"][i])}${name}</button>`).join("")}</div>
 <div id="labBody"></div></div>`;
}
function runOptions(selected, exclude, all = false) {
  return runs
    .map((r, i) =>
      r !== exclude && (all || canReplay(r))
        ? `<option value="${i}" ${r === selected ? "selected" : ""}>${date(r.date, true)} · ${esc(r.name)} · ${num(r.km)} km</option>`
        : "",
    )
    .join("");
}
function studioStart() {
  const panel = $("#labBody");
  if (!runs.length) {
    panel.innerHTML = "<section>Ajoute une sortie pour commencer.</section>";
    return;
  }
  if (studioTab === 1) return recordRoom(panel);
  if (studioTab === 2) return enduranceRoom(panel);
  const r = canReplay(currentRun()) ? currentRun() : runs.find(canReplay);
  if (!r) {
    panel.innerHTML =
      '<section><h2>Séries de la montre requises</h2><p>Le duel et les répétitions utilisent les relevés des activités synchronisées par Strava. Pour les résumés importés, ouvre Endurance.</p><button class="outline" onclick="studioTab=2;go(5)">Voir mon endurance</button></section>';
    return;
  }
  primaryID = runKey(r);
  const b = runs.find(
    (v) => v !== r && canReplay(v) && runKey(v) === challengerID,
  );
  const aim = db.race
    ? Math.round(db.race.t / db.race.km)
    : Math.round(r.t / r.km);
  panel.innerHTML = `<div class="labSelect"><label>Sortie analysée<select id="courseA">${runOptions(r)}</select></label>
 ${
   studioTab === 0
     ? `<label>Comparer à<select id="courseB"><option value="">Allure constante${db.race ? " · objectif" : ""}</option>${runOptions(b, r)}</select></label>
 <label id="paceField" ${b ? "hidden" : ""}>Cible (min/km)<input id="labPace" value="${time(aim, true)}" inputmode="text" pattern="[0-9]{1,3}:[0-5][0-9]" required></label>`
     : ""
 }</div>
 <div id="labContent" aria-live="polite"><section>Lecture des mesures…</section></div>`;
  $("#courseA").onchange = (e) => {
    primaryID = runKey(runs[e.target.value]);
    if (primaryID === challengerID) challengerID = null;
    studioStart();
  };
  if ($("#courseB")) {
    $("#courseB").onchange = (e) => {
      challengerID = runKey(runs[e.target.value]);
      studioStart();
    };
    $("#labPace").onchange = (e) => {
      if (!e.target.reportValidity() || !(readClock(e.target.value) > 0))
        e.target.value = time(aim, true);
      loadStudio(r, null);
    };
  }
  loadStudio(r, b);
}
function readSession(r) {
  const key = runKey(r);
  if (db.demo) return Promise.resolve(simulatedSensors(r));
  const cached = replayMemory.get(key);
  if (cached && Date.now() - cached.at < 300000) return cached.promise;
  if (replayMemory.size >= 6)
    replayMemory.delete(replayMemory.keys().next().value);
  const promise = call("activity", { external: r.external }).catch((e) => {
    replayMemory.delete(key);
    throw e;
  });
  replayMemory.set(key, { at: Date.now(), promise });
  return promise;
}
let renderID = 0;
async function loadStudio(r, b) {
  const ticket = ++renderID,
    el = $("#labContent");
  try {
    const data = await readSession(r);
    if (!el.isConnected || ticket !== renderID) return;
    if (studioTab === 3) {
      intervalRoom(el, data);
      return;
    }
    const second = b ? await readSession(b) : null;
    if (!el.isConnected || ticket !== renderID) return;
    const target = b ? null : readClock($("#labPace").value);
    duelRoom(el, r, data, second, target);
  } catch (e) {
    if (!el.isConnected || ticket !== renderID) return;
    el.innerHTML = `<section><h2>Mesures indisponibles</h2><p>${esc(e.message)}</p><button class="outline" onclick="studioStart()">Réessayer</button></section>`;
  }
}
function replaySeries(data) {
  const trace = RunMath.track(data.samples);
  if (trace.length >= 2 && trace.at(-1)[1] > 0)
    return { trace, estimated: false };
  const coarse = [[0, 0]];
  for (const s of data.splits || []) {
    if (
      !Number.isFinite(s.seconds) ||
      !Number.isFinite(s.meters) ||
      s.meters <= 0 ||
      s.seconds <= 0
    )
      break;
    const [t, d] = coarse.at(-1);
    coarse.push([t + s.seconds, d + s.meters]);
  }
  return { trace: coarse, estimated: true };
}
function duelRoom(el, r, data, second, target) {
  const { trace: a, estimated } = replaySeries(data);
  const ref = second ? replaySeries(second) : null,
    b = ref?.trace;
  const total = Math.min(a.at(-1)[1], b ? b.at(-1)[1] : Infinity);
  if (!Number.isFinite(total) || total < 50 || total > 2000000) {
    el.innerHTML =
      "<section><h2>Aucun passage comparable</h2><p>Il faut une série de distances ou des kilomètres enregistrés sur les sorties choisies. Essaie une autre course.</p></section>";
    return;
  }
  const sample = (d) => {
    const point = RunMath.atDistance(a, d),
      other = b ? RunMath.atDistance(b, d)[0] : (target * d) / 1000;
    return { d, point, t: point[0], other, delta: other - point[0] };
  };
  const values = Array.from({ length: 301 }, (_, i) =>
    sample(total * (i / 300)),
  );
  const end = values.at(-1),
    peak = values.reduce((p, v) => (v.delta > p.delta ? v : p)),
    low = values.reduce((p, v) => (v.delta < p.delta ? v : p));
  const magnitude = Math.max(2, ...values.map((v) => Math.abs(v.delta)));
  const path = values
    .map((v, i) =>
      [i * 3, 107 - (95 * v.delta) / magnitude]
        .map((x) => x.toFixed(2))
        .join(","),
    )
    .join(" ");
  const coords = projectRoute(a),
    route = coords.filter(Boolean);
  const blocks = [];
  for (let start = 0; start < total - 0.01; start += 1000) {
    const left = sample(start),
      right = sample(Math.min(start + 1000, total)),
      meters = right.d - left.d;
    blocks.push({
      start,
      meters,
      time: right.t - left.t,
      ref: right.other - left.other,
      delta: right.delta - left.delta,
      end: right.d,
      climb:
        Number.isFinite(right.point[3]) && Number.isFinite(left.point[3])
          ? right.point[3] - left.point[3]
          : null,
    });
  }
  const full = blocks.filter((v) => v.meters >= 990);
  const worst = full
    .filter((v) => v.delta < -0.5)
    .sort((a, b) => a.delta - b.delta)[0];
  const best = full
    .filter((v) => v.delta > 0.5)
    .sort((a, b) => b.delta - a.delta)[0];
  const deltaLabel = (d) =>
    Math.abs(d) < 0.5
      ? "À égalité"
      : clockTime(Math.abs(d)) + (d > 0 ? " d’avance" : " de retard");
  const statement =
    `À ${num(total / 1000)} km, tu as ${Math.abs(end.delta) < 0.5 ? "le même temps que la référence" : deltaLabel(end.delta)}.` +
    (best
      ? " Meilleur gain au km " +
        Math.round(best.end / 1000) +
        " (" +
        Math.round(best.delta) +
        " s)."
      : "") +
    (worst
      ? " Plus gros écart défavorable au km " +
        Math.round(worst.end / 1000) +
        " (" +
        Math.round(-worst.delta) +
        " s)."
      : "");
  el.innerHTML = `<section class="replay">
 <div class="rHeader"><div><small>Écart cumulé · <span id="rDistance"></span></small><h2 id="rGap"></h2></div>
 <div class="rClocks"><span>Ma sortie<b id="rTime"></b></span><span>${b ? "Autre sortie" : "Cible"}<b id="rRef"></b></span></div></div>
 <div class="rView"><div class="rPlot">
 <div class="rLegend"><small>Avance</small><small>+${Math.ceil(magnitude)} s</small></div>
 <svg id="raceChart" viewBox="0 0 900 214" preserveAspectRatio="none" role="img" aria-label="Écart de temps cumulé, avance en vert, retard en rose">
 <defs><linearGradient id="raceFill" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="214"><stop stop-color="#57eabc" stop-opacity=".44"/><stop offset=".5" stop-color="#57eabc" stop-opacity=".04"/><stop offset=".5" stop-color="#fd838f" stop-opacity=".04"/><stop offset="1" stop-color="#fd838f" stop-opacity=".45"/></linearGradient>
 <clipPath id="positive"><rect width="900" height="107"/></clipPath></defs>
 <path d="M0 54H900 M0 160H900 M225 0V214 M450 0V214 M675 0V214" stroke="#293b46" stroke-dasharray="4 5"/>
 <path d="M0 107H900" stroke="#627380"/>
 <polygon points="0,107 ${path} 900,107" fill="url(#raceFill)"/>
 <polyline points="${path}" fill="none" stroke="#fd838f" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
 <polyline points="${path}" fill="none" stroke="#57eabc" stroke-width="2.5" clip-path="url(#positive)" vector-effect="non-scaling-stroke"/>
 <path id="nowLine" stroke="#eee" stroke-dasharray="5 3"/></svg>
 <div class="rLegend"><small>Retard</small><small>−${Math.ceil(magnitude)} s</small></div></div>
 ${route.length ? `<div class="routeMap"><span>Ma position</span><svg viewBox="0 0 360 220"><polyline points="${route.join(" ")}" fill="none" stroke="#42596a" stroke-width="3"/><polyline id="travelled" fill="none" stroke="#57eabc" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><circle id="rPin" fill="white" r="5" stroke="#0a1a1c" stroke-width="2"/></svg></div>` : ""}</div>
 <div class="scrub"><button id="playRace" class="primary">Lecture</button><input id="position" aria-label="Position sur le parcours" min="0" max="10000" value="10000" type="range"><select aria-label="Durée du replay" id="speed"><option value="12">12 s</option><option value="30">30 s</option><option value="60">1 min</option></select></div>
 <div class="rLegend"><small id="liveData"></small><small>${num(total / 1000)} km</small></div>
 <p class="verdict">${statement}</p>
 <small>${estimated || ref?.estimated ? "Estimation à partir des passages kilométriques pour au moins une sortie. Les temps peuvent exclure des pauses." : "Temps écoulé interpolé à distance égale, pauses incluses."} ${b ? "Comparaison limitée à la distance commune. Les parcours peuvent différer." : "La cible se règle en haut de page."}</small>
 </section>
 <div class="labPair"><section><div class="rHeader"><h2>Gains et pertes</h2><small>Par portion</small></div>
 <div class="deltaLine"><small>Km</small><small>Temps</small><small>Réf.</small><small>Écart</small><small>Alt. ±</small></div>
 ${blocks.map((v, i) => `<button data-jump="${v.end}" class="deltaLine"><span>${v.meters < 990 ? num(v.end / 1000) : i + 1}</span><span>${clockTime(v.time)}</span><span>${clockTime(v.ref)}</span><b class="${v.delta >= 0 ? "mint" : "coral"}">${signed(Math.round(v.delta), " s")}</b><span>${v.climb === null ? "—" : signed(Math.round(v.climb), " m")}</span></button>`).join("")}
 <small class="note">Sélectionne une portion pour déplacer le curseur. L’altitude indique la variation nette sur ta sortie.</small></section>
 <div><section><h2>Moments clés</h2>${[
   ["Avance maximale", peak],
   ["Retard maximal", low],
 ]
   .map(
     ([label, v]) =>
       `<button class="moment" data-jump="${v.d}"><span>${label}<small>${Math.abs(v.delta) < 0.5 ? "Aucun écart" : "à " + num(v.d / 1000) + " km"}</small></span><b>${clockTime(Math.abs(v.delta))}</b></button>`,
   )
   .join("")}</section>
 <section id="drift"></section>
 <button id="shareLab" class="outline">${icon("clipboard-list")} Préparer mon débrief</button></div></div>`;
  const slider = $("#position"),
    play = $("#playRace");
  let anim = 0;
  function paintCursor() {
    const pos = +slider.value / 10000,
      { d, t, other, delta, point } = sample(total * pos);
    $("#rDistance").textContent = num(d / 1000) + " km";
    $("#rGap").textContent = deltaLabel(delta);
    $("#rGap").className = delta >= 0 ? "mint" : "coral";
    $("#rTime").textContent = clockTime(t);
    $("#rRef").textContent = clockTime(other);
    $("#nowLine").setAttribute("d", "M" + Math.min(899, pos * 900) + " 0V214");
    $("#liveData").textContent = [
      d > 0 ? "Moy. " + paceText((t * 1000) / d) : "Départ",
      bpm(point[2]) ? bpm(point[2]) + " bpm" : "",
      Number.isFinite(point[3]) ? Math.round(point[3]) + " m" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (route.length) {
      let idx = a.findIndex((s) => s[1] >= d);
      if (idx < 0) idx = a.length - 1;
      const pts = coords.slice(0, idx + 1).filter(Boolean);
      $("#travelled").setAttribute("points", pts.join(" "));
      const pin = $("#rPin");
      pin.style.display = pts.length ? "" : "none";
      if (pts.length) {
        pin.setAttribute("cx", pts.at(-1)[0]);
        pin.setAttribute("cy", pts.at(-1)[1]);
      }
    }
  }
  function stop() {
    cancelAnimationFrame(anim);
    anim = 0;
    play.textContent = "Lecture";
  }
  function jump(m) {
    stop();
    slider.value = (m / total) * 10000;
    paintCursor();
  }
  play.onclick = () => {
    if (anim) {
      stop();
      return;
    }
    if (+slider.value >= 10000) slider.value = 0;
    let progress = +slider.value,
      last = performance.now();
    play.textContent = "Pause";
    function tick(now) {
      if (!slider.isConnected) return;
      progress += (10 * (now - last)) / Number($("#speed").value);
      last = now;
      slider.value = progress;
      paintCursor();
      if (progress >= 10000) stop();
      else anim = requestAnimationFrame(tick);
    }
    anim = requestAnimationFrame(tick);
  };
  slider.oninput = () => {
    stop();
    paintCursor();
  };
  $("#raceChart").onpointerdown = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    jump((total * (e.clientX - box.left)) / box.width);
  };
  el.querySelectorAll("[data-jump]").forEach(
    (btn) =>
      (btn.onclick = () => {
        jump(+btn.dataset.jump);
        $(".replay").scrollIntoView({ block: "nearest" });
      }),
  );
  let driftLine = "";
  function drift(trim) {
    const value = RunMath.efficiency(a, trim);
    driftLine = value
      ? "Évolution du rapport vitesse / FC · " +
        signed(+(-value.drift).toFixed(1), " %")
      : "";
    $("#drift").innerHTML =
      `<h2>Efficacité cardio</h2><label><input type="checkbox" ${trim ? "checked" : ""}> Retirer 5 min au début et à la fin</label>${
        value
          ? `<b class="driftNumber">${signed(+(-value.drift).toFixed(1), " %")}</b>
 <p>Vitesse par battement, seconde moitié comparée à la première.</p>
 ${[value.first, value.last].map((v, i) => `<div class="rLegend"><small>Moitié ${i + 1}</small><b>${paceText(v.pace)}</b><small>${Math.round(v.hr)} bpm</small></div>`).join("")}
 <small>À lire sur un effort régulier. Une côte, la chaleur ou un fractionné peuvent modifier ce rapport.</small>`
          : "<p>Il faut 20 minutes en mouvement et au moins 90 % de cardio exploitable dans chaque moitié.</p>"
      }`;
    $("#drift input").onchange = (e) => drift(e.target.checked ? 300 : 0);
  }
  drift(0);
  paintCursor();
  lucide.createIcons();
  $("#shareLab").onclick = () =>
    labReport(r, [
      b
        ? "Référence · " +
          (runs.find((x) => runKey(x) === challengerID)?.name || "autre sortie")
        : "Cible · " + paceText(target),
      statement,
      driftLine,
    ]);
}
function labReport(r, lines) {
  const text = [
    db.demo ? "DÉMONSTRATION" : "",
    date(r.date, true) + " · " + r.name,
    summary(r),
    ...lines,
    effort(r) ? "Effort · " + r.rpe + "/10" : "",
    r.note,
  ]
    .filter(Boolean)
    .join("\n");
  openBox(
    "Débrief pour le coach",
    `<p>Relis ce bilan et copie-le pour Nolio. Aucun envoi automatique.</p><textarea id="labReport" rows="12">${esc(text)}</textarea><button class="primary" id="labCopy">Copier le bilan</button>`,
  );
  $("#labCopy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("#labReport").value);
      $("#labCopy").textContent = "Copié";
    } catch {
      $("#labReport").select();
      $("#labCopy").textContent = "Texte sélectionné · utilise Copier";
    }
  };
}
let demoIndex = null;
function demoRecords() {
  if (demoIndex) return demoIndex;
  const records = {};
  for (const r of samples) {
    const data = simulatedSensors(r).samples;
    records[runKey(r)] = RunMath.bests(
      data.map((p) => p[0]),
      data.map((p) => p[1]),
    );
  }
  return (demoIndex = {
    total: samples.length,
    scanned: samples.length,
    records,
  });
}
function sessionBests(data) {
  const bests =
    data.bests ||
    RunMath.bests(
      data.samples.map((s) => s[0]),
      data.samples.map((s) => s[1]),
    );
  const rows = RunMath.distances.filter((d) => bests[d]);
  if (!rows.length) return "";
  return `<details class="lapTable"><summary>Meilleurs passages de cette sortie</summary>
 ${rows
   .map((m) => {
     const { seconds, start } = bests[m];
     return `<div class="rLegend"><b>${distanceText(m)}</b><small>km ${num(start / 1000)} à ${num((start + m) / 1000)}</small><b>${clockTime(seconds)}</b></div>`;
   })
   .join("")}
 <small>Temps écoulé estimé sur la distance complète, pauses comprises. Les coupures de mesure de plus de 30 secondes sont exclues.</small></details>`;
}
let recordYear = "";
function recordRoom(panel) {
  const index = db.demo ? demoRecords() : effortIndex;
  if (!index?.total) {
    panel.innerHTML =
      "<section><h2>Meilleurs passages</h2><p>Connecte puis synchronise Strava pour analyser les temps relevés pendant les courses. Une distance et une durée totales ne suffisent pas à reconstituer les passages.</p></section>";
    return;
  }
  const indexed = runs
    .map((r, i) => ({ r, i, records: index.records[runKey(r)] }))
    .filter((x) => x.records);
  const years = [...new Set(indexed.map((x) => x.r.date.slice(0, 4)))];
  if (!years.includes(recordYear)) recordYear = "";
  const list = indexed.filter((x) => x.r.date.startsWith(recordYear));
  const efforts = (d) =>
    list
      .filter((x) => x.records[d])
      .map((x) => ({ ...x, ...x.records[d] }))
      .sort((a, b) => a.seconds - b.seconds);
  const ranking = efforts(recordDistance);
  const winner = ranking[0];
  const all = RunMath.distances.map((m) => [m, efforts(m)[0]]);
  const selected = distanceText(recordDistance);
  panel.innerHTML = `<section class="indexStatus"><div><h2>Meilleurs passages</h2><p>${index.scanned} / ${index.total} sorties examinées · ${indexed.filter((x) => Object.keys(x.records).length).length} avec passage mesuré</p></div>
 <select id="recordYear" aria-label="Année des passages"><option value="">Tout l’historique</option>${years.map((y) => `<option ${recordYear === y ? "selected" : ""}>${y}</option>`).join("")}</select>
 ${index.total > index.scanned ? '<button id="scanMore">Analyser le lot suivant</button>' : ""}
 <small id="scanInfo" class="${index.error ? "warn" : ""}">${esc(index.error || (index.scanned < index.total ? "Les synchronisations toutes les 8 h traitent jusqu’à 24 sorties de plus. Tu peux aussi avancer manuellement." : "Temps écoulé sur une portion continue, même au milieu d’une sortie plus longue."))}</small></section>
 <div class="recordStrip">${all.map(([m, v]) => `<button aria-pressed="${m === recordDistance}" onclick="recordDistance=${m};studioStart()"><small>${distanceText(m)}</small><b>${v ? clockTime(v.seconds) : "—"}</b></button>`).join("")}</div>
 ${
   winner
     ? `<div class="labPair"><section><div class="rHeader"><h2>Classement · ${selected}</h2><small>${ranking.length} sorties</small></div>
 <div class="leaderboard">${ranking.map((x, i) => `<button class="leaderRow" onclick="detail(${x.i})"><b>${i + 1}</b><span>${esc(x.r.name)}<small>${date(x.r.date, true)} · km ${num(x.start / 1000)} à ${num((x.start + recordDistance) / 1000)}</small></span><span>${clockTime(x.seconds)}<small>${i ? "+" + clockTime(x.seconds - winner.seconds) : "Meilleur temps"}</small></span></button>`).join("")}</div></section>
 <section class="personalBest"><small>Meilleur ${selected} analysé</small><h2>${clockTime(winner.seconds)}</h2><p>${paceText((winner.seconds * 1000) / recordDistance)} · ${date(winner.r.date, true)}</p>
 ${ranking.length > 1 ? `<button class="outline" id="raceBest">Rejouer les deux sorties</button>` : ""}
 <p>Un seul passage par sortie. Le chrono est estimé par interpolation entre les points de la montre. Il inclut les pauses mais exclut les portions traversant un trou de mesure de plus de 30 secondes.</p><small>La distance entière doit avoir été enregistrée. Un 4,99 km ne compte pas comme un 5 km. Les résultats peuvent donc différer des temps officiels.</small></section></div>`
     : "<section>Aucun passage complet sur cette distance dans les données analysées.</section>"
 }`;
  $("#recordYear").onchange = (e) => {
    recordYear = e.target.value;
    recordRoom(panel);
  };
  if ($("#raceBest"))
    $("#raceBest").onclick = () => openStudio(winner.i, 0, ranking[1].i);
  const scan = $("#scanMore");
  if (scan)
    scan.onclick = async () => {
      scan.disabled = true;
      scan.textContent = "Calcul en cours…";
      try {
        const result = await call("efforts");
        effortIndex = result.efforts;
        if (scan.isConnected) recordRoom(panel);
      } catch (e) {
        if (scan.isConnected) {
          scan.disabled = false;
          scan.textContent = "Réessayer";
          $("#scanInfo").textContent = e.message;
        }
      }
    };
}
let hrCenter = null,
  hrBand = 5,
  periodDays = 28,
  terrainLimit = 15,
  minDuration = 20;
let studyEnd = null;
function enduranceRoom(panel) {
  const recent = runs.filter((r) => bpm(r.hr));
  const typical = Math.round(RunMath.median(recent.map((r) => r.hr)) || 145);
  if (!hrCenter) hrCenter = typical;
  panel.innerHTML = `<section class="endurance"><h2>Est-ce que je cours plus vite à cardio comparable ?</h2>
 <p>Compare la médiane des allures de tes sorties dans deux périodes consécutives. La cible initiale est la médiane des fréquences cardiaques moyennes de tout ton historique, ou 145 bpm sans donnée.</p>
 <form id="hrStudy">
 <label>Fin de période<input type="date" name="until" required max="${ago(0)}" value="${studyEnd || ago(0)}"></label>
 <label>Centre (bpm)<input type="number" min="45" max="240" required value="${hrCenter}" name="center"></label>
 ${[
   ["Fenêtre", "band", [3, 5, 8, 10, 15], hrBand, (v) => "± " + v + " bpm"],
   [
     "Périodes",
     "period",
     [14, 28, 42, 60, 90, 182, 365],
     periodDays,
     (v) => "2 × " + v + " jours",
   ],
   [
     "D+ maximal",
     "slope",
     [5, 10, 15, 25, 50, 9999],
     terrainLimit,
     (v) => (v === 9999 ? "Tous terrains" : v + " m/km"),
   ],
   [
     "Durée mini",
     "duration",
     [0, 20, 30, 45, 60, 90],
     minDuration,
     (v) => v + " min",
   ],
 ]
   .map(
     ([label, key, opts, sel, format]) =>
       `<label>${label}<select name="${key}">${opts.map((v) => `<option value="${v}" ${v === sel ? "selected" : ""}>${format(v)}</option>`).join("")}</select></label>`,
   )
   .join("")}
 <button class="primary">Comparer</button></form></section>
 <div id="studyResults"></div>`;
  function render() {
    const shift = studyEnd
      ? Math.round((Date.parse(ago(0)) - Date.parse(studyEnd)) / 86400000)
      : 0;
    const periods = [
      inPeriod(shift + periodDays, shift + periodDays * 2 - 1),
      inPeriod(shift, shift + periodDays - 1),
    ].map((rows, i) => {
      const items = rows.filter(
        (r) =>
          bpm(r.hr) &&
          Math.abs(r.hr - hrCenter) <= hrBand &&
          r.t >= minDuration * 60 &&
          (terrainLimit === 9999 || r.up / r.km <= terrainLimit),
      );
      return {
        items,
        pace: RunMath.median(items.map((r) => r.t / r.km)),
        hr: RunMath.median(items.map((r) => r.hr)),
        from: ago(shift + periodDays * (2 - i) - 1),
        to: ago(shift + periodDays * (1 - i)),
      };
    });
    const [old, now] = periods,
      delta = Math.round(now.pace - old.pace),
      enough = periods.every((v) => v.items.length >= 3);
    const statement = !enough
      ? "Moins de trois sorties dans au moins une période. Élargis la fenêtre ou la période pour comparer."
      : delta === 0
        ? "Allure médiane stable à la seconde près."
        : `Du ${date(now.from, true)} au ${date(now.to, true)}, ton allure médiane est ${Math.abs(delta)} s/km plus ${delta > 0 ? "lente" : "rapide"} dans la plage ${hrCenter - hrBand}–${hrCenter + hrBand} bpm.`;
    const all = periods.flatMap((p) => p.items);
    const speeds = all.map((r) => r.t / r.km),
      lo = Math.min(...speeds),
      hi = Math.max(...speeds);
    const y = (p) => (hi === lo ? 50 : 9 + ((p - lo) / (hi - lo)) * 82);
    const x = (r) =>
      4 +
      (92 * (Date.parse(r.date) - Date.parse(old.from))) /
        (86400000 * (2 * periodDays - 1));
    $("#studyResults").innerHTML =
      `<section><div class="rHeader"><h2>Allure à ${hrCenter - hrBand}–${hrCenter + hrBand} bpm</h2><small>${all.length} sorties retenues</small></div>
 ${
   all.length
     ? `<div class="scatter"><span>${paceText(lo)}</span><span>${paceText(hi)}</span>
 ${periods.map((p, i) => `<div class="half h${i}">${p.pace ? `<i style="top:${y(p.pace)}%"></i>` : ""}</div>${p.items.map((r) => `<button style="left:${x(r)}%;top:${y(r.t / r.km)}%" class="h${i}" title="${date(r.date)} · ${paceText(r.t / r.km)} · ${bpm(r.hr)} bpm" aria-label="Ouvrir la sortie du ${date(r.date)}" onclick="detail(${runs.indexOf(r)})"></button>`).join("")}`).join("")}</div>
 <div class="rLegend"><small>${date(old.from)}</small><small>${date(now.from)}</small><small>${date(now.to)}</small></div>`
     : ""
 }
 <p class="verdict">${statement}</p>
 <small>Chaque point ouvre une séance. Les traits horizontaux indiquent les médianes. Ce filtre ne corrige ni la météo, ni la fatigue, ni les différences de parcours. Un D+ manquant vaut zéro dans les résumés.</small></section>
 <div class="periods">${periods.map((p, i) => `<section class="h${i}"><small>${date(p.from, true)} – ${date(p.to, true)}</small><h2>${paceText(p.pace)}</h2><p>${p.items.length} sorties · FC médiane ${p.hr ? num(p.hr) + " bpm" : "—"}</p><div class="leaderboard">${p.items.map((r) => compactRun(r)).join("")}</div></section>`).join("")}</div>`;
  }
  $("#hrStudy").onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    studyEnd = form.get("until");
    [hrCenter, hrBand, periodDays, terrainLimit, minDuration] = [
      "center",
      "band",
      "period",
      "slope",
      "duration",
    ].map((k) => Number(form.get(k)));
    render();
    lucide.createIcons();
  };
  render();
}
function intervalRoom(panel, data) {
  const hasLaps = data.laps?.length >= 2;
  const source = hasLaps ? data.laps : data.splits || [];
  if (source.length < 2) {
    panel.innerHTML =
      "<section>Il faut au moins deux tours ou deux passages kilométriques.</section>";
    return;
  }
  const run = currentRun();
  panel.innerHTML = `<section><div class="rHeader"><h2>${hasLaps ? "Tours de la montre" : "Passages kilométriques"}</h2>${hasLaps && data.splits.length >= 2 ? '<select id="lapSource" aria-label="Découpage"><option>Tours</option><option>Kilomètres</option></select>' : ""}</div>
 <p>Sélectionne uniquement les efforts à comparer. Retire l’échauffement et les récupérations. ${hasLaps ? "" : "Les tours de la montre sont absents. Les kilomètres servent de repères."}</p>
 <div class="repActions"><button data-rep="all">Tous</button><button data-rep="odd">Impairs</button><button data-rep="even">Pairs</button><button data-rep="fast">Rapides</button><button data-rep="none">Aucun</button></div>
 <div class="repLayout"><div><div class="repRow"><small>N°</small><small>Distance</small><small>Durée</small><small>Allure</small><small>FC</small></div><div id="reps"></div></div><div id="repResult"></div></div></section>`;
  function setup() {
    const useSplits = !hasLaps || $("#lapSource")?.selectedIndex === 1;
    const list = useSplits ? data.splits : source;
    const speeds = list.map((l) => l.meters / l.seconds),
      median = RunMath.median(speeds);
    $("#reps").innerHTML = list
      .map(
        (l, i) =>
          `<label class="repRow"><span><input type="checkbox" checked>${i + 1}</span><span>${Math.round(l.meters)} m</span><span>${clockTime(l.seconds)}</span><span>${time(1000 / speeds[i], true)}</span><span>${bpm(l.hr) || "—"}</span></label>`,
      )
      .join("");
    const checks = [...$("#reps").querySelectorAll("input")];
    function draw() {
      const chosen = list.filter((_, i) => checks[i].checked),
        stats = RunMath.repeats(chosen);
      const box = $("#repResult");
      if (!stats) {
        box.innerHTML = "<p>Coche au moins deux efforts.</p>";
        return;
      }
      const { paces, mean, cv, delta, n } = stats;
      const max = Math.max(...paces),
        min = Math.min(...paces);
      const label =
        delta < -0.5
          ? "plus rapides"
          : delta > 0.5
            ? "plus lents"
            : "aussi rapides";
      const drift =
        n === 1
          ? `Dernier effort · ${signed(Math.round(delta))} s/km par rapport au premier.`
          : `Les ${n} derniers efforts sont ${label} que les ${n} premiers (écart médian de ${signed(Math.round(delta))} s/km).`;
      const dist = chosen.reduce((s, v) => s + v.meters, 0);
      const conclusion = `${chosen.length} efforts · ${num(dist / 1000)} km. Moyenne des allures · ${paceText(mean)}. Variation · ${num(+cv.toFixed(1))} %.`;
      box.innerHTML = `<h3>${chosen.length} efforts · ${num(dist / 1000)} km</h3><div class="repBars">${paces.map((p, j) => `<div class="repBar"><small>${list.indexOf(chosen[j]) + 1}</small><div><i style="width:${max === min ? 90 : 40 + (58 * (max - p)) / (max - min)}%"></i></div><b>${paceText(p)}</b></div>`).join("")}</div>
 ${runFigures([
   ["Allure moyenne", paceText(mean)],
   ["Variation", num(+cv.toFixed(1)) + " %"],
   ["Écart extrêmes", Math.round(max - min) + " s/km"],
 ])}
 <p class="verdict">${drift}</p><small>Barres relatives, plus longues pour les efforts plus rapides. Les allures ont le même poids. La variation est l’écart-type divisé par la moyenne.</small>
 <button class="outline" id="shareReps">Préparer le débrief</button>`;
      $("#shareReps").onclick = () =>
        labReport(run, [
          conclusion,
          drift,
          (useSplits ? "Kilomètres retenus · " : "Tours retenus · ") +
            chosen.map((l) => list.indexOf(l) + 1).join(", "),
        ]);
    }
    $("#reps").onchange = draw;
    panel.querySelectorAll("[data-rep]").forEach(
      (btn) =>
        (btn.onclick = () => {
          const rule = btn.dataset.rep;
          checks.forEach(
            (c, i) =>
              (c.checked =
                rule === "all" ||
                (rule === "odd" && i % 2 === 0) ||
                (rule === "even" && i % 2 === 1) ||
                (rule === "fast" && speeds[i] > median)),
          );
          draw();
        }),
    );
    draw();
  }
  if ($("#lapSource")) $("#lapSource").onchange = setup;
  setup();
}
