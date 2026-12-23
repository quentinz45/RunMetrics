import test from "node:test";
import assert from "node:assert/strict";
import { api } from "./service.mjs";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const host = "https://private.example.com";
const link = "https://www.nolio.io/calendar/events/prev/ics/dummy-calendar-id/";
const strava = { client: "11111", secret: "test-secret" };
function instance() {
  let stored = null,
    revision = 0;
  const env = {
    SYNC_KEY: btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
    ),
    BUCKET: {
      async get() {
        return stored && { etag: String(revision), arrayBuffer: () => stored };
      },
      async put(k, v, options) {
        const match = options.onlyIf.etagMatches;
        if (match ? match !== String(revision) : !!stored) return null;
        stored = v;
        return { etag: String(++revision) };
      },
    },
  };
  const call = (
    path,
    data = {},
    user = "owner",
    headers = {},
    method = "POST",
  ) =>
    api(
      new Request(host + "/api/" + path, {
        method,
        headers: {
          ...(user ? { "oai-authenticated-user-id": user } : {}),
          Origin: host,
          "Content-Type": "application/json",
          ...headers,
        },
        body: method === "POST" ? JSON.stringify(data) : undefined,
      }),
      env,
    );
  return { call, stored: () => Buffer.from(stored || []) };
}
test("Isolation, origine, calendrier borné aux liens prévus", async () => {
  const { call } = instance();
  assert.equal((await call("sync", {}, null)).status, 401);
  assert.equal(
    (await call("sync", {}, "owner", { Origin: "https://other.invalid" }))
      .status,
    403,
  );
  assert.equal((await call("scheduled", {}, null)).status, 403);
  assert.equal(
    (await call("nolio", { link: "https://example.org/" })).status,
    400,
  );
  await call("strava", strava);
  assert.equal((await call("status", {}, "other")).status, 403);
  const invalid = await call(
    "strava/callback?state=bad",
    {},
    "owner",
    {},
    "GET",
  );
  assert.equal(invalid.headers.get("Location"), "/?connection=expired");
});
test("Autorisation, rotation du jeton, cache, mise à jour manuelle et tâche sans session", async (t) => {
  const { call, stored } = instance();
  let refreshed = 0,
    read = 0,
    batches = 0;
  t.mock.method(globalThis, "fetch", async (u, opt) => {
    if (u === link)
      return new Response(
        "BEGIN:VCALENDAR\nURL:private\nBEGIN:VEVENT\nSUMMARY:Seuil\nDTSTART:20270101T101500\nEND:VEVENT\nEND:VCALENDAR",
      );
    if (u.endsWith("/oauth/token")) {
      const first = opt.body.get("grant_type") === "authorization_code";
      if (!first) {
        assert.equal(opt.body.get("refresh_token"), "original");
        refreshed++;
      }
      return Response.json({
        access_token: "access-value",
        refresh_token: first ? "original" : "changed",
        expires_at: first ? 1 : Date.now() / 1000 + 3600,
      });
    }
    const base = "https://www.strava.com/api/v3/activities/30";
    if (u === base)
      return Response.json({
        max_heartrate: 168,
        splits_metric: [{ distance: 1000, moving_time: 300 }],
        laps: [{ distance: 400, moving_time: 108, average_heartrate: 152 }],
        description: "private",
      });
    if (u.startsWith(base + "/streams?keys=time,distance&")) {
      batches++;
      return Response.json({
        time: { data: [0, 20, 40, 60, 80, 100] },
        distance: { data: [0, 100, 200, 300, 400, 500] },
      });
    }
    if (u.startsWith(base + "/streams?"))
      return Response.json({
        time: { data: [0, 1, 2, 4, 50] },
        heartrate: { data: [120, 125, 130, 131, 150] },
        moving: { data: [true, true, false, true, true] },
      });
    assert.ok(
      u.startsWith("https://www.strava.com/api/v3/athlete/activities?"),
    );
    if (new URL(u).searchParams.get("page") !== "1") return Response.json([]);
    read++;
    return Response.json([
      { id: 29, type: "Ride" },
      {
        id: 30,
        gear_id: "g79",
        map: { summary_polyline: "sample-path" },
        sport_type: "TrailRun",
        distance: 12500,
        moving_time: 3600,
        start_date_local: "2026-03-19T13:00:00Z",
        name: "Trail",
      },
    ]);
  });
  const { authorize } = await (await call("strava", strava)).json();
  const state = new URL(authorize).searchParams.get("state");
  assert.ok(!authorize.includes(strava.secret));
  const cb =
    "strava/callback?state=" + state + "&code=test&scope=read,activity:read";
  const auth = await call(cb, {}, "owner", {}, "GET");
  assert.equal(auth.headers.get("Location"), "/?connection=ok");
  assert.deepEqual(await (await call("strava/pending")).json(), {
    authorize: null,
    connected: true,
  });
  assert.equal(
    (await call(cb, {}, "owner", {}, "GET")).headers.get("Location"),
    "/?connection=expired",
  );
  await call("nolio", { link });
  const result = await (await call("sync")).json();
  assert.equal(
    (await call("activity", { external: "strava-999" })).status,
    404,
  );
  assert.equal(
    (await call("activity", { external: "strava-30" }, "other")).status,
    403,
  );
  const detail = await (
    await call("activity", { external: "strava-30" })
  ).json();
  assert.deepEqual(result.efforts.records["strava-30"][400], {
    seconds: 80,
    start: 0,
  });
  assert.equal(result.efforts.scanned, 1);
  assert.equal((await call("efforts", {}, "other")).status, 403);
  assert.equal((await call("efforts")).status, 200);
  assert.equal((await call("efforts")).status, 429);
  assert.equal(detail.samples[2][8], false);
  assert.equal(detail.maxHr, 168);
  assert.equal(detail.splits[0].seconds, 300);
  assert.equal(detail.laps[0].meters, 400);
  assert.deepEqual(detail.heart, { 125: 1, 131: 2 });
  assert.equal(detail.samples[0][6], null);
  assert.ok(!JSON.stringify(detail).includes("private"));
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0].km, 12.5);
  assert.equal(result.runs[0].gear, "g79");
  assert.equal(JSON.stringify(result).includes("sample-path"), false);
  assert.match(result.calendar, /Seuil/);
  assert.doesNotMatch(result.calendar, /private/);
  assert.equal(refreshed, 1);
  assert.equal(read, 1);
  await call("sync");
  assert.equal(read, 1);
  await call("sync", { force: true });
  assert.equal(read, 2);
  const job = (m) =>
    call("scheduled", {}, null, { "X-RunMetrics-Task": "update" }, m).then(
      (r) => r.json(),
    );
  const result2 = await job("POST");
  assert.equal(read, 3);
  assert.equal(batches, 1);
  assert.equal(
    (await call("routes", { page: 1, before: 100 }, "other")).status,
    403,
  );
  assert.equal((await call("routes", { page: -1, before: 100 })).status, 400);
  const map = await (await call("routes", { page: 1, before: 100 })).json();
  assert.deepEqual(map.routes, [["strava-30", "sample-path"]]);
  assert.equal(
    JSON.stringify(await (await call("status")).json()).includes("sample-path"),
    false,
  );
  assert.deepEqual(result2, await job("GET"));
  assert.deepEqual(result2.failed, []);
  assert.equal(result2.runs, undefined);
  assert.equal(result2.historyComplete, true);
  for (const secret of ["access-value", "changed", link, strava.secret]) {
    assert.equal(stored().includes(secret), false);
    assert.equal(JSON.stringify(result).includes(secret), false);
  }
  await call("disconnect", { source: "strava" });
  assert.equal((await (await call("status")).json()).status.strava, null);
  assert.equal((await (await call("status")).json()).efforts, null);
});
test("Fusion répétée, mise à jour et conservation du ressenti", () => {
  const context = vm.createContext({
    crypto,
    validRun: () => true,
    validPlan: () => true,
  });
  const source = readFileSync(new URL("./client.js", import.meta.url), "utf8");
  vm.runInContext(
    source.slice(
      source.indexOf("function mergeCloud"),
      source.indexOf("async function pull"),
    ),
    context,
  );
  const data = {
    runs: [{ id: "myrun", date: "2026-01-15", km: 10, t: 3600, rpe: 5 }],
    plans: [],
  };
  const run = { date: "2026-01-15", km: 10, t: 3600, external: "strava-100" };
  const result = { runs: [run], calendar: "test" };
  const merge = () =>
    context.mergeCloud(data, result, "2026-01-16", () => [
      { uid: "test", date: "2026-01-18", name: "Seuil", km: 0 },
    ]);
  merge();
  merge();
  assert.equal(data.runs.length, 1);
  assert.equal(data.runs[0].rpe, 5);
  assert.equal(data.plans.length, 1);
  data.runs.push(
    { external: "strava-9", date: "2008-05-01" },
    { external: "strava-3", date: "2012-01-01", note: "Ma première course" },
  );
  result.status = { strava: { history: { complete: false } } };
  merge();
  assert.equal(data.runs.length, 3);
  result.status.strava.history.complete = true;
  merge();
  assert.equal(data.runs.length, 2);
  assert.equal(data.runs[1].note, "Ma première course");
});

test("Reprise Strava dans un autre onglet et expiration après dix minutes", async (t) => {
  const { call } = instance();
  const start = Date.now();
  t.mock.method(Date, "now", () => start);
  const initial = await (
    await call("strava", { ...strava, private: true })
  ).json();
  const pending = async () => (await call("strava/pending")).json();
  const retry = await pending();
  assert.deepEqual(retry, { authorize: initial.authorize, connected: false });
  const url = new URL(retry.authorize);
  assert.equal(url.origin, "https://www.strava.com");
  assert.equal(
    url.searchParams.get("redirect_uri"),
    host + "/api/strava/callback",
  );
  assert.equal(url.searchParams.get("scope"), "activity:read_all");
  assert.ok(!JSON.stringify(retry).includes(strava.secret));
  assert.equal((await call("strava/pending", {}, "other")).status, 403);
  t.mock.method(Date, "now", () => start + 601000);
  assert.equal((await pending()).authorize, null);
});
test("Lien Strava dans un onglet indépendant, sans redirection embarquée", () => {
  const source = readFileSync(new URL("./client.js", import.meta.url), "utf8");
  const link = {};
  let markup = "";
  const ctx = vm.createContext({
    URL,
    openBox: (title, html) => {
      markup = html;
    },
    $: (selector) => (selector === "#openStrava" ? link : {}),
  });
  vm.runInContext(
    source.slice(
      source.indexOf("function stravaStep"),
      source.indexOf("async function checkStrava"),
    ),
    ctx,
  );
  const dest = "https://www.strava.com/oauth/authorize?state=demo";
  ctx.stravaStep(dest);
  assert.equal(link.href, dest);
  assert.match(
    markup,
    /<a id="openStrava" target="_blank" rel="noopener noreferrer"/,
  );
  assert.throws(() => ctx.stravaStep("https://other.invalid/oauth/authorize"));
  assert.doesNotMatch(source, /location\.assign\(result\.authorize/);
});
test("Lots de six, quota Strava, reprise et disparition d’une activité", async (t) => {
  const { call } = instance();
  let rows = Array.from({ length: 35 }, (_, i) => ({
    id: 100 + i,
    type: "Run",
    distance: 1000,
    moving_time: 260,
    start_date_local: "2026-03-19T13:00:00Z",
  }));
  let limited = true;
  t.mock.method(globalThis, "fetch", async (u) => {
    if (u.endsWith("/oauth/token"))
      return Response.json({
        access_token: "test",
        refresh_token: "test",
        expires_at: Date.now() / 1000 + 3600,
      });
    if (u.includes("/athlete/activities?"))
      return Response.json(
        new URL(u).searchParams.get("page") === "1" ? rows : [],
      );
    if (limited) return new Response("", { status: 429 });
    return Response.json({
      time: { data: [0, 20, 40, 60, 80, 100] },
      distance: { data: [0, 100, 200, 300, 400, 500] },
    });
  });
  const { authorize } = await (await call("strava", strava)).json();
  await call(
    "strava/callback?state=" +
      new URL(authorize).searchParams.get("state") +
      "&code=test&scope=activity:read",
    {},
    "owner",
    {},
    "GET",
  );
  const first = await (await call("sync")).json();
  assert.equal(first.runs.length, 35);
  assert.equal(first.efforts.scanned, 0);
  assert.match(first.efforts.error, /Limite/);
  limited = false;
  const job = () =>
    call("scheduled", {}, null, { "X-RunMetrics-Task": "update" });
  await job();
  const status = async () => (await (await call("status")).json()).efforts;
  assert.equal((await status()).scanned, 24);
  assert.equal((await (await call("efforts")).json()).efforts.scanned, 30);
  rows.shift();
  await job();
  const final = await status();
  assert.equal(final.records["strava-100"], undefined);
  assert.equal(final.scanned, 34);
  assert.equal(final.total, 34);
});
test("Historique complet sur plusieurs lots, quota en cours de lecture et ajout récent", async (t) => {
  const { call } = instance();
  const run = (id, date = "2014-06-05") => ({
    id,
    sport_type: "Run",
    distance: 8000,
    moving_time: 2200,
    start_date_local: date + "T09:00:00Z",
  });
  let cutoff,
    fail = true,
    seen = [];
  t.mock.method(globalThis, "fetch", async (u) => {
    if (u.endsWith("/oauth/token"))
      return Response.json({
        access_token: "test",
        refresh_token: "test",
        expires_at: Date.now() / 1000 + 3600,
      });
    if (u.includes("/streams?")) return Response.json({});
    const p = new URL(u).searchParams;
    assert.equal(p.has("after"), false);
    assert.equal(p.get("per_page"), "200");
    if (!p.has("before")) return Response.json([run(3000, "2026-04-04")]);
    cutoff ??= p.get("before");
    assert.equal(p.get("before"), cutoff);
    const page = Number(p.get("page"));
    seen.push(page);
    if (page === 3 && fail) {
      fail = false;
      return new Response("", { status: 429 });
    }
    if (page === 14) return Response.json([]);
    if (page === 13) return Response.json([run(1), run(2500, "2009-01-03")]);
    if (page === 4) return Response.json([{ ...run(800), sport_type: "Ride" }]);
    return Response.json(
      Array.from({ length: 200 }, (_, i) => run((page - 1) * 200 + i + 1)),
    );
  });
  const { authorize } = await (await call("strava", strava)).json();
  await call(
    "strava/callback?state=" +
      new URL(authorize).searchParams.get("state") +
      "&code=test&scope=activity:read",
    {},
    "owner",
    {},
    "GET",
  );
  const sync = async () => await (await call("sync", { force: true })).json();
  const first = await sync();
  assert.equal(first.status.strava.history.complete, false);
  assert.match(first.status.strava.error, /Limite/);
  assert.equal(first.runs.length, 400);
  const mid = await sync();
  assert.equal(mid.status.strava.history.complete, false);
  assert.equal(mid.status.strava.history.pages, 12);
  const last = await sync();
  assert.deepEqual(seen, [1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(last.runs.length, 2202);
  assert.equal(last.runs[0].external, "strava-3000");
  assert.equal(last.status.strava.history.oldest, "2009-01-03");
  assert.equal(last.status.strava.history.complete, true);
  assert.equal(last.status.strava.error, null);
  assert.equal(last.efforts.total, 2202);
  assert.equal(last.runs.filter((r) => r.external === "strava-1").length, 1);
});
