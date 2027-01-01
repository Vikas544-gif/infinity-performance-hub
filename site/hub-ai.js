/* ===== Infinity Hub - "Ask AI" (build 1, 1 Jan 2027) =====
   Ek page jo aapke hi Hub ke data se seedha jawab deta hai.
   Har jawab ek source se: number + ek line reason + source.
   Data na ho to "data nahi hai" - koi guess nahi.
   Scope server par: /api/rpc ka aiAsk session ke centres ke andar hi jawab deta hai. */
(function () {
  var API = (function () {
    var h = location.hostname;
    var prod = (h === "infinity-performance-hub.pages.dev" || h === "infinity-hub-real.pages.dev");
    return (prod ? "https://infinity-performance-hub-data.pages.dev" : "https://infinity-performance-hub.pages.dev") + "/api/rpc";
  })();
  function tok() { try { return sessionStorage.getItem("ap.tok") || ""; } catch (e) { return ""; } }
  function rpc(fn, args) {
    return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fn: fn, args: args || [] }) }).then(function (r) { return r.json(); });
  }
  var LANG = "hi";
  var BUSY = false;

  var CSS = ''
    + '#aiPanel{position:fixed;top:0;right:0;bottom:0;left:0;z-index:8000;display:none;flex-direction:column;background:var(--bg,#f5f7fb);color:var(--ink,#1b2130);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'
    + '#aiPanel.on{display:flex}'
    + '#aiPanel .aihead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line,#0002);background:var(--card,#fff);flex-wrap:wrap}'
    + '#aiPanel .aihead h2{margin:0;font-size:17px;font-weight:800}'
    + '#aiPanel .aihead .sub{font-size:12px;opacity:.65;font-weight:500}'
    + '#aiPanel .sp{flex:1}'
    + '#aiPanel .aibtn{border:1px solid var(--line,#0003);background:transparent;color:inherit;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer}'
    + '#aiPanel .aibtn.pri{background:#6d28d9;border-color:#6d28d9;color:#fff}'
    + '#aiPanel .aibody{flex:1;overflow:auto;padding:16px;max-width:1000px;width:100%;margin:0 auto;box-sizing:border-box}'
    + '#aiPanel .aiask{display:flex;gap:8px;margin:0 0 10px}'
    + '#aiPanel .aiask input{flex:1;padding:11px 13px;border-radius:10px;border:1px solid var(--line,#0003);background:var(--card,#fff);color:inherit;font-size:14px}'
    + '#aiPanel .aichips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}'
    + '#aiPanel .aichip{border:1px solid var(--line,#0002);background:var(--card,#fff);color:inherit;border-radius:999px;padding:5px 11px;font-size:12px;cursor:pointer}'
    + '#aiPanel .aicard{background:var(--card,#fff);border:1px solid var(--line,#0002);border-left:4px solid #6d28d9;border-radius:12px;padding:14px 16px;margin:0 0 12px;box-shadow:0 2px 10px #0000000f}'
    + '#aiPanel .aiq{font-size:12px;opacity:.6;margin:0 0 6px}'
    + '#aiPanel .aih{font-size:19px;font-weight:800;margin:0 0 8px;line-height:1.3}'
    + '#aiPanel .ail{margin:3px 0;font-size:13.5px}'
    + '#aiPanel .aiwhy{margin:2px 0 8px;font-size:13px;font-style:italic;opacity:.85;border-left:3px solid #6d28d955;padding-left:8px}'
    + '#aiPanel .aisrc{margin-top:9px;font-size:11.5px;opacity:.65;border-top:1px dashed var(--line,#0002);padding-top:7px}'
    + '#aiPanel .aiwarn{border-left-color:#e0a800}'
    + '#aiPanel .aiempty{opacity:.6;font-size:13px;margin:6px 0 12px}'
    + '#aiPanel .ailogs{margin:10px 0 0}'
    + '#aiPanel .ailrow{display:flex;gap:8px;border-bottom:1px solid var(--line,#0001);padding:6px 0;font-size:12.5px;flex-wrap:wrap}'
    + '#aiPanel .ailrow .w{opacity:.6;min-width:118px}'
    + '@media(max-width:760px){#aiPanel .aih{font-size:17px}#aiPanel .aibody{padding:10px}}';

  function ensureCss() {
    if (document.getElementById("aiCss")) return;
    var st = document.createElement("style");
    st.id = "aiCss";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function panel() {
    var p = document.getElementById("aiPanel");
    if (p) return p;
    ensureCss();
    p = document.createElement("div");
    p.id = "aiPanel";
    p.innerHTML = ''
      + '<div class="aihead">'
      + '<h2>🤖 Ask AI</h2><span class="sub">Aapke Hub ke data se seedha jawab · number + source</span><span class="sp"></span>'
      + '<button class="aibtn" id="aiLang" title="Answer language">EN</button>'
      + '<button class="aibtn" id="aiLogsBtn" style="display:none">Q&amp;A log</button>'
      + '<button class="aibtn" id="aiClose">Close ✕</button>'
      + '</div>'
      + '<div class="aibody">'
      + '<div class="aiask"><input id="aiQ" placeholder="Poocho... jaise: December me Thane ka conversion kitna tha?" autocomplete="off"><button class="aibtn pri" id="aiGo">Ask</button></div>'
      + '<div class="aichips" id="aiChips"></div>'
      + '<div id="aiOut"></div>'
      + '<div class="ailogs" id="aiLogs" style="display:none"></div>'
      + '</div>';
    document.body.appendChild(p);

    var chips = ["December me Thane ka conversion kitna tha?", "Kaun 3 agents sabse peeche hain?", "Prospect vs sale ka gap kahan hai?", "Kal ka din kaisa tha?", "Is mahine ka total sale?", "Sabse top 3 agents kaun?"];
    document.getElementById("aiChips").innerHTML = chips.map(function (c) { return '<button class="aichip">' + c + '</button>'; }).join("");
    [].forEach.call(document.querySelectorAll("#aiChips .aichip"), function (b) {
      b.onclick = function () { document.getElementById("aiQ").value = b.textContent; ask(); };
    });
    document.getElementById("aiGo").onclick = function () { ask(); };
    document.getElementById("aiQ").addEventListener("keydown", function (e) { if (e.key === "Enter") ask(); });
    document.getElementById("aiClose").onclick = function () { p.classList.remove("on"); };
    document.getElementById("aiLang").onclick = function () { LANG = (LANG === "hi" ? "en" : "hi"); this.textContent = (LANG === "hi" ? "EN" : "हिं"); var last = p.getAttribute("data-lastq"); if (last) ask(last); };
    document.getElementById("aiLogsBtn").onclick = showLogs;
    return p;
  }

  function line(v) { return v.lines && v.lines.length ? v.lines.map(function (x) { return '<div class="ail">' + esc(x) + '</div>'; }).join("") : ""; }
  function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }

  function render(q, j) {
    var out = document.getElementById("aiOut");
    if (!j || j.ok !== true) {
      var msg = (j && j.error) || "Jawab nahi aaya. Dobara try karo.";
      out.innerHTML = '<div class="aicard aiwarn"><div class="aiq">' + esc(q) + '</div><div class="aih">Data nahi hai</div><div class="ail">' + esc(msg) + '</div></div>';
      return;
    }
    var v = j.v || {};
    var head = v.head || "", lines = v.lines || [], src = v.source || "";
    var why = v.why || "";
    if (LANG === "en") head = toEn(head, v), lines = lines.map(function (x) { return toEn(x, v); });
    out.innerHTML = '<div class="aicard"><div class="aiq">' + esc(q) + '</div><div class="aih">' + esc(head) + '</div>' + (why ? '<div class="aiwhy">' + esc(why) + '</div>' : '') + line({ lines: lines }) + (src ? '<div class="aisrc">' + esc(src) + (v.period ? " · " + esc(v.period) : "") + '</div>' : '') + '</div>';
  }
  /* English view: the numbers are the same; only the wording changes. */
  function toEn(s, v) {
    var map = [
      [/Data nahi hai: /g, "No data: "], [/ ka conversion /g, " conversion "], [/ me sale: /g, " sales: "],
      [/Sab centres/g, "All centres"], [/ sale\b/g, " sales"], [/lead\b/g, "lead"], [/Total /g, "Total "],
      [/Sabse kam sale/g, "Lowest sales"], [/Top 3/g, "Top 3"], [/Sirf un agents me se jin par kam se kam 1 sale hai; zero wale is list me nahi\./g, "Only agents with at least one sale; zero-sale agents are not listed."],
      [/agents ke naam par sale hai\./g, "agents have a sale."], [/Aapke paas /g, "You do not have access to "], [/ ka access nahi hai\./g, "."],
      [/Aapke centres: /g, "Your centres: "], [/Gap /g, "Gap "], [/paid vs sale/g, "paid vs sales"],
      [/Sirf /g, "Only "], [/din/g, "day"], [/Mahina/g, "Month"]
    ];
    var o = String(s || "");
    for (var i = 0; i < map.length; i++) o = o.replace(map[i][0], map[i][1]);
    return o;
  }

  function ask(forced) {
    var q = forced || (document.getElementById("aiQ").value || "").trim();
    if (!q || BUSY) return;
    document.getElementById("aiQ").value = q;
    panel().setAttribute("data-lastq", q);
    BUSY = true;
    var out = document.getElementById("aiOut");
    out.innerHTML = '<div class="aiempty">Data se jawab nikal raha hoon...</div>';
    rpc("aiAsk", [tok(), { q: q, lang: LANG }]).then(function (j) {
      BUSY = false;
      render(q, j);
    }).catch(function () { BUSY = false; render(q, null); });
  }

  function showLogs() {
    var box = document.getElementById("aiLogs");
    if (box.style.display === "block") { box.style.display = "none"; return; }
    box.style.display = "block";
    box.innerHTML = '<div class="aiempty">Log load ho raha hai...</div>';
    rpc("aiLogs", [tok()]).then(function (j) {
      var rows = (j && j.ok && j.v && j.v.rows) || [];
      if (!rows.length) { box.innerHTML = '<div class="aiempty">Abhi koi sawal log nahi hua.</div>'; return; }
      box.innerHTML = '<div style="font-weight:800;margin:0 0 6px">Q&amp;A log (naya sabse upar)</div>' + rows.slice(0, 100).map(function (r) {
        var t = String(r.t || "").replace("T", " ").slice(0, 16);
        return '<div class="ailrow"><span class="w">' + esc(t) + '</span><span class="w">' + esc(r.by || "") + '</span><span>' + esc(r.q || "") + '</span></div>';
      }).join("");
    }).catch(function () { box.innerHTML = '<div class="aiempty">Log nahi aaya.</div>'; });
  }

  function open() {
    var p = panel();
    p.classList.add("on");
    var tabs = document.getElementById("tabs");
    if (tabs) {
      var r = tabs.getBoundingClientRect();
      p.style.left = (r.right > 60 && r.right < 420 ? Math.round(r.right) : 0) + "px";
    }
    try {
      if (document.getElementById("aiQ")) document.getElementById("aiQ").focus();
    } catch (e) {}
    /* owner-only log button: the server refuses aiLogs to everyone else */
    rpc("aiLogs", [tok()]).then(function (j) {
      var b = document.getElementById("aiLogsBtn");
      if (b && j && j.ok) b.style.display = "inline-block";
    }).catch(function () {});
  }

  function injectTab() {
    var tabs = document.getElementById("tabs");
    if (!tabs) return;
    if (document.getElementById("aiTab")) return;
    var b = document.createElement("button");
    b.id = "aiTab";
    b.textContent = "🤖 Ask AI";
    b.style.order = "2";
    b.addEventListener("click", function (e) { e.stopPropagation(); e.preventDefault(); open(); }, true);
    tabs.appendChild(b);
  }

  function boot() {
    injectTab();
    try {
      var mo = new MutationObserver(function () { injectTab(); });
      var tabs = document.getElementById("tabs");
      if (tabs) mo.observe(tabs, { childList: true });
      var bodyMo = new MutationObserver(function () { if (!document.getElementById("tabs")) return; injectTab(); });
      bodyMo.observe(document.body, { childList: true, subtree: false });
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  var iv = setInterval(function () { injectTab(); if (document.getElementById("aiTab")) clearInterval(iv); }, 1200);
})();
