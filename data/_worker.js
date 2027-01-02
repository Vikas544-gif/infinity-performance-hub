// Bundled _worker.js for project infinity-hub-data (advanced mode). Build 70: 360 native probe. Build 27: Lead Report rows + sales + overview counts served from the sheet (native).

// Google Sheets access from inside the worker: signs a JWT with the service
// account in SA_JSON, caches the access token in KV, and reads a range.

const TOKEN_KEY = "sa2:token";

function b64url(bytes) {
  let s = btoa(String.fromCharCode.apply(null, bytes));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlStr(str) {
  return b64url(new TextEncoder().encode(str));
}

function pemToDer(pem) {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const raw = atob(body);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

let SA_TOK = { v: "", exp: 0 };
async function accessToken(env, force, scope) {
  // Build 65: force skips every cache layer. SA_TOK (module memory) and the Cache
  // API copy held an expired token for up to 25 minutes, so the 401 retry kept
  // handing back the same bad token.
  if (!force && !scope) {
    if (SA_TOK.v && Date.now() < SA_TOK.exp) return SA_TOK.v;
    const cHitTok = await cGet("sa/token");
    if (cHitTok) { SA_TOK = { v: cHitTok, exp: Date.now() + 10 * 60 * 1000 }; return cHitTok; }
    let cached = null;
    try { cached = await env.KV.get(TOKEN_KEY); } catch (e) {}
    if (cached) { SA_TOK = { v: cached, exp: Date.now() + 10 * 60 * 1000 }; await cPut("sa/token", cached, 1500); return cached; }
  }

  let sa = null;
  try {
    sa = JSON.parse(env.SA_JSON || "{}");
  } catch (e) {}
  if (!sa || !sa.private_key || !sa.client_email) throw new Error("SA_JSON missing");

  const now = Math.floor(Date.now() / 1000);
  const header = b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlStr(
    JSON.stringify({
      iss: sa.client_email,
      scope: scope || "https://www.googleapis.com/auth/spreadsheets.readonly",
      aud: sa.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(header + "." + claim));
  const jwt = header + "." + claim + "." + b64url(new Uint8Array(sig));

  const res = await gfetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body:
      "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" +
      encodeURIComponent(jwt),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error("token: " + (j.error_description || j.error || res.status));
  const ttl = Math.max(300, (j.expires_in || 3600) - 300);
  if (scope) return j.access_token;
  SA_TOK = { v: j.access_token, exp: Date.now() + ttl * 1000 };
  await cPut("sa/token", j.access_token, 1500); // build 23: the sheet read must not depend on a KV put
  await kvPutSafe(env, TOKEN_KEY, j.access_token, { expirationTtl: ttl });
  return j.access_token;
}


// ---- build 25: native Lead Report (probe) ----
const LEAD_BOOK = "1EVqTam3We-KQ8ST14Skx5cP1W8eLu8I9-a4YzACuR1s";
const LEAD_STATUS = ["CONTACTED","PITCHED","NOT PITCHED","NOT REACHABLE","INVALID","NOT INTERESTED","NEW LEAD","UNTAGGED","WORK TO NON WORK","SUBSCRIPTION","ACTIVE","DND","ONBOARDING","IN PROCESS","INTERESTED","MOBILE OTP VERIFIED","PAYMENT RECEIVED","PROSPECT","AGREEMENT SIGNED","REPEAT LEAD","SUITABILITY ASSESSMENT","REFUNDED"];
function nrm(v) { const s = v === null || v === undefined ? "" : String(v); return s.indexOf("#N/A") === 0 ? "Unassinged" : s; }
function hdrIx(row) { const o = {}; for (let i = 0; i < (row || []).length; i++) o[String(row[i]).trim()] = i; return o; }
// Build 113: Google's "Tables" conversion moved the header row off row 1 in the Lead
// workbook (25 Dec: row 1 held only "TL Name" and "Organic", every data row was #N/A).
// Scan the first rows, score each by how many known columns it names, and use the best.
const LEAD_COLS = ["lead_location","pool_lead_location","product","TL Name","counsellor_name","lead_utm_source","repeat_lead_utm_source","lead_created_date","repeat_lead_created_date","utm_medium","touched","workable","non_workable","not_pitched","converted","lead_status","Office","Agent","Sale Date","Total Revenue Received"];
function normHdr(v) { return String(v == null ? "" : v).trim().toLowerCase(); }
function findHeader(rows, extra) {
  const want = {};
  for (let i = 0; i < LEAD_COLS.length; i++) want[normHdr(LEAD_COLS[i])] = 1;
  if (extra) for (let i = 0; i < extra.length; i++) want[normHdr(extra[i])] = 1;
  let best = -1, bestScore = 0;
  const lim = Math.min(15, (rows || []).length);
  for (let i = 0; i < lim; i++) {
    const r = rows[i] || [];
    let sc = 0;
    for (let c = 0; c < r.length; c++) if (want[normHdr(r[c])]) sc++;
    if (sc > bestScore) { bestScore = sc; best = i; }
  }
  if (bestScore >= 3) return best;
  return 0; // nothing recognisable: keep the old behaviour
}
function ser2iso(v) { const n = Number(v); if (!isFinite(n) || n === 0) return ""; const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000); return d.toISOString().slice(0, 10); }
function firstSeen(list) { const out = [], seen = new Set(); for (let i = 0; i < list.length; i++) { const v = nrm(list[i]).trim(); if (!v || v.indexOf("#N/A") === 0) continue; if (!seen.has(v)) { seen.add(v); out.push(v); } } return out; }
function firstSeenS(list) { const out = [], seen = new Set(); for (let i = 0; i < list.length; i++) { const v = nrm(list[i]).trim(); if (v.indexOf("#N/A") === 0) continue; if (!seen.has(v)) { seen.add(v); out.push(v); } } return out; }
function ixOf(a, v) { const i = a.indexOf(v); return i < 0 ? -1 : i; }
function leadRow(r, ix, D, loc, src, dcol, isBot) {
  const one = (k) => ix[k] >= 0 && ix[k] < r.length && String(r[ix[k]]) === "1";
  let f = 0;
  if (one("touched")) f |= 1;
  if (one("workable")) f |= 2;
  if (one("non_workable")) f |= 4;
  if (one("not_pitched")) f |= 8;
  if (one("converted")) f |= 16;
  if (one("Organic")) f |= 32;
  if (!one("touched")) f |= 128;
  if (isBot) f |= 64;
  const cell = (k) => (ix[k] >= 0 && ix[k] < r.length ? r[ix[k]] : "");
  return [ixOf(D.c, nrm(cell(loc))), ixOf(D.t, nrm(cell("TL Name"))), ixOf(D.a, nrm(cell("counsellor_name"))), ixOf(D.s, nrm(cell(src))), ixOf(D.d, ser2iso(cell(dcol))), f, String(cell("contact_id")), ixOf(D.x, nrm(cell("lead_status"))), ixOf(D.x, nrm(cell("lead_sub_status")))];
}
function monthDays(mon) {
  const now = new Date(Date.now() + 19800000); // IST
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  const out = [];
  for (let d = 1; d <= now.getUTCDate(); d++) out.push(new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10));
  return out;
}


// ---- build 27: native sales + overview counts ----
async function nativeSalesCached(env) {
  const ck = "natsales/v2";
  const hit = await cGet(ck);
  if (hit) { try { const o = JSON.parse(hit); if (Date.now() - (o.t || 0) < 60000) return o; } catch (e) {} }
  const rows = await readRange(env, LEAD_BOOK, "'Sales File'!A1:AZ4000");
  const shi = findHeader(rows, ["Office", "Agent", "Sale Date"]);
  const h = (rows[shi] || []).map((x) => String(x).trim());
  const ix = (n) => h.indexOf(n);
  const iOff = ix("Office"), iAg = ix("Agent"), iSale = ix("Sale Date");
  if (iOff < 0 && iAg < 0) throw new Error("sales file: header not found"); // build 114
  const sales = {}, salesA = {}, salesAN = {};
  const iso = (v) => { const n = Number(v); if (!isFinite(n) || !n) return ""; return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10); };
  for (let k = shi + 1; k < rows.length; k++) {
    const r = rows[k];
    if (!r || !r.length) continue;
    const sd = iSale >= 0 ? iso(r[iSale]) : "";
    if (sd && sd.slice(0, 7) !== "2026-12") continue;
    const off = String(iOff >= 0 ? r[iOff] || "" : "").trim();
    const ag = String(iAg >= 0 ? r[iAg] || "" : "").trim();
    if (!off) continue;
    sales[off] = (sales[off] || 0) + 1;
    const key = off + "|" + ag.toLowerCase();
    salesA[key] = (salesA[key] || 0) + 1;
    salesAN[key] = ag;
  }
  const o = { t: Date.now(), month: "2026-12", sales, salesA, salesAN, srcAt: new Date().toISOString() };
  await cPut(ck, JSON.stringify(o), 60);
  return o;
}
function mergeSales(text, sal) {
  if (!sal) return text;
  try {
    const p = JSON.parse(text);
    if (!p || !p.ok || !p.v) return text;
    p.v.sales = sal.sales;
    p.v.salesA = sal.salesA;
    p.v.salesAN = sal.salesAN;
    p.v.month = p.v.month || sal.month;
    p.v.srcAt = sal.srcAt;
    p.v.readAt = sal.srcAt; // build 28: the header shows when WE read the sheet, not the old worker
    p.v.stale = false;
    p.v.native = 1;
    return JSON.stringify(p);
  } catch (e) { return text; }
}
// Build 110: a native read that comes back empty must never replace numbers the
// upstream still has. 25 Dec: the Lead workbook stopped answering, the native
// read returned zero rows, and the merge stamped empty counts as fresh, so every
// leads number on the Hub went to 0.
function leadCounts(txt) {
  try {
    const p = JSON.parse(txt);
    const v = (p && p.v) || {};
    const n = Object.keys(v.n || {}).length, r = Object.keys(v.r || {}).length;
    return n + r;
  } catch (e) { return 0; }
}
// Build 111: numbers that are old must say so. If the payload's own srcAt is more
// than 10 minutes behind the clock, flag it stale so the page shows its STALE bar.
function markIfOld(txt) {
  try {
    const p = JSON.parse(txt);
    const v = (p && p.v) || {};
    const t = Date.parse(v.srcAt || v.readAt || 0);
    if (!t || (Date.now() - t) > 10 * 60 * 1000) {
      p.v.stale = true;
      p.v.staleAt = v.srcAt || v.readAt || null;
      return JSON.stringify(p);
    }
  } catch (e) {}
  return txt;
}
function markLeadStale(txt) {
  try {
    const p = JSON.parse(txt);
    if (!p || !p.v) return txt;
    p.v.stale = true;
    p.v.staleAt = p.v.srcAt || p.v.readAt || null;
    return JSON.stringify(p);
  } catch (e) { return txt; }
}
function mergeOverview(text, nat) {
  if (!nat) return text;
  try {
    const p = JSON.parse(text);
    if (!p || !p.ok || !p.v) return text;
    const n = {}, r = {};
    const dc = (nat.dict && nat.dict.c) || [];
    for (let i = 0; i < nat.nw.length; i++) { const c = dc[nat.nw[i][0]] || ""; if (c) n[c] = (n[c] || 0) + 1; }
    for (let i = 0; i < nat.rp.length; i++) { const c = dc[nat.rp[i][0]] || ""; if (c) r[c] = (r[c] || 0) + 1; }
    if (Object.keys(n).length === 0 && Object.keys(r).length === 0) return text; // build 110: keep the good upstream numbers
    p.v.n = n;
    p.v.r = r;
    if (nat.cc && Object.keys(nat.cc).length) p.v.cc = nat.cc; // build 115: centre cards
    p.v.srcAt = nat.srcAt;
    p.v.readAt = nat.srcAt; // build 28
    p.v.stale = false;
    p.v.native = 1;
    return JSON.stringify(p);
  } catch (e) { return text; }
}
// Build 131: the lead sheet read (2-3 s) sat on the request path of the Lead Report
// and the lead overview whenever its 60 s copy had lapsed. Serve the copy and refresh
// behind it. TTL stays 60 s - the copy is never older than the standard allows.
async function nativeLeadCachedSWR(env, wait) {
  const ck = "natlead/v3";
  const hit = await cGet(ck);
  if (hit) {
    try {
      const o = JSON.parse(hit);
      if (Date.now() - (o.t || 0) < 60000) return o;
      if (typeof wait === "function") {
        wait((async () => {
          try {
            const v = await nativeLeadPayload(env);
            const o2 = { t: Date.now(), nw: v.nw, rp: v.rp, dict: v.dict, cc: v.cc, srcAt: v.srcAt, month: v.month };
            await cPut(ck, JSON.stringify(o2), 60);
          } catch (e) {}
        })());
      }
      return o;
    } catch (e) {}
  }
  return await nativeLeadCached(env);
}
async function nativeLeadCached(env) {
  const ck = "natlead/v3";
  const hit = await cGet(ck);
  if (hit) {
    try { const o = JSON.parse(hit); if (Date.now() - (o.t || 0) < 60000) return o; } catch (e) {}
  }
  const v = await nativeLeadPayload(env);
  const o = { t: Date.now(), nw: v.nw, rp: v.rp, dict: v.dict, cc: v.cc, srcAt: v.srcAt, month: v.month };
  await cPut(ck, JSON.stringify(o), 60);
  return o;
}
// Build 117: the lead overview built from the lead sheet alone, so it never waits on
// (or depends on) the old upstream worker. Shape copied field-for-field from the
// upstream payload the app already reads: month, months, n, r, centres, srcAt, readAt,
// stale, cc, native.
async function nativeOverviewPayload(env) {
  const nat = await nativeLeadCached(env);
  const dc = (nat.dict && nat.dict.c) || [];
  const n = {}, r = {};
  for (let i = 0; i < (nat.nw || []).length; i++) { const c = dc[nat.nw[i][0]] || ""; if (c) n[c] = (n[c] || 0) + 1; }
  for (let i = 0; i < (nat.rp || []).length; i++) { const c = dc[nat.rp[i][0]] || ""; if (c) r[c] = (r[c] || 0) + 1; }
  let total = 0;
  for (const k in n) total += n[k];
  for (const k in r) total += r[k];
  if (!total) throw new Error("overview: native lead read returned no rows");
  let newest = "";
  const dates = (nat.dict && nat.dict.d) || [];
  for (let i = 0; i < dates.length; i++) { const d = String(dates[i] || ""); if (d > newest) newest = d; }
  const end = newest ? newest.slice(0, 7) : new Date(Date.now() + 19800000).toISOString().slice(0, 7);
  const months = [];
  { let y = +end.slice(0, 4), m = +end.slice(5, 7);
    for (let i = 3; i >= 0; i--) { let mm = m - i, yy = y; while (mm <= 0) { mm += 12; yy -= 1; } months.push(yy + "-" + (mm < 10 ? "0" + mm : String(mm))); } }
  const now = new Date().toISOString();
  return JSON.stringify({ ok: true, v: { month: end, months: months, n: n, r: r, centres: dc.slice(), srcAt: nat.srcAt || now, readAt: nat.srcAt || now, stale: false, cc: nat.cc || {}, native: 1 } });
}
async function nativeOverviewCached(env) {
  const ck = "natlov/v1";
  const hit = await cGet(ck);
  if (hit) { try { const o = JSON.parse(hit); if (Date.now() - (o.t || 0) < 60000 && o.text) return o.text; } catch (e) {} }
  const txt = await nativeOverviewPayload(env);
  await cPut(ck, JSON.stringify({ t: Date.now(), text: txt }), 60);
  return txt;
}
function mergeLead(text, nat) {
  if (!nat) return text;
  try {
    const p = JSON.parse(text);
    if (!p || !p.ok || !p.v) return text;
    if ((!nat.nw || !nat.nw.length) && (!nat.rp || !nat.rp.length)) return text; // build 110: empty native read, keep upstream
    p.v.nw = nat.nw;
    p.v.rp = nat.rp;
    p.v.dict = Object.assign({}, p.v.dict || {}, nat.dict || {});
    p.v.srcAt = nat.srcAt;
    p.v.readAt = nat.srcAt; // build 28
    p.v.native = 1;
    return JSON.stringify(p);
  } catch (e) { return text; }
}
async function nativeLeadPayload(env) {
  const res = await Promise.all([
    readRange(env, LEAD_BOOK, "' New lead'!A1:AZ8000"),
    readRange(env, LEAD_BOOK, "'Repeat Lead'!A1:AZ8000"),
  ]);
  const ng = res[0], rg = res[1];
  const nhi = findHeader(ng), rhi = findHeader(rg);
  const nh = hdrIx(ng[nhi] || {}), rh = hdrIx(rg[rhi] || {});
  const nrows = ng.slice(nhi + 1), rrows = rg.slice(rhi + 1);
  const col = (h, rows, name) => { const i = h[name]; return rows.map((r) => (i >= 0 && i < r.length ? r[i] : "")); };
  const D = {};
  D.c = firstSeen(col(nh, nrows, "lead_location").concat(col(rh, rrows, "pool_lead_location")));
  // Build 114: 25 Dec the ' New lead' tab returned 5,525 rows of "#N/A (Did not find value
  // '' in VLOOKUP evaluation.)" with no location column. Junk rows must never replace the
  // last good copy, so a payload with no centres is treated as a failed read.
  if (!D.c.length) throw new Error("lead sheet: no location column / empty rows");
  D.t = firstSeen(col(nh, nrows, "TL Name").concat(col(rh, rrows, "TL Name")));
  D.a = firstSeen(col(nh, nrows, "counsellor_name").concat(col(rh, rrows, "counsellor_name")));
  // Build 28: the old worker also lists four roster agents who have no Dec lead row.
  // They come last, in this order (old payload ends ...Sonal Jaiswal, Dinesh Bhosale,
  // Sayali Kadam, Vedant Rokade, Sundaram Mishra, Rohit Gaikwad). The Team List tab
  // is not the source: it holds 445 names, 294 of which the old list does not carry.
  {
    const extra = ["Sayali Kadam", "Vedant Rokade", "Sundaram Mishra", "Rohit Gaikwad"];
    const seen = new Set(D.a);
    for (let i = 0; i < extra.length; i++) if (!seen.has(extra[i])) { seen.add(extra[i]); D.a.push(extra[i]); }
  }
  D.s = firstSeenS(col(nh, nrows, "lead_utm_source").concat(col(rh, rrows, "repeat_lead_utm_source")));
  D.x = LEAD_STATUS.slice();
  // Build 26: the old worker lists the dates in first-seen row order, not 1..N.
  const dAll = [];
  const pushDate = (rows, h, dcol) => { const i = h[dcol]; for (let k = 0; k < rows.length; k++) { const r = rows[k]; const iso = i >= 0 && i < r.length ? ser2iso(r[i]) : ""; if (iso) dAll.push(iso); } };
  pushDate(nrows, nh, "lead_created_date");
  pushDate(rrows, rh, "repeat_lead_created_date");
  D.d = firstSeen(dAll);
  // Build 28: the old list ends with today even before any row carries today's
  // date (21 Dec: 20 dates from rows, 21 in the payload).
  {
    const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    if (D.d.indexOf(today) < 0) D.d.push(today);
  }
  const build = (rows, h, loc, src, dcol, botcol, botval) => {
    const out = [];
    const pi = h.product, bi = h[botcol];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const pv = pi >= 0 && pi < r.length ? String(r[pi]).trim() : "";
      if (pi >= 0 && pv !== "RETAIL") continue;
      const isBot = bi >= 0 && bi < r.length && String(r[bi]) === botval;
      out.push(leadRow(r, h, D, loc, src, dcol, isBot));
    }
    return out;
  };
  const nw = build(nrows, nh, "lead_location", "lead_utm_source", "lead_created_date", "utm_medium", "Chat360");
  const rp = build(rrows, rh, "pool_lead_location", "repeat_lead_utm_source", "repeat_lead_created_date", "repeat_lead_utm_source", "AI VoiceBot");
  // Build 115: per-centre card counts from the same rows (month totals), so the Hub's
  // centre cards can show touched / workable / non-workable / not pitched / converted
  // without a second sheet read. __unknown counts rows whose location matched nothing.
  const cc = {};
  const addRow = (row, kind) => {
    const ci = row[0];
    if (ci < 0) { cc.__unknown = (cc.__unknown || 0) + 1; return; }
    const c = D.c[ci];
    if (!c) { cc.__unknown = (cc.__unknown || 0) + 1; return; }
    const e = cc[c] || (cc[c] = { n: 0, r: 0, t: 0, w: 0, nw: 0, np: 0, cv: 0 });
    if (kind === "n") e.n++; else e.r++;
    const f = row[5] || 0;
    if (f & 1) e.t++;
    if (f & 2) e.w++;
    if (f & 4) e.nw++;
    if (f & 8) e.np++;
    if (f & 16) e.cv++;
  };
  for (let i = 0; i < nw.length; i++) addRow(nw[i], "n");
  for (let i = 0; i < rp.length; i++) addRow(rp[i], "r");
  return { dict: D, nw, rp, cc, month: "2026-12", readAt: new Date().toISOString(), srcAt: new Date().toISOString(), native: 1, counts: { nw: nw.length, rp: rp.length, tabN: nrows.length, tabR: rrows.length } };
}


// ---- build 32: native Sales Report (getSalesReportData) ----
// Same 'Sales Report' tab of the Dashboard workbook. The old payload is a set of
// aggregates over every row of that tab plus a month slice; this rebuilds them.
const DASH_SALES = "'Sales Report'!A1:T40000";
function monY2(d) { return MON3[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
function dMonY(d) { return d.getUTCDate() + "-" + MON3[d.getUTCMonth()] + "-" + d.getUTCFullYear(); }
function bump(map, k, rev) { const e = map[k] || (map[k] = { n: 0, r: 0 }); e.n++; e.r += rev; }
function rankOf(map) {
  const arr = Object.keys(map).map((k) => ({ k: k, n: map[k].n, r: map[k].r }));
  arr.sort((a, b) => (b.n - a.n) || (b.r - a.r));
  return arr.map((x) => [x.k, x.n, Math.round(x.r)]);
}
function rankCounts(ranked) { return ranked.map((x) => [x[0], x[1]]); }
async function nativeSalesReport(env) {
  const rows = await readRange(env, SHEET_DASH, DASH_SALES);
  const h = (rows[0] || []).map((x) => String(x).trim());
  const ix = (n) => h.indexOf(n);
  const iSale = ix("Sale Date"), iMonth = ix("Month"), iAgent = ix("Agent"), iProd = ix("Product Name");
  const iRev = ix("Total Revenue Received"), iTax = ix("Taxable Revenue Received"), iGst = ix("GST @ 18%");
  const iSrc = ix("Source"), iPay = ix("Mode of Payment"), iLead = ix("Leader"), iOff = ix("Office");
  const cell = (r, i) => (i >= 0 && i < r.length ? r[i] : "");
  const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  let sourceRows = 0;
  const years = {}, dates = {}, offices = {}, leaders = {}, agents = {};
  const agentOffice = {}, tlOffice = {};
  const allMonths = {}, trendAgg = {};
  const monthRows = [];
  const monthSet = {};
  for (let k = 1; k < rows.length; k++) {
    const r = rows[k];
    if (!r || !r.length) continue;
    const sd = serDate(cell(r, iSale));
    if (!sd) continue;
    // Build 34: the old count skips rows that carry a date but no agent and no money.
    if (!String(cell(r, iAgent) || "").trim() && !num(cell(r, iRev))) continue;
    sourceRows++;
    const m = monY2(sd);
    const off = String(cell(r, iOff) || "").trim();
    const ag = String(cell(r, iAgent) || "").trim();
    const ld = String(cell(r, iLead) || "").trim();
    const rev = num(cell(r, iRev));
    years[sd.getUTCFullYear()] = 1;
    allMonths[m] = 1;
    monthRows.push({ m: m, sd: sd, off: off, ag: ag, ld: ld, prod: String(cell(r, iProd) || "").trim(), src: String(cell(r, iSrc) || "").trim(), pay: String(cell(r, iPay) || "").trim(), rev: rev, tax: num(cell(r, iTax)), gst: num(cell(r, iGst)) });
  }
  if (!monthRows.length) throw new Error("sales: no dated rows");
  // selected month = the latest month that has rows
  let sel = "";
  for (let i = 0; i < monthRows.length; i++) if (monthRows[i].m > sel && monthRows[i].m.length) { if (!sel || monthRows[i].sd > monthRows.find((x) => x.m === sel).sd) sel = monthRows[i].m; }
  sel = monthRows.reduce((a, b) => (b.sd > a.sd ? b : a)).m;
  const selYear = Number(sel.split(" ")[1]);
  const selRows = monthRows.filter((x) => x.m === sel);
  const offA = {}, prodA = {}, leadA = {}, agentA = {}, srcA = {}, payA = {};
  const identityCounts = {};
  let rev = 0, tax = 0, gst = 0;
  for (let i = 0; i < selRows.length; i++) {
    const x = selRows[i];
    rev += x.rev; tax += x.tax; gst += x.gst;
    if (x.off) bump(offA, x.off, x.rev);
    if (x.prod) bump(prodA, x.prod, x.rev);
    if (x.ld) bump(leadA, x.ld, x.rev);
    if (x.ag) bump(agentA, x.ag, x.rev);
    if (x.src) bump(srcA, x.src, x.rev);
    if (x.pay) bump(payA, x.pay, x.rev);
    // Build 33: these four lists describe the selected month only (the old
    // payload's office/leader/agent lists and both maps are Dec-2026 slices).
    if (x.off) offices[x.off] = 1;
    if (x.ld) leaders[x.ld] = 1;
    if (x.ag && x.off && !agentOffice[x.ag]) agentOffice[x.ag] = x.off;
    if (x.ld && x.off && !tlOffice[x.ld]) tlOffice[x.ld] = x.off;
    const key = String(x.ag || "").toLowerCase() + "|" + String(x.off || "").toLowerCase();
    identityCounts[key] = (identityCounts[key] || 0) + 1;
    dates[dMonY(x.sd)] = 1;
    if (x.ag) agents[x.ag] = 1;
  }
  for (let i = 0; i < monthRows.length; i++) if (monthRows[i].m === sel) continue;
  for (let i = 0; i < monthRows.length; i++) { const x = monthRows[i]; if (x.sd.getUTCFullYear() === selYear) trendAgg[x.m] = (trendAgg[x.m] || 0) + x.rev; }
  const trendMonths = MON3.map((mm) => mm + " " + selYear);
  const trend = trendMonths.map((mm) => Math.round(trendAgg[mm] || 0));
  const yKeys = Object.keys(years).map(Number).sort((a, b) => a - b);
  const months = [];
  for (let y = yKeys[0]; y <= selYear; y++) {
    for (let mo = 0; mo < 12; mo++) {
      const lab = MON3[mo] + " " + y;
      months.push(lab);
      if (lab === sel) { mo = 12; y = selYear + 1; }
    }
  }
  // Build 34: the agent and source boards stop at the top 12, like the old payload.
  const top = (a) => a.slice(0, 12);
  const ranked = [rankOf(offA), rankOf(prodA), rankOf(leadA), top(rankOf(agentA)), top(rankOf(srcA)), rankOf(payA)];
  return JSON.stringify({
    ok: true,
    v: {
      tlOffice: tlOffice,
      agentOffice: agentOffice,
      identityCounts: identityCounts,
      year: String(selYear),
      date: "",
      years: yKeys.map(String),
      dates: Object.keys(dates).sort(),
      countRanks: ranked.map(rankCounts),
      monthCounts: [[sel, selRows.length]],
      readAt: new Date().toISOString(),
      month: sel,
      monthsSel: null,
      monthBreakup: null,
      office: "",
      leader: "",
      agent: "",
      months: months,
      offices: Object.keys(offices).sort(),
      leaders: Object.keys(leaders).sort(),
      agents: Object.keys(agents).sort(),
      totals: [Math.round(rev), Math.round(tax), Math.round(gst), selRows.length],
      ranks: ranked,
      trendMonths: trendMonths,
      trend: trend,
      sourceRows: sourceRows,
      srcAt: new Date().toISOString(),
      stale: false,
    },
  });
}
async function nativeSalesCached2(env) {
  const ck = "natsalesrep/v1";
  const hit = await cGet(ck);
  if (hit) { try { const o = JSON.parse(hit); if (Date.now() - (o.t || 0) < 60000) return o.text; } catch (e) {} }
  const text = await nativeSalesReport(env);
  await cPut(ck, JSON.stringify({ t: Date.now(), text: text }), 60);
  return text;
}


// ---- build 35: peek at the old sales ledger blob ----
async function gunzipText(z) {
  const bin = atob(z);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return await new Response(stream).text();
}


// ---- build 37: native ledger aggregates ----
async function nativeLedgerAgg(env, onlyTl) {
  const rows = await readRange(env, SHEET_DASH, "'Sales Report'!A1:T40000");
  const h = (rows[0] || []).map((x) => String(x).trim());
  const iSale = h.indexOf("Sale Date"), iOff = h.indexOf("Office"), iLead = h.indexOf("Lead Number"), iMonthC = h.indexOf("Month");
  const iAgent = h.indexOf("Agent"), iTl = h.indexOf("Leader");
  const byCenter = {}, byTl = {}, byMonth = {}, byCT = {}, byAgent = {}, byAgentNm = {};
  let rowsN = 0;
  let n = 0;
  const seen = {};
  for (let k = 1; k < rows.length; k++) {
    const r = rows[k];
    if (!r || !r.length) continue;
    const sd = serDate(iSale >= 0 && iSale < r.length ? r[iSale] : "");
    if (!sd) continue;
    let off = String((iOff >= 0 && iOff < r.length ? r[iOff] : "") || "").trim();
    if (!off) continue;
    // Build 39: office aliases the old aggregate uses, and the month label comes from
    // the sheet's own "Month" column (a row dated 31 Dec can belong to Jan).
    if (off === "Airoli") off = "Navi Mumbai";
    const md = serDate(iMonthC >= 0 && iMonthC < r.length ? r[iMonthC] : "");
    const m = monY2(md || sd);
    const row = byCenter[m] || (byCenter[m] = {});
    row[off] = (row[off] || 0) + 1;
    const tl = String((iTl >= 0 && iTl < r.length ? r[iTl] : "") || "").trim();
    /* build 202: a TL login gets its own aggregate, built from its own rows only */
    if (onlyTl && tl.toLowerCase() !== onlyTl) continue;
    const ag = String((iAgent >= 0 && iAgent < r.length ? r[iAgent] : "") || "").trim();
    if (tl) { const t2 = byTl[m] || (byTl[m] = {}); t2[tl] = (t2[tl] || 0) + 1; }
    byMonth[m] = (byMonth[m] || 0) + 1;
    if (tl && ag) { const c2 = byCT[m] || (byCT[m] = {}); const kk2 = ag + "|" + tl; c2[kk2] = (c2[kk2] || 0) + 1; }
    if (ag) { const a2 = byAgent[m] || (byAgent[m] = {}); a2[ag] = (a2[ag] || 0) + 1; byAgentNm[ag] = ag; }
    rowsN++;
    n++;
  }
  return JSON.stringify({ ok: true, v: { byCenter: byCenter, byTl: byTl, byMonth: byMonth, byCT: byCT, byAgent: byAgent, byAgentNm: byAgentNm, rows: rowsN, readAt: new Date().toISOString(), srcAt: new Date().toISOString(), stale: false } });
}


// ---- build 45: rebuild the ledger rows and diff them against the old blob ----
function fmtMoney(v) {
  if (v === "" || v === null || v === undefined) return "";
  const n = Number(v);
  if (!isFinite(n)) return String(v == null ? "" : v);
  const neg = n < 0;
  const s = Math.abs(n).toFixed(2);
  const parts = s.split(".");
  let ip = parts[0];
  let out = "";
  while (ip.length > 3) { out = "," + ip.slice(-3) + out; ip = ip.slice(0, -3); }
  out = ip + out + "." + parts[1];
  return (neg ? "-" : "") + out;
}
function ledDate(d) { return d.getUTCDate() + "-" + MON3[d.getUTCMonth()] + "-" + d.getUTCFullYear(); }
async function ledgerRows(env, onlyTl) {
  const rows = await readRange(env, SHEET_DASH, "'Sales Report'!A1:T40000");
  const h = (rows[0] || []).map((x) => String(x).trim());
  const ix = (n) => h.indexOf(n);
  const iSale = ix("Sale Date"), iMonth = ix("Month"), iAgent = ix("Agent"), iProd = ix("Product Name");
  const iRev = ix("Total Revenue Received"), iTax = ix("Taxable Revenue Received"), iGst = ix("GST @ 18%");
  const iSrc = ix("Source"), iPay = ix("Mode of Payment"), iLead = ix("Leader"), iOff = ix("Office");
  const cell = (r, i) => (i >= 0 && i < r.length ? r[i] : "");
  // Build 47: the old blob stringifies a missing cell, so an absent Source becomes
  // the text "undefined" and must be reproduced as such.
  const cellS = (r, i) => (i >= 0 && i < r.length ? String(r[i] == null ? "" : r[i]) : "undefined");
  const out = [];
  const seenRow = {};
  for (let k = 1; k < rows.length; k++) {
    const r = rows[k];
    if (!r || !r.length) continue;
    const sd = serDate(cell(r, iSale));
    if (!sd) continue;
    // Build 145: the Sales Report page counts a row only when it carries an agent or
    // money (nativeSalesReport, build 34). The ledger counted every dated row, so in
    // Dec-2026 it ran 3 ahead of the page (201 vs 198) and the Overview KPI - which
    // reads the ledger - disagreed with the Sales Report page. Same rule here.
    const _num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
    if (!String(cell(r, iAgent) || "").trim() && !_num(cell(r, iRev))) continue;
    /* build 203: a TL login's ledger holds only that TL's rows, so every sales figure the
       page derives from it (KPI strip, today's tiles, per-agent) is that TL's own. */
    if (onlyTl && String(cell(r, iLead) || "").trim().toLowerCase() !== onlyTl) continue;
    const off = String(cell(r, iOff) || "").trim();
    if (!off) continue;
    const md = serDate(cell(r, iMonth));
    // Build 46: the old blob keeps the cell text as written (trailing spaces and all)
    // and leaves an empty money cell empty instead of "0.00".
    // Build 48: an empty Source cell reads as the text "undefined" in the old blob.
    let src = cellS(r, iSrc);
    if (src === "") src = "undefined";
    const money = (i) => (i >= 0 && i < r.length ? fmtMoney(r[i]) : "undefined");
    out.push([ledDate(sd), monY2(md || sd), cellS(r, iAgent), cellS(r, iProd), money(iRev), money(iTax), money(iGst), cellS(r, iPay), src, cellS(r, iLead), off].join("|"));
  }
  return out;
}


// ---- build 50: encode the ledger columnar payload ----
const LED_COLS = ["0", "1", "3", "6", "7", "8", "9", "12", "15", "17", "18"];
async function gzipB64(text) {
  const cs = new CompressionStream("gzip");
  const stream = new Blob([text]).stream().pipeThrough(cs);
  const buf = await new Response(stream).arrayBuffer();
  const bytes = new Uint8Array(buf);
  let s2 = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    s2 += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(s2);
}
// ---- build 161: Tenure Wise page (native) ----
// Source: the "Tenure Wise" tab of the dashboard spreadsheet + the Sales Report ledger.
// Sales count always comes from the ledger (agent + month + centre, name normalised), never
// from the tab's own COUNTIFS, so every month's total equals the ledger.
const SHEET_TENURE_ID = "1AL1oQ4J3j9kJqje7LvNkAcnhJHftOZVqEuNvR5-7phE";
const TEN_RANGE = "'Tenure Wise'!A1:H2000";
function tCe(v) { const x = String(v || "").trim(); return x.toLowerCase() === "airoli" ? "Navi Mumbai" : x; }
function tNorm(v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
function tBand(v) {
  const s = String(v || "").toLowerCase().replace(/\s+/g, "");
  if (!s || s.indexOf("#n/a") >= 0) return "Unknown";
  if (/^0/.test(s)) return "0-3";
  if (/^[34]/.test(s)) return "4-6";
  if (/^6/.test(s)) return "6+";
  return "Unknown";
}
function monKey2(v) {
  const m = /^([A-Za-z]{3})[a-z]*[-\s]+(\d{4})$/.exec(String(v || "").trim());
  if (!m) return "";
  const i = MON3.indexOf(m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase());
  if (i < 0) return "";
  return m[2] + "-" + ("0" + (i + 1)).slice(-2);
}
async function nativeTenureWise(env) {
  const srcAt = new Date().toISOString();
  // build 165: also read the roster (dashboard Data sheet) so the page can show a TILL DATE block
  // by the roster's own Tenure column, separate from the month-wise tenure tab.
  const both = await Promise.all([readRange(env, SHEET_TENURE_ID, TEN_RANGE), ledgerRows(env), readRange(env, SHEET_DASH, "'Data'!A1:BA500").catch(function () { return []; })]);
  const tab = both[0] || [], led = both[1] || [];
  const L = {}, LM = {}, CELAB = {};
  for (let i = 0; i < led.length; i++) {
    const p = String(led[i]).split("|");
    const mk = monKey2(p[1]);
    if (!mk) continue;
    LM[mk] = (LM[mk] || 0) + 1;
    const cek = tNorm(tCe(p[10]));
    CELAB[cek] = tCe(p[10]);
    const k = mk + "|" + cek + "|" + tNorm(p[2]);
    L[k] = (L[k] || 0) + 1;
  }
  const rows = [], seen = {};
  for (let i = 1; i < tab.length; i++) {
    const r = tab[i] || [];
    const mk = monKey2(monY(r[0]));
    if (!mk) continue;
    const ce = tCe(r[2]), ag = String(r[3] || "").trim(), tl = String(r[4] || "").trim();
    const k = mk + "|" + tNorm(ce) + "|" + tNorm(ag);
    seen[k] = 1;
    rows.push([mk, ce, ag, tl, tBand(r[5]), String(r[6] || "").trim(), L[k] || 0, Number(r[7] || 0) || 0]);
  }
  const extra = {};
  Object.keys(L).forEach(function (k) {
    if (seen[k]) return;
    const kp = k.split("|");
    const ek = kp[0] + "|" + kp[1];
    extra[ek] = extra[ek] || { agents: 0, sales: 0 };
    extra[ek].agents++; extra[ek].sales += L[k];
  });
  const extraRows = Object.keys(extra).sort().map(function (ek) {
    const kp = ek.split("|");
    return [kp[0], (CELAB[kp[1]] || kp[1]), "", "", "Not listed", "", extra[ek].sales, 0, extra[ek].agents];
  });
  const rosRows = both[2] || [];
  const rosHdr = rosRows[0] || [];
  const rix = {};
  for (let i = 0; i < rosHdr.length; i++) rix[String(rosHdr[i] === undefined || rosHdr[i] === null ? "" : rosHdr[i]).trim()] = i;
  const riC = rix["Center Name"], riA = rix["Agent Name"], riS = rix["Status"], riT = rix["Tenure"], riTL = rix["TL Names"];
  const roster = [];
  if (riA !== undefined) {
    for (let r = 1; r < rosRows.length; r++) {
      const row = rosRows[r] || [];
      const ag = String(row[riA] === undefined || row[riA] === null ? "" : row[riA]).trim();
      if (!ag) continue;
      roster.push([
        ag,
        tCe(row[riC]),
        String(row[riS] === undefined || row[riS] === null ? "" : row[riS]).trim(),
        afBucket(row[riT]),
        String(row[riTL] === undefined || row[riTL] === null ? "" : row[riTL]).trim(),
      ]);
    }
  }
  return JSON.stringify({ ok: true, v: { at: srcAt, cols: ["month", "centre", "agent", "tl", "band", "status", "sales", "sheetCount"], rows: rows, extra: extraRows, monthTotals: LM, roster: roster } });
}

async function nativeSalesLedger(env, onlyTl) {
  const rows = await ledgerRows(env, onlyTl);
  const c = {};
  for (let ci = 0; ci < LED_COLS.length; ci++) {
    const vals = [];
    const idx = [];
    const pos = {};
    for (let r = 0; r < rows.length; r++) {
      const parts = rows[r].split("|");
      const v = parts[ci];
      if (!(v in pos)) { pos[v] = vals.length; vals.push(v); }
      idx.push(pos[v]);
    }
    c[LED_COLS[ci]] = { d: vals, i: idx };
  }
  const text = JSON.stringify({ n: rows.length, c: c });
  const z = await gzipB64(text);
  return JSON.stringify({ ok: true, v: { n: rows.length, z: z, readAt: new Date().toISOString(), srcAt: new Date().toISOString(), stale: false } });
}

async function saTokenScope(env, scope) {
  let sa = null;
  try { sa = JSON.parse(env.SA_JSON || "{}"); } catch (e) {}
  if (!sa || !sa.private_key || !sa.client_email) throw new Error("SA_JSON missing");
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlStr(JSON.stringify({
    iss: sa.client_email,
    scope: scope,
    aud: sa.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(header + "." + claim));
  const jwt = header + "." + claim + "." + b64url(new Uint8Array(sig));
  const res = await gfetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + encodeURIComponent(jwt),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error("token: " + JSON.stringify(j).slice(0, 200));
  return j.access_token;
}

async function prosBuildOne(env, centre) {
      const map = {
        "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", "Prospect List -Dec", "Committed Number - Dec", "More Expected Convert-Dec"],
        "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", "Prospect List-Dec", "Committed Number-Dec", "More Expected Convert-Dec"],
        "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", "Prospect List-Dec", "Committed Number- Dec", "More Expected Convert -Dec"],
        "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", "Prospect List-Dec", "Committed Number -Dec", "More Expected Convert -Dec"]
      };
      const spec = map[centre];
      const tok = await accessToken(env);
      /* build 267b (31 Dec): the spreadsheet-title call was one more Sheets read per centre, four per
         page load, purely cosmetic - the centre name is already known. Dropped to stay under the
         60 reads/minute/user quota. */
      const title = centre;
      const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const ser2iso = function(v) {
        if (typeof v === "number" && v > 20000 && v < 80000) { const ms = Math.round((v - 25569) * 86400000); if (isFinite(ms)) return new Date(ms).toISOString().slice(0, 10); }
        return String(v === undefined || v === null ? "" : v).trim().slice(0, 10);
      };
      const ser2dmy = function(v) {
        if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); const dd = ("0" + d.getUTCDate()).slice(-2); return dd + "/" + MON3[d.getUTCMonth()] + "/" + d.getUTCFullYear(); }
        return String(v === undefined || v === null ? "" : v).trim();
      };
      const S = function(v) { return String(v === undefined || v === null ? "" : v).trim(); };
      const N = function(v) { if (typeof v === "number") return v; const n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
      const prow = await readRange(env, spec[0], "'" + spec[1] + "'!A1:M400");
      const chead = (prow[0] || []).map(function(x) { return S(x).toLowerCase(); });
      const pidx = function(name) { return chead.indexOf(name.toLowerCase()); };
      const pRm = pidx("Counsellor Name"), pCl = pidx("Client Name"), pPr = pidx("Product"), pTl = pidx("TL Name"), pSt = pidx("Lead Status"), pEx = pidx("Expected Payment Date"), pCr = pidx("Call Recording Available on EC"), pCd = pidx("Prospect Created On");
      /* build 316d: prospect columns header ke naam se aate hain, position se nahi. Koi expected
         header na mile to error log me saaf likho: kaunsa header, kaunsi sheet, kaunsa centre. */
      try {
        const missH = [];
        [["Counsellor Name", pRm], ["Client Name", pCl], ["Product", pPr], ["TL Name", pTl], ["Lead Status", pSt], ["Expected Payment Date", pEx]].forEach(function (x) { if (x[1] < 0) missH.push(x[0]); });
        if (missH.length) { try { await errPush(env, { t: new Date().toISOString(), fn: "prosBuildOne", centre: centre, sheet: spec[1], missing: missH }); } catch (e) {} }
      } catch (e) {}
      const prospects = [], plist = [];
      const pbody = prow.slice(1);
      for (let i = 0; i < pbody.length; i++) {
        const r = pbody[i] || [];
        const g = function(k) { if (k < 0) return ""; return S(r[k]); };
        const st = g(pSt);
        if (!st) continue;
        const exIso = ser2iso(pEx < 0 ? "" : r[pEx]);
        const cr = g(pCr);
        prospects.push([g(pTl), g(pRm), g(pPr), st, exIso, cr, 1]);
        plist.push([g(pRm), g(pCl), g(pPr), ser2dmy(pEx < 0 ? "" : r[pEx]), g(pTl), st, ser2dmy(pCd < 0 ? "" : r[pCd]), cr]);
      }
      const crows = await readRange(env, spec[0], "'" + spec[2] + "'!A1:X300");
      const head3 = (crows[2] || []).map(function(x) { return S(x); });
      const head2src = crows[1] || [];
      let merges = [];
      try {
        const mtok = await accessToken(env);
        const mres = await gfetch("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spec[0]) + "?fields=sheets(properties(title),merges)", { headers: { authorization: "Bearer " + mtok } });
        const mj = await mres.json();
        const sh = ((mj && mj.sheets) || []).filter(function(x) { return x && x.properties && x.properties.title === spec[2]; })[0];
        merges = (sh && sh.merges) || [];
      } catch (e) { merges = []; }
      const row2 = [];
      for (let i = 0; i < merges.length; i++) {
        const m = merges[i];
        if (m.startRowIndex <= 1 && m.endRowIndex > 1) row2.push(m);
      }
      const head2 = [];
      let ci = 0;
      const width = Math.max(head2src.length, 24);
      while (ci < width) {
        let m2 = null;
        for (let i = 0; i < row2.length; i++) { if (row2[i].startColumnIndex === ci) { m2 = row2[i]; break; } }
        if (m2) {
          const n = m2.endColumnIndex - m2.startColumnIndex;
          head2.push({ t: S(head2src[ci]), n: n });
          ci = m2.endColumnIndex;
        } else {
          head2.push({ t: S(head2src[ci]), n: 1 });
          ci++;
        }
      }
      const tokB = await accessToken(env);
      const burl = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spec[0]) + "?ranges=" + encodeURIComponent("'" + spec[2] + "'!A3:J300") + "&includeGridData=true&fields=sheets(data(rowData(values(userEnteredFormat(backgroundColor)))))";
      const bres = await gfetch(burl, { headers: { authorization: "Bearer " + tokB } });
      const bj = await bres.json();
      const bdata = ((((bj.sheets || [])[0] || {}).data) || [])[0] || {};
      const brow = bdata.rowData || [];
      const hx = function(x) { const v = Math.round((x || 0) * 255); const s = v.toString(16); return s.length === 1 ? "0" + s : s; };
      const badgeAt = function(ri, ci) {
        const rd = brow[ri] || {};
        const vals = rd.values || [];
        const cell = vals[ci] || {};
        const c = ((cell.userEnteredFormat || {}).backgroundColor) || null;
        if (!c) return "";
        const h = "#" + hx(c.red) + hx(c.green) + hx(c.blue);
        if (h === "#ffffff" || h === "#1c4587") return "";
        return h;
      };
      const grid = [];
      const committedPeople = [];
      let tl = "";
      const tot = { committed: 0, mtd: 0, call: 0, onb: 0, pros: 0, dc: 0 };
      for (let i = 3; i < crows.length; i++) {
        const r = crows[i] || [];
        if (!r.length) { const blanks = []; for (let z = 0; z < 24; z++) blanks.push(""); grid.push({ k: "r", c: blanks, b: ["", "", "", ""] }); continue; }
        const c0 = S(r[0]), c2 = S(r[2]);
        if (/^total$/i.test(c2) || /grand total/i.test(c2)) {
          const cells = [];
          for (let k = 0; k < 24; k++) { const v = r[k]; cells.push(v === undefined || v === null ? "" : String(v)); }
          grid.push({ k: "T", c: cells, b: [badgeAt(i - 3, 2), badgeAt(i - 3, 6), badgeAt(i - 3, 9), ""] });
          continue;
        }
        if (c0) tl = c0;
        const isTlGrid = /open pool/i.test(c0) || /open pool/i.test(c2) || (S(r[1]) === "" && c2 !== "");
        const isTl = c0 !== "" && c0 === c2;
        const cells = [];
        for (let k = 0; k < 24; k++) {
          const v = r[k];
          if (k >= 12 && k <= 15) { const n = N(v); cells.push(String(Math.round(n * 100)) + "%"); }
          else cells.push(v === undefined || v === null ? "" : String(v));
        }
        grid.push({ k: isTlGrid ? "L" : "r", c: cells, b: [badgeAt(i - 3, 2), badgeAt(i - 3, 6), badgeAt(i - 3, 9), ""] });
        if (c2 && !/open pool/i.test(c2)) committedPeople.push({ name: c2, tl: tl, isTl: isTl, committed: N(r[5]), mtd: N(r[6]), call: N(r[7]), onb: N(r[8]), pros: N(r[9]), dc: N(r[10]) });
        if (!isTl) { tot.committed += N(r[5]); tot.mtd += N(r[6]); tot.call += N(r[7]); tot.onb += N(r[8]); tot.pros += N(r[9]); tot.dc += N(r[10]); }
      }
      const mrows = await readRange(env, spec[0], "'" + spec[3] + "'!A1:M200");
      const morePeople = [];
      const mt = { committed: 0, mtd: 0, more: 0, end: 0, ach: 0 };
      let tl2 = "";
      for (let i = 3; i < mrows.length; i++) {
        const r = mrows[i] || [];
        const c0 = S(r[0]), c2 = S(r[2]);
        if (!c2) continue;
        if (/^total$/i.test(c2) || /grand total/i.test(c2) || /open pool/i.test(c2)) continue;
        if (c0) tl2 = c0;
        const isTl = c0 !== "" && c0 === c2;
        morePeople.push({ name: c2, tl: tl2, isTl: isTl, committed: N(r[3]), mtd: N(r[4]), more: N(r[5]), end: N(r[6]), ach: N(r[7]) });
        if (!isTl) { mt.committed += N(r[3]); mt.mtd += N(r[4]); mt.more += N(r[5]); mt.end += N(r[6]); mt.ach += N(r[7]); }
      }
      const now = new Date();
      const nowIst = new Date(Date.now() + 19800000).toISOString().slice(0, 16).replace("T", " ");
      const src = {
        title: title,
        tabs: { prospect: spec[1], committed: spec[2], more: spec[3], dc: "DC Report ", dcAgent: null },
        prospects: prospects,
        prospectRows: prospects.length,
        plistCols: { client: pCl, created: pCd, remark: -1, headers: (prow[0] || []).map(function(x) { return S(x); }) },
        plist: plist,
        committed: { people: committedPeople, total: tot },
        more: { people: morePeople, total: mt },
        warnings: [],
        centre: centre,
        grid: { head2: head2, head3: head3, rows: grid }
      };
      return { sources: [src], months: ["2026-10", "2026-11", "2026-12"], month: "2026-12", nowIst: nowIst, readAt: now.toISOString(), srcAt: now.toISOString(), stale: false };
    }

const RSHARE = new Map();
/* ===== build 208: one sheet read, many page loads =====
   The owner edits these sheets once a day; every page load used to re-read them from Google
   (3-4 s per range). Now a range is read once and served from cache for RS_TTL_MS, from the
   isolate's memory and (best effort) from KV so a fresh isolate does not pay for it again.
   The cache key carries the build and the range, so a new build never serves old data and
   one range never answers for another. No D1, no copy - cache only. */
const RS_TTL_MS = 12 * 60 * 1000;
const RS_BUILD = "b319";
function rsHash(t) {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const RS_META = new Map(); // rk -> last read time (for the panel's "last updated")
async function readRange(env, spreadsheetId, range) {
  const rk = String(spreadsheetId) + "|" + String(range);
  const now = Date.now();
  /* build 209: the Prospect sheet stays LIVE - the owner's rule. Its ranges keep the old
     60 s freshness while every other sheet gets the long cache. */
  const ttl = /prospect/i.test(String(range)) ? 60000 : RS_TTL_MS;
  const hit = RSHARE.get(rk);
  if (hit && now - hit.t < ttl) { RS_META.set(rk, hit.t); return hit.v; }
  const kvKey = "rng:" + RS_BUILD + ":" + rsHash(rk);
  /* build 313u (1 Jan, main): every sheet range used to write KV on every cold read, and with
     27 ranges that was the single biggest eater of the 1,000 writes/day. Ranges now live in the
     Cache API; KV is only read (free) as a cold-colo fallback. */
  try {
    const cRaw = await cGet("range/" + kvKey);
    if (cRaw) {
      const rec0 = JSON.parse(cRaw);
      if (rec0 && rec0.t && Array.isArray(rec0.v) && rec0.v.length && now - rec0.t < ttl) {
        if (RSHARE.size > 60) { const f = RSHARE.keys().next().value; RSHARE.delete(f); }
        RSHARE.set(rk, { t: rec0.t, v: rec0.v });
        RS_META.set(rk, rec0.t);
        return rec0.v;
      }
    }
  } catch (e) {}
  try {
    const rec = await env.KV.get(kvKey, "json");
    if (rec && rec.t && Array.isArray(rec.v) && rec.v.length && now - rec.t < ttl) {
      if (RSHARE.size > 60) { const f = RSHARE.keys().next().value; RSHARE.delete(f); }
      RSHARE.set(rk, { t: rec.t, v: rec.v });
      RS_META.set(rk, rec.t);
      return rec.v;
    }
  } catch (e) {}
  const v = await readRangeRaw(env, spreadsheetId, range);
  const t = Date.now();
  if (RSHARE.size > 60) { const first = RSHARE.keys().next().value; RSHARE.delete(first); }
  RSHARE.set(rk, { t: t, v: v });
  RS_META.set(rk, t);
  try { await cPut("range/" + kvKey, JSON.stringify({ t: t, v: v }), 86400); } catch (e) {}
  return v;
}
async function readRangeRaw(env, spreadsheetId, range) {
  /* build 194: three tries with a short backoff. A single failed or throttled read used to
     come back as a short range, which is how one page showed a different total than the
     next. Everything below this function gets a complete read or an error. */
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const v = await readRangeOnce(env, spreadsheetId, range);
      if (Array.isArray(v) && v.length) return v;
      lastErr = new Error("empty range");
    } catch (e) { lastErr = e; }
    if (attempt < 2) await new Promise(function (r) { setTimeout(r, attempt === 0 ? 400 : 1200); });
  }
  throw lastErr || new Error("sheet read failed");
}
async function readRangeOnce(env, spreadsheetId, range) {
  let tok = await accessToken(env);
  const url =
    "https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(spreadsheetId) +
    "/values/" +
    encodeURIComponent(range) +
    "?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER";
  let res = await gfetch(url, { headers: { authorization: "Bearer " + tok } });
  let j = await res.json();
  if (j.error && (res.status === 401 || /invalid|unauthor/i.test(String(j.error.message || "")))) {
    try { await env.KV.delete(TOKEN_KEY); } catch (e) {}
    tok = await accessToken(env, true);
    res = await gfetch(url, { headers: { authorization: "Bearer " + tok } });
    j = await res.json();
  }
  if (j.error) throw new Error("sheets: " + j.error.message);
  return j.values || [];
}

/* build 335 (2 Jan, main): the dead upstream worker used to handle saveUpload. Rows now go
   straight into the "Dashboard Upload" tab (the one Vikas authorised) with the service account. */
async function sheetAppend(env, spreadsheetId, range, values) {
  const WSC = "https://www.googleapis.com/auth/spreadsheets";
  let tok = await accessToken(env, false, WSC);
  const url = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spreadsheetId) +
    "/values/" + encodeURIComponent(range) + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS";
  let res = await gfetch(url, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ values: values }) });
  let j = await res.json();
  if (j.error && (res.status === 401 || /invalid|unauthor/i.test(String(j.error.message || "")))) {
    try { await env.KV.delete(TOKEN_KEY); } catch (e) {}
    tok = await accessToken(env, true, WSC);
    res = await gfetch(url, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ values: values }) });
    j = await res.json();
  }
  if (j.error) throw new Error("sheets append: " + j.error.message);
  return j;
}
async function sheetTabId(env, spreadsheetId, title) {
  const tok = await accessToken(env, false, "https://www.googleapis.com/auth/spreadsheets");
  const url = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spreadsheetId) + "?fields=sheets.properties(title,sheetId)";
  const res = await gfetch(url, { headers: { authorization: "Bearer " + tok } });
  const j = await res.json();
  const list = (j && j.sheets) || [];
  for (let i = 0; i < list.length; i++) { const pr = (list[i] && list[i].properties) || {}; if (String(pr.title) === String(title)) return pr.sheetId; }
  return null;
}
async function sheetMeta(env, spreadsheetId) {
  let tok = await accessToken(env);
  const url =
    "https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(spreadsheetId) +
    "?fields=properties.title,sheets.properties.title";
  let res = await gfetch(url, { headers: { authorization: "Bearer " + tok } });
  let j = await res.json();
  if (j.error && (res.status === 401 || /invalid|unauthor/i.test(String(j.error.message || "")))) {
    try { await env.KV.delete(TOKEN_KEY); } catch (e) {}
    tok = await accessToken(env, true);
    res = await gfetch(url, { headers: { authorization: "Bearer " + tok } });
    j = await res.json();
  }
  if (j.error) throw new Error("sheets: " + j.error.message);
  return j;
}

// Infinity Hub - new data worker (stage 1).
//
// The old data worker (deployment b8bc70ad) still works but is slow on a cold
// build (20-30 s) and its snapshot lives per-datacenter. This worker keeps the
// same RPC surface, keeps the same KV (logins, sessions, ACL, configs) and
// serves data from a GLOBAL KV snapshot, refreshing in the background.
//
// Stage 1 = snapshot layer in front of the old worker (shapes identical by
// construction, because the body stored is the old worker's own JSON).
// Stage 2 = read the Sheets here instead, with incremental row reads.


// Only the old worker: the second entry used to be the live site, which is now the
// edge in front of this worker, so a fallback to it recursed and made getMe fail
// ("No access." for every data call) on 20 Dec 12:10-12:15.
const UPSTREAM = [
  // Build 126: the pinned deployment host (b8bc70ad...) is dead - every call to it
  // came back as a proxy error. The project's own hostname is alive and answers in
  // ~3 s, so targets and every other function the old worker owns work again.
  "https://infinity-hub-real.pages.dev/api/rpc",
];
const UP_TIMEOUT_MS = 27000;
const REFRESH_TIMEOUT_MS = 25000; // build 23: the old worker needs 20-30 s for a cold read; 15 s timed out every refresh
const REFRESH_AFTER_MS = 90 * 1000; // build 18: 90 s so data stays UNDER the 2-minute promise, not on the line (was 120 s)
const SYNC_REFRESH_MS = 1200; // build 11: page-facing wait kept short; refresh continues in the background
const SYNC_REFRESH_HEAVY_MS = 1200; // build 11: heavy fns serve the snapshot fast and refresh in the background
const COLD_REFRESH_MS = 6000; // no snapshot at all: one bounded attempt, then fall back
const FORCE_REFRESH_MS = 120 * 1000; // kept for reference; reads no longer block on it
const FORCE_REFRESH_HEAVY_MS = 300 * 1000; // big fns cost 6-10 s upstream, so allow more staleness
// Build 157 (Vikas, 28 Dec 12:27): the sources move at different speeds, so they are
// cached on different clocks instead of everything on a 2-minute timer.
//   Prospect sheets are edited all day -> 15 s.
//   Every other report is filled once a day (Sales Report ~10:30, the rest after) ->
//   cached until the next 11:30 IST, so a page never re-reads a sheet it already has.
const PROS_TTL_MS = 15000;
function msUntilNext1130Ist() {
  const ist = new Date(Date.now() + 19800000);
  const next = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 6, 0, 0); // 11:30 IST
  let d = next - Date.now();
  if (d <= 0) d += 86400000;
  return Math.max(300000, Math.min(d, 86400000));
}
/* build 191: per-endpoint TTL - the ledger moves fastest, the heavy payloads refresh
   every 5 minutes, so the free plan's 1,000 KV writes a day are never approached. */
const LG_TTL_BY_KEY = { ledger: 60, sales2: 120, dash: 120, tenure: 300, laagg: 300, lagg: 300, attdc: 300, mcc: 300, lead: 300, ten: 300, att: 300 };
function dailyTtlMs(key) {
  const sec = (key && LG_TTL_BY_KEY[key]) || 120;
  return sec * 1000;
}
const RL_HITS = new Map(); // build 158: uid -> {n,t} per-minute window for the heavy reads
const HEAVY = new Set(["getLeadData", "getProspectData", "getMccData", "getSalesLedger", "getAttDcData", "getLedgerAggregates", "getLedgerAgentAggregates", "getLeadSales", "getLeadOverview", "getProspectConfig", "getSalesReportData"]); // wait for a fresh read past this age (the edge still serves stale instantly) // background refresh cadence target
/* ===== build 317 (2 Jan 01:25): no data without a session =====
   Until now getLeadData and getSalesLedger answered a call that carried a bogus token ("x")
   or no token at all: they read the sheets with the service account and returned real
   numbers to anyone who knew the worker URL. getMe and getProspectData were the only two
   that said "No access.".
   The gate below is default-deny: every RPC needs a live session (readSession - signature,
   expiry and revoke state) except the two kinds that have their own proof:
     - PUB_FNS: the login call itself (args[0] is the user id, not a token).
     - the internal/warm/cron calls, which already carry WARM_SECRET or CRON_SECRET.
   Nothing else is exempt, so a new RPC is closed by default instead of open by default. */
const PUB_FNS = new Set(["login"]);
function secretFn(fn) {
  const n = String(fn || "");
  return n.slice(0, 2) === "__" || n === "warm" || n === "warmIfStale" || n === "syncNow" || n === "snapBuild";
}
const KVW = new Map();      // snapshot key -> last KV write (build 67)
const INFLIGHT = new Map();   // snapshot key -> {p, t}
const FAILS = new Map();      // snapshot key -> {n, until}
const REFRESH_HARD_CAP_MS = 25000; // a chain older than this is dead
// Build 116: a snapshot older than this is never shown as numbers. The page is told
// plainly that the live read is failing and when the last good data was.
const STALE_HARD_MS = 12 * 3600 * 1000;
// Build 125: settings that change once a month are still true when they are days old.
// Targets and the run-rate config have no other source (the old worker is gone), so a
// 4-day-old copy beats an error that hides the number from the page.
const KEEP_OLD_OK = new Set(["getDashboardTargets", "getRunRateConfig", "getProspectConfig"]);
const STALE_LONG_MS = 25000; // one long bounded read before giving up on a very old copy
function istStamp(ms) {
  try { return new Date((ms || 0) + 19800000).toISOString().slice(0, 16).replace("T", " ") + " IST"; } catch (e) { return "unknown"; }
}
function staleHardBody(fnName, tMs, ageMs) {
  const last = istStamp(tMs);
  return {
    ok: false,
    error: "Live read is failing - the sheet did not answer. Last good data is from " + last + ". Data this old is not shown as numbers. Refresh the page in a few minutes.",
    v: { staleHard: 1, fn: String(fnName || ""), lastGoodAt: new Date(tMs || 0).toISOString(), lastGoodIst: last, staleMinutes: Math.round((ageMs || 0) / 60000) },
  };
}
function bumpFail(key) {
  const c = FAILS.get(key) || { n: 0, until: 0 };
  c.n = (c.n || 0) + 1;
  c.until = Date.now() + Math.min(60000, 5000 * c.n); // 5s, 10s, 15s ... capped at 60s
  FAILS.set(key, c);
}

const NATIVE_REFRESH_MS = 60 * 1000; // dashboard mirror: refresh in the background past this age
const SNAP_TTL_S = 14 * 24 * 3600;

const NO_CACHE = new Set(["login", "setupOwner", "logout", "getMe"]);
/* build 313s: writes and diagnostics never become a last-good copy */
const NO_LG = new Set(["login", "setupOwner", "logout", "getMe", "saveUpload", "saveEstimate", "saveDashboardTarget", "saveDashboardTargetsBulk", "saveLeadConfig", "saveLeadSource", "saveProspectSource", "saveRunConfig", "saveRunRateConfig", "saveMccData", "aiLogs", "cacheInfo"]);
const WRITES = new Set([
  "saveUpload",
  "saveEstimate",
  "saveDashboardTarget",
  "saveDashboardTargetsBulk",
  "saveLeadConfig",
  "saveLeadSource",
  "saveProspectSource",
  "saveRunConfig",
  "saveRunRateConfig",
  "saveMccData",
]);

function cors() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS",
  };
}
/* build 327: what the browser sees and what the log keeps are two different things.
   The hourly counters keep the real reason; the page gets a sentence and a short ref that
   points at it. Anything that looks like a key, a token or a PEM block never leaves. */
const LEAK_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/, /gsk_[A-Za-z0-9]{20,}/, /sk-[A-Za-z0-9]{20,}/, /xkeysib-[A-Za-z0-9-]{10,}/,
  /Bearer\s+[A-Za-z0-9._-]{10,}/i, /-----BEGIN[^-]{0,40}-----/,
  /(?:api[_-]?key|token|secret|password)\s*[=:]\s*[^\s&"']{6,}/i,
  /\b[A-Za-z0-9_\-+\/]{48,}={0,2}\b/,
];
function errorLeaks(v) {
  const t = String(v == null ? "" : v);
  for (let i = 0; i < LEAK_PATTERNS.length; i++) { try { if (LEAK_PATTERNS[i].test(t)) return true; } catch (e) {} }
  return false;
}
function json(obj, status) {
  try { FSTAT.note(FSTAT.fn, obj && obj.ok === true, obj && obj.error ? String(obj.error).slice(0, 300) : ""); } catch (e) {}
  if (obj && obj.ok === false && typeof obj.error === "string") {
    const raw = obj.error;
    if (errorLeaks(raw)) {
      obj = Object.assign({}, obj, { error: "Kuch galat ho gaya. Dobara try karo.", ref: rsHash(raw).slice(0, 8) });
    } else if (raw.length > 300) {
      obj = Object.assign({}, obj, { error: raw.slice(0, 300) });
    }
  }
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()),
  });
}

// ---- Build 123: per-function failure counters ----
// Every answer is counted (calls, failures, last error, slowest) so the failures can be
// named instead of guessed. Counters live in the isolate and are merged into one KV key
// per hour at most once a minute, so this costs about 60 KV writes an hour at worst.
const FSTAT = {
  fn: "",
  hour: "",
  data: {},
  lastFlush: 0,
  bucket: function () { return new Date(Date.now() + 19800000).toISOString().slice(0, 13); },
  note: function (fn, ok, err, ms) {
    if (!fn || fn === "__fstat") return;
    const h = this.bucket();
    if (h !== this.hour) { this.hour = h; this.data = {}; this.lastFlush = 0; }
    const r = this.data[fn] || (this.data[fn] = { n: 0, f: 0, err: "", at: 0, maxms: 0, d: [] });
    r.n++;
    if (!ok) { r.f++; if (err) { r.err = err; r.at = Date.now(); } }
    if (ms && ms > r.maxms) r.maxms = ms;
    /* build 327: keep the last 200 durations of the hour so p50/p95 can be answered */
    if (ms) { if (!r.d) r.d = []; r.d.push(Math.round(ms)); if (r.d.length > 200) r.d.shift(); }
  },
  flush: async function (env) {
    if (Date.now() - this.lastFlush < 60000) return;
    this.lastFlush = Date.now();
    try {
      const key = "fstat:" + this.hour;
      const raw = await env.KV.get(key);
      const cur = raw ? JSON.parse(raw) : {};
      for (const k of Object.keys(this.data)) {
        const a = cur[k] || { n: 0, f: 0, err: "", at: 0, maxms: 0 };
        const b = this.data[k];
        a.n += b.n; a.f += b.f;
        if (b.err) { a.err = b.err; a.at = b.at; }
        if (b.maxms > (a.maxms || 0)) a.maxms = b.maxms;
        a.d = (a.d || []).concat(b.d || []).slice(-200);
        cur[k] = a;
      }
      await kvPutSafe(env, key, JSON.stringify(cur), { expirationTtl: 3 * 86400 });
    } catch (e) {}
  },
};
// Build 12: a per-colo Cache API layer in front of KV. KV free tier allows
// 100k reads and 1k writes a day; every data call used to read KV 2-3 times.
const CK = "https://hubkv.internal/";
function ckey(k) { return new Request(CK + k); }
async function cGet(k) {
  try {
    const r = await caches.default.match(ckey(k));
    return r ? await r.text() : null;
  } catch (e) {
    return null;
  }
}
async function cPut(k, body, secs) {
  try {
    await caches.default.put(ckey(k), new Response(body, { headers: { "cache-control": "max-age=" + (secs || 900) } }));
  } catch (e) {}
}

// ---- Build 119: last-good copies + a Google timeout ----
// Problem this fixes: the 60 s cache meant that every 60 s the next request did a
// synchronous Sheets read on the request path. When Sheets is slow that read outlives
// the edge proxy and the browser gets a "proxy error" page instead of data.
// Now each heavy read keeps a 14-day "last good" copy (Cache API + a KV mirror so a
// cold colo does not have to read Sheets at all). It is served at once with its age in
// `v.age` (seconds) and refreshed in the background. Sheets is only read on the request
// path when no copy exists at all, and every Google call now has its own 10 s timeout.
const LG_TTL_S = 14 * 24 * 3600;
const G_MS = 10000;
async function gfetch(url, opts) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), G_MS);
  try {
    return await fetch(url, Object.assign({}, opts || {}, { signal: ctl.signal }));
  } finally {
    clearTimeout(timer);
  }
}
const LGMEM = new Map();   // build 193: the payload cache lives in isolate memory only
async function lgGet(env, key) {
  const e = LGMEM.get(key);
  if (e && e.text) return e;
  /* a cold isolate used to answer "no saved copy" even though another colo had just built
     the same payload. The last good copy now also lives in the edge cache (per colo, no KV
     write cap), so a fresh isolate serves it instead of failing the page. */
  try {
    const raw = await cGet("lg:" + key);
    if (raw) { const rec = JSON.parse(raw); if (rec && rec.text) { LGMEM.set(key, rec); return rec; } }
  } catch (e) {}
  return null;
}
async function lgPut(env, key, text, prevHash) {
  /* build 193: nothing is written to KV or the edge cache any more - the copy lives in
     this isolate's memory for the ttl window. Owner's rule: no storage writes. */
  const stable = String(text)
    .replace(/"(readAt|srcAt|age)":"[^"]*"/g, '"$1":""')
    .replace(/"(readAt|srcAt|age|t)":\d{10,}/g, '"$1":0');
  const h = (await sha(stable)).slice(0, 16);
  LGMEM.set(key, { t: Date.now(), h: h, text: text });
  if (LGMEM.size > 40) { const first = LGMEM.keys().next().value; LGMEM.delete(first); }
  try { await cPut("lg:" + key, JSON.stringify({ t: Date.now(), h: h, text: text }), 1800); } catch (e) {}
  return h;
}
function withAge(text, ageSec) {
  // Build 124: splice the age in instead of parsing and re-stringifying the whole payload.
  try {
    const pfx = '{"ok":true,"v":{';
    if (text.slice(0, pfx.length) === pfx) {
      return pfx + '"age":' + ageSec + ',' + text.slice(pfx.length);
    }
  } catch (e) {}
  return text;
}
// Build 121: a refresh that fails used to be silent, so a stale copy could sit for
// hours with nobody the wiser. Every attempt is now recorded (last error, when, how
// long), a failed attempt is retried once, and a copy older than 3x the ttl is
// refreshed on the request path (bounded by the 10 s Google timeout) instead of
// waiting for a background job that may never run.
const LGS = new Map();
async function lgNote(env, key, rec2) {
  LGS.set(key, rec2);
  try { await kvPutSafe(env, "lgs:" + key, JSON.stringify(rec2), { expirationTtl: 86400 }); } catch (e) {}
}
function payloadCount(txt) {
  try {
    const j = JSON.parse(txt);
    const v = j && j.v;
    if (v === undefined || v === null) return null;
    if (typeof v.n === "number") return v.n;
    if (Array.isArray(v)) return v.length;
    if (Array.isArray(v.rows)) return v.rows.length;
    if (Array.isArray(v.values)) return v.values.length;
    if (v.data && Array.isArray(v.data)) return v.data.length;
    return null;
  } catch (e) { return null; }
}
async function lgRefresh(env, key, builder, prevHash, prevText) {
  const t0 = Date.now();
  try {
    const txt = await builder();
    if (!txt) throw new Error("empty read");
    const nNew = payloadCount(txt), nOld = prevText ? payloadCount(prevText) : null;
    if (nOld && nNew !== null && nNew < nOld) {
      throw new Error("partial read: " + nNew + " rows vs " + nOld + " on hand");
    }
    const h = await lgPut(env, key, txt, prevHash);
    await lgNote(env, key, { at: Date.now(), ok: true, ms: Date.now() - t0, h: h });
    return true;
  } catch (e) {
    await lgNote(env, key, { at: Date.now(), ok: false, ms: Date.now() - t0, err: String((e && e.message) || e).slice(0, 200) });
    return false;
  }
}
let LG_LOCK = 0;          // build 122: one blocking refresh per isolate at a time
let LG_LOCK_UNTIL = 0;
async function staleServe(env, key, builder, ttlMs, tag, wait) {
  const ttl = ttlMs || 60000;
  const rec = await lgGet(env, key);
  if (rec) {
    const ageMs = Math.max(0, Date.now() - (rec.t || 0));
    // Build 122: the page fires ~10 calls at once. If each of them refreshed on the
    // request path they read Sheets together, blew the proxy timeout and took the whole
    // page down. Only one refresh runs at a time now; everything else serves its copy.
    const locked = Date.now() < LG_LOCK_UNTIL;
    /* build 275 (31 Dec 14:26): a copy older than 3x the TTL used to make the request WAIT for a
       fresh sheet read - Lead Report 6.3 s, Tenure Wise 3.3 s, 360 Report 12.7 s, every time that
       age was crossed. Up to six hours old the copy is now served at once and the refresh runs
       behind the page; only a copy older than six hours is worth making the page wait for. */
    const HARD_AGE_MS = 6 * 3600 * 1000;
    if (ageMs > ttl * 3 && !locked && ageMs > HARD_AGE_MS) {
      LG_LOCK_UNTIL = Date.now() + 12000;
      try {
        const okFresh = await lgRefresh(env, key, builder, rec.h, rec.text);
        if (okFresh) {
          const rec3 = await lgGet(env, key);
          if (rec3) return out(withAge(rec3.text, 0), tag || "native");
        }
      } finally { LG_LOCK_UNTIL = 0; }
    } else if (ageMs > ttl * 3 && !locked) {
      LG_LOCK_UNTIL = Date.now() + 12000;
      const job = (async () => { try { await lgRefresh(env, key, builder, rec.h, rec.text); } finally { LG_LOCK_UNTIL = 0; } })();
      if (typeof wait === "function") { try { wait(job); } catch (e) {} }
    } else if (ageMs > ttl * 3 && locked) {
      if (typeof wait === "function") wait((async () => { await lgRefresh(env, key, builder, rec.h, rec.text); })());
    } else if (ageMs > ttl && typeof wait === "function") {
      wait((async () => {
        const ok1 = await lgRefresh(env, key, builder, rec.h, rec.text);
        if (!ok1) { await new Promise(function (r) { setTimeout(r, 4000); }); await lgRefresh(env, key, builder, rec.h, rec.text); }
      })());
    }
    return out(withAge(rec.text, Math.round(ageMs / 1000)), (tag || "native") + (ageMs > ttl ? "-stale" : ""));
  }
  let ok0 = await lgRefresh(env, key, builder, null);
  if (!ok0) { await new Promise(function (r) { setTimeout(r, 2500); }); ok0 = await lgRefresh(env, key, builder, null); }
  if (!ok0) throw new Error("first read failed: " + key);
  const rec4 = await lgGet(env, key);
  if (!rec4) throw new Error("no copy after read: " + key);
  return out(withAge(rec4.text, 0), tag || "native");
}

// Build 23: a KV write is a cache write, never a dependency. The free plan allows
// 1,000 puts a day; once that is gone every put throws 10048 and an unguarded put
// took the whole native read (and the warm run) down with it. On the first failure
// stop trying for 10 minutes so no request pays the round trip.
let KVW_OFF_UNTIL = 0;
async function kvPutSafe(env, key, val, opts) {
  if (Date.now() < KVW_OFF_UNTIL) return false;
  try {
    await env.KV.put(key, val, opts);
    return true;
  } catch (e) {
    KVW_OFF_UNTIL = Date.now() + 10 * 60 * 1000;
    return false;
  }
}

function out(text, tag) {
  /* build 216: an empty body on a 200 is the worst answer - the page shows nothing at all. */
  if (!text || !String(text).trim()) {
    return new Response(JSON.stringify({ ok: false, error: "The server sent no data. Press Try again." }), {
      headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-hub": "empty" }, cors())
    });
  }
  try {
    const okk = String(text).slice(0, 60).indexOf('"ok":false') < 0;
    FSTAT.note(FSTAT.fn, okk, okk ? "" : String(text).slice(0, 160), Date.now() - (FSTAT.t0 || Date.now()));
  } catch (e) {}
  return new Response(text, {
    headers: Object.assign(
      { "content-type": "application/json", "cache-control": "no-store", "x-hub": tag || "pass" },
      cors()
    ),
  });
}


// ---- native reads (stage 2) ----
const SHEET_DASH = "1AL1oQ4J3j9kJqje7LvNkAcnhJHftOZVqEuNvR5-7phE"; // Agent Performance Report Infinity -> Data
const DASH_RANGE = "'Data'!A1:AZ600";

// Build 29: the 'Data' tab comes back as raw sheet values (month headers are
// Excel serials, numbers are numbers), while the page expects the old worker's
// shape: month headers as "Apr-2025", every cell a string, DOF/Exit Date as
// "24-Nov-23". This is that shape, built from the sheet.
const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ALL_PAGES = ["overview", "sales_report", "day_wise", "center_wise", "tl_wise", "agent_report", "agent_wise", "zero_month", "tenure_wise", "prospect", "lead_report", "agent_funnel", "malad_cc", "estimate"];
/* build 272: the Access Control panel builds its edit form from the list call itself - the
   centre checkboxes from L.centres and the page checkboxes from L.groups (id -> label).
   Labels are the same words the sidebar uses. */
const PAGE_LABELS = {
  overview: "Overview", sales_report: "Sales Report", day_wise: "Day-wise Report",
  center_wise: "Center Wise", tl_wise: "TL Wise", agent_report: "Agent Report",
  agent_wise: "Agent Wise", zero_month: "Zero This Month", tenure_wise: "Tenure Wise",
  prospect: "Prospect", lead_report: "Lead Report", agent_funnel: "Agent Growth Tracker",
  malad_cc: "360 Report", estimate: "Estimate & Gaps"
};
function serDate(v) {
  const n = Number(v);
  if (!isFinite(n) || n < 20000 || n > 80000) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
}
function monY(v) { const d = serDate(v); return d ? MON3[d.getUTCMonth()] + "-" + d.getUTCFullYear() : null; }
function dmy(v) { const d = serDate(v); return d ? String(d.getUTCDate()) + "-" + MON3[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2) : null; }
async function pagesFor(env, uid) {
  if (OWNER_ALIAS[uid]) return ALL_PAGES.slice();
  const acl = await aclMap(env);
  const e = acl && acl[uid];
  return (e && e.pages) ? e.pages.slice() : [];
}
async function nativeDashboard(env, uid) {
  const rows = await readRange(env, SHEET_DASH, DASH_RANGE);
  const raw0 = rows[0] || [];
  const hdr = raw0.map((c) => { const m = monY(c); return m !== null ? m : String(c === undefined || c === null ? "" : c).trim(); });
  const n = hdr.length;
  const dateCol = {};
  for (let i = 0; i < n; i++) {
    const h = hdr[i].toLowerCase();
    if (h === "dof" || h === "exit date") dateCol[i] = 1;
  }
  const values = [hdr];
  for (let r = 1; r < rows.length; r++) {
    const src = rows[r] || [];
    const line = [];
    for (let i = 0; i < n; i++) {
      const v = src[i];
      if (v === undefined || v === null) { line.push(""); continue; }
      if (dateCol[i]) { const d = dmy(v); line.push(d === null ? String(v) : d); continue; }
      line.push(String(v));
    }
    values.push(line);
  }
  const pages = await pagesFor(env, uid);
  return JSON.stringify({
    ok: true,
    v: { values: values, readAt: new Date().toISOString(), pagesGranted: pages, etag: (await sha(JSON.stringify(values))).slice(0, 12), srcAt: new Date().toISOString(), stale: false },
  });
}


// ---- build 68: native Man days / DC (getAttDcData) ----
// Sources: the Attendance sheet ("Attendance " tab: one row per office per day with
// Number Of Agents / Total Sale Made / Conv) and the Infinity DC Reports sheet
// (Sheet1: one row per DC). Both read-only through the service account.
const SHEET_ATT = "1VW0bB1QVUWY8uXO5lm0xfidhvaDUMjTxW2oQVKw8cmo";
const SHEET_DC = "1Y0JEf0Bd3Mh7LDZNVfZBcPgk5-z9zcFfcZSh3_aG0gs";
const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// The daily map switched day-key formatter on 1 May 2026: months before that come
// back as "01-Jan-26", months after as "1-May-26". Kept so the payload stays
// byte-identical to the old worker's for every month already on the page.
const ATT_DAYKEY_SWITCH = Date.UTC(2026, 4, 1);
function attOff(v) {
  const raw = String(v === undefined || v === null ? "" : v).trim();
  /* build 261b (31 Dec): the DC sheet has near-duplicate centre names - "Navi mumbai" next to
     "Navi Mumbai", and stray "#N/A" rows. They showed up as extra centres on Estimate & Gaps and
     360 (a "#N/A ()" row with 1 DC). Normalise the case and drop sheet errors here, once. */
  if (!raw || raw.charAt(0) === "#") return "";
  const s = raw.replace(/\s+/g, " ");
  const k = s.toLowerCase();
  if (k === "airoli" || k === "navi mumbai") return "Navi Mumbai";
  if (k === "malad") return "Malad";
  if (k === "pune") return "Pune";
  if (k === "thane") return "Thane";
  if (k === "nariman point") return "Nariman Point";
  return s;
}
function attMonthKey(d) { return MON3[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
function attDayKey(d, old) {
  const y = String(d.getUTCFullYear()).slice(2), mo = d.getUTCMonth(), dd = d.getUTCDate();
  if (old) return (dd < 10 ? "0" + dd : String(dd)) + "-" + MON3[mo] + "-" + y;
  return String(dd) + "-" + MONF[mo] + "-" + y;
}
async function nativeAttDcPayload(env) {
  const srcAt = new Date().toISOString();
  const dcRows = await readRange(env, SHEET_DC, "'Sheet1'!A1:K40000");
  const attRows = await readRange(env, SHEET_ATT, "'Attendance '!A1:Z3000");
  const att = {}, det = {}, daily = {}, dc = {}, agCount = {}, agOrder = [];
  for (let i = 1; i < dcRows.length; i++) {
    const r = dcRows[i] || [];
    const d = serDate(r[0]);
    if (!d) continue;
    const m = attMonthKey(d), c = attOff(r[10]);
    if (!c) continue;
    const rm = String(r[3] === undefined || r[3] === null ? "" : r[3]).trim();
    if (!dc[m]) dc[m] = {};
    dc[m][c] = (dc[m][c] || 0) + 1;
    const k = m + "|" + rm + "|" + c;
    if (agCount[k] === undefined) { agCount[k] = 0; agOrder.push(k); }
    agCount[k] = agCount[k] + 1;
  }
  let attN = 0;
  for (let i = 1; i < attRows.length; i++) {
    const r = attRows[i] || [];
    const off = attOff(r[0]);
    const d = serDate(r[1]);
    if (!off || !d) continue;
    attN++;
    const m = attMonthKey(d), dd = d.toISOString().slice(0, 10);
    const agents = Number(r[3]) || 0, sale = Number(r[4]) || 0, conv = Number(r[5]) || 0;
    if (!att[m]) { att[m] = {}; det[m] = {}; daily[m] = {}; }
    if (!att[m][off]) { att[m][off] = { man: 0, days: 0, sale: 0, cs: 0, nz: 0 }; det[m][off] = {}; daily[m][off] = {}; }
    const a = att[m][off];
    a.man += agents; a.days += 1; a.sale += sale; a.cs += conv;
    if (agents > 0) a.nz += 1;
    daily[m][off][attDayKey(d, d.getTime() < ATT_DAYKEY_SWITCH)] = agents;
    det[m][off][dd] = [agents, sale, sale > 0 ? 1 : 0];
  }
  const agents = [];
  for (let i = 0; i < agOrder.length; i++) { const p = agOrder[i].split("|"); agents.push([p[0], p[1], p[2], agCount[agOrder[i]]]); }
  return { att: att, det: det, daily: daily, dc: dc, agents: agents, attRows: attN, dcRows: Math.max(0, dcRows.length - 1), readAt: new Date().toISOString(), srcAt: srcAt, stale: false };
}
async function nativeAttDcText(env) {
  const v = await nativeAttDcPayload(env);
  return JSON.stringify({ ok: true, v: v });
}


// ---- build 69: native Agent Growth Tracker (getAgentFunnel part "base") ----
// Roster comes from the Dashboard workbook's 'Data' tab (one row per agent), sales
// counts from the Lead workbook's 'Sales File' (one row per sale). Only the "base"
// part is native; lead / pros / plist still go to the old upstream.
const SHEET_LEAD = "1EVqTam3We-KQ8ST14Skx5cP1W8eLu8I9-a4YzACuR1s";
const AF_SALES_RANGE = "'Sales File'!A1:AZ3000";
function tcWord(s) {
  const parts = String(s === undefined || s === null ? "" : s).split(" ");
  for (let i = 0; i < parts.length; i++) { if (parts[i]) parts[i] = parts[i].charAt(0).toUpperCase() + parts[i].slice(1); }
  return parts.join(" ");
}
function ymKey(d) { const m = d.getUTCMonth() + 1; return d.getUTCFullYear() + "-" + (m < 10 ? "0" + m : String(m)); }
function afBucket(v) {
  const s = String(v === undefined || v === null ? "" : v).trim();
  return s.indexOf("#VALUE!") === 0 ? "#VALUE!" : s;
}
async function nativeAgentFunnelBase(env, a) {
  const srcAt = new Date().toISOString();
  const rows = await readRange(env, SHEET_DASH, "'Data'!A1:BA500");
  const hdr = rows[0] || [];
  const ix = {};
  const monthCols = [];
  for (let i = 0; i < hdr.length; i++) {
    const raw = hdr[i];
    const h = String(raw === undefined || raw === null ? "" : raw).trim();
    if (h) ix[h] = i;
    if (/^\d+$/.test(h)) { const d = serDate(raw); if (d) monthCols.push(ymKey(d)); }
  }
  const iC = ix["Center Name"], iA = ix["Agent Name"], iS = ix["Status"], iT = ix["Tenure"], iAT = ix["Agent tenure"], iTL = ix["TL Names"];
  const roster = [], seen = {};
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const c = String(row[iC] === undefined || row[iC] === null ? "" : row[iC]).trim();
    const ag = String(row[iA] === undefined || row[iA] === null ? "" : row[iA]).trim();
    if (!c || !ag) continue;
    const tl = String(row[iTL] === undefined || row[iTL] === null ? "" : row[iTL]).trim();
    roster.push([
      c.toLowerCase(),
      ag,
      String(row[iS] === undefined || row[iS] === null ? "" : row[iS]).trim(),
      afBucket(row[iT]),
      String(row[iAT] === undefined || row[iAT] === null ? "" : row[iAT]).trim(),
      tl === ag ? 1 : 0,
    ]);
    const tc = tcWord(c);
    if (tc) seen[tc] = 1;
  }
  const months = monthCols.slice(Math.max(0, monthCols.length - 4));
  let month = String(a && a.month ? a.month : "");
  /* build 280 (1 Jan 01:08): month rollover - the default month was the wall clock, so on 1 January
     the Agent Growth Tracker opened on Jan 2027 with no rows. It now opens on the latest month the
     sheet actually has, and only moves to the new month once rows for it exist. */
  if (!month) {
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
    const curY = ymKey(ist);
    const have = monthCols.filter(function (k) { return k && k <= curY; }).sort();
    month = have.length ? have[have.length - 1] : curY;
  }
  /* an explicitly requested month is honoured as asked; only the default above moves to the
     latest month that has rows */
  if (!(a && a.month) && monthCols.length && monthCols.indexOf(month) < 0) {
    const have2 = monthCols.filter(function (k) { return k && k <= month; }).sort();
    if (have2.length) month = have2[have2.length - 1];
  }
  const mi = month.split("-");
  const monIdx = parseInt(mi[1], 10) - 1;
  const monthLabel = (monIdx >= 0 && monIdx < 12 ? MON3[monIdx] : "") + " " + mi[0];
  const sr = await readRange(env, SHEET_LEAD, AF_SALES_RANGE);
  const sh = sr[0] || [];
  const sx = {};
  for (let i = 0; i < sh.length; i++) sx[String(sh[i] === undefined || sh[i] === null ? "" : sh[i]).trim()] = i;
  const iD = sx["Sale Date"], iAg = sx["Agent"], iOf = sx["Office"];
  const cnt = {}, order = [];
  for (let r = 1; r < sr.length; r++) {
    const row = sr[r] || [];
    const d = serDate(row[iD]);
    if (!d || ymKey(d) !== month) continue;
    const off = String(row[iOf] === undefined || row[iOf] === null ? "" : row[iOf]).trim().toLowerCase();
    const ag = String(row[iAg] === undefined || row[iAg] === null ? "" : row[iAg]).trim();
    if (!off || !ag) continue;
    const k = off + "|" + ag;
    if (cnt[k] === undefined) { cnt[k] = 0; order.push(k); }
    cnt[k] = cnt[k] + 1;
  }
  const sales = [];
  for (let i = 0; i < order.length; i++) { const p = order[i].split("|"); sales.push([p[0], p[1], cnt[order[i]]]); }
  const centres = Object.keys(seen).sort();
  return {
    part: "base", month: month, monthLabel: monthLabel, months: months,
    from: String(a && a.from ? a.from : ""), to: String(a && a.to ? a.to : ""),
    readAt: new Date().toISOString(), roster: roster, sales: sales, centres: centres,
    srcAt: srcAt, stale: false,
  };
}
/* build 230b (31 Dec): the AGT "lead" part is computed natively from the Lead Book
   (' New lead' + 'Repeat Lead'), the same rows the Lead Report page reads. No upstream
   worker is involved. Rows are [centre (lowercase), agent name, lead count] for the
   requested month, which is the shape the AGT page's buildRows() expects. */
async function nativeAgentFunnelLead(env, a) {
  const nat = await nativeLeadPayload(env);
  const D = nat.dict || {};
  const month = String((a && a.month) || nat.month || "");
  const cnt = {}, order = [];
  const add = function (rows) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || [];
      const ci = row[0], ai = row[2], di = row[4];
      if (ci < 0 || ai < 0) continue;
      const c = D.c[ci], ag = D.a[ai];
      if (!c || !ag) continue;
      const iso = D.d[di] || "";
      if (month && iso.slice(0, 7) !== month) continue;
      const k = c + "|" + ag;
      if (cnt[k] === undefined) { cnt[k] = 0; order.push(k); }
      cnt[k] = cnt[k] + 1;
    }
  };
  add(nat.nw || []);
  add(nat.rp || []);
  const lead = order.map(function (k) {
    const p = k.split("|");
    return [String(p[0]).toLowerCase(), p[1], cnt[k]];
  });
  return { part: "lead", month: month, lead: lead, readAt: new Date().toISOString(), srcAt: nat.srcAt || nat.readAt || "", warn: [] };
}

/* build 232b (31 Dec): the AGT "pros" part is computed natively from each centre's own
   Prospect List and Committed Number tabs (the same sheets the Prospect page reads), so no
   upstream worker and no metadata/merges/grid round trips. One read per tab per centre.
   Row shape the AGT page expects:
     [centre, agent, prospect count, DC count, target, tlFlag, interested, paid, prospect total]
   paid  = Lead Status "paid"; interested = Lead Status starting "interested" or "paid"
   (the same rule the Prospect page uses). DC and target come from the Committed Number tab
   (columns J and K, the same ones prosBuildOne uses). */
const AF_PROS_SPEC = {
  "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", "Prospect List -Dec", "Committed Number - Dec"],
  "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", "Prospect List-Dec", "Committed Number-Dec"],
  "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", "Prospect List-Dec", "Committed Number- Dec"],
  "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", "Prospect List-Dec", "Committed Number -Dec"]
};
async function nativeAgentFunnelPros(env, a) {
  /* build 234b (31 Dec): the AGT prospect side must show the SAME numbers as the Prospect
     page. That page computes its tiles as the grid grand-total row MINUS the inactive rows,
     where a row is inactive when its TL block name contains "inactive" or the counsellor name
     cell is red (r>=200, g<=60, b<=60). Verified against the live page: 435 committed /
     230 MTD converts / 1790 MTD DCs. Same rule here, per agent. */
  const centre = String((a && a.centre) || "").trim();
  const nowIso = new Date().toISOString();
  const spec = AF_PROS_SPEC[centre];
  if (!spec) return { part: "pros", centre: centre, pros: [], err: [centre || "?"], readAt: nowIso };
  const S = function (v) { return String(v === undefined || v === null ? "" : v).trim(); };
  const NUM = function (v) { const n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
  const isRedCell = function (h) {
    if (!h || typeof h !== "string" || h.length < 7) return false;
    const r = parseInt(h.substr(1, 2), 16), g = parseInt(h.substr(3, 2), 16), b = parseInt(h.substr(5, 2), 16);
    return isFinite(r) && r >= 200 && g <= 60 && b <= 60;
  };
  let src = null;
  try {
    const txt = await prosPayloadFor(env, centre);
    const j = JSON.parse(txt);
    src = (j && j.v && j.v.sources && j.v.sources[0]) || null;
  } catch (e) { src = null; }
  const agg = {}, order = [];
  const get = function (name) {
    const k = name.toLowerCase();
    if (!agg[k]) { agg[k] = { name: name, pros: 0, int: 0, paid: 0, dc: 0, tgt: 0, tl: 0 }; order.push(k); }
    return agg[k];
  };
  if (src && src.grid) {
    const G = src.grid, H = G.head3 || [], rows = G.rows || [];
    const hx = function (re) { for (let i = 0; i < H.length; i++) { if (re.test(String(H[i] === undefined || H[i] === null ? "" : (H[i].t !== undefined ? H[i].t : H[i])))) return i; } return -1; };
    const ci = hx(/committed/i), di = hx(/mtd\s*dc|\bdc\b/i), ni = hx(/counsel+or/i);
    const inSet = {};
    let lastTL = "";
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const c = r.c || [];
      const t0 = S(c[0]);
      if (t0) lastTL = t0;
      if (r.k !== "r") continue;
      const nm = S(ni >= 0 ? c[ni] : c[2]);
      if (!nm) continue;
      if (/inactive/i.test(lastTL) || isRedCell((r.b || [])[0])) inSet[nm.toLowerCase()] = 1;
    }
    const prows = src.prospects || [];
    for (let i = 0; i < prows.length; i++) {
      const p = prows[i] || [];
      const nm = S(p[1]);
      if (!nm || inSet[nm.toLowerCase()]) continue;
      const st = S(p[3]).toLowerCase();
      if (!st) continue;
      const e = get(nm);
      e.pros++;
      if (/^(interested|paid)/.test(st)) e.int++;
      if (st === "paid") e.paid++;
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      if (r.k !== "r") continue;
      const c = r.c || [];
      const nm = S(ni >= 0 ? c[ni] : c[2]);
      if (!nm || inSet[nm.toLowerCase()]) continue;
      if (/open pool|center head/i.test(S(c[0]) + " " + nm)) continue;
      const e = get(nm);
      if (di >= 0) e.dc = NUM(c[di]);
      if (ci >= 0) e.tgt = NUM(c[ci]);
      if (S(c[0]) === nm) e.tl = 1;
    }
  } else {
    /* fallback: read the two tabs directly if the prospect payload failed */
    const got = await Promise.all([
      readRange(env, spec[0], "'" + spec[1] + "'!A1:M400").catch(function () { return []; }),
      readRange(env, spec[0], "'" + spec[2] + "'!A1:X300").catch(function () { return []; })
    ]);
    const prow = got[0] || [], crows = got[1] || [];
    const ph = ((prow[0] || [])).map(function (x) { return S(x).toLowerCase(); });
    const iRm = ph.indexOf("counsellor name"), iSt = ph.indexOf("lead status");
    if (iRm >= 0) {
      for (let i = 1; i < prow.length; i++) {
        const r = prow[i] || [];
        const nm = S(r[iRm]);
        if (!nm) continue;
        const st = S(iSt >= 0 ? r[iSt] : "").toLowerCase();
        if (!st) continue;
        const e = get(nm);
        e.pros++;
        if (/^(interested|paid)/.test(st)) e.int++;
        if (st === "paid") e.paid++;
      }
    }
    for (let i = 3; i < crows.length; i++) {
      const r = crows[i] || [];
      if (!r.length) continue;
      const c0 = S(r[0]), c2 = S(r[2]);
      if (!c0 && !c2) continue;
      if (/^total$/i.test(c2) || /grand total/i.test(c2)) continue;
      if (!c2 || /open pool/i.test(c2) || /open pool/i.test(c0)) continue;
      const e = get(c2);
      e.dc = NUM(r[10]);
      e.tgt = NUM(r[5]);
      if (c0 && c0 === c2) e.tl = 1;
    }
  }
  const pros = order.map(function (k) {
    const e = agg[k];
    return [centre.toLowerCase(), e.name, e.pros, e.dc, e.tgt, e.tl ? 1 : 0, e.int, e.paid, e.pros];
  });
  /* totals: the Prospect page's own rule - grand-total row MINUS inactive rows. This is what
     its tiles show (435 committed / 230 MTD converts / 1790 MTD DCs on 31 Dec), so the AGT
     tiles use the same numbers instead of a row sum. */
  let totals = null;
  try {
    if (src && src.grid) {
      const G2 = src.grid, H2 = G2.head3 || [], rows2 = G2.rows || [];
      const hx2 = function (re) { for (let i = 0; i < H2.length; i++) { if (re.test(String(H2[i] === undefined || H2[i] === null ? "" : (H2[i].t !== undefined ? H2[i].t : H2[i])))) return i; } return -1; };
      const ci2 = hx2(/committed/i), mi2 = hx2(/mtd\s*conv/i), di2 = hx2(/mtd\s*dc|\bdc\b/i), li2 = hx2(/leads/i), ni2 = hx2(/counsel+or/i);
      /* exact copy of the Prospect page's prep(): gt = the "Grand Total" T row; a row is
         inactive when its TL block name contains "inactive", or it sits after a Center Head
         block, or its name cell (b[0]) or the 4th badge (b[3]) is red. */
      let gt = null, cur2 = "", afterCH = false;
      const inRows = [];
      for (let i = 0; i < rows2.length; i++) {
        const r = rows2[i] || {};
        const c = r.c || [];
        if (r.k === "T") {
          if (/grand\s*total/i.test(String(c[2] === undefined || c[2] === null ? "" : c[2]))) { gt = r; continue; }
          if (/center head/i.test(cur2) && !/inactive/i.test(cur2)) afterCH = true;
          /* the page never counts a T row as an inactive row - it only skips it */
          continue;
        }
        const t = S(c[0]), nm = S(ni2 >= 0 ? c[ni2] : c[2]);
        if (t) { cur2 = t; afterCH = false; }
        if (r.k === "L") afterCH = false;
        const inB = /inactive/i.test(cur2) || afterCH;
        if (r.k === "L" || (t && t === nm)) {
          if (inB) inRows.push(r);
          continue;
        }
        if (!nm) continue;
        const red = isRedCell((r.b || [])[0]) || isRedCell((r.b || [])[3]);
        if (inB || red) inRows.push(r);
      }
      if (gt) {
        const gv = function (ix) { return ix >= 0 ? NUM((gt.c || [])[ix]) : 0; };
        const sub = function (ix) { let x = 0; for (let i = 0; i < inRows.length; i++) { x += ix >= 0 ? NUM((inRows[i].c || [])[ix]) : 0; } return x; };
        /* build 256b (31 Dec): AGT tiles now use the sheet's own grand-total row, the same rule the Prospect page tiles use (inactive counselors are no longer subtracted from the totals; they stay out of the per-agent ranking). The two pages must never disagree. */
        totals = { com: gv(ci2), mtd: gv(mi2), dc: gv(di2), leads: gv(li2) };
      }
    }
  } catch (e) { totals = null; }
  return { part: "pros", centre: centre, pros: pros, totals: totals, err: [], readAt: nowIso, srcAt: nowIso };
}

async function nativeAgentFunnelText(env, a) {
  return JSON.stringify({ ok: true, v: await nativeAgentFunnelBase(env, a) });
}


// ---- build 70: native 360 report (getMccData), probe only ----
// Sheet-derived parts: leads (New + Repeat), rm aggregates, TL caps, counsellor
// totals from the Dashboard Upload tab, appointment booked/completed. Call-level
// detail (per-lead calls/conv/dc/cn/ch, rm calls/conn/dur/hrs/dy, hour and daily
// call series) only ever lived in the Cloudflare Hub's parsed Excel files, so those
// fields are emitted empty. Cancelled / future appointment counts are left null:
// their rule is not proven yet, and a blank beats a wrong number.
const MCC_CENTRES = ["Malad", "Navi Mumbai", "Pune", "Thane"];
function mccNorm(v) {
  const s = String(v === undefined || v === null ? "" : v).trim();
  return s === "#N/A" || s === "" ? "Unassinged" : s;
}
function mccIso(d) { return d ? d.toISOString().slice(0, 10) : null; }
function idxOf(hdr) {
  const o = {};
  for (let i = 0; i < hdr.length; i++) o[String(hdr[i]).trim()] = i;
  return o;
}
function cell(row, i) { const v = row[i]; return v === undefined || v === null ? "" : String(v).trim(); }
// ---- build 131: new 360 sheet (Infinity 360 Report Dec-26) ----
// The four report files Vikas used to drop every morning now live as tabs in one sheet.
// Same numbers, read server-side, so nobody has to drop a folder.
const SHEET_360 = "18xUp7IsH1R3KHSC51E_tOq9OACXH8AiRP3rU-rbih8s";
const R360 = {
  last: "'Lead Last Activity Report'!A1:M20000",
  call: "'Calling Report'!A1:O400",
  fun: "'Funnel Management - MTD'!A1:BR400",
  act: "'Activity Dump'!A1:M6000",
};
// Tab names are matched against the sheet's real titles, so a stray space or an
// apostrophe in a tab name cannot silently kill the read.
function r360name(names, pref, dflt) {
  const p0 = String(pref).toLowerCase();
  for (let i = 0; i < names.length; i++) {
    const raw = String(names[i] || "");
    // Build 136: match on the trimmed title, but return the tab's REAL title.
    // The new 360 sheet has a tab called "Calling Report " with a trailing space;
    // returning the trimmed name made every Calling Report read fail ("Unable to
    // parse range"), so Called / Phone conv / Detailed conv / Talktime all came out
    // 0 while Total Calls (from Activity Dump) still showed real numbers.
    if (raw.trim().toLowerCase().indexOf(p0) === 0) return raw;
  }
  return dflt;
}
function r360range(name, a1) { return "'" + String(name).replace(/'/g, "''") + "'!" + a1; }
async function read360Tabs(env, sheetId) {
  const SID = sheetId || SHEET_360;
  let names = [];
  try {
    const m = await sheetMeta(env, SID);
    names = ((m && m.sheets) || []).map(function(x) { return x && x.properties && x.properties.title; }).filter(Boolean);
  } catch (e) { names = []; }
  const nLast = r360name(names, "lead last activity", "Lead Last Activity Report");
  const nCall = r360name(names, "calling report", "Calling Report");
  const nFun = r360name(names, "funnel", "Funnel Management - MTD");
  const nAct = r360name(names, "activity dump", "Activity Dump");
  const none = function() { return null; };
  return Promise.all([
    readRange(env, SID, r360range(nLast, "A1:M20000")).catch(none),
    readRange(env, SID, r360range(nCall, "A1:O400")).catch(none),
    readRange(env, SID, r360range(nFun, "A1:BR400")).catch(none),
    readRange(env, SID, r360range(nAct, "A1:M6000")).catch(none)
  ]);
}
// The sheet mixes real datetimes (serial numbers) with pasted text like
// "2026-12-08 11:41:14.346000+05:30". Return a Date in UTC, or null.
function pdate(v) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v === "number") {
    if (v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000));
    return null;
  }
  const s0 = String(v).trim();
  const m = s0.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (m) {
    let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const tz = m[7];
    if (!tz) ms -= 19800000;                       // sheet times are IST wall clock
    else if (tz !== "Z") {
      const sg = tz.charAt(0) === "-" ? -1 : 1;
      ms -= sg * ((+tz.slice(1, 3)) * 60 + (+tz.slice(-2))) * 60000;
    }
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }
  const d2 = new Date(s0);
  return isNaN(d2.getTime()) ? null : d2;
}
// IST wall-clock parts, which is how every 360 number is bucketed.
function istOf(d) {
  const x = new Date(d.getTime() + 19800000);
  return { date: x.toISOString().slice(0, 10), hour: x.getUTCHours(), dt: x.toISOString().slice(0, 19) };
}
function numOf(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  const n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, ""));
  return isFinite(n) ? n : 0;
}
// "0:08:32" -> 512 seconds. A bare number is a Sheets time fraction.
function talkSecs(v) {
  if (typeof v === "number") return isFinite(v) ? Math.round(v * 86400) : 0;
  const t = String(v === undefined || v === null ? "" : v).trim();
  if (!t) return 0;
  const p = t.split(":");
  if (p.length < 2) return Math.round(numOf(t));
  const a = numOf(p[0]), b = numOf(p[1]), c = p.length > 2 ? numOf(p[2]) : 0;
  return Math.round(a * 3600 + b * 60 + c);
}
// Same aggregation the browser used to do on the dropped activity dump.
function mccAggCalls(list, today) {
  const cc = {}, gh = {}, dayc = {}, perCid = {};
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const x = cc[c.by] || (cc[c.by] = { n: 0, c: 0, dur: 0, tn: 0, tc: 0, hrs: {}, dy: {} });
    x.n++;
    x.dur += Math.round(c.dur);
    const h = c.hour, d = c.date;
    if (h >= 10 && h <= 19) {
      const hh = x.hrs[h] || (x.hrs[h] = [0, 0]);
      hh[0]++;
      const g = gh[h] || (gh[h] = [0, 0]);
      g[0]++;
      if (c.conn) { hh[1]++; g[1]++; }
    }
    if (c.conn) x.c++;
    const yy = x.dy[d] || (x.dy[d] = [0, 0]);
    yy[0]++;
    if (c.conn) yy[1]++;
    if (d === today) { x.tn++; if (c.conn) x.tc++; }
    const dc = dayc[d] || (dayc[d] = [0, 0]);
    dc[0]++;
    if (c.conn) dc[1]++;
    if (c.cid) perCid[c.cid] = (perCid[c.cid] || 0) + 1;
  }
  return { cc: cc, gh: gh, dayc: dayc, perCid: perCid };
}

// The four tabs parsed once per build, in the shape the merge below wants.
async function nativeSheet360(env) {
  /* build 173: month ka sheet link Hub Settings se (nahi mila to purana default sheet) */
  let _sid = "";
  try {
    const _st = await hubSettingsList(env);
    const _m = (typeof args !== "undefined" && args && args[1] && (args[1].month || args[1].m)) || "";
    const _d = new Date();
    const _cur = _d.getFullYear() + "-" + ("0" + (_d.getMonth() + 1)).slice(-2);
    const _tries = _m ? ["sheet360:" + String(_m), "sheet360:" + _cur, "sheet360"] : ["sheet360:" + _cur, "sheet360"];
    for (let _i = 0; _i < _tries.length && !_sid; _i++) {
      if (_st[_tries[_i]]) _sid = sheetIdFromUrl(_st[_tries[_i]]);
    }
    if (!_sid) {
      const _ks = Object.keys(_st).filter(function (k) { return k.indexOf("sheet360:") === 0 && _st[k]; }).sort();
      if (_ks.length) _sid = sheetIdFromUrl(_st[_ks[_ks.length - 1]]);
    }
  } catch (e) {}
  const tabs = await read360Tabs(env, _sid);
  const s360last = tabs[0], s360call = tabs[1], s360fun = tabs[2], s360act = tabs[3];
  const l360 = {}, last360 = {};
  let l360n = 0;
  if (s360last && s360last.length > 1) {
    const li = idxOf(s360last[0] || []);
    const iCid = li["contact_id"], iLast = li["last_activity_date"], iRm = li["current_rm_name"];
    const iLoc = li["location"], iSt = li["current_status"];
    for (let r = 1; r < s360last.length; r++) {
      const row = s360last[r] || [];
      const id = cell(row, iCid);
      if (!id) continue;
      const d = pdate(iLast === undefined ? "" : row[iLast]);
      l360[id] = { last: d ? istOf(d).date : null, rm: cell(row, iRm) };
      l360n++;
      const ce0 = mccNorm(cell(row, iLoc));
      const st0 = cell(row, iSt) || "(blank)";
      const bag0 = last360[ce0] || (last360[ce0] = { n: 0, st: {} });
      bag0.n++;
      bag0.st[st0] = (bag0.st[st0] || 0) + 1;
    }
  }
  const csm360 = {};
  if (s360call && s360call.length > 1) {
    const ci2 = idxOf(s360call[0] || []);
    const iWho = ci2["Counsellor"], iLoc = ci2["Location"], iCal = ci2["Called"], iTalk = ci2["Talktime"], iTot = ci2["Total Calls"];
    const iPc = ci2["Had a Phone Conversation"], iDc = ci2["Detailed Conversation"];
    for (let r = 1; r < s360call.length; r++) {
      const row = s360call[r] || [];
      const who = cell(row, iWho);
      if (!who || /^(grand total|total)$/i.test(who)) continue;
      const ce = mccNorm(cell(row, iLoc));
      (csm360[ce] || (csm360[ce] = {}))[who] = {
        cal: numOf(iCal === undefined ? 0 : row[iCal]),
        pc: numOf(iPc === undefined ? 0 : row[iPc]),
        dc2: numOf(iDc === undefined ? 0 : row[iDc]),
        talk: talkSecs(iTalk === undefined ? 0 : row[iTalk]),
        tot: numOf(iTot === undefined ? 0 : row[iTot]),
      };
    }
  }
  const act360 = {};
  if (s360act && s360act.length > 1) {
    const ai = idxOf(s360act[0] || []);
    const iTyp = ai["activity_type"], iAt = ai["activity_created_at"], iBy = ai["activity_created_by"];
    const iDur = ai["call_duration"], iLoc = ai["location"], iCid = ai["contact_id"];
    for (let r = 1; r < s360act.length; r++) {
      const row = s360act[r] || [];
      if (String(cell(row, iTyp)).toUpperCase() !== "CALL") continue;
      const d = pdate(iAt === undefined ? "" : row[iAt]);
      if (!d) continue;
      const by = cell(row, iBy);
      if (!by) continue;
      const ip = istOf(d);
      const dur = numOf(iDur === undefined ? 0 : row[iDur]);
      const ce = mccNorm(cell(row, iLoc));
      (act360[ce] || (act360[ce] = [])).push({ by: by, date: ip.date, hour: ip.hour, dt: ip.dt, dur: dur, conn: dur > 0, cid: cell(row, iCid) });
    }
  }
  const fun360 = {};
  if (s360fun && s360fun.length > 1) {
    const fi = idxOf(s360fun[0] || []);
    const fget = function(row, name) { const i = fi[name]; return i === undefined || i < 0 ? 0 : numOf(row[i]); };
    for (let r = 1; r < s360fun.length; r++) {
      const row = s360fun[r] || [];
      const who = cell(row, fi["Counsellor"]);
      if (!who) continue;
      const ce = mccNorm(cell(row, fi["Counsellor Location"]));
      const rec = {
        cap: cell(row, fi["Captain Counsellor"]), rm: who,
        interested: fget(row, "interested"), prospect: fget(row, "prospect"),
        newLead: fget(row, "NEW LEAD"), repeatLead: fget(row, "repeat_lead"),
        contacted: fget(row, "CONTACTED"), onboarding: fget(row, "ONBOARDING"),
        subscription: fget(row, "SUBSCRIPTION"), payment: fget(row, "payment_received"),
        grand: fget(row, "grand_total"),
      };
      const bag = fun360[ce] || (fun360[ce] = { rows: [], sum: { interested: 0, prospect: 0, newLead: 0, repeatLead: 0, contacted: 0, onboarding: 0, subscription: 0, payment: 0, grand: 0 } });
      bag.rows.push(rec);
      bag.sum.interested += rec.interested; bag.sum.prospect += rec.prospect;
      bag.sum.newLead += rec.newLead; bag.sum.repeatLead += rec.repeatLead;
      bag.sum.contacted += rec.contacted; bag.sum.onboarding += rec.onboarding;
      bag.sum.subscription += rec.subscription; bag.sum.payment += rec.payment;
      bag.sum.grand += rec.grand;
    }
  }
  return { l360: l360, last360: last360, l360n: l360n, csm360: csm360, act360: act360, fun360: fun360 };
}

// Patch the payload the old worker builds. Only the fields the new sheet owns are
// replaced - leads, appointments, caps, day series and every other number stay exactly
// as they were, so a wrong merge can only touch call/funnel numbers, never sales.
function mergeMcc(text, S) {
  let p;
  try { p = JSON.parse(text); } catch (e) { return text; }
  const v = p && p.v;
  if (!v || !v.data || typeof v.data !== "object") return text;
  let today = "";
  try {
    for (const c0 in v.data) { if (v.data[c0] && v.data[c0].today) { today = String(v.data[c0].today); break; } }
  } catch (e) {}
  if (!today) today = istOf(new Date()).date;
  for (let ci = 0; ci < MCC_CENTRES.length; ci++) {
    const centre = MCC_CENTRES[ci];
    const d = v.data[centre];
    if (!d) continue;
    const act = S.act360[centre] || null;
    const agg = act && act.length ? mccAggCalls(act, today) : null;
    const dumpDays = agg ? Object.keys(agg.dayc).length : 0;
    const cs = S.csm360[centre] || null;
    if (cs && Object.keys(cs).length) d.csm = cs;
    if (Array.isArray(d.rms)) {
      for (let i = 0; i < d.rms.length; i++) {
        const r = d.rms[i];
        if (!r) continue;
        const c0 = (d.csm || {})[r.rm];
        if (c0) { r.cs = c0; r.calls = c0.cal || 0; r.conn = c0.pc || 0; r.dur = c0.talk || 0; }
        if (agg && dumpDays >= 5) {
          const a = agg.cc[mccNorm(r.rm)] || agg.cc[r.rm];
          if (a) {
            r.tcalls = a.tn; r.tconn = a.tc;
            r.hrs = Object.keys(a.hrs).map(function(h) { return [+h, a.hrs[h][0], a.hrs[h][1]]; }).sort(function(x, y) { return x[0] - y[0]; });
            r.dy = Object.keys(a.dy).sort().map(function(k) { return [k, a.dy[k][0], a.dy[k][1]]; });
          }
        }
      }
    }
    if (Array.isArray(d.leads) && S.l360n) {
      for (let i = 0; i < d.leads.length; i++) {
        const o = d.leads[i];
        if (!o) continue;
        const L0 = S.l360[String(o.id)];
        if (L0 && L0.last) o.last = L0.last;
      }
    }
    if (agg && dumpDays >= 5) {
      d.hours = Object.keys(agg.gh).map(function(h) { return { h: +h, n: agg.gh[h][0], conn: agg.gh[h][1] }; }).sort(function(a2, b2) { return a2.h - b2.h; });
      d.dailyc = Object.keys(agg.dayc).sort().map(function(k) { return { d: k, n: agg.dayc[k][0], conn: agg.dayc[k][1] }; });
    }
    d.funnel = S.fun360[centre] || null;
    d.lastSum = S.last360[centre] || null;
    d.src360 = { last: S.l360n, calls: act ? act.length : 0, dumpDays: dumpDays, csm: cs ? Object.keys(cs).length : 0, funnel: d.funnel ? d.funnel.rows.length : 0 };
  }
  return JSON.stringify(p);
}

// build 106: call-level detail (hour + daily call series, per-counsellor calls/conn/dur)
// only ever lived in the parsed Excel files published through saveMccData. That snapshot is
// still in KV, so pass its per-centre fields through instead of emitting empty arrays.
async function mccStoredCallDetail(env) {
  try {
    const ck = new Request("https://hub-mccdetail.internal/v3");
    try {
      const hit = await caches.default.match(ck);
      if (hit) { const j = await hit.json(); return (j && j.data) || null; }
    } catch (e) {}
    const list = await env.KV.list({ prefix: "snap2:vikas:getMccData:", limit: 20 });
    let best = null, bestT = -1;
    const keys = (list && list.keys) || [];
    for (let i = 0; i < keys.length; i++) {
      const rec = await env.KV.get(keys[i].name);
      if (!rec) continue;
      try {
        const j = JSON.parse(rec);
        const t = Number(j.t) || 0;
        if (t > bestT && j.text) { bestT = t; best = JSON.parse(j.text); }
      } catch (e) {}
    }
    // Build 154: the stored copy is a full RPC envelope ({ok,v:{data:...}}), not the data
    // itself. Reading best.data therefore returned nothing, which is why every centre's
    // hourly call series and daily call counts came back empty once the native builder
    // took over. Read the envelope.
    const out = (best && ((best.v && best.v.data) || best.data)) || null;
    // Build 155: never cache an empty answer. The old code cached null from the broken
    // extraction, so fixing the extraction changed nothing until the cache key moved.
    if (out) { try { await caches.default.put(ck, new Response(JSON.stringify({ data: out }), { headers: { "content-type": "application/json" } })); } catch (e) {} }
    return out;
  } catch (e) { return null; }
}
// build 107: one place builds the native prospect payload, shared by the serve path and
// the warmer. Warming keeps the 60 s cache hot so the first Prospect / E&G hit in a fresh
// session does not pay the 3-4 s sheet read.
const PROS_ROT_KEY = new Request("https://hub-pros.internal/rot");
function prosCacheKey(want) {
  return new Request("https://hub-pros.internal/v2/" + encodeURIComponent(want || "all") + "/2026-12");
}
/* build 266b (31 Dec): one page load used to fire ~16 Sheets reads per page (4 centres x metadata +
   2-3 ranges), and Prospect + AGT + the health card together blew the 60 reads/minute/user quota, so
   centres came back "Could not read this centre". Now each centre is read once per 60 s, retried twice
   with backoff, read one centre at a time, and a failure falls back to the last good copy in KV. */
const PROS_LASTGOOD_MS = 30 * 60 * 1000;
const PROS_LG_WRITE_MS = 15 * 60 * 1000;
async function prosBuildOneRetry(env, c) {
  let lastErr = null;
  for (let k = 0; k < 3; k++) {
    try { return await prosBuildOne(env, c); }
    catch (e) { lastErr = e; if (k < 2) await new Promise(function (r) { setTimeout(r, k === 0 ? 2000 : 5000); }); }
  }
  throw lastErr || new Error("read failed");
}
async function prosLastGoodGet(env, c) {
  try { const r = await env.KV.get("proslast:" + c); if (!r) return null; const j = JSON.parse(r); if (j && j.t && j.src) return j; } catch (e) {}
  return null;
}
async function prosLastGoodPut(env, c, src) {
  try {
    const cur = await prosLastGoodGet(env, c);
    if (cur && Date.now() - cur.t < PROS_LG_WRITE_MS) return;
    await kvPutSafe(env, "proslast:" + c, JSON.stringify({ t: Date.now(), src: src }), { expirationTtl: 86400 });
  } catch (e) {}
}
/* build 276 (31 Dec 18:10): the Prospect page must show a sheet edit within seconds. A full
   rebuild reads every centre (about 12 sheet reads); at one refresh per 5 s that is 144 reads a
   minute, far past Google's 60. So each centre keeps its own copy and a request rebuilds at most
   ONE centre - the one whose copy is oldest, and only when that copy is over 5 s old. Four polls
   therefore cost about four centre reads a minute instead of forty-eight. */
const PROS_LIVE_GAP_MS = 5000;
let PROS_REBUILD_AT = 0;
function prosCentreCK(c) { return new Request("https://hub-pros.internal/c/" + encodeURIComponent(String(c)), { method: "GET" }); }
async function prosCentreGet(c) {
  try {
    const hit = await caches.default.match(prosCentreCK(c));
    if (hit) { const o = await hit.json(); if (o && o.text) return o; }
  } catch (e) {}
  return null;
}
async function prosCentrePut(c, src) {
  try {
    await caches.default.put(prosCentreCK(c), new Response(JSON.stringify({ t: Date.now(), text: JSON.stringify(src) }), { headers: { "content-type": "application/json" } }));
  } catch (e) {}
}
async function prosPayloadFor(env, want) {
  const ALL = ["Malad", "Navi Mumbai", "Pune", "Thane"];
  const list = want ? [want] : ALL;
  const parts = [];
  let oldest = null, oldestAge = -1;
  for (let i = 0; i < list.length; i++) {
    const cc = await prosCentreGet(list[i]);
    const age = cc ? (Date.now() - (cc.t || 0)) : 1e12;
    if (age > oldestAge) { oldestAge = age; oldest = list[i]; }
  }
  const canRebuild = (Date.now() - PROS_REBUILD_AT) >= PROS_LIVE_GAP_MS;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const cached = await prosCentreGet(c);
    const age = cached ? (Date.now() - (cached.t || 0)) : 1e12;
    const myTurn = (c === oldest) && age > PROS_LIVE_GAP_MS && canRebuild;
    if (cached && cached.text && !myTurn && age < 600000) {
      try { parts.push({ sources: [JSON.parse(cached.text)] }); continue; } catch (e) {}
    }
    if (myTurn) PROS_REBUILD_AT = Date.now();
    try {
      const r = await prosBuildOneRetry(env, c);
      const src0 = r && r.sources && r.sources[0];
      if (src0) { parts.push(r); try { await prosLastGoodPut(env, c, src0); } catch (e) {} try { await prosCentrePut(c, src0); } catch (e) {} }
      else parts.push({ centre: c, failed: 1 });
    } catch (e) {
      const lg = await prosLastGoodGet(env, c);
      if (lg && Date.now() - lg.t < PROS_LASTGOOD_MS) {
        const src = Object.assign({}, lg.src, { stale: 1, staleAt: new Date(lg.t).toISOString() });
        parts.push({ sources: [src], lastgood: 1 });
      } else {
        parts.push({ centre: c, failed: 1 });
      }
    }
  }
  const srcs = [];
  for (let i = 0; i < parts.length; i++) {
    const r1 = parts[i];
    if (r1 && r1.sources && r1.sources[0]) srcs.push(r1.sources[0]);
    else srcs.push({ centre: list[i], error: "Could not read this centre" });
  }
  if (!srcs.length) throw new Error("no sources");
  const nowI = new Date(Date.now() + 19800000).toISOString().slice(0, 16).replace("T", " ");
  return JSON.stringify({ ok: true, v: { sources: srcs, months: ["2026-10", "2026-11", "2026-12"], month: "2026-12", nowIst: nowI, readAt: new Date().toISOString(), srcAt: new Date().toISOString(), stale: false } });
}
async function prosWarmOnce(env, want, maxAgeMs) {
  const pkey = prosCacheKey(want);
  try {
    const hit = await caches.default.match(pkey);
    if (hit) {
      const rec = await hit.json();
      if (rec && rec.t && Date.now() - rec.t < maxAgeMs && rec.text) return { want: want || "all", skipped: 1 };
    }
  } catch (e) {}
  const t0 = Date.now();
  const payload = await prosPayloadFor(env, want);
  try {
    await caches.default.put(pkey, new Response(JSON.stringify({ t: Date.now(), text: payload }), { headers: { "content-type": "application/json" } }));
  } catch (e) {}
  return { want: want || "all", ms: Date.now() - t0, bytes: payload.length };
}
// build 109: KV snapshot writes were the whole 1,000 writes/day quota. Every native build
// stamps a fresh timestamp, so the raw-text hash changed on every refresh and each key was
// rewritten ~10x/day. Hash the CONTENT instead, write KV only when it changed and the copy is
// over 6 h old, and stop snapshot writes once the day's budget is used.
function contentKey(t) {
  try {
    const o = JSON.parse(t);
    const drop = ["at", "readAt", "srcAt", "nowIst", "stale", "t", "generatedAt", "now", "today"];
    const strip = (x) => {
      if (!x || typeof x !== "object") return x;
      if (Array.isArray(x)) return x.map(strip);
      const out = {};
      const ks = Object.keys(x).sort();
      for (let i = 0; i < ks.length; i++) {
        if (drop.indexOf(ks[i]) < 0) out[ks[i]] = strip(x[ks[i]]);
      }
      return out;
    };
    return JSON.stringify(strip(o));
  } catch (e) { return t; }
}
async function kvBudgetOk() {
  try {
    const key = new Request("https://hub-kvbudget.internal/" + new Date(Date.now() + 19800000).toISOString().slice(0, 10));
    let n = 0;
    const cur = await caches.default.match(key);
    if (cur) { try { n = Number(await cur.text()) || 0; } catch (e) {} }
    if (n >= 600) return false;
    await caches.default.put(key, new Response(String(n + 1), { headers: { "content-type": "text/plain" } }));
    return true;
  } catch (e) { return true; }
}
async function nativeMccPayload(env) {
  const srcAt = new Date().toISOString();
  const storedDetail = await mccStoredCallDetail(env);
  const _rr = await Promise.all([
    readRange(env, SHEET_LEAD, "' New lead'!A1:Z20000"),
    readRange(env, SHEET_LEAD, "'Repeat Lead'!A1:Z20000"),
    readRange(env, SHEET_LEAD, "'Appointment report'!A1:AC20000"),
    readRange(env, SHEET_LEAD, "'Team List'!A1:Z200"),
    readRange(env, SHEET_DASH, "'Dashboard Upload'!A1:AB200"),
    readRange(env, SHEET_LEAD, "'Sales File'!A1:AZ3000")
  ]);
  const nl = _rr[0], rl = _rr[1], ap = _rr[2], team = _rr[3], du = _rr[4], sf = _rr[5];
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const curMonth = MON3[ist.getUTCMonth()] + " " + ist.getUTCFullYear();
  const curYm = ymKey(ist);
  const today = ist.toISOString().slice(0, 10);
  /* build 281: "data till" and the period end follow the data month - on 1 Jan it read
     "data till 2027-01-01" while the numbers were December's. */
  let todayOut = today;

  /* build 279 (1 Jan 01:05): month rollover. The payload filtered rows on the wall-clock month, so on
     1 January it asked for January rows while the lead sheet still held December - every centre came
     back with zero leads and the 360 page painted "No data for All centres yet". The month now comes
     from the data: the latest month present in the lead sheet, never later than this month. */
  let _dataYm = "";
  try {
    const _scan = function (rows, ix, key) {
      if (!ix || ix[key] === undefined) return;
      const di = ix[key];
      for (let r = 1; r < rows.length; r++) {
        const d = serDate((rows[r] || [])[di]);
        if (!d) continue;
        const k = ymKey(d);
        if (k <= curYm && (!_dataYm || k > _dataYm)) _dataYm = k;
      }
    };
    _scan(nl, idxOf(nl[0] || []), "lead_created_date");
    _scan(rl, idxOf(rl[0] || []), "repeat_lead_created_date");
  } catch (e) {}
  const dataYm = _dataYm || curYm;
  const dataMonth = MON3[Number(dataYm.slice(5, 7)) - 1] + " " + dataYm.slice(0, 4);
  if (dataYm !== curYm) todayOut = dataYm + "-" + ("0" + new Date(Date.UTC(Number(dataYm.slice(0, 4)), Number(dataYm.slice(5, 7)), 0)).getUTCDate()).slice(-2);
  const dataPeriodEnd = dataYm === curYm ? today : (dataYm + "-" + ("0" + new Date(Date.UTC(Number(dataYm.slice(0, 4)), Number(dataYm.slice(5, 7)), 0)).getUTCDate()).slice(-2));

  const capOf = {}, caps = [], agentsByCentre = {}, capsByCentre = {};
  const ti = idxOf(team[0] || []);
  for (let r = 1; r < team.length; r++) {
    const row = team[r] || [];
    const ag = cell(row, ti["Agent Name"]), tl = cell(row, ti["TL Name"]), cn = cell(row, ti["Center Name"]);
    if (!ag || !tl) continue;
    capOf[ag] = tl;
    if (caps.indexOf(tl) < 0) caps.push(tl);
    if (cn) {
      if (!agentsByCentre[cn]) agentsByCentre[cn] = [];
      if (agentsByCentre[cn].indexOf(ag) < 0) agentsByCentre[cn].push(ag);
      if (!capsByCentre[cn]) capsByCentre[cn] = [];
      if (capsByCentre[cn].indexOf(tl) < 0) capsByCentre[cn].push(tl);
    }
  }

  const si = idxOf(sf[0] || []);
  const salesBy = {};
  for (let r = 1; r < sf.length; r++) {
    const row = sf[r] || [];
    const d = serDate(row[si["Sale Date"]]);
    if (!d || ymKey(d) !== dataYm) continue;
    const ag = cell(row, si["Agent"]);
    if (!ag) continue;
    const k = cell(row, si["Office"]) + "|" + ag;
    salesBy[k] = (salesBy[k] || 0) + 1;
  }

  const ui = idxOf(du[0] || []);
  const csMap = {}, csAt = {};
  for (let r = 1; r < du.length; r++) {
    const row = du[r] || [];
    const key = cell(row, ui["Row Key"]);
    if (!key || key.indexOf("|") < 0) continue;
    const parts = key.split("|");
    const centre = parts[0].trim(), who = parts.slice(1).join("|").trim();
    const at = cell(row, ui["Uploaded At"]);
    if (csAt[centre] && at && at < csAt[centre]) continue;
    if (at) csAt[centre] = at;
    csMap[centre + "|" + who] = { cal: Number(row[ui["Calls"]]) || 0, talk: Number(row[ui["Call Duration (sec)"]]) || 0 };
  }

  const nI = idxOf(nl[0] || []), rI = idxOf(rl[0] || []), aI = idxOf(ap[0] || []);
  const data = {}, centresOut = [];
  for (let ci = 0; ci < MCC_CENTRES.length; ci++) {
    const centre = MCC_CENTRES[ci];
    const leads = [], rmMap = {}, rmOrder = [];
    const push = function(o) {
      leads.push(o);
      const rm = o.rm;
      if (!rmMap[rm]) { rmMap[rm] = { leads: 0, touched: 0, notp: 0, pitched: 0, interested: 0, newl: 0, sales: 0 }; rmOrder.push(rm); }
      const s = rmMap[rm];
      s.leads++;
      if (o.touched) s.touched++;
      if (o.sub === "NOT PITCHED") s.notp++;
      if (o.sub === "PITCHED") s.pitched++;
      if (o.st === "INTERESTED") s.interested++;
      if (o.st === "NEW LEAD") s.newl++;
      if (o.pd) s.sales++;
    };
    for (let r = 1; r < nl.length; r++) {
      const row = nl[r] || [];
      if (cell(row, nI["lead_location"]) !== centre) continue;
      const d = serDate(row[nI["lead_created_date"]]);
      if (!d || MON3[d.getUTCMonth()] + " " + d.getUTCFullYear() !== dataMonth) continue;
      push({
        id: Number(row[nI["contact_id"]]) || row[nI["contact_id"]], rm: mccNorm(row[nI["counsellor_name"]]),
        src: cell(row, nI["lead_utm_source"]), kind: "New", d: mccIso(d),
        st: cell(row, nI["lead_status"]), sub: cell(row, nI["lead_sub_status"]),
        last: null, calls: 0, conv: 0, pd: mccIso(serDate(row[nI["payment_date"]])),
        touched: Number(row[nI["touched"]]) === 1 ? 1 : 0,
        ch: [], dc: 0, cn: 0, mbd: 0, ab: 0, dn: 0, dd: null, idleN: 0, heatN: 0,
      });
    }
    for (let r = 1; r < rl.length; r++) {
      const row = rl[r] || [];
      if (cell(row, rI["pool_lead_location"]) !== centre) continue;
      const d = serDate(row[rI["repeat_lead_created_date"]]);
      if (!d || MON3[d.getUTCMonth()] + " " + d.getUTCFullYear() !== dataMonth) continue;
      push({
        id: Number(row[rI["contact_id"]]) || row[rI["contact_id"]], rm: mccNorm(row[rI["counsellor_name"]]),
        src: cell(row, rI["initial_lead_utm_source"]), kind: "Repeat", d: mccIso(d),
        st: cell(row, rI["lead_status"]), sub: cell(row, rI["lead_sub_status"]),
        last: null, calls: 0, conv: 0, pd: mccIso(serDate(row[rI["payment_date"]])),
        touched: Number(row[rI["touched"]]) === 1 ? 1 : 0,
        ch: [], dc: 0, cn: 0, mbd: 0, ab: 0, dn: 0, dd: null, idleN: 0, heatN: 0,
      });
    }
    const dCount = {}, rdCount = {};
    for (let i = 0; i < leads.length; i++) {
      const o = leads[i];
      if (!o.d) continue;
      if (o.kind === "New") dCount[o.d] = (dCount[o.d] || 0) + 1;
      else rdCount[o.d] = (rdCount[o.d] || 0) + 1;
    }
    const dayArr = function(m) { const ks = Object.keys(m).sort(); const out = []; for (let i = 0; i < ks.length; i++) out.push({ d: ks[i], n: m[ks[i]] }); return out; };
    const rms = [];
    for (let i = 0; i < rmOrder.length; i++) {
      const nm = rmOrder[i], s = rmMap[nm];
      rms.push({
        rm: nm, cap: capOf[nm] || "", leads: s.leads, touched: s.touched, notp: s.notp, pitched: s.pitched,
        interested: s.interested, newl: s.newl, sales: s.sales,
        calls: 0, conn: 0, dur: 0, tcalls: 0, tconn: 0, hrs: [], dy: [], cs: 0,
      });
    }
    const capSeen = [];
    for (let i = 0; i < rms.length; i++) {
      const cp = rms[i].cap;
      if (cp && capSeen.indexOf(cp) < 0) capSeen.push(cp);
    }
    const capList = capSeen.length ? capSeen : (capsByCentre[centre] || caps).slice();
    const aS = { b: 0, d: 0, c: 0, fut: 0 };
    const apFut = [];
    const todayMs = Date.parse(today + "T00:00:00Z");
    for (let r = 1; r < ap.length; r++) {
      const row = ap[r] || [];
      if (cell(row, aI["lead_rm_location"]) !== centre) continue;
      const d = serDate(row[aI["appointment_created_date"]]);
      if (!d || MON3[d.getUTCMonth()] + " " + d.getUTCFullYear() !== dataMonth) continue;
      aS.b++;
      if (Number(row[aI["is_appointment_completed"]]) === 1) aS.d++;
      const sub = (cell(row, aI["substatus"]) + " " + cell(row, aI["status"])).toLowerCase();
      if (sub.indexOf("cancel") >= 0) aS.c++;
      const bk = serDate(row[aI["appointment_booked_date"]]);
      if (bk && bk.getTime() > todayMs && Number(row[aI["is_appointment_completed"]]) !== 1) {
        aS.fut++;
        if (apFut.length < 400) {
          const tm = row[aI["appointment_booked_time"]];
          apFut.push({ id: Number(row[aI["contact_id"]]) || cell(row, aI["contact_id"]), rm: mccNorm(cell(row, aI["lead_rm_name"])), d: mccIso(bk), t: (typeof tm === "number" && tm > 0 && tm < 1) ? (("0" + Math.floor(tm * 24)).slice(-2) + ":" + ("0" + Math.round((tm * 24 % 1) * 60)).slice(-2)) : cell(row, aI["appointment_booked_time"]) });
        }
      }
    }
    const csm = {};
    for (let r = 1; r < du.length; r++) {
      const row = du[r] || [];
      const key = cell(row, ui["Row Key"]);
      if (key.indexOf("|") < 0) continue;
      const parts = key.split("|");
      if (parts[0].trim() !== centre) continue;
      const who = parts.slice(1).join("|").trim();
      const rec = csMap[centre + "|" + who];
      if (!rec) continue;
      csm[who] = { cal: rec.cal, pc: 0, dc2: 0, talk: rec.talk, tot: rec.cal };
    }
    const period = dataYm + "-01 to " + dataPeriodEnd;
    data[centre] = {
      apS: aS, apFut: apFut, csm: csm, leads: leads, rms: rms,
      hours: [], dailyc: [], days: dayArr(dCount), rdays: dayArr(rdCount), caps: (capsByCentre[centre] || caps).slice(),
      period: period, today: todayOut,
    };
    const _sd = storedDetail && storedDetail[centre];
    if (_sd) {
      if (Array.isArray(_sd.hours)) data[centre].hours = _sd.hours;
      if (Array.isArray(_sd.dailyc)) data[centre].dailyc = _sd.dailyc;
      const _byRm = {};
      (_sd.rms || []).forEach(function (r) { if (r && r.rm) _byRm[mccNorm(r.rm)] = r; });
      data[centre].rms.forEach(function (r) {
        const s2 = _byRm[mccNorm(r.rm)];
        if (!s2) return;
        ["calls", "conn", "dur", "tcalls", "tconn", "hrs", "dy"].forEach(function (k) { if (s2[k] !== undefined && s2[k] !== null) r[k] = s2[k]; });
      });
    }
    centresOut.push({ c: centre, at: srcAt, period: period, today: todayOut, leads: leads.length });
  }
  return { at: srcAt, centres: centresOut, data: data, month: dataYm, monthLabel: dataMonth, monthIsCurrent: dataYm === curYm };
}


// ---- build 76: native ledger agent aggregates (getLedgerAgentAggregates) ----
// The page parses this as a row matrix: x[0] = sale date ("d-Mon-yy"), x[1] = month
// ("Mon YYYY"), x[3] = agent, x[17] = leader, x[18] = office. One row per sale.
const SHEET_SALESREPORT = "'Sales Report'!A1:T40000";
function dmyDash(d) {
  const dd = d.getUTCDate();
  return (dd < 10 ? "0" + dd : String(dd)) + "-" + MON3[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2);
}
function monSpace(d) { return MON3[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
async function nativeLedgerAgentAgg(env, onlyTl) {
  const srcAt = new Date().toISOString();
  const rows = await readRange(env, SHEET_DASH, SHEET_SALESREPORT);
  const out = [];
  const hdr = (rows[0] || []).map(function (x) { return x === undefined || x === null ? "" : x; });
  const iTlA = hdr.map(function (x) { return String(x || "").trim(); }).indexOf("Leader");
  out.push(hdr.slice(0, 19));
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const d = serDate(row[0]);
    if (!d) continue;
    /* build 202: TL logins get only their own rows */
    if (onlyTl && String((iTlA >= 0 && iTlA < row.length ? row[iTlA] : "") || "").trim().toLowerCase() !== onlyTl) continue;
    const line = [];
    for (let c = 0; c < 19; c++) {
      if (c === 0) { line.push(dmyDash(d)); continue; }
      if (c === 1) { line.push(monSpace(d)); continue; }
      const v = row[c];
      line.push(v === undefined || v === null ? "" : v);
    }
    out.push(line);
  }
  return JSON.stringify({ ok: true, v: out, srcAt: srcAt, readAt: new Date().toISOString(), stale: false, n: out.length - 1 });
}

async function callUpstream(body, ms) {
  let lastErr = null;
  for (const url of UPSTREAM) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms || UP_TIMEOUT_MS);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: ctl.signal,
      });
      clearTimeout(timer);
      const text = await r.text();
      if (r.status >= 500) {
        lastErr = new Error("upstream " + r.status);
        continue;
      }
      return { status: r.status, text };
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
    }
  }
  throw lastErr || new Error("upstream unreachable");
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

async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---- build 28: sessions that need no KV write ----
// The free plan allows 1,000 KV puts a day and a login is one of them. When the
// cap is gone the old worker checks the password and then throws while saving
// the session, so nobody can sign in until the reset. On that exact error we mint
// our own token: HMAC-signed, checked locally, stored nowhere. A login the old
// worker can persist still passes straight through untouched.
const SESS_TTL_MS = 24 * 3600 * 1000;
const OWNER_ALIAS = { vikas: "guptavikas3433@gmail.com" };

/* build 196: daily snapshot for the four slow pages (360, Estimate & Gaps, Lead Report,
   Agent Growth Tracker). Built once a day (11:15 IST, or the owner's Build now) and served
   from the edge cache for the rest of the day. No KV and no D1 writes: this is the same
   Cache API the worker already uses for its snapshots. */
const DAYSNAP = { getMccData: 1, getAttDcData: 1, getLeadData: 1, getLeadSales: 1, getLeadOverview: 1, getAgentFunnel: 1 };
function istDayKey() { try { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); } catch (e) { return ""; } }
function daySnapKey(fn, args) {
  if (fn !== "getAgentFunnel") return fn;
  const a = (args && args[1]) || {};
  const part = String(a.part || "base");
  return fn + ":" + part + (part === "pros" ? ":" + String(a.centre || "") : "");
}
async function daySnapGet(env, key) {
  try {
    const r = await cGet("daysnap/" + key + "/" + istDayKey());
    if (!r) return null;
    const o = JSON.parse(r);
    return (o && o.v) ? o : null;
  } catch (e) { return null; }
}
async function daySnapPut(env, key, v) {
  const rec = JSON.stringify({ at: new Date().toISOString(), day: istDayKey(), v: v });
  await cPut("daysnap/" + key + "/" + istDayKey(), rec, 172800);
  return rec;
}

function b64u(bytes) {
  const a = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function ub64u(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(a);
}
/* build 317: koi hardcoded secret fallback nahi. env missing = worker fail karta hai (fail-closed).
   Pehle SESS_KEY ka literal fallback repo me tha, is liye repo public hone par koi bhi token bana sakta tha. */
function sessKey(env) {
  const k = String((env && env.SESS_KEY) || "");
  if (!k) throw new Error("SESS_KEY not set");
  return k;
}
function warmOk(env, v) {
  const s = String((env && env.WARM_SECRET) || "");
  return !!s && String(v || "") === s;
}
function cronOk(env, req) {
  const s = String((env && env.CRON_SECRET) || "");
  if (!s) return false;
  return String((req && req.headers && req.headers.get("x-hub-cron")) || "") === s;
}
async function sessSig(env, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(sessKey(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return b64u(sig).slice(0, 32);
}

// Build 56: local credential check (PBKDF2-SHA256) for users whose cred lives in THIS
// worker's KV with v:2. Everything else keeps proxying to the old worker.
// Build 151: recoverable password store + name-based logins.
// The key is derived from the worker's own SESS_KEY with HKDF, so no new secret has to be
// created. KV holds only ciphertext (AES-GCM, random IV per record). Reading it back is
// limited to the owner and admins - the same people who can set it.
const PW_KEY_NAME = "pwenc:v1";
async function pwKey(env) {
  const raw = new TextEncoder().encode(sessKey(env));
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("infinity-hub-pwenc"), info: new TextEncoder().encode("pwenc:v1") },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
/* build 217: the readable copy of a password is encrypted (pwenc:v1, HKDF from SESS_KEY) and
   the ciphertext is what lands in the Sheet as pwe:<login>. The plaintext never touches the
   sheet; the owner can still read it back through pwShow, which decrypts server-side. */
async function pwEncStore(env, email, plain) {
  try {
    const k = await pwKey(env);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(String(plain)));
    const blob = "v1." + b64url(iv) + "." + b64url(new Uint8Array(ct));
    const r = await hubSettingsSet(env, "pwe:" + String(email).toLowerCase(), blob);
    return !!(r && r.ok);
  } catch (e) { return false; }
}
async function pwEncGet(env, email) {
  const em = String(email || "").trim().toLowerCase();
  if (!em) return null;
  try {
    const all = await hubSettingsList(env);
    const enc = all["pwe:" + em];
    if (enc && String(enc).indexOf("v1.") === 0) {
      const parts = String(enc).split(".");
      const k = await pwKey(env);
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64urlToBytes(parts[1]) }, k, b64urlToBytes(parts[2]));
      return { password: new TextDecoder().decode(pt), source: "pwe" };
    }
    /* build 199 rows wrote the plaintext copy to pw:<login>. Read them until they are reset,
       so the owner does not lose sight of a password that is still in use. */
    const plain = all["pw:" + em];
    if (plain) return { password: String(plain), source: "pw" };
  } catch (e) {}
  return null;
}
async function pwStore(env, email, plain, by) {
  /* build 199: passwords live in the Sheet (Hub Settings, key pw:<login>), never in KV.
     KV's daily write limit is what broke login creation, and the owner wants passwords in the sheet. */
  /* build 227b (31 Dec): the readable copy is written ONLY encrypted (pwe:). The plaintext
     fallback is gone - a plaintext password must never land in the Sheet. The login itself
     does not depend on this copy (it checks the salt/hash), so a failed encrypt costs the
     owner's Show button, never the login. */
  try {
    const okEnc = await pwEncStore(env, email, plain);
    return !!okEnc;
  } catch (e) { return false; }
}
async function pwDelete(env, email) {
  try {
    const all = JSON.parse((await env.KV.get(PW_KEY_NAME)) || "{}") || {};
    if (all.users && all.users[String(email).toLowerCase()]) {
      delete all.users[String(email).toLowerCase()];
      await env.KV.put(PW_KEY_NAME, JSON.stringify(all));
    }
  } catch (e) {}
  return true;
}
async function pwRead(env) {
  let all = {};
  try { all = JSON.parse((await env.KV.get(PW_KEY_NAME)) || "{}") || {}; } catch (e) { return {}; }
  const k = await pwKey(env);
  const out = {};
  for (const email of Object.keys(all.users || {})) {
    const rec = all.users[email];
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64urlToBytes(rec.iv) }, k, b64urlToBytes(rec.ct));
      out[email] = { password: new TextDecoder().decode(pt), at: rec.at || null };
    } catch (e) { out[email] = { password: null, at: rec.at || null, error: "cannot decrypt" }; }
  }
  return out;
}
// A login that lives entirely in this worker: name + hashed password for sign-in,
// acl2 record for centres/pages/TL, encrypted copy so the owner can read it back.
async function userAdd(env, uid, payload) {
  const me = await meFor2(env, uid);
  if (!me || (!me.owner && !me.canEdit)) return { ok: false, error: "No access." };
  const p = payload && typeof payload === "object" ? payload : {};
  const name = String(p.name || p.email || "").trim().toLowerCase();
  if (!name) return { ok: false, error: "A name is required." };
  if (!/^[a-z0-9][a-z0-9 ._-]{1,39}$/.test(name)) return { ok: false, error: "Name may use letters, digits, space, dot, dash (2-40 characters)." };
  const pw = String(p.password || "");
  if (pw.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
  const a2 = await acl2Map(env);
  const rec = {
    centres: p.centres === "all" ? "all" : (Array.isArray(p.centres) ? p.centres : []),
    pageCentres: (p.pageCentres && typeof p.pageCentres === "object") ? p.pageCentres : {},
    pages: Array.isArray(p.pages) ? p.pages : [],
    tl: !!p.tl,
    canEdit: !!p.canEdit,
    label: String(p.label || p.name || name)
  };
  a2.users[name] = rec;
  a2.v = 1; a2.updatedAt = new Date().toISOString(); a2.by = uid;
  try { await env.KV.put(ACL2_KEY, JSON.stringify(a2)); } catch (e) {}
  const salt = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const h = await hashV2(pw, salt, 100000);
  try { await env.KV.put("cred:" + name, JSON.stringify({ v: 2, it: 100000, salt: salt, h: h, ver: 1, at: Date.now() })); } catch (e) {}
  try { await pwStore(env, name, pw, uid); } catch (e) {}
  /* build 175: the Sheet is the store, so a login created here is written to its row too
     (centre, pages, pageCentres, tl, canEdit + the same salt/hash). Before this the row
     never existed and the Sheet drifted from KV. */
  let sheetOk = false, sheetErr = null;
  try {
    const wU = await aclSheetWrite(env, aclSheetRecParams(name, {
      centres: rec.centres, pages: rec.pages, pageCentres: rec.pageCentres, tl: rec.tl, canEdit: rec.canEdit,
      salt: salt, hash: h
    }));
    sheetOk = !!(wU && wU.ok);
    if (!sheetOk) sheetErr = (wU && wU.error) || "sheet said no";
  } catch (e) { sheetErr = String((e && e.message) || e); }
  /* build 199: warm the ACL cache right after the write, so the new login's first getMe
     does not sit through a 4 s Apps Script read (that stall is what made sign-in fail). */
  try { if (sheetOk) await aclSheetList(env, true); } catch (e) {}
  return { ok: true, v: { ok: true, name: name, pages: rec.pages.length, centres: rec.centres, sheet: sheetOk, sheetError: sheetErr } };
}

function b64urlToBytes(s) {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = t + "===".slice((t.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) { out[i] = bin.charCodeAt(i); }
  return out;
}
async function hashV2(pass, saltB64, it) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(pass)), { name: "PBKDF2" }, false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: b64urlToBytes(saltB64), iterations: it || 100000, hash: "SHA-256" }, key, 256);
  return b64url(new Uint8Array(bits));
}
async function verifyV2(c, pass) {
  const got = await hashV2(pass, c.salt, c.it);
  const a = String(c.h || "");
  if (a.length !== got.length) { return false; }
  let d = 0;
  for (let i = 0; i < a.length; i++) { d |= a.charCodeAt(i) ^ got.charCodeAt(i); }
  return d === 0;
}

async function mintSession(env, uid) {
  const exp = Date.now() + SESS_TTL_MS;
  const tok = "s1." + b64u(new TextEncoder().encode(uid)) + "." + exp + "." + (await sessSig(env, uid + "." + exp));
  try { await d1SessionAdd(env, tok, uid); } catch (e) {}
  return tok;
}
/* ---- build 313w (1 Jan, main): sessions and revocations live in D1 ----
   KV's 1,000 writes/day cap made logout silently fail (the revoke marker never landed).
   D1's free tier is 100k writes/day. Only session ids and revoke times go here - no lead,
   sale or sheet data. Every call is optional: no binding or a failed query keeps the old
   KV / Cache behaviour. */
const REVC = new Map();   // tid -> {rev:bool, t:ms}
/* build 313z (1 Jan): revoke v2 sits behind a request header until it is proven:
   x-rev-v2: 1 turns on (a) the revoke check before the identity cache, (b) a 45 s identity
   cache, (c) deleting the identity cache entry on signOut. Without the header nothing changes. */
let REV_V2 = true;   /* 1 Jan 21:54: 3 green cycles with ?xrev=1 -> now the default; ?xrev=0 turns it off */
/* build 335i: a tiny global key-value table in D1 for markers that must be visible from every
   edge (KV writes hit the 1,000/day cap, the Cache API is per-colo). */
async function d1MetaPut(env, k, v) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
    await env.DB.prepare("INSERT OR REPLACE INTO hub_meta (k, v) VALUES (?,?)").bind(String(k), String(v)).run();
  } catch (e) {}
}
async function d1MetaGet(env, k) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS hub_meta (k TEXT PRIMARY KEY, v TEXT)").run();
    const r = await env.DB.prepare("SELECT v FROM hub_meta WHERE k=?").bind(String(k)).first();
    return r ? r.v : null;
  } catch (e) { return null; }
}
async function d1Ensure(env) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS hub_sessions (tid TEXT PRIMARY KEY, uid TEXT, issued INTEGER, revoked_at INTEGER)").run();
    return true;
  } catch (e) { return false; }
}
async function d1SessionAdd(env, tok, uid) {
  try {
    if (!env.DB) return false;
    const tid = (await sha(String(tok))).slice(0, 40);
    try {
      await env.DB.prepare("INSERT OR REPLACE INTO hub_sessions (tid, uid, issued, revoked_at) VALUES (?,?,?,NULL)").bind(tid, String(uid), Date.now()).run();
    } catch (e) {
      await d1Ensure(env);
      await env.DB.prepare("INSERT OR REPLACE INTO hub_sessions (tid, uid, issued, revoked_at) VALUES (?,?,?,NULL)").bind(tid, String(uid), Date.now()).run();
    }
    REVC.delete(tid);
    return true;
  } catch (e) { return false; }
}
async function d1Revoke(env, tok) {
  try {
    if (!env.DB) return false;
    const tid = (await sha(String(tok))).slice(0, 40);
    try {
      await env.DB.prepare("UPDATE hub_sessions SET revoked_at=? WHERE tid=?").bind(Date.now(), tid).run();
    } catch (e) {
      await d1Ensure(env);
      await env.DB.prepare("UPDATE hub_sessions SET revoked_at=? WHERE tid=?").bind(Date.now(), tid).run();
    }
    REVC.set(tid, { rev: true, t: Date.now() });
    return true;
  } catch (e) { return false; }
}
async function d1IsRevoked(env, tok) {
  try {
    if (!env.DB) return null;
    const tid = (await sha(String(tok))).slice(0, 40);
    const c = REVC.get(tid);
    if (c && Date.now() - c.t < 60000) return c.rev;
    let row = null;
    try {
      row = await env.DB.prepare("SELECT revoked_at FROM hub_sessions WHERE tid=?").bind(tid).first();
    } catch (e) {
      await d1Ensure(env);
      row = await env.DB.prepare("SELECT revoked_at FROM hub_sessions WHERE tid=?").bind(tid).first();
    }
    const rev = !!(row && row.revoked_at);
    REVC.set(tid, { rev: rev, t: Date.now() });
    if (REVC.size > 500) { const k = REVC.keys().next().value; REVC.delete(k); }
    return rev;
  } catch (e) { return null; }
}
// ---- build 312z: real logout ----
// The session token is a stateless HMAC (uid.exp.sig), so signing out only cleared the
// browser copy: a stolen token kept working until it expired. A revoke marker in the
// per-colo Cache API (never KV - KV writes are capped) makes readSession refuse it.
// TTL = the token's own remaining life, so nothing accumulates.
async function revMark(env, tok) {
  try {
    const h = (await sha(String(tok))).slice(0, 40);
    if (!h) return "";
    return "rev/" + h;
  } catch (e) { return ""; }
}
async function revokeSession(env, tok) {
  try {
    const p = String(tok).split(".");
    if (p.length !== 4) return false;
    const exp = Number(p[2]) || 0;
    const left = Math.min(Math.max(60, Math.floor((exp - Date.now()) / 1000)), 86400);
    const k = await revMark(env, tok);
    if (!k) return false;
    /* KV is the source of truth: the Cache API marker alone was not visible to the next
       request (tested live on 1 Jan - the token still worked a second after signOut).
       Logout is rare, so the write budget is safe. TTL = the token's own remaining life.
       build 313v (1 Jan): when the KV daily write cap is gone the KV put throws, and the
       token stayed valid - that is the "sometimes it does not log out" bug. The revoke is
       now written to the Cache API as well, so the logout still bites in the colo that
       served it; KV catches the rest as soon as a write is possible again. */
    let okKv = false;
    try {
      await env.KV.put("rev:" + String(k).replace("rev/", ""), "1", { expirationTtl: left });
      okKv = true;
    } catch (e) {
      /* fail OPEN for logout, never for access: warn and keep going */
      try { await errPush(env, { t: new Date().toISOString(), fn: "signOut", route: "/api/rpc", msg: "revoke KV write failed: " + String((e && e.message) || e).slice(0, 120) }); } catch (e2) {}
    }
    let okC = false;
    try { await cPut(k, "1", left); okC = true; } catch (e) {}
    /* build 313w: the durable marker is the D1 row */
    const okD1 = await d1Revoke(env, tok);
    return okD1 || okKv || okC;
  } catch (e) { return false; }
}
async function isRevoked(env, tok) {
  try {
    /* build 313w: D1 first - it is the durable store now */
    const d1r = await d1IsRevoked(env, tok);
    if (d1r === true) return true;
    const k = await revMark(env, tok);
    if (!k) return false;
    /* one source of truth: KV. The Cache API marker was written too but a read from it
       was not reliable across requests (getMe answered, getLeadData did not), so the
       double check is gone. */
    try { if (await env.KV.get("rev:" + String(k).replace("rev/", ""))) return true; } catch (e) {}
    /* build 313v: the Cache API marker is the fallback while the KV write cap is gone */
    try { if (await cGet(k)) return true; } catch (e) {}
    return false;
  } catch (e) { return false; }
}
async function readSession(env, tok) {
  if (!tok || String(tok).slice(0, 3) !== "s1.") return null;
  const p = String(tok).split(".");
  if (p.length !== 4) return null;
  const exp = Number(p[2]);
  if (!isFinite(exp) || exp < Date.now()) return null;
  let uid = "";
  try { uid = ub64u(p[1]); } catch (e) { return null; }
  if (!uid) return null;
  if ((await sessSig(env, uid + "." + exp)) !== p[3]) return null;
  if (await isRevoked(env, tok)) return null;
  return uid;
}
// ME is what the page uses for its tabs and owner checks. The old worker builds it
// from the ACL it keeps in KV (props -> acl.v1); cached here so a page costs no KV read.
async function aclMap(env) {
  const hit = await cGet("acl/v1");
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  let acl = null;
  try {
    const raw = await env.KV.get("props");
    const o = JSON.parse(raw || "{}");
    acl = typeof o["acl.v1"] === "string" ? JSON.parse(o["acl.v1"]) : o["acl.v1"] || null;
  } catch (e) { acl = null; }
  if (acl) await cPut("acl/v1", JSON.stringify(acl), 300);
  return acl;
}
async function meFor(env, uid) {
  const acl = await aclMap(env);
  if (!acl) return null;
  const owner = !!OWNER_ALIAS[uid];
  const e = acl[owner ? OWNER_ALIAS[uid] : uid] || null;
  if (!owner && !e) return null;
  const me = { email: uid, owner: owner, pages: owner ? ALL_PAGES.slice() : ((e && e.pages) || []), centres: e ? e.centres : null, canEdit: !!(e && e.canEdit) };
  if (owner || me.canEdit) me.acl = true;
  return me;
}

// ---- build 143 skeleton: ACL layer 2 (not wired into the worker yet) ----
// Merge rules are in /downloads/hub-acl-plan-20261228.md. Nothing here changes a
// page until meFor2 replaces meFor and centresForPage is applied per page.
const ACL2_KEY = "acl2:v1";

async function acl2Map(env) {
  try {
    const raw = await env.KV.get(ACL2_KEY);
    const o = JSON.parse(raw || "null");
    if (o && o.v && o.users && typeof o.users === "object") return o;
  } catch (e) {}
  return { v: 1, updatedAt: null, by: null, users: {} };
}

// Old ACL first, acl2 laid over it. No acl2 record -> the old answer, untouched.

/* ===== build 171: ACL lives in a Google Sheet ("Infinity Hub ACL" / tab "Hub Users") =====
   Sheet is the source of truth; KV acl2 stays as a read-only fallback for one week.
   Reads are cached at the edge for 60 s (the Apps Script call takes ~5 s). */
const ACL_SHEET_URL = "https://script.google.com/macros/s/AKfycby4XFrMt-01o8-CFopNiseaF48eY7IE94UhElhvs-IWj8tByyvgNr0xuVAfYr3AWbRSaA/exec";
function aclSecret(env) {
  /* build 327b (2 Jan): fail-closed. The hardcoded fallback is gone - a missing
     HUB_ACL_SECRET must never silently fall back to a secret that sits in the repo. */
  const s = String((env && env.HUB_ACL_SECRET) || "").trim();
  if (!s) throw new Error("HUB_ACL_SECRET is not set");
  return s;
}
/* build 270: when the ACL list was really read. Kept in memory (per isolate) because the KV
   mirror acl:lastgood is only as fresh as the last KV write, and a capped KV write made a
   fresh sheet read look six days old. cached=true means an edge copy answered and __t says
   when that copy was fetched. */
let ACL_READ = { t: 0, ok: false, cached: false };
async function aclSheetList(env, force, maxAgeMs) {
  const sec = aclSecret(env);
  if (!sec) return null;
  const ck = new Request("https://hub-acl.internal/list", { method: "GET" });
  /* build 271: an edge copy is only used while it can say when it was read. The entry written
     before build 270 has no __t, and it was being served for hours as if it were current.
     No stamp, or a stamp older than maxAgeMs (60 s by default) -> do the real read. */
  const maxAge = (maxAgeMs === undefined || maxAgeMs === null) ? 60000 : maxAgeMs;
  try {
    const c = await caches.open("hublacl");
    const hit = await c.match(ck);
    if (hit && !force) {
      try {
        const o = await hit.json();
        const t = (o && o.__t) || 0;
        const u = (o && o.users) ? o.users : o;
        if (t && (Date.now() - t) < maxAge) { ACL_READ = { t: t, ok: true, cached: true }; return u; }
        if (t && !maxAge) { ACL_READ = { t: t, ok: true, cached: true }; return u; }
      } catch (e) {}
    }
  } catch (e) {}
  /* build 245b (31 Dec 09:53): the ACL read had no timeout and no last-good fallback, so when
     Google Apps Script slowed down (09:32 today) every login stalled and the app said
     "Session ended". The fetch is bounded now and the last successful list is kept in KV, so a
     slow or dead Apps Script still resolves existing users. */
  try {
    const ctl = new AbortController();
    const tmr = setTimeout(function () { ctl.abort(); }, 8000);
    let r;
    try { r = await fetch(ACL_SHEET_URL + "?s=" + encodeURIComponent(sec) + "&a=list", { cf: { cacheTtl: 0 }, signal: ctl.signal }); }
    finally { clearTimeout(tmr); }
    const j = await r.json();
    if (!j || !j.ok) return null;
    const users = {};
    (j.users || []).forEach(function (u) {
      const k = String(u.user || "").trim().toLowerCase();
      if (!k) return;
      users[k] = {
        user: k, salt: String(u.salt || ""), hash: String(u.hash || ""),
        centre: String(u.centre || "").trim(),
        pages: String(u.pages || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean),
        canEdit: u.canEdit === true || String(u.canEdit).toLowerCase() === "true",
        active: !(u.active === false || String(u.active).toLowerCase() === "false"),
        pageCentres: (function () {
          var raw = u.pageCentres;
          if (raw && typeof raw === "object") return raw;
          try { var o = JSON.parse(String(raw || "{}")); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; }
        })(),
        tl: u.tl === true || String(u.tl).toLowerCase() === "true"
      };
    });
    ACL_READ = { t: Date.now(), ok: true, cached: false };
    try { await env.KV.put("acl:lastgood", JSON.stringify({ t: Date.now(), users: users }), { expirationTtl: 2592000 }); } catch (e) {}
    try { const c2 = await caches.open("hublacl"); /* build 269: the header said max-age=300, so the "60 s" list was really five minutes old
       and the page could not tell. 60 s now, which is what the comment above always claimed. */
      const keep = new Response(JSON.stringify({ __t: Date.now(), users: users }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } }); await c2.put(ck, keep); } catch (e) {}
    return users;
  } catch (e) {
    /* Apps Script timed out or errored: serve the last good list so existing users still sign in.
       A user that is not in this list is still rejected - the cache never invents an account. */
    try {
      const raw = await env.KV.get("acl:lastgood");
      if (raw) { const o = JSON.parse(raw); if (o && o.users) { ACL_READ = { t: Number(o.t) || 0, ok: false, cached: false }; return o.users; } }
    } catch (e2) {}
    return null;
  }
}
async function aclSheetPost(env, payload) {
  const sec = aclSecret(env);
  if (!sec) return { ok: false, error: "ACL sheet not configured" };
  try {
    const r = await fetch(ACL_SHEET_URL + "?s=" + encodeURIComponent(sec), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const j = await r.json().catch(function () { return null; });
    try { const c = await caches.open("hublacl"); await c.delete(new Request("https://hub-acl.internal/list", { method: "GET" })); } catch (e) {}
    return (j && j.ok) ? { ok: true, v: j } : { ok: false, error: (j && j.error) || "sheet said no" };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

/* build 172: Apps Script answers POST with a 302 + HTML, so writes go over GET. */
function aclSheetGet(env, params) {
  const sec = aclSecret(env);
  if (!sec) return null;
  const q = ["s=" + encodeURIComponent(sec)];
  Object.keys(params || {}).forEach(function (k) {
    const v = params[k];
    if (v === undefined || v === null) return;
    q.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
  });
  return ACL_SHEET_URL + "?" + q.join("&");
}
async function aclSheetWrite(env, params) {
  const url = aclSheetGet(env, params);
  if (!url) return { ok: false, error: "ACL sheet not configured" };
  try {
    const r = await fetch(url, { cf: { cacheTtl: 0 } });
    const txt = await r.text();
    let j = null;
    try { j = JSON.parse(txt); } catch (e) {}
    try { const c = await caches.open("hublacl"); await c.delete(new Request("https://hub-acl.internal/list", { method: "GET" })); } catch (e) {}
    if (j && j.ok) return { ok: true, v: j };
    return { ok: false, error: (j && j.error) || ("sheet said no (" + String(txt || "").slice(0, 80) + ")") };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
function aclSheetRecParams(email, rec) {
  const r = rec || {};
  const pages = Array.isArray(r.pages) && r.pages.length ? r.pages.join(",") : Object.keys(r.pageCentres || {}).join(",");
  return {
    a: "upsert",
    user: email,
    salt: r.salt !== undefined ? r.salt : undefined,
    hash: r.hash !== undefined ? r.hash : undefined,
    centre: (r.centres === "all" || !r.centres) ? "all" : (Array.isArray(r.centres) ? r.centres.join(",") : String(r.centres)),
    pages: pages,
    canEdit: !!r.canEdit,
    active: r.active === false ? "false" : "true",
    pageCentres: JSON.stringify(r.pageCentres || {}),
    tl: r.tl ? "true" : "false"
  };
}

/* build 173: Hub Settings - month-wise sheet links, stored in the "Hub Settings" tab
   of the same spreadsheet as Hub Users (key | value | updated_at). */
/* build 273 (31 Dec 14:10): the settings list was fetched from Apps Script on EVERY call with
   cacheTtl 0, and one page load asks for it several times (Estimate & Gaps alone asks seven
   times). Each read costs 1-9 s, so a page sat on "reading..." while the same list was fetched
   again and again. The list is now cached at the edge for 60 s, with the last good copy in KV
   for when Apps Script stalls. Writes (settingsSet / settingsDel) drop both. */
const SETTINGS_CK = "https://hub-acl.internal/settings";
let SETTINGS_MEM = { t: 0, v: null };
async function hubSettingsList(env, force) {
  const sec = aclSecret(env);
  if (!sec) return {};
  if (!force && SETTINGS_MEM.v && (Date.now() - SETTINGS_MEM.t) < 60000) return SETTINGS_MEM.v;
  const ck = new Request(SETTINGS_CK, { method: "GET" });
  if (!force) {
    try {
      const c = await caches.open("hublacl");
      const hit = await c.match(ck);
      if (hit) {
        const o = await hit.json();
        if (o && o.v && o.t && (Date.now() - o.t) < 60000) {
          SETTINGS_MEM = { t: o.t, v: o.v };
          return o.v;
        }
      }
    } catch (e) {}
  }
  try {
    const ctl = new AbortController();
    const tmr = setTimeout(function () { ctl.abort(); }, 8000);
    let r;
    try { r = await fetch(ACL_SHEET_URL + "?s=" + encodeURIComponent(sec) + "&a=settings_list", { cf: { cacheTtl: 0 }, signal: ctl.signal }); }
    finally { clearTimeout(tmr); }
    const j = await r.json();
    const out = {};
    ((j && j.settings) || []).forEach(function (x) {
      const k = String(x.key || "").trim();
      if (k) out[k] = String(x.value === undefined || x.value === null ? "" : x.value);
    });
    const t = Date.now();
    SETTINGS_MEM = { t: t, v: out };
    try { await env.KV.put("settings:lastgood", JSON.stringify({ t: t, v: out }), { expirationTtl: 2592000 }); } catch (e) {}
    try {
      const c2 = await caches.open("hublacl");
      await c2.put(ck, new Response(JSON.stringify({ t: t, v: out }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } }));
    } catch (e) {}
    return out;
  } catch (e) {
    try {
      const raw = await env.KV.get("settings:lastgood");
      if (raw) { const o = JSON.parse(raw); if (o && o.v) { SETTINGS_MEM = { t: Number(o.t) || 0, v: o.v }; return o.v; } }
    } catch (e2) {}
    return SETTINGS_MEM.v || {};
  }
}
async function settingsCacheDrop() {
  SETTINGS_MEM = { t: 0, v: null };
  try { const c = await caches.open("hublacl"); await c.delete(new Request(SETTINGS_CK, { method: "GET" })); } catch (e) {}
}
async function hubSettingsSet(env, key, value) {
  const sec = aclSecret(env);
  if (!sec) return { ok: false, error: "ACL sheet not configured" };
  try {
    const url = ACL_SHEET_URL + "?s=" + encodeURIComponent(sec) + "&a=settings_set&key=" + encodeURIComponent(key) + "&value=" + encodeURIComponent(value);
    const r = await fetch(url, { cf: { cacheTtl: 0 } });
    const j = await r.json().catch(function () { return null; });
    try { await settingsCacheDrop(); } catch (e) {}
    return (j && j.ok) ? { ok: true } : { ok: false, error: (j && j.error) || "sheet said no" };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
/* build 229b: setting a key to "" left an empty row behind for every deleted login. The
   Apps Script has a real delete action, so a delete now removes the row instead of blanking it. */
async function hubSettingsDel(env, key) {
  const sec = aclSecret(env);
  if (!sec) return { ok: false, error: "ACL sheet not configured" };
  try {
    const url = ACL_SHEET_URL + "?s=" + encodeURIComponent(sec) + "&a=settings_del&key=" + encodeURIComponent(key);
    const r = await fetch(url, { cf: { cacheTtl: 0 } });
    const j = await r.json().catch(function () { return null; });
    try { await settingsCacheDrop(); } catch (e) {}
    return (j && j.ok) ? { ok: true } : { ok: false, error: (j && j.error) || "sheet said no" };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
function sheetIdFromUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{30,}$/.test(s)) return s;
  return "";
}

async function meFor2(env, uid) {
  const base = await meFor(env, uid);
  const a2 = await acl2Map(env);
  const e2 = a2.users[uid] || null;
  if (!base && !e2) {
    /* build 199: a login created from the Access Control panel now lives only in the Sheet
       (KV writes are off), so a user with no KV record must still be resolved from there. */
    try {
      const shAll0 = await aclSheetList(env, false);
      const sh0 = shAll0 && shAll0[String(uid || "").toLowerCase()];
      if (!sh0 || sh0.active === false) return null;
      const me0 = {
        email: uid, owner: false,
        pages: (sh0.pages || []).slice(),
        centres: (sh0.centre === "all" || !sh0.centre) ? "all" : [sh0.centre],
        canEdit: !!sh0.canEdit, fromSheet: true
      };
      if (sh0.pageCentres && Object.keys(sh0.pageCentres).length) me0.pageCentres = sh0.pageCentres;
      if (sh0.tl) me0.tl = true;
      return me0;
    } catch (e) { return null; }
  }
  const me = base
    ? { email: base.email, owner: base.owner, pages: (base.pages || []).slice(), centres: base.centres, canEdit: base.canEdit }
    : { email: uid, owner: false, pages: [], centres: [], canEdit: false };
  if (e2) {
    if (e2.centres && (Array.isArray(e2.centres) || e2.centres === "all")) me.centres = e2.centres;
    const pc = e2.pageCentres && typeof e2.pageCentres === "object" ? e2.pageCentres : null;
    if (pc) {
      const seen = {};
      (me.pages || []).forEach(function (p) { seen[p] = 1; });
      Object.keys(pc).forEach(function (p) {
        const list = Array.isArray(pc[p]) ? pc[p] : [];
        if (list.length) seen[p] = 1;
      });
      me.pages = Object.keys(seen);
      me.pageCentres = pc;
    }
    // Build 151: a worker-owned login keeps its page list in the acl2 record itself.
    if (Array.isArray(e2.pages) && e2.pages.length) {
      const seen2 = {};
      (me.pages || []).forEach(function (p) { seen2[p] = 1; });
      e2.pages.forEach(function (p) { seen2[p] = 1; });
      me.pages = Object.keys(seen2);
    }
    if (e2.tl) me.tl = true;
  }
  try {
    /* build 171c: KV stays authoritative while writes still go to KV - only ask the Sheet
       (a ~5 s Apps Script call) when KV has no record for this user at all. */
    /* build 172b: the Apps Script read costs ~4 s and that stall was resetting open pages
       (Overview par redirect). Reads stay on the KV mirror (written by every Sheet write);
       the Sheet is asked only when KV has no record for this user. */
    /* build 200: a login created from the panel exists only in the Sheet, and the Apps
       Script read takes ~4 s. The old 1.2 s race returned null for those users, so getMe
       answered "No access." and the page dropped the session right after signing in. */
    let shAll = e2 ? null : await Promise.race([
      aclSheetList(env, false),
      new Promise(function (res) { setTimeout(function () { res(null) }, 7000) })
    ]);
    if (!e2 && !shAll) {
      try { shAll = await aclSheetList(env, true); } catch (e) { shAll = null; }
    }
    if (shAll) {
      const sh = shAll[String(uid || "").toLowerCase()];
      if (sh) {
        if (sh.active === false) return null;
        if (sh.pages && sh.pages.length) me.pages = sh.pages.slice();
        if (sh.centre === "all" || sh.centre === "") me.centres = "all";
        else if (sh.centre) me.centres = [sh.centre];
        me.canEdit = !!sh.canEdit;
        if (sh.pageCentres && Object.keys(sh.pageCentres).length) me.pageCentres = sh.pageCentres;
        if (sh.tl) me.tl = true;
        me.fromSheet = true;
      }
    }
  } catch (e) {}
  if (me.owner || me.canEdit) me.acl = true;
  return me;
}

// Which centres a page may show. null = no restriction (owner, or no acl2 entry).
async function centresForPage(env, uid, page) {
  if (OWNER_ALIAS[uid]) return null;
  const a2 = await acl2Map(env);
  const e2 = a2.users[uid];
  if (!e2) return null;
  const pc = e2.pageCentres || {};
  const list = Array.isArray(pc[page]) ? pc[page] : null;
  if (list && list.length) return list.slice();
  if (e2.centres && e2.centres !== "all") return Array.isArray(e2.centres) ? e2.centres.slice() : null;
  if (e2.centres === "all") return null;
  /* build 175: the record exists but carries no centres (the old acl2Set wiped them on a
     partial save). An empty record must never mean "all centres": ask the Sheet row first,
     and if that has nothing either, deny. */
  try {
    const sh = (await aclSheetList(env, false)) || {};
    const s = sh[uid];
    if (s && s.active !== false) {
      if (s.centre && s.centre !== "all") return [s.centre];
      if (s.centre === "all") return null;
    }
  } catch (e) {}
  return [];
}

async function acl2Get(env, uid) {
  const me = await meFor2(env, uid);
  if (!me || (!me.owner && !me.canEdit)) return { ok: false, error: "not allowed" };
  const a2 = await acl2Map(env);
  /* build 172: the panel shows the Sheet, not the KV copy. Sheet rows are converted to the
     panel's record shape; salt/hash are never included. KV records stay as the fallback. */
  const merged = { v: 1, updatedAt: a2.updatedAt || null, by: a2.by || null, users: {} };
  Object.keys(a2.users || {}).forEach(function (k) { merged.users[k] = a2.users[k]; });
  try {
    const sh = (await aclSheetList(env, false)) || {};
    Object.keys(sh).forEach(function (k) {
      const s = sh[k];
      if (!s || s.active === false) return;
      const rec = merged.users[k] || {};
      merged.users[k] = {
        centres: (s.centre === "all" || !s.centre) ? "all" : [s.centre],
        pages: (s.pages && s.pages.length) ? s.pages : (rec.pages || []),
        pageCentres: (s.pageCentres && Object.keys(s.pageCentres).length) ? s.pageCentres : (rec.pageCentres || {}),
        tl: !!s.tl,
        canEdit: !!s.canEdit,
        label: rec.label || k
      };
    });
  } catch (e) {}
  return { ok: true, v: { acl2: merged, me: { pages: me.pages, centres: me.centres, tl: !!me.tl } } };
}

/* build 268 (31 Dec 12:25): aclList answered here. The Access Control page still calls
   aclList - it used to be the old Apps Script's own function - and since the old worker
   is gone the call fell through to the snapshot path and came back as "Live read is
   failing - the sheet did not answer". The list is now built from the ACL Sheet (one
   cached read, the same 60 s edge cache and KV last-good that sign-in uses) laid over the
   KV acl2 records, so a slow sheet still answers with the last good list. Never an empty
   array: an empty list would show the owner "0 logins" while every login still works. */
function aclEntryOf(k, rec) {
  const r = rec || {};
  const cent = (r.centres === "all" || r.centre === "all") ? "all" : (Array.isArray(r.centres) ? r.centres.slice() : (r.centre ? [String(r.centre)] : []));
  return {
    email: k,
    centre: cent === "all" ? "all" : cent.join(", "),
    centres: cent,
    pages: Array.isArray(r.pages) ? r.pages.slice() : [],
    pageCentres: (r.pageCentres && typeof r.pageCentres === "object") ? r.pageCentres : {},
    tl: !!r.tl,
    canEdit: !!r.canEdit,
    label: r.label || k
  };
}
async function aclListNative(env) {
  const out = {};
  let src = "kv";
  let sh = null;
  /* build 269: the body now says when the list was actually read (readAt/srcAt) and whether
     that read is old (stale). Without a readAt the site worker's edge cache scores this body
     as "no time" and refuses to replace a cached legacy copy with it - that is how a 25 Dec
     list with 6 entries kept being served as fresh. */
  const builtAt = new Date().toISOString();
  let srcAtMs = 0;
  try { sh = await aclSheetList(env, false); } catch (e) { sh = null; }
  if (ACL_READ && ACL_READ.t) {
    srcAtMs = ACL_READ.t;
  } else {
    try {
      const lg = await env.KV.get("acl:lastgood");
      const o = lg ? JSON.parse(lg) : null;
      if (o && o.t) srcAtMs = Number(o.t) || 0;
    } catch (e) {}
  }
  if (sh && Object.keys(sh).length) {
    src = "sheet";
    Object.keys(sh).forEach(function (k) {
      const s = sh[k] || {};
      if (s.active === false) return;
      out[k] = aclEntryOf(k, {
        centres: (s.centre === "all" || !s.centre) ? "all" : [s.centre],
        pages: s.pages, pageCentres: s.pageCentres, tl: s.tl, canEdit: s.canEdit, label: k
      });
    });
  }
  try {
    const a2 = await acl2Map(env);
    Object.keys(a2.users || {}).forEach(function (k) {
      if (out[k]) return;
      const e = aclEntryOf(k, a2.users[k]);
      e.native = true;
      out[k] = e;
    });
  } catch (e) {}
  const entries = Object.keys(out).sort().map(function (k) { return out[k]; });
  if (!srcAtMs) srcAtMs = Date.now(); // the read above succeeded, so it is now
  src = (ACL_READ && ACL_READ.ok) ? (ACL_READ.cached ? "sheet-cache" : "sheet") : "lastgood";
  const srcAt = new Date(srcAtMs).toISOString();
  const stale = (Date.now() - srcAtMs) > 10 * 60 * 1000;
  const centres = ["Malad", "Navi Mumbai", "Pune", "Thane"];
  const groups = {};
  ALL_PAGES.forEach(function (k) { groups[k] = PAGE_LABELS[k] || k; });
  const meta = { entries: entries, count: entries.length, centres: centres, groups: groups, source: src, fromCache: !!(ACL_READ && ACL_READ.cached), readAt: srcAt, srcAt: srcAt, builtAt: builtAt, stale: stale, ageMinutes: Math.round((Date.now() - srcAtMs) / 60000) };
  if (!entries.length) {
    return { ok: false, error: "Access list could not be read - the sheet did not answer and no last good copy is stored. Refresh in a minute.", v: meta };
  }
  return { ok: true, entries: entries, centres: centres, groups: groups, v: meta };
}

// Write, then read back what is actually stored. The old aclSet reported success
// while KV writes were capped, so this returns the stored copy, not an ack.

/* build 176: one place that turns whatever the panel sends into a login id.
   The panel used to hand over an object, which String() turned into "[object object]"
   and the Sheet got a junk row with that name. */
function aclIdOf(x) {
  let v = x;
  for (let i = 0; i < 4 && v && typeof v === "object"; i++) {
    v = (v.email !== undefined) ? v.email : (v.user !== undefined ? v.user : (v.id !== undefined ? v.id : null));
  }
  const id = String(v == null ? "" : v).trim().toLowerCase();
  if (!id || id === "[object object]" || id.indexOf("[object ") === 0) return "";
  if (!/^[a-z0-9][a-z0-9 ._@-]{1,60}$/.test(id)) return "";
  return id;
}
async function acl2Set(env, uid, payload) {
  const me = await meFor2(env, uid);
  if (!me || (!me.owner && !me.canEdit)) return { ok: false, error: "not allowed" };
  const p = payload && typeof payload === "object" ? payload : {};
  const a2 = await acl2Map(env);
  const email = aclIdOf(p.email);
  if (!email) return { ok: false, error: "no email" };
  const shNowRaw = await aclSheetList(env, true);
  /* build 175: never write a row when the Sheet read failed - salt/hash would come back
     empty and the write would wipe the stored password hash. */
  if (shNowRaw === null) return { ok: false, error: "Sheet read failed - nothing written. Try again." };
  const shNow = shNowRaw || {};
  const cur = shNow[email] || {};
  if (p.remove) {
    delete a2.users[email];
  } else {
    /* build 175: MERGE, never replace. The panel saves in two calls (aclSet with
       centres/pages/canEdit/password, then acl2Set with pageCentres/tl). Replacing the
       record on the second call wiped what the first had just written: a new login ended
       up with no centres, and centresForPage then applied no restriction at all. */
    const rec = Object.assign({}, a2.users[email] || {});
    if (!rec.centres && cur.centre) rec.centres = (cur.centre === "all") ? "all" : [cur.centre];
    if ((!rec.pages || !rec.pages.length) && cur.pages && cur.pages.length) rec.pages = cur.pages.slice();
    if ((!rec.pageCentres || !Object.keys(rec.pageCentres || {}).length) && cur.pageCentres) rec.pageCentres = cur.pageCentres;
    if (!rec.label && cur.label) rec.label = cur.label;
    if (p.centres !== undefined) rec.centres = p.centres;
    if (p.pageCentres && typeof p.pageCentres === "object") rec.pageCentres = p.pageCentres;
    if (Array.isArray(p.pages)) rec.pages = p.pages;
    if (p.tl !== undefined) rec.tl = !!p.tl;
    if (p.canEdit !== undefined) rec.canEdit = !!p.canEdit;
    if (p.label) rec.label = String(p.label);
    rec.label = rec.label || email;
    a2.users[email] = rec;
  }
  a2.v = 1; a2.updatedAt = new Date().toISOString(); a2.by = uid;
  /* build 172: the Sheet is the store; KV acl2 is mirrored so the hot read path stays local. */
  if (p.remove) {
    const del = await aclSheetWrite(env, { a: "delete", user: email });
    try { await env.KV.put(ACL2_KEY, JSON.stringify(a2)); } catch (e) {}
    /* build 175: removing a login also removes its password, otherwise it can still sign in
       from the KV credential after the row is gone. */
    try { await env.KV.delete("cred:" + email); } catch (e) {}
    try { await pwDelete(env, email); } catch (e) {}
    if (!del.ok) return { ok: false, error: "sheet delete failed: " + del.error };
    return { ok: true, v: { stored: null, removed: true, sheet: true } };
  }
  const rec2 = a2.users[email] || {};
  const params = aclSheetRecParams(email, {
    centres: rec2.centres, pages: rec2.pages, pageCentres: rec2.pageCentres, tl: rec2.tl, canEdit: rec2.canEdit,
    salt: cur.salt || undefined, hash: cur.hash || undefined
  });
  const w = await aclSheetWrite(env, params);
  if (!w.ok) return { ok: false, error: "sheet write failed: " + w.error };
  /* mirror into KV acl2 so the hot read path stays local and fast */
  try { await env.KV.put(ACL2_KEY, JSON.stringify(a2)); } catch (e) {}
  const after = (await aclSheetList(env, true)) || {};
  return { ok: true, v: { stored: after[email] || null, readBack: !!after[email], sheet: true } };
  /* unreachable: KV write kept below for reference during the switch-over week */
  try {
    await env.KV.put(ACL2_KEY, JSON.stringify(a2));
  } catch (e) {
    return { ok: false, error: "kv write failed: " + String((e && e.message) || e) };
  }
  // Build 153: KV reads are eventually consistent, so an immediate read-back can miss a
  // write that did land - that is what made the panel say "page centres save nahi hue: ?"
  // while the record was in fact stored. Give it a moment, then trust the write itself.
  let stored = null;
  for (let i = 0; i < 3 && !stored; i++) {
    await new Promise(function (r) { setTimeout(r, i === 0 ? 600 : 900); });
    const back = await acl2Map(env);
    stored = (back.users || {})[email] || null;
  }
  if (stored) return { ok: true, v: { stored: stored, readBack: true } };
  return { ok: !!p.remove, saved: true, readBack: false, v: { stored: null, note: "written; the read-back is lagging" } };
}


// The old worker scopes every answer by the session token; we key snapshots by
// the user id behind that token, cached for 12 h.
async function identity(env, tok) {
  if (!tok) return null;
  const own = await readSession(env, tok);
  if (own) return own;
  if (REV_V2) { try { if (await isRevoked(env, tok)) return null; } catch (e) {} }
  const h = (await sha(tok)).slice(0, 24);
  const key = "id2:" + h;
  const cHit = await cGet("id/" + h);
  if (cHit) return cHit;
  const cached = await env.KV.get(key);
  if (cached) {
    try {
      const u = JSON.parse(cached).uid || null;
      if (u) await cPut("id/" + h, u, REV_V2 ? 45 : 600);
      return u;
    } catch (e) {}
  }
  try {
    const r = await callUpstream(JSON.stringify({ fn: "getMe", args: [tok] }), 8000);
    const p = JSON.parse(r.text);
    const v = (p && p.v) || {};
    const uid = p && p.ok ? v.email || v.uid || v.id || v.user || v.name || null : null;
    if (uid) { await cPut("id/" + h, uid, 600); await kvPutSafe(env, key, JSON.stringify({ uid }), { expirationTtl: 43200 }); }
    return uid;
  } catch (e) {
    return null;
  }
}

async function onRequest(context) {
  const { request } = context;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  if (request.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  const body = await request.text();
  let j = null;
  try {
    j = JSON.parse(body);
  } catch (e) {
    return json({ ok: false, error: "bad json" }, 400);
  }
  const fn = String(j.fn || "");
  const args = Array.isArray(j.args) ? j.args : [];
  const tok = typeof args[0] === "string" ? args[0] : "";
  const waitUntil = context.waitUntil.bind(context);
  FSTAT.fn = fn; FSTAT.t0 = Date.now();
  try { waitUntil(FSTAT.flush(context.env)); } catch (e) {}

  /* build 317: the session gate. Default-deny, see PUB_FNS above. A missing, forged, expired
     or revoked token gets the same answer every data function already used: "No access." */
  try {
    const _secOk = secretFn(fn) && (warmOk(context.env, tok) || cronOk(context.env, request));
    if (!_secOk && !PUB_FNS.has(fn)) {
      const _uidG = await readSession(context.env, tok);
      if (!_uidG) return json({ ok: false, error: "No access." }, 200);
    }
  } catch (e) {
    return json({ ok: false, error: "No access." }, 200);
  }

  // kvAdmin (owner only): storage report and cleanup. actions: report | purgePrefix | purgeKey
  if (fn === "kvAdmin") {
    try {
      const uid0 = await readSession(context.env, tok);
      if (!uid0) return json({ ok: false, error: "No access." }, 200);
      const me0 = await meFor2(context.env, uid0);
      if (!me0 || !me0.owner) return json({ ok: false, error: "No access." }, 200);
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const action = String(a2.action || "report");
      if (action === "purgePrefix") {
        let cursor = null, n = 0;
        do {
          const l = await context.env.KV.list({ prefix: String(a2.prefix || ""), limit: 200, cursor: cursor || undefined });
          for (const k of (l.keys || [])) { try { await context.env.KV.delete(k.name); n++; } catch (e) {} }
          cursor = l.list_complete ? null : l.cursor;
        } while (cursor);
        return json({ ok: true, v: { deleted: n } }, 200);
      }
      if (action === "purgeKey") {
        try { await context.env.KV.delete(String(a2.key || "")); } catch (e) {}
        return json({ ok: true, v: { deleted: String(a2.key || "") } }, 200);
      }
      const out = {};
      for (const prefix of ["lg:", "lgs:", "snap2:", "snap:", "cred:"]) {
        let cursor = null, count = 0, bytes = 0, big = [];
        do {
          const l = await context.env.KV.list({ prefix: prefix, limit: 200, cursor: cursor || undefined });
          for (const k of (l.keys || [])) {
            count++;
            if (prefix === "lg:") {
              try { const v = await context.env.KV.get(k.name); bytes += v ? v.length : 0; if (v && v.length > 200000) big.push([k.name, v.length]); } catch (e) {}
            }
          }
          cursor = l.list_complete ? null : l.cursor;
        } while (cursor);
        out[prefix] = { count: count, bytes: bytes, big: big };
      }
      return json({ ok: true, v: out }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  /* build 282: KV backup + restore test (owner only).
     Hub ka sab kuch KV me hai - props (settings + ACL v1), acl2:v1, lg:/lgs: (logins +
     sessions), cred: (service account), tl:/sheet ids. Yahan tak koi backup nahi tha.
     action "run"    : har live key ko bak:<YYYY-MM-DD>:<key> me copy karta hai aur 3 din se
                       purane backup hata deta hai. Live keys ko chhua nahi jata.
     action "verify" : aaj ke backup se 5 keys utha kar rst:<key> me likhta hai, wapas padh kar
                       value compare karta hai, phir rst: hata deta hai. Live ko chhua nahi.
     action "restore": bak:<date>: se live key par wapas likhta hai - sirf explicit keys list
                       par, owner ke bulane par. Kabhi khud nahi chalta. */
  if (fn === "kvBackup") {
    try {
      /* uid is not initialised this far up the dispatch, so the token is read here. */
      const uidB = await readSession(context.env, tok);
      if (!uidB) return json({ ok: false, error: "No access." }, 200);
      const meB = await meFor2(context.env, uidB);
      if (!meB || !meB.owner) return json({ ok: false, error: "No access." }, 200);
      const aB = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const actB = String(aB.action || "run");
      const dayB = String(aB.date || new Date().toISOString().slice(0, 10));
      const skipB = function (k) { return k.indexOf("bak:") === 0 || k.indexOf("rst:") === 0; };
      if (actB === "run") {
        let cursor = null, copied = 0, bytes = 0, failed = 0;
        do {
          const l = await context.env.KV.list({ limit: 200, cursor: cursor || undefined });
          for (const k of (l.keys || [])) {
            if (skipB(k.name)) continue;
            try {
              const v = await context.env.KV.get(k.name);
              if (v == null) continue;
              await context.env.KV.put("bak:" + dayB + ":" + k.name, v);
              copied++; bytes += v.length;
            } catch (e) { failed++; }
          }
          cursor = l.list_complete ? null : l.cursor;
        } while (cursor);
        let purged = 0;
        try {
          const days = new Set();
          let c2 = null;
          do {
            const l2 = await context.env.KV.list({ prefix: "bak:", limit: 200, cursor: c2 || undefined });
            for (const k of (l2.keys || [])) { const d = k.name.split(":")[1] || ""; if (d && d !== dayB) days.add(d); }
            c2 = l2.list_complete ? null : l2.cursor;
          } while (c2);
          const sorted = Array.from(days).sort();
          const drop = sorted.slice(0, Math.max(0, sorted.length - 2));
          for (const d of drop) {
            let c3 = null;
            do {
              const l3 = await context.env.KV.list({ prefix: "bak:" + d + ":", limit: 200, cursor: c3 || undefined });
              for (const k of (l3.keys || [])) { try { await context.env.KV.delete(k.name); purged++; } catch (e) {} }
              c3 = l3.list_complete ? null : l3.cursor;
            } while (c3);
          }
        } catch (e) {}
        return json({ ok: true, v: { date: dayB, copied: copied, bytes: bytes, failed: failed, purged: purged } }, 200);
      }
      if (actB === "verify") {
        const want = Array.isArray(aB.keys) && aB.keys.length ? aB.keys.slice(0, 8) : null;
        let c4 = null; const picked = [];
        const need = want ? want.length : 5;
        do {
          const l4 = await context.env.KV.list({ prefix: "bak:" + dayB + ":", limit: 200, cursor: c4 || undefined });
          for (const k of (l4.keys || [])) {
            const orig = k.name.slice(("bak:" + dayB + ":").length);
            if (want && want.indexOf(orig) < 0) continue;
            picked.push(k.name);
            if (picked.length >= need) break;
          }
          c4 = l4.list_complete ? null : l4.cursor;
        } while (c4 && picked.length < need);
        const res = [];
        for (const bk of picked.slice(0, need)) {
          const orig = bk.slice(("bak:" + dayB + ":").length);
          try {
            const v1 = await context.env.KV.get(bk);
            await context.env.KV.put("rst:" + orig, v1 == null ? "" : v1);
            const v2 = await context.env.KV.get("rst:" + orig);
            await context.env.KV.delete("rst:" + orig);
            res.push({ key: orig, bytes: v1 ? v1.length : 0, match: v1 === v2 });
          } catch (e) { res.push({ key: orig, match: false, error: String((e && e.message) || e) }); }
        }
        return json({ ok: true, v: { date: dayB, checked: res.length, allMatch: res.length > 0 && res.every(function (r) { return r.match === true; }), items: res } }, 200);
      }
      if (actB === "restore") {
        const keys = Array.isArray(aB.keys) ? aB.keys : [];
        if (!keys.length) return json({ ok: false, error: "restore ke liye keys list chahiye." }, 200);
        const done = [];
        for (const k of keys) {
          try {
            const v = await context.env.KV.get("bak:" + dayB + ":" + k);
            if (v == null) { done.push({ key: k, restored: false, why: "backup me nahi hai" }); continue; }
            await context.env.KV.put(String(k), v);
            done.push({ key: k, restored: true, bytes: v.length });
          } catch (e) { done.push({ key: k, restored: false, why: String((e && e.message) || e) }); }
        }
        return json({ ok: true, v: { date: dayB, done: done } }, 200);
      }
      return json({ ok: false, error: "action run | verify | restore" }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  // storage (owner only): KV key counts and bytes by prefix.
  if (fn === "storage") {
    try {
      const uid0 = await readSession(context.env, tok);
      if (!uid0) return json({ ok: false, error: "No access." }, 200);
      const me0 = await meFor2(context.env, uid0);
      if (!me0 || !me0.owner) return json({ ok: false, error: "No access." }, 200);
      const out = {};
      for (const prefix of ["lg:", "lgs:", "snap2:", "snap:", "cred:"]) {
        let cursor = null, count = 0, bytes = 0, big = [];
        do {
          const l = await context.env.KV.list({ prefix: prefix, limit: 200, cursor: cursor || undefined });
          for (const k of (l.keys || [])) {
            count++;
            if (prefix === "lg:") {
              try { const v = await context.env.KV.get(k.name); bytes += v ? v.length : 0; if (v && v.length > 200000) big.push([k.name, v.length]); } catch (e) {}
            }
          }
          cursor = l.list_complete ? null : l.cursor;
        } while (cursor);
        out[prefix] = { count: count, bytes: bytes, big: big };
      }
      return json({ ok: true, v: out }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  // One-off purge (build 15): deletes keys under an explicit prefix only.
  // Guarded; dry-run unless confirm is passed. Used for the legacy "snap:" keys.
  if (fn === "__kvpurge") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const prefix = String(a2.prefix || "");
    const allowed = ["snap:"];
    if (allowed.indexOf(prefix) < 0) return json({ ok: false, error: "prefix not allowed" }, 200);
    const confirm = a2.confirm === true;
    let cursor = undefined, scanned = 0, deleted = 0;
    const sample = [];
    try {
      for (let page = 0; page < 10; page++) {
        const l = await context.env.KV.list({ prefix, limit: 1000, cursor });
        for (const k of l.keys || []) {
          scanned++;
          if (sample.length < 5) sample.push(k.name.slice(0, 50));
          if (confirm) {
            await context.env.KV.delete(k.name);
            deleted++;
          }
        }
        if (l.list_complete) break;
        cursor = l.cursor;
      }
      return json({ ok: true, v: { prefix, scanned, deleted, dryRun: !confirm, sample } });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e), v: { scanned, deleted } }, 200);
    }
  }

  // Build 112: one-off read-only sheet diagnostic. Answers "what does the Sheets API
  // say about the Lead workbook right now": tab titles, header row, or the exact error.
  // Build 118: "Refresh now" - drop the native sheet caches so the next call reads
  // the sheet again. Guarded; only cache tombstones are written.
  if (fn === "__fstat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const hours = Math.max(1, Math.min(24, Number(args[1] || 3)));
    const res = { hours: [], live: FSTAT.data };
    const now = new Date(Date.now() + 19800000);
    for (let i = 0; i < hours; i++) {
      const h = new Date(now.getTime() - i * 3600000).toISOString().slice(0, 13);
      let v = null;
      try { const raw = await context.env.KV.get("fstat:" + h); if (raw) v = JSON.parse(raw); } catch (e) {}
      res.hours.push({ hour: h, data: v });
    }
    return json({ ok: true, v: res }, 200);
  }
  if (fn === "__lgdiag") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const out2 = {};
    for (const k of ["ledger", "lagg", "laagg", "sales2"]) {
      let mem = LGS.get(k) || null;
      if (!mem) { try { const raw = await context.env.KV.get("lgs:" + k); if (raw) mem = JSON.parse(raw); } catch (e) {} }
      let age = null;
      try { const c = await lgGet(context.env, k); if (c) age = Math.round((Date.now() - (c.t || 0)) / 1000); } catch (e) {}
      out2[k] = { last: mem, age: age };
    }
    return json({ ok: true, v: out2 }, 200);
  }
  if (fn === "__refreshNow") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const keys = ["natlead/v3", "natsales/v2", "natlov/v1", "natsalesrep/v1", "natdash/v2", "ledger/v1", "lagg/v1", "laagg/v1"];
    const done = [];
    for (let i = 0; i < keys.length; i++) {
      try { await cPut(keys[i], JSON.stringify({ t: 0 }), 5); done.push(keys[i]); } catch (e) {}
    }
    // Build 129: the stale-serve copies live under their own keys (lg/<key> in the
    // Cache API, lg:<key> in KV, plus this isolate's memory). Without this the button
    // cleared the old caches but the page kept serving the same copy.
    const lgKeys = ["ledger", "lagg", "laagg", "sales2", "lov2", "attdc2"];
    for (let i = 0; i < lgKeys.length; i++) {
      const k = lgKeys[i];
      try { await caches.default.delete(ckey("lg/" + k)); } catch (e) {}
      try { await context.env.KV.delete("lg:" + k); } catch (e) {}
      try { LGS.delete(k); } catch (e) {}
      done.push("lg/" + k);
    }
    // Build 130: the config reads are served from per-user snapshot copies
    // (snap2:<uid>:<fn>:...). Dropping them is what makes the button refresh those too.
    const cfgFns = ["getDashboardTargets", "getRunRateConfig", "getProspectConfig"];
    try {
      const lst = await context.env.KV.list({ prefix: "snap2:", limit: 1000 });
      for (const k of lst.keys || []) {
        const parts = String(k.name).split(":");
        if (parts.length >= 4 && cfgFns.indexOf(parts[2]) >= 0) {
          try { await context.env.KV.delete(k.name); done.push(k.name.slice(0, 40)); } catch (e) {}
          try { await caches.default.delete(ckey("snap/" + k.name)); } catch (e) {}
        }
      }
    } catch (e) {}
    // Build 131: per-user copies (agent funnel) live under lg:afun-<uid>-<args>.
    try {
      const l2 = await context.env.KV.list({ prefix: "lg:afun-", limit: 1000 });
      const l3 = await context.env.KV.list({ prefix: "lg:px-", limit: 1000 });
      for (const k of l3.keys || []) {
        try { await context.env.KV.delete(k.name); done.push(String(k.name).slice(0, 36)); } catch (e) {}
        try { await caches.default.delete(ckey(String(k.name).replace(/^lg:/, "lg/"))); } catch (e) {}
      }
      for (const k of l2.keys || []) {
        try { await context.env.KV.delete(k.name); done.push(String(k.name).slice(0, 36)); } catch (e) {}
        try { await caches.default.delete(ckey(String(k.name).replace(/^lg:/, "lg/"))); } catch (e) {}
      }
    } catch (e) {}
    return json({ ok: true, v: { cleared: done, at: new Date().toISOString() } }, 200);
  }
  // Build 116 probe: the exact body a very old snapshot would serve, so the message
  // can be checked without waiting for a real 12 h outage. Read-only.
  if (fn === "__stalecheck") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const hrs = Number((args[1] && args[1].hours) || 13);
    const t0 = Date.now() - hrs * 3600 * 1000;
    return json({ ok: true, v: { hours: hrs, body: staleHardBody("getLeadOverview", t0, hrs * 3600 * 1000) } }, 200);
  }
  if (fn === "__sheetdiag") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const book = String(a2.book || LEAD_BOOK);
    const out2 = { book: book };
    try {
      const meta = await sheetMeta(context.env, book);
      out2.title = (meta.properties && meta.properties.title) || "";
      out2.tabs = (meta.sheets || []).map((s) => (s.properties && s.properties.title) || "");
    } catch (e) { out2.metaError = String((e && e.message) || e); }
    const ranges = a2.ranges || ["' New lead'!A1:AZ2", "'Repeat Lead'!A1:AZ2", "'Sales File'!A1:AZ2"];
    out2.reads = [];
    for (let i = 0; i < ranges.length; i++) {
      try {
        const rows = await readRange(context.env, book, ranges[i]);
        out2.reads.push({ range: ranges[i], rows: (rows || []).length, hdr: (rows[0] || []).slice(0, 70) });
      } catch (e) {
        out2.reads.push({ range: ranges[i], error: String((e && e.message) || e) });
      }
    }
    if (a2.lead) {
      try {
        const v = await nativeLeadPayload(context.env);
        out2.lead = { nw: v.nw.length, rp: v.rp.length, dictC: (v.dict.c || []).length, counts: v.counts, cc: v.cc };
      } catch (e) { out2.leadError = String((e && e.message) || e); }
    }
    return json({ ok: true, v: out2 }, 200);
  }

  // Read-only KV inventory (build 14): names, sizes, per-prefix totals.
  // Used to answer "what is stored in KV" without touching anything.
  // Build 158 TEMP: create/remove a throwaway login so page speed can be measured end to
  // end without the owner's password. Remove these two handlers once the measurement is in.
  
  
  // Build 156: dry-run of userAdd's validation. Writes nothing, needs no session - so the
  // owner's exact payload can be checked without touching the live ACL.
  if (fn === "__userTest") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const p = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const name = String(p.name || "").trim().toLowerCase();
    const pw = String(p.password || "");
    const checks = [
      { check: "name present", ok: !!name },
      { check: "name pattern (letters, digits, space, dot, dash, 2-40)", ok: /^[a-z0-9][a-z0-9 ._-]{1,39}$/.test(name), got: name },
      { check: "password at least 6 characters", ok: pw.length >= 6, got: pw.length },
      { check: "at least one page", ok: Array.isArray(p.pages) && p.pages.length > 0, got: Array.isArray(p.pages) ? p.pages.length : typeof p.pages },
      { check: "centres set", ok: p.centres === "all" || (Array.isArray(p.centres) && p.centres.length > 0), got: p.centres }
    ];
    return json({ ok: true, v: { wouldSucceed: checks.every(function (c) { return c.ok; }), checks: checks } }, 200);
  }
  // Build 152: read-only dump of the acl2 record (who has which pages/centres).
  
  /* build 228b: read-only key listing, so the owner can see exactly which cred:/tl:/pw: rows
     exist without touching them. Nothing is deleted here. */
  /* build 229b: owner-only one-off cleanup - removes setting rows for a list of keys. */
  if (fn === "__settingsDel") {
    const sdUid = await readSession(context.env, tok);
    const meSD = sdUid ? await meFor2(context.env, sdUid) : null;
    if (!meSD || !meSD.owner) return json({ ok: false, error: "No access." }, 200);
    const keys = Array.isArray((args[1] || {}).keys) ? args[1].keys : [];
    const done = [], failed = [];
    for (const k of keys.slice(0, 60)) {
      const r1 = await hubSettingsDel(context.env, String(k));
      (r1 && r1.ok) ? done.push(k) : failed.push(k);
    }
    return json({ ok: true, v: { done: done.length, failed: failed.length, failedKeys: failed.slice(0, 20) } }, 200);
  }
  /* build 242b (31 Dec 09:28): getDashboardTargets was coming from the dead upstream worker
     (1.7-7.4 s, and only while an old snapshot lived). The targets are in the dashboard sheet's
     "Dashboard Saved Data" tab under "1. AGENT TARGETS (sales count)": Month (Excel serial),
     Agent Code, Agent Name, Centre, TL, Target. Read natively, cached 10 min. */
  if (fn === "getDashboardTargets") {
    const tuid = await readSession(context.env, tok);
    if (!tuid) return json({ ok: false, error: "No access." }, 200);
    const tkey = new Request("https://hub-cache.internal/targets/v1");
    try {
      const hit = await caches.default.match(tkey);
      if (hit) { const t = await hit.text(); return new Response(t, { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) }); }
    } catch (e) {}
    let targets = {}, nrows = 0;
    try {
      const rows = await readRange(context.env, SHEET_DASH, "'Dashboard Saved Data'!A1:F3000");
      let start = -1;
      for (let i = 0; i < rows.length; i++) {
        const c0 = String((rows[i] || [])[0] === undefined ? "" : (rows[i] || [])[0]);
        if (/agent\s*targets/i.test(c0)) { start = i + 1; break; }
      }
      if (start < 0) return json({ ok: false, error: "Targets section not found in Dashboard Saved Data" }, 200);
      let hi = start;
      while (hi < rows.length && !/month/i.test(String((rows[hi] || [])[0] === undefined ? "" : (rows[hi] || [])[0]))) hi++;
      for (let i = hi + 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const mo = r[0], code = String(r[1] === undefined || r[1] === null ? "" : r[1]).trim();
        const val = Number(String(r[5] === undefined || r[5] === null ? "" : r[5]).replace(/,/g, ""));
        if (!code || !isFinite(val)) { if (!code && !String(r[2] || "").trim()) break; continue; }
        let d = serDate(mo);
        if (!d && typeof mo === "string" && /^\d{4}-\d{2}/.test(mo)) d = new Date(mo + "-01T00:00:00Z");
        if (!d) continue;
        targets[ymKey(d) + "|code:" + code] = { value: val, rev: 1, updatedAt: new Date().toISOString() };
        nrows++;
      }
    } catch (e) {
      return json({ ok: false, error: "Targets read failed: " + String((e && e.message) || e) }, 200);
    }
    const body = JSON.stringify({ ok: true, v: { age: 0, targets: targets, canEdit: !!OWNER_ALIAS[tuid], readAt: new Date().toISOString() } });
    try { waitUntil(caches.default.put(tkey, new Response(body, { headers: { "content-type": "application/json", "cache-control": "max-age=600" } }))); } catch (e) {}
    return new Response(body, { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
  }
  if (fn === "__range") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const sid = String((args[1] && args[1].sheet) || SHEET_DASH);
      const rng = String((args[1] && args[1].range) || "A1:Z20");
      const rows = await readRange(context.env, sid, rng);
      return json({ ok: true, v: { range: rng, rows: (rows || []).slice(0, 40) } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  /* build 248b (31 Dec 10:02): owner-only health check behind the AI checker card on Overview.
     It compares numbers that come from two different places and reports the difference with the
     agents behind it. Cached 10 minutes; never throws. */
  if (fn === "getHealthCheck") {
    const hcUid = await readSession(context.env, tok);
    if (!hcUid || !OWNER_ALIAS[hcUid]) return json({ ok: false, error: "No access." }, 200);
    const hcKey = new Request("https://hub-cache.internal/healthcheck/v6-265b");
    try {
      const hitHc = await caches.default.match(hcKey);
      if (hitHc) { const tHc = await hitHc.text(); return new Response(tHc, { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) }); }
    } catch (e) {}
    const checks = [];
    let salesTotal = 0, salesA = {}, salesAN = {};
    try {
      const sn = await nativeSalesCached(context.env);
      Object.keys(sn.sales || {}).forEach(function (k) { salesTotal += sn.sales[k] || 0; });
      salesA = sn.salesA || {};
      salesAN = sn.salesAN || {};
    } catch (e) {}
    let paidTotal = 0, prosCount = 0, dcTotal = 0, paidA = {}, comTotal = 0, leadsTotal = 0, centresRead = 0;
    try {
      const cs = ["Malad", "Navi Mumbai", "Pune", "Thane"];
      for (let i = 0; i < cs.length; i++) {
        const pv = await nativeAgentFunnelPros(context.env, { centre: cs[i] });
        /* build 258b (31 Dec): the card now reads the sheet's own grand totals, the same numbers
           the Prospect and AGT pages show. It used to add up the per-agent rows, which exclude
           inactive counselors, so the card and the pages disagreed. */
        if (pv && pv.totals) {
          centresRead++;
          paidTotal += pv.totals.mtd || 0;
          comTotal += pv.totals.com || 0;
          dcTotal += pv.totals.dc || 0;
          leadsTotal += pv.totals.leads || 0;
        }
        (pv.pros || []).forEach(function (r) {
          prosCount += r[2] || 0;
          const p = r[7] || 0;
          if (p) { const k = String(r[1] || "").trim().toLowerCase(); paidA[k] = (paidA[k] || 0) + p; }
        });
      }
    } catch (e) {}
    let leadTotal = 0;
    try { const lp = await nativeAgentFunnelLead(context.env, {}); leadTotal = (lp.lead || []).reduce(function (a, r) { return a + (r[2] || 0); }, 0); } catch (e) {}
    const hcNorm = function (x) { return String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
    const salesByName = {};
    Object.keys(salesA || {}).forEach(function (k) {
      const nm = hcNorm(salesAN[k]);
      if (nm) salesByName[nm] = (salesByName[nm] || 0) + (salesA[k] || 0);
    });
    const paidN = {};
    Object.keys(paidA).forEach(function (nm) { const k2 = hcNorm(nm); if (k2) paidN[k2] = (paidN[k2] || 0) + (paidA[nm] || 0); });
    const diffs = [];
    Object.keys(paidN).forEach(function (nm) {
      const p = paidN[nm], sv = salesByName[nm] || 0;
      if (p > sv) diffs.push({ agent: nm, paid: p, sales: sv, diff: p - sv });
    });
    diffs.sort(function (a, b) { return b.diff - a.diff; });
    checks.push({
      id: "paid_vs_sales", kind: "data", label: "Prospect paid vs Sales ledger",
      a: paidTotal, b: salesTotal, diff: paidTotal - salesTotal, ok: paidTotal === salesTotal,
      note: diffs.length ? (diffs.length + " agents me paid > sales · prospect sheet " + paidTotal + " vs ledger " + salesTotal) : "dono barabar",
      detail: diffs.slice(0, 25)
    });
    checks.push({
      id: "lead_total", label: "Lead Book total (Dec)", a: leadTotal, b: leadTotal, diff: 0, ok: leadTotal > 0,
      note: leadTotal > 0 ? "Lead Book se padha" : "Lead Book khaali/read fail", detail: []
    });
    checks.push({
      id: "prospect_dc", label: "Prospect + DC totals (sheet grand totals)", a: comTotal, b: dcTotal, diff: 0,
      ok: centresRead === 4 && comTotal > 0,
      note: centresRead === 4 ? ("4/4 centre padhe · leads " + leadsTotal) : (centresRead + "/4 centre padhe"),
      detail: []
    });
    /* build 263b (31 Dec): a difference between the Prospect sheet and the Sales File is a data-entry
       gap, not a broken page. It is reported (amber) but it does not make the page "not matching". */
    const bad = checks.filter(function (c) { return !c.ok && c.kind !== "data"; }).length;
    const body = JSON.stringify({ ok: true, v: { at: new Date().toISOString(), allMatch: bad === 0, bad: bad, checks: checks } });
    /* build 265b (31 Dec): never cache a run where a centre failed - a partial result would sit in
       the cache for ten minutes and the card would keep showing it after the sheets recovered. */
    if (centresRead === 4) { try { waitUntil(caches.default.put(hcKey, new Response(body, { headers: { "content-type": "application/json", "cache-control": "max-age=600" } }))); } catch (e) {} }
    return new Response(body, { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
  }
  if (fn === "__warmProspect") {
    // build 251b: the Prospect payload is LIVE by rule (60 s cache), so it goes cold after a
    // minute. The per-minute cron hits this instead of the full __warm, which is too heavy
    // to run every minute. It only rebuilds and stores the same cache entries the page reads.
    const okP = warmOk(context.env, args[0]) || cronOk(context.env, context.request);
    if (!okP) return json({ ok: false, error: "No access." }, 200);
    const done = [];
    /* build 316f: ek invocation me saare centres warm karne se subrequest limit toot jati thi
       ("Too many subrequests by single Worker invocation") aur aakhri centre (Thane) fail hota
       tha. Ab optional centre arg: diya ho to sirf wahi centre, warna ek-ek karke (cron ka
       pattern) - caller jitne centres chahe alag-alag call me maange. */
    const onlyP = String(args[1] || "").trim();
    const warmOneP = async function (wantP) {
      const textP = await prosPayloadFor(context.env, wantP);
      await caches.default.put(prosCacheKey(wantP), new Response(JSON.stringify({ t: Date.now(), text: textP }), { headers: { "content-type": "application/json" } }));
    };
    /* build 314a (1 Jan, main): two 1102s in one evening. One invocation now does ONE small
       unit - either the all-centres payload or one centre - with a 5 s budget, and the unit
       rotates every pass. A unit that blows up is skipped for 2 minutes so the pass never
       dies. Every unit's wall time is logged so the heavy one can be named. */
    /* build 319 (2 Jan): "all" is out of the rotation. Warming all four centres in one
       invocation busts the free-plan subrequest cap ("Too many subrequests by single Worker
       invocation"), and because the rotation index resets per isolate it was the FIRST unit
       of almost every pass - so it failed again and again. Each pass now warms exactly one
       centre; the all-centres payload is only built when a caller asks for it explicitly. */
    const UNITS = ["Malad", "Navi Mumbai", "Pune", "Thane"];
    const WL_KEY = "warmlog/v1";
    async function wlog(entry) {
      try {
        const cur = await cGet(WL_KEY);
        let arr = [];
        try { arr = JSON.parse(cur || "[]") || []; } catch (e) { arr = []; }
        arr.unshift(entry);
        await cPut(WL_KEY, JSON.stringify(arr.slice(0, 60)), 86400);
      } catch (e) {}
    }
    async function backoffGet(u) { try { const r = await cGet("warmoff/" + (u || "all")); return r ? Number(r) || 0 : 0; } catch (e) { return 0; } }
    async function backoffSet(u, ms) { try { await cPut("warmoff/" + (u || "all"), String(Date.now() + ms), Math.round(ms / 1000) + 60); } catch (e) {} }
    if (onlyP) {
      const t0s = Date.now();
      try {
        await warmOneP(onlyP);
        done.push(onlyP + ":ok");
        await wlog({ t: Date.now(), unit: onlyP, ms: Date.now() - t0s, ok: 1 });
      } catch (e) {
        const msgS = String((e && e.message) || e);
        done.push(onlyP + ":err:" + msgS.slice(0, 90));
        await wlog({ t: Date.now(), unit: onlyP, ms: Date.now() - t0s, ok: 0, err: msgS.slice(0, 80) });
      }
      return json({ ok: true, v: done }, 200);
    }
    let idxP = 0;
    /* build 320b: the all-centres payload is built again, but slowly - at most once every
       30 minutes, as its own unit. It was taken out of the rotation in build 319 because
       warming it every pass busted the subrequest cap; a cold all-centres copy then left the
       Prospect config without centres. Attempt time is recorded either way, so a failing
       build also waits the full 30 minutes instead of hammering the cap. */
    let unitP = null;
    let allDue = false;
    try {
      const lastAll = Number((await cGet("prosall/last")) || 0) || 0;
      if (!lastAll || (Date.now() - lastAll) > 30 * 60 * 1000) allDue = true;
    } catch (e) {}
    if (allDue) { unitP = ""; }
    else {
      try { const r0 = await caches.default.match(PROS_ROT_KEY); if (r0) idxP = (Number(await r0.text()) || 0) % UNITS.length; } catch (e) {}
      try { await caches.default.put(PROS_ROT_KEY, new Response(String((idxP + 1) % UNITS.length))); } catch (e) {}
      unitP = UNITS[idxP];
    }
    const offP = await backoffGet(unitP);
    if (offP > Date.now()) {
      return json({ ok: true, v: [(unitP || "all") + ":backoff(" + Math.round((offP - Date.now()) / 1000) + "s)"] }, 200);
    }
    const t0P = Date.now();
    if (!unitP) { try { await cPut("prosall/last", String(Date.now()), 7200); } catch (e) {} }
    try {
      await warmOneP(unitP);
      done.push((unitP || "all") + ":ok");
      await wlog({ t: Date.now(), unit: unitP || "all", ms: Date.now() - t0P, ok: 1 });
    } catch (e) {
      const msgP = String((e && e.message) || e);
      if (/Too many subrequests|1102/i.test(msgP)) await backoffSet(unitP, 2 * 60 * 1000);
      done.push((unitP || "all") + ":err:" + msgP.slice(0, 90));
      await wlog({ t: Date.now(), unit: unitP || "all", ms: Date.now() - t0P, ok: 0, err: msgP.slice(0, 80) });
    }
    return json({ ok: true, v: done }, 200);
  }
  if (fn === "__aclSeed") {
    const _k0 = String(args[0] || ""), _k1 = String(args[1] || "");
    if (!warmOk(context.env, _k0) && !warmOk(context.env, _k1)) return json({ ok: false, error: "No access." }, 200);
    try {
      const users = await aclSheetList(context.env, true);
      const n = users ? Object.keys(users).length : 0;
      const chk = await context.env.KV.get("acl:lastgood");
      return json({ ok: !!users, v: { users: n, kvSeeded: !!chk } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "__tabs") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const sid = String((args[1] && args[1].sheet) || SHEET_DASH);
      const tk = await accessToken(context.env);
      const rr = await gfetch("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(sid) + "?fields=properties.title,sheets(properties(title,gridProperties))", { headers: { authorization: "Bearer " + tk } });
      const jj = await rr.json();
      return json({ ok: true, v: { title: (jj.properties || {}).title, tabs: ((jj.sheets || []).map(function (x) { return { t: x.properties && x.properties.title, rows: x.properties && x.properties.gridProperties && x.properties.gridProperties.rowCount }; })) } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "__kvlist") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const pfx = String((args[1] && args[1].prefix) || "");
    const outL = [];
    try {
      let cur = undefined;
      for (let page = 0; page < 5; page++) {
        const l = await context.env.KV.list({ prefix: pfx, limit: 1000, cursor: cur });
        for (const k of l.keys || []) outL.push(k.name);
        if (l.list_complete) break;
        cur = l.cursor;
      }
      return json({ ok: true, v: { prefix: pfx, count: outL.length, keys: outL.slice(0, 200) } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "__kvstats") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const out2 = { keys: 0, bytes: 0, byPrefix: {}, biggest: [] };
    let cursor = undefined;
    try {
      for (let page = 0; page < 10; page++) {
        const l = await context.env.KV.list({ limit: 1000, cursor });
        for (const k of l.keys || []) {
          let sz = 0;
          try {
            const v = await context.env.KV.get(k.name);
            sz = v ? v.length : 0;
          } catch (e) {}
          out2.keys++;
          out2.bytes += sz;
          const parts = String(k.name).split(":");
          const pfx = parts.length > 1 ? parts[0] : "(plain)";
          out2.byPrefix[pfx] = out2.byPrefix[pfx] || { keys: 0, bytes: 0 };
          out2.byPrefix[pfx].keys++;
          out2.byPrefix[pfx].bytes += sz;
          out2.biggest.push({ k: k.name.slice(0, 60), b: sz });
        }
        if (l.list_complete) break;
        cursor = l.cursor;
      }
      out2.biggest.sort((a, b) => b.b - a.b);
      out2.biggest = out2.biggest.slice(0, 25);
      return json({ ok: true, v: out2 });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e), v: out2 }, 200);
    }
  }

  // Warm endpoint (build 11): re-reads the heavy functions' snapshots so a page
  // never has to wait for a refresh. Called by the hub-warmer cron every 2 min.
  /* build 219: the cron Worker (infinity-hub-sync) pings every 3 min with fn "syncNow" and the
     x-hub-cron header. That name used to hit nothing, so the warm never ran; and a "warm"
     handler placed further down the dispatch never ran either because a session gate sits
     before it. The cron call now runs this warm routine, so the native snapshots stay fresh
     and no user pays the cold sheet read. */
  if (fn === "__warm" || fn === "syncNow" || fn === "warm") {
    const hdrW = String(context.request.headers.get("x-hub-cron") || "");
    const secW = String(context.env.CRON_SECRET || "");
    const okW = (warmOk(context.env, args[0])) || (hdrW && (!secW || hdrW === secW));
    if (!okW) return json({ ok: false, error: "No access." }, 200);
    try {
      const list = await context.env.KV.list({ prefix: "snap2:", limit: 400 });
      const cands = [];
      for (const k of list.keys || []) {
        const parts = String(k.name).split(":");
        if (parts.length >= 4 && HEAVY.has(parts[2])) cands.push(k.name);
      }
      // Build 21: rotate with a time-based slice, no KV writes. KV puts are capped
      // (1,000/day) and the cursor write is not worth one of them.
      const N = cands.length || 1;
      const start = Math.floor(Date.now() / 60000) % N;
      const pick = cands.length <= 8 ? cands.slice() : cands.slice(start, start + 8).concat(cands.slice(0, Math.max(0, start + 8 - cands.length)));

      // Build 23: only touch keys that are actually stale, never write when the
      // payload did not change, and never let a capped KV put look like a failure.
      let refreshed = 0, unchanged = 0, failed = 0, skipped = 0;
      const work = async (name) => {
        try {
          const rec = await context.env.KV.get(name);
          if (!rec) return;
          const s2 = JSON.parse(rec);
          if (!s2 || !s2.body) return;
          if (Date.now() - (s2.t || 0) < 90000) { skipped++; return; }
          const r = await callUpstream(s2.body, REFRESH_TIMEOUT_MS);
          const p = JSON.parse(r.text);
          if (!p || !p.ok) { failed++; return; }
          if (p.text === s2.text) { unchanged++; return; }
          const rec2 = JSON.stringify({ t: Date.now(), text: r.text, body: s2.body });
          await cPut("snap/" + name, rec2, 604800);
          await kvPutSafe(context.env, name, rec2, { expirationTtl: SNAP_TTL_S });
          refreshed++;
        } catch (e) { failed++; }
      };
      for (let i = 0; i < pick.length; i += 3) {
        await Promise.all(pick.slice(i, i + 3).map(work));
      }
      // Build 133: keep the native sheet reads warm as well - a cold visitor's first
      // calls then land on a fresh copy instead of a live Sheets read.
      const warmList = [
        ["natlead", function () { return nativeLeadCached(context.env); }],
        ["natsales", function () { return nativeSalesCached(context.env); }],
        ["natlov", function () { return nativeOverviewCached(context.env); }],
        ["attdc2", function () { return nativeAttDcText(context.env); }],
        ["ledger", function () { return nativeSalesLedger(context.env); }],
        ["lagg", function () { return nativeLedgerAgg(context.env); }],
        ["sales2", function () { return nativeSalesCached2(context.env); }],
        ["mcc", function () { return staleServe(context.env, "mcc", async function () { return JSON.stringify({ ok: true, v: await nativeMccPayload(context.env) }); }, dailyTtlMs("mcc"), "native", function (pp) { waitUntil(pp); }); }],
        /* build 224: the Overview payload too. getDashboardData serves from cGet("natdash/v2")
           (15 min); warming it here means a page load finds it already built instead of paying
           the ~2 s build. The payload is company-wide; per-login scoping still happens later. */
        ["natdash", async function () {
          const freshD = await nativeDashboard(context.env, "vikas");
          const recD = JSON.stringify({ t: Date.now(), text: freshD });
          await cPut("natdash/v2", recD, 900);
          await kvPutSafe(context.env, "native3:dash", recD, { expirationTtl: SNAP_TTL_S });
        }]
      ];
      /* build 314b (1 Jan, main): __warm did all nine dataset rebuilds in one invocation and
         blew the CPU limit twice (1102). Now one dataset per invocation, rotating, with the
         same 2-minute backoff and ms log as the prospect warm. The two extra Overview/Sales
         reads were duplicates of warmList entries, so they are gone. */
      const WARM_ROT_KEY = new Request("https://hub-warm.internal/rot2");
      const warmDone = [];
      let wi = 0;
      try { const r0 = await caches.default.match(WARM_ROT_KEY); if (r0) wi = (Number(await r0.text()) || 0) % warmList.length; } catch (e) {}
      try { await caches.default.put(WARM_ROT_KEY, new Response(String((wi + 1) % warmList.length))); } catch (e) {}
      /* build 324 (2 Jan): the caller can name the dataset it wants. Before this the pass walked
         all nine units every time, so fresh datasets were rebuilt and the heavy ones (ledger,
         lagg, natdash) kept hitting the CPU limit - 313 in 7 days, 26 in the last 24 h. A named
         unit is warmed only when the caller says it is stale (age >= 25 min). */
      const onlyW = String(args[1] || "").trim();
      let unitW = warmList[wi][0];
      if (onlyW) {
        const ixW = warmList.map(function (x) { return x[0]; }).indexOf(onlyW);
        if (ixW < 0) return json({ ok: true, v: ["unknown:" + onlyW] }, 200);
        wi = ixW; unitW = onlyW;
      }
      let offW = 0;
      try { const o = await cGet("warmoff2/" + unitW); offW = o ? Number(o) || 0 : 0; } catch (e) {}
      let lovWarm = 0, salWarm = 0;
      if (offW > Date.now()) {
        warmDone.push(unitW + ":backoff(" + Math.round((offW - Date.now()) / 1000) + "s)");
      } else {
        const t0W = Date.now();
        try {
          await warmList[wi][1]();
          warmDone.push(unitW);
          try {
            const cur = await cGet("warmlog/v1");
            let arr = []; try { arr = JSON.parse(cur || "[]") || []; } catch (e) { arr = []; }
            arr.unshift({ t: Date.now(), unit: "ds:" + unitW, ms: Date.now() - t0W, ok: 1 });
            await cPut("warmlog/v1", JSON.stringify(arr.slice(0, 60)), 86400);
          } catch (e) {}
        } catch (e) {
          const mW = String((e && e.message) || e);
          if (/Too many subrequests|1102/i.test(mW)) { try { await cPut("warmoff2/" + unitW, String(Date.now() + 120000), 180); } catch (e2) {} }
          warmDone.push(unitW + ":err:" + mW.slice(0, 60));
          try {
            const cur = await cGet("warmlog/v1");
            let arr = []; try { arr = JSON.parse(cur || "[]") || []; } catch (e) { arr = []; }
            arr.unshift({ t: Date.now(), unit: "ds:" + unitW, ms: Date.now() - t0W, ok: 0, err: mW.slice(0, 60) });
            await cPut("warmlog/v1", JSON.stringify(arr.slice(0, 60)), 86400);
          } catch (e) {}
        }
      }
      /* build 220: a GLOBAL warm marker. The Cache API is per data centre, so the only way to
         prove from anywhere that the cron is warming is a shared key. One write per 10 minutes
         (~144/day) stays well inside the KV write budget. */
      try {
        /* build 313u: once an hour, not every pass - the Cache API marker carries the fine
           detail, KV carries only "roughly when" (24 writes/day instead of 144). */
        const prevW = await context.env.KV.get("warm:last");
        const prevT = prevW ? Number(prevW) : 0;
        if (!prevT || Date.now() - prevT > 60 * 60 * 1000) {
          await kvPutSafe(context.env, "warm:last", String(Date.now()));
        }
      } catch (e) {}
      try { await pcPut("pc:" + RS_BUILD + ":warm:last", JSON.stringify({ t: Date.now() })); } catch (e) {}
      return json({ ok: true, v: { candidates: cands.length, picked: pick.length, refreshed, unchanged, failed, skipped, lovWarm, salWarm, warmDone, at: new Date().toISOString() } });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 25 probe: the Lead Report payload built straight from the sheet.
  if (fn === "__nativeLead") {
    const puid = await identity(context.env, tok);
    if (!puid) return json({ ok: false, error: "No access." }, 200);
    try {
      const v = await nativeLeadPayload(context.env);
      return json({ ok: true, v });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Native-read probe (build 8): read-only. Confirms the service account can
  // read a workbook and shows its tabs/headers. Touches no existing function.
  if (fn === "__nativeProbe") {
    const puid = await identity(context.env, tok);
    if (!puid) return json({ ok: false, error: "No access." }, 200);
    const a = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const ids = {
      lead: "1EVqTam3We-KQ8ST14Skx5cP1W8eLu8I9-a4YzACuR1s",
      dash: "1AL1oQ4J3j9kJqje7LvNkAcnhJHftOZVqEuNvR5-7phE",
    };
    const book = a.book === "dash" ? "dash" : "lead";
    const id = ids[book];
    try {
      const t0 = Date.now();
      const meta = await sheetMeta(context.env, id);
      const tabs = (meta.sheets || []).map((s) => (s.properties || {}).title).filter(Boolean);
      const range = a.range || ("'" + (tabs[0] || "Sheet1") + "'!A1:Z8");
      const limit = Math.min(Math.max(parseInt(a.limit, 10) || 8, 1), 20000);
      const rows = await readRange(context.env, id, range);
      return json({
        ok: true,
        v: {
          book, id,
          title: (meta.properties || {}).title || null,
          tabs, range,
          rowCount: rows.length,
          rows: rows.slice(0, limit),
          total: rows.length,
          ms: Date.now() - t0,
          at: new Date().toISOString(),
        },
      });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 28 probe (read-only): compares the native dict arrays with the old
  // worker's own payload already sitting in KV, so the fix is provable.
  if (fn === "__dictdiff") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const nat = await nativeLeadCached(context.env);
      const keys = await context.env.KV.list({ prefix: "snap2:vikas:getLeadData:", limit: 20 });
      let old = null, oldKey = null;
      for (const k of keys.keys || []) {
        const rec = await context.env.KV.get(k.name);
        if (!rec) continue;
        try {
          const r2 = JSON.parse(rec);
          const p2 = JSON.parse(r2.text);
          if (p2 && p2.ok && p2.v && p2.v.dict) { old = p2.v.dict; oldKey = k.name; break; }
        } catch (e) {}
      }
      if (!old) return json({ ok: false, error: "no old payload in KV" }, 200);
      const cmp = (name, a, b) => {
        const A = a || [], B = b || [];
        const first = [];
        for (let i = 0; i < Math.max(A.length, B.length) && first.length < 8; i++) {
          if (A[i] !== B[i]) first.push({ i: i, old: A[i] === undefined ? null : A[i], neu: B[i] === undefined ? null : B[i] });
        }
        return { name: name, oldLen: A.length, newLen: B.length, same: A.length === B.length && first.length === 0, first: first };
      };
      return json({ ok: true, v: { key: oldKey, at: new Date().toISOString(), d: cmp("d", old.d, nat.dict.d), a: cmp("a", old.a, nat.dict.a), c: cmp("c", old.c, nat.dict.c), t: cmp("t", old.t, nat.dict.t), s: cmp("s", old.s, nat.dict.s), x: cmp("x", old.x, nat.dict.x) } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 29 probe (read-only): native Overview values vs the old worker's own
  // payload in KV, cell by cell.
  if (fn === "__dashdiff") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getDashboardData:none");
      if (!rec) return json({ ok: false, error: "no old dashboard payload in KV" }, 200);
      const old = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const nat = JSON.parse(await nativeDashboard(context.env, "vikas")).v;
      const A = old.values || [], B = nat.values || [];
      const diffs = [];
      let cells = 0;
      for (let r = 0; r < Math.max(A.length, B.length) && diffs.length < 12; r++) {
        const ra = A[r] || [], rb = B[r] || [];
        if (ra.length !== rb.length) diffs.push({ r: r, lenOld: ra.length, lenNew: rb.length });
        for (let c = 0; c < Math.max(ra.length, rb.length) && diffs.length < 12; c++) {
          cells++;
          if (String(ra[c] === undefined ? "" : ra[c]) !== String(rb[c] === undefined ? "" : rb[c])) diffs.push({ r: r, c: c, old: ra[c], neu: rb[c] });
        }
      }
      return json({ ok: true, v: { oldRows: A.length, newRows: B.length, oldCols: (A[0] || []).length, newCols: (B[0] || []).length, cells: cells, same: diffs.length === 0 && A.length === B.length, first: diffs } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__salesdiff") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getSalesReportData:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old sales payload in KV" }, 200);
      const old = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const nat = JSON.parse(await nativeSalesReport(context.env)).v;
      const out2 = {};
      const cmpSimple = (k) => { const a = JSON.stringify(old[k]), b = JSON.stringify(nat[k]); out2[k] = a === b ? "same" : { old: a && a.slice(0, 200), neu: b && b.slice(0, 200) }; };
      ["totals", "trend", "trendMonths", "years", "dates", "offices", "leaders", "agents", "months", "month", "sourceRows", "monthCounts", "year", "date", "office", "leader", "monthBreakup", "monthsSel"].forEach(cmpSimple);
      const cmpObj = (k) => {
        const A = old[k] || {}, B = nat[k] || {};
        const ka = Object.keys(A), kb = Object.keys(B);
        const miss = ka.filter((x) => !(x in B)).slice(0, 5);
        const extra = kb.filter((x) => !(x in A)).slice(0, 5);
        const diff = ka.filter((x) => (x in B) && JSON.stringify(A[x]) !== JSON.stringify(B[x])).slice(0, 5);
        out2[k] = { oldN: ka.length, newN: kb.length, miss: miss, extra: extra, diff: diff.map((x) => ({ k: x, old: A[x], neu: B[x] })) };
      };
      ["tlOffice", "agentOffice", "identityCounts"].forEach(cmpObj);
      const cmpRanks = (k) => {
        const A = old[k] || [], B = nat[k] || [];
        const per = A.map((a, i) => ({ i: i, oldLen: (a || []).length, newLen: ((B[i]) || []).length, same: JSON.stringify(a) === JSON.stringify(B[i]), head: JSON.stringify((A[i] || []).slice(0, 3)), headNew: JSON.stringify((B[i] || []).slice(0, 3)) }));
        out2[k] = per;
      };
      ["ranks", "countRanks"].forEach(cmpRanks);
      return json({ ok: true, v: out2 }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__ledgerpeek") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getSalesLedger:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old ledger payload" }, 200);
      const p = JSON.parse(JSON.parse(rec).text) || {};
      const v = p.v || {};
      const text = await gunzipText(v.z);
      let j = null;
      try { j = JSON.parse(text); } catch (e) {}
      const o = { n: v.n, textLen: text.length, head: text.slice(0, 300) };
      if (Array.isArray(j)) { o.isArray = true; o.rows = j.length; o.row0 = j[0]; o.row1 = j[1]; }
      else if (j && typeof j === "object") { o.keys = Object.keys(j); o.sample = text.slice(0, 600); }
      return json({ ok: true, v: o }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosDump") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const map = {
        "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", {"prospect": "Prospect List -Dec", "committed": "Committed Number - Dec", "more": "More Expected Convert-Dec", "dc": "DC Report ", "dcAgent": "DC Count Agent Wise"}],
        "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", {"prospect": "Prospect List-Dec", "committed": "Committed Number-Dec", "more": "More Expected Convert-Dec", "dc": "DC Report ", "dcAgent": null}],
        "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", {"prospect": "Prospect List-Dec", "committed": "Committed Number- Dec", "more": "More Expected Convert -Dec", "dc": "DC Report ", "dcAgent": null}],
        "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", {"prospect": "Prospect List-Dec", "committed": "Committed Number -Dec", "more": "More Expected Convert -Dec", "dc": "DC Report ", "dcAgent": "DC Count Agent Wise"}]
      };
      const centre = String(args[1] || "Malad");
      const spec = map[centre];
      const out = { centre: centre, id: spec[0], tabs: {} };
      const keys = Object.keys(spec[1]);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const tab = spec[1][k];
        if (!tab) { out.tabs[k] = null; continue; }
        try {
          const rows = await readRange(context.env, spec[0], "'" + tab + "'!A1:M400");
          out.tabs[k] = { tab: tab, n: rows.length, rows: rows };
        } catch (e) { out.tabs[k] = { tab: tab, err: String((e && e.message) || e) }; }
      }
      return json({ ok: true, v: out }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosWide") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const id = "1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo";
      const out = {};
      const ranges = { committed: "Committed Number - Dec", more: "More Expected Convert-Dec" };
      const ks = Object.keys(ranges);
      for (let i = 0; i < ks.length; i++) {
        const k = ks[i];
        try {
          const rows = await readRange(context.env, id, "'" + ranges[k] + "'!A1:Z6");
          out[k] = { tab: ranges[k], rows: rows };
        } catch (e) { out[k] = { tab: ranges[k], err: String((e && e.message) || e) }; }
      }
      return json({ ok: true, v: out }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosBadge") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const id = String(args[1] || "1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo");
      const tab = String(args[2] || "Committed Number - Dec");
      const rng = String(args[3] || "M3:P70");
      const tok = await accessToken(context.env);
      const url = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(id) + "?ranges=" + encodeURIComponent("'" + tab + "'!" + rng) + "&includeGridData=true&fields=sheets(data(rowData(values(userEnteredFormat(backgroundColor)))))";
      const r = await fetch(url, { headers: { authorization: "Bearer " + tok } });
      const j = await r.json();
      if (j.error) return json({ ok: false, error: String(j.error.message || j.error) }, 200);
      const rows = (((j.sheets || [])[0] || {}).data || [])[0] || {};
      const rd = rows.rowData || [];
      const out = [];
      for (let i = 0; i < rd.length; i++) {
        const vals = (rd[i] || {}).values || [];
        const cols = [];
        for (let k = 0; k < vals.length; k++) {
          const c = ((vals[k] || {}).userEnteredFormat || {}).backgroundColor || null;
          if (!c) { cols.push(""); continue; }
          const hx = function(x) { const v = Math.round((x || 0) * 255); const s = v.toString(16); return s.length === 1 ? "0" + s : s; };
          cols.push("#" + hx(c.red) + hx(c.green) + hx(c.blue));
        }
        out.push(cols);
      }
      return json({ ok: true, v: { rows: out.length, cols: out } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosBuild") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const map = {
        "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", "Prospect List -Dec", "Committed Number - Dec", "More Expected Convert-Dec"],
        "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", "Prospect List-Dec", "Committed Number-Dec", "More Expected Convert-Dec"],
        "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", "Prospect List-Dec", "Committed Number- Dec", "More Expected Convert -Dec"],
        "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", "Prospect List-Dec", "Committed Number -Dec", "More Expected Convert -Dec"]
      };
      const centre = String(args[1] || "Malad");
      const spec = map[centre];
      const tok = await accessToken(context.env);
      const meta = await gfetch("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spec[0]) + "?fields=properties.title", { headers: { authorization: "Bearer " + tok } });
      const metaJ = await meta.json();
      const title = (metaJ && metaJ.properties && metaJ.properties.title) || centre;
      const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const ser2iso = function(v) {
        if (typeof v === "number" && v > 20000 && v < 80000) { const ms = Math.round((v - 25569) * 86400000); if (isFinite(ms)) return new Date(ms).toISOString().slice(0, 10); }
        return String(v === undefined || v === null ? "" : v).trim().slice(0, 10);
      };
      const ser2dmy = function(v) {
        if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); const dd = ("0" + d.getUTCDate()).slice(-2); return dd + "/" + MON3[d.getUTCMonth()] + "/" + d.getUTCFullYear(); }
        return String(v === undefined || v === null ? "" : v).trim();
      };
      const S = function(v) { return String(v === undefined || v === null ? "" : v).trim(); };
      const N = function(v) { if (typeof v === "number") return v; const n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
      const prow = await readRange(context.env, spec[0], "'" + spec[1] + "'!A1:M400");
      const chead = (prow[0] || []).map(function(x) { return S(x).toLowerCase(); });
      const pidx = function(name) { return chead.indexOf(name.toLowerCase()); };
      const pRm = pidx("Counsellor Name"), pCl = pidx("Client Name"), pPr = pidx("Product"), pTl = pidx("TL Name"), pSt = pidx("Lead Status"), pEx = pidx("Expected Payment Date"), pCr = pidx("Call Recording Available on EC"), pCd = pidx("Prospect Created On");
      /* build 316d: prospect columns header ke naam se aate hain, position se nahi. Koi expected
         header na mile to error log me saaf likho: kaunsa header, kaunsi sheet, kaunsa centre. */
      try {
        const missH = [];
        [["Counsellor Name", pRm], ["Client Name", pCl], ["Product", pPr], ["TL Name", pTl], ["Lead Status", pSt], ["Expected Payment Date", pEx]].forEach(function (x) { if (x[1] < 0) missH.push(x[0]); });
        if (missH.length) { try { await errPush(env, { t: new Date().toISOString(), fn: "prosBuildOne", centre: centre, sheet: spec[1], missing: missH }); } catch (e) {} }
      } catch (e) {}
      const prospects = [], plist = [];
      const pbody = prow.slice(1);
      for (let i = 0; i < pbody.length; i++) {
        const r = pbody[i] || [];
        const g = function(k) { if (k < 0) return ""; return S(r[k]); };
        const st = g(pSt);
        if (!st) continue;
        const exIso = ser2iso(pEx < 0 ? "" : r[pEx]);
        const cr = g(pCr);
        prospects.push([g(pTl), g(pRm), g(pPr), st, exIso, cr, 1]);
        plist.push([g(pRm), g(pCl), g(pPr), ser2dmy(pEx < 0 ? "" : r[pEx]), g(pTl), st, ser2dmy(pCd < 0 ? "" : r[pCd]), cr]);
      }
      const crows = await readRange(context.env, spec[0], "'" + spec[2] + "'!A1:X300");
      const head3 = (crows[2] || []).map(function(x) { return S(x); });
      const head2src = crows[1] || [];
      const head2 = [];
      for (let i = 0; i < head2src.length; i++) {
        const t = S(head2src[i]);
        if (head2.length && head2[head2.length - 1].t === t) head2[head2.length - 1].n++;
        else head2.push({ t: t, n: 1 });
      }
      const tokB = await accessToken(context.env);
      const burl = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spec[0]) + "?ranges=" + encodeURIComponent("'" + spec[2] + "'!A3:J300") + "&includeGridData=true&fields=sheets(data(rowData(values(userEnteredFormat(backgroundColor)))))";
      const bres = await gfetch(burl, { headers: { authorization: "Bearer " + tokB } });
      const bj = await bres.json();
      const bdata = ((((bj.sheets || [])[0] || {}).data) || [])[0] || {};
      const brow = bdata.rowData || [];
      const hx = function(x) { const v = Math.round((x || 0) * 255); const s = v.toString(16); return s.length === 1 ? "0" + s : s; };
      const badgeAt = function(ri, ci) {
        const rd = brow[ri] || {};
        const vals = rd.values || [];
        const cell = vals[ci] || {};
        const c = ((cell.userEnteredFormat || {}).backgroundColor) || null;
        if (!c) return "";
        const h = "#" + hx(c.red) + hx(c.green) + hx(c.blue);
        if (h === "#ffffff" || h === "#1c4587") return "";
        return h;
      };
      const grid = [];
      const committedPeople = [];
      let tl = "";
      const tot = { committed: 0, mtd: 0, call: 0, onb: 0, pros: 0, dc: 0 };
      for (let i = 3; i < crows.length; i++) {
        const r = crows[i] || [];
        if (!r.length) continue;
        const c0 = S(r[0]), c2 = S(r[2]);
        if (/^total$/i.test(c2) || /grand total/i.test(c2)) {
          const cells = [];
          for (let k = 0; k < 24; k++) { const v = r[k]; cells.push(v === undefined || v === null ? "" : String(v)); }
          grid.push({ k: "T", c: cells, b: [badgeAt(i - 3, 2), badgeAt(i - 3, 6), badgeAt(i - 3, 9), ""] });
          continue;
        }
        if (c0) tl = c0;
        const isTlGrid = /open pool/i.test(c2) || (S(r[1]) === "" && c2 !== "");
        const isTl = c0 !== "" && c0 === c2;
        const cells = [];
        for (let k = 0; k < 24; k++) {
          const v = r[k];
          if (k >= 12 && k <= 15) { const n = N(v); cells.push(String(Math.round(n * 100)) + "%"); }
          else cells.push(v === undefined || v === null ? "" : String(v));
        }
        grid.push({ k: isTlGrid ? "L" : "r", c: cells, b: [badgeAt(i - 3, 2), badgeAt(i - 3, 6), badgeAt(i - 3, 9), ""] });
        if (c2 && !/open pool/i.test(c2)) committedPeople.push({ name: c2, tl: tl, isTl: isTl, committed: N(r[5]), mtd: N(r[6]), call: N(r[7]), onb: N(r[8]), pros: N(r[9]), dc: N(r[10]) });
        if (!isTl) { tot.committed += N(r[5]); tot.mtd += N(r[6]); tot.call += N(r[7]); tot.onb += N(r[8]); tot.pros += N(r[9]); tot.dc += N(r[10]); }
      }
      const mrows = await readRange(context.env, spec[0], "'" + spec[3] + "'!A1:M200");
      const morePeople = [];
      const mt = { committed: 0, mtd: 0, more: 0, end: 0, ach: 0 };
      let tl2 = "";
      for (let i = 3; i < mrows.length; i++) {
        const r = mrows[i] || [];
        const c0 = S(r[0]), c2 = S(r[2]);
        if (!c2) continue;
        if (/^total$/i.test(c2) || /grand total/i.test(c2) || /open pool/i.test(c2)) continue;
        if (c0) tl2 = c0;
        const isTl = c0 !== "" && c0 === c2;
        morePeople.push({ name: c2, tl: tl2, isTl: isTl, committed: N(r[3]), mtd: N(r[4]), more: N(r[5]), end: N(r[6]), ach: N(r[7]) });
        if (!isTl) { mt.committed += N(r[3]); mt.mtd += N(r[4]); mt.more += N(r[5]); mt.end += N(r[6]); mt.ach += N(r[7]); }
      }
      const now = new Date();
      const nowIst = new Date(Date.now() + 19800000).toISOString().slice(0, 16).replace("T", " ");
      const src = {
        title: title,
        tabs: { prospect: spec[1], committed: spec[2], more: spec[3], dc: "DC Report ", dcAgent: null },
        prospects: prospects,
        prospectRows: prospects.length,
        plistCols: { client: pCl, created: pCd, remark: -1, headers: (prow[0] || []).map(function(x) { return S(x); }) },
        plist: plist,
        committed: { people: committedPeople, total: tot },
        more: { people: morePeople, total: mt },
        warnings: [],
        centre: centre,
        grid: { head2: head2, head3: head3, rows: grid }
      };
      return json({ ok: true, v: { sources: [src], months: ["2026-10", "2026-11", "2026-12"], month: "2026-12", nowIst: nowIst, readAt: now.toISOString(), srcAt: now.toISOString(), stale: false } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosNat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const map = {
        "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", "Prospect List -Dec"],
        "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", "Prospect List-Dec"],
        "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", "Prospect List-Dec"],
        "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", "Prospect List-Dec"]
      };
      const ser2iso = function(v) {
        if (typeof v === "number" && v > 20000 && v < 80000) {
          const ms = Math.round((v - 25569) * 86400000);
          if (isFinite(ms)) return new Date(ms).toISOString().slice(0, 10);
        }
        return String(v === undefined || v === null ? "" : v).trim().slice(0, 10);
      };
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      const out = [];
      const cs = Object.keys(map);
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        const spec = map[c];
        const rows = await readRange(context.env, spec[0], "'" + spec[1] + "'!A1:M400");
        const head = (rows[0] || []).map(function(x) { return String(x === undefined || x === null ? "" : x).trim().toLowerCase(); });
        const ix = function(name) { return head.indexOf(name.toLowerCase()); };
        const iRm = ix("Counsellor Name"), iCl = ix("Client Name"), iPr = ix("Product"), iTl = ix("TL Name");
        const iSt = ix("Lead Status"), iEx = ix("Expected Payment Date"), iCr = ix("Call Recording Available on EC");
        const body = rows.slice(1);
        const pros = [];
        const paidToday = [];
        const stCount = {};
        for (let r = 0; r < body.length; r++) {
          const row = body[r] || [];
          const g = function(k) { if (k < 0) return ""; const v = row[k]; return String(v === undefined || v === null ? "" : v).trim(); };
          const st = g(iSt);
          if (!st) continue;
          const iso = ser2iso(iEx < 0 ? "" : row[iEx]);
          stCount[st] = (stCount[st] || 0) + 1;
          pros.push([g(iTl), g(iRm), g(iPr), st, iso, g(iCr), 1]);
          if (st.toLowerCase() === "paid" && iso === today) paidToday.push([g(iRm), g(iCl), g(iPr)]);
        }
        out.push({ centre: c, headerRow: rows[0] ? rows[0].length : 0, idx: { rm: iRm, cl: iCl, pr: iPr, tl: iTl, st: iSt, ex: iEx, cr: iCr }, sheetDataRows: body.length, prospects: pros.length, statuses: stCount, paidToday: paidToday.length, paidTodayRows: paidToday, firstTwo: pros.slice(0, 2) });
      }
      return json({ ok: true, v: { today: today, centres: out } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosRead") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const ids = {
        "Malad": ["1CQydUJbexeghK2ZqgUgsqwOR5dbONZqGqVP2ZNIQtPo", "Prospect List -Dec"],
        "Navi Mumbai": ["1BQkcXGUBuemWUUEDvmu5ZlCqyLINSMz4-YeM-MPv1PI", "Prospect List-Dec"],
        "Pune": ["1pHmVxqjzUmxqG5KOs9hrQUlb3_IXSCwgSxI6EukMhpU", "Prospect List-Dec"],
        "Thane": ["17Zj-jvjlwRfR6dsVGY8zG1lnqu7iF_oEeIPoyMoYcFE", "Prospect List-Dec"]
      };
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      const out = [];
      const cs = Object.keys(ids);
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        const spec = ids[c];
        let rows = [];
        let err = null;
        try {
          rows = await readRange(context.env, spec[0], "'" + spec[1] + "'!A1:J3000");
        } catch (e) { err = String((e && e.message) || e); }
        const body = rows.slice(1);
        const counts = {};
        const todayPaid = [];
        const sample = [];
        for (let r = 0; r < body.length; r++) {
          const row = body[r] || [];
          const st = String(row[8] === undefined ? "" : row[8]).trim();
          counts[st] = (counts[st] || 0) + 1;
          let d = row[6];
          let iso = "";
          if (typeof d === "number" && d > 20000 && d < 80000) { const ms = Math.round((d - 25569) * 86400000); if (isFinite(ms)) { iso = new Date(ms).toISOString().slice(0, 10); } }
          else { iso = String(d === undefined ? "" : d).slice(0, 10); }
          if (r < 4) { sample.push([typeof d, String(d)]); }
          if (st.toLowerCase() === "paid" && iso === today) {
            todayPaid.push([String(row[1] === undefined ? "" : row[1]), String(row[2] === undefined ? "" : row[2]), iso, String(row[5] === undefined ? "" : row[5])]);
          }
        }
        out.push({ centre: c, tab: spec[1], dataRows: body.length, today: today, todayPaid: todayPaid.length, rows: todayPaid, statuses: counts, err: err, sample: sample, head: (body[0] || []).slice(0, 8) });
      }
      return json({ ok: true, v: { today: today, centres: out } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prosNat2") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const c = String(args[1] || "Malad");
    try {
      const r1 = await prosBuildOne(context.env, c);
      const s1 = (r1.sources || [])[0] || {};
      const g = s1.grid || {};
      const kinds = {};
      (g.rows || []).forEach(function(x) { kinds[x.k] = (kinds[x.k] || 0) + 1; });
      const sum = {
        centre: s1.centre, title: s1.title, tabs: s1.tabs,
        prospects: (s1.prospects || []).length, prospectRows: s1.prospectRows,
        plist: (s1.plist || []).length, plistCols: s1.plistCols,
        committedPeople: ((s1.committed || {}).people || []).length, committedTotal: (s1.committed || {}).total,
        morePeople: ((s1.more || {}).people || []).length, moreTotal: (s1.more || {}).total,
        gridRows: (g.rows || []).length, kinds: kinds, head2: (g.head2 || []).length, head3: (g.head3 || []).length,
        warnings: (s1.warnings || []).length,
        firstProspect: (s1.prospects || [])[0], firstGrid: (g.rows || [])[0], firstCommitted: ((s1.committed || {}).people || [])[0]
      };
      if (String(args[2] || "") === "rows") {
        sum.head2full = g.head2 || [];
        sum.gridAll = (g.rows || []).map(function(x) { return { k: x.k, c: x.c }; });
        sum.committedAll = ((s1.committed || {}).people || []);
        sum.moreAll = ((s1.more || {}).people || []);
        sum.prospectsAll = (s1.prospects || []).slice(0, 400);
      }
      return json({ ok: true, v: sum }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__asProbe") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const asUrl = "https://script.google.com/macros/s/AKfycbwSHl2ejPSu0R2lwEtALH_Y6Cbe-Cgdo1ySGntFFs6dSUPvVmxoEsZRIczb12okTBkCkA/exec";
    const body2 = JSON.stringify({ fn: "getProspectData", args: ["", { month: "2026-12", centre: "Malad" }] });
    try {
      const r = await fetch(asUrl, { method: "POST", headers: { "content-type": "application/json" }, body: body2 });
      const t = await r.text();
      let ok2 = null, readAt = "", nowIst = "", nsrc = 0;
      try { const j = JSON.parse(t); ok2 = j.ok; const v = j.v || {}; readAt = v.readAt || ""; nowIst = v.nowIst || ""; nsrc = (v.sources || []).length; } catch (e) {}
      return json({ ok: true, v: { status: r.status, ok2: ok2, readAt: readAt, nowIst: nowIst, nsrc: nsrc, len: t.length, head: t.slice(0, 200) } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__prospectpeek") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const list = await context.env.KV.list({ prefix: "snap2:vikas:getProspectData:", limit: 20 });
      let old = null, key = null;
      const keys = list.keys || [];
      for (let i = 0; i < keys.length; i++) {
        const rec = await context.env.KV.get(keys[i].name);
        if (!rec) continue;
        try {
          const p2 = JSON.parse(JSON.parse(rec).text);
          if (p2 && p2.ok && p2.v && p2.v.sources) { old = p2.v; key = keys[i].name; break; }
        } catch (e) {}
      }
      if (!old) return json({ ok: false, error: "no old prospect payload" }, 200);
      const srcs = old.sources || [];
      const first = srcs[0] || null;
      const o = { key: key, topKeys: Object.keys(old), sourcesLen: srcs.length, firstSourceKeys: first ? Object.keys(first) : null, firstSource: JSON.stringify(first).slice(0, 600), monthsLen: (old.months || []).length, months: (old.months || []).slice(0, 3), month: old.month, nowIst: old.nowIst };
      return json({ ok: true, v: o }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__laggpeek") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getLedgerAggregates:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old aggregates" }, 200);
      const old = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const nat = JSON.parse(await nativeLedgerAgg(context.env)).v;
      const o = { oldKeys: Object.keys(old), newKeys: Object.keys(nat) };
      const cmp = (k) => {
        const A = old[k] || {}, B = nat[k] || {};
        const ka = Object.keys(A), kb = Object.keys(B);
        const miss = ka.filter((x) => !(x in B)).slice(0, 5);
        const extra = kb.filter((x) => !(x in A)).slice(0, 5);
        const diff = [];
        for (let i = 0; i < ka.length && diff.length < 5; i++) {
          const x = ka[i];
          if (x in B && JSON.stringify(A[x]) !== JSON.stringify(B[x])) diff.push({ k: x, old: A[x], neu: B[x] });
        }
        return { oldN: ka.length, newN: kb.length, miss: miss, extra: extra, diff: diff };
      };
      o.byCenter = cmp("byCenter");
      o.byTl = cmp("byTl");
      o.byMonth = cmp("byMonth");
      o.byCT = cmp("byCT");
      o.byAgent = cmp("byAgent");
      o.byAgentNm = cmp("byAgentNm");
      o.rowsOld = old.rows;
      o.rowsNew = nat.rows;
      o.byMonthSampleOld = JSON.stringify(old.byMonth).slice(0, 200);
      o.byMonthSampleNew = JSON.stringify(nat.byMonth).slice(0, 200);
      o.byCTSampleOld = JSON.stringify(old.byCT).slice(0, 200);
      o.byCTSampleNew = JSON.stringify(nat.byCT).slice(0, 200);
      o.byTlSampleOld = JSON.stringify(old.byTl).slice(0, 200);
      o.byAgentSampleOld = JSON.stringify(old.byAgent).slice(0, 160);
      return json({ ok: true, v: o }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__ledgerdeep") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getSalesLedger:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old ledger" }, 200);
      const v = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const text = await gunzipText(v.z);
      const j = JSON.parse(text);
      const cols = Object.keys(j.c || {});
      const out = { topKeys: Object.keys(j), n: j.n, colCount: cols.length, cols: [] };
      for (let i = 0; i < cols.length && i < 25; i++) {
        const c = j.c[cols[i]] || {};
        const sub = Object.keys(c);
        const item = { col: cols[i], sub: sub };
        for (let s2 = 0; s2 < sub.length; s2++) {
          const val = c[sub[s2]];
          if (Array.isArray(val)) item["len_" + sub[s2]] = val.length, item["first_" + sub[s2]] = JSON.stringify(val.slice(0, 3));
          else item["val_" + sub[s2]] = JSON.stringify(val).slice(0, 80);
        }
        out.cols.push(item);
      }
      return json({ ok: true, v: out }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__ledgerrows") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getSalesLedger:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old ledger" }, 200);
      const v = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const j = JSON.parse(await gunzipText(v.z));
      const cols = j.c;
      const order = ["0", "1", "3", "6", "7", "8", "9", "12", "15", "17", "18"];
      const oldRows = [];
      const n = j.n;
      for (let r = 0; r < n; r++) {
        const t = [];
        for (let c2 = 0; c2 < order.length; c2++) {
          const col = cols[order[c2]];
          t.push(String(col.d[col.i[r]]));
        }
        oldRows.push(t.join("|"));
      }
      const mine = await ledgerRows(context.env);
      const cnt = {};
      for (let i = 0; i < oldRows.length; i++) cnt[oldRows[i]] = (cnt[oldRows[i]] || 0) - 1;
      for (let i = 0; i < mine.length; i++) cnt[mine[i]] = (cnt[mine[i]] || 0) + 1;
      const extra = [], missing = [];
      const ks = Object.keys(cnt);
      for (let i = 0; i < ks.length; i++) {
        if (cnt[ks[i]] > 0) extra.push(ks[i]);
        if (cnt[ks[i]] < 0) missing.push(ks[i]);
      }
      return json({ ok: true, v: { oldN: oldRows.length, mineN: mine.length, extraN: extra.length, missingN: missing.length, extra: extra.slice(0, 8), missing: missing.slice(0, 8) } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__ledgerdiff") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getSalesLedger:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old ledger" }, 200);
      const oldV = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const oldText = await gunzipText(oldV.z);
      const natV = JSON.parse(await nativeSalesLedger(context.env)).v;
      const newText = await gunzipText(natV.z);
      let at = -1;
      const n = Math.min(oldText.length, newText.length);
      for (let i = 0; i < n; i++) { if (oldText[i] !== newText[i]) { at = i; break; } }
      if (at < 0 && oldText.length !== newText.length) at = n;
      return json({ ok: true, v: { oldLen: oldText.length, newLen: newText.length, same: oldText === newText, firstDiffAt: at, oldAround: at >= 0 ? oldText.slice(Math.max(0, at - 60), at + 60) : null, newAround: at >= 0 ? newText.slice(Math.max(0, at - 60), at + 60) : null, oldN: oldV.n, newN: natV.n } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__attpeek") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getAttDcData:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old attdc payload" }, 200);
      const v = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const o = { topKeys: Object.keys(v) };
      const ks = Object.keys(v);
      for (let i = 0; i < ks.length && i < 14; i++) {
        const val = v[ks[i]];
        if (Array.isArray(val)) { o["len_" + ks[i]] = val.length; o["row0_" + ks[i]] = JSON.stringify(val[0]).slice(0, 300); }
        else if (val && typeof val === "object") { o["keys_" + ks[i]] = Object.keys(val).slice(0, 10); }
        else { o["val_" + ks[i]] = JSON.stringify(val).slice(0, 60); }
      }
      return json({ ok: true, v: o }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 54 probe: list the spreadsheets the service account can see, so the
  // DC / attendance reports behind getAttDcData can be identified. Read-only.
  // Build 55 probe: read any spreadsheet the service account can see (read-only).
  if (fn === "__anySheet") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    const a = (args[1] && typeof args[1] === "object") ? args[1] : {};
    try {
      const id = String(a.id || "");
      if (!id) return json({ ok: false, error: "no id" }, 200);
      const meta = await sheetMeta(context.env, id);
      const tabs = (meta.sheets || []).map(function (s) { return (s.properties || {}).title; }).filter(Boolean);
      const range = a.range || ("'" + (tabs[0] || "Sheet1") + "'!A1:Z8");
      const rows = await readRange(context.env, id, range);
      return json({ ok: true, v: { id: id, tabs: tabs, range: range, n: rows.length, rows: rows.slice(0, Math.min(rows.length, a.limit || 8)) } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__drive") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const t = await saTokenScope(context.env, "https://www.googleapis.com/auth/drive.metadata.readonly");
      const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
      const f = encodeURIComponent("files(id,name,modifiedTime,owners(emailAddress)),nextPageToken");
      const r = await fetch("https://www.googleapis.com/drive/v3/files?pageSize=100&orderBy=modifiedTime desc&fields=" + f + "&q=" + q, { headers: { authorization: "Bearer " + t } });
      const j = await r.json();
      if (j.error) return json({ ok: false, error: "drive: " + j.error.message }, 200);
      return json({ ok: true, v: j }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__attdeep") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const rec = await context.env.KV.get("snap2:vikas:getAttDcData:e10808d43975dc4007310533");
      if (!rec) return json({ ok: false, error: "no old attdc" }, 200);
      const v = (JSON.parse(JSON.parse(rec).text) || {}).v || {};
      const o = {};
      const which = ["att", "det", "daily", "dc"];
      for (let i = 0; i < which.length; i++) {
        const k = which[i];
        const mm = v[k] || {};
        const months = Object.keys(mm);
        const last = months[months.length - 1];
        const val = mm[last];
        const item = { months: months.length, lastMonth: last };
        if (Array.isArray(val)) { item.type = "array"; item.len = val.length; item.row0 = JSON.stringify(val[0]).slice(0, 240); }
        else if (val && typeof val === "object") { item.type = "object"; item.keys = Object.keys(val).slice(0, 8); item.sample = JSON.stringify(val).slice(0, 240); }
        else { item.type = typeof val; item.val = JSON.stringify(val).slice(0, 60); }
        o[k] = item;
      }
      o.agentsLen = (v.agents || []).length;
      o.agentsSample = JSON.stringify((v.agents || []).slice(0, 3));
      o.attRows = v.attRows;
      o.dcRows = v.dcRows;
      return json({ ok: true, v: o }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 68 probe: the native Man days / DC payload, so it can be diffed against
  // the old worker's snapshot field by field. Read-only.
  if (fn === "__attNat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const t0 = Date.now();
      const v = await nativeAttDcPayload(context.env);
      return json({ ok: true, v: v, ms: Date.now() - t0 }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 69 probe: the native Agent Growth Tracker base payload (read-only).
  if (fn === "__afNat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const t0 = Date.now();
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const v = await nativeAgentFunnelBase(context.env, a2);
      return json({ ok: true, v: v, ms: Date.now() - t0 }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 70 probe: the native 360 payload (read-only, not switched).
  if (fn === "__apStat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const ap = await readRange(context.env, SHEET_LEAD, "'Appointment report'!A1:AC20000");
      const aI = idxOf(ap[0] || []);
      const subs = {}, sts = {};
      let bookedFuture = 0, bookedAny = 0, createdDec = 0;
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      const todayMs = Date.parse(today + "T00:00:00Z");
      for (let r = 1; r < ap.length; r++) {
        const row = ap[r] || [];
        const sub = cell(row, aI["substatus"]), st = cell(row, aI["status"]);
        subs[sub] = (subs[sub] || 0) + 1;
        sts[st] = (sts[st] || 0) + 1;
        const bk = serDate(row[aI["appointment_booked_date"]]);
        if (bk) { bookedAny++; if (bk.getTime() > todayMs) bookedFuture++; }
        const cd = serDate(row[aI["appointment_created_date"]]);
        if (cd && cd.getUTCMonth() === 11 && cd.getUTCFullYear() === 2026) createdDec++;
      }
      return json({ ok: true, v: { rows: ap.length, createdDec: createdDec, bookedAny: bookedAny, bookedFuture: bookedFuture, today: today, subs: subs, sts: sts } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__apHdr") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const ap = await readRange(context.env, SHEET_LEAD, "'Appointment report'!A1:AC3");
      const team = await readRange(context.env, SHEET_LEAD, "'Team List'!A1:Z3");
      return json({ ok: true, v: { apHdr: (ap[0] || []).map(function(x) { return String(x === undefined || x === null ? "" : x); }), apSample: ap[1] || [], teamHdr: (team[0] || []).map(function(x) { return String(x === undefined || x === null ? "" : x); }), teamSample: team[1] || [] } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "snapBuild") {
    /* build 327d (2 Jan, main): the daily snapshot is a scheduled job, so it must not need a
       human session. A warm/cron secret may run it too; the sub-calls get a short-lived
       session minted for the owner, which is what the internal RPCs need. */
    /* this branch now sits before `uid` is initialised, so resolve the owner from the token itself */
    let _snapTok = tok, _snapOk = false;
    try { if (String(tok || "").slice(0, 3) === "s1.") { const _uS = await readSession(context.env, tok); _snapOk = !!(_uS && OWNER_ALIAS[_uS]); } } catch (e) {}
    if (!_snapOk && (warmOk(context.env, String(args[0] || "")) || cronOk(context.env, request))) {
      _snapOk = true;
      try { _snapTok = await mintSession(context.env, "vikas"); } catch (e) { _snapTok = ""; }
    }
    if (!_snapOk) return json({ ok: false, error: "No access." }, 200);
    if (!_snapTok) return json({ ok: false, error: "snapshot session mint failed" }, 200);
    const _self = new URL(context.request.url);
    const _url = _self.origin + "/api/rpc";
    const jobs = [["getMccData", {}], ["getAttDcData", {}], ["getLeadData", { month: "", nosales: 1 }], ["getLeadSales", { month: "" }], ["getLeadOverview", {}], ["getAgentFunnel", { part: "all" }], ["getAgentFunnel", { part: "base" }], ["getAgentFunnel", { part: "lead" }], ["getAgentFunnel", { part: "pros", centre: "Malad" }], ["getAgentFunnel", { part: "pros", centre: "Navi Mumbai" }], ["getAgentFunnel", { part: "pros", centre: "Pune" }], ["getAgentFunnel", { part: "pros", centre: "Thane" }]];
    const out = {};
    for (const job of jobs) {
      const f2 = job[0], a2 = job[1];
      const k2 = daySnapKey(f2, [tok, a2]);
      try {
        const rr = await fetch(_url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fn: f2, args: [_snapTok, Object.assign({}, a2, { __snapbuild: 1 })] }) });
        const j2 = JSON.parse(await rr.text());
        if (!j2 || !j2.ok || !j2.v) throw new Error((j2 && (j2.error || j2.err)) || "no payload");
        await daySnapPut(context.env, k2, j2.v);
        out[k2] = { ok: true, at: new Date().toISOString() };
      } catch (e) { out[k2] = { ok: false, error: String((e && e.message) || e) }; }
    }
    try { await context.env.KV.put("snapbuild/last", String(Date.now())); } catch (e) {}
    try { await caches.default.put(new Request("https://hub.internal/snapbuild-last"), new Response(String(Date.now()), { headers: { "cache-control": "max-age=86400" } })); } catch (e) {}
    try { await d1MetaPut(context.env, "snapbuild/last", Date.now()); } catch (e) {}
    return json({ ok: true, v: out }, 200);
  }
  /* build 335j: time the 360/E&G payload build end-to-end (owner session minted internally),
     so a cold-read regression is visible without needing an owner login in a browser. */
  if (fn === "__mccTime") {
    if (!warmOk(context.env, String(args[0] || ""))) return json({ ok: false, error: "No access." }, 200);
    try {
      const _tokM = await mintSession(context.env, "vikas");
      const _u = new URL(context.request.url).origin + "/api/rpc";
      const _t0 = Date.now();
      const _r = await fetch(_u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fn: "getMccData", args: [_tokM, {}] }) });
      const _t1 = Date.now();
      const _txt = await _r.text();
      let _ok = false, _n = 0;
      try { const _j = JSON.parse(_txt); _ok = !!_j.ok; _n = Object.keys((_j.v && _j.v.data) || {}).length; } catch (e) {}
      return json({ ok: true, v: { ms: _t1 - _t0, status: _r.status, payloadOk: _ok, centres: _n, bytes: _txt.length } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  /* maintenance: delete rows of the Dashboard Upload tab by Row Key (warm/cron secret or owner) */
  if (fn === "__duDelete") {
    const _secD = warmOk(context.env, String(args[0] || "")) || cronOk(context.env, request);
    if (!_secD) return json({ ok: false, error: "No access." }, 200);
    const want = String((args[1] && args[1].rowKey) || "").trim();
    if (!want) return json({ ok: false, error: "rowKey required" }, 200);
    try {
      const rows = await readRangeRaw(context.env, SHEET_DASH, "'Dashboard Upload'!A1:AB4000");
      const idx = [];
      for (let i = 1; i < rows.length; i++) { if (String((rows[i] || [])[5] || "").trim() === want) idx.push(i); }
      if (!idx.length) return json({ ok: true, v: { deleted: 0 } }, 200);
      const sheetId = await sheetTabId(context.env, SHEET_DASH, "Dashboard Upload");
      if (sheetId === null) return json({ ok: false, error: "tab not found" }, 200);
      const reqs = idx.slice().sort(function (a, b) { return b - a; }).map(function (i) {
        return { deleteDimension: { range: { sheetId: sheetId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } } };
      });
      const t = await accessToken(context.env, false, "https://www.googleapis.com/auth/spreadsheets");
      const res = await gfetch("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(SHEET_DASH) + ":batchUpdate", { method: "POST", headers: { authorization: "Bearer " + t, "content-type": "application/json" }, body: JSON.stringify({ requests: reqs }) });
      const j = await res.json();
      if (j.error) return json({ ok: false, error: String(j.error.message || "batchUpdate failed") }, 200);
      return json({ ok: true, v: { deleted: idx.length } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  if (fn === "__duProbe") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    if (args[1] && args[1].sa) {
      /* which service account reads/writes the sheet - needed for the Share dialog */
      let em = "";
      try { em = String((JSON.parse(context.env.SA_JSON || "{}") || {}).client_email || ""); } catch (e) {}
      return json({ ok: true, v: { sa: em } }, 200);
    }
    try {
      const rows = await readRange(context.env, SHEET_DASH, "'Dashboard Upload'!A1:AB2000");
      const hdr = (rows[0] || []).map(function(x) { return String(x === undefined || x === null ? "" : x); });
      return json({ ok: true, v: { rows: rows.length, cols: hdr.length, headers: hdr, sample: rows.slice(1, 4), last: rows.slice(-2) } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__mccCmp") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const t0 = Date.now();
      const v = await nativeMccPayload(context.env);
      const out = { ms: Date.now() - t0, at: v.at, centres: v.centres, per: {} };
      const d = v.data || {};
      Object.keys(d).forEach(function(c) {
        const x = d[c] || {};
        const arr = function(k) { return (x[k] || []).length; };
        out.per[c] = { period: x.period, today: x.today, apS: x.apS, csm: Object.keys(x.csm || {}).length, leads: arr("leads"), rms: arr("rms"), hours: arr("hours"), dailyc: arr("dailyc"), days: arr("days"), rdays: arr("rdays"), caps: arr("caps"), apFut: arr("apFut"), firstLead: (x.leads || [])[0], firstRm: (x.rms || [])[0], firstHours: (x.hours || [])[0], firstDay: (x.days || [])[0] };
      });
      return json({ ok: true, v: out }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__mccNat") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const t0 = Date.now();
      const v = await nativeMccPayload(context.env);
      return json({ ok: true, v: v, ms: Date.now() - t0 }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 72 probe: does a last-known-good copy exist for this fn/args? Read-only.
  /* build 313z (preview): why does isRevoked say yes for a fresh token? Prints every
     ingredient of the answer for one token. Warm-secret only. */
  if (fn === "__warmLog") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const raw = await cGet("warmlog/v1");
      const arr = JSON.parse(raw || "[]") || [];
      const by = {};
      arr.forEach(function (e) { const u = e.unit || "all"; by[u] = by[u] || { n: 0, ms: 0, max: 0, err: 0 }; by[u].n++; by[u].ms += e.ms || 0; by[u].max = Math.max(by[u].max, e.ms || 0); if (!e.ok) by[u].err++; });
      Object.keys(by).forEach(function (u) { by[u].avg = Math.round(by[u].ms / by[u].n); delete by[u].ms; });
      return json({ ok: true, v: { recent: arr.slice(0, 12), by: by } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "__revProbe") {
    const _prOk = warmOk(context.env, args[0]) || !!(await readSession(context.env, String(args[0] || "")));
    if (!_prOk) return json({ ok: false, error: "No access." }, 200);
    const tk = String(args[1] || args[0] || "");
    try {
      const h = (await sha(tk)).slice(0, 40);
      let kvVal = null, d1Row = null, d1Err = "";
      try { kvVal = await context.env.KV.get("rev:" + h); } catch (e) { kvVal = "ERR " + String((e && e.message) || e).slice(0, 60); }
      try {
        d1Row = await context.env.DB.prepare("SELECT tid, uid, issued, revoked_at FROM hub_sessions WHERE tid=?").bind(h).first();
      } catch (e) { d1Err = String((e && e.message) || e).slice(0, 120); }
      let cVal = null;
      try { cVal = await cGet("rev/" + h); } catch (e) {}
      let isRev = null;
      try { isRev = await isRevoked(context.env, tk); } catch (e) { isRev = "ERR " + String((e && e.message) || e).slice(0, 60); }
      return json({ ok: true, v: { tid: h, kvVal: kvVal, d1Row: d1Row, d1Err: d1Err, cVal: cVal, isRevoked: isRev, hasDB: !!context.env.DB } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "__lg") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const pu = await identity(context.env, String(args[2] || ""));
      if (!pu) return json({ ok: false, error: "No access." }, 200);
      const k = "lastgood/snap2:" + pu + ":" + String(a2.fn || "") + ":" + (await sha(JSON.stringify(a2.args || []))).slice(0, 24);
      const hit = await cGet(k);
      let bytes = 0, at = null;
      if (hit) { try { const p = JSON.parse(hit); bytes = (p.text || "").length; at = new Date(p.t || 0).toISOString(); } catch (e) {} }
      return json({ ok: true, v: { key: k, found: !!hit, bytes: bytes, at: at } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 77 probe: seed a last-known-good copy for a fn/args pair, so the cold
  // fallback can be tested end to end with a produce that really fails.
  if (fn === "__lgSeed") {
    if (!warmOk(context.env, args[0])) return json({ ok: false, error: "No access." }, 200);
    try {
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const pu = await identity(context.env, String(args[2] || ""));
      if (!pu) return json({ ok: false, error: "No access." }, 200);
      const key = "lastgood/snap2:" + pu + ":" + String(a2.fn || "") + ":" + (await sha(JSON.stringify(a2.args || []))).slice(0, 24);
      const rec = JSON.stringify({ t: Date.now(), text: String(a2.text || "{\"ok\":true,\"v\":{\"probe\":\"lastgood\"}}") });
      await cPut(key, rec, 2592000);
      const back = await cGet(key);
      return json({ ok: true, v: { key: key, written: !!back, bytes: back ? back.length : 0 } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "__health") return json({ ok: true, worker: "infinity-hub-data", stage: 1, now: new Date().toISOString() });
  if (fn === "__setCred") {
    if (!warmOk(context.env, args[0])) { return json({ ok: false, error: "No access." }, 403); }
    const o = args[1] || {};
    const u = String(o.user || "").trim().toLowerCase();
    const pw = String(o.pass || "");
    if (!u || pw.length < 8) { return json({ ok: false, error: "user and pass (min 8 chars) required" }, 200); }
    const salt = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const h = await hashV2(pw, salt, 100000);
    await context.env.KV.put("cred:" + u, JSON.stringify({ v: 2, it: 100000, salt: salt, h: h, ver: 1, at: Date.now() }));
    return json({ ok: true, v: { user: u, set: true } }, 200);
  }
  if (fn === "login") {
    const user = String(args[0] || "").trim().toLowerCase();
    try {
      const rawCred = await context.env.KV.get("cred:" + user);
      if (rawCred) {
        const cc = JSON.parse(rawCred);
        if (cc && cc.v === 2) {
          if (await verifyV2(cc, String(args[1] || ""))) { return json({ ok: true, v: await mintSession(context.env, user) }, 200); }
          return json({ ok: false, error: "Wrong user ID or password." }, 200);
        }
      }
    } catch (e) {}
    try {
      /* build 171c: no KV credential for this user - the Sheet may have one (fast path stays
         KV-only, so a normal login costs no Sheet call). */
      const shAll2 = await aclSheetList(context.env, false);
      const sh2 = shAll2 && shAll2[user];
      if (sh2 && sh2.active !== false && sh2.salt && sh2.hash) {
        if (await verifyV2({ v: 2, salt: sh2.salt, h: sh2.hash }, String(args[1] || ""))) {
          return json({ ok: true, v: await mintSession(context.env, user) }, 200);
        }
        return json({ ok: false, error: "Wrong user ID or password." }, 200);
      }
    } catch (e) {}
    /* build 216: no KV credential and no Sheet row means the ID does not exist. This used to
       fall through to the old worker (stopped since the new Hub went live), whose empty answer
       came back as a 200 with a 0-byte body - a mistyped user ID showed nothing at all on the
       sign-in screen. The old worker is gone, so this is the whole story: answer plainly. */
    return json({ ok: false, error: "Wrong user ID or password." }, 200);
  }
  if (fn === "signOut") {
    // build 312z: clear the server side too, so a copied token stops working at once.
    const revoked = await revokeSession(context.env, tok);
    /* build 313z: the identity cache answered for 10 minutes after a signOut - drop it */
    if (REV_V2) {
      try {
        const h = (await sha(String(tok))).slice(0, 24);
        await caches.default.delete(new Request(ckey("id/" + h)));
        try { await context.env.KV.delete("id2:" + h); } catch (e) {}
      } catch (e) {}
    }
    return json({ ok: true, v: { revoked: revoked } }, 200);
  }
  if (fn === "getMe") {
    const own = await readSession(context.env, tok);
    if (own) {
      // Build 133: the ACL read sat on the critical path of every load (the gate waits
      // for it). Keep it 60 s - it only changes when someone edits access.
      try {
        const mk = "me/" + own;
        const hitMe = await cGet(mk);
        if (hitMe) { try { return json({ ok: true, v: JSON.parse(hitMe) }, 200); } catch (e) {} }
        const me = await meFor2(context.env, own);
        if (me) { try { await cPut(mk, JSON.stringify(me), 60); } catch (e) {} return json({ ok: true, v: me }, 200); }
      } catch (e) {}
      const me2 = await meFor2(context.env, own);
      if (me2) return json({ ok: true, v: me2 }, 200);
    }
  }
  /* build 192: an expired or unknown token used to fall through this block and leave the
     request with an empty 200 body, so the app showed a blank page instead of a sign-in.
     Always answer getMe. */
  if (fn === "getMe") return json({ ok: false, error: "No access." }, 200);

  // Sign-in, session probe and writes go straight through: logins and ACL stay
  // exactly as they are in the old worker's KV.
  if (NO_CACHE.has(fn)) {
    try {
      const r = await callUpstream(body, UP_TIMEOUT_MS);
      return out(r.text, "pass");
    } catch (e) {
      return json({ ok: false, error: "The server did not answer" + (e && e.message ? (" (" + String(e.message).slice(0, 140) + ")") : "") + ". Press Try again." }, 504);
    }
  }
  if (WRITES.has(fn) && fn !== "saveUpload") {
    const own = await readSession(context.env, tok);
    if (own) {
      // The old worker owns every save and cannot take one without a KV write, so
      // say that plainly instead of returning "No access." (which logs the page out).
      return json({ ok: false, error: "Saving is paused until the daily server write limit resets (about 5:30 am). The data on screen is current; nothing was saved." }, 200);
    }
    try {
      const r = await callUpstream(body, UP_TIMEOUT_MS);
      const uid = await identity(context.env, tok);
      if (uid) {
        try {
          const p = JSON.parse(r.text);
          if (p && p.ok) await context.env.KV.put("dirty2:" + uid, String(Date.now()), { expirationTtl: 300 });
        } catch (e) {}
      }
      return out(r.text, "write");
    } catch (e) {
      return json({ ok: false, error: "The server did not answer" + (e && e.message ? (" (" + String(e.message).slice(0, 140) + ")") : "") + ". Press Try again." }, 504);
    }
  }

  // Build 29: Overview (getDashboardData) is native. Served from the Cache API
  // first so a page never waits on Sheets, refreshed in the background once it is
  // older than NATIVE_REFRESH_MS. KV is only a mirror.
  // Build 150: resolve the session before ANY data branch. Build 146 left the native MCC
  // branch above the old gate, so once NATIVE_MCC was switched on, getMccData answered a
  // request with no token and handed out the whole 360 payload. Everything below this line
  // needs a valid session; login, setupOwner, getMe and the diagnostics stay above it.
  const uid = await identity(context.env, tok);
  if (!uid) return json({ ok: false, error: "No access." }, 200);
  // Build 158: per-user ceiling on the heavy reads. In-memory per isolate on purpose - a KV
  // counter would burn the daily write budget the hub already runs close to. One page load
  // fires about 8 heavy calls, so 180/min only catches a loop or a runaway tab.
  try {
    if (HEAVY.has(fn)) {
      const nowMs = Date.now();
      let r = RL_HITS.get(uid);
      if (!r || nowMs - r.t > 60000) { r = { n: 0, t: nowMs }; RL_HITS.set(uid, r); }
      r.n++;
      if (RL_HITS.size > 400) { RL_HITS.forEach(function (v, k) { if (nowMs - v.t > 120000) RL_HITS.delete(k); }); }
      if (r.n > 180) return json({ ok: false, error: "Too many requests in a minute. Please wait a moment." }, 429);
    }
  } catch (e) {}
  // Build 157: a page's Refresh button sends force:true - drop this user's copies for the
  // page it is on, then answer normally (the producer rebuilds once).
  const FORCE = !!(args[1] && typeof args[1] === "object" && args[1].force);
  if (FORCE) {
    const keys = ["mcc", "ledger", "lagg", "laagg", "sales2", "attdc2", "lov2"];
    for (const k of keys) {
      try { await caches.default.delete(ckey("lg/" + k)); } catch (e) {}
      try { await context.env.KV.delete("lg:" + k); } catch (e) {}
      try { LGS.delete(k); } catch (e) {}
    }
    try {
      const l = await context.env.KV.list({ prefix: "lg:px-" + uid + "-", limit: 50 });
      for (const kk of (l.keys || [])) {
        try { await caches.default.delete(ckey(String(kk.name).replace(/^lg:/, "lg/"))); } catch (e) {}
      }
    } catch (e) {}
  }

  /* build 335 (2 Jan, main): Save to Sheet writes straight into the "Dashboard Upload" tab.
     Only that tab is ever touched. Rows are deduped by Row Key (column F). */
  if (fn === "saveUpload") {
    const meU = await meFor2(context.env, uid);
    if (!meU) return json({ ok: false, error: "No access." }, 200);
    const aU = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const rowsU = Array.isArray(aU.rows) ? aU.rows : [];
    const upId = String(aU.uploadId || ("hub360-" + Date.now()));
    if (!rowsU.length) return json({ ok: true, v: { added: 0, replaced: 0, total: 0 } }, 200);
    try {
      const cur = await readRangeRaw(context.env, SHEET_DASH, "'Dashboard Upload'!A1:AB4000");
      const keys = new Set();
      for (let i = 1; i < cur.length; i++) { const k = String((cur[i] || [])[5] || "").trim(); if (k) keys.add(k); }
      const nowIso = new Date().toISOString();
      const add = [];
      let skipped = 0;
      rowsU.forEach(function (r) {
        const a = Array.isArray(r) ? r.slice() : [];
        const key = String(a[5] || "").trim();
        if (key && keys.has(key)) { skipped++; return; }
        if (!a[0]) a[0] = nowIso;
        if (!a[1]) a[1] = upId;
        add.push(a);
        if (key) keys.add(key);
      });
      if (add.length) await sheetAppend(context.env, SHEET_DASH, "'Dashboard Upload'!A1", add);
      return json({ ok: true, v: { added: add.length, replaced: skipped, total: Math.max(0, cur.length - 1) + add.length, uploadId: upId } }, 200);
    } catch (e) {
      const _m = String((e && e.message) || e);
      if (/insufficient authentication scopes|does not have permission|permission/i.test(_m)) {
        return json({ ok: false, error: "Sheet me likhne ki permission nahi hai - kuch save nahi hua. (Sheet ko service account ke saath Editor karna padega.)" }, 200);
      }
      return json({ ok: false, error: "Save nahi ho paya - kuch save nahi hua. Dobara try karein." }, 200);
    }
  }
  // build 196: owner-only "Build now" for the daily snapshot.

  // build 198: TL names for the Access Control dropdown, and saving one against a login.
  if (fn === "tlNames") {
    if (!OWNER_ALIAS[uid]) return json({ ok: false, error: "No access." }, 200);
    return json({ ok: true, v: { names: await tlNameList(context.env) } }, 200);
  }
  if (fn === "tlGet") {
    if (!OWNER_ALIAS[uid]) return json({ ok: false, error: "No access." }, 200);
    const a4 = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const who4 = String(a4.email || "").trim().toLowerCase();
    const all4 = await hubSettingsList(context.env);
    return json({ ok: true, v: { email: who4, tlName: String(all4["tl:" + who4] || "") } }, 200);
  }
  if (fn === "tlSet") {
    if (!OWNER_ALIAS[uid]) return json({ ok: false, error: "No access." }, 200);
    const a3 = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const who = String(a3.email || "").trim().toLowerCase();
    if (!who) return json({ ok: false, error: "email required" }, 200);
    const name = String(a3.tlName || "").trim();
    const r3 = await hubSettingsSet(context.env, "tl:" + who, name);
    return json({ ok: !!(r3 && r3.ok), v: { email: who, tlName: name }, error: (r3 && r3.error) || null }, 200);
  }

  // build 196: the four slow pages are served from today's snapshot (owner only; a
  // restricted login keeps the live path so centre scoping still applies).
  /* build 231b: the AGT lead/pros/all parts are now computed natively, so they must not be
     served from the day snapshot (it still holds the build-225 empty-lead payload). */
  const AF_NS = fn === "getAgentFunnel" && /^(lead|pros|plist|all)$/.test(String((args[1] && args[1].part) || ""));
  if (DAYSNAP[fn] && !FORCE && !AF_NS && OWNER_ALIAS[uid] && !(args[1] && args[1].__snapbuild)) {
    const _dk = daySnapKey(fn, args);
    const _ds = await daySnapGet(context.env, _dk);
    if (_ds) {
      const _v = Object.assign({}, _ds.v);
      _v.srcAt = _ds.at; _v.readAt = _ds.at; _v.dailySnap = 1;
      return json({ ok: true, v: _v, tag: "daysnap" }, 200);
    }
  }

  if (fn === "getMccData" && context.env.NATIVE_MCC === "1") {
    // Build 137: the 360 / Estimate & Gaps payload used to be served only when the
    // copy was under 60 s old - anything later waited for a full four-tab sheet read
    // (15-40 s). It now goes through the same stale-serve path as the other heavy
    // reads: the page gets the last copy immediately and a background refresh runs
    // once the copy is older than 2 minutes, so the data is never more than ~2 min old.
    try {
      return await staleServe(context.env, "mcc", async function () {
        return JSON.stringify({ ok: true, v: await nativeMccPayload(context.env) });
      }, dailyTtlMs("mcc"), "native", waitUntil);
    } catch (e) {}
  }
  /* build 239b (31 Dec 09:09): getRunRateConfig and saveRunRateConfig used to go to the old
     upstream worker, which is gone, so the Overview's Branch Target / Working Days box showed
     "The server did not answer and there is no saved copy" and could not save either. They are
     native now: the config lives in the Sheet's Hub Settings under rr:<month>. */
  if (fn === "getRunRateConfig") {
    if (!uid) return json({ ok: false, error: "No access." }, 200);
    let all = {};
    try { all = await hubSettingsList(context.env); } catch (e) { all = {}; }
    const cfg = {};
    Object.keys(all || {}).forEach(function (k) {
      if (String(k).indexOf("rr:") !== 0) return;
      try { cfg[String(k).slice(3)] = JSON.parse(all[k]); } catch (e) { cfg[String(k).slice(3)] = null; }
    });
    /* build 253b: nothing saved for the month the page is showing -> fall back to the
       run-rate section of the dashboard sheet's "Dashboard Saved Data" tab, so the box shows
       the saved Working Days and Branch Targets instead of N/A. Remaining days are left blank
       because they belong to the month the numbers were saved for; the owner can set them and
       Save, which writes rr:<month> for the current month. */
    try {
      const curMk = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
      const haveAny = Object.keys(cfg).length > 0;
      if (!haveAny) {
        /* build 255b: this sheet read costs 1-2.5 s and the page asks for the config on every
           load, so the parsed values are cached for 10 minutes (they only change when the owner
           saves, and a save clears the cache). */
        const rrKey = new Request("https://hub-cache.internal/rrsheet/v1");
        try {
          const hitR = await caches.default.match(rrKey);
          if (hitR) {
            const jR = await hitR.json();
            if (jR && jR.mk && jR.cfg) { cfg[jR.mk] = jR.cfg; }
          }
        } catch (e) {}
        const rows = cfg[curMk] ? [] : await readRange(context.env, SHEET_DASH, "'Dashboard Saved Data'!A100:F150");
        let t0 = null, b0 = {}, srcMk = null, inSec = false;
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i] || [];
          const c0 = String(r[0] || "").trim();
          if (/^2\.\s*RUN-RATE/i.test(c0)) { inSec = true; continue; }
          if (!inSec) continue;
          if (/^3\./.test(c0)) break;
          if (t0 === null && typeof r[0] === "number" && typeof r[1] === "number" && Number(r[1]) > 0 && Number(r[1]) <= 31) {
            t0 = Number(r[1]);
            try { srcMk = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(r[0])) * 86400000).toISOString().slice(0, 7); } catch (e) {}
            continue;
          }
          if (c0 && typeof r[1] === "number" && Number(r[1]) > 0) b0[c0] = Number(r[1]);
        }
        if (t0 || Object.keys(b0).length) {
          const bdFirst = curMk + "-01";
          cfg[curMk] = { t: t0, r: t0, b: b0, bd: bdFirst, carriedFrom: srcMk, carried: 1 };
          try { waitUntil(caches.default.put(rrKey, new Response(JSON.stringify({ mk: curMk, cfg: cfg[curMk] }), { headers: { "content-type": "application/json" } })).catch(function () {})); } catch (e) {}
        }
      }
    } catch (e) {}
    return json({ ok: true, v: { cfg: cfg, canEdit: !!OWNER_ALIAS[uid] } }, 200);
  }
  if (fn === "saveRunRateConfig") {
    if (!OWNER_ALIAS[uid]) return json({ ok: false, error: "No access." }, 200);
    const a1 = (args[1] && typeof args[1] === "object") ? args[1] : {};
    const mm = String(a1.month || "").trim();
    if (!mm) return json({ ok: false, error: "month required" }, 200);
    const payload = { month: mm, t: a1.t === undefined ? null : a1.t, r: a1.r === undefined ? null : a1.r, b: a1.b || {}, bd: a1.bd || null, rev: (Number(a1.rev) || 0) + 1 };
    const w = await hubSettingsSet(context.env, "rr:" + mm, JSON.stringify(payload));
    if (!w || !w.ok) return json({ ok: false, error: (w && w.error) || "Sheet save failed" }, 200);
    return json({ ok: true, v: payload }, 200);
  }
  if (fn === "getProspectData" && context.env.NATIVE_PROS !== "0") {
    const mm0 = String(((args && args[1]) || {}).month || "");
    const otherMonth = /2026-1[01]/.test(mm0) || /(^|[^a-z])(oct|nov)([^a-z]|$)/i.test(mm0);
    if (!otherMonth) try {
      const a1 = (args && args[1]) || {};
      const want = String(a1.centre || "").trim();
      const pkey = prosCacheKey(want);
      let oldRec = null;
      try {
        const hit = await caches.default.match(pkey);
        if (hit) {
          const rec = await hit.json();
          if (rec && rec.text) {
            if (rec.t && Date.now() - rec.t < 5000) {
              return new Response(rec.text, { status: 200, headers: Object.assign({ "content-type": "application/json", "x-pros-cache": "hit", "cache-control": "no-store" }, cors()) });
            }
            if (rec.t && Date.now() - rec.t < 6 * 3600 * 1000) oldRec = rec;
          }
        }
      } catch (e) {}
      /* build 274 (31 Dec 14:20): a cold prospect build reads the four centres one after another
         with retries and took ~30 s, and the page sat on "reading..." for all of it. When a copy
         from the last six hours exists, it is served at once (x-pros-cache: stale) and the rebuild
         runs behind the page, so the wait is only on the very first build of a centre. */
      if (oldRec) {
        try {
          waitUntil((async function () {
            try {
              const fresh = await prosPayloadFor(context.env, want);
              await caches.default.put(pkey, new Response(JSON.stringify({ t: Date.now(), text: fresh }), { headers: { "content-type": "application/json" } }));
            } catch (e) {}
          })());
        } catch (e) {}
        return new Response(oldRec.text, { status: 200, headers: Object.assign({ "content-type": "application/json", "x-pros-cache": "stale", "cache-control": "no-store" }, cors()) });
      }
      const payload = await prosPayloadFor(context.env, want);
      try {
        waitUntil(caches.default.put(pkey, new Response(JSON.stringify({ t: Date.now(), text: payload }), { headers: { "content-type": "application/json" } })).catch(function() {}));
      } catch (e) {}
      return new Response(payload, { status: 200, headers: Object.assign({ "content-type": "application/json", "x-pros-cache": "miss", "cache-control": "no-store" }, cors()) });
    } catch (e) {}
  }
  if (fn === "getDashboardData" && context.env.NATIVE_DASH !== "0") {
    const duid = await identity(context.env, tok);
    if (!duid) return json({ ok: false, error: "No access." }, 200);
    // Build 31: a fresh key. "native2:dash" still holds a payload from the
    // build-27 experiment (raw sheet values, readAt a day old) and serving that
    // made the page say "Report not updated. Check source headers".
    const nkey = "native3:dash";
    let hit = await cGet("natdash/v2");
    if (hit) {
      try {
        const n = JSON.parse(hit);
        const age = Date.now() - (n.t || 0);
        if (age > NATIVE_REFRESH_MS) {
          waitUntil((async () => {
            try {
              const fresh = await nativeDashboard(context.env, duid);
              const rec = JSON.stringify({ t: Date.now(), text: fresh });
              await cPut("natdash/v2", rec, 900);
              await kvPutSafe(context.env, nkey, rec, { expirationTtl: SNAP_TTL_S });
            } catch (e) {}
          })());
        }
        return out(n.text, age > NATIVE_REFRESH_MS ? "native-stale" : "native");
      } catch (e) {}
    }
    try {
      const fresh = await nativeDashboard(context.env, duid);
      const rec = JSON.stringify({ t: Date.now(), text: fresh });
      await cPut("natdash/v2", rec, 900);
      await kvPutSafe(context.env, nkey, rec, { expirationTtl: SNAP_TTL_S });
      return out(fresh, "native");
    } catch (e) {
      // fall through to the snapshot path
    }
  }

  // Build 146: per-page centre enforcement (ACL layer 2, step 3). The Access Control
  // dialog writes pageCentres; this is where those centres are actually enforced on the
  // server, not just hidden in the browser. Owner and anyone without an acl2 record are
  // untouched - centresForPage returns null for them.
  /* build 282: getTenureWise, getAttDcData and getLeadSales were in SCOPED_FNS but had no
     page in PAGE_FNS, so a centre-restricted login could call them straight and read every
     centre. Each one now carries the page whose centres it must obey. */
  const PAGE_FNS = { getProspectData: "prospect", getProspectAll: "prospect", getMccData: "malad_cc", getLeadData: "lead_report", getLeadOverview: "lead_report", getLeadSales: "lead_report", getDashboardData: "overview", getAttDcData: "overview", getTenureWise: "tenure_wise", getSalesReportData: "sales_report", getSalesLedger: "sales_report", getLedgerAggregates: "sales_report", getLedgerAgentAggregates: "sales_report", getAgentFunnel: "agent_funnel" };
  if (uid && PAGE_FNS[fn]) {
    try {
      const allowed = await centresForPage(context.env, uid, PAGE_FNS[fn]);
      /* build 175: a login with a record but no centres gets nothing (it used to fall
         through to "no restriction", i.e. every centre). */
      if (allowed !== null && !allowed.length) {
        return json({ ok: false, error: "Is login ke paas koi centre assign nahi hai. Owner se Access Control me centres set karwao.", noAccess: true, centres: [] }, 200);
      }
      if (allowed && allowed.length) {
        const lo = allowed.map(function (c) { return String(c || "").trim().toLowerCase(); });
        const a1 = (args[1] && typeof args[1] === "object") ? args[1] : null;
        const norm = function (c) { return String(c || "").trim(); };
        const okc = function (c) { return lo.indexOf(norm(c).toLowerCase()) >= 0; };
        if (fn === "getProspectAll" && a1) {
          const want = (Array.isArray(a1.centres) ? a1.centres : []).map(norm).filter(Boolean);
          const keep = want.filter(okc);
          if (want.length && !keep.length) return json({ ok: false, error: "Is login ke paas in centres ka access nahi hai.", noAccess: true, centres: allowed }, 200);
          if (keep.length && keep.length < want.length) a1.centres = keep;
        } else if (a1 && a1.centre && !okc(a1.centre)) {
          return json({ ok: false, error: "Is page ka access " + norm(a1.centre) + " par nahi hai. Aapke centres: " + allowed.join(", "), noAccess: true, centres: allowed }, 200);
        }
      }
    } catch (e) {}
  }

  // Build 143: ACL layer 2. Read/write only - no page uses it yet, so the live
  // behaviour is exactly build 142 until a page asks for pageCentres.
  // Build 151: the owner's panel can add a login by NAME, keep a readable copy of the
  // password, and read back the ones it set. Existing email logins keep the old path.
  if (fn === "userAdd") {
    try { return json(await userAdd(context.env, uid, args[1]), 200); }
    catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  /* build 222: warm on demand. The cron Worker in cron/ was never deployed, so nothing kept
     the caches hot. Any signed-in page can ask for a warm AFTER it has painted (the client
     waits ~6 s), and the KV marker makes sure at most one warm runs per 10 minutes across
     every isolate and data centre. No secret in client code: the session is the guard. */
  if (fn === "warmIfStale") {
    try {
      const meWi = await readSession(context.env, tok);
      if (!meWi) return json({ ok: false, error: "No access." }, 200);
      /* build 223: the gate lives in the Cache API, not KV - today's KV write limit is spent,
         and a warm is per data centre anyway, so a per-colo marker is the right scope. */
      const gateKey = "pc:" + RS_BUILD + ":warm:gate";
      let lastWi = 0;
      try {
        const gRec = await pcGet(gateKey);
        if (gRec) { const gj = JSON.parse(gRec); if (gj && gj.t) lastWi = Number(gj.t); }
      } catch (e) {}
      if (lastWi && (Date.now() - lastWi) < 10 * 60 * 1000) return json({ ok: true, v: { started: false, lastAt: new Date(lastWi).toISOString() } }, 200);
      try { await pcPut(gateKey, JSON.stringify({ t: Date.now() })); } catch (e) {}
      const uWi = new URL(context.request.url);
      try {
        context.waitUntil(fetch(uWi.origin + "/api/rpc", {
          method: "POST",
          headers: { "content-type": "application/json", "x-hub-warm": "1" },
          body: JSON.stringify({ fn: "__warm", args: [String(context.env.WARM_SECRET || "")] })
        }).catch(function () {}));
      } catch (e) {}
      return json({ ok: true, v: { started: true, at: new Date().toISOString() } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  /* ===== build 313 (1 Jan 2027): Ask AI - the Hub's own assistant =====
     Server-side scope: the session decides the centres, never the question. */
  if (fn === "aiAsk") {
    try {
      const uidA = await identity(context.env, tok);
      if (!uidA) return json({ ok: false, error: "No access." }, 200);
      const aA = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const qA = String(aA.q || "").slice(0, 300);
      if (!qA) return json({ ok: false, error: "Sawal khali hai." }, 200);
      const rA = await aiAnswer(context.env, uidA, qA, String(aA.lang || "hi"));
      const rec = { t: new Date().toISOString(), by: uidA, q: qA, intent: (rA && rA.v && rA.v.intent) || "error", ok: !!(rA && rA.ok), head: (rA && rA.v && rA.v.head) || (rA && rA.error) || "", path: (rA && rA.v && rA.v.path) || "", tool: (rA && rA.v && rA.v.tool) || "", ms: (rA && rA.v && rA.v.ms) || 0 };
      let logOk = false;
      try { logOk = await aiLogPush(context.env, rec); } catch (e) { logOk = false; }
      try { if (rA && rA.v) rA.v.logOk = logOk; } catch (e) {}
      return json(rA, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "aiLogs") {
    try {
      const uidL = await identity(context.env, tok);
      const meL = uidL ? await meFor2(context.env, uidL) : null;
      if (!meL || !meL.owner) return json({ ok: false, error: "Only the owner can see the AI log." }, 200);
      const arr = await aiLogRead(context.env);
      return json({ ok: true, v: { rows: arr, count: arr.length, store: "cache+kv", key: AI_LOG_URL } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  /* build 208: the sheet cache panel - when the data was read, and an owner-only refresh */
  if (fn === "cacheInfo") {
    try {
      const meC = await meFor2(context.env, uid);
      if (!meC) return json({ ok: false, error: "No access." }, 200);
      let oldest = 0, n = 0;
      RS_META.forEach(function (t) { if (!oldest || t < oldest) oldest = t; n++; });
      let warmAt = "";
      try {
        const gW = await context.env.KV.get("warm:last");
        if (gW && Number(gW)) warmAt = new Date(Number(gW)).toISOString();
      } catch (e) {}
      if (!warmAt) try {
        const wRec = await pcGet("pc:" + RS_BUILD + ":warm:last");
        if (wRec) { const wj = JSON.parse(wRec); if (wj && wj.t) warmAt = new Date(wj.t).toISOString(); }
      } catch (e) {}
      return json({ ok: true, v: { ranges: n, ttlMin: Math.round(RS_TTL_MS / 60000), oldest: oldest ? new Date(oldest).toISOString() : "", warmAt: warmAt, now: new Date().toISOString(), owner: !!meC.owner } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "cacheClear") {
    try {
      const meR = await meFor2(context.env, uid);
      if (!meR || !meR.owner) return json({ ok: false, error: "Only the owner can refresh the cache." }, 200);
      RSHARE.clear(); RS_META.clear();
      let cleared = 0;
      try {
        const lst = await context.env.KV.list({ prefix: "rng:" + RS_BUILD + ":", limit: 1000 });
        for (const k of (lst.keys || [])) { try { await context.env.KV.delete(k.name); cleared++; } catch (e) {} }
      } catch (e) {}
      return json({ ok: true, v: { cleared: cleared, at: new Date().toISOString() } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "pwGet") {
    try {
      const me = await meFor2(context.env, uid);
      if (!me || (!me.owner && !me.canEdit)) return json({ ok: false, error: "No access." }, 200);
      return json({ ok: true, v: { users: await pwRead(context.env) } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "pwShow") {
    try {
      const meSh = await meFor2(context.env, uid);
      if (!meSh || !meSh.owner) return json({ ok: false, error: "Only the owner can see a password." }, 200);
      const aSh = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const emSh = String(aSh.email || "").trim().toLowerCase();
      if (!emSh) return json({ ok: false, error: "email required" }, 200);
      const recSh = await pwEncGet(context.env, emSh);
      if (!recSh) return json({ ok: true, v: { email: emSh, password: null, source: null, note: "No stored password - set a new one." } }, 200);
      return json({ ok: true, v: { email: emSh, password: recSh.password, source: recSh.source } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "pwSet") {
    try {
      const me = await meFor2(context.env, uid);
      if (!me || (!me.owner && !me.canEdit)) return json({ ok: false, error: "No access." }, 200);
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const em = String(a2.email || "").trim().toLowerCase();
      if (!em || !a2.password) return json({ ok: false, error: "email and password required" }, 200);
      await pwStore(context.env, em, String(a2.password), uid);
      /* build 172: a password set writes the login hash to KV cred (login still reads it)
         and the same salt/hash into the Sheet row, so the Sheet stays the source of truth. */
      let saltN = null, hashN = null;
      try {
        saltN = b64url(crypto.getRandomValues(new Uint8Array(16)));
        hashN = await hashV2(String(a2.password), saltN, 100000);
        await context.env.KV.put("cred:" + em, JSON.stringify({ v: 2, it: 100000, salt: saltN, h: hashN, ver: 1, at: Date.now() }));
      } catch (e) {}
      try {
        const a2p = await acl2Map(context.env);
        const recP = a2p.users[em] || {};
        const shP = (await aclSheetList(context.env, true)) || {};
        const c0p = shP[em] || {};
        await aclSheetWrite(context.env, aclSheetRecParams(em, {
          centres: recP.centres, pages: recP.pages, pageCentres: recP.pageCentres, tl: recP.tl, canEdit: recP.canEdit,
          salt: saltN || c0p.salt || "", hash: hashN || c0p.hash || ""
        }));
      } catch (e) {}
      return json({ ok: true, v: { email: em, stored: true, sheet: true, cred: !!hashN } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  // aclSet carries a new password for an existing login: let the upstream set it, then
  // keep the owner's readable copy.
  if (fn === "aclSet") {
    /* Build 160: the owner is never blocked by the old upstream's centre guard
       ("You can only change agents of your own centre"). For the owner the change is
       written natively - acl2 record + readable password + login hash - and the
       upstream is not called at all. */
    try {
      const meO = await meFor2(context.env, uid);
      if (meO && meO.owner) {
        const a2o = (args[1] && typeof args[1] === "object") ? args[1] : {};
        const emo = String(a2o.email || "").trim().toLowerCase();
        if (emo) {
          try {
            const cur = await acl2Map(context.env);
            const rec = cur.users[emo] || { centres: [], pageCentres: {}, pages: [], tl: false, canEdit: false, label: emo };
            if (a2o.centres !== undefined) rec.centres = (a2o.centres === "all") ? "all" : (Array.isArray(a2o.centres) ? a2o.centres : rec.centres);
            if (Array.isArray(a2o.pages)) rec.pages = a2o.pages;
            if (a2o.canEdit !== undefined) rec.canEdit = !!a2o.canEdit;
            rec.label = rec.label || emo;
            cur.users[emo] = rec; cur.v = 1; cur.updatedAt = new Date().toISOString(); cur.by = uid;
            await context.env.KV.put(ACL2_KEY, JSON.stringify(cur));
          } catch (e) {}
          let saltO = null, hO = null;
          if (a2o.password) {
            try { await pwStore(context.env, emo, String(a2o.password), uid); } catch (e) {}
            try {
              saltO = b64url(crypto.getRandomValues(new Uint8Array(16)));
              hO = await hashV2(String(a2o.password), saltO, 100000);
              await context.env.KV.put("cred:" + emo, JSON.stringify({ v: 2, it: 100000, salt: saltO, h: hO, ver: 1, at: Date.now() }));
            } catch (e) {}
          }
          /* build 175: the owner's save used to stop at KV, so the new password hash and the
             centre/pages/canEdit values never reached the Sheet row (the store). Write it. */
          let sheetOk = false, sheetErr = null;
          try {
            const shARaw = await aclSheetList(context.env, true);
            if (shARaw === null) throw new Error("sheet read failed");
            const shA = shARaw || {};
            const curA = shA[emo] || {};
            const a2now = await acl2Map(context.env);
            const recA = a2now.users[emo] || {};
            const wA = await aclSheetWrite(context.env, aclSheetRecParams(emo, {
              centres: recA.centres, pages: recA.pages, pageCentres: recA.pageCentres, tl: recA.tl, canEdit: recA.canEdit,
              salt: saltO || curA.salt || undefined, hash: hO || curA.hash || undefined
            }));
            sheetOk = !!(wA && wA.ok);
            if (!sheetOk) sheetErr = (wA && wA.error) || "sheet said no";
          } catch (e) { sheetErr = String((e && e.message) || e); }
          return json({ ok: true, v: { email: emo, stored: true, owner: true, sheet: sheetOk, sheetError: sheetErr } }, 200);
        }
      }
    } catch (e) {}
    try {
      const r = await callUpstream(body, UP_TIMEOUT_MS);
      let okk = false;
      try { const pj = JSON.parse(r.text); okk = !!(pj && pj.ok); } catch (e) {}
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      if (okk && a2.password) {
        try { await pwStore(context.env, String(a2.email || "").trim().toLowerCase(), String(a2.password), uid); } catch (e) {}
      }
      return out(r.text, "pass");
    } catch (e) {
      return json({ ok: false, error: "The server did not answer" + (e && e.message ? (" (" + String(e.message).slice(0, 140) + ")") : "") + ". Press Try again." }, 504);
    }
  }
  if (fn === "settingsGet") {
    try {
      const meS = await meFor2(context.env, uid);
      if (!meS) return json({ ok: false, error: "No access." }, 200);
      const all = await hubSettingsList(context.env);
      /* build 277 (1 Jan 00:36): the settings store now keeps the 360 report link per month
         (sheet360:2026-12) while the pages ask for the bare key "sheet360", so the link box came
         up empty and it looked like the store had been wiped. Fill the bare key from the current
         month, then the newest month present. Nothing is written to the sheet. */
      try {
        if (!all["sheet360"]) {
          const istM = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
          let pick = all["sheet360:" + istM] ? "sheet360:" + istM : "";
          if (!pick) {
            const months = Object.keys(all).filter(function (k) { return k.indexOf("sheet360:") === 0 && all[k]; }).sort();
            if (months.length) pick = months[months.length - 1];
          }
          if (pick) { all["sheet360"] = all[pick]; all["sheet360From"] = pick; }
        }
      } catch (e) {}
      return json({ ok: true, v: { settings: all } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "settingsSet") {
    try {
      const meS = await meFor2(context.env, uid);
      if (!meS || (!meS.owner && !meS.canEdit)) return json({ ok: false, error: "No access." }, 200);
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const key = String(a2.key || "").trim();
      const val = String(a2.value === undefined || a2.value === null ? "" : a2.value).trim();
      if (!key) return json({ ok: false, error: "key required" }, 200);
      if (val && key.indexOf("sheet360") === 0 && !sheetIdFromUrl(val)) return json({ ok: false, error: "Ye Google Sheet ka link nahi lagta. Poora sheet URL paste karo." }, 200);
      const w = await hubSettingsSet(context.env, key, val);
      if (!w.ok) return json({ ok: false, error: "Save failed: " + w.error }, 200);
      return json({ ok: true, v: { key: key, value: val } }, 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "aclList") {
    try {
      const meL = await meFor2(context.env, uid);
      if (!meL || (!meL.owner && !meL.canEdit)) return json({ ok: false, error: "No access." }, 200);
      return json(await aclListNative(context.env), 200);
    } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "acl2Get") {
    try { return json(await acl2Get(context.env, uid), 200); } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "acl2Set") {
    try { return json(await acl2Set(context.env, uid, args[1]), 200); } catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }

  if (fn === "userDelete") {
    const meD = await meFor2(context.env, uid);
    if (!meD || !meD.owner) return json({ ok: false, error: "No access." }, 200);
    const emD = aclIdOf(args[1]);
    if (!emD) return json({ ok: false, error: "email required" }, 200);
    if (emD === "vikas" || emD === "guptavikas3433@gmail.com") return json({ ok: false, error: "Owner login cannot be deleted." }, 200);
    const res = { email: emD };
    /* build 175: revoke first. Login falls back to the Sheet when KV has no credential, so
       the Sheet row must stop authenticating before anything else - and if the row cannot be
       deleted it is disabled (active=false) instead of being left as a working login. */
    let sheetRevoked = false, sheetErr = null;
    try {
      const shDel = await aclSheetWrite(context.env, { a: "delete", user: emD });
      sheetRevoked = !!(shDel && shDel.ok);
      if (!sheetRevoked) {
        const a2r = await acl2Map(context.env);
        const recR = a2r.users[emD] || {};
        const wOff = await aclSheetWrite(context.env, aclSheetRecParams(emD, {
          centres: recR.centres, pages: recR.pages, pageCentres: recR.pageCentres, tl: recR.tl, canEdit: false,
          active: false, salt: "", hash: ""
        }));
        sheetRevoked = !!(wOff && wOff.ok);
        if (!sheetRevoked) sheetErr = (wOff && wOff.error) || (shDel && shDel.error) || "sheet said no";
      }
      res.sheet = sheetRevoked;
      if (sheetErr) res.sheetError = sheetErr;
    } catch (e) { res.sheetError = String((e && e.message) || e); }
    try {
      const a2d = await acl2Map(context.env);
      if (a2d.users && a2d.users[emD]) { delete a2d.users[emD]; a2d.v = 1; a2d.updatedAt = new Date().toISOString(); a2d.by = uid; await context.env.KV.put(ACL2_KEY, JSON.stringify(a2d)); }
    } catch (e) {}
    try { await context.env.KV.delete("cred:" + emD); res.cred = true; } catch (e) {}
    try { await pwDelete(context.env, emD); res.pw = true; } catch (e) {}
    /* build 218: deleting a login must also blank its readable copy in the Sheet (encrypted
       pwe: and the older plaintext pw:), otherwise the password outlives the account. */
    try { const d1 = await hubSettingsDel(context.env, "pwe:" + emD); res.pweCleared = !!(d1 && d1.ok); } catch (e) {}
    try { const d2 = await hubSettingsDel(context.env, "pw:" + emD); res.pwCleared = !!(d2 && d2.ok); } catch (e) {}
    /* build 227b/229b: the TL note row goes with the login too, and all three rows are removed
       from the Sheet rather than left blank. */
    try { const d3 = await hubSettingsDel(context.env, "tl:" + emD); res.tlCleared = !!(d3 && d3.ok); } catch (e) {}
    try { await cPut("me/" + emD, "", 1); } catch (e) {}
    if (!sheetRevoked) return json({ ok: false, error: "Sheet row delete/disable failed - the login may still work from the Sheet. Try again.", v: res }, 200);
    return json({ ok: true, v: res }, 200);
  }

  // Build 161: Tenure Wise page - the new tab joined to the ledger.
  if (fn === "getTenureWise") {
    try {
      return await staleServe(context.env, "tenure", function () { return nativeTenureWise(context.env); }, 300000, "native", waitUntil);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  // Build 51: the sales ledger blob itself (gzip+base64 columnar), from the sheet.
  if (fn === "getSalesLedger" && context.env.NATIVE_LEDGER !== "0") {
    try {
      return await staleServe(context.env, "ledger", function () { return nativeSalesLedger(context.env); }, dailyTtlMs("ledger"), "native", waitUntil);
    } catch (e) {
      // fall through to the old snapshot path
    }
  }

  // Build 43: Sales ledger aggregates from the sheet.
  if (fn === "getLedgerAggregates" && context.env.NATIVE_LAGG !== "0") {
    try {
      return await staleServe(context.env, "lagg", function () { return nativeLedgerAgg(context.env); }, dailyTtlMs("lagg"), "native", waitUntil);
    } catch (e) {
      // fall through to the old snapshot path
    }
  }

  // Build 76: ledger agent aggregates from the sheet (the page's own row shape).
  if (fn === "getLedgerAgentAggregates" && context.env.NATIVE_LAAGG !== "0") {
    try {
      return await staleServe(context.env, "laagg", function () { return nativeLedgerAgentAgg(context.env); }, dailyTtlMs("laagg"), "native", waitUntil);
    } catch (e) {
      // fall through to the old upstream
    }
  }

  // Build 32: Sales Report from the sheet.
  if (fn === "getSalesReportData" && context.env.NATIVE_SALES !== "0") {
    try {
      return await staleServe(context.env, "sales2", function () { return nativeSalesCached2(context.env); }, dailyTtlMs("sales2"), "native", waitUntil);
    } catch (e) {
      // fall through to the old snapshot path
    }
  }


  // Build 129: the attendance/DC read is the heaviest native read on the Overview
  // (4.7s on its own, 18-19s when four heavy calls land together). Serve the copy at
  // once and refresh behind it, exactly like the ledger.
  if (fn === "getAttDcData" && context.env.NATIVE_ATT !== "0") {
    try {
      return await staleServe(context.env, "attdc2", function () { return nativeAttDcText(context.env); }, dailyTtlMs("attdc2"), "native", waitUntil);
    } catch (e) {
      // fall through to the native/upstream path below
    }
  }

  // Build 132: Prospect and 360 have no native builder - they are upstream reads that
  // cost 3-5 s on the request path. Serve a per-user copy (120 s) and refresh behind it.
  // Build 138: Agent Growth Tracker needs every centre at once. It used to fire one
  // getProspectData call per centre; those four reads serialised behind the single
  // refresh lock and the page sat on "Loading" for 10-13 s. One request now returns
  // all centres, each centre still served from its own 2-minute copy.
  if (fn === "getProspectAll") {
    // Build 142: one request for all centres, built from the SAME per-centre path the
    // Prospect page uses. Asking the upstream for the all-centre payload looked fine
    // but came back from a stale isolate (Thane 220 prospects, readAt two days old)
    // while the per-centre read was fresh (249, readAt seconds old). So this calls our
    // own /api/rpc four times in parallel - each one hits the per-centre copy the page
    // already keeps warm - and returns the same numbers the Prospect page shows.
    try {
      const a2 = (args[1] && typeof args[1] === "object") ? args[1] : {};
      const want = (Array.isArray(a2.centres) ? a2.centres : []).map(function (c) { return String(c || "").trim(); }).filter(Boolean);
      const month = a2.month || "";
      const self = new URL(context.request.url);
      const url = self.origin + "/api/rpc";
      const one = async function (ce) {
        const rr = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ fn: "getProspectData", args: [tok, { month: month, centre: ce }] }),
        });
        const txt = await rr.text();
        const j = JSON.parse(txt);
        const v = (j && j.v) || {};
        const src = (v.sources || []).filter(function (s) { return String((s && s.centre) || "").trim().toLowerCase() === String(ce).trim().toLowerCase(); })[0];
        if (!j || !j.ok || !src) throw new Error("no data for " + ce);
        return { src: src, v: v };
      };
      const parts = await Promise.all(want.map(function (ce) {
        return one(ce).then(function (r) { return { ce: ce, r: r }; }).catch(function (e) { return { ce: ce, err: String((e && e.message) || e) }; });
      }));
      const sources = [];
      const incomplete = [];
      let first = null;
      parts.forEach(function (p) {
        if (p.r && p.r.src) { sources.push(p.r.src); if (!first) first = p.r.v; } else incomplete.push(p.ce);
      });
      if (!sources.length) return json({ ok: false, error: "no centre loaded", incomplete: incomplete }, 200);
      const v0 = first || {};
      return json({ ok: true, v: { months: v0.months || [], month: v0.month || month, nowIst: v0.nowIst || "", readAt: v0.readAt || "", sources: sources, incomplete: incomplete } }, 200);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 200);
    }
  }

  if (fn === "getProspectData" || fn === "getMccData") {
    try {
      const PK = "px-" + uid + "-" + fn + "-" + (await sha(JSON.stringify(args.slice(1) || []))).slice(0, 12);
      const _ttl = fn === "getMccData" ? dailyTtlMs() : PROS_TTL_MS;
      return await staleServe(context.env, PK, async function () {
        const rr = await callUpstream(body, REFRESH_TIMEOUT_MS);
        // Build 133: the 360 report's daily report files now live as tabs in the new
        // "Infinity 360 Report" sheet, so no folder drop is needed. The old worker's
        // payload is kept and only the sheet-owned fields are replaced.
        if (fn !== "getMccData") return rr.text;
        let txt = rr.text;
        try {
          const S = await nativeSheet360(context.env);
          txt = mergeMcc(txt, S);
        } catch (e) {}
        return txt;
      }, _ttl, "native", waitUntil);
    } catch (e) {
      // fall through to the snapshot path
    }
  }

  // Build 226b: getAgentFunnel out of the payload cache (it answers from its own snapshots; a stale
  // cached copy kept the page on the old failed payload).
  // Build 131: the agent funnel base is a sheet read that only the Agent Growth
  // Tracker and Estimate & Gaps need; it blocked those pages for 3-5 s. Serve the
  // per-user copy (120 s) and refresh behind it.
  if (fn === "getAgentFunnel" && String((args[1] && args[1].part) || "base") === "base") {
    try {
      const AFK = "afun-" + uid + "-" + (await sha(JSON.stringify([(args[1] && args[1].part) || "base", (args[1] && args[1].month) || ""]))).slice(0, 12);
      return await staleServe(context.env, AFK, function () { return nativeAgentFunnelText(context.env, (args[1] && typeof args[1] === "object") ? args[1] : {}); }, dailyTtlMs(), "native", waitUntil);
    } catch (e) {
      // fall through to the native/upstream path below
    }
  }

  /* build 225 (31 Dec 3:10am): the old worker (infinity-hub-real) that answered the AGT
     "lead" and "pros" parts is gone, so those two parts returned ok:false and the page sat
     on its 12 s watchdog with "The sheets did not answer in time". They now answer with an
     empty, valid shape plus a warn line, so the page draws the roster and sales it has and
     says plainly which totals are missing. No numbers are invented. */
  if (fn === "__nativeLeadPart") {
    try { return json({ ok: true, v: await nativeAgentFunnelLead(context.env, args[1] || {}) }, 200); }
    catch (e) { return json({ ok: false, error: String((e && e.message) || e) }, 200); }
  }
  if (fn === "getAgentFunnel") {
    const afPart = String((args[1] && args[1].part) || "base");
    if (afPart === "lead") {
      try { return json({ ok: true, v: await nativeAgentFunnelLead(context.env, (args[1] && typeof args[1] === "object") ? args[1] : {}) }, 200); }
      catch (e) {
        return json({ ok: true, v: { part: "lead", lead: [], readAt: new Date().toISOString(), warn: ["Lead sheet read failed"] } }, 200);
      }
    }
    if (afPart === "pros" || afPart === "plist") {
      const afC = String((args[1] && args[1].centre) || "");
      try {
        const pv = await nativeAgentFunnelPros(context.env, (args[1] && typeof args[1] === "object") ? args[1] : {});
        pv.part = afPart;
        return json({ ok: true, v: pv }, 200);
      } catch (e) {
        return json({ ok: true, v: { part: afPart, centre: afC, pros: [], plist: [], err: afC ? [afC] : [], readAt: new Date().toISOString(), warn: ["Prospect sheet read failed"] } }, 200);
      }
    }
    if (afPart === "all") {
      try {
        const _b = await nativeAgentFunnelBase(context.env, (args[1] && typeof args[1] === "object") ? args[1] : {});
        const _pros = {};
        await Promise.all((_b.centres || []).map(async function (c) {
          try { _pros[c] = await nativeAgentFunnelPros(context.env, { centre: c }); }
          catch (e) { _pros[c] = { part: "pros", centre: c, pros: [], err: [c], readAt: new Date().toISOString() }; }
        }));
        const _prosTotals = { pros: 0, com: 0, mtd: 0, dc: 0, leads: 0, int: 0, paid: 0, centresRead: 0, centresExpected: 0, failed: [] };
        Object.keys(_pros).forEach(function (c) {
          const pv = _pros[c] || {};
          /* build 257b (31 Dec): a centre that failed its sheet read contributes nothing, which used
             to make the sum look like a real (smaller) total. Count what actually came back so the
             pages can refuse to show a partial total. */
          _prosTotals.centresExpected++;
          if (pv.totals) { _prosTotals.centresRead++; _prosTotals.com += pv.totals.com || 0; _prosTotals.mtd += pv.totals.mtd || 0; _prosTotals.dc += pv.totals.dc || 0; _prosTotals.leads += pv.totals.leads || 0; }
          else { _prosTotals.failed.push(c); }
          (pv.pros || []).forEach(function (r) { _prosTotals.pros += r[2] || 0; _prosTotals.int += r[6] || 0; _prosTotals.paid += r[7] || 0; });
        });
        let _leadN = null;
        try { _leadN = await nativeAgentFunnelLead(context.env, (args[1] && typeof args[1] === "object") ? args[1] : {}); } catch (e) { _leadN = { part: "lead", lead: [], readAt: new Date().toISOString(), warn: ["Lead sheet read failed"] }; }
        return json({ ok: true, v: {
          part: "all", month: _b.month, monthLabel: _b.monthLabel, months: _b.months,
          from: _b.from, to: _b.to, readAt: new Date().toISOString(),
          base: _b, lead: _leadN, prosTotals: _prosTotals,
          pros: _pros, srcAt: _b.srcAt, stale: false,
        } }, 200);
      } catch (e) { /* fall through to the old path */ }
    }
  }

  // Build 117: the lead overview comes straight from the lead sheet. If that read
  // fails, the snapshot path below still runs exactly as it did in build 115.
  if (fn === "getLeadOverview" && context.env.NATIVE_LOV !== "0") {
    try {
      // Build 128: serve the copy at once, refresh in the background - the same
      // pattern the ledger uses. Before this, a cold colo made the Overview wait
      // ~2s on a live Lead sheet read; now the wait is off the request path.
      return await staleServe(context.env, "lov2", function () { return nativeOverviewCached(context.env); }, dailyTtlMs("lov2"), "native", waitUntil);
    } catch (e) {
      // fall through to the old snapshot path
    }
  }

  // build 195: the old hub is stopped, so the Lead Report's two reads get a native
  // builder here (same sheet readers the lead rows and the sales file already use).
  /* build 313 (1 Jan 16:13): getLeadConfig was still proxied to the old worker host, which no
     longer answers /api/rpc - every Lead Report / AGT open paid a ~4.4 s failure and then got a
     29 Dec copy. The config only gates the edit button and names the months, and we already read
     the lead sheet natively, so build it from that. */
  if (fn === "getLeadConfig") {
    /* build 318 (2 Jan 02:05): this branch used to fall through to the generic path whenever the
       build threw, and that path asks the dead old hub, which answers with an HTML page - so
       getLeadConfig came back as HTML instead of JSON. It now always answers JSON: the cached
       copy with its age, else a native build, else the last good copy, else a minimal config. */
    let _lcV = null, _lcAge = 0;
    try {
      const h3 = await cGet("leadcfg/v3");
      if (h3) { const o = JSON.parse(h3); if (o && o.v) { _lcV = o.v; _lcAge = Math.max(0, Math.round((Date.now() - (o.t || 0)) / 1000)); } }
    } catch (e) {}
    if (_lcV && _lcAge < 300) return json({ ok: true, v: Object.assign({}, _lcV, { age: _lcAge }) }, 200);
    try {
      /* build 313j/k: the shared lead cache (natlead/v3, kept warm by __warm) already carries
         the month, so this no longer rebuilds the 16k-row payload; the small answer itself is
         cached 5 min, which keeps the first caller off the build as well. */
      const natC = await nativeLeadCached(context.env);
      let moC = (natC && natC.month) ? String(natC.month) : "";
      if (!moC) { try { const fullM = await nativeLeadPayload(context.env); moC = fullM && fullM.month ? String(fullM.month) : ""; } catch (e) {} }
      const atC = (natC && natC.srcAt) || new Date().toISOString();
      const cfgV = {
        allowed: true, canEdit: true,
        months: (moC ? [moC] : []).map(function (m) { return { month: m, seed: false, updatedAt: "" }; }),
        cfg: { chat360: "Chat360", apptAgents: null },
        readAt: atC, srcAt: atC, stale: false, native: 1, age: 0
      };
      try { await cPut("leadcfg/v3", JSON.stringify({ t: Date.now(), v: cfgV }), 900); } catch (e) {}
      return json({ ok: true, v: cfgV }, 200);
    } catch (e) {}
    if (_lcV) return json({ ok: true, v: Object.assign({}, _lcV, { age: _lcAge, stale: 1 }) }, 200);
    try { const h2 = await cGet("leadcfg/v2"); if (h2) return json({ ok: true, v: Object.assign(JSON.parse(h2), { age: 0, stale: 1 }) }, 200); } catch (e) {}
    return json({ ok: true, v: { allowed: true, canEdit: true, months: [], cfg: { chat360: "Chat360", apptAgents: null }, readAt: new Date().toISOString(), srcAt: "", stale: true, age: 0, native: 1 } }, 200);
  }
  /* build 318: the Prospect page's config call had no native source - it went to the dead old hub,
     so a cold caller got "The server did not answer and there is no saved copy". Built here from
     the same prospect payload the page already reads, cached with its age, and it never errors. */
  if (fn === "getProspectConfig") {
    let _pcV = null, _pcAge = 0;
    /* build 326b (2 Jan): the config cache was one global key, so a restricted login's
       one-centre config was served to the owner (and vice versa). Key it by the login's scope. */
    let _pScope = "owner";
    try {
      const meS = await meFor2(context.env, uid);
      if (meS && !meS.owner && meS.centres && meS.centres !== "all") {
        const aS = (typeof meS.centres === "string" ? [meS.centres] : meS.centres).map(function (x) { return String(x || "").trim().toLowerCase(); }).filter(Boolean);
        if (aS.length) _pScope = aS.sort().join("-");
      }
    } catch (e) {}
    const _pcKey = "proscfg/v5/" + _pScope;
    try {
      /* build 320b: v3 - a config cached by the old build could hold one centre only */
      const h = await cGet(_pcKey);
      if (h) { const o = JSON.parse(h); if (o && o.v) { _pcV = o.v; _pcAge = Math.max(0, Math.round((Date.now() - (o.t || 0)) / 1000)); } }
    } catch (e) {}
    /* build 318c: an empty config is not worth caching - it was written once when the build
       failed and then served for ten minutes, hiding the real sources. */
    if (_pcV && (_pcV.sources || []).length && _pcAge < 600) return json({ ok: true, v: Object.assign({}, _pcV, { age: _pcAge }) }, 200);
    try {
      let p = null;
      try { p = JSON.parse(await prosPayloadFor(context.env, "")); } catch (e) { p = null; }
      /* build 318b: the all-centres build is the expensive one and can fail on a cold colo.
         The page's own prospect read (getProspectData) already has the cache, the stale copy
         and the retries, so borrow its answer through our own /api/rpc before giving up. */
      if (!p || !(p.sources || []).length) {
        try {
          const _u = new URL(context.request.url).origin + "/api/rpc";
          const _r = await fetch(_u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fn: "getProspectData", args: [tok, {}] }) });
          const _j = JSON.parse(await _r.text());
          if (_j && _j.ok && _j.v && (_j.v.sources || []).length) p = _j.v;
        } catch (e) {}
      }
      const src = (p && p.sources) || [];
      /* build 320b (2 Jan, Vikas live: "baki centers prospect q nhi dekh rah hai"): the centre
         list came from the all-centres payload, and that build is out of the warm rotation
         because it busts the subrequest cap. On a cold colo it returned one centre, the config
         cached it for 15 minutes and the Prospect page showed only that centre. The list is the
         fixed four now; a centre whose payload is missing keeps the current month so the page
         still asks for it by name and its own per-centre read fills it. */
      const CANONP = ["Malad", "Navi Mumbai", "Pune", "Thane"];
      const monP = (p && p.month) || new Date(Date.now() + 19800000).toISOString().slice(0, 7);
      const seenP = {}, rowsP = [];
      src.forEach(function (s) {
        const t = String((s && s.title) || "").trim();
        if (!t || seenP[t.toLowerCase()]) return;
        seenP[t.toLowerCase()] = 1;
        rowsP.push({ month: s.month || monP, centre: t, updatedAt: s.updatedAt || "" });
      });
      CANONP.forEach(function (c) { if (seenP[c.toLowerCase()]) return; seenP[c.toLowerCase()] = 1; rowsP.push({ month: monP, centre: c, updatedAt: "" }); });
      /* build 325b (2 Jan): the fixed four are the OWNER's list. A restricted login must only see
         its own centres here - otherwise the page asks for all four payloads and a Malad-only
         login showed company prospect numbers (435 committed instead of Malad's 120). */
      let rowsP2 = rowsP;
      try {
        const meC = await meFor2(context.env, uid);
        if (meC && !meC.owner && meC.centres && meC.centres !== "all") {
          const allow = (typeof meC.centres === "string" ? [meC.centres] : meC.centres).map(function (x) { return String(x || "").trim().toLowerCase(); }).filter(Boolean);
          if (allow.length) rowsP2 = rowsP.filter(function (r) { return allow.indexOf(String(r.centre).trim().toLowerCase()) >= 0; });
        }
      } catch (e) {}
      const v = {
        allowed: true, canEdit: true,
        centres: rowsP2.map(function (r) { return r.centre; }),
        sources: rowsP2.map(function (r) { return { month: r.month, centre: r.centre, seed: false, updatedAt: r.updatedAt }; }),
        month: monP, nowIst: (p && p.nowIst) || "", readAt: new Date().toISOString(), age: 0
      };
      if ((v.sources || []).length) { try { await cPut(_pcKey, JSON.stringify({ t: Date.now(), v: v }), 900); } catch (e) {} }
      return json({ ok: true, v: v }, 200);
    } catch (e) {}
    if (_pcV) return json({ ok: true, v: Object.assign({}, _pcV, { age: _pcAge, stale: 1 }) }, 200);
    return json({ ok: true, v: { allowed: true, canEdit: true, centres: [], sources: [], month: "", nowIst: "", readAt: new Date().toISOString(), age: 0, stale: 1 } }, 200);
  }
  if ((fn === "getLeadData" || fn === "getLeadSales") && context.env.NATIVE_LEAD !== "0") {
    try {
      const LK = "leadrep-" + uid + "-" + (await sha(JSON.stringify(args.slice(1) || []))).slice(0, 12);
      return await staleServe(context.env, LK, async function () {
        const sk = "snap2:" + uid + ":" + fn + ":" + (await sha(JSON.stringify(args.slice(1) || []))).slice(0, 24);
        const nat = await nativeLeadPayload(context.env);
        /* build 316c: 360/E&G ka month list report FILES se aata tha, jo ab native path me
           khaali tha - is liye December ka data hote hue bhi page "no files yet" dikhata tha.
           Ab wo month list lead sheet ke apne month se banti hai. */
        let v = { dict: nat.dict || {}, nw: nat.nw || [], rp: nat.rp || [], ap: [], tlOrder: [], warn: "", months: (nat.month ? [String(nat.month)] : []), cfg: null, drill: {}, month: nat.month, readAt: nat.srcAt, srcAt: nat.srcAt, native: 1 };
        try {
          const prev = (await cGet("snap/" + sk)) || (await cGet("lastgood/" + sk));
          if (prev) {
            const p = JSON.parse(prev);
            const pv = p && p.v;
            if (pv && typeof pv === "object") { for (const k in pv) { if (!(k in v)) v[k] = pv[k]; } }
          }
        } catch (e) {}
        if (fn === "getLeadSales") {
          try { const s2 = await nativeSalesCached(context.env); v.sales = s2.sales; v.salesA = s2.salesA; v.salesAN = s2.salesAN; v.month = v.month || s2.month; } catch (e) {}
        }
        return JSON.stringify({ ok: true, v: v });
      }, dailyTtlMs("lead"), "native", waitUntil);
    } catch (e) {
      // fall through to the snapshot path below
    }
  }

  // Build 26: Lead Report rows come from the sheet itself; the rest of the payload
  // stays exactly as before. If the native read fails, nothing changes.
  let NAT = null, SAL = null;
  const AF_ARGS = (args[1] && typeof args[1] === "object") ? args[1] : {};
  const AF_PART = (fn === "getAgentFunnel") ? String(AF_ARGS.part || "base") : null;
  if (fn === "getLeadData" || fn === "getLeadOverview") {
    try { NAT = await nativeLeadCachedSWR(context.env, waitUntil); } catch (e) { NAT = null; }
  }
  if (fn === "getLeadSales") {
    try { SAL = await nativeSalesCached(context.env); } catch (e) { SAL = null; }
  }
  const send = (txt, tag, fallback) => {
    if (fn === "getLeadData") return out(mergeLead(txt, NAT), tag);
    if (fn === "getLeadSales") return out(mergeSales(txt, SAL), tag);
    if (fn === "getLeadOverview") {
      let merged = mergeOverview(txt, NAT);
      // build 110: nothing readable anywhere -> serve the last good copy, flagged stale
      if (leadCounts(merged) === 0 && fallback && leadCounts(fallback) > 0) merged = markLeadStale(fallback);
      return out(markIfOld(merged), tag);
    }
    return out(txt, tag);
  };

  const argKey = fn === "getDashboardData" ? "none" : (await sha(JSON.stringify(args.slice(1) || []))).slice(0, 24);
  const snapKey = "snap2:" + uid + ":" + fn + ":" + argKey;

  let cached = await cGet("snap/" + snapKey);
  if (!cached) cached = await context.env.KV.get(snapKey);
  let dirty = null;
  try {
    const a0 = cached ? (Date.now() - (JSON.parse(cached).t || 0)) : 0;
    if (!cached || a0 > 20000) dirty = await context.env.KV.get("dirty2:" + uid);
  } catch (e) {
    dirty = null;
  }

  // Build 57: one refresh chain per snapshot key, with dead-chain detection and a
  // hard cap. Without this, every stale request started its own upstream read, the
  // chains stacked, and the worker jammed behind them.
  const refreshShared = (key, fn2) => {
    const now = Date.now();
    const bad = FAILS.get(key);
    if (bad && bad.until > now) { return Promise.resolve(null); }
    const cur = INFLIGHT.get(key);
    if (cur) {
      if (now - cur.t < REFRESH_HARD_CAP_MS) { return cur.p; }
      INFLIGHT.delete(key); // dead chain: it never settled, drop it and start fresh
    }
    let p2 = null;
    p2 = (async () => {
      try {
        const r = await fn2();
        if (r) { FAILS.delete(key); } else { bumpFail(key); }
        return r;
      } catch (e) { bumpFail(key); return null; }
      finally { const c2 = INFLIGHT.get(key); if (c2 && c2.p === p2) { INFLIGHT.delete(key); } }
    })();
    INFLIGHT.set(key, { p: p2, t: now });
    return p2;
  };
  const refresh = async () => {
    try {
      let r = null;
      // Build 68: getAttDcData is computed here from the Attendance + DC sheets.
      // Build 69: getAgentFunnel part "base" is computed from the Dashboard + Lead
      // workbooks; its other parts still go upstream.
      // The old upstream stays as the fallback until it is switched off.
      if (fn === "getAttDcData") {
        try { r = { text: await nativeAttDcText(context.env) }; } catch (e) { r = null; }
      }
      if (!r && fn === "getAgentFunnel" && AF_PART === "base") {
        try { r = { text: await nativeAgentFunnelText(context.env, AF_ARGS) }; } catch (e) { r = null; }
      }
      // Build 166: one call for the whole Agent Growth Tracker. The page used to fire
      // base + lead + one pros call per centre, and those upstream reads serialise
      // behind the single refresh lock (~15-20 s). Here base is computed natively and
      // the remaining parts are fetched in parallel through our own /api/rpc.
      if (!r && fn === "getAgentFunnel" && AF_PART === "all") {
        try {
          const _self = new URL(context.request.url);
          const _url = _self.origin + "/api/rpc";
          const _call = async (arg) => {
            const rr = await fetch(_url, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ fn: "getAgentFunnel", args: [tok, arg] }),
            });
            const txt2 = await rr.text();
            const j2 = JSON.parse(txt2);
            return (j2 && j2.v) || null;
          };
          const _base = await nativeAgentFunnelBase(context.env, AF_ARGS);
          const _centres = (_base.centres || []).slice();
          const _leadP = _call({ month: "", from: "", to: "", part: "lead", centre: "" });
          const _prosP = _centres.map((c) => _call({ month: "", from: "", to: "", part: "pros", centre: c }));
          const _lead = await _leadP;
          const _prosArr = await Promise.all(_prosP);
          const _pros = {};
          _centres.forEach((c, i) => { _pros[c] = _prosArr[i]; });
          r = { text: JSON.stringify({ ok: true, v: {
            part: "all", month: _base.month, monthLabel: _base.monthLabel, months: _base.months,
            from: "", to: "", readAt: new Date().toISOString(),
            base: _base, lead: _lead, pros: _pros, srcAt: _base.srcAt, stale: false,
          } }) };
        } catch (e) { r = null; }
      }
      if (!r) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            r = await callUpstream(body, REFRESH_TIMEOUT_MS);
            break;
          } catch (e) {
            if (attempt === 1) throw e;
          }
        }
      }
      const p = JSON.parse(r.text);
      if (!p || !p.ok) return null;
      const prev = (await cGet("snap/" + snapKey)) || (await context.env.KV.get(snapKey));
      if (prev && bodyTime(r.text) < bodyTime(prev)) return prev; // never go backwards
      const h = (await sha(r.text)).slice(0, 32);
      // Build 109: KV is a cold-start backup, not the live copy (Cache API is). Snapshot
      // writes happen only when the CONTENT changed, the KV copy is over 6 h old, and the
      // day's budget still has room.
      const KV_SNAP_FNS = ["getLeadData", "getDashboardData", "getMccData", "getAttDcData"];
      const nowW = Date.now();
      const isKvFn = KV_SNAP_FNS.indexOf(fn) >= 0;
      let kvT = 0, kvCh = null;
      if (isKvFn) {
        try {
          const kvPrev = await context.env.KV.get(snapKey);
          const o = kvPrev ? JSON.parse(kvPrev) : null;
          kvT = (o && o.t) || 0;
          kvCh = (o && o.ch) || null;
        } catch (e) {}
      }
      const ch = (await sha(contentKey(r.text))).slice(0, 32);
      const kvDue = isKvFn && (!kvT || (nowW - kvT) > 6 * 3600 * 1000) && ch !== kvCh;
      const allowKv = kvDue && (await kvBudgetOk());
      const rec = JSON.stringify({ t: nowW, text: r.text, body: body, h: h, ch: ch });
      await cPut("snap/" + snapKey, rec, 604800); // build 22: Cache API has no daily write cap
      // Build 72: long-lived last-known-good copy, so a cold produce that fails can
      // still show the page its previous numbers instead of an error.
      try { await cPut("lastgood/" + snapKey, rec, 2592000); } catch (e) {}
      if (allowKv) { try { await context.env.KV.put(snapKey, rec, { expirationTtl: SNAP_TTL_S }); KVW.set(snapKey, nowW); } catch (e) {} }
      return r.text;
    } catch (e) {
      return null;
    }
  };

  if (cached) {
    let snap = null;
    try {
      snap = JSON.parse(cached);
    } catch (e) {}
    if (snap && snap.text) {
      const age = Date.now() - (snap.t || 0);
      const isDirty = !!(dirty && snap.t < Number(dirty));
      // Stale copy: try a short synchronous refresh so the caller gets fresh data,
      // but never wait longer than SYNC_REFRESH_MS. Background refresh proved
      // unreliable (waitUntil is dropped often), so the refresh has to happen in
      // the request, just bounded.
      // Build 116: too old to be shown as numbers - one long read, then say so.
      if (age > STALE_HARD_MS) {
        const long = await Promise.race([
          refreshShared(snapKey, refresh).then((r) => r || null),
          new Promise((res) => setTimeout(() => res(null), STALE_LONG_MS)),
        ]);
        if (long) return send(long, "snap-refreshed", snap.text);
        if (KEEP_OLD_OK.has(fn)) return out(withAge(snap.text, Math.round(age / 1000)), "snap-old");
        return json(staleHardBody(fn, snap.t || 0, age), 200);
      }
      if (age > REFRESH_AFTER_MS || isDirty) {
        // Build 24: a stale copy used to return at once with the refresh left to
        // waitUntil, which Pages drops, so the data only moved when the 2-min warm
        // cron reached that key (~14 min cycle). Wait for the real read instead;
        // the page paints instantly from its peek copy while this runs.
        // Build 130: the three config reads (branch targets, run-rate config, prospect config)
// only change when someone edits them, but they come from the old upstream at 3-4.6s and
// the page waited for that refresh on every load. Serve the copy at once, refresh behind.
const CFG_NOWAIT = { getDashboardTargets: 1, getRunRateConfig: 1, getProspectConfig: 1 };
let waitMs = CFG_NOWAIT[fn] ? 400 : (fn === "getAttDcData" ? 900 : (age > 7 * 60 * 1000 ? 8000 : (HEAVY.has(fn) ? 6000 : 3000))); // build 108: attdc page never waits; it serves the copy and refreshes behind it
        const raced = await Promise.race([
          refreshShared(snapKey, refresh).then((r) => r || null),
          new Promise((res) => setTimeout(() => res(null), waitMs)),
        ]);
        if (raced) return send(raced, "snap-refreshed", snap.text);
        // Build 116: a stale copy now always leaves a long retry behind it (up to
        // 25 s, one more try after a short pause) so the next call is fresh.
        waitUntil((async () => {
          try {
            const first = await refreshShared(snapKey, refresh);
            if (first) return;
            await new Promise((res) => setTimeout(res, 6000));
            FAILS.delete(snapKey); INFLIGHT.delete(snapKey);
            await Promise.race([
              refreshShared(snapKey, refresh),
              new Promise((res) => setTimeout(res, STALE_LONG_MS)),
            ]);
          } catch (e) {}
        })());
      }
      return send(snap.text, age > REFRESH_AFTER_MS ? "snap-stale" : "snap", snap.text);
    }
  }

  // No snapshot for these args: one bounded attempt, then fall back to the newest
  // snapshot of the same function (any args) so the page never waits 20-30 s.
  const cold = await Promise.race([
    refreshShared(snapKey, refresh).then((r) => r || null),
    new Promise((res) => setTimeout(() => res(null), COLD_REFRESH_MS)),
  ]);
  if (cold) return send(cold, "cold", null);
  // Build 72: before giving up, serve this exact key's last-known-good copy.
  try {
    const lg = await cGet("lastgood/" + snapKey);
    if (lg) {
      const s3 = JSON.parse(lg);
      if (s3 && s3.text) {
        const lage = Date.now() - (s3.t || 0);
        if (lage > STALE_HARD_MS && !KEEP_OLD_OK.has(fn)) return json(staleHardBody(fn, s3.t || 0, lage), 200); // build 116
        if (lage > STALE_HARD_MS) return out(withAge(s3.text, Math.round(lage / 1000)), "cold-old");
        return send(s3.text, "cold-lastgood", s3.text);
      }
    }
  } catch (e) {}
  try {
    const list = await context.env.KV.list({ prefix: "snap2:" + uid + ":" + fn + ":", limit: 10 });
    let best = null;
    for (const k of list.keys || []) {
      const v = await context.env.KV.get(k.name);
      if (!v) continue;
      try {
        const s2 = JSON.parse(v);
        if (s2 && s2.text && (!best || (s2.t || 0) > (best.t || 0))) best = s2;
      } catch (e) {}
    }
    if (best) return send(best.text, "cold-fallback", best.text);
  } catch (e) {}
  /* build 313p (1 Jan, Vikas/main): getUpload used to end in this 504 whenever the old worker
     was unreachable. The upload register lives in the sheet itself ('Dashboard Upload' tab), so
     read it here instead of failing: the page always gets the list plus the age of the newest
     upload. Read-only, no KV write, so a KV write cap cannot break it. */
  if (fn === "getUpload") {
    try {
      const rows = await readRange(context.env, SHEET_DASH, "'Dashboard Upload'!A1:AB2000");
      const hdr = (rows[0] || []).map(function (x) { return String(x === undefined || x === null ? "" : x).trim(); });
      const ix = {};
      for (let i = 0; i < hdr.length; i++) ix[hdr[i]] = i;
      const recs = [];
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const at = String(row[ix["Uploaded At"]] || "");
        if (!at) continue;
        recs.push({
          at: at,
          uploadId: String(row[ix["Upload ID"]] || ""),
          centre: String(row[ix["Centre"]] || ""),
          type: String(row[ix["Report Type"]] || ""),
          file: String(row[ix["File Name"]] || ""),
          key: String(row[ix["Row Key"]] || ""),
        });
      }
      recs.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      const at0 = recs.length ? recs[0].at : null;
      const ageS = at0 ? Math.max(0, Math.round((Date.now() - (Date.parse(at0) || 0)) / 1000)) : null;
      return json({
        ok: true,
        v: {
          uploads: recs.slice(0, 500),
          rows: recs.length,
          at: at0,
          age: ageS,
          source: "sheet-native",
          note: recs.length
            ? "Read live from the Dashboard Upload tab. Newest upload " + istStamp(Date.parse(at0) || 0) + "."
            : "The Dashboard Upload tab has no upload rows yet.",
        },
      }, 200);
    } catch (e) {
      return json({ ok: true, v: { uploads: [], rows: 0, at: null, age: null, source: "sheet-native", note: "The Dashboard Upload tab could not be read: " + String((e && e.message) || e) } }, 200);
    }
  }
  /* build 313s: before saying "no saved copy", hand over the function's own last good
     payload and how old it is. */
  try {
    const lg = await lgFnGet(fn);
    if (lg) {
      const ageS = Math.round((Date.now() - (lg.t || 0)) / 1000);
      const h = Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-hub-stale": "1", "x-hub-age": String(ageS) }, cors());
      return new Response(lg.text, { status: 200, headers: h });
    }
  } catch (e) {}
  return json({ ok: false, error: "The server did not answer and there is no saved copy. Press Try again." }, 504);
}


/* ===== build 176: server-side centre scoping =====
   Centre filtering used to live in the browser only: a Thane-only login could open devtools
   and read every centre from the same RPC. These payloads are whole-company snapshots, so
   every restricted login now gets them cut down here, on the server, before the bytes leave. */
const CENTRE_NAMES_LOWER = { "thane": 1, "malad": 1, "pune": 1, "navi mumbai": 1, "nariman point": 1 };
/* build 204: the day-report numbers (today's sales, committed, interested) come from the
   lead reads, which were never in this list - so a TL login saw the company's day on its
   own page while its ledger was already cut. */
const SCOPED_FNS = { getDashboardData: 1, getTenureWise: 1, getSalesReportData: 1, getAttDcData: 1, getMccData: 1, getSalesLedger: 1, getLedgerAggregates: 1, getAgentFunnel: 1, getLeadData: 1, getLeadSales: 1, getLeadOverview: 1 };


/* build 198: TL (team leader) logins. The chosen TL name is stored in the Hub Settings tab
   as "tl:<email>". A TL login only ever sees rows that belong to that TL. */
let TL_NAMES_CACHE = { t: 0, v: [] };
async function tlNameList(env) {
  try {
    if (TL_NAMES_CACHE.v.length && Date.now() - TL_NAMES_CACHE.t < 30 * 60 * 1000) return TL_NAMES_CACHE.v;
    const d = JSON.parse(await nativeDashboard(env, "vikas"));
    const v = (d && d.v) || {};
    const rows = v.values || [];
    let hi = -1;
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const r = (rows[i] || []).map(function (x) { return String(x || "").trim().toLowerCase(); });
      if (r.some(function (x) { return x === "agent name" || x === "agent"; })) { hi = i; break; }
    }
    if (hi < 0) return TL_NAMES_CACHE.v || [];
    const hdr = (rows[hi] || []).map(function (x) { return String(x || "").trim().toLowerCase(); });
    let ti = -1;
    const cands = ["tl names", "tl name", "tl", "team leader", "team leader name"];
    for (let c = 0; c < cands.length; c++) { const k = hdr.indexOf(cands[c]); if (k >= 0) { ti = k; break; } }
    if (ti < 0) return TL_NAMES_CACHE.v || [];
    const seen = {}, out = [];
    for (let i = hi + 1; i < rows.length; i++) {
      const t = String((rows[i] || [])[ti] || "").trim();
      if (!t || /^inactive$/i.test(t)) continue;
      const k = t.toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1; out.push(t);
    }
    out.sort(function (a, b) { return a.localeCompare(b); });
    TL_NAMES_CACHE = { t: Date.now(), v: out };
    return out;
  } catch (e) { return TL_NAMES_CACHE.v || []; }
}
async function tlScopeInfo(env, uid) {
  if (!uid || OWNER_ALIAS[uid]) return null;
  try {
    const all = await hubSettingsList(env);
    const raw = all["tl:" + uid];
    if (!raw) return null;
    const names = (await tlNameList(env)).map(function (x) { return String(x).trim().toLowerCase(); });
    return { tl: String(raw).trim().toLowerCase(), names: names };
  } catch (e) { return null; }
}
function scopeTlDeep(x, info, depth) {
  if (depth > 8 || x == null) return x;
  if (Array.isArray(x)) {
    const prims = x.every(function (e) { return e == null || typeof e !== "object"; });
    if (prims) return x;
    return x.filter(function (row) {
      if (Array.isArray(row)) {
        for (let i = 0; i < row.length && i < 14; i++) {
          const c = row[i];
          if (typeof c === "string") {
            const t = c.trim().toLowerCase();
            if (t && t !== info.tl && info.names.indexOf(t) >= 0) return false;
          }
        }
        return true;
      }
      if (row && typeof row === "object") {
        const ks = Object.keys(row);
        for (let i = 0; i < ks.length; i++) {
          const t = String(ks[i]).trim().toLowerCase();
          if (t && t !== info.tl && info.names.indexOf(t) >= 0) return false;
        }
      }
      return true;
    }).map(function (row) { return scopeTlDeep(row, info, depth + 1); });
  }
  if (typeof x === "object") {
    const out = {};
    Object.keys(x).forEach(function (k) {
      const kl = String(k).trim().toLowerCase();
      if (kl && kl !== info.tl && info.names.indexOf(kl) >= 0) return;
      out[k] = scopeTlDeep(x[k], info, depth + 1);
    });
    return out;
  }
  return x;
}

async function centreScope(env, uid) {
  if (!uid || OWNER_ALIAS[uid]) return null;
  try {
    const a2 = await acl2Map(env);
    const e2 = a2.users[uid];
    if (!e2) return null;
    if (e2.centres === "all") return null;
    if (Array.isArray(e2.centres) && e2.centres.length) return e2.centres.map(function (c) { return String(c).trim().toLowerCase(); });
    const sh = (await aclSheetList(env, false)) || {};
    const row = sh[uid];
    if (row && row.active !== false) {
      if (row.centre === "all") return null;
      if (row.centre) return [String(row.centre).trim().toLowerCase()];
    }
  } catch (e) {}
  return [];
}

function centreOfRow(row) {
  if (!Array.isArray(row)) return "";
  for (let i = 0; i < row.length && i < 6; i++) {
    const c = row[i];
    if (typeof c === "string" && CENTRE_NAMES_LOWER[c.trim().toLowerCase()]) return c.trim().toLowerCase();
  }
  return "";
}

function scopeDeep(x, allow, depth) {
  if (depth > 8 || x == null) return x;
  if (Array.isArray(x)) {
    const prims = x.every(function (e) { return e == null || typeof e !== "object"; });
    if (prims) {
      return x.filter(function (e) {
        if (typeof e !== "string") return true;
        const t = e.trim().toLowerCase();
        return !(CENTRE_NAMES_LOWER[t] && !allow[t]);
      });
    }
    return x.filter(function (row) {
      if (Array.isArray(row)) { const c = centreOfRow(row); return !(c && !allow[c]); }
      if (row && typeof row === "object") {
        const keys = Object.keys(row);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i].trim().toLowerCase();
          if (CENTRE_NAMES_LOWER[k] && !allow[k]) return false;
        }
      }
      return true;
    }).map(function (row) { return scopeDeep(row, allow, depth + 1); });
  }
  if (typeof x === "object") {
    const out = {};
    const keys = Object.keys(x);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const kl = k.trim().toLowerCase();
      if (CENTRE_NAMES_LOWER[kl] && !allow[kl]) continue;
      const bar = k.lastIndexOf("|");
      if (bar > 0) {
        const tail = k.slice(bar + 1).trim().toLowerCase();
        if (CENTRE_NAMES_LOWER[tail] && !allow[tail]) continue;
      }
      /* build 177: a plain string value that names another centre (e.g. {agent: "Thane"})
         is that centre's data too - drop the entry rather than pass it on */
      const vv = x[k];
      if (typeof vv === "string") {
        const vl = vv.trim().toLowerCase();
        if (CENTRE_NAMES_LOWER[vl] && !allow[vl]) continue;
      }
      out[k] = scopeDeep(vv, allow, depth + 1);
    }
    return out;
  }
  return x;
}

/* build 206: the "Today's sales by centre" tiles and the Day report are built from the
   prospect payload (getProspectAll / getProspectData), not from the ledger. A TL login must
   get only its own rows: plist rows carry the TL Name at index 4, and committed.people carry
   a `tl` field. Everything else in the payload is left untouched. */
function scopeProspect(v, tl) {
  const nk = function (x) { return String(x == null ? "" : x).trim().toLowerCase(); };
  const srcs = (v && v.sources) || [];
  srcs.forEach(function (s) {
    if (!s || s.error) return;
    if (Array.isArray(s.plist)) {
      s.plist = s.plist.filter(function (r) { return Array.isArray(r) && nk(r[4]) === tl; });
    }
    /* build 207: the Day report (committed / interested / paid / pending) counts these
       prospect rows, where index 0 is the TL Name - they were not cut in 206, so a TL saw
       the company's day report under its own tiles. */
    if (Array.isArray(s.prospects)) {
      s.prospects = s.prospects.filter(function (r) { return Array.isArray(r) && nk(r[0]) === tl; });
    }
    if (s.committed && Array.isArray(s.committed.people)) {
      s.committed.people = s.committed.people.filter(function (p) { return nk(p && p.tl) === tl; });
      if (s.committed.total) {
        let c = 0, m = 0;
        s.committed.people.forEach(function (p) { c += Number(p.committed) || 0; m += Number(p.mtd) || 0; });
        s.committed.total = { committed: c, mtd: m };
      }
    }
    if (s.more && Array.isArray(s.more.people)) {
      s.more.people = s.more.people.filter(function (p) { return !p || p.tl === undefined || nk(p.tl) === tl; });
    }
  });
  return v;
}
function scopePayload(fn, v, scope) {
  const allow = {};
  scope.forEach(function (c) { allow[c] = 1; });
  const out = v;
  if (fn === "getDashboardData" && out && Array.isArray(out.values)) {
    const head = out.values[0];
    out.values = [head].concat(out.values.slice(1).filter(function (r) {
      const c = centreOfRow(r);
      return !c || !!allow[c];
    }));
    return out;
  }
  if (fn === "getTenureWise" && out && Array.isArray(out.rows)) {
    out.rows = out.rows.filter(function (r) { const c = centreOfRow(r); return !c || !!allow[c]; });
    if (Array.isArray(out.extra)) out.extra = out.extra.filter(function (r) { const c = centreOfRow(r); return !c || !!allow[c]; });
    return scopeDeep(out, allow, 0);
  }
  return scopeDeep(out, allow, 0);
}

/* ===== build 212: payload cache, safe set only =====
   b210 cached every heavy read and broke the page: getDashboardData carries an etag handshake
   (the page sends lastEtag and expects the same etag back), so a cached body looked like a
   failed sync. This build caches only the builders that have no handshake, and never
   getDashboardData. Stored in the Cache API (no KV write limit), key = build + fn + args. */
const PC_FNS = {
  getSalesLedger: 1, getLedgerAggregates: 1, getLedgerAgentAggregates: 1, getTenureWise: 1,
  getSalesReportData: 1, getAttDcData: 1, getMccData: 1, getLeadData: 1, getLeadSales: 1,
  getLeadOverview: 1
};
function pcUrl(key) { return "https://hub-payload-cache.internal/" + encodeURIComponent(key); }
async function pcGet(key) {
  try {
    const r = await caches.default.match(new Request(pcUrl(key)));
    if (!r) return null;
    const t = await r.text();
    return t && t.length > 40 ? t : null;
  } catch (e) { return null; }
}
/* build 313s (1 Jan, main): every page read must have a saved copy. A per-function
   last-good lives in the Cache API (no KV write budget), keyed by the function name only,
   so it survives a different login, a rate limit or a cold upstream. */
function lgUrl(fn) { return "https://hub-lg2.internal/fn/" + encodeURIComponent(String(fn || "")); }
async function lgFnGet(fn) {
  try {
    const r = await caches.default.match(new Request(lgUrl(fn)));
    if (!r) return null;
    const j = JSON.parse(await r.text());
    return (j && j.text && j.text.length > 40) ? j : null;
  } catch (e) { return null; }
}
async function lgFnPut(fn, text) {
  try {
    if (!text || text.length < 40) return;
    if (text.indexOf('"ok":false') >= 0) return;
    const cur = await lgFnGet(fn);
    if (cur && Date.now() - (cur.t || 0) < 5 * 60 * 1000) return;
    await caches.default.put(new Request(lgUrl(fn)), new Response(JSON.stringify({ t: Date.now(), text: text }), {
      headers: { "content-type": "application/json", "cache-control": "max-age=" + Math.round(RS_TTL_MS / 1000) }
    }));
  } catch (e) {}
}
async function pcPut(key, text) {
  try {
    await caches.default.put(new Request(pcUrl(key)), new Response(text, {
      headers: { "content-type": "application/json", "cache-control": "max-age=" + Math.round(RS_TTL_MS / 1000) }
    }));
  } catch (e) {}
}

/* ===== build 313 (1 Jan 2027): "Ask AI" - the Hub's own assistant =====
   Deterministic engine: every answer comes from one named source and repeats the
   number that page already shows. No model, no guessing. Scope is decided here on
   the server (session -> centres), never from the question text. */
const AI_MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const AI_MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const AI_ALL_CENTRES = ["Thane", "Malad", "Pune", "Navi Mumbai"];

function aiIst() { return new Date(Date.now() + 19800000); }
function aiFmt(n) {
  const x = Number(n);
  if (!isFinite(x)) return "-";
  return x.toLocaleString("en-IN");
}
function aiPct(a, b) { return b ? Math.round(1000 * a / b) / 10 : null; }
/* build 316: page jaisa 2 decimal (2.63, 2.6 nahi) */
function aiPct2(a, b) { return b ? Math.round(10000 * a / b) / 100 : null; }
function aiMonthKey(y, m) { return AI_MON3[m] + " " + y; }

function aiParseMonth(q) {
  const s = String(q || "").toLowerCase();
  const now = aiIst();
  let y = now.getUTCFullYear(), m = now.getUTCMonth();
  const ym = s.match(/\b(20\d\d)\b/);
  const names = [["jan", 0], ["feb", 1], ["mar", 2], ["apr", 3], ["may", 4], ["jun", 5], ["jul", 6], ["aug", 7], ["sep", 8], ["oct", 9], ["nov", 10], ["dec", 11]];
  let hit = -1;
  for (let i = 0; i < names.length; i++) { if (new RegExp("\\b" + names[i][0]).test(s)) { hit = names[i][1]; break; } }
  if (/pichl|pichle|last month|previous month/.test(s)) { m = m - 1; if (m < 0) { m = 11; y = y - 1; } }
  else if (hit >= 0) {
    if (ym) y = Number(ym[1]);
    else if (hit > m) y = y - 1;
    m = hit;
  }
  return { key: aiMonthKey(y, m), label: AI_MON[m] + " " + y, ym: y + "-" + (m < 9 ? "0" + (m + 1) : String(m + 1)), m: m, y: y };
}
function aiParseCentre(q) {
  const s = String(q || "").toLowerCase();
  if (/navi|airoli|vashi/.test(s)) return "Navi Mumbai";
  if (/thane/.test(s)) return "Thane";
  if (/malad/.test(s)) return "Malad";
  if (/pune/.test(s)) return "Pune";
  return "";
}
async function aiAllowedCentres(env, uid) {
  const me = await meFor2(env, uid);
  if (!me) return null;
  if (me.owner) return { me: me, centres: AI_ALL_CENTRES.slice(), all: true };
  let list = null;
  try { list = await centresForPage(env, uid, "overview"); } catch (e) { list = null; }
  if (!Array.isArray(list)) {
    if (Array.isArray(me.centres)) list = me.centres.slice();
    else if (me.centres === "all") list = AI_ALL_CENTRES.slice();
    else list = [];
  }
  return { me: me, centres: list, all: false };
}
function aiProspectMonth() {
  try {
    const tabs = AF_PROS_SPEC[Object.keys(AF_PROS_SPEC)[0]] || [];
    for (let i = 0; i < tabs.length; i++) {
      const m = String(tabs[i]).match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
      if (m) {
        const tok = m[1].slice(0, 1).toUpperCase() + m[1].slice(1, 3).toLowerCase();
        const ix = AI_MON3.indexOf(tok);
        if (ix >= 0) return ix;
      }
    }
  } catch (e) {}
  return -1;
}
function aiLeadMonth(nat) {
  try {
    const D = (nat && nat.dict) || {};
    const ds = D.d || [];
    const cnt = {};
    const rows = (nat.nw || []).concat(nat.rp || []);
    for (let i = 0; i < rows.length; i++) {
      const di = rows[i][4];
      const iso = (typeof di === "number" && di >= 0 && di < ds.length) ? String(ds[di] || "") : "";
      const m = iso.slice(0, 7);
      if (m) cnt[m] = (cnt[m] || 0) + 1;
    }
    let best = "", bn = 0;
    Object.keys(cnt).forEach(function (k) { if (cnt[k] > bn) { bn = cnt[k]; best = k; } });
    return best;
  } catch (e) { return ""; }
}
async function aiSalesV(env) {
  const t = await nativeLedgerAgg(env, false);
  const j = JSON.parse(t);
  return (j && j.v) || {};
}
/* build 315: AI logs Cache API par (KV ka daily write budget critical cheezon ke liye bachao).
   Cache primary, KV sirf purane rows padhne ke liye. Per-colo list hoti hai. */
const AI_LOG_URL = "https://hub-ai-log.internal/recent";
async function aiLogRead(env) {
  try {
    const r = await caches.default.match(new Request(AI_LOG_URL));
    if (r) { const j = await r.json(); if (Array.isArray(j) && j.length) return j; }
  } catch (e) {}
  try {
    const cur = await env.KV.get("ailog:recent");
    if (cur) { const a = JSON.parse(cur); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return [];
}
async function aiLogPush(env, rec) {
  try {
    const arr = await aiLogRead(env);
    arr.unshift(rec);
    const keep = arr.slice(0, 300);
    await caches.default.put(new Request(AI_LOG_URL), new Response(JSON.stringify(keep), { headers: { "content-type": "application/json", "cache-control": "max-age=86400" } }));
    const chk = await caches.default.match(new Request(AI_LOG_URL));
    if (!chk) return false;
    const back = await chk.json();
    return !!(Array.isArray(back) && back[0] && back[0].t === rec.t);
  } catch (e) { return false; }
}
function aiSrcLine(intent, monthLabel) {
  if (intent === "conversion") return "Source: Sales Report tab (sale date) + Lead Report sheet (" + monthLabel + ")";
  if (intent === "gap") return "Source: Prospect sheet (Committed / Paid) + Sales Report tab";
  if (intent === "agents") return "Source: Sales Report tab, agent column (" + monthLabel + ")";
  if (intent === "day") return "Source: Sales Report tab, sale date";
  return "Source: Sales Report tab (sale date, " + monthLabel + ")";
}
async function aiAnswerV1(env, uid, q, lang) {
  const sc = await aiAllowedCentres(env, uid);
  if (!sc) return { ok: false, error: "No access." };
  if (!sc.centres.length) return { ok: false, error: "Is login ke paas koi centre assign nahi hai. Owner se Access Control me centre set karwao.", noAccess: true };
  const allowed = sc.centres;
  const Q = String(q || "").trim();
  const s = Q.toLowerCase();
  const mo = aiParseMonth(Q);
  const wantC = aiParseCentre(Q);
  const inScope = function (c) { return allowed.indexOf(c) >= 0; };

  if (wantC && !inScope(wantC)) {
    return { ok: true, v: { intent: "denied", head: "Aapke paas " + wantC + " ka access nahi hai.", lines: ["Aapke centres: " + allowed.join(", ") + "."], source: "Access Control", period: "" } };
  }
  const centres = wantC ? [wantC] : allowed.slice();
  const isConv = /conv|conversion|percent|%/.test(s);
  const isGap = /prospect|committed|gap|target/.test(s);
  const isTop = /top|best|sabse (acha|achha|best|zyada|jyada|jada)|highest|max sale|maximum sale/.test(s);
  const isLow = /peeche|piche|behind|zero|lowest|worst|kam sale|weak|sabse kam/.test(s);
  const isDay = /kal|yesterday|aaj|today|din|day/.test(s);
  const isEst = /estimate|estimat|e ?& ?g|e and g/.test(s);
  const isDc = /\bdc\b|man[\s-]?day|attendance/.test(s);
  const anySignal = isConv || isGap || isTop || isLow || isDay || !!wantC || /sale|sales|kitna|kitni|total|number|report|bata|batao|kya|kaisa|kaisi|mahine|month|week|hafte|compar|compare|charo|chaar|sab centre|all centre|centre wise|center wise|\b\d{1,2}\b/.test(s);
  if (!anySignal) {
    return { ok: true, v: { intent: "help", head: "Ye sawal mere paas nahi hai - main sirf Hub ke data se jawab deta hoon.", lines: ["Pooch sakte hain: \"December me Thane ka conversion kitna tha?\"", "\"Kaun 3 agents sabse peeche hain?\"", "\"Prospect vs sale ka gap kahan hai?\"", "\"Kal ka din kaisa tha?\"", "\"Is mahine ka total sale?\"", "\"Sabse top 3 agents kaun?\""], source: "", period: "" } };
  }

  /* build 316: Estimate & Gaps ka gap report files se banta hai, sheet se nahi -
     is liye us sawal par AI koi number nahi deta (guess nahi). */
  if (isEst) {
    return { ok: true, v: { intent: "estimate", head: "Estimate & Gaps ka gap report files se banta hai - is mahine ki files Hub me nahi hain, is liye wo number main nahi deta.", lines: ["Files aane par page khud gap dikha dega.", "Bina guess ke jo bataya ja sakta hai: sale, conversion, prospect committed/paid, DC."], source: "", period: "" } };
  }
  const askedMonthV1 = /\b(20\d\d)\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|pichl|last month/i.test(s);
  const led = await aiSalesV(env);
  const byCenter = led.byCenter || {}, byMonth = led.byMonth || {}, byAgent = led.byAgent || {};
  /* default month = data ka latest month, wall-clock nahi */
  if (!askedMonthV1) { const lm1 = aiLatestMonth(byMonth); if (lm1) { mo.key = lm1.key; mo.label = lm1.label; mo.ym = lm1.ym; mo.m = lm1.m; mo.y = lm1.y; } }
  let monthTotal = byMonth[mo.key];
  const askedMonth = /\b(20\d\d)\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|pichl|last month/i.test(s);
  if ((monthTotal === undefined || monthTotal === null) && !askedMonth) {
    const keys = Object.keys(byMonth);
    if (keys.length) {
      const lastKey = keys[keys.length - 1];
      if (lastKey !== mo.key) {
        const mm = AI_MON3.indexOf(lastKey.slice(0, 3));
        if (mm >= 0) { mo.key = lastKey; mo.label = AI_MON[mm] + " " + lastKey.slice(4); mo.ym = lastKey.slice(4) + "-" + (mm < 9 ? "0" + (mm + 1) : String(mm + 1)); mo.m = mm; mo.y = Number(lastKey.slice(4)); monthTotal = byMonth[lastKey]; mo.fallback = true; }
      }
    }
  }

  if (isConv) {
    let nat = null;
    try { nat = await nativeLeadCached(env); } catch (e) { nat = null; }
    const cc = (nat && nat.cc) || {};
    const leadMonth = aiLeadMonth(nat) || (nat && nat.month ? nat.month : "");
    if (!leadMonth || leadMonth !== mo.ym) {
      const lm = leadMonth ? (AI_MON[Number(leadMonth.slice(5, 7)) - 1] + " " + leadMonth.slice(0, 4)) : "";
      return { ok: true, v: { intent: "conversion", head: "Data nahi hai: " + mo.label + " ka lead data Hub me nahi hai.", lines: [lm ? "Lead Report sheet is waqt " + lm + " ka hai." : "Lead Report sheet load nahi hui.", mo.label + " me sale: " + aiFmt(monthTotal || 0) + "."], source: "Lead Report sheet", period: mo.label } };
    }
    const rows = [], out = [];
    let totS = 0, totL = 0;
    for (let i = 0; i < centres.length; i++) {
      const c = centres[i];
      const e = cc[c] || {};
      const leads = (e.n || 0) + (e.r || 0);
      const sales = (byCenter[mo.key] || {})[c] || 0;
      totS += sales; totL += leads;
      const pc = aiPct2(sales, leads);
      rows.push({ centre: c, sales: sales, leads: leads, conv: pc });
      out.push(c + ": " + sales + " sale / " + aiFmt(leads) + " lead = " + (pc === null ? "-" : pc + "%"));
    }
    if (sc.all && !wantC) {
      let lAll = 0, sAll = 0;
      Object.keys(cc).forEach(function (k) { const e = cc[k] || {}; lAll += (e.n || 0) + (e.r || 0); });
      const cmAll = byCenter[mo.key] || {};
      Object.keys(cmAll).forEach(function (k) { sAll += (cmAll[k] || 0); });
      if (lAll && lAll !== totL) { totL = lAll; totS = sAll; }
    }
    const head = wantC
      ? wantC + " ka conversion " + (aiPct2(totS, totL) === null ? "-" : aiPct2(totS, totL) + "%") + " (" + mo.label + ")"
      : "Conversion " + mo.label + ": " + (aiPct2(totS, totL) === null ? "-" : aiPct2(totS, totL) + "%") + " (sab centres)";
    return { ok: true, v: { intent: "conversion", head: head, lines: out, nums: rows, source: aiSrcLine("conversion", mo.label), period: mo.label, centre: wantC } };
  }

  if (isDc) {
    const dres = await aiDcAnswer(env, mo, centres, wantC);
    if (!dres) return { ok: true, v: { intent: "dc", head: "Data nahi hai: " + mo.label + " ka DC sheet se nahi aaya.", lines: [], source: "DC sheet", period: mo.label } };
    return { ok: true, v: { intent: "dc", head: dres.head, lines: dres.lines, source: dres.source, period: dres.period, centre: wantC } };
  }

  if (isGap) {
    const want = wantC ? [wantC] : centres;
    const out = [], nums = [];
    let totCom = 0, totPaid = 0, totSale = 0;
    /* the prospect sheets carry their own month (tab names); compare like for like */
    const pmi = aiProspectMonth();
    let gapKey = mo.key;
    if (pmi >= 0) {
      let gy = mo.y;
      if (pmi > mo.m) gy = gy - 1;
      gapKey = AI_MON3[pmi] + " " + gy;
      if (gapKey !== mo.key) out.push("Prospect sheet " + AI_MON[pmi] + " ka hai, is liye " + gapKey + " se compare kar raha hoon.");
    }
    for (let i = 0; i < want.length; i++) {
      const c = want[i];
      let t = null;
      try { const r = await nativeAgentFunnelPros(env, { centre: c }); t = r && r.totals ? r.totals : null; } catch (e) { t = null; }
      const sale = (byCenter[gapKey] || {})[c] || 0;
      if (!t) { out.push(c + ": prospect sheet se data nahi aaya."); continue; }
      totCom += t.com || 0; totPaid += t.mtd || 0; totSale += sale;
      nums.push({ centre: c, committed: t.com || 0, paid: t.mtd || 0, sales: sale });
      out.push(c + ": committed " + aiFmt(t.com || 0) + ", paid " + aiFmt(t.mtd || 0) + ", sale " + aiFmt(sale) + " (gap " + aiFmt(sale - (t.mtd || 0)) + ")");
    }
    if (!nums.length) return { ok: true, v: { intent: "gap", head: "Data nahi hai: prospect sheet se number nahi aaya.", lines: out, source: "Prospect sheet", period: "" } };
    const head = (wantC ? wantC : "Sab centres") + ": committed " + aiFmt(totCom) + " vs paid " + aiFmt(totPaid) + ", sale " + aiFmt(totSale);
    out.push("Gap " + aiFmt(totPaid - totSale) + " paid vs sale (prospect paid > sale ho to payment date ka farq hota hai).");
    return { ok: true, v: { intent: "gap", head: head, lines: out, nums: nums, source: "Source: Prospect sheet (Committed / Paid) + Sales Report tab (" + gapKey + ")", period: gapKey, centre: wantC } };
  }

  /* build 320: "kitne agents ka sale 0 hai" ka COUNT - LLM/key ke bina bhi sahi jawab.
     Zero This Month page ka hi rule (aiRosterZero), aur ye isLow se pehle chalta hai
     kyunki isLow "zero" par lowest-sale list deta hai. */
  if (/(kitne|how many|count)/.test(s) && /(zero|0\s*sale|sale\s*0|shunya|nil)/.test(s)) {
    if (sc.me && sc.me.tl) return { ok: true, v: { intent: "zero", head: "TL login: agent ke naam yahan nahi dikhte.", lines: ["Centre level numbers pooch sakte hain, jaise: 'December me Thane ka sale kitna?'"], source: "Access Control", period: mo.label } };
    const rz1 = await aiRosterZero(env, uid, mo.key, centres);
    if (!rz1) return { ok: true, v: { intent: "zero", head: "Data nahi hai: roster se zero-sale list nahi ban payi.", lines: [], source: "Dashboard 'Data' tab (roster)", period: mo.label } };
    const zl = [];
    for (let i = 0; i < centres.length; i++) { const c = centres[i]; zl.push(c + ": " + aiFmt(rz1.byCentre[c] || 0)); }
    if (rz1.names.length) zl.push("Jaise: " + rz1.names.slice(0, 6).join(", "));
    return { ok: true, v: { intent: "zero", head: rz1.count + " agents active hain par sale 0 (" + mo.label + ")", lines: zl, source: "Dashboard 'Data' tab (roster) + Sales Report tab (" + mo.label + ")", period: mo.label, centre: wantC } };
  }

  if (isTop || isLow) {
    if (sc.me && sc.me.tl) return { ok: true, v: { intent: "agents", head: "TL login: agent ke naam yahan nahi dikhte.", lines: ["Centre level numbers pooch sakte hain, jaise: 'December me Thane ka sale kitna?'"], source: "Access Control", period: mo.label } };
    let ag = byAgent[mo.key] || {};
    if (!sc.all) {
      /* restricted login: only agents that belong to its own centres (mapped from the
         prospect sheet rows, which carry the centre for every agent) */
      const okNames = {};
      for (let i = 0; i < allowed.length; i++) {
        try {
          const rr = await nativeAgentFunnelPros(env, { centre: allowed[i] });
          (rr && rr.pros ? rr.pros : []).forEach(function (row) { if (row && row[1]) okNames[String(row[1]).trim().toLowerCase()] = 1; });
        } catch (e) {}
      }
      const filt = {};
      Object.keys(ag).forEach(function (n) { if (okNames[String(n).trim().toLowerCase()]) filt[n] = ag[n]; });
      ag = filt;
    }
    const names = Object.keys(ag);
    if (!names.length) return { ok: true, v: { intent: "agents", head: "Data nahi hai: " + mo.label + " ka agent-wise sale nahi mila.", lines: [], source: aiSrcLine("agents", mo.label), period: mo.label } };
    const scopeNames = names.filter(function (n) { return true; });
    const sorted = scopeNames.slice().sort(function (a, b) { return (ag[b] || 0) - (ag[a] || 0); });
    const pick = isTop ? sorted.slice(0, 3) : sorted.slice(-3).reverse();
    const out = pick.map(function (n, i) { return (i + 1) + ". " + n + " - " + aiFmt(ag[n]) + " sale"; });
    const head = isTop ? "Top 3 (" + mo.label + ")" : "Sabse kam sale (" + mo.label + ")";
    out.push(isTop ? "Total " + aiFmt(names.length) + " agents ke naam par sale hai." : "Sirf un agents me se jin par kam se kam 1 sale hai; zero wale is list me nahi.");
    return { ok: true, v: { intent: "agents", head: head, lines: out, source: aiSrcLine("agents", mo.label), period: mo.label, centre: wantC } };
  }

  if (isDay) {
    let when = null;
    if (/aaj|today/.test(s)) when = aiIst();
    else if (/kal|yesterday/.test(s)) { when = aiIst(); when.setUTCDate(when.getUTCDate() - 1); }
    if (when) {
      const dkey = when.getUTCDate() + "-" + AI_MON3[when.getUTCMonth()] + "-" + when.getUTCFullYear();
      let rows = [];
      try { rows = await ledgerRows(env, false); } catch (e) { rows = []; }
      const per = {};
      let tot = 0;
      for (let i = 0; i < rows.length; i++) {
        const p = String(rows[i] || "").split("|");
        if (p[0] !== dkey) continue;
        const off = p[10] === "Airoli" ? "Navi Mumbai" : p[10];
        if (!off) continue;
        per[off] = (per[off] || 0) + 1;
        tot++;
      }
      const dayLabel = when.getUTCDate() + " " + AI_MON[when.getUTCMonth()] + " " + when.getUTCFullYear();
      if (!rows.length) return { ok: true, v: { intent: "day", head: "Data nahi hai: sale ledger read nahi hua.", lines: [], source: "Sales Report tab", period: dayLabel } };
      const out = [];
      let shown = 0;
      for (let i = 0; i < centres.length; i++) { const c = centres[i]; const n = per[c] || 0; shown += n; out.push(c + ": " + aiFmt(n) + " sale"); }
      let lastSale = "";
      try {
        const dset = {};
        for (let i = 0; i < rows.length; i++) { const p2 = String(rows[i] || "").split("|"); if (p2[0]) dset[p2[0]] = 1; }
        const kk = Object.keys(dset);
        const ord = function (k) { const q = k.split("-"); return Number(q[2]) * 10000 + (AI_MON3.indexOf(q[1]) + 1) * 100 + Number(q[0]); };
        kk.sort(function (a, b) { return ord(b) - ord(a); });
        lastSale = kk.length ? kk[0] : "";
      } catch (e) {}
      const head = dayLabel + ": " + aiFmt(wantC ? (per[wantC] || 0) : shown) + " sale" + (tot === 0 ? " (koi sale nahi)" : "");
      if (tot === 0 && lastSale && lastSale !== dkey) {
        const lp = String(lastSale).split("-");
        const lMon = AI_MON[Math.max(0, AI_MON3.indexOf(lp[1]))];
        out.push("Sheet me aakhri sale " + lp[0] + " " + lMon + " " + lp[2] + " ki hai.");
      }
      return { ok: true, v: { intent: "day", head: head, lines: out, source: aiSrcLine("day", dayLabel), period: dayLabel, centre: wantC } };
    }
  }

  /* default: sales for the month */
  if (monthTotal === undefined || monthTotal === null) {
    const keys = Object.keys(byMonth);
    const lastKey = keys.length ? keys[keys.length - 1] : "";
    return { ok: true, v: { intent: "sales", head: "Data nahi hai: " + mo.label + " ki koi sale row nahi mili.", lines: [lastKey ? "Sabse naya data: " + lastKey + " (" + aiFmt(byMonth[lastKey]) + " sale)." : "Sales Report tab khali hai."], source: aiSrcLine("sales", mo.label), period: mo.label } };
  }
  const cm = byCenter[mo.key] || {};
  if (!sc.all) { let sumA = 0; for (let i = 0; i < allowed.length; i++) sumA += (cm[allowed[i]] || 0); monthTotal = sumA; }
  const out = [];
  let shownTotal = 0;
  for (let i = 0; i < centres.length; i++) { const c = centres[i]; const n = cm[c] || 0; shownTotal += n; if (centres.length > 1) out.push(c + ": " + aiFmt(n) + " sale"); }
  const head = (wantC ? wantC + ": " + aiFmt(shownTotal) + " sale (" + mo.label + ")" : mo.label + ": " + aiFmt(monthTotal) + " sale");
  if (mo.fallback) out.unshift("Is mahine (January) abhi koi sale row nahi hai, is liye " + mo.label + " dikha raha hoon.");
  if (!wantC && allowed.length === AI_ALL_CENTRES.length) out.push("Total " + aiFmt(monthTotal) + " sale, " + AI_ALL_CENTRES.length + " centres.");
  const share = wantC && monthTotal ? aiPct(shownTotal, monthTotal) : null;
  if (share !== null) out.push("Month total " + aiFmt(monthTotal) + " me se " + share + "%.");
  return { ok: true, v: { intent: "sales", head: head, lines: out, source: aiSrcLine("sales", mo.label), period: mo.label, centre: wantC } };
}

/* ===== build 314 (1 Jan 2027): Ask AI v2 - tools + LLM plan, v1 as the floor =====
   LLM (Gemini, free key) sirf sawal samajhta hai aur tool chunta hai. Har number
   tool se aata hai, tool bhi wahi builders use karte hain jo Hub ke pages use karte
   hain. LLM na ho / fail ho / galat plan de -> seedha v1 (deterministic). */

const AI_TOOL_DOC = [
  "getSales{month:'YYYY-MM'|'', centre:''} -> month ke sale (count), centre-wise",
  "getConversion{month, centre} -> sale/lead % us month ka",
  "getLeads{month, centre} -> leads count",
  "getProspect{month, centre} -> committed / paid / dc prospect sheet se",
  "getTopAgents{month, centre, n} -> sabse zyada sale wale agents",
  "getZeroAgents{month, centre} -> kitne active agents ka sale 0 hai (Zero This Month page ka count)",
  "getDaySales{date:'YYYY-MM-DD', centre} -> us din ke sale",
  "getDc{month, centre} -> DC (man days) us month ka, centre-wise",
  "getProspectGap{month, centre} -> committed vs paid vs sale ka gap"
].join("\n");

/* data ka latest month (string sort galat, date se compare) */
function aiMonthOrd(k) {
  const m = /^([A-Za-z]{3})\s+(\d{4})$/.exec(String(k || ""));
  if (!m) return -1;
  const i = AI_MON3.indexOf(m[1].slice(0, 1).toUpperCase() + m[1].slice(1, 3).toLowerCase());
  return i < 0 ? -1 : Number(m[2]) * 12 + i;
}
function aiLatestMonth(byMonth) {
  let best = "", bo = -1;
  Object.keys(byMonth || {}).forEach(function (k) { const o = aiMonthOrd(k); if (o > bo) { bo = o; best = k; } });
  if (!best) return null;
  const mi = AI_MON3.indexOf(best.slice(0, 3));
  return { key: best, label: AI_MON[mi] + " " + best.slice(4), ym: best.slice(4) + "-" + (mi < 9 ? "0" + (mi + 1) : String(mi + 1)), m: mi, y: Number(best.slice(4)) };
}
function aiYmToObj(ym) {
  const raw = String(ym || "").trim();
  const m = /^(\d{4})-(\d{2})$/.exec(raw);
  if (m) {
    const mi = Number(m[2]) - 1;
    return { key: AI_MON3[mi] + " " + m[1], label: AI_MON[mi] + " " + m[1], ym: m[1] + "-" + m[2], m: mi, y: Number(m[1]) };
  }
  /* the model often answers "December" or "Dec 2026" - same parser the v1 engine uses */
  return aiParseMonth(raw);
}
function aiAnswerObj(head, lines, source, period, centre, extra) {
  return { ok: true, v: Object.assign({ intent: "tool", head: head, lines: lines, source: source, period: period || "", centre: centre || "" }, extra || {}) };
}


/* build 316: centre ka naam ek hi tarah (sheet me "Airoli" bhi likha hota hai) */
function aiCentreName(s) {
  const t = String(s === undefined || s === null ? "" : s).trim().toLowerCase();
  if (t === "airoli" || t === "navi mumbai") return "Navi Mumbai";
  if (t === "thane") return "Thane";
  if (t === "malad") return "Malad";
  if (t === "pune") return "Pune";
  return String(s === undefined || s === null ? "" : s).trim();
}
/* build 316: DC do jagah hota hai - DC sheet (month ka DC) aur Prospect sheet ka MTD DC.
   Pehla head me, doosra line me. Koi number guess nahi. */
async function aiDcAnswer(env, mo, centres, wantC) {
  let dcMap = null;
  try { const pl = await nativeAttDcPayload(env); dcMap = (pl && pl.dc) || null; } catch (e) { dcMap = null; }
  if (!dcMap) return null;
  const cm = dcMap[mo.key] || {};
  if (!Object.keys(cm).length) return null;
  let total = 0; const lines = [];
  for (let i = 0; i < centres.length; i++) {
    const c = centres[i]; const n = cm[c] || 0; total += n;
    if (centres.length > 1) lines.push(c + ": " + aiFmt(n) + " DC");
  }
  let prosDc = 0, prosOk = false;
  for (let i = 0; i < centres.length; i++) {
    try { const rr = await nativeAgentFunnelPros(env, { centre: centres[i] }); if (rr && rr.totals) { prosDc += rr.totals.dc || 0; prosOk = true; } } catch (e) {}
  }
  const head = wantC ? wantC + ": " + aiFmt(total) + " DC (" + mo.label + ")" : mo.label + ": " + aiFmt(total) + " DC";
  if (prosOk) lines.push("Prospect sheet ka MTD DC: " + aiFmt(prosDc) + " (Prospect page)");
  lines.push("DC sheet se, " + mo.label + " (man days).");
  return { head: head, lines: lines, source: "DC sheet (Sheet1) + Prospect sheet MTD DC (" + mo.label + ")", period: mo.label, centre: wantC };
}
/* build 316: zero-sale agents par Zero This Month page ka hi rule -
   roster (Dashboard 'Data' tab), Status = Active, Sub_Department != TL, jis ka naam kisi TL
   column me hai wo nahi, us month ki cell me saaf 0, us month me employed, aur ledger me
   us agent|centre ka koi row nahi. Ambiguous/duplicate rows count nahi hote. */
async function aiRosterZero(env, uid, monthKey, centres) {
  let values = null;
  try { const t = await nativeDashboard(env, uid); const j = JSON.parse(t); values = j && j.v ? j.v.values : null; } catch (e) { values = null; }
  if (!Array.isArray(values) || values.length < 2) return null;
  const H = (values[0] || []).map(function (x) { return String(x === undefined || x === null ? "" : x).trim(); });
  const lo = H.map(function (x) { return x.toLowerCase(); });
  const ix = function (names) { for (let i = 0; i < names.length; i++) { const j = lo.indexOf(names[i]); if (j >= 0) return j; } return -1; };
  const iN = ix(["agent name", "agent"]), iC = ix(["center name", "center"]), iL = ix(["tl names", "tl name", "tl", "team leader"]);
  const iS = ix(["status"]), iSD = ix(["sub_department", "sub department", "subdepartment"]), iD = ix(["dof", "joining date", "date of joining"]), iX = ix(["exit date"]);
  const mCol = H.indexOf(String(monthKey || "").replace(" ", "-"));
  if (iN < 0 || iC < 0 || iS < 0 || mCol < 0) return null;
  const cell = function (r, i) { return (i >= 0 && i < r.length) ? String(r[i] === undefined || r[i] === null ? "" : r[i]).trim() : ""; };
  const numv = function (x) { const v = String(x === undefined || x === null ? "" : x).trim(); if (v === "") return null; if (v === "-") return 0; const n = Number(v.replace(/,/g, "")); return isFinite(n) ? n : null; };
  const mm = /^([A-Za-z]{3})\s+(\d{4})$/.exec(String(monthKey || ""));
  let mStart = null, mEnd = null;
  if (mm) {
    const mi = AI_MON3.indexOf(mm[1].slice(0, 1).toUpperCase() + mm[1].slice(1, 3).toLowerCase());
    if (mi >= 0) { mStart = Date.UTC(Number(mm[2]), mi, 1); mEnd = Date.UTC(Number(mm[2]), mi + 1, 0, 23, 59, 59); }
  }
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r] || [];
    const nm = cell(row, iN), cn = cell(row, iC);
    if (!nm || !cn) continue;
    rows.push({ name: nm, center: aiCentreName(cn), tl: cell(row, iL), status: cell(row, iS), sub: cell(row, iSD), dof: serDate(cell(row, iD)), exit: serDate(cell(row, iX)), v: numv(row[mCol]) });
  }
  const tlNames = {};
  rows.forEach(function (a) { const t = String(a.tl || "").trim().toLowerCase(); if (t) tlNames[t] = 1; });
  const roster = rows.filter(function (a) {
    if (a.sub && /^\s*tl\s*$/i.test(a.sub)) return false;
    if (tlNames[String(a.name || "").trim().toLowerCase()]) return false;
    return true;
  });
  /* ledger check: nativeLedgerAgg (cached, byAgent) - poora ledgerRows 40k rows par
     worker ka CPU limit (1102) ud jata tha. Naam se sale hai to zero nahi. */
  let led = null;
  try { led = await aiSalesV(env); } catch (e) { led = null; }
  const agm = (led && led.byAgent && led.byAgent[monthKey]) || {};
  const have = {};
  Object.keys(agm).forEach(function (n) { if (agm[n]) have[String(n || "").trim().toLowerCase()] = 1; });
  const dup = {};
  roster.forEach(function (a) { const k = a.name.trim().toLowerCase() + "|" + a.center.toLowerCase(); dup[k] = (dup[k] || 0) + 1; });
  const byCentre = {}, names = [];
  let count = 0;
  roster.forEach(function (a) {
    if (String(a.status || "").toLowerCase() !== "active") return;
    if (centres && centres.indexOf(a.center) < 0) return;
    if (a.v !== 0) return;
    const k = a.name.trim().toLowerCase() + "|" + a.center.toLowerCase();
    if (dup[k] > 1) return;
    if (have[a.name.trim().toLowerCase()]) return;
    if (mStart !== null && a.dof && a.dof.getTime() > mEnd) return;
    if (mStart !== null && a.exit && a.exit.getTime() < mStart) return;
    count++; byCentre[a.center] = (byCentre[a.center] || 0) + 1; names.push(a.name + " (" + a.center + ")");
  });
  return { count: count, byCentre: byCentre, names: names };
}

/* --- tools: each returns {head, lines, source, period} or throws --- */
async function aiToolRun(env, sc, name, a, uid) {
  const allowed = sc.centres;
  let mo = aiYmToObj(a && a.month);
  const wantC = String((a && a.centre) || "").trim();
  if (wantC && allowed.indexOf(wantC) < 0) return aiAnswerObj("Aapke paas " + wantC + " ka access nahi hai.", ["Aapke centres: " + allowed.join(", ") + "."], "Access Control", "", "");
  const centres = wantC ? [wantC] : allowed.slice();
  const led = await aiSalesV(env);
  const byCenter = led.byCenter || {}, byMonth = led.byMonth || {};
  if (!(a && a.month)) { const lm2 = aiLatestMonth(byMonth); if (lm2) mo = lm2; }

  if (name === "getSales") {
    const cm = byCenter[mo.key] || {};
    let total = 0; const lines = [];
    for (let i = 0; i < centres.length; i++) { const c = centres[i]; const n = cm[c] || 0; total += n; if (centres.length > 1) lines.push(c + ": " + aiFmt(n) + " sale"); }
    if (!sc.all && !wantC) lines.push("(sirf aapke centres)");
    const head = (wantC ? wantC + ": " + aiFmt(total) + " sale (" + mo.label + ")" : mo.label + ": " + aiFmt(total) + " sale");
    return aiAnswerObj(head, lines, "Sales Report tab (sale date, " + mo.label + ")", mo.label, wantC);
  }
  if (name === "getLeads" || name === "getConversion") {
    let nat = null;
    try { nat = await nativeLeadCached(env); } catch (e) { nat = null; }
    const cc = (nat && nat.cc) || {};
    const lm = aiLeadMonth(nat);
    if (!lm || lm !== mo.ym) {
      return aiAnswerObj("Data nahi hai: " + mo.label + " ka lead data Hub me nahi hai.", [lm ? "Lead Report sheet is waqt " + AI_MON[Number(lm.slice(5, 7)) - 1] + " " + lm.slice(0, 4) + " ka hai." : "Lead Report sheet load nahi hui."], "Lead Report sheet", mo.label, wantC);
    }
    let leads = 0, sales = 0; const lines = [];
    const cm2 = byCenter[mo.key] || {};
    for (let i = 0; i < centres.length; i++) {
      const c = centres[i]; const e = cc[c] || {};
      const L = (e.n || 0) + (e.r || 0), S2 = cm2[c] || 0;
      leads += L; sales += S2;
      if (centres.length > 1) lines.push(c + ": " + S2 + " sale / " + aiFmt(L) + " lead");
    }
    /* build 316b: page ka total saare centres ka hota hai (Nariman Point bhi), warna
       conversion 2.64% aa raha tha jab page 2.63% dikhata hai. */
    if (sc.all && !wantC) {
      let lAll = 0, sAll = 0;
      Object.keys(cc).forEach(function (k) { const e = cc[k] || {}; lAll += (e.n || 0) + (e.r || 0); });
      Object.keys(cm2).forEach(function (k) { sAll += (cm2[k] || 0); });
      if (lAll && lAll !== leads) { leads = lAll; sales = sAll; }
    }
    if (name === "getLeads") return aiAnswerObj((wantC ? wantC + ": " : mo.label + ": ") + aiFmt(leads) + " lead", lines, "Lead Report sheet (" + mo.label + ")", mo.label, wantC);
    const pc = aiPct2(sales, leads);
    return aiAnswerObj((wantC ? wantC + " ka conversion " : "Conversion " + mo.label + ": ") + (pc === null ? "-" : pc + "%"), lines.concat([sales + " sale / " + aiFmt(leads) + " lead"]), "Sales Report tab + Lead Report sheet (" + mo.label + ")", mo.label, wantC);
  }
  if (name === "getProspect" || name === "getProspectGap" || name === "getGap") {
    let com = 0, paid = 0, sale = 0; const lines = [];
    const cm3 = byCenter[mo.key] || {};
    for (let i = 0; i < centres.length; i++) {
      const c = centres[i];
      let t = null;
      try { const rr = await nativeAgentFunnelPros(env, { centre: c }); t = rr && rr.totals ? rr.totals : null; } catch (e) { t = null; }
      if (!t) { lines.push(c + ": prospect sheet se data nahi aaya."); continue; }
      const S3 = cm3[c] || 0;
      com += t.com || 0; paid += t.mtd || 0; sale += S3;
      if (centres.length > 1) lines.push(c + ": committed " + aiFmt(t.com || 0) + ", paid " + aiFmt(t.mtd || 0) + ", sale " + aiFmt(S3));
    }
    if (name === "getProspect") return aiAnswerObj((wantC ? wantC + ": " : "Prospect (" + mo.label + "): ") + "committed " + aiFmt(com) + ", paid " + aiFmt(paid), lines, "Prospect sheet (Committed / Paid)", mo.label, wantC);
    lines.push("Gap " + aiFmt(paid - sale) + " paid vs sale.");
    lines.push("Ye Estimate & Gaps page ka gap nahi hai - wo page report files se banta hai.");
    return aiAnswerObj((wantC ? wantC : "Sab centres") + ": committed " + aiFmt(com) + " vs paid " + aiFmt(paid) + ", sale " + aiFmt(sale), lines, "Prospect sheet + Sales Report tab (" + mo.label + ")", mo.label, wantC);
  }
  if (name === "getDc") {
    const dres = await aiDcAnswer(env, mo, centres, wantC);
    if (!dres) return aiAnswerObj("Data nahi hai: " + mo.label + " ka DC sheet se nahi aaya.", [], "DC sheet", mo.label, wantC);
    return aiAnswerObj(dres.head, dres.lines, dres.source, dres.period, wantC);
  }
  if (name === "getTopAgents" || name === "getZeroAgents") {
    const ag = byAgentOf(led, mo.key);
    if (name === "getTopAgents") {
      const n = Math.max(1, Math.min(10, Number((a && a.n) || 3)));
      const names = Object.keys(ag).sort(function (x, y) { return (ag[y] || 0) - (ag[x] || 0); }).slice(0, n);
      if (!names.length) return aiAnswerObj("Data nahi hai: " + mo.label + " ka agent-wise sale nahi mila.", [], "Sales Report tab", mo.label, wantC);
      return aiAnswerObj("Top " + names.length + " (" + mo.label + ")", names.map(function (nm, i) { return (i + 1) + ". " + nm + " - " + aiFmt(ag[nm]) + " sale"; }), "Sales Report tab, agent column (" + mo.label + ")", mo.label, wantC);
    }
    /* build 316: Zero This Month page ka rule (roster + ledger), target wala purana guess nahi */
    const rz = await aiRosterZero(env, uid, mo.key, centres);
    if (!rz) return aiAnswerObj("Data nahi hai: roster se zero-sale list nahi ban payi.", [], "Dashboard 'Data' tab + Sales Report tab", mo.label, wantC);
    const zlines = [];
    for (let i = 0; i < centres.length; i++) { const c = centres[i]; zlines.push(c + ": " + aiFmt(rz.byCentre[c] || 0)); }
    if (rz.names.length) zlines.push("Jaise: " + rz.names.slice(0, 6).join(", "));
    return aiAnswerObj(rz.count + " agents active hain par sale 0 (" + mo.label + ")", zlines, "Dashboard 'Data' tab (roster) + Sales Report tab (" + mo.label + ")", mo.label, wantC);
  }
  if (name === "getDaySales") {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String((a && a.date) || ""));
    if (!d) throw new Error("bad date");
    const dkey = Number(d[3]) + "-" + AI_MON3[Number(d[2]) - 1] + "-" + d[1];
    let rows = [];
    try { rows = await ledgerRows(env, false); } catch (e) { rows = []; }
    const per = {}; let tot = 0;
    for (let i = 0; i < rows.length; i++) { const p = String(rows[i] || "").split("|"); if (p[0] !== dkey) continue; const off = p[10] === "Airoli" ? "Navi Mumbai" : p[10]; if (!off) continue; per[off] = (per[off] || 0) + 1; tot++; }
    const lines = centres.map(function (c) { return c + ": " + aiFmt(per[c] || 0) + " sale"; });
    const dl = Number(d[3]) + " " + AI_MON[Number(d[2]) - 1] + " " + d[1];
    return aiAnswerObj(dl + ": " + aiFmt(wantC ? (per[wantC] || 0) : tot) + " sale", lines, "Sales Report tab, sale date", dl, wantC);
  }
  throw new Error("unknown tool");
}
function byAgentOf(led, key) { return (led.byAgent || {})[key] || {}; }

/* --- LLM: sirf plan (tool + args). Koi number LLM se nahi. --- */
async function aiLlmPlan(env, q, allowed, nowLabel) {
  const key = (env && (env.GEMINI_KEY || env.GEMINI_API_KEY)) || "";
  if (!key) return null;
  const model = (env && env.GEMINI_MODEL) || "gemini-3.1-flash-lite";
  const prompt = "Tum ek data assistant ho. Sawal ko ek tool me badlo.\n"
    + "Tools:\n" + AI_TOOL_DOC + "\n\n"
    + "Aaj: " + nowLabel + " (IST). Allowed centres: " + allowed.join(", ") + ".\n"
    + "Sirf JSON do: {\"tool\":\"<name>\",\"args\":{\"month\":\"YYYY-MM\",\"centre\":\"\",\"n\":3,\"date\":\"YYYY-MM-DD\"}}. Koi text nahi.\n"
    + "Sawal: " + q;
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 6000);
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + key, {
      method: "POST", headers: { "content-type": "application/json" }, signal: ctrl.signal,
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 120, responseMimeType: "application/json" } })
    });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json();
    const txt = (((j.candidates || [])[0] || {}).content || {}).parts ? j.candidates[0].content.parts[0].text : "";
    const plan = JSON.parse(String(txt || ""));
    if (!plan || !plan.tool) return null;
    return plan;
  } catch (e) { clearTimeout(t); return null; }
}


/* second step: 1-2 line "kyun" - sirf tool ke numbers se, koi naya number nahi */
async function aiWhyLine(env, q, toolName, ans, lang) {
  const key = (env && (env.GEMINI_KEY || env.GEMINI_API_KEY)) || "";
  if (!key) return "";
  const model = (env && env.GEMINI_MODEL) || "gemini-3.1-flash-lite";
  const facts = (ans && ans.head ? ans.head : "") + "\n" + ((ans && ans.lines ? ans.lines : []).slice(0, 6).join("\n"));
  const prompt = "Neeche ek data tool ka jawab hai. Sirf in numbers ko use karke 1-2 chhoti line me batao ki kyun aisa hai aur kya dekhna chahiye.\n"
    + "Naya number, andaaza ya bahar ka gyaan mat do. Number na ho to number mat likho. Hinglish, seedhi baat, 200 character se kam.\n"
    + "Sawal: " + q + "\nTool: " + toolName + "\nJawab:\n" + facts;
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 6000);
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + key, {
      method: "POST", headers: { "content-type": "application/json" }, signal: ctrl.signal,
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 120 } })
    });
    clearTimeout(t);
    if (!r.ok) return "";
    const j = await r.json();
    const txt = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(function (p) { return p.text || ""; }).join(" ").trim();
    return txt.slice(0, 240);
  } catch (e) { clearTimeout(t); return ""; }
}

/* --- v2 entry point: LLM plan -> tool -> answer; warna v1 --- */
async function aiAnswer(env, uid, q, lang) {
  const t0 = Date.now();
  /* build 316: jo cheez data me hi nahi hai, uska jawab kabhi mat do (profit/revenue/rupee) */
  const _sq = String(q || "").toLowerCase();
  if (/(profit|revenue|rupee|paisa|₹|salary|incentive|bonus|margin|turnover|collection|recovery|kharch|cost per|expense)/.test(_sq)) {
    return { ok: true, v: { intent: "nodata", head: "Ye data Hub me nahi hai.", lines: ["Hub ke sheets me profit / revenue / rupee ka koi column nahi hai.", "Jo data hai: sale count, leads, conversion %, prospect committed/paid, DC, target, agent-wise sale.", "Aise pooch sakte hain: \"December me Thane ka sale kitna?\" ya \"Is mahine ka conversion?\""], source: "", period: "", path: "guard", llm: { key: false, plan: false } } };
  }

  /* build 316b: Estimate & Gaps ka gap report files se banta hai - us sawal par number nahi,
     chahe LLM koi bhi tool chune. Guard plan se pehle. */
  if (/estimate|estimat|e ?& ?g\b|e and g/.test(_sq)) {
    return { ok: true, v: { intent: "estimate", head: "Estimate & Gaps ka gap report files se banta hai - is mahine ki files Hub me nahi hain, is liye wo number main nahi deta.", lines: ["Files aane par page khud gap dikha dega.", "Bina guess ke jo bataya ja sakta hai: sale, conversion, prospect committed/paid, DC."], source: "", period: "", path: "guard", llm: { key: false, plan: false } } };
  }
  let sc = null;
  try { sc = await aiAllowedCentres(env, uid); } catch (e) { sc = null; }
  if (!sc) return { ok: false, error: "No access." };
  if (!sc.centres.length) return { ok: false, error: "Is login ke paas koi centre assign nahi hai. Owner se Access Control me centre set karwao.", noAccess: true };
  const now = aiIst();
  const nowLabel = now.getUTCDate() + " " + AI_MON[now.getUTCMonth()] + " " + now.getUTCFullYear();
  let v2err = "";
  const hasKey = !!((env && (env.GEMINI_KEY || env.GEMINI_API_KEY)));
  const modelName = (env && env.GEMINI_MODEL) || "gemini-3.1-flash-lite";
  try {
    const plan = await aiLlmPlan(env, String(q || ""), sc.centres, nowLabel);
    if (plan && plan.tool) {
      /* sawal me month nahi bola -> LLM ka guess hata do, tool latest data month lega */
      const qAskedMonth = /\b(20\d\d)\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|pichl|last month/i.test(String(q || ""));
      const args2 = Object.assign({}, plan.args || {});
      if (!qAskedMonth) { delete args2.month; }
      if (args2.centre && sc.centres.indexOf(String(args2.centre)) < 0) args2.centre = "";
      const out = await aiToolRun(env, sc, String(plan.tool), args2, uid);
      if (out && out.ok) {
        out.v.path = "llm"; out.v.tool = plan.tool;
        try { const why = await aiWhyLine(env, String(q || ""), String(plan.tool), out.v, lang); if (why) out.v.why = why; } catch (e) {}
        out.v.ms = Date.now() - t0;
        out.v.llm = { key: hasKey, model: modelName, plan: true };
        return out;
      }
    }
  } catch (e) { v2err = String((e && e.message) || e); }
  const r = await aiAnswerV1(env, uid, q, lang);
  try { if (r && r.v) { r.v.path = "v1"; r.v.ms = Date.now() - t0; r.v.llm = { key: hasKey, model: modelName, plan: false }; if (v2err) r.v.v2err = v2err.slice(0, 120); } } catch (e) {}
  return r;
}

/* build 282j (1 Jan): rlCount/errPush/ERR_KEY ke definitions master ke merge me chhoot gaye the
   (call sites the, functions nahi) - us haalat me har RPC "rlCount is not defined" deta. Yahan
   wapas jod diye gaye hain. */
function rlHash(x) { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
async function rlCount(key) {
  const bucket = Math.floor(Date.now() / 60000);
  const u = new Request("https://hub-ratelimit.internal/" + encodeURIComponent(rlHash(key) + "-" + bucket));
  let n = 0;
  try { const r = await caches.default.match(u); if (r) n = Number(await r.text()) || 0; } catch (e) {}
  n++;
  try { await caches.default.put(new Request(u.url), new Response(String(n), { headers: { "cache-control": "max-age=180" } })); } catch (e) {}
  return { n: n, retryAfter: 60 - (Math.floor(Date.now() / 1000) % 60) };
}
const ERR_KEY = "err:recent";
/* build 313r (1 Jan, main): a worker blow-up (1102 / CPU / subrequest limit) must show up as
   a number, not as a story. One small KV counter per IST day, bumped wherever we catch a
   failure, read back by /health. */
function errDayKey() { return "errcount:" + new Date(Date.now() + 19800000).toISOString().slice(0, 10); }
async function errCountBump(env, kind) {
  try {
    const k = errDayKey();
    let cur = {};
    try { cur = JSON.parse((await env.KV.get(k)) || "{}") || {}; } catch (e) { cur = {}; }
    cur[kind] = (cur[kind] || 0) + 1;
    cur.last = new Date().toISOString();
    await env.KV.put(k, JSON.stringify(cur), { expirationTtl: 8 * 24 * 3600 });
  } catch (e) {}
}
async function errPush(env, row) {
  /* build 313u: the error log used to be one KV write per error. It is diagnostics, so it
     lives in the Cache API; KV gets a copy at most once an hour. */
  try {
    const raw = await cGet("errlog/v1");
    let arr = [];
    try { arr = JSON.parse(raw || "[]") || []; } catch (e) { arr = []; }
    arr.unshift(row);
    const txt = JSON.stringify(arr.slice(0, 40));
    await cPut("errlog/v1", txt, 86400);
    const prev = Number((await env.KV.get("err:lastput")) || 0);
    if (!prev || Date.now() - prev > 60 * 60 * 1000) {
      if (await kvPutSafe(env, ERR_KEY, txt)) await kvPutSafe(env, "err:lastput", String(Date.now()));
    }
  } catch (e) {}
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try { REV_V2 = url.searchParams.get("xrev") !== "0" || String(request.headers.get("x-rev-v2") || "") === "1"; } catch (e) { REV_V2 = true; }
    /* build 282g: /health - GET jo batata hai KV, cache warm, last refresh, build. */
    if (url.pathname === "/health") {
      const out = { ok: true, build: RS_BUILD, at: new Date().toISOString() };
      try {
        const tokH = url.searchParams.get("tok") || "";
        const uidH = tokH ? await readSession(env, tokH) : null;
        const meH = uidH ? await meFor2(env, uidH) : null;
        let kvOk = false;
        try { await env.KV.get("props"); kvOk = true; } catch (e) { kvOk = false; }
        out.kv = kvOk;
        try {
          let _sl = null;
          try { const _cr = await caches.default.match(new Request("https://hub.internal/snapbuild-last")); if (_cr) _sl = await _cr.text(); } catch (e) {}
          if (!_sl) { try { _sl = await env.KV.get("snapbuild/last"); } catch (e) {} }
          if (!_sl) { try { _sl = await d1MetaGet(env, "snapbuild/last"); } catch (e) {} }
          out.snapAge = _sl ? Math.max(0, Math.round((Date.now() - Number(_sl)) / 60000)) : null;
        } catch (e) { out.snapAge = null; }
        /* build 319 (2 Jan): every dataset's age in minutes, so one look at /health says
           which dataset is going stale. null = no copy in this colo. */
        try {
          const DSK = { natlead: "natlead/v3", natsales: "natsales/v2", natlov: "natlov/v1", sales2: "natsalesrep/v1", natdash: "natdash/v2", ledger: "ledger/v1", lagg: "lagg/v1", attdc2: "snap/attdc2", mcc: "snap/mcc" };
          out.ds = {};
          for (const nm of Object.keys(DSK)) {
            try {
              const raw = await cGet(DSK[nm]);
              if (!raw) { out.ds[nm] = null; continue; }
              let t = 0;
              try { const o = JSON.parse(raw); t = Number((o && o.t) || 0); } catch (e) { t = 0; }
              out.ds[nm] = t ? Math.round((Date.now() - t) / 60000) : null;
            } catch (e) { out.ds[nm] = null; }
          }
        } catch (e) {}
        if (meH && meH.owner) {
          try {
            let oldest = 0, nR = 0;
            RS_META.forEach(function (t) { if (!oldest || t < oldest) oldest = t; nR++; });
            let warmAt = "";
            try { const gW = await env.KV.get("warm:last"); if (gW && Number(gW)) warmAt = new Date(Number(gW)).toISOString(); } catch (e) {}
            /* build 313s: the KV write can be capped, so the Cache API marker counts too */
            if (!warmAt) {
              try { const wRec = await pcGet("pc:" + RS_BUILD + ":warm:last"); if (wRec) { const wj = JSON.parse(wRec); if (wj && wj.t) warmAt = new Date(wj.t).toISOString(); } } catch (e) {}
            }
            const ageMs = warmAt ? (Date.now() - Date.parse(warmAt)) : null;
            out.cache = { ranges: nR, ttlMin: Math.round(RS_TTL_MS / 60000), oldest: oldest ? new Date(oldest).toISOString() : null, warmAt: warmAt || null };
            /* build 313t: the KV warm marker is unreliable (the daily KV write cap has already
               eaten writes today), so the sheet-range ages decide: if the oldest range was read
               inside the TTL, the cache is warm, whatever the marker says. */
            /* build 313u: three independent signals, and "unknown" when none of them has an
               answer - a fresh isolate must not report the cache as cold. */
            if (ageMs !== null && ageMs < RS_TTL_MS) out.cacheWarm = true;
            else if (oldest && (Date.now() - oldest) < RS_TTL_MS) out.cacheWarm = true;
            else if (ageMs === null && !oldest) out.cacheWarm = null;
            else out.cacheWarm = false;
            out.lastRefresh = warmAt || null;
          } catch (e) { out.cache = { error: String((e && e.message) || e).slice(0, 120) }; out.cacheWarm = false; }
          try { const arr = JSON.parse((await env.KV.get(ERR_KEY)) || "[]") || []; out.errors = { count: arr.length, last: arr[0] || null }; } catch (e) { out.errors = { count: 0, last: null }; }
          try { out.errToday = JSON.parse((await env.KV.get(errDayKey())) || "{}") || {}; } catch (e) { out.errToday = {}; }
        }
        out.ok = kvOk && (out.cacheWarm !== false);   /* null (unknown) is not a failure */
      } catch (e) { out.ok = false; out.error = String((e && e.message) || e).slice(0, 160); }
      return new Response(JSON.stringify(out), { status: out.ok ? 200 : 503, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
    }
    /* build 327: latency and failure numbers for the owner.
       Reads the hourly per-function counters (fstat:<hour>) and answers count, p50, p95 and
       the last real error per function. Owner only; nobody else sees these numbers. */
    if (url.pathname === "/api/oplog") {
      const head = { "content-type": "application/json", "cache-control": "no-store" };
      try {
        const tokO = url.searchParams.get("tok") || "";
        const uidO = tokO ? await readSession(env, tokO) : null;
        const meO = uidO ? await meFor2(env, uidO) : null;
        if (!meO || !meO.owner) return new Response(JSON.stringify({ ok: false, error: "No access." }), { status: 401, headers: Object.assign(head, cors()) });
        const days = Math.min(Math.max(Number(url.searchParams.get("days") || 1) || 1, 1), 3);
        const kind = String(url.searchParams.get("kind") || "").trim();
        const hours = [];
        for (let i = 0; i < days * 24; i++) hours.push(new Date(Date.now() + 19800000 - i * 3600000).toISOString().slice(0, 13));
        const agg = {};
        let read = 0;
        for (const h of hours) {
          let raw = null;
          try { raw = await env.KV.get("fstat:" + h); } catch (e) { raw = null; }
          if (!raw) continue;
          let cur = null;
          try { cur = JSON.parse(raw) || {}; } catch (e) { continue; }
          read++;
          for (const fn of Object.keys(cur)) {
            const st = cur[fn] || {};
            const a = agg[fn] || (agg[fn] = { n: 0, f: 0, d: [], err: "", at: 0, maxms: 0 });
            a.n += st.n || 0;
            a.f += st.f || 0;
            if (Array.isArray(st.d)) a.d = a.d.concat(st.d);
            if (st.err) { a.err = st.err; a.at = st.at || 0; }
            if ((st.maxms || 0) > a.maxms) a.maxms = st.maxms;
          }
        }
        const pct = function (arr, p) {
          if (!arr || !arr.length) return null;
          const a = arr.slice().sort(function (x, y) { return x - y; });
          return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))];
        };
        const pack = function (a) {
          return { count: a.n, fails: a.f, p50: pct(a.d, 0.5), p95: pct(a.d, 0.95), max: a.maxms || pct(a.d, 1), samples: a.d.length, lastError: a.err || null, lastAt: a.at ? new Date(a.at).toISOString() : null };
        };
        if (kind) {
          const a = agg[kind];
          if (!a) return new Response(JSON.stringify({ ok: false, error: "No numbers for " + kind + " in the last " + days + " day(s).", known: Object.keys(agg).sort() }), { status: 404, headers: Object.assign(head, cors()) });
          return new Response(JSON.stringify({ ok: true, v: Object.assign({ kind: kind, days: days, hoursWithData: read }, pack(a)) }), { status: 200, headers: Object.assign(head, cors()) });
        }
        const byFn = {};
        Object.keys(agg).sort().forEach(function (fn) { byFn[fn] = pack(agg[fn]); });
        const all = { n: 0, f: 0, d: [], maxms: 0 };
        Object.keys(agg).forEach(function (fn) { all.n += agg[fn].n; all.f += agg[fn].f; all.d = all.d.concat(agg[fn].d); if (agg[fn].maxms > all.maxms) all.maxms = agg[fn].maxms; });
        return new Response(JSON.stringify({ ok: true, v: { days: days, hoursWithData: read, all: pack(all), byFn: byFn } }), { status: 200, headers: Object.assign(head, cors()) });
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 200) }), { status: 500, headers: Object.assign(head, cors()) });
      }
    }
    if (url.pathname === "/api/rpc" || url.pathname.startsWith("/api/")) {
      /* build 176: cut a restricted login's payload down to its own centres, server-side */
      let rpcFn = "", rpcTok = "", rpcRest = "";
      try {
        const jj = JSON.parse(await request.clone().text());
        rpcFn = String((jj && jj.fn) || "");
        const aa = Array.isArray(jj && jj.args) ? jj.args : [];
        rpcTok = typeof aa[0] === "string" ? aa[0] : "";
        rpcRest = JSON.stringify(aa.slice(1));
      } catch (e) {}
      /* build 282: one login cannot flood the worker. */
      const _rl = await rlCount(rpcTok ? ("t:" + rpcTok) : ("ip:" + String(request.headers.get("cf-connecting-ip") || "anon")));
      const _rlLimit = rpcTok ? 240 : 60;
      if (_rl.n > _rlLimit) {
        return new Response(JSON.stringify({ ok: false, error: "Bahut zyada requests ek minute me. Thoda ruk kar try karo.", rateLimited: true }), { status: 429, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store", "retry-after": String(_rl.retryAfter) }, cors()) });
      }
      /* build 205: an uncaught throw here used to escape as a Cloudflare error page with no
         CORS headers, so the browser reported "Failed to fetch" and the page said "The server
         did not answer" - the real error was invisible. Now it comes back as JSON. */
      /* build 313x: the 313v "revoke first" block was reverted - live it refused a fresh
         token on getLeadData / getSalesLedger / getProspectData (all three answered
         "No access." right after login). Revocation stays inside readSession, where it
         already works. */
      let resp = null;
      /* build 278 (1 Jan 00:53): the payload cache key left the login out, so a restricted
         login's cut-down answer (a TL login gets its own centres only, sometimes no leads at all)
         was cached and then served to the owner for the whole TTL - that is why the 360 Report
         suddenly said "No data for All centres yet" while the KV copies were complete. The key
         now carries a hash of the session token. */
      const pcKey = (PC_FNS[rpcFn] && rpcRest && rpcRest.indexOf("__peek") < 0)
        ? ("pc:" + RS_BUILD + ":" + rpcFn + ":" + rsHash(rpcRest) + ":" + rsHash("t" + rpcTok).slice(0, 12)) : "";
      if (pcKey) {
        /* build 313z: a payload-cache hit used to skip the session check entirely, so a
           signed-out token kept reading getLeadData / getSalesLedger. With the flag on the
           session (and its revoke state) is checked before the cached body goes out. */
        if (REV_V2) {
          try {
            const sidPc = await readSession(env, rpcTok);
            if (!sidPc) return new Response(JSON.stringify({ ok: false, error: "No access." }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
          } catch (e) {}
        }
        const hitPc = await pcGet(pcKey);
        if (hitPc && String(hitPc).replace(/^\s+/, "").charAt(0) === "{") resp = new Response(hitPc, { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
      }
      if (!resp) try {
        resp = await onRequest({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
        if (pcKey) {
          try {
            const txtPc = await resp.clone().text();
            if (txtPc && txtPc.length > 200 && txtPc.replace(/^\s+/, "").charAt(0) === "{" && txtPc.indexOf('"ok":false') < 0) pcPut(pcKey, txtPc);
          } catch (e) {}
        }
        /* build 313s: keep a per-function last-good so a later failure never ends in
           "there is no saved copy" - even for another login or another centre. */
        if (rpcFn && !NO_LG.has(rpcFn)) {
          try {
            ctx.waitUntil(resp.clone().text().then(function (t) { return lgFnPut(rpcFn, t); }).catch(function () {}));
          } catch (e) {}
        }
      } catch (e) {
        try { await errPush(env, { t: new Date().toISOString(), fn: rpcFn, route: url.pathname, msg: String((e && e.message) || e).slice(0, 300) }); } catch (e2) {}
        try { await errCountBump(env, "worker"); } catch (e3) {}
        /* build 313r: a failure on a page read never becomes an error page - the last good
           payload goes out with x-hub-stale so the page can show its age. */
        try {
          if (pcKey) {
            const hitS = await pcGet(pcKey);
            if (hitS) {
              const hS = Object.assign({ "content-type": "application/json", "cache-control": "no-store", "x-hub-stale": "1" }, cors());
              return new Response(hitS, { status: 200, headers: hS });
            }
          }
        } catch (e4) {}
        return new Response(JSON.stringify({ ok: false, error: "Worker error: " + String((e && e.message) || e), stale: 1 }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
      }
      try {
        if (rpcFn && (SCOPED_FNS[rpcFn] || rpcFn === "getProspectAll" || rpcFn === "getProspectData") && rpcTok) {
          const uid2 = await readSession(env, rpcTok);
          if (uid2) {
            const _tli = await tlScopeInfo(env, uid2);
            if (_tli) {
              /* build 202: the sales aggregates are computed from the Sales Report sheet, not
                 from a row list, so the generic cut below cannot touch them. For a TL login
                 they are now built from that TL's own rows only (owner stays company-wide). */
              if (rpcFn === "getProspectAll" || rpcFn === "getProspectData") {
                try {
                  const txtP = await resp.clone().text();
                  const jjP = JSON.parse(txtP);
                  if (jjP && jjP.ok && jjP.v) {
                    const cutP = scopeProspect(jjP.v, _tli.tl);
                    return new Response(JSON.stringify({ ok: true, v: cutP, tlScoped: _tli.tl }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
                  }
                } catch (e) {}
              }
              /* build 203: the page's KPI strip and today's tiles come from this gzip ledger
                 blob, so a TL login must get a blob built from its own rows only. */
              if (rpcFn === "getSalesLedger") {
                try {
                  const txtL = await nativeSalesLedger(env, _tli.tl);
                  const jjL = JSON.parse(txtL);
                  if (jjL && jjL.ok && jjL.v) {
                    return new Response(JSON.stringify({ ok: true, v: jjL.v, tlScoped: _tli.tl }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
                  }
                } catch (e) {}
              }
              if (rpcFn === "getLedgerAggregates" || rpcFn === "getLedgerAgentAggregates") {
                try {
                  const txtT = rpcFn === "getLedgerAggregates"
                    ? await nativeLedgerAgg(env, _tli.tl)
                    : await nativeLedgerAgentAgg(env, _tli.tl);
                  const jjT = JSON.parse(txtT);
                  if (jjT && jjT.ok && jjT.v) {
                    return new Response(JSON.stringify({ ok: true, v: jjT.v, tlScoped: _tli.tl }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
                  }
                } catch (e) {}
              }
              try {
                const txt3 = await resp.clone().text();
                const jj3 = JSON.parse(txt3);
                if (jj3 && jj3.ok !== false && jj3.v) {
                  const cut = scopeTlDeep(jj3.v, _tli, 0);
                  /* build 201: this branch had no CORS headers, so the browser threw the whole
                     answer away ("Failed to fetch") for every TL login - the page then said
                     "Data could not be loaded" while the worker had answered fine. */
                  return new Response(JSON.stringify({ ok: true, v: cut, tlScoped: _tli.tl }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
                }
              } catch (e) {
                return new Response(JSON.stringify({ ok: false, error: "TL scope could not be applied. Try again." }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
              }
            }
            const scope = await centreScope(env, uid2);
            if (scope) {
              const txt = await resp.clone().text();
              const jj2 = JSON.parse(txt);
              if (jj2 && jj2.ok !== false && jj2.v) {
                /* fail closed: if the cut cannot be made, the restricted login gets an error,
                   never the whole-company payload */
                let scopedV;
                try { scopedV = scopePayload(rpcFn, jj2.v, scope); }
                catch (e) { return new Response(JSON.stringify({ ok: false, error: "Centre scope could not be applied. Try again." }), { status: 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) }); }
                return new Response(JSON.stringify({ ok: true, v: scopedV, scoped: scope }), { status: resp.status, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors()) });
              }
            }
          }
        }
      } catch (e) {}
      return resp;
    }
    return new Response("infinity-hub-data: api only", { status: 404 });
  },
};
