/* build 312w (1 Jan 16:05): page-wise payload reuse + background prefetch.
   Why: every page open waited on the data worker again even when the same payload had
   been read a few seconds earlier (360 fetched getMccData twice, Sales fetched
   getLedgerAggregates twice, AGT asked getAgentFunnel "all" twice, and the 360/AGT
   __peek calls re-downloaded the whole 2.3 MB copy). The sheet read TTLs on the worker
   are 12 min or longer, so a 5 min client copy is never older than what the worker
   itself would have answered.

   Numbers do not change: this only returns the exact text the worker already sent,
   sooner. Nothing is rewritten, no payload is trimmed, and the live pages (Prospect,
   which polls every 5 s) are never touched.

   Rules kept: no "Loading..." text, no 0 placeholder - this file never renders. */
(function () {
  try {
    if (window.__hubfast || !window.fetch) return;
    window.__hubfast = 1;

    /* reads whose answer is a sheet/data payload. Writes and live pages are never cached. */
    var READ = {
      getDashboardData: 1, getDashboardTargets: 1, getAttDcData: 1, getMccData: 1,
      getAgentFunnel: 1, getLeadData: 1, getLeadSales: 1, getLeadOverview: 1,
      getSalesReportData: 1, getSalesLedger: 1, getLedgerAggregates: 1,
      getLedgerAgentAggregates: 1, getTenureWise: 1, getLeadConfig: 1, getRunRateConfig: 1
    };
    /* Prospect is live (5 s) and the small settings/health calls stay exact. */
    var LIVE = { getProspectData: 1, getProspectAll: 1, getProspectConfig: 1 };
    var TTL_OK = 300000;   /* 5 min: inside every worker TTL */
    var TTL_ERR = 30000;   /* a failed read is not retried in a tight loop */
    var HEAVY = { getMccData: 1, getLedgerAggregates: 1, getSalesLedger: 1, getLeadData: 1, getLeadSales: 1, getAttDcData: 1 };

    var MEMO = {};
    var of = window.fetch;
    var PF_KEY = 'hubpf1';

    function mk(txt, status) {
      return new Response(txt, { status: status || 200, headers: { 'content-type': 'application/json' } });
    }
    /* arg 0 is the session token: it is not part of the key. __peek IS part of the key and
       is never cached: the worker answers a __peek with the snapshot summary (getMccData
       comes back as a 12 KB summary with no leads), so reusing that text for the real call
       would leave the 360 / Estimate & Gaps pages with no rows at all. */
    function rest(args) { return Array.isArray(args) ? args.slice(1) : []; }
    function hasPeek(a) {
      for (var i = 0; i < a.length; i++) {
        var x = a[i];
        if (x && typeof x === 'object' && !Array.isArray(x) && x.__peek) return true;
      }
      return false;
    }
    function keyOf(fn, r) { return fn + '|' + JSON.stringify(r); }
    function tok() { try { return sessionStorage.getItem('ap.tok') || ''; } catch (e) { return ''; } }

    /* ---------- page names, for the page-wise prefetch ---------- */
    function pageName() {
      try {
        var b = document.querySelector('#tabs button.on') || document.querySelector('#tabs button.onx');
        if (b) return b.textContent.trim();
        var on = [].slice.call(document.querySelectorAll('#tabs button')).filter(function (x) { return x.className.indexOf('on') >= 0; });
        if (on.length) return on[on.length - 1].textContent.trim();
      } catch (e) {}
      return '';
    }
    var REC = {};
    try { REC = JSON.parse(localStorage.getItem(PF_KEY) || '{}') || {}; } catch (e) { REC = {}; }
    var recTimer = 0;
    function record(fn, r) {
      try {
        if (!READ[fn]) return;
        var pg = pageName();
        if (!pg) return;
        var list = REC[pg] || (REC[pg] = []);
        var k = keyOf(fn, r);
        for (var i = 0; i < list.length; i++) if (keyOf(list[i].fn, list[i].args) === k) return;
        if (list.length > 16) list.shift();
        list.push({ fn: fn, args: r });
        if (!recTimer) recTimer = setTimeout(function () {
          recTimer = 0;
          try { localStorage.setItem(PF_KEY, JSON.stringify(REC)); } catch (e) {}
        }, 1500);
      } catch (e) {}
    }

    /* ---------- the memo in front of the data worker ---------- */
    window.fetch = function (u, o) {
      var url = (typeof u === 'string') ? u : ((u && u.url) || '');
      if (url.indexOf('/api/rpc') < 0 || !o || String(o.method || 'GET').toUpperCase() !== 'POST') {
        return of.apply(this, arguments);
      }
      var fn = '', r = null, body = String(o.body || '');
      try {
        var b = JSON.parse(body);
        fn = String(b.fn || '');
        r = rest(b.args);
      } catch (e) { return of.apply(this, arguments); }
      if (!READ[fn] || LIVE[fn] || hasPeek(r)) return of.apply(this, arguments);

      var k = keyOf(fn, r), now = Date.now(), e = MEMO[k];
      if (e && e.txt != null && now - e.t < (e.ok ? TTL_OK : TTL_ERR)) {
        try { window.__hubfastHits = (window.__hubfastHits || 0) + 1; } catch (x) {}
        return Promise.resolve(mk(e.txt, e.status));
      }
      record(fn, r);
      var p = of.apply(this, arguments).then(function (resp) {
        return resp.text().then(function (t) {
          var ok = true;
          try { var j = JSON.parse(t); ok = !!(j && j.ok !== false); } catch (x) {}
          MEMO[k] = { t: Date.now(), txt: t, ok: ok, status: resp.status };
          return mk(t, resp.status);
        }, function () { return mk('', resp.status); });
      });
      return p;
    };

    /* ---------- page-wise prefetch: the pages this login actually opens ---------- */
    function prefetch() {
      try {
        if (navigator.connection && navigator.connection.saveData) return;
        var t = tok();
        if (!t) return;
        var cur = pageName();
        var seen = {}, jobs = [];
        var pages = Object.keys(REC);
        pages.forEach(function (pg) {
          if (pg === cur) return;
          (REC[pg] || []).forEach(function (j) {
            if (!j || !READ[j.fn] || LIVE[j.fn] || hasPeek(j.args || [])) return;
            var k = keyOf(j.fn, j.args);
            if (seen[k]) return;
            seen[k] = 1;
            jobs.push(j);
          });
        });
        if (!jobs.length) return;
        jobs = jobs.slice(0, 8);
        /* small payloads first, the 2.3 MB 360 copy last */
        jobs.sort(function (a, b) { return (HEAVY[a.fn] ? 1 : 0) - (HEAVY[b.fn] ? 1 : 0); });
        var i = 0;
        var step = function () {
          if (i >= jobs.length) return;
          var j = jobs[i++];
          var tt = tok();
          if (!tt) return;
          try {
            window.fetch('https://infinity-performance-hub-data.pages.dev/api/rpc?pf=' + Date.now().toString(36), {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ fn: j.fn, args: [tt].concat(j.args || []) })
            }).catch(function () {});
          } catch (e) {}
          setTimeout(step, 900);
        };
        setTimeout(step, 400);
      } catch (e) {}
    }
    /* 12 s: the landing page must never queue behind the prefetch burst */
    if (document.readyState === 'complete') setTimeout(prefetch, 12000);
    else window.addEventListener('load', function () { setTimeout(prefetch, 12000); });
  } catch (e) {}
})();
