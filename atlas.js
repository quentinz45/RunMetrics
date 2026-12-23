let atlasData = new Map(),
  routePage = 1,
  routeBefore = 0,
  allLoaded = false,
  atlasEpoch = 0,
  atlasYear = "",
  routeSelection = "";
function clearAtlas() {
  atlasEpoch++;
  routePage = 1;
  routeBefore = 0;
  allLoaded = false;
  atlasData.clear();
  routeSelection = "";
  atlasYear = "";
}
function metersBetween(a, b) {
  return (
    111195 *
    Math.hypot(
      a[0] - b[0],
      (a[1] - b[1]) * Math.cos(((a[0] + b[0]) * Math.PI) / 360),
    )
  );
}
function fingerprint(path) {
  let dist = 0;
  const ds = path.map((pt, i) => {
    if (i) dist += metersBetween(pt, path[i - 1]);
    return dist;
  });
  let j = 0;
  return Array.from({ length: 21 }, (_, i) => {
    const d = (dist * i) / 20;
    while (j < path.length - 2 && ds[j + 1] < d) j++;
    const f = (d - ds[j]) / (ds[j + 1] - ds[j] || 1);
    return [0, 1].map((k) => path[j][k] + f * (path[j + 1][k] - path[j][k]));
  });
}
function similar(a, b) {
  if (Math.abs(a.r.km / b.r.km - 1) > 0.09) return false;
  return [false, true].some(
    (rev) =>
      a.fp.filter((p, i) => metersBetween(p, b.fp[rev ? 20 - i : i]) < 130)
        .length >= 17,
  );
}
function atlasView(el) {
  const demo = db.demo;
  const matchedData = [];
  runs.forEach((r, i) => {
    if (atlasYear && !r.date.startsWith(atlasYear)) return;
    let path = atlasData.get(runKey(r));
    if (demo) {
      const j = i % 5;
      path = simulatedSensors(r)
        .samples.filter((_, k) => k % 3 === 0)
        .map(([, , , , , , a, b], k) => [
          a + j * 0.007 + Math.sin(k + i) * 0.00013,
          b + j * 0.005,
        ]);
    }
    if (path?.length > 1)
      matchedData.push({ path, fp: fingerprint(path), r, i });
  });
  const groups = [];
  for (const item of matchedData) {
    const group = groups.find((g) => similar(g[0], item));
    if (group) group.push(item);
    else groups.push([item]);
  }
  groups.sort((a, b) => b.length - a.length);
  const choices = [...new Set(runs.map((r) => r.date.slice(0, 4)))];
  const pick = matchedData.find((v) => runKey(v.r) === routeSelection);
  const near = pick ? matchedData.filter((v) => similar(v, pick)) : [];
  const group = pick ? near : groups[0] || [];
  el.innerHTML = `<section>${heading("Carte de fréquentation", matchedData.length + " tracés affichables")}
 <div class="tools">${demo ? "" : typeof call === "function" ? `<button class="primary" id="loadAtlas" ${allLoaded ? "disabled" : ""}>${allLoaded ? "Tracés chargés" : routePage > 1 ? "Continuer le chargement" : "Charger les tracés Strava"}</button><button onclick="clearAtlas();go(11)">Effacer la carte</button>` : empty("Utilise l’app privée connectée à Strava pour charger les tracés.")}
 <select aria-label="Année de la carte" id="atlasYear"><option value="">Toutes les années</option>${choices.map((y) => `<option ${y === atlasYear ? "selected" : ""}>${y}</option>`).join("")}</select></div>
 <p class="muted" id="atlasMessage">${demo ? "Parcours fictifs." : "Tracés simplifiés à la demande, gardés dans cet onglet seulement. Les sorties privées ou sans carte peuvent manquer. Chargement par lots de 10 pages."}</p>
 ${
   matchedData.length
     ? `<select id="atlasRun" aria-label="Parcours de référence"><option value="">Tous les tracés</option>${matchedData.map((v) => `<option value="${v.i}" ${v === pick ? "selected" : ""}>${date(v.r.date, true)} · ${esc(v.r.name)} · ${num(v.r.km)} km</option>`).join("")}</select>
 <div class="geo"><canvas id="atlasCanvas" width="1200" height="620" aria-label="Carte thermique, nord en haut"></canvas><div class="geoBtns"><button id="zoomIn" aria-label="Agrandir">+</button><button id="zoomOut" aria-label="Réduire">−</button><button id="centerMap">Recentrer</button></div><b>N ↑</b><span id="mapScale"></span></div>
 ${empty("Glisse pour te déplacer. Les passages répétés deviennent plus lumineux. Choisis une sortie pour isoler les itinéraires similaires.")}
 <div class="tools"><button id="explore" ${demo ? "disabled" : ""}>Explorer les rues alentour</button><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
 <p class="muted" id="streetInfo">${demo ? "Recherche de rues disponible sur les tracés réels." : "Optionnel. La recherche utilise une zone de 2 km autour du centre. Le fournisseur reçoit cette zone après confirmation. Aucune activité ni trace ne lui est envoyée."}</p>`
     : ""
 }</section>
 ${
   group.length
     ? `<div class="pair"><section>${heading("Parcours habituels", groups.filter((g) => g.length > 1).length + " groupes")}
 ${empty("Même distance à 9 % près et au moins 17 points sur 21 à moins de 130 m. Les regroupements restent approximatifs.")}
 <div class="proScroll">${
   groups
     .filter((g) => g.length > 1)
     .map(
       (g) =>
         `<button class="journalRow" onclick="routeSelection=runKey(runs[${g[0].i}]);go(11)"><b>${g.length} fois</b>${esc(g[0].r.name)} · ${num(g[0].r.km)} km</button>`,
     )
     .join("") || empty("Aucun parcours répété détecté.")
 }</div></section>
 <section>${heading(pick ? "Même itinéraire" : "Le plus fréquent", group.length + " sorties")}
 ${empty("Allures de la plus récente à la plus ancienne.")}
 <div class="proScroll">${group.map((v) => `<button class="journalRow" onclick="detail(${v.i})"><b>${paceText(v.r.t / v.r.km)}</b>${date(v.r.date, true)} · ${num(v.r.up)} m D+</button>`).join("")}</div>
 ${group.length > 1 ? `<button onclick="openStudio(${group[0].i},0,${group[1].i})">Duel des deux dernières</button>` : ""}
 <button id="climbs">Comparer les montées</button><div id="climbResults"></div></section></div>`
     : ""
 }`;
  $("#atlasYear").onchange = (e) => {
    atlasYear = e.target.value;
    routeSelection = "";
    go(11);
  };
  if ($("#loadAtlas"))
    $("#loadAtlas").onclick = async (e) => {
      const btn = e.target,
        epoch = atlasEpoch;
      btn.disabled = true;
      routeBefore ||= Math.floor(Date.now() / 1000) + 1;
      try {
        for (let k = 0; k < 10 && btn.isConnected; k++) {
          btn.textContent = "Lecture · page " + routePage;
          const result = await call("routes", {
            page: routePage,
            before: routeBefore,
          });
          if (epoch !== atlasEpoch) return;
          for (const [key, line] of result.routes) {
            try {
              atlasData.set(key, Train.decode(line));
            } catch {}
          }
          routePage++;
          if (result.done) {
            allLoaded = true;
            break;
          }
        }
        if (btn.isConnected) go(11);
      } catch (err) {
        if (btn.isConnected) {
          go(11);
          $("#atlasMessage").textContent =
            err.message +
            " Les pages déjà lues sont conservées dans cet onglet.";
        }
      }
    };
  if (!group.length) return;
  $("#atlasRun").onchange = (e) => {
    routeSelection = e.target.value === "" ? "" : runKey(runs[e.target.value]);
    go(11);
  };
  $("#climbs").onclick = () => ascentReport(group.slice(0, 6));
  paintAtlas(pick ? near : matchedData, matchedData);
}
async function ascentReport(group) {
  const out = $("#climbResults");
  $("#climbs").disabled = true;
  const rows = [];
  try {
    for (const v of group) {
      out.textContent = "Analyse de " + date(v.r.date, true) + "…";
      const data = await readSession(v.r);
      if (!out.isConnected) return;
      const trace = RunMath.track(data.samples);
      const usable = (p) => [3, 6, 7].every((i) => Number.isFinite(p?.[i]));
      const pts = [];
      for (
        let d = 0;
        trace.length && d + 500 <= trace.at(-1)[1] && d < 500000;
        d += 50
      ) {
        const a = RunMath.atDistance(trace, d),
          b = RunMath.atDistance(trace, d + 500);
        if (!usable(a) || !usable(b)) continue;
        pts.push({
          a: a.slice(6, 8),
          b: b.slice(6, 8),
          gain: b[3] - a[3],
          time: b[0] - a[0],
          d,
        });
      }
      const ref = rows[0];
      if (!ref) {
        const first = pts.sort((a, b) => b.gain - a.gain)[0];
        if (!first || first.gain < 10) {
          out.textContent =
            "Aucune montée mesurable de 10 m sur 500 m dans la référence.";
          return;
        }
        rows.push({ ...first, r: v.r });
      } else {
        const match = pts
          .map((p) => ({
            ...p,
            err: Math.max(metersBetween(ref.a, p.a), metersBetween(ref.b, p.b)),
          }))
          .sort((a, b) => a.err - b.err)[0];
        if (match && match.err < 85 && match.gain > 0)
          rows.push({ ...match, r: v.r });
      }
    }
    out.innerHTML =
      empty(
        "500 m les plus ascendants sur la dernière sortie, à partir du km " +
          round(rows[0].d / 1000) +
          ". Comparaison sur six sorties maximum, extrémités à moins de 85 m, même sens, temps écoulé.",
      ) +
      rows
        .map((v) =>
          row(
            date(v.r.date, true),
            clockTime(v.time),
            signed(Math.round(v.gain), " m"),
          ),
        )
        .join("");
  } catch (e) {
    if (out.isConnected) out.textContent = e.message;
  } finally {
    if (out.isConnected) $("#climbs").disabled = false;
  }
}
function paintAtlas(group, all) {
  const canvas = $("#atlasCanvas"),
    ctx = canvas.getContext("2d");
  let minA = 90,
    maxA = -90,
    minB = 180,
    maxB = -180;
  for (const v of group)
    for (const [a, b] of v.path) {
      minA = Math.min(a, minA);
      maxA = Math.max(a, maxA);
      minB = Math.min(b, minB);
      maxB = Math.max(b, maxB);
    }
  let lat,
    lon,
    scale,
    roads = [],
    drag;
  const cos = Math.max(0.01, Math.cos(((minA + maxA) * Math.PI) / 360));
  const xy = ([a, b]) => [
    600 + (b - lon) * cos * scale,
    310 - (a - lat) * scale,
  ];
  const project = (path) => {
    ctx.beginPath();
    for (const p of path) ctx.lineTo(...xy(p));
    ctx.stroke();
  };
  function draw() {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#080f1c";
    ctx.fillRect(0, 0, 1200, 620);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#162432";
    for (let x = 0; x < 1200; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 620);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, x);
      ctx.lineTo(1200, x);
      ctx.stroke();
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";
    for (const [width, col] of [
      [11, "#1353ae20"],
      [3, "#38d9b866"],
    ]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = col;
      for (const v of group) project(v.path);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffac59";
    for (const path of roads) project(path);
    $("#mapScale").textContent =
      "Largeur · " + round((1200 / scale) * 111.195) + " km";
  }
  function reset() {
    lat = (minA + maxA) / 2;
    lon = (minB + maxB) / 2;
    scale = Math.min(
      1050 / Math.max(0.002, (maxB - minB) * cos),
      520 / Math.max(0.002, maxA - minA),
    );
    draw();
  }
  reset();
  $("#zoomIn").onclick = () => {
    scale = Math.min(3e6, scale * 1.6);
    draw();
  };
  $("#zoomOut").onclick = () => {
    scale = Math.max(2, scale / 1.6);
    draw();
  };
  $("#centerMap").onclick = reset;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, lat, lon];
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const [x, y, a, b] = drag;
    lat = a + ((e.clientY - y) * 620) / canvas.clientHeight / scale;
    lon = b - ((e.clientX - x) * 1200) / canvas.clientWidth / scale / cos;
    draw();
  };
  canvas.onlostpointercapture = () => (drag = null);
  $("#explore").onclick = async (e) => {
    if (
      !confirm(
        "Envoyer la zone de 2 km autour du centre à overpass-api.de pour chercher des rues ouvertes aux piétons ? Le service verra aussi ton adresse IP.",
      )
    )
      return;
    const target = $("#streetInfo");
    e.target.disabled = true;
    target.textContent = "Recherche sur OpenStreetMap…";
    try {
      const center = [lat, lon],
        a = 0.009,
        b = 0.009 / cos;
      if (Math.abs(lat) > 85 || Math.abs(lon) > 179) throw Error();
      const q = `[out:json][timeout:18];way["highway"~"^(residential|footway|pedestrian|path|living_street|unclassified)$"]["access"!~"^(private|no)$"]["foot"!="no"](${lat - a},${lon - b},${lat + a},${lon + b});out geom;`;
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        body: new URLSearchParams({ data: q }),
        referrerPolicy: "no-referrer",
        credentials: "omit",
        signal: AbortSignal.timeout(24000),
      });
      if (!res.ok) throw Error();
      const { elements } = await res.json();
      if (!target.isConnected) return;
      const cells = new Set();
      const key = ([x, y]) => [
        Math.floor((x - center[0]) * 3200),
        Math.floor((y - center[1]) * cos * 3200),
      ];
      for (const v of all) {
        for (let j = 1; j < v.path.length; j++) {
          const p = v.path[j - 1],
            r = v.path[j];
          if (Math.abs(p[0] - lat) > a * 3 || Math.abs(p[1] - lon) > b * 3)
            continue;
          const n = Math.min(200, Math.ceil(metersBetween(p, r) / 15));
          for (let i = 0; i < n; i++)
            cells.add(
              key([
                p[0] + ((r[0] - p[0]) * i) / n,
                p[1] + ((r[1] - p[1]) * i) / n,
              ]).join(),
            );
        }
      }
      const fresh = (p) => {
        const [x, y] = key(p);
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++)
            if (cells.has([x + i, y + j].join())) return false;
        return true;
      };
      const names = new Set();
      roads = [];
      for (const item of elements) {
        const path = item.geometry?.map((p) => [p.lat, p.lon]) || [];
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i];
          if (
            fresh(a) &&
            fresh(b) &&
            fresh([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) &&
            metersBetween(center, b) < 1050
          ) {
            roads.push([a, b]);
            if (item.tags.name) names.add(item.tags.name);
          }
        }
      }
      lat = center[0];
      lon = center[1];
      scale = 27000;
      draw();
      target.textContent =
        "En orange, " +
        roads.length +
        " tronçons sans passage proche dans les tracés filtrés. Vérifie l’accès sur place. " +
        [...names].slice(0, 8).join(" · ");
    } catch {
      target.textContent =
        "Recherche indisponible. Réessaie plus tard ou change de zone.";
    } finally {
      e.target.disabled = false;
    }
  };
}
