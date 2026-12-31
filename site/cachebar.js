/* build 260: sheet-cache bar.
   Shows when the sheet data on screen was actually read, and gives the owner a manual
   refresh that drops the worker's range cache and re-reads from Google. */
(function () {
  var API = 'https://infinity-performance-hub-data.pages.dev/api/rpc';
  function tok() { try { return sessionStorage.getItem('ap.tok') || ''; } catch (e) { return ''; } }
  function rpc(fn, args) {
    return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fn: fn, args: args || [] }) }).then(function (r) { return r.json(); });
  }
  function hhmm(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  var bar = null, btn = null, txt = null, info = null, busy = false;
  function build() {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'cachebar';
    bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99998;display:flex;align-items:center;gap:10px;' +
      'background:#1f1b2e;color:#efeaff;border:1px solid #4b3f78;border-radius:10px;padding:7px 11px;' +
      'font:600 12px/1.2 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35)';
    txt = document.createElement('span');
    txt.textContent = 'Sheet data: …';
    bar.appendChild(txt);
    btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Refresh data';
    btn.style.cssText = 'display:none;background:#7c3aed;color:#fff;border:0;border-radius:8px;padding:5px 10px;font:700 12px system-ui,sans-serif;cursor:pointer';
    btn.onclick = function () {
      if (busy) return;
      busy = true; btn.disabled = true; btn.textContent = 'Refreshing…';
      rpc('cacheClear', [tok()]).then(function (j) {
        if (!j || !j.ok) { btn.textContent = 'Refresh failed'; btn.disabled = false; busy = false; setTimeout(paint, 2500); return; }
        location.reload();
      }).catch(function () { btn.textContent = 'Refresh failed'; btn.disabled = false; busy = false; });
    };
    bar.appendChild(btn);
    document.body.appendChild(bar);
  }
  function paint() {
    var t = tok();
    if (!t) { if (bar) bar.style.display = 'none'; return; }
    build();
    bar.style.display = 'flex';
    rpc('cacheInfo', [t]).then(function (j) {
      if (!j || !j.ok) { txt.textContent = 'Sheet data: —'; return; }
      info = j.v || {};
      var when = hhmm(info.oldest);
      if (!when) { try { var m = document.body.innerText.match(/Sheet last read:\s*([^\n\u00b7]+)/); if (m) when = m[1].trim(); } catch (e) {} }
      /* build 275b: pages without a "Sheet last read" line (Agent Growth Tracker) still get a
         real time - the moment this page loaded and read the sheets - instead of "reading…". */
      if (!when) { try { var t0 = performance.timeOrigin || Date.now(); when = new Date(t0).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); } catch (e) {} }
      txt.textContent = (when ? ('Sheet data read ' + when + ' · Prospect live') : 'Sheet data: reading…');
      if (info.owner) btn.style.display = 'inline-block';
    }).catch(function () { txt.textContent = 'Sheet data: —'; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  setInterval(paint, 60000);
})();
