#!/usr/bin/env node
/**
 * Centre isolation regression guard.
 *
 * The Hub's rule: a login that is pinned to one centre must never see another
 * centre's rows, and an empty access record must never mean "all centres".
 * This test proves that on the real worker code, without a network call:
 *
 *   node scripts/test-isolation.mjs
 *
 * It loads data/_worker.js as a module (with a few helpers exported), seeds a
 * fake KV, and checks both the pure scoping functions and the dispatcher's own
 * answer for a login that asks for a centre it does not own.
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const SRC = readFileSync(join(ROOT, "data/_worker.js"), "utf8");

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || !extra ? "" : "  -> " + extra}`);
  if (!cond) failures++;
};

// ---------- load the worker as a module ----------
const dir = mkdtempSync(join(tmpdir(), "hub-iso-"));
const mod = join(dir, "worker.mjs");
copyFileSync(join(ROOT, "data/_worker.js"), mod);
writeFileSync(mod, SRC + "\nexport { centresForPage, centreScope, scopePayload, SCOPED_FNS, mintSession, readSession };\n");

// ---------- fake cache + KV ----------
const cacheStore = new Map();
globalThis.caches = {
  default: {
    async match(req) {
      const e = cacheStore.get(req.url);
      return e ? new Response(e, { headers: { "cache-control": "max-age=600" } }) : undefined;
    },
    async put(req, res) {
      cacheStore.set(req.url, await res.text());
    },
  },
};

const kv = new Map();
const env = {
  SESS_KEY: "unit-test-key",
  KV: {
    async get(k) { return kv.has(k) ? kv.get(k) : null; },
    async put(k, v) { kv.set(k, v); return "OK"; },
    async delete(k) { kv.delete(k); },
    async list() { return { keys: [], list_complete: true }; },
  },
};

const W = await import(mod);
const { centresForPage, centreScope, scopePayload, SCOPED_FNS, mintSession } = W;

// old ACL exists but has no entry for the restricted login; acl2 carries the centre
kv.set("props", JSON.stringify({ "acl.v1": { users: {} } }));
kv.set("acl2:v1", JSON.stringify({
  v: 1,
  users: {
    "thane.tl": { centres: ["Thane"], pages: ["overview", "tenure_wise"], pageCentres: { overview: ["Thane"] } },
    "empty.login": { centres: [], pages: ["overview"] },
  },
}));

// ---------- 1. every centre-bearing function has a page whose centres it obeys ----------
const pageFnsMatch = SRC.match(/const PAGE_FNS = \{([^}]*)\}/);
const pageFns = pageFnsMatch ? pageFnsMatch[1].split(",").map((x) => x.split(":")[0].trim()).filter(Boolean) : [];
check("PAGE_FNS table found", pageFns.length > 0, "could not parse PAGE_FNS");
const missing = Object.keys(SCOPED_FNS).filter((fn) => !pageFns.includes(fn));
check("every SCOPED fn has a page in PAGE_FNS", missing.length === 0, "missing: " + missing.join(", "));

// ---------- 2. centresForPage ----------
check("owner is not restricted", (await centresForPage(env, "vikas", "overview")) === null);
check("pinned login gets its own centre", JSON.stringify(await centresForPage(env, "thane.tl", "overview")) === '["Thane"]');
check("a record with no centres gets nothing (not everything)", JSON.stringify(await centresForPage(env, "empty.login", "overview")) === "[]");
/* centreScope must hand scopePayload lower-case names: scopePayload compares against
   centreOfRow(), which lower-cases. If this ever stops, every row silently disappears. */
check("centreScope lower-cases the centre names", JSON.stringify(await centreScope(env, "thane.tl")) === '["thane"]', JSON.stringify(await centreScope(env, "thane.tl")));

// ---------- 3. scopePayload drops other centres ----------
const dash = {
  values: [
    ["Agent Name", "Center Name", "Target"],
    ["Aadil Shaikh", "Thane", 10],
    ["Kinjal Jain", "Pune", 12],
    ["Ravi Kumar", "Thane", 8],
  ],
};
const scoped = scopePayload("getDashboardData", JSON.parse(JSON.stringify(dash)), ["thane"]);
check("dashboard keeps the header row", scoped.values[0][0] === "Agent Name");
check("dashboard drops another centre", scoped.values.every((r, i) => i === 0 || r[1] === "Thane"), JSON.stringify(scoped.values));

// real rows are arrays with a centre cell, and the centre-keyed maps are objects
const tenure = { rows: [["Aadil", "Thane", 5], ["Kinjal", "Pune", 6]], extra: [["Ravi", "Pune", 7]], byCentre: { Thane: { n: 5 }, Pune: { n: 6 } } };
const t2 = scopePayload("getTenureWise", JSON.parse(JSON.stringify(tenure)), ["thane"]);
check("tenure rows filtered", t2.rows.length === 1 && t2.rows[0][1] === "Thane", JSON.stringify(t2.rows));
check("tenure extra filtered", t2.extra.length === 0, JSON.stringify(t2.extra));
check("centre-keyed object loses the other centre", !t2.byCentre.Pune && !!t2.byCentre.Thane, JSON.stringify(t2.byCentre));

// ---------- 4. the dispatcher itself refuses another centre ----------
const tok = await mintSession(env, "thane.tl");
const ask = async (fn, arg) => {
  const r = await W.default.fetch(new Request("https://hub.test/api/rpc", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fn, args: [tok, arg] }),
  }), env, { waitUntil() {} });
  return r.json();
};
let j = await ask("getDashboardData", { centre: "Pune" });
check("restricted login asking for Pune is refused", j.ok === false && j.noAccess === true, JSON.stringify(j).slice(0, 160));
j = await ask("getTenureWise", { centre: "Navi Mumbai" });
check("restricted login asking for Navi Mumbai is refused", j.ok === false && j.noAccess === true, JSON.stringify(j).slice(0, 160));
j = await ask("getProspectAll", { centres: ["Pune", "Malad"] });
check("asking for only other centres is refused", j.ok === false && j.noAccess === true, JSON.stringify(j).slice(0, 160));

// no session at all
const anon = await W.default.fetch(new Request("https://hub.test/api/rpc", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ fn: "getDashboardData", args: ["", { centre: "Pune" }] }),
}), env, { waitUntil() {} });
const aj = await anon.json();
check("no session -> No access", aj.ok === false && /No access/.test(aj.error || ""), JSON.stringify(aj).slice(0, 120));

rmSync(dir, { recursive: true, force: true });
console.log(failures ? `\nISOLATION FAILED (${failures})` : "\nISOLATION PASSED");
process.exit(failures ? 1 : 0);
