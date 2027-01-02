#!/usr/bin/env node
/* check-eg.mjs - read-only reconciliation for the 360 / Estimate & Gaps payload.
 *
 * Why: the E&G page needs a login that carries the "estimate" page, so it cannot be
 * checked with the usual QA login. This script needs no browser and changes nothing on
 * the site: it pulls the same payload the 360 and E&G pages render (getMccData) and
 * compares the per-centre lead counts with the Lead Report totals in
 * scripts/eg-expectations.json.
 *
 * Usage:
 *   HUB_TOKEN=<session token from a signed-in tab> node scripts/check-eg.mjs
 *   node scripts/check-eg.mjs --token-stdin   (token piped in, never on the command line)
 *   HUB_USER=<login> HUB_PASS=<password> node scripts/check-eg.mjs
 *   node scripts/check-eg.mjs --dry-run      (no network, shows what would be compared)
 *
 * Exit code 0 = all centres match, 1 = a mismatch or a failed read.
 */
const BASE = process.env.HUB_BASE || "https://infinity-performance-hub-data.pages.dev";
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");

const expectations = JSON.parse(
  await (await import("node:fs/promises")).readFile(new URL("./eg-expectations.json", import.meta.url), "utf8")
);

async function rpc(fn, callArgs) {
  const res = await fetch(`${BASE}/api/rpc?r=${Date.now().toString(36)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fn, args: callArgs })
  });
  const json = await res.json();
  if (!json || !json.ok) throw new Error(`${fn} failed: ${JSON.stringify(json).slice(0, 200)}`);
  return json.v;
}

async function token() {
  if (process.env.HUB_TOKEN) return process.env.HUB_TOKEN;
  if (args.includes("--token-stdin")) {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const t = Buffer.concat(chunks).toString("utf8").trim();
    if (t) return t;
  }
  const user = process.env.HUB_USER, pass = process.env.HUB_PASS;
  if (!user || !pass) throw new Error("set HUB_TOKEN, or HUB_USER and HUB_PASS");
  return await rpc("login", [user, pass]);
}

function pad(s, n) { return String(s).padEnd(n); }

if (dryRun) {
  console.log("dry run - no network. expectations from scripts/eg-expectations.json:");
  for (const [c, e] of Object.entries(expectations.centres)) console.log(`  ${pad(c, 14)} ${e.leads} leads`);
  console.log(`  ${pad("TOTAL", 14)} ${expectations.total.leads} leads`);
  process.exit(0);
}

let payload, tok;
try { tok = await token(); } catch (e) { console.error("login failed:", e.message); process.exit(1); }
/* the 360/E&G payload is ~2.3 MB and the worker answers "no saved copy" while it is cold.
   Retry twice before giving up - a cold first read usually succeeds on the second try. */
for (let attempt = 1; attempt <= 3; attempt++) {
  try { payload = await rpc("getMccData", [tok]); break; }
  catch (e) {
    if (attempt === 3) { console.error("read failed after 3 tries:", e.message); process.exit(1); }
    console.error(`attempt ${attempt} failed (${e.message}) - retrying in 4s`);
    await new Promise((r) => setTimeout(r, 4000));
  }
}

const data = payload && payload.data ? payload.data : payload;
if (!data || typeof data !== "object") { console.error("payload has no centre data"); process.exit(1); }

let bad = 0, seen = 0, sumLeads = 0;
console.log(pad("CENTRE", 14) + pad("PAYLOAD", 10) + pad("EXPECTED", 10) + "RESULT");
for (const [centre, expected] of Object.entries(expectations.centres)) {
  const c = data[centre];
  const leads = c && Array.isArray(c.leads) ? c.leads.length : null;
  if (leads === null) { console.log(pad(centre, 14) + pad("missing", 10) + pad(expected.leads, 10) + "FAIL"); bad++; continue; }
  seen++; sumLeads += leads;
  const ok = leads === expected.leads;
  if (!ok) bad++;
  console.log(pad(centre, 14) + pad(leads, 10) + pad(expected.leads, 10) + (ok ? "ok" : "MISMATCH"));
}
const totalOk = sumLeads === expectations.total.leads;
if (!totalOk) bad++;
console.log(pad("TOTAL", 14) + pad(sumLeads, 10) + pad(expectations.total.leads, 10) + (totalOk ? "ok" : "MISMATCH"));

const extra = Object.keys(data).filter((k) => !(k in expectations.centres));
if (extra.length) console.log("note: payload also has centres not in expectations: " + extra.join(", "));

if (bad) { console.log(`\nFAIL - ${bad} problem(s)`); process.exit(1); }
console.log(`\nPASS - ${seen} centres match the Lead Report totals for ${expectations.month}`);
