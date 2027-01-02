#!/usr/bin/env bash
# Pre-push gate for the Infinity Hub repo.
# Run from the repo root:  bash scripts/check.sh
# master push = live deploy, so this must pass before any push.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FAIL=0

say() { printf '%s\n' "$*"; }
fail() { printf 'BLOCKED: %s\n' "$*"; FAIL=1; }

# Helpers that other code calls. Definition missing while a call site exists = broken build.
HELPERS="rlCount errPush ERR_KEY aiLogPush aiLogRead aiWhyLine aiLatestMonth aiToolRun aiAnswer aiAnswerV1 aiMonthOrd aiAllowedCentres aiPct2 aiRosterZero aiDcAnswer"
# RPC entry points are strings in the dispatcher, not JS definitions - check them separately.
RPC_FNS="aiAsk aiLogs"

# ---------- 1. syntax of every worker file ----------
WORKERS=""
while IFS= read -r f; do WORKERS="$WORKERS $f"; done < <(find "$ROOT" -name '_worker.js' -not -path '*/node_modules/*' 2>/dev/null)
if [ -z "${WORKERS// /}" ]; then
  fail "no _worker.js found in the repo"
fi

for f in $WORKERS; do
  tmp="$(mktemp /tmp/chk.XXXXXX.mjs)"
  cp "$f" "$tmp"
  if out=$(node --check "$tmp" 2>&1); then
    say "OK   syntax  ${f#$ROOT/}"
  else
    fail "syntax error in ${f#$ROOT/}: $(printf '%s' "$out" | head -3 | tr '\n' ' ')"
  fi
  rm -f "$tmp"
done

# ---------- 2. helper definitions vs call sites ----------
# The big one is the data worker; check every JS file for call sites, but require the
# definition somewhere in the same file.
while IFS= read -r f; do
  for h in $HELPERS; do
    calls=$(grep -c "\b$h\b" "$f" 2>/dev/null || true)
    [ -z "$calls" ] && calls=0
    [ "$calls" -eq 0 ] && continue
    defs=$(grep -cE "^(async )?function $h\b|^(const|let|var) $h *=" "$f" 2>/dev/null || true)
    [ -z "$defs" ] && defs=0
    if [ "$defs" -eq 0 ]; then
      fail "$h defined 0, called $calls (${f#$ROOT/})"
    fi
  done
done < <(find "$ROOT" -name '*.js' -not -path '*/node_modules/*' -not -name '*.min.js' 2>/dev/null)

# ---------- 2b. RPC entry points reachable from the dispatcher ----------
for f in $WORKERS; do
  case "$f" in *data/_worker.js) ;;
    *) continue ;;
  esac
  for r in $RPC_FNS; do
    grep -q "fn === \"$r\"" "$f" || fail "RPC $r has no dispatcher branch in ${f#$ROOT/}"
  done
done

# ---------- 2c. site JS bundles (app-core etc.) ----------
# app-core-b256.js is the biggest file in the repo: a typo there breaks every page.
for f in "$ROOT"/site/*.js; do
  [ -e "$f" ] || continue
  base="$(basename "$f")"
  [ "$base" = "hub-ai.js" ] && continue   # checked in section 3
  [ "$base" = "_worker.js" ] && continue  # edge worker, checked in section 1
  tmp="$(mktemp /tmp/chk.XXXXXX.js)"
  cp "$f" "$tmp"
  if out=$(node --check "$tmp" 2>&1); then
    say "OK   syntax  site/$base"
  else
    fail "syntax error in site/$base: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"
  fi
  rm -f "$tmp"
  # Core bundles must be loaded by index.html. Any other site JS that index.html does not
  # load is a warning, not a block: agw-block.js and cachebar.js are legacy files whose
  # features now live inside hubsettings.js / app-core, and deleting them needs the owner.
  case "$base" in
    xlsx.full.min.js|chart.umd.min.js) ;;   # vendor bundles, loaded on demand
    app-core-b256.js|lasttab.js|hubsettings.js)
      grep -q "$base" "$ROOT/site/index.html" 2>/dev/null || fail "site/index.html does not load site/$base" ;;
    *)
      grep -q "$base" "$ROOT/site/index.html" 2>/dev/null || say "WARN site/$base is not loaded by site/index.html (legacy file?)" ;;
  esac
done

# ---------- 2d. no hardcoded secret fallbacks (repo is public) ----------
# A literal default for a secret means anyone reading the repo can forge tokens or call
# privileged RPCs. Missing env must fail closed, never fall back to a constant.
for f in $WORKERS; do
  if grep -nE '^[^/]*\b[A-Z0-9_]*FALLBACK[A-Z0-9_]*[[:space:]]*=[[:space:]]*"[^"]{6,}"' "$f" >/dev/null 2>&1; then
    fail "hardcoded *_FALLBACK literal in ${f#$ROOT/} (use env, fail closed)"
  fi
  if grep -nE '(SESS_KEY|WARM_SECRET|CRON_SECRET)[[:space:]]*\|\|[[:space:]]*"[^"]{3,}"' "$f" >/dev/null 2>&1; then
    fail "secret env read with a literal default in ${f#$ROOT/} (fail closed instead)"
  fi
  if grep -q 'b28-hub-sess-9c41f7a2e5d84b17' "$f" 2>/dev/null; then
    fail "old hardcoded session key literal is back in ${f#$ROOT/}"
  fi
done

# ---------- 3. the Ask AI page file ----------
AI="$ROOT/site/hub-ai.js"
if [ -f "$AI" ]; then
  if node --check "$AI" 2>/dev/null; then say "OK   syntax  site/hub-ai.js"; else fail "syntax error in site/hub-ai.js"; fi
  grep -q 'aiPanel' "$AI" || fail "site/hub-ai.js has no aiPanel (page wiring missing)"
  grep -q 'hub-ai.js' "$ROOT/site/index.html" 2>/dev/null || fail "site/index.html does not load /hub-ai.js"
else
  fail "site/hub-ai.js missing"
fi

# ---------- 4. signOut revoke must not regress ----------
# 1 Jan: a signed-out token kept reading cached payloads, and the revoke marker itself was
# lost whenever the KV write cap was gone. These greps guard the three pieces that fixed it.
W="$ROOT/data/_worker.js"
grep -q 'async function d1Revoke' "$W" || fail "signOut revoke: D1 revoke helper missing"
grep -q 'async function d1IsRevoked' "$W" || fail "signOut revoke: D1 revoke check missing"
grep -q 'if (await isRevoked(env, tok)) return null;' "$W" || fail "signOut revoke: readSession must refuse a revoked token"
grep -q 'let REV_V2 = true' "$W" || fail "signOut revoke: revoke v2 must be the default"
grep -q 'a payload-cache hit used to skip the session check entirely' "$W" || fail "signOut revoke: a payload-cache hit must check the session"
grep -q 'the identity cache answered for 10 minutes after a signOut' "$W" || fail "signOut revoke: signOut must drop the identity cache"
say "OK   revoke  D1 session + revoke check present before the payload cache"

# ---------- 4b. the session gate must not regress ----------
# 2 Jan: getLeadData and getSalesLedger answered a bogus token ("x") and no token at all.
# Default-deny gate: only login and the secret-gated internal calls skip the session check.
grep -q 'const PUB_FNS = new Set(\["login"\])' "$W" || fail "auth gate: PUB_FNS allowlist missing (default-deny gate gone)"
grep -q 'function secretFn(fn)' "$W" || fail "auth gate: secretFn (warm/cron exemption) missing"
grep -q 'if (!_uidG) return json({ ok: false, error: "No access." }, 200);' "$W" || fail "auth gate: an RPC without a live session must answer No access."
# The gate has to sit in onRequest before the dispatcher branches, not inside one of them.
gate_line=$(grep -n 'const _uidG = await readSession' "$W" | head -1 | cut -d: -f1)
lead_branch=$(grep -n 'fn === "getLeadData" || fn === "getLeadSales"' "$W" | head -1 | cut -d: -f1)
if [ -z "$gate_line" ] || [ -z "$lead_branch" ]; then
  fail "auth gate: could not locate the gate or the getLeadData branch"
elif [ "$gate_line" -ge "$lead_branch" ]; then
  fail "auth gate: the gate must run before the data branches"
fi
say "OK   auth    every RPC needs a session before the dispatcher runs"

# ---------- 5. centre isolation (regression guard) ----------
# A login pinned to one centre must never see another centre's rows, and an empty
# access record must mean "nothing", not "everything". This runs the real worker code
# with a fake KV: the scoping helpers, the PAGE_FNS table and the dispatcher's answer.
if out=$(node "$ROOT/scripts/test-isolation.mjs" 2>&1); then
  say "OK   isolation  $(printf '%s' "$out" | grep -c '^PASS') checks passed"
else
  fail "centre isolation test failed: $(printf '%s' "$out" | grep '^FAIL' | head -3 | tr '\n' ' ')"
fi

# ---------- result ----------
if [ "$FAIL" -ne 0 ]; then
  say ""
  say "CHECK FAILED - do not push to master (master push = live deploy)."
  exit 1
fi
say ""
say "ALL CHECKS PASSED"
exit 0
