const syncPanel = $("#syncPanel");
let connections = {},
  busy = false,
  problem = "",
  lastChange = "";
function paint() {
  const active = Object.values(connections).filter(Boolean);
  const issue = problem || active.find((c) => c.error)?.error;
  const latest = active.map((c) => c.at).filter(Boolean);
  const when = latest.length
    ? new Date(Math.min(...latest)).toLocaleString("fr-FR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const hint =
    issue ||
    (busy && "Vérification en cours…") ||
    (active.length
      ? "Toutes les 8 h" +
        (when ? " · Dernière réussite le " + when : "") +
        (lastChange ? " · " + lastChange : "")
      : "Garmin via Strava · Calendrier Nolio");
  const history = connections.strava?.history;
  const coverage = history
    ? (history.complete
        ? "Historique Strava parcouru"
        : "Import de l’historique en cours") +
      " · " +
      history.count +
      " sortie" +
      (history.count === 1 ? "" : "s") +
      (history.oldest ? " · depuis le " + date(history.oldest, true) : "")
    : "";
  syncPanel.innerHTML = `<div class="sync-title"><span class="icon">${icon("refresh-cw")}</span><div><b>Synchronisation ${active.length ? "automatique" : ""}</b><small class="${issue ? "warn" : ""}">${esc(hint)}</small>${coverage ? `<small id="historyCoverage">${esc(coverage)}</small>` : ""}</div></div>
 <div class="actions"><button onclick="manage()">${active.length ? "Connexions" : "Connecter mes comptes"}</button>${active.length ? `<button class="primary" onclick="pull(true)" ${busy ? "disabled" : ""}>Synchroniser maintenant</button>` : ""}</div>`;
  lucide.createIcons();
}
async function call(path, body = {}) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Session expirée. Recharge la page.");
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error || "Accès indisponible. Recharge la page.");
  return result;
}
function mergeCloud(target, result, today, parse) {
  const newRuns = result.runs?.filter(validRun);
  const plans = result.calendar
    ? parse(result.calendar, []).filter(validPlan)
    : null;
  let added = 0;
  if (newRuns) {
    const linked = new Map(
      target.runs.filter((r) => r.external).map((r) => [r.external, r]),
    );
    const manual = new Map();
    for (const r of target.runs)
      if (!r.external) {
        if (!manual.has(r.date)) manual.set(r.date, []);
        manual.get(r.date).push(r);
      }
    for (const item of newRuns) {
      const prev = linked.get(item.external);
      if (prev) {
        Object.assign(prev, item);
        continue;
      }
      const duplicate = manual
        .get(item.date)
        ?.find(
          (r) =>
            !r.external &&
            r.date === item.date &&
            Math.abs(r.km - item.km) <= Math.max(0.15, item.km * 0.03) &&
            Math.abs(r.t - item.t) <= Math.max(120, item.t * 0.12),
        );
      if (duplicate) {
        duplicate.external = item.external;
        duplicate.preexisting = true;
        continue;
      }
      target.runs.push({ ...item, id: crypto.randomUUID() });
      added++;
    }
    if (result.status?.strava?.history?.complete) {
      const known = new Set(newRuns.map((r) => r.external));
      target.runs = target.runs.filter(
        (r) =>
          !r.external?.startsWith("strava-") ||
          r.preexisting ||
          r.rpe ||
          r.note ||
          known.has(r.external),
      );
    }
  }
  if (plans) {
    const keys = new Set();
    for (const p of plans) {
      const key = p.uid || p.date + " " + p.name;
      keys.add(key);
      const old = target.plans.find(
        (x) => x.nolioKey === key || (p.uid && x.uid === p.uid),
      );
      if (old) {
        if (old.date !== p.date) delete old.runId;
        Object.assign(old, p, { km: old.km, nolioKey: key, source: "Nolio" });
      } else {
        target.plans.push({ ...p, nolioKey: key, source: "Nolio" });
        added++;
      }
    }
    target.plans = target.plans.filter(
      (p) => !p.nolioKey || p.date < today || keys.has(p.nolioKey),
    );
  }
  for (const p of target.plans)
    if (
      p.runId &&
      !target.runs.some((r) => r.id === p.runId && r.date === p.date)
    )
      delete p.runId;
  if (added) target.demo = false;
  return added;
}
async function pull(force = false) {
  if (busy) return;
  busy = true;
  problem = "";
  lastChange = "";
  paint();
  try {
    const result = await call("sync", { force });
    connections = result.status;
    const updatedIndex =
      JSON.stringify(effortIndex) !== JSON.stringify(result.efforts);
    effortIndex = result.efforts;
    syncedIDs = new Set(result.runs?.map((r) => r.external));
    if (!connections.strava) {
      replayMemory.clear();
      clearAtlas();
    }
    if (
      updatedIndex &&
      !db.demo &&
      [6, 8, 9, 10, 12].includes(page) &&
      !main.contains(document.activeElement)
    )
      go(page);
    if (page === 0 && !db.demo && $(".studioBanner"))
      $(".studioBanner").outerHTML = studioHome();
    if (page === 0) lucide.createIcons();
    if (page === 5 && studioTab === 1 && updatedIndex && !db.demo)
      studioStart();
    if (result.runs || result.calendar) {
      const next = structuredClone(db);
      const added = mergeCloud(next, result, ago(0), calendar);
      if (force || added) lastChange = added ? added + " ajout(s)" : "À jour";
      if (JSON.stringify(next) !== JSON.stringify(db)) {
        localStorage.runMetrics = JSON.stringify(next);
        db = next;
        go(page);
      }
    }
  } catch (e) {
    problem =
      e.name === "QuotaExceededError"
        ? "Stockage plein. Exporte tes données avant de libérer de l’espace."
        : e.message;
  } finally {
    busy = false;
    paint();
  }
}
function manage() {
  openBox(
    "Mes connexions",
    `<p>Les données se mettent à jour toutes les 8 heures et à l’ouverture. Garmin transmet déjà tes courses à Strava. L’import remonte jusqu’à ta première course accessible. En cours d’import, « Synchroniser maintenant » continue le chargement. Seules les activités autorisées par Strava sont accessibles.</p>
 ${["strava", "nolio"]
   .map((key, i) => {
     const s = connections[key];
     const title = i ? "Nolio" : "Strava";
     const at = s?.at ? new Date(s.at).toLocaleString("fr-FR") : "";
     return `<div class="source-row"><span class="icon" style="--c:${i ? "#bc95ff" : "#ff864d"}">${icon(i ? "calendar-days" : "mountain")}</span><div><b>${title}</b><small>${i ? "Calendrier prévu" : "Course à pied · Tout l’historique"}</small><small>${s ? (s.error ? esc(s.error) : "Connecté · " + at) : "Non connecté"}</small></div></div>
 <div class="actions"><button onclick="startConnection('${key}')">${s ? "Reconnecter" : "Connecter"} ${title}</button>${s ? `<button onclick="disconnect('${key}')">Déconnecter</button>` : ""}</div>`;
   })
   .join("")}
 <p class="privacy">Tes accès et les résumés synchronisés sont chiffrés sur le serveur privé. Les imports manuels, notes et réglages restent dans ce navigateur.</p><p id="warning" class="warn"></p>`,
  );
  modal.className = "wide";
}
async function startConnection(source) {
  if (source !== "strava") return connectForm(source);
  const warning = $("#warning");
  try {
    const result = await call("strava/pending");
    if (!modal.open || !warning.isConnected) return;
    if (result.authorize) return stravaStep(result.authorize);
    connectForm(source);
  } catch (err) {
    warning.textContent = err.message;
  }
}
function stravaStep(url) {
  const dest = new URL(url);
  if (
    dest.origin !== "https://www.strava.com" ||
    dest.pathname !== "/oauth/authorize"
  )
    throw Error("Adresse Strava invalide.");
  openBox(
    "Autoriser RunMetrics",
    `<p>Ouvre Strava dans un nouvel onglet et accepte la lecture de tes activités. Strava te ramènera ensuite sur RunMetrics.</p>
 <a id="openStrava" target="_blank" rel="noopener noreferrer" class="primary">Ouvrir Strava dans un nouvel onglet</a>
 <p>Si l’onglet ne s’ouvre pas, ouvre <a href="/" target="_blank" rel="noopener noreferrer">RunMetrics</a> directement dans Chrome ou Safari et reprends la connexion dans les 10 minutes suivant ta saisie.</p>
 <p role="status" id="authStatus"></p>
 <button id="checkStrava">Vérifier la connexion</button>
 <button onclick="connectForm('strava')">Modifier les identifiants</button>`,
  );
  $("#openStrava").href = dest.href;
  $("#checkStrava").onclick = () => checkStrava(true);
}
async function checkStrava(manual = false) {
  const check = $("#checkStrava"),
    status = $("#authStatus");
  if (!modal.open || !check || check.disabled) return;
  check.disabled = true;
  try {
    const result = await call("strava/pending");
    if (!modal.open || !check.isConnected) return;
    if (result.authorize) {
      if (manual)
        status.textContent =
          "Autorisation en attente. Termine la connexion dans l’onglet Strava.";
    } else if (result.connected) {
      modal.close();
      await pull();
    } else
      status.textContent =
        "Autorisation interrompue, refusée ou expirée. Relance la connexion avec tes identifiants.";
  } catch (err) {
    status.textContent = err.message;
  } finally {
    check.disabled = false;
  }
}
window.addEventListener("focus", () => checkStrava());
function connectForm(source) {
  const strava = source === "strava";
  openBox(
    strava ? "Relier Strava" : "Relier Nolio",
    `<form id="linkAccount" autocomplete="off">
 ${
   strava
     ? `<p>Dans <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener noreferrer">les paramètres API Strava</a>, crée ton application personnelle ou modifie celle que tu utilises pour RunMetrics.</p>
 <p>Site web<br><code>${location.origin}</code></p><p>Domaine de rappel d’autorisation<br><code>${location.hostname}</code></p>
 <label>Client ID<input name="client" inputmode="numeric" pattern="[0-9]+" required></label>
 <label>Client Secret<input type="password" autocomplete="new-password" name="secret" required></label>
 <label class="choice"><input name="private" type="checkbox">Inclure les activités privées</label>`
     : `
 <p>Active l’export du calendrier <b>prévu</b> dans tes paramètres Nolio. Copie son lien privé ici. <a href="${platforms[2][5]}" target="_blank" rel="noopener noreferrer">Voir le guide</a></p>
 <label>Lien privé du calendrier prévu<input type="password" name="link" autocomplete="new-password" required placeholder="https://www.nolio.io/calendar/events/prev/ics/…"></label>`
 }
 <p id="warning" class="warn" role="alert"></p>
 <button class="primary">${strava ? "Continuer" : "Activer la synchronisation"}</button></form>
 <button onclick="manage()">Retour</button>`,
  );
  modal.className = "wide";
  $("#linkAccount").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target,
      submit = form.querySelector("button");
    submit.disabled = true;
    try {
      const input = Object.fromEntries(
        [...new FormData(form)].map(([k, v]) => [k, v.trim()]),
      );
      const result = await call(source, input);
      if (strava) {
        form.reset();
        if (modal.open && form.isConnected) stravaStep(result.authorize);
        return;
      }
      connections = result.status;
      modal.close();
      await pull();
    } catch (err) {
      form.querySelector("#warning").textContent = err.message;
      submit.disabled = false;
    }
  };
}
async function disconnect(source) {
  if (
    !confirm(
      "Supprimer cette connexion et ses données sur le serveur ? Les séances enregistrées dans ton navigateur seront conservées.",
    )
  )
    return;
  try {
    connections = (await call("disconnect", { source })).status;
    if (source === "strava") {
      resetStudio();
      clearAtlas();
      if ([5, 6, 8, 9, 10, 11, 12].includes(page)) go(0);
    }
    problem = "";
    lastChange = "";
    paint();
    manage();
  } catch (e) {
    $("#warning").textContent = e.message;
  }
}
const authResult = new URLSearchParams(location.search).get("connection");
if (authResult) history.replaceState(null, "", "/");
pull().then(() => {
  if (authResult && authResult !== "ok") {
    problem =
      authResult === "denied"
        ? "Accès aux activités refusé."
        : authResult === "expired"
          ? "Autorisation expirée. Recommence la connexion."
          : "Connexion impossible. Vérifie le domaine et les identifiants Strava.";
    paint();
  }
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    if (modal.open) checkStrava();
    else pull();
  }
});
setInterval(
  () => {
    if (!document.hidden) {
      if (modal.open) checkStrava();
      else pull();
    }
  },
  15 * 60 * 1000,
);
