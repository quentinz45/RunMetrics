// All parsing happens here on the device. Only activity summaries are saved.
const platforms = [
  [
    "Strava",
    "mountain",
    "#ff864d",
    "CSV · GPX · FIT",
    "Dans l’archive de ton compte, choisis activities.csv après décompression, ou exporte une sortie en GPX. Les distances du CSV sont lues en kilomètres.",
    "https://www.strava.com/athlete/training",
  ],
  [
    "Garmin Connect",
    "watch",
    "#81aaff",
    "FIT · ZIP · TCX · GPX · CSV",
    "Ouvre ta course sur Garmin Connect Web. Dans le menu des réglages, choisis « Exporter l’original » (ZIP ou FIT) ou « Exporter en TCX ». Pour plusieurs activités, exporte la liste en CSV avec les unités métriques.",
    "https://connect.garmin.com/modern/activities",
  ],
  [
    "Nolio",
    "calendar-days",
    "#bc95ff",
    "Calendrier prévu · ICS",
    "Active l’export du calendrier prévu dans les paramètres Nolio. Ouvre son lien privé dans ton navigateur, enregistre le fichier .ics puis sélectionne-le ici. Ne partage pas ce lien. Réimporte le fichier après un changement du coach.",
    "https://help.nolio.io/fr/articles/9159866-comment-synchroniser-nolio-avec-google-calendar-hotmail",
  ],
];
const accepts = [".csv,.gpx,.fit", ".zip,.fit,.tcx,.gpx,.csv", ".ics"];
const clean = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const decimal = (s) =>
  Number(
    String(s ?? "")
      .replace(/\s/g, "")
      .replace(",", "."),
  );
const validDay = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const validRun = (r) =>
  r &&
  typeof r.name === "string" &&
  r.name.trim() &&
  validDay(r.date) &&
  r.date <= ago(0) &&
  [r.km, r.t, r.up].every(Number.isFinite) &&
  r.km > 0 &&
  r.t > 0 &&
  r.up >= 0;
const validPlan = (r) =>
  r &&
  typeof r.name === "string" &&
  r.name.trim() &&
  validDay(r.date) &&
  [r.km, r.t].every((n) => Number.isFinite(n) && n >= 0) &&
  typeof r.notes === "string";
const bpm = (n) =>
  Number.isFinite(n) && n > 0 && n < 260 ? Math.round(n) : null;
const iso = (d) =>
  Number.isFinite(new Date(d).getTime()) ? day(new Date(d)) : "";
function csvDate(raw) {
  const s = clean(raw);
  const m = s.match(/^(\d{1,2}) ([a-z]+|\d\d?) (\d{4})\b/);
  if (m) {
    const prefixes = [
      "jan",
      "fe",
      "mar",
      "avr|apr",
      "mai|may",
      "juin|jun",
      "juil|jul",
      "ao|au",
      "sep",
      "oct",
      "nov",
      "dec",
    ];
    const month =
      Number(m[2]) ||
      prefixes.findIndex((options) =>
        options.split("|").some((prefix) => m[2].startsWith(prefix)),
      ) + 1;
    return m[3] + "-" + pad(month) + "-" + pad(m[1]);
  }
  return /^\d{4}-\d\d-\d\d/.test(raw) ? raw.slice(0, 10) : iso(raw);
}
function csvRuns(text, issues) {
  const parsed = Readers.Papa.parse(text, {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
  });
  const [head, ...rows] = parsed.data,
    labels = head?.map(clean) || [];
  const columns = (...names) =>
    labels.flatMap((h, i) => (names.includes(h) ? [i] : []));
  const [kind] = columns(
    "activity type",
    "type d activite",
    "type de l activite",
    "type",
  );
  const [when] = columns(
    "activity date",
    "date de l activite",
    "date d activite",
    "date",
  );
  const [name] = columns(
    "activity name",
    "nom de l activite",
    "nom d activite",
    "nom",
    "title",
    "titre",
  );
  const [km, meters] = columns("distance", "distance km");
  const [elapsed] = columns(
    "elapsed time",
    "temps ecoule",
    "duree",
    "time",
    "temps",
  );
  const [moving] = columns(
    "moving time",
    "temps de deplacement",
    "temps en mouvement",
  );
  const [up] = columns(
    "elevation gain",
    "denivele positif",
    "gain d altitude",
    "denivele",
    "ascension totale",
    "total ascent",
    "gain alt",
    "ascension",
  );
  const [hr] = columns(
    "average heart rate",
    "frequence cardiaque moyenne",
    "fc moyenne",
    "fc moy",
    "avg hr",
  );
  if ([when, kind, km, moving ?? elapsed].includes(undefined))
    throw Error(
      "Colonnes manquantes. Sélectionne l’export des activités en CSV.",
    );
  const duration = (v) =>
    String(v || "")
      .split(":")
      .reduce((n, x) => n * 60 + decimal(x), 0);
  const out = [];
  const garmin = labels.includes("titre") || labels.includes("title");
  const [timer] = columns("duree", "time", "temps");
  for (const row of rows) {
    if (
      ![
        "run",
        "running",
        "trail running",
        "treadmill running",
        "course sur tapis",
        "course sur piste",
        "course sur tapis de course",
        "course a pied sur piste",
        "trail run",
        "trailrun",
        "virtual run",
        "virtualrun",
        "course a pied",
        "course",
        "trail",
        "course a pied virtuelle",
      ].includes(clean(row[kind]))
    )
      continue;
    if (row.length !== head.length) {
      issues.push("Ligne CSV incomplète ignorée.");
      continue;
    }
    out.push({
      name: row[name]?.trim() || "Course à pied",
      date: csvDate(row[when]),
      km: decimal(row[meters]) / 1000 || decimal(row[km]),
      t:
        (garmin && duration(row[timer])) ||
        duration(row[moving]) ||
        duration(row[elapsed]),
      up: decimal(row[up]) || 0,
      hr: decimal(row[hr]),
    });
  }
  return out;
}
function gps(xml, file) {
  const first = (el, key) =>
    el.getElementsByTagNameNS("*", key)[0]?.textContent;
  const elements = (el, key) => Array.from(el.getElementsByTagNameNS("*", key));
  let km = 0,
    up = 0,
    start,
    end,
    heart = [];
  const tcx = elements(xml, "Activity");
  if (tcx.length)
    return tcx
      .filter((a) => a.getAttribute("Sport") === "Running")
      .map((a) => {
        const laps = elements(a, "Lap");
        const sum = (key) =>
          laps.reduce((s, l) => s + Number(first(l, key)), 0);
        let prev,
          gain = 0;
        for (const pt of elements(a, "Trackpoint")) {
          const alt = parseFloat(first(pt, "AltitudeMeters"));
          if (alt > prev) gain += alt - prev;
          prev = alt;
        }
        let weighted = 0,
          seconds = 0;
        for (const lap of laps) {
          const hr = Number(first(lap, "AverageHeartRateBpm")),
            t = Number(first(lap, "TotalTimeSeconds"));
          if (hr) {
            weighted += hr * t;
            seconds += t;
          }
        }
        return {
          name: "Course à pied",
          date: iso(first(a, "Id") || laps[0]?.getAttribute("StartTime")),
          km: sum("DistanceMeters") / 1000,
          t: sum("TotalTimeSeconds"),
          up: gain,
          hr: weighted / seconds,
        };
      });
  for (const seg of elements(xml, "trkseg")) {
    let prev;
    for (const pt of elements(seg, "trkpt")) {
      if (!pt.hasAttribute("lat") || !pt.hasAttribute("lon")) continue;
      let a = (pt.getAttribute("lat") * Math.PI) / 180,
        b = (pt.getAttribute("lon") * Math.PI) / 180,
        z = parseFloat(first(pt, "ele")),
        t = Date.parse(first(pt, "time")),
        hr = bpm(Number(first(pt, "hr")));
      if (hr) heart.push(hr);
      if (Number.isFinite(t)) {
        start ??= t;
        end = t;
      }
      if (prev) {
        const [x, y, h] = prev;
        km +=
          12742 *
          Math.asin(
            Math.sqrt(
              Math.sin((a - x) / 2) ** 2 +
                Math.cos(a) * Math.cos(x) * Math.sin((b - y) / 2) ** 2,
            ),
          );
        if (z > h) up += z - h;
      }
      prev = [a, b, z];
    }
  }
  return [
    {
      name: first(xml, "name") || file.replace(/\.gpx$/i, ""),
      km,
      up,
      t: (end - start) / 1000,
      date: iso(start),
      hr: heart.reduce((a, b) => a + b, 0) / heart.length,
    },
  ];
}
async function fitRuns(bytes) {
  const data = await new Readers.FitParser({ force: false }).parseAsync(bytes);
  return (data.sessions || [])
    .filter((s) => s.sport === "running")
    .map((s) => ({
      name: s.sub_sport === "trail" ? "Trail" : "Course à pied",
      date: iso(s.start_time),
      km: s.total_distance / 1000,
      t: s.total_timer_time || s.total_elapsed_time,
      up: s.total_ascent || 0,
      hr: s.avg_heart_rate,
    }));
}
function calendar(text, issues) {
  const { ICAL } = Readers;
  const cal = new ICAL.Component(ICAL.parse(text));
  const plans = [];
  for (const c of cal.getAllSubcomponents("vevent")) {
    if (c.getFirstPropertyValue("status") === "CANCELLED") continue;
    if (c.hasProperty("rrule")) {
      issues.push("Séance récurrente ignorée.");
      continue;
    }
    const e = new ICAL.Event(c),
      start = e.startDate;
    if (!start) continue;
    const date =
      start.zone === ICAL.Timezone.utcTimezone
        ? iso(start.toJSDate())
        : start.toString().slice(0, 10);
    const duration = start.isDate ? 0 : e.duration.toSeconds();
    plans.push({
      uid: e.uid || "",
      name: e.summary || "Séance Nolio",
      date,
      notes: e.description || "",
      t: duration > 0 && duration < 86400 ? duration : 0,
      km: 0,
    });
  }
  return plans;
}
async function parseFile(file, source, issues) {
  const ext = file.name.toLowerCase().split(".").pop();
  if (!accepts[source].split(",").includes("." + ext))
    throw Error("Format incompatible avec cette source.");
  if (file.size > 32 * 1024 * 1024)
    throw Error("Fichier trop volumineux (32 Mo maximum).");
  if (ext === "csv") return csvRuns(await file.text(), issues);
  if (ext === "ics") return calendar(await file.text(), issues);
  if (ext === "fit") return fitRuns(await file.arrayBuffer());
  if (ext === "zip") {
    let size = 0;
    const files = Readers.unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => {
        if (!/\.fit$/i.test(entry.name)) return false;
        size += entry.originalSize;
        if (size > 32 * 1024 * 1024) throw Error("Archive trop volumineuse.");
        return true;
      },
    });
    let out = [];
    for (const bytes of Object.values(files))
      out.push(...(await fitRuns(bytes.slice().buffer)));
    return out;
  }
  const xml = new DOMParser().parseFromString(
    await file.text(),
    "application/xml",
  );
  if (xml.querySelector("parsererror")) throw Error("XML invalide.");
  return gps(xml, file.name);
}
function importBox(source = 0) {
  const [name, , color, formats, help, url] = platforms[source];
  openBox(
    "Importer mes données",
    `<div class="sources">${platforms.map(([label, ico, c], i) => `<button style="--accent:${c}" class="${i === source ? "chosen" : ""}" onclick="importBox(${i})">${icon(ico)}${label}</button>`).join("")}</div>
 <p>${help} <a target="_blank" rel="noopener noreferrer" href="${url}">${source === 2 ? "Guide Nolio" : "Ouvrir " + name}</a></p>
 <label class="picker" style="--accent:${color}">${icon("upload-cloud")}Choisir des fichiers <small>${formats}</small><input type="file" id="imports" multiple accept="${accepts[source]}"></label>
 <div id="preview" aria-live="polite"></div><p class="privacy">Import local uniquement. Aucune connexion au compte.</p>`,
  );
  modal.className = "wide";
  $("#imports").onchange = (e) => preview([...e.target.files], source);
}
async function preview(files, source) {
  const el = $("#preview"),
    planned = source === 2,
    issues = [],
    existing = planned ? db.plans : db.runs;
  const choices = [];
  const byDay = new Map();
  const remember = (r) => {
    if (!byDay.has(r.date)) byDay.set(r.date, []);
    byDay.get(r.date).push(r);
  };
  if (!planned) existing.forEach(remember);
  const batchId = crypto.randomUUID();
  el.dataset.batch = batchId;
  el.innerHTML = "<p>Lecture en cours…</p>";
  for (const file of files) {
    try {
      const items = await parseFile(file, source, issues);
      if (!items.length)
        issues.push(file.name + " · Aucune séance compatible.");
      for (let item of items) {
        item.name = item.name.trim().slice(0, 150);
        item.source = platforms[source][0];
        if (!planned) {
          item.km = +item.km.toFixed(2);
          item.t = Math.round(item.t);
          item.up = Math.round(item.up);
          item.hr = bpm(item.hr);
        }
        if (!(planned ? validPlan(item) : validRun(item))) {
          issues.push(
            file.name + " · Date, durée ou distance invalide pour " + item.name,
          );
          continue;
        }
        const same = (r) =>
          planned
            ? item.uid
              ? r.uid === item.uid
              : r.date === item.date && r.name === item.name
            : r.date === item.date &&
              Math.abs(r.km - item.km) <= Math.max(0.15, item.km * 0.03) &&
              Math.abs(r.t - item.t) <= Math.max(120, item.t * 0.12);
        const old = (planned ? existing : byDay.get(item.date) || []).find(
          same,
        );
        const update = planned && old && !!item.uid;
        const duplicate = !!old;
        if (!planned) remember(item);
        if (planned && choices.some((c) => same(c.item))) continue;
        const changed =
          update &&
          ["date", "name", "notes", "t"].some((k) => item[k] !== old[k]);
        choices.push({
          item,
          old,
          update,
          checked: !duplicate || changed,
          label: changed
            ? "Mise à jour"
            : update
              ? "Déjà prévue"
              : duplicate
                ? "Doublon possible"
                : "",
        });
      }
    } catch (err) {
      issues.push(file.name + " · " + (err.message || "Format illisible."));
    }
  }
  if (!el.isConnected || el.dataset.batch !== batchId) return;
  el.innerHTML =
    (issues.length
      ? `<p class="warn">${issues.length} avertissement(s) · ${esc(issues.slice(0, 3).join(" · "))}</p>`
      : "") +
    (choices.length
      ? `<div class="flex review"><b>${choices.length} séance(s)</b><button class="link push" id="toggle">Tout désélectionner</button></div><div class="choices">${choices.map(({ item: r, label, checked }) => `<label class="choice"><input type="checkbox" ${checked ? "checked" : ""}><span>${esc(r.name)} <small>${date(r.date, true)} · ${summary(r)}</small></span><small class="warn">${label}</small></label>`).join("")}</div><button id="apply" class="primary"></button>`
      : "");
  if (!choices.length) return;
  const checks = [...el.querySelectorAll("input")];
  const selected = () => choices.filter((_, i) => checks[i].checked);
  const refresh = () => {
    const n = selected().length;
    $("#apply").textContent = "Importer la sélection (" + n + ")";
    $("#apply").disabled = !n;
    $("#toggle").textContent = n ? "Tout désélectionner" : "Tout sélectionner";
  };
  el.onchange = refresh;
  $("#toggle").onclick = () => {
    const v = !selected().length;
    checks.forEach((c) => (c.checked = v));
    refresh();
  };
  refresh();
  $("#apply").onclick = () => {
    const batch = selected();
    for (const { item, old, update } of batch) {
      if (update) {
        Object.assign(old, { ...item, km: old.km });
        if (
          old.runId &&
          !db.runs.some((r) => r.id === old.runId && r.date === old.date)
        )
          delete old.runId;
      } else existing.push({ ...item, id: crypto.randomUUID() });
    }
    db.demo = false;
    if (planned) {
      page = 3;
      const dates = batch.map((c) => c.item.date).sort();
      focusWeek(dates.find((d) => d >= ago(0)) || dates.at(-1));
    } else {
      limit = 50;
      page = 1;
    }
    save();
  };
}
