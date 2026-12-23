let offset = 0;
const monday = () => (new Date().getDay() + 6) % 7;
const weekDates = () =>
  Array.from({ length: 7 }, (_, i) => ago(monday() - offset * 7 - i));
function focusWeek(d) {
  offset = Math.floor((Date.parse(d) - Date.parse(ago(monday()))) / 604800000);
}
const samplePlans = [
  {
    name: "Footing facile",
    date: ago(2),
    km: 10,
    t: 3300,
    notes: "Rester en aisance respiratoire.",
    source: "Nolio",
  },
  {
    name: "Sortie longue",
    date: ago(0),
    km: 9,
    t: 3000,
    notes: "Terminer en progression.",
    source: "Nolio",
  },
  {
    name: "Seuil · 3 × 8 min",
    date: ago(-2),
    km: 0,
    t: 3300,
    notes:
      "15 min de footing, 3 × 8 min au seuil, récupération 2 min. Retour au calme.",
    source: "Nolio",
  },
];
const plans = () => (db.demo ? samplePlans : db.plans);
const summary = (r) =>
  [
    r.km ? num(r.km) + " km" : "",
    r.t ? time(r.t) : "",
    bpm(r.hr) ? bpm(r.hr) + " bpm" : "",
  ]
    .filter(Boolean)
    .join(" · ") || "Durée libre";
const plannedRuns = (d) => plans().filter((p) => p.date === d);
const doneRuns = (d) => runs.filter((r) => r.date === d);
function matched(p) {
  const options = doneRuns(p.date);
  if (p.runId !== undefined) return options.find((r) => r.id === p.runId);
  if (options.length === 1 && plannedRuns(p.date).length === 1)
    return options[0];
}
function nextSession() {
  const next = plans()
    .filter((p) => p.date >= ago(0) && !matched(p))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return "";
  return `<button class="next" onclick="focusWeek('${next.date}');go(3)"><span class="icon">${icon("calendar-days")}</span><div><small>Prochaine séance · ${date(next.date)}</small><b>${esc(next.name)}</b></div><span class="push">${summary(next)}</span>${icon("chevron-right")}</button>`;
}
function moveWeek(delta) {
  offset = delta === 0 ? 0 : offset + delta;
  go(3);
}
function planning() {
  const days = weekDates(),
    ps = plans().filter((p) => days.includes(p.date)),
    rs = runs.filter((r) => days.includes(r.date));
  const count = ps.filter(matched).length;
  const entries = days
    .map((d, i) => {
      const todo = plannedRuns(d),
        done = doneRuns(d);
      const dayName = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"][i];
      const booked = todo.map(matched);
      const blocks = [
        ...todo.map((p, j) => ({ p, r: booked[j] })),
        ...done.filter((r) => !booked.includes(r)).map((r) => ({ r })),
      ];
      const dateLabel = `<div class="datebox"><small>${dayName}</small><b>${d.slice(-2)}</b></div>`;
      return `<div class="dayrow ${d === ago(0) ? "today" : ""}">${dateLabel}<div class="slots">${
        blocks.length
          ? blocks
              .map(
                ({ p, r }) => `
 <div class="slot">
 <div class="session"><small class="${r ? "mint" : "lavender"}">${r ? (p ? "Réalisée" : "Hors plan") : d < ago(0) ? "À vérifier" : "Prévue"} ${p ? "· " + esc(p.source || "Coach") : ""}</small>
 <b>${esc((p || r).name)}</b>
 ${p?.notes ? `<p>${esc(p.notes)}</p>` : ""}</div>
 <div class="compare">${p ? `<small>Prévu</small><span>${summary(p)}</span>` : ""}
 ${r ? `<small>Réalisé</small><button class="link" onclick="detail(${runs.indexOf(r)})">${summary(r)}</button>` : ""}
 </div>
 ${p && r ? `<small class="planDelta">${esc(planDelta(p, r))}</small>` : ""}<div class="edit">${p ? `<button aria-label="Voir la séance" onclick="planBox(${plans().indexOf(p)})">${icon("chevron-right")}</button>` : `<button aria-label="Voir la course" onclick="detail(${runs.indexOf(r)})">${icon("chevron-right")}</button>`}</div>
 </div>`,
              )
              .join("")
          : `<button class="empty" onclick="planBox(-1,'${d}')">Aucune séance ${icon("plus")}</button>`
      }</div></div>`;
    })
    .join("");
  return `<section class="week"><div class="flex weekbar"><button aria-label="Semaine précédente" onclick="moveWeek(-1)">${icon("chevron-left")}</button><h2>${date(days[0])} – ${date(days[6], true)}</h2><button aria-label="Semaine suivante" onclick="moveWeek(1)">${icon("chevron-right")}</button><button class="link" onclick="moveWeek(0)">Cette semaine</button><button class="push" onclick="report()">${icon("clipboard-list")}Bilan coach</button></div>
 <div class="weekstats">${[
   ["Séances réalisées", count + " / " + ps.length],
   ["Durée prévue", time(totals(ps)[1])],
   ["Durée courue", time(totals(rs)[1])],
   ["Distance courue", num(totals(rs)[0]) + " km"],
 ]
   .map(([label, v]) => `<div><small>${label}</small><b>${v}</b></div>`)
   .join("")}</div>
 ${entries}</section>${coachWeek(days, ps, rs)}`;
}
function planBox(
  i = -1,
  d = weekDates().includes(ago(0)) ? ago(0) : weekDates()[0],
) {
  const p = plans()[i] || { date: d };
  if (db.demo && i >= 0)
    return openBox(
      esc(p.name),
      `<p>${summary(p)}</p><p>${esc(p.notes)}</p><p>Séance de démonstration</p><button onclick="importBox(2)">Importer le planning Nolio</button>`,
    );
  openBox(
    i < 0 ? "Planifier une séance" : "Séance du coach",
    `
 <form id="plan"><label>Nom<input name="title" required maxlength="150" value="${esc(p.name || "")}"></label>
 <label>Date<input type="date" name="date" required value="${p.date}"></label>
 <div class="fields"><label>Durée (min)<input type="number" min="0" step="any" name="minutes" value="${p.t ? p.t / 60 : ""}"></label>
 <label>Distance (km)<input type="number" name="km" min="0" step=".01" value="${p.km || ""}"></label></div>
 <label>Consignes<textarea name="notes" rows="4">${esc(p.notes || "")}</textarea></label>
 <label>Sortie associée<select name="runId"></select></label>
 <button class="primary">Enregistrer</button></form>
 ${i >= 0 ? '<button id="discard">Supprimer la séance prévue</button>' : ""}`,
  );
  const f = $("#plan"),
    fields = f.elements;
  function options() {
    const same = db.runs.filter((r) => r.date === fields.date.value);
    fields.runId.innerHTML =
      '<option value="auto">Automatique si une seule paire</option><option value="">Aucune</option>' +
      same
        .map(
          (r) =>
            `<option value="${esc(r.id)}">${esc(r.name)} · ${num(r.km)} km</option>`,
        )
        .join("");
    fields.runId.value = same.some((r) => r.id === p.runId)
      ? p.runId
      : p.runId === ""
        ? ""
        : "auto";
  }
  fields.date.onchange = options;
  options();
  f.onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const item = {
      ...p,
      date: v.date,
      name: v.title.trim(),
      t: Math.round(+v.minutes * 60),
      km: +v.km,
      notes: v.notes.trim(),
      source: p.source || "Coach",
      runId: v.runId,
    };
    if (!validPlan(item)) return alert("Vérifie les champs.");
    if (v.runId === "auto") delete item.runId;
    else if (
      v.runId &&
      db.plans.some((other) => other !== p && other.runId === v.runId)
    )
      return alert("Cette sortie est déjà associée à une autre séance.");
    if (i < 0) db.plans.push(item);
    else db.plans[i] = item;
    db.demo = false;
    focusWeek(v.date);
    page = 3;
    save();
  };
  if (i >= 0)
    $("#discard").onclick = () => {
      if (confirm("Supprimer uniquement la séance prévue ?")) {
        db.plans.splice(i, 1);
        save();
      }
    };
}
function report() {
  const days = weekDates(),
    all = runs.filter((r) => days.includes(r.date)),
    list = plans().filter((p) => days.includes(p.date));
  const [km, t, pace, up] = totals(all);
  const lines = [
    db.demo ? "DÉMONSTRATION" : "",
    "Bilan du " + date(days[0]) + " au " + date(days[6], true),
    list.filter(matched).length +
      " / " +
      list.length +
      " séances du plan réalisées",
    all.filter(effort).length
      ? "Charge · " +
        loadFor(all) +
        " UA sur " +
        all.filter(effort).length +
        " sorties notées sur " +
        all.length
      : "Charge non renseignée",
    all.length +
      " sorties · " +
      num(km) +
      " km · " +
      time(t) +
      (km ? " · " + time(pace, true) + " /km" : "") +
      " · D+ " +
      up +
      " m",
  ];
  lines.push(...coachNotes(days, list, all));
  for (const d of days) {
    for (const p of plannedRuns(d))
      lines.push(
        "\n" +
          date(d) +
          " · " +
          p.name +
          " — prévu " +
          summary(p) +
          (matched(p) ? "" : " (sans sortie associée)"),
      );
    for (const r of doneRuns(d))
      lines.push(
        date(d) +
          " · " +
          r.name +
          " — réalisé " +
          summary(r) +
          (r.rpe ? " · effort " + r.rpe + "/10" : "") +
          (r.note ? "\n" + r.note : ""),
      );
  }
  openBox(
    "Bilan coach",
    `<p>Relis et modifie ce texte avant de le partager dans Nolio.</p><textarea id="recap" rows="13">${esc(lines.join("\n").trim())}</textarea><button class="primary" id="copy">Copier le bilan</button><button id="weekPDF" onclick="exportWeek()">Télécharger le PDF</button>`,
  );
  $("#copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("#recap").value);
      $("#copy").textContent = "Bilan copié";
    } catch {
      $("#recap").select();
      $("#copy").textContent = "Texte sélectionné · utilise Copier";
    }
  };
}
go(0);
