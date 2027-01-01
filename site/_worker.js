// Bundled _worker.js for project infinity-hub-real (advanced mode): edge data layer for /api/rpc.
// Build 4: page poll raised to 180 s; data reads pass through to the worker.

// Infinity Hub - edge data cache in front of the lost production worker.
//
// The Hub's data worker (deployment b8bc70ad) is still reachable at its own
// deployment URL, but its source is gone. A cold build there costs 20-30 s
// (it reads the Google Sheets), and its own KV cache expires every 5-15 min,
// so the first person to open the dashboard after a quiet spell waits.
//
// This function sits in front of it: every data call is cached in the Cloudflare
// Cache API per user (the upstream scopes data by the session token), served
// instantly, and refreshed in the background once it is older than FRESH_MS.
// Writes pass straight through and mark the user dirty so the next read is fresh.

const UPSTREAM = [
  "https://infinity-performance-hub-data.pages.dev/api/rpc", // new data worker (KV snapshot, global)
  "https://b8bc70ad.infinity-hub-real.pages.dev/api/rpc", // old worker: rollback path
];

const FRESH_MS = 30 * 1000; // serve without asking upstream (must stay below the page 60s poll)
const PROSPECT_FRESH_MS = 30 * 1000; // Prospect page wants near-live numbers
// 20 Dec: the worker now serves stale-first and refreshes in the background. Caching that
// payload here re-stamped stale data as fresh and defeated the refresh, so data reads pass
// straight through (the worker answers in 120-300 ms from its KV snapshot).
const EDGE_DATA_CACHE = true; // b203: 30s fresh, uske baad purani copy turant + background refresh (age pill payload ke readAt se aata hai)
const PAYLOAD_FRESH_MS = 120 * 1000; // a copy whose own readAt is older than this is not "fresh", whatever its fetch time
const MAX_STALE_MS = 2 * 60 * 60 * 1000; // b203: 30 min tak purani copy serve karo, saath me refresh - 20s ka khaali wait na ho // older than this we wait for a fresh copy instead of serving stale
const HARD_REFRESH_MS = 5000;
const MAX_AGE_S = 7 * 24 * 3600; // keep a copy this long, still served stale
const UP_TIMEOUT_MS = 27000; // upstream cold build is 20-30 s
const WAIT_FRESH_MS = 4000; // after a write, how long we wait for fresh data

// Never cached: sign-in, session probe, sign-out.
const NO_CACHE = new Set(["login", "setupOwner", "logout", "getMe"]);
// Writes: pass through, then force the next read to be fresh.
const WRITES = new Set([
  "saveUpload",
  "saveEstimate",
  "saveDashboardTarget",
  "saveProspectSource",
  "saveLeadConfig",
  "saveRunRateConfig",
]);

const enc = new TextEncoder();

function cors() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-expose-headers": "x-cache, x-cache-age, x-ms-id, x-id-cached, x-uid, x-ms-total",
  };
}

function json(obj, status, extra) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign(
      { "content-type": "application/json", "cache-control": "no-store" },
      cors(),
      extra || {}
    ),
  });
}

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  let out = "";
  for (const b of new Uint8Array(d)) out += b.toString(16).padStart(2, "0");
  return out;
}

function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  const k = Object.keys(v).sort();
  return "{" + k.map((x) => JSON.stringify(x) + ":" + canon(v[x])).join(",") + "}";
}

function stableArgs(args) {
  try {
    return canon(args || []);
  } catch (e) {
    return String(args);
  }
}

async function callUpstream(body, timeoutMs) {
  let lastErr = null;
  for (const url of UPSTREAM) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: ac.signal,
      });
      const text = await r.text();
      clearTimeout(t);
      return { status: r.status, text, origin: url };
    } catch (e) {
      clearTimeout(t);
      lastErr = e;
    }
  }
  throw lastErr || new Error("upstream unreachable");
}

function ckey(parts) {
  return new Request("https://infinity-hub-edge.pages.dev/__edgecache/v1/" + parts.join("/"), {
    method: "GET",
  });
}

function bodyTime(txt) {
  try {
    const p = JSON.parse(txt);
    const v = (p && p.v) || p || {};
    const t = v.readAt || v.srcAt || null;
    return t ? Date.parse(t) || 0 : 0;
  } catch (e) {
    return 0;
  }
}

function pickNewer(a, b) {
  if (!a || !a.text) return b;
  if (!b || !b.text) return a;
  return bodyTime(b.text) >= bodyTime(a.text) ? b : a;
}

async function cget(parts) {
  try {
    const r = await caches.default.match(ckey(parts));
    if (!r) return null;
    const t = Number(r.headers.get("x-stored-at") || 0);
    const text = await r.text();
    return { t, text };
  } catch (e) {
    return null;
  }
}

async function cput(waitUntil, parts, text, ttlS) {
  const res = new Response(text, {
    headers: {
      "content-type": "application/json",
      "cache-control": "max-age=" + (ttlS || MAX_AGE_S),
      "x-stored-at": String(Date.now()),
    },
  });
  try {
    await caches.default.put(ckey(parts), res);
    return true;
  } catch (e) {
    try {
      if (waitUntil) waitUntil(caches.default.put(ckey(parts), res).catch(() => {}));
    } catch (e2) {}
    return false;
  }
}

async function identity(tok, waitUntil) {
  if (!tok) return { uid: "", cached: 0 };
  const h = (await sha(tok)).slice(0, 32);
  const hit = await cget(["id", h]);
  if (hit && hit.text) return { uid: hit.text, cached: 1 };
  try {
    const r = await callUpstream(JSON.stringify({ fn: "getMe", args: [tok] }), 9000);
    const p = JSON.parse(r.text);
    if (!p || !p.ok) return { uid: "t" + h, cached: 0 }; // bad session: still keep keys apart
    const v = p.v || {};
    const u = v.user != null ? v.user : v.me != null ? v.me : v;
    let uid = "";
    if (typeof u === "string") uid = u;
    else if (u && typeof u === "object") uid = u.id || u.name || u.username || u.code || u.email || "";
    uid = String(uid || "").trim();
    const out = uid ? "u" + uid : "t" + h;
    if (uid) await cput(waitUntil, ["id", h], out, 43200);
    return { uid: out, cached: 0 };
  } catch (e) {
    return { uid: "t" + h, cached: 0 };
  }
}

async function onRequest(context) {
  const T0 = Date.now();
  const { request, waitUntil } = context;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  if (request.method !== "POST") return json({ ok: false, error: "POST only." }, 405);

  const body = await request.text();
  let j = null;
  try {
    j = JSON.parse(body);
  } catch (e) {}
  if (!j || !j.fn) return json({ ok: false, error: "Bad request." }, 400);

  const fn = String(j.fn);
  if (fn === "__cachetest") {
    const prev = await cget(["t", "probe"]);
    const val = prev && prev.text ? Number(prev.text) + 1 : 1;
    await cput(waitUntil, ["t", "probe"], String(val));
    return json({ val: val, age: prev ? Date.now() - prev.t : null });
  }
  if (fn === "__cacheselftest") {
    const k = ckey(["selftest", String(Date.now())]);
    let putErr = null;
    try {
      await caches.default.put(k, new Response("hello", { headers: { "cache-control": "max-age=600" } }));
    } catch (e) {
      putErr = String((e && e.message) || e);
    }
    let got = null;
    try {
      const g = await caches.default.match(k);
      got = g ? await g.text() : null;
    } catch (e) {
      got = "err:" + String((e && e.message) || e);
    }
    return json({ putErr: putErr, got: got });
  }
  if (fn === "__edgeinfo") {
    return json({
      build: 4,
      caches: typeof caches,
      def: typeof caches !== "undefined" ? typeof caches.default : "none",
      put: typeof caches !== "undefined" && caches.default ? typeof caches.default.put : "none",
      match: typeof caches !== "undefined" && caches.default ? typeof caches.default.match : "none",
      cput: "awaited",
    });
  }
  const args = Array.isArray(j.args) ? j.args.slice() : [];
  const tok = typeof args[0] === "string" ? args[0] : "";

  // Sign-in / session / writes: straight through, no cache.
  if (NO_CACHE.has(fn) || WRITES.has(fn)) {
    let out;
    try {
      out = await callUpstream(body, UP_TIMEOUT_MS);
    } catch (e) {
      return json({ ok: false, error: "The server did not answer. Press Try again." }, 504, {
        "x-cache": "none",
      });
    }
    if (WRITES.has(fn)) {
      try {
        const p = JSON.parse(out.text);
        if (p && p.ok) {
          const idw = await identity(tok, waitUntil);
          if (idw.uid) await cput(waitUntil, ["dirty", idw.uid], String(Date.now()), 180);
        }
      } catch (e) {}
    }
    return new Response(out.text, {
      status: out.status,
      headers: Object.assign(
        { "content-type": "application/json", "cache-control": "no-store", "x-cache": "pass" },
        cors()
      ),
    });
  }

  // Peek calls want the fast snapshot path; our cache is that path, so drop the
  // flag and cache the full value instead (the page paints the same thing).
  if (args[1] && typeof args[1] === "object" && args[1].__peek) {
    const a = Object.assign({}, args[1]);
    delete a.__peek;
    args[1] = a;
  }

  const tId = Date.now();
  const idres = await identity(tok, waitUntil);
  const uid = idres.uid;
  const idMs = Date.now() - tId;
  const idh = { "x-ms-id": String(idMs), "x-id-cached": String(idres.cached), "x-uid": String(uid), "x-ms-total": String(Date.now() - T0) };
  // getDashboardData's second argument is a conditional-read etag, not a filter:
  // keying on it would make every session a fresh cold build.
  const argKey =
    fn === "getDashboardData"
      ? "none"
      : (await sha(stableArgs(args.slice(1)))).slice(0, 24);
  const key = ["data", uid, fn, argKey];

  if (!EDGE_DATA_CACHE) {
    let out;
    try {
      out = await callUpstream(JSON.stringify({ fn, args }), UP_TIMEOUT_MS);
    } catch (e) {
      return json({ ok: false, error: "The server did not answer. Press Try again." }, 504, {
        "x-cache": "none",
      });
    }
    return new Response(out.text, {
      status: out.status,
      headers: Object.assign(
        Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "pass" }, idh),
        cors()
      ),
    });
  }

  const hit = await cget(key);
  const now = Date.now();
  const freshMs = fn === "getProspectData" ? PROSPECT_FRESH_MS : FRESH_MS;

  if (hit && hit.text) {
    const age = now - hit.t;
    const dirty = await cget(["dirty", uid]);
    const isDirty = !!(dirty && dirty.text && hit.t < Number(dirty.text));

    // Freshness is the payload's own readAt, not just when we fetched it: the
    // worker can hand back an old snapshot, and re-stamping that as "fresh"
    // is what froze the pill at 10-20 minutes.
    const pAge = Date.now() - bodyTime(hit.text);
    if (age < freshMs && !isDirty && pAge < PAYLOAD_FRESH_MS) {
      return new Response(hit.text, {
        headers: Object.assign(
          Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "hit", "x-cache-age": String(Math.round(age / 1000)) }, idh),
          cors()
        ),
      });
    }

    const refresh = (async () => {
      try {
        const out = await callUpstream(
          JSON.stringify({ fn, args }),
          UP_TIMEOUT_MS
        );
        const p = JSON.parse(out.text);
        if (p && p.ok) {
          // Never replace a newer copy with an older one (the worker can hand back an older snapshot).
          const cur = await cget(key);
          if (!cur || !cur.text || bodyTime(out.text) >= bodyTime(cur.text)) {
            await cput(waitUntil, key, out.text);
          }
        }
      } catch (e) {}
    })();

    if (isDirty) {
      // After a save, give the fresh copy a few seconds; else serve the old one.
      const raced = await Promise.race([
        refresh.then((r) => r || "done"),
        new Promise((res) => setTimeout(() => res("timeout"), WAIT_FRESH_MS)),
      ]);
      if (raced === "done") {
        const after = await cget(key);
        if (after && after.text && after.t > hit.t) {
          return new Response(after.text, {
            headers: Object.assign(
              Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "refresh" }, idh),
              cors()
            ),
          });
        }
      }
    } else if (age > MAX_STALE_MS) {
      // Too old to show as "current": wait a bounded time for a fresh copy.
      const raced = await Promise.race([
        refresh.then((r) => r || "done"),
        new Promise((res) => setTimeout(() => res("timeout"), HARD_REFRESH_MS)),
      ]);
      const after = await cget(key);
      const best = pickNewer(hit, after);
      if (best && best.text) {
        return new Response(best.text, {
          headers: Object.assign(
            Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "refresh" }, idh),
            cors()
          ),
        });
      }
    } else {
      waitUntil(refresh);
    }

    return new Response(hit.text, {
      headers: Object.assign(
        Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "stale", "x-cache-age": String(Math.round(age / 1000)) }, idh),
        cors()
      ),
    });
  }

  // Nothing cached in this colo: ask the worker for its own KV snapshot first.
  // That snapshot is global, so a user in another city still paints in well under a second.
  try {
    const pargs = args.slice();
    if (pargs[1] && typeof pargs[1] === "object") pargs[1] = Object.assign({}, pargs[1], { __peek: 1 });
    else pargs[1] = { __peek: 1 };
    const pj = await callUpstream(JSON.stringify({ fn, args: pargs }), 6000);
    const p = JSON.parse(pj.text);
    if (p && p.ok && p.v && p.v.__snap && p.v.v) {
      const fullBody = JSON.stringify({ fn, args });
      waitUntil((async () => {
        try {
          const o2 = await callUpstream(fullBody, UP_TIMEOUT_MS);
          const q2 = JSON.parse(o2.text);
          if (q2 && q2.ok) await cput(waitUntil, key, o2.text);
        } catch (e) {}
      })());
      return new Response(JSON.stringify({ ok: true, v: p.v.v }), {
        headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "peek" }, idh),
      });
    }
  } catch (e) {}

  // Nothing cached yet: this one has to wait for the upstream build.
  let out;
  try {
    out = await callUpstream(JSON.stringify({ fn, args }), UP_TIMEOUT_MS);
  } catch (e) {
    return json({ ok: false, error: "The server did not answer. Press Try again." }, 504, {
      "x-cache": "none",
    });
  }
  try {
    const p = JSON.parse(out.text);
    if (p && p.ok) await cput(waitUntil, key, out.text);
  } catch (e) {}
  return new Response(out.text, {
    status: out.status,
    headers: Object.assign(
      Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-cache": "miss" }, idh),
      cors()
    ),
  });
}


// Build 111 (kept from 107): keep the data worker's sheet caches warm from ordinary
// traffic, so a cold visitor's first calls land on a fresh copy instead of a live
// Sheets read. The page's own response is returned first; this runs after it
// (waitUntil), at most once every 5 minutes, and costs one request per 5 minutes.
const WARM_KEY = "https://hubwarm.internal/last";
const WARM_EVERY_MS = 5 * 60 * 1000;
async function maybeWarm(waitUntil) {
  try {
    const hit = await caches.default.match(new Request(WARM_KEY));
    const last = hit ? Number(hit.headers.get("x-t") || 0) : 0;
    if (last && Date.now() - last < WARM_EVERY_MS) return;
    await caches.default.put(new Request(WARM_KEY), new Response("1", { headers: { "x-t": String(Date.now()), "cache-control": "max-age=600" } }));
    waitUntil((async () => {
      try {
        await fetch("https://infinity-performance-hub-data.pages.dev/api/rpc", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ fn: "__warm", args: ["hubwarm-v1"] }),
        });
      } catch (e) {}
    })());
  } catch (e) {}
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/rpc" || url.pathname.startsWith("/api/")) {
      return onRequest({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    /* build 313: CSP violations come back here instead of vanishing in the browser console.
       A small ring (last 20) lives in the Cache API - no KV writes - and only the owner can
       read it, with the warm secret. */
    if (url.pathname === "/csp-report") {
      const ringKey = new Request(new URL("/__csp/ring/v1", url.origin).toString());
      if (request.method === "POST") {
        try {
          const body = (await request.text()).slice(0, 4000);
          const cache = await caches.open("cspring");
          const prev = await cache.match(ringKey);
          let list = [];
          if (prev) { try { list = JSON.parse(await prev.text()) || []; } catch (e) { list = []; } }
          list.push({ t: new Date().toISOString(), b: body });
          if (list.length > 20) list = list.slice(-20);
          await cache.put(ringKey, new Response(JSON.stringify(list), { headers: { "cache-control": "max-age=86400" } }));
        } catch (e) {}
        return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
      }
      /* build 313b: read with the owner's own session, so no extra secret has to live on
         this project (the site env is not touched). A warm key still works if one is bound. */
      let okRead = false;
      const sec = String(env.WARM_SECRET || "");
      const key = url.searchParams.get("key") || "";
      if (sec && key === sec) okRead = true;
      const tok = url.searchParams.get("tok") || "";
      if (!okRead && tok) {
        try {
          const r = await fetch("https://infinity-performance-hub-data.pages.dev/api/rpc", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ fn: "getMe", args: [tok] })
          });
          const j = await r.json();
          okRead = !!(j && j.ok && j.v && j.v.owner);
        } catch (e) {}
      }
      if (!okRead) return new Response("no", { status: 403 });
      try {
        const cache = await caches.open("cspring");
        const hit = await cache.match(ringKey);
        return new Response(hit ? await hit.text() : "[]", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      } catch (e) { return new Response("[]", { headers: { "content-type": "application/json" } }); }
    }
    /* b215: the shell HTML was revalidated against origin on every load (~1.5 s TTFB from
       Mumbai). Keep it in a named edge cache for 60 s under a build-stamped key; a new
       deploy changes the key, so a stale shell never outlives a release. */
    const isHtml = (url.pathname === "/" || url.pathname === "/index.html");
    if (isHtml) {
      try {
        const cache = await caches.open("hubhtml");
        const ck = new Request(new URL("/__html/v216" + url.pathname, url.origin).toString());
        const hit = await cache.match(ck);
        if (hit) { try { ctx.waitUntil(maybeWarm((p) => ctx.waitUntil(p))); } catch (e) {} return hit; }
        const r0 = await env.ASSETS.fetch(request);
        const body = await r0.arrayBuffer();
        const out = new Response(body, r0);
        out.headers.set("cache-control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
        /* the stored copy gets a real TTL: max-age=0 on the client copy would expire the
           cache entry the moment it is written */
        const keep = new Response(body, r0);
        keep.headers.set("cache-control", "public, max-age=60");
        try { ctx.waitUntil(cache.put(ck, keep).catch(function () {})); } catch (e) {}
        try { ctx.waitUntil(maybeWarm((p) => ctx.waitUntil(p))); } catch (e) {}
        return out;
      } catch (e) {}
    }
    const res = await env.ASSETS.fetch(request);
    try { ctx.waitUntil(maybeWarm((p) => ctx.waitUntil(p))); } catch (e) {}
    return res;
  },
};
