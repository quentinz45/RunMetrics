const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const colors = ["#57eabc", "#81aaff", "#bc95ff", "#ff9971"];
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const day = (d) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
function ago(n) {
  let d = new Date();
  d.setDate(d.getDate() - n);
  return day(d);
}
const date = (d, year = false) =>
  new Date(d + "T12:00").toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });
const num = (n) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const pad = (n) => String(n).padStart(2, "0");
function time(t, pace = false) {
  t = Math.round(t);
  return pace
    ? Math.floor(t / 60) + ":" + pad(t % 60)
    : Math.floor(t / 3600) + "h " + pad(Math.floor(t / 60) % 60) + "min";
}
let db = JSON.parse(
    localStorage.runMetrics || '{"runs":[],"goal":40,"demo":true}',
  ),
  page = 0,
  weeks = 12,
  metric = 0;
db.plans ??= [];
for (const r of db.runs) r.id ??= crypto.randomUUID();
let samples = [];
[14, 23, 19, 32, 25, 29, 43, 31, 37, 29, 45, 32].forEach((km, i) => {
  let count = [2, 3, 2, 4, 3, 3, 5, 4, 4, 3, 5, 3][i];
  for (let j = 0; j < count; j++) {
    let k = +(km / count + (j - (count - 1) / 2) * 1.6).toFixed(2);
    samples.push({
      name: [
        "Sortie longue",
        "Fractionné",
        "Footing du matin",
        "Endurance fondamentale",
        "Sortie du soir",
      ][j],
      date: ago((11 - i) * 7 + Math.floor((j * 7) / count)),
      km: k,
      t: Math.round(k * (281 + ((i * 17 + j * 31) % 65))),
      up: Math.round(k * (3 + ((i * 7) % 11) + j)),
    });
  }
});
samples.push(
  ...samples.map((r) => ({
    ...r,
    date: ago(
      Math.round((Date.parse(ago(0)) - Date.parse(r.date)) / 86400000) + 84,
    ),
    km: r.km * 0.9,
    t: r.t * 0.93,
    up: Math.round(r.up * 1.1),
  })),
);
let runs,
  limit = 50;
function save() {
  try {
    localStorage.runMetrics = JSON.stringify(db);
  } catch {
    alert(
      "Stockage indisponible ou plein. La modification n’a pas été enregistrée. Exporte une sauvegarde avant de quitter.",
    );
  }
  modal.close();
  go(page);
}
function go(p) {
  page = p;
  runs = [...(db.demo ? samples : db.runs)].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  document
    .querySelectorAll("nav button")
    .forEach((el, i) => el.classList.toggle("active", p === i));
  main.innerHTML =
    '<div class="top flex"><div><h1>' +
    ["Tableau de bord", "Mes activités", "Mes records", "Planning du coach"][
      p
    ] +
    "</h1><p>" +
    (db.demo
      ? "Données de démonstration"
      : "Mes données · " + runs.length + " sorties") +
    '</p></div><div style="width:auto" class="push"></div>' +
    (!p
      ? '<select aria-label="Période" onchange="weeks=+this.value;go(0)">' +
        [4, 8, 12, 24]
          .map(
            (n) =>
              "<option " +
              (weeks === n ? "selected" : "") +
              ' value="' +
              n +
              '">' +
              n +
              " dernières semaines</option>",
          )
          .join("") +
        "</select>"
      : "") +
    `<button onclick="importBox(${p === 3 ? 2 : 0})">${icon("upload")}Importer${p === 3 ? " Nolio" : ""}</button>
    <button class="primary" onclick="${p === 3 ? "planBox()" : "add()"}">${icon("plus")}${p === 3 ? "Planifier" : "Ajouter une sortie"}</button></div>`;
  if (!p) {
    dashboard();
    main.innerHTML += nextSession();
  }
  if (p === 3) main.innerHTML += planning();
  else if (p === 2) {
    main.innerHTML +=
      '<div class="stats">' +
      [
        "Plus longue sortie",
        "Meilleure allure",
        "Plus grand dénivelé",
        "Durée maximale",
      ]
        .map((title, i) => {
          let r = runs
            .slice()
            .sort(
              (a, b) =>
                [b.km - a.km, a.t / a.km - b.t / b.km, b.up - a.up, b.t - a.t][
                  i
                ],
            )[0];
          return (
            "<section>" +
            title +
            '<div class="value">' +
            (r
              ? [
                  num(r.km) + " km",
                  time(r.t / r.km, true) + "/km",
                  r.up + " m",
                  time(r.t),
                ][i]
              : "—") +
            "</div>" +
            (r
              ? '<button class="link" onclick="detail(' +
                runs.indexOf(r) +
                ')">' +
                esc(r.name) +
                "</button>"
              : "") +
            "</section>"
          );
        })
        .join("") +
      "</div>";
  } else
    main.innerHTML +=
      '<section class="list"><div class="flex"><h2>' +
      (p ? "Toutes les sorties" : "Activités récentes") +
      "</h2>" +
      (!p
        ? '<button class="link push" onclick="go(1)">Tout voir ' +
          icon("arrow-right") +
          "</button>"
        : "") +
      "</div>" +
      (runs.length
        ? runs
            .slice(0, p ? limit : 3)
            .map(
              (r, i) =>
                '<button class="row" onclick="detail(' +
                i +
                ')"><div class="flex"><span class="icon" style="--c:' +
                colors[i % 4] +
                '">' +
                icon("footprints") +
                "</span><div>" +
                esc(r.name) +
                "<small>" +
                date(r.date, true) +
                (r.source ? " · " + esc(r.source) : "") +
                "</small></div></div><div>" +
                num(r.km) +
                " km<small>Distance</small></div><div>" +
                time(r.t) +
                "<small>Durée</small></div><div>" +
                time(r.t / r.km, true) +
                " /km<small>Allure</small></div><div>" +
                r.up +
                " m<small>Dénivelé +</small></div>" +
                icon("chevron-right") +
                "</button>",
            )
            .join("")
        : "Ajoute ta première sortie pour commencer.") +
      (p === 1 && runs.length > limit
        ? `<button onclick="limit+=50;go(1)">Afficher plus (${runs.length - limit} restantes)</button>`
        : "") +
      "</section>";
  lucide.createIcons();
}
function totals(list) {
  const sum = (k) => list.reduce((v, r) => v + r[k], 0);
  return [
    sum("km"),
    sum("t"),
    sum("km") ? sum("t") / sum("km") : 0,
    sum("up"),
    list.length,
  ];
}
function graph(data, i, big = false) {
  let w = big
      ? Math.max(
          275,
          Math.min(innerWidth * 0.92, 1190) * (innerWidth <= 760 ? 1 : 0.64) -
            40,
        )
      : 100,
    h = big ? 191 : 35,
    x0 = big ? 40 : 1,
    y0 = big ? 25 : 3;
  let max = Math.ceil(Math.max(1, ...data) / 4) * 4,
    c = colors[i],
    id = (big ? "large" : "small") + i;
  let points = data.map((v, j) => [
    x0 + (j * (w - x0 - 12)) / (data.length - 1),
    y0 + h - (h * v) / max,
  ]);
  let d = "M" + points[0];
  points.slice(1).forEach(([x, y], j) => {
    let [a, b] = points[j],
      mid = (x + a) / 2;
    d += " C" + mid + " " + b + " " + mid + " " + y + " " + x + " " + y;
  });
  let grid = "";
  if (big)
    for (let j = 0; j <= 4; j++) {
      let y = y0 + (j * h) / 4,
        v = (max * (4 - j)) / 4;
      grid +=
        '<text x="0" y="' +
        (y + 4) +
        '">' +
        (i === 2 ? time(v, true) : num(v)) +
        '</text><path d="M40 ' +
        y +
        "H" +
        w +
        '" stroke="#2d3746" stroke-dasharray="4 5"/>';
    }
  return (
    '<svg class="' +
    (big ? "chart" : "spark") +
    '" viewBox="0 0 ' +
    w +
    " " +
    (big ? 253 : 40) +
    '" preserveAspectRatio="none" fill="#97a5b8" font-size="11"><defs><linearGradient id="' +
    id +
    '" x2="0" y2="1"><stop stop-color="' +
    c +
    '" stop-opacity=".32"/><stop offset="1" stop-color="' +
    c +
    '" stop-opacity="0"/></linearGradient></defs>' +
    grid +
    '<path d="' +
    d +
    " V" +
    (y0 + h) +
    " H" +
    x0 +
    ' Z" fill="url(#' +
    id +
    ')"/><path d="' +
    d +
    '" stroke="' +
    c +
    '" fill="none" stroke-width="' +
    (big ? 3 : 2) +
    '"/>' +
    (big
      ? points
          .map(([x, y], j) => {
            let label = date(ago((weeks - j) * 7 - 1));
            return (
              '<circle cx="' +
              x +
              '" cy="' +
              y +
              '" r="4.5" stroke="' +
              c +
              '" stroke-width="2.5" fill="#131a24"><title>' +
              label +
              " · " +
              (i === 2 ? time(data[j], true) : num(data[j])) +
              "</title></circle>" +
              (j % Math.ceil((weeks * 57) / w) === 0
                ? '<text x="' +
                  x +
                  '" y="244" text-anchor="middle">' +
                  label +
                  "</text>"
                : "")
            );
          })
          .join("")
      : "") +
    "</svg>"
  );
}
function dashboard() {
  const range = (a, b) =>
    runs.filter((r) => r.date >= ago(b - 1) && r.date <= ago(a));
  let n = weeks * 7,
    total = totals(range(0, n)),
    prior = totals(range(n, 2 * n));
  let series = Array.from({ length: weeks }, (_, j) =>
    totals(range(n - 7 * j - 7, n - 7 * j)),
  );
  let km = series.at(-1)[0],
    pct = Math.round((km / db.goal) * 100);
  let labels = ["Distance", "Durée (min)", "Allure", "Dénivelé (m)"];
  main.innerHTML +=
    '<div class="stats">' +
    ["Distance totale", "Temps de course", "Allure moyenne", "Dénivelé positif"]
      .map((title, i) => {
        let diff =
          prior[i] && total[i] ? (total[i] / prior[i] - 1) * 100 : null;
        return (
          '<section class="stat" style="--c:' +
          colors[i] +
          '"><div class="label"><span class="icon">' +
          icon(["route", "timer", "gauge", "mountain"][i]) +
          "</span>" +
          title +
          '</div><div class="value">' +
          [
            num(total[0]) + " <span>km</span>",
            time(total[1]),
            total[2] ? time(total[2], true) + " <span>/km</span>" : "—",
            num(total[3]) + " <span>m</span>",
          ][i] +
          '</div><small title="Par rapport aux ' +
          weeks +
          ' semaines précédentes">' +
          (diff === null
            ? "—"
            : '<b style="color:' +
              ((i === 2 ? -diff : diff) >= 0 ? colors[0] : colors[3]) +
              '">' +
              (diff >= 0 ? "+ " : "− ") +
              num(Math.abs(+diff.toFixed(1))) +
              " %</b>") +
          "</small>" +
          graph(
            series.map((a) => a[i]),
            i,
          ) +
          "</section>"
        );
      })
      .join("") +
    '</div><div class="grid"><section><div class="flex"><h2>Progression</h2><select class="push" aria-label="Indicateur" onchange="metric=this.selectedIndex;go(0)">' +
    labels
      .map(
        (l, i) =>
          "<option " +
          (i === metric ? "selected" : "") +
          ">" +
          l +
          (i === 0 ? " (km)" : i === 2 ? " (/km)" : "") +
          "</option>",
      )
      .join("") +
    "</select></div>" +
    graph(
      series.map((a) => a[metric] / (metric === 1 ? 60 : 1)),
      metric,
      true,
    ) +
    '</section><section class="goal"><div class="flex"><h2>Objectif sur 7 jours</h2><button class="link push" aria-label="Modifier l’objectif" onclick="settings()">' +
    icon("pencil") +
    '</button></div><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="#293341" fill="none" stroke-width="9"/><circle cx="60" cy="60" r="52" stroke="' +
    colors[0] +
    '" fill="none" stroke-width="9" pathLength="100" stroke-dasharray="' +
    Math.min(100, pct) +
    ' 100" transform="rotate(-90 60 60)" stroke-linecap="round"/></svg><div class="center"><b>' +
    pct +
    "%</b><p>de l’objectif</p></div></div><b>" +
    num(km) +
    " / " +
    num(db.goal) +
    " km</b><p>" +
    (km >= db.goal
      ? "Objectif atteint !"
      : "Encore " + num(db.goal - km) + " km à parcourir") +
    "</p></section></div>";
}
function openBox(title, body) {
  modal.className = "";
  modal.scrollTop = 0;
  modal.innerHTML =
    '<div class="flex"><h2>' +
    title +
    '</h2><button class="link push" aria-label="Fermer" onclick="modal.close()">' +
    icon("x") +
    "</button></div>" +
    body;
  lucide.createIcons();
  modal.showModal();
}
function settings() {
  openBox(
    "Paramètres",
    '<form onsubmit="event.preventDefault();db.goal=+this.goal.value;save()"><label>Objectif sur 7 jours (km)<input name="goal" type="number" step=".1" min=".1" required value="' +
      db.goal +
      '"></label><button class="primary">Enregistrer</button></form><button onclick="db.demo=!db.demo;save()">' +
      (db.demo ? "Afficher mes données" : "Voir la démonstration") +
      '</button><p>Les données personnelles restent dans ce navigateur. La démonstration est séparée.</p><button onclick="download()">Exporter mes données (JSON)</button><label>Restaurer une sauvegarde<input type="file" accept=".json" onchange="restore(this.files[0])"></label>',
  );
}
function download() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ runs: db.runs, plans: db.plans, goal: db.goal })],
      { type: "application/json" },
    ),
  );
  a.download = "runmetrics.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function restore(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const legacy = Array.isArray(data),
      rows = legacy ? data : data.runs,
      plans = legacy ? db.plans : data.plans,
      goal = legacy ? db.goal : data.goal;
    if (
      !Array.isArray(rows) ||
      !rows.every(validRun) ||
      !Array.isArray(plans) ||
      !plans.every(validPlan) ||
      !Number.isFinite(goal) ||
      goal <= 0
    )
      throw Error();
    if (
      confirm(
        `Remplacer tes données par ${rows.length} sorties${legacy ? " (planning conservé)" : " et " + plans.length + " séances prévues"} ?`,
      )
    ) {
      db.runs = rows.map((r) => ({
        ...r,
        id: typeof r.id === "string" && r.id ? r.id : crypto.randomUUID(),
        hr: bpm(r.hr),
        rpe:
          Number.isInteger(r.rpe) && r.rpe >= 1 && r.rpe <= 10 ? r.rpe : null,
      }));
      db.plans = plans;
      db.goal = goal;
      db.demo = false;
      save();
    }
  } catch {
    alert("Sauvegarde invalide.");
  }
}
function detail(i) {
  let r = runs[i];
  openBox(
    esc(r.name),
    "<p>" +
      date(r.date, true) +
      "</p><p>" +
      num(r.km) +
      " km · " +
      time(r.t) +
      " " +
      pad(Math.round(r.t) % 60) +
      "s · " +
      time(r.t / r.km, true) +
      " /km</p><p>Dénivelé positif · " +
      r.up +
      " m</p>" +
      `<p>${esc(r.source || "Saisie manuelle")}${bpm(r.hr) ? " · FC moyenne " + bpm(r.hr) + " bpm" : ""}${r.rpe ? " · Effort " + esc(r.rpe) + "/10" : ""}</p>${r.note ? "<p>" + esc(r.note) + "</p>" : ""}` +
      (db.demo
        ? "<p>Sortie de démonstration</p>"
        : '<button onclick="add(' +
          i +
          ')">Modifier</button><button id="remove">Supprimer</button>'),
  );
  if (!db.demo)
    $("#remove").onclick = () => {
      if (confirm("Supprimer cette sortie ?")) {
        db.runs.splice(db.runs.indexOf(r), 1);
        for (const p of db.plans) if (p.runId === r.id) delete p.runId;
        save();
      }
    };
}
function add(index) {
  let r = runs[index] || {};
  openBox(
    r.name ? "Modifier la sortie" : "Ajouter une sortie",
    (db.demo ? "<p>Ta première sortie remplacera la démo à l’écran.</p>" : "") +
      '<label>Importer un GPX (facultatif)<input type="file" accept=".gpx" id="file"></label><form id="entry"><label>Nom<input name="title" maxlength="150" required value="' +
      esc(r.name || "Course à pied") +
      '"></label><label>Date<input type="date" name="date" required max="' +
      ago(0) +
      '" value="' +
      (r.date || ago(0)) +
      '"></label><label>Distance (km)<input type="number" name="km" step=".01" min=".01" required value="' +
      (r.km || "") +
      '"></label><label>Durée (heures, minutes, secondes)<div class="flex">' +
      ["h", "m", "s"]
        .map(
          (k, j) =>
            '<input aria-label="' +
            k +
            '" name="' +
            k +
            '" type="number" min="0" ' +
            (j ? 'max="59"' : "") +
            ' required value="' +
            (r.t
              ? [Math.floor(r.t / 3600), Math.floor(r.t / 60) % 60, r.t % 60][j]
              : 0) +
            '">',
        )
        .join("") +
      '</div></label><label>Dénivelé positif (m)<input name="up" type="number" required min="0" value="' +
      (r.up || 0) +
      `"></label><div class="fields"><label>FC moy. (bpm)<input type="number" min="1" max="259" name="hr" value="${bpm(r.hr) || ""}"></label>
      <label>Effort (1 à 10)<input type="number" min="1" max="10" name="rpe" value="${esc(r.rpe || "")}"></label></div>
      <label>Ressenti pour le coach<textarea name="note" rows="2" maxlength="1500">${esc(r.note || "")}</textarea></label>
      <button class="primary">Enregistrer</button></form>`,
  );
  let f = $("#entry");
  f.onsubmit = (e) => {
    e.preventDefault();
    let v = Object.fromEntries(new FormData(f)),
      t = v.h * 3600 + v.m * 60 + Number(v.s);
    if (!t || !v.title.trim()) return alert("Vérifie le nom et la durée.");
    let item = {
      ...r,
      id: r.id || crypto.randomUUID(),
      hr: bpm(+v.hr),
      rpe: +v.rpe || null,
      note: v.note.trim(),
      date: v.date,
      name: v.title.trim(),
      km: +v.km,
      t,
      up: +v.up,
    };
    if (!validRun(item)) return alert("Vérifie les champs.");
    if (r.name) {
      db.runs[db.runs.indexOf(r)] = item;
      if (r.date !== item.date)
        for (const p of db.plans) if (p.runId === r.id) delete p.runId;
    } else db.runs.push(item);
    db.demo = false;
    save();
  };
  $("#file").onchange = async (e) => {
    let file = e.target.files[0];
    if (!file) return;
    try {
      const [item] = await parseFile(file, 0, []);
      if (!item || !(item.km > 0)) throw Error();
      const t = Math.round(item.t) || 0;
      Object.entries({
        title: item.name.slice(0, 150),
        km: item.km.toFixed(2),
        up: Math.round(item.up),
        date: item.date || ago(0),
        h: Math.floor(t / 3600),
        m: Math.floor(t / 60) % 60,
        s: t % 60,
        hr: bpm(item.hr) || "",
      }).forEach(([k, v]) => (f.elements[k].value = v));
      if (!t) alert("Vérifie la date et complète la durée.");
    } catch {
      alert("Trace GPX illisible.");
    }
  };
}
window.addEventListener("resize", () => {
  if (!page) go(0);
});
