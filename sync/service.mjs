import RunMath from "../engine.js";
// Single-owner installation behind the private Sites access boundary.
const json = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const output = (path) =>
  new Response(null, {
    status: 303,
    headers: {
      Location: path,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
const enc = new TextEncoder();
const bytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const idHeader = "oai-authenticated-user-id";
const keyName = "runmetrics/v1";

class SyncError extends Error {}
const message = (e) =>
  e instanceof SyncError
    ? e.message
    : "Service indisponible. Réessaie dans quelques minutes.";
async function storage(env) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(env.SYNC_KEY),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const obj = await env.BUCKET.get(keyName);
  const read = async () => {
    if (!obj) return {};
    const data = new Uint8Array(await obj.arrayBuffer());
    return JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: data.slice(0, 12) },
          key,
          data.slice(12),
        ),
      ),
    );
  };
  let etag = obj?.etag;
  return {
    db: await read(),
    async save(data) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = new Uint8Array(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          enc.encode(JSON.stringify(data)),
        ),
      );
      const packed = new Uint8Array(cipher.length + iv.length);
      packed.set(iv);
      packed.set(cipher, iv.length);
      const written = await env.BUCKET.put(keyName, packed, {
        onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" },
      });
      if (!written)
        throw new SyncError(
          "Synchronisation déjà en cours. Réessaie dans un instant.",
        );
      etag = written.etag;
    },
  };
}
async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 429)
    throw new SyncError("Limite de requêtes atteinte. Réessaie plus tard.");
  if (!res.ok)
    throw new SyncError(
      "Accès refusé ou service indisponible. Vérifie la connexion.",
    );
  return res;
}
async function tokens(app, params) {
  const res = await request("https://www.strava.com/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: app.client,
      client_secret: app.secret,
      ...params,
    }),
  });
  const info = await res.json();
  if (
    !info.access_token ||
    !info.refresh_token ||
    !Number.isFinite(info.expires_at)
  )
    throw new SyncError("Autorisation Strava invalide.");
  return {
    client: app.client,
    secret: app.secret,
    access: info.access_token,
    refresh: info.refresh_token,
    expires: info.expires_at,
    athlete: info.athlete?.id ?? app.athlete,
  };
}
async function activeToken(db, save) {
  const s = db.strava,
    now = Math.floor(Date.now() / 1000);
  if (s.expires <= now + 120) {
    Object.assign(
      s,
      await tokens(s, {
        grant_type: "refresh_token",
        refresh_token: s.refresh,
      }),
    );
    await save(db);
  }
  return s;
}
// Retrieve sensor data only for an activity already in this owner's connected feed.
async function activityDetail(db, save, external) {
  if (
    typeof external !== "string" ||
    !/^strava-\d+$/.test(external) ||
    !db.strava?.runs?.some((r) => r.external === external)
  )
    return json(
      { error: "Cette sortie n’est pas dans l’historique Strava connecté." },
      404,
    );
  const s = await activeToken(db, save);
  const url = "https://www.strava.com/api/v3/activities/" + external.slice(7);
  const options = { headers: { Authorization: "Bearer " + s.access } };
  const [summary, streams] = await Promise.allSettled([
    request(url, options).then((r) => r.json()),
    request(
      url +
        "/streams?keys=time,distance,latlng,altitude,velocity_smooth,heartrate,cadence,moving&key_by_type=true",
      options,
    ).then((r) => r.json()),
  ]);
  if (summary.status === "rejected" && streams.status === "rejected")
    throw summary.reason;
  const activity = summary.value || {},
    series = streams.value || {};
  const n = series.time?.data?.length || 0;
  const read = (key, i) =>
    series[key]?.data?.length === n ? series[key].data[i] : null;
  const samples = [],
    heart = {};
  const step = Math.max(1, Math.ceil(n / 1200));
  for (let i = 0; i < n; i++) {
    const hr = read("heartrate", i),
      t = read("time", i);
    if (
      i &&
      Number.isInteger(hr) &&
      hr > 0 &&
      hr < 260 &&
      read("moving", i) !== false
    ) {
      const dt = t - read("time", i - 1);
      if (dt > 0 && dt <= 30) heart[hr] = (heart[hr] || 0) + dt;
    }
    if (i % step && i !== n - 1) continue;
    const point = read("latlng", i);
    samples.push([
      t,
      read("distance", i),
      hr,
      read("altitude", i),
      read("velocity_smooth", i),
      read("cadence", i),
      point?.[0],
      point?.[1],
      read("moving", i),
    ]);
  }
  const splits = (activity.splits_metric || [])
    .map((row) => ({
      meters: row.distance,
      seconds: row.moving_time || row.elapsed_time,
      hr: row.average_heartrate,
      gain: row.elevation_difference,
    }))
    .filter((row) => row.meters > 0 && row.seconds > 0);
  const laps = (activity.laps || [])
    .map((l) => ({
      meters: l.distance,
      seconds: l.moving_time || l.elapsed_time,
      hr: l.average_heartrate,
      gain: l.total_elevation_gain,
    }))
    .filter((l) => l.meters > 0 && l.seconds > 0);
  return json({
    samples,
    bests: RunMath.bests(series.time?.data, series.distance?.data),
    splits,
    laps,
    heart,
    elapsed: activity.elapsed_time,
    maxHr: activity.max_heartrate,
    cadence: activity.average_cadence,
    calories: activity.calories,
  });
}

// Keep only best times and start distances, never the underlying streams.
async function indexEfforts(s, limit) {
  const list = s.runs || [];
  const ids = new Set(list.map((r) => r.external));
  const index = (s.efforts ??= {});
  for (const id of Object.keys(index)) if (!ids.has(id)) delete index[id];
  const todo = list.filter(
    (r) => !index[r.external] || index[r.external].stamp !== r.km + "-" + r.t,
  );
  s.indexError = null;
  const deadline = Date.now() + 12000;
  for (const r of todo.slice(0, limit)) {
    if (Date.now() > deadline) break;
    const id = r.external.slice(7);
    if (!/^\d+$/.test(id)) continue;
    try {
      const url =
        "https://www.strava.com/api/v3/activities/" +
        id +
        "/streams?keys=time,distance&key_by_type=true";
      const res = await fetch(url, {
        headers: { Authorization: "Bearer " + s.access },
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok && res.status !== 404)
        throw new SyncError(
          res.status === 429
            ? "Limite Strava atteinte. Réessaie plus tard."
            : "Lecture des efforts interrompue. Réessaie plus tard.",
        );
      const data = res.ok ? await res.json() : {};
      index[r.external] = {
        stamp: r.km + "-" + r.t,
        records: RunMath.bests(data.time?.data, data.distance?.data),
      };
    } catch (e) {
      s.indexError = message(e);
      break;
    }
  }
}
function effortStatus(s) {
  if (!s?.runs) return null;
  const entries = s.runs.filter(
    (r) => s.efforts?.[r.external]?.stamp === r.km + "-" + r.t,
  );
  return {
    total: s.runs.length,
    scanned: entries.length,
    error: s.indexError,
    records: Object.fromEntries(
      entries.map((r) => [r.external, s.efforts[r.external].records]),
    ),
  };
}
// A stable upper bound keeps new uploads from shifting subsequent pages.
// Keep old rows until Strava actually returns an empty page, even after a short one.
async function activities(db, save, full) {
  const s = await activeToken(db, save);
  const rows = new Map((s.runs || []).map((r) => [r.external, r]));
  if (!s.scan && (full || !s.historyAt))
    s.scan = { before: Math.floor(Date.now() / 1000) + 1, page: 1, seen: [] };
  const scan = s.scan;
  const seen = new Set(scan?.seen);
  async function page(number, before) {
    const url = new URL("https://www.strava.com/api/v3/athlete/activities");
    url.searchParams.set("per_page", "200");
    url.searchParams.set("page", number);
    if (before) url.searchParams.set("before", before);
    const list = await (
      await request(url.href, {
        headers: { Authorization: "Bearer " + s.access },
      })
    ).json();
    if (!Array.isArray(list)) throw Error();
    for (const a of list) {
      if (
        !["Run", "TrailRun", "VirtualRun"].includes(a.sport_type || a.type) ||
        !a.id ||
        !(a.distance >= 10) ||
        !((a.moving_time || a.elapsed_time) >= 1)
      )
        continue;
      const date = (a.start_date_local || a.start_date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const external = "strava-" + a.id;
      seen.add(external);
      rows.set(external, {
        external,
        name:
          String(a.name || "Course à pied")
            .trim()
            .slice(0, 150) || "Course à pied",
        date,
        km: Math.round(a.distance / 10) / 100,
        t: Math.round(a.moving_time || a.elapsed_time),
        up: Math.max(0, Math.round(a.total_elevation_gain || 0)),
        hr: Math.round(a.average_heartrate) || null,
        gear:
          typeof a.gear_id === "string" &&
          /^[a-zA-Z0-9_-]{1,60}$/.test(a.gear_id)
            ? a.gear_id
            : null,
        source: "Strava",
      });
    }
    return list.length;
  }
  try {
    // Always refresh new activities while backfilling the archive.
    if (!scan || scan.page > 1) await page(1);
    if (!scan) return;
    const deadline = Date.now() + 14000;
    for (let i = 0; i < 10 && Date.now() < deadline; i++) {
      if (!(await page(scan.page, scan.before))) {
        for (const key of rows.keys()) if (!seen.has(key)) rows.delete(key);
        s.historyAt = Date.now();
        delete s.scan;
        break;
      }
      scan.page++;
    }
  } finally {
    // update() persists progress even when a later page hits a quota or times out.
    if (s.scan) s.scan.seen = [...seen];
    s.runs = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
  }
}
function historyStatus(s) {
  if (!s) return null;
  return {
    count: s.runs?.length || 0,
    oldest: s.runs?.at(-1)?.date || null,
    complete: !!s.historyAt && !s.scan,
    pages: s.scan ? s.scan.page - 1 : null,
  };
}
function calendarURL(value) {
  if (
    typeof value !== "string" ||
    !/^https:\/\/(www\.)?nolio\.io\/calendar\/events\/prev\/ics\/[a-zA-Z0-9_-]{12,128}\/?$/.test(
      value,
    )
  )
    throw new SyncError("Utilise le lien privé du calendrier prévu Nolio.");
  return value
    .replace("https://nolio.io/", "https://www.nolio.io/")
    .replace(/\/?$/, "/");
}
async function planned(link) {
  const res = await request(calendarURL(link));
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let text = "",
    size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4e6) {
      await reader.cancel();
      throw new SyncError("Calendrier trop volumineux.");
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  if (
    !/^BEGIN:VCALENDAR/i.test(text.trim()) ||
    !text.trim().endsWith("END:VCALENDAR")
  )
    throw new SyncError(
      "Nolio n’a pas renvoyé un calendrier. Vérifie le lien.",
    );
  // Expose only planning fields, never calendar URLs or organizer metadata.
  return text
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .filter((l) =>
      /^(BEGIN|END|VERSION|UID|DTSTART|DTEND|SUMMARY|DESCRIPTION|STATUS|DURATION|RRULE)[:;]/i.test(
        l,
      ),
    )
    .join("\r\n");
}
function authorizationURL(pending, origin) {
  if (!pending || pending.until <= Date.now()) return null;
  const query = new URLSearchParams({
    client_id: pending.client,
    redirect_uri: origin + "/api/strava/callback",
    response_type: "code",
    scope: pending.includePrivate ? "activity:read_all" : "activity:read",
    approval_prompt: "force",
    state: pending.state,
  });
  return "https://www.strava.com/oauth/authorize?" + query;
}
function status(db) {
  return Object.fromEntries(
    ["strava", "nolio"].map((k) => [
      k,
      db[k]
        ? {
            at: db[k].at || null,
            error: db[k].error || null,
            ...(k === "strava" ? { history: historyStatus(db[k]) } : {}),
          }
        : null,
    ]),
  );
}
async function update(db, save, force, scheduled = false) {
  for (const key of ["strava", "nolio"]) {
    const src = db[key];
    if (!src) continue;
    const migrate = key === "strava" && !src.historyAt && !src.scan;
    if (!force && !migrate && Date.now() - (src.at || 0) < 15 * 60000) continue;
    try {
      if (key === "strava") {
        await activities(
          db,
          save,
          force || Date.now() - (src.historyAt || 0) >= 8 * 3600000,
        );
        await indexEfforts(src, scheduled ? 24 : 1);
      } else src.calendar = await planned(src.link);
      src.at = Date.now();
      src.error = null;
    } catch (e) {
      src.error = message(e);
    }
  }
  db.checked = Date.now();
  await save(db);
}
const receipt = (db) => ({
  checked: db.checked || null,
  historyComplete: historyStatus(db.strava)?.complete ?? false,
  sources: Object.keys(status(db)).filter((k) => db[k]),
  failed: Object.keys(status(db)).filter((k) => db[k]?.error),
});
async function handle(req, env) {
  const url = new URL(req.url),
    path = url.pathname,
    user = req.headers.get(idHeader);
  // A service request must pass private Sites authentication upstream. No reader or settings access.
  const service = path === "/api/scheduled" && !user;
  if (!user && !service) return json({}, 401);
  if (service) {
    if (req.headers.get("X-RunMetrics-Task") !== "update") return json({}, 403);
    if (!["POST", "GET"].includes(req.method)) return json({}, 405);
  } else if (
    path !== "/api/strava/callback" &&
    (req.method !== "POST" ||
      req.headers.get("Origin") !== url.origin ||
      req.headers.get("Content-Type") !== "application/json")
  )
    return json({}, 403);
  const { db, save } = await storage(env);
  if (db.pending?.until <= Date.now()) {
    delete db.pending;
    await save(db);
  }
  if (service) {
    if (req.method === "POST") await update(db, save, true, true);
    return json(receipt(db));
  }
  if (db.owner && db.owner !== user) return json({}, 403);
  db.owner = user;
  if (path === "/api/strava/callback") {
    const p = db.pending;
    if (!p || p.state !== url.searchParams.get("state") || p.until < Date.now())
      return output("/?connection=expired");
    delete db.pending;
    await save(db);
    const code = url.searchParams.get("code");
    if (
      !code ||
      !url.searchParams
        .get("scope")
        ?.split(",")
        .some((s) => s === "activity:read" || s === "activity:read_all")
    )
      return output("/?connection=denied");
    try {
      const auth = await tokens(p, { code, grant_type: "authorization_code" });
      db.strava = auth;
      await save(db);
      return output("/?connection=ok");
    } catch {
      return output("/?connection=failed");
    }
  }
  const body = await req.json();
  if (path === "/api/routes") {
    if (!db.strava?.runs)
      return json(
        { error: "Synchronise Strava avant de charger les tracés." },
        400,
      );
    if (
      !Number.isSafeInteger(body.page) ||
      body.page < 1 ||
      body.page > 100000 ||
      !Number.isSafeInteger(body.before) ||
      body.before < 1
    )
      return json({}, 400);
    const s = await activeToken(db, save);
    const allowed = new Set(s.runs.map((r) => r.external));
    const url =
      "https://www.strava.com/api/v3/athlete/activities?per_page=200&page=" +
      body.page +
      "&before=" +
      body.before;
    const list = await (
      await request(url, { headers: { Authorization: "Bearer " + s.access } })
    ).json();
    if (!Array.isArray(list)) throw Error();
    const routes = [];
    for (const a of list) {
      const key = "strava-" + a.id,
        line = a.map?.summary_polyline;
      if (
        allowed.has(key) &&
        typeof line === "string" &&
        line.length &&
        line.length <= 100000
      )
        routes.push([key, line]);
    }
    return json({ routes, done: !list.length });
  }
  if (path === "/api/efforts") {
    if (!db.strava?.runs)
      return json(
        { error: "Connecte Strava pour calculer tes passages." },
        400,
      );
    const s = await activeToken(db, save);
    if (Date.now() - (s.lastBatch || 0) < 30000)
      return json({ error: "Patiente 30 secondes entre deux lots." }, 429);
    s.lastBatch = Date.now();
    await indexEfforts(s, 6);
    await save(db);
    return json({ efforts: effortStatus(s) });
  }
  if (path === "/api/activity") return activityDetail(db, save, body.external);
  if (path === "/api/strava/pending") {
    return json({
      authorize: authorizationURL(db.pending, url.origin),
      connected: !!db.strava,
    });
  }
  if (path === "/api/strava") {
    const { client, secret } = body;
    if (
      !/^\d{1,15}$/.test(client) ||
      typeof secret !== "string" ||
      !/^\S{8,200}$/.test(secret)
    )
      throw new SyncError("Vérifie les identifiants Strava.");
    const state = crypto.randomUUID();
    db.pending = {
      client,
      secret,
      state,
      includePrivate: !!body.private,
      until: Date.now() + 600000,
    };
    await save(db);
    return json({ authorize: authorizationURL(db.pending, url.origin) });
  }
  if (path === "/api/nolio") {
    const link = calendarURL(body.link);
    db.nolio = { link, calendar: await planned(link), at: Date.now() };
    await save(db);
  } else if (path === "/api/disconnect") {
    if (body.source === "strava") {
      delete db.strava;
      delete db.pending;
    } else if (body.source === "nolio") delete db.nolio;
    else return json({}, 400);
    await save(db);
  } else if (path === "/api/sync") {
    if (db.strava || db.nolio) await update(db, save, body.force === true);
  } else if (path !== "/api/status") return json({}, 404);
  return json({
    status: status(db),
    efforts: effortStatus(db.strava),
    runs: db.strava?.runs,
    calendar: db.nolio?.calendar,
  });
}
export async function api(req, env) {
  try {
    return await handle(req, env);
  } catch (e) {
    return json({ error: message(e) }, e instanceof SyncError ? 400 : 503);
  }
}
