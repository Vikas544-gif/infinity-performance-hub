/* b232: 360 Report / Estimate & Gaps - month-wise "Sheet link" box.
   Har month ka link Google Sheet ke "Hub Settings" tab me key sheet360:YYYY-MM ke saath jata hai. */
(function(){
 var API='https://infinity-performance-hub-data.pages.dev/api/rpc';
 function tok(){try{return sessionStorage.getItem('ap.tok')||''}catch(e){return ''}}
 function rpc(fn,args){return fetch(API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fn:fn,args:args})}).then(function(r){return r.json()})}
 var MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 /* build 312: the list used to run to December of the current year, so the box opened on Dec-2027
    with an empty link. It now stops at the current month (IST). */
 /* build 312p: the list ended on the wall-clock month, so on 1 Jan it opened on Jan-2027 while
    the data (and the app) were still on Dec-2026. The list now ends on the app's data month
    (window.__hubMonth, set by the dashboard payload) and only falls back to the clock when that
    is unknown. */
 function dataMonth(){
  try{var m=String(window.__hubMonth||"");if(/^\d{4}-\d{2}$/.test(m))return m}catch(e){}
  return "";
 }
 function monthsUpTo(endKey){
  var out=[],ey=+String(endKey).slice(0,4),em=+String(endKey).slice(5,7);
  if(!ey||!em)return out;
  for(var y=2026;y<=ey;y++)for(var m=1;m<=12;m++){if(y>ey||(y===ey&&m>em))break;out.push(y+'-'+('0'+m).slice(-2));}
  return out;
 }
 var ist=new Date(Date.now()+19800000);
 var clockKey=ist.getUTCFullYear()+'-'+('0'+(ist.getUTCMonth()+1)).slice(-2);
 var endKey=dataMonth()||clockKey;
 var months=monthsUpTo(endKey);
 if(!months.length)months.push(clockKey);
 var curKey=endKey;
 function label(k){var p=k.split('-');return MN[+p[1]-1]+'-'+p[0]}
 function box(){
  if(document.getElementById('hubset'))return;
  var host=document.getElementById('mcc');if(!host)return;
  /* build 312p: the app sets window.__hubMonth once the dashboard payload lands, which is after
     this script runs - so the list is rebuilt here, at the moment the box is drawn. */
  var dm=dataMonth();
  if(dm){var m2=monthsUpTo(dm);if(m2.length){months=m2;curKey=dm}}
  var d=document.createElement('div');d.id='hubset';
  d.style.cssText='margin:10px 0 14px;padding:12px 14px;border:1px solid #d9d3e8;border-radius:12px;background:#fbf9ff';
  d.innerHTML='<div style="font-weight:700;margin-bottom:6px">Report sheet link (month-wise 360 data)</div>'
   +'<div style="font-size:12px;color:#6b6480;margin-bottom:8px">Jis month ka link paste karo, us month ka 360 data usi sheet se aayega. Sheet me Lead Last Activity / Calling Report / Funnel Management / Activity Dump tabs hone chahiye. 360 Report aur Estimate &amp; Gaps dono yahi link use karte hain.</div>'
   +'<select id="hubsetMon" style="padding:8px 10px;border:1px solid #cfd6e6;border-radius:8px;margin-right:8px">'+months.map(function(k){return '<option value="'+k+'">'+label(k)+'</option>'}).join('')+'</select>'
   +'<input id="hubsetUrl" type="url" placeholder="https://docs.google.com/spreadsheets/d/..." style="width:55%;min-width:260px;padding:8px 10px;border:1px solid #cfd6e6;border-radius:8px">'
   +' <button id="hubsetSave" style="padding:8px 16px;border:0;border-radius:8px;background:#6d28d9;color:#fff;font-weight:600;cursor:pointer">Save link</button>'
   +' <span id="hubsetMsg" style="margin-left:10px;font-size:12px"></span>';
  host.insertBefore(d,host.firstChild);
  try{window.__hubsetPicked=0}catch(e){}
  var _picked=0;
  var sel=document.getElementById('hubsetMon'),inp=document.getElementById('hubsetUrl'),msg=document.getElementById('hubsetMsg');
  sel.value=curKey;
  function load(tries){
   tries=tries||0;msg.textContent='';
   var t=tok();
   if(!t&&tries<6){setTimeout(function(){load(tries+1)},1200);return}
   rpc('settingsGet',[t]).then(function(j){
    var v=(j&&j.v&&j.v.settings)||{};
    /* build 312: open on the newest month that has its own link, so the box shows a real link
       instead of the current month with an empty field. */
    if(!_picked){
     _picked=1;window.__hubsetPicked=1;
     var own=Object.keys(v).filter(function(k){return k.indexOf('sheet360:')===0&&v[k]}).sort();
     if(own.length&&!v['sheet360:'+sel.value]){sel.value=own[own.length-1].slice(9)}
     else if(!own.length&&dataMonth()){sel.value=dataMonth()}
    }
    var val=v['sheet360:'+sel.value]||v['sheet360']||'';
    if(val)inp.value=val;
    if(val&&!v['sheet360:'+sel.value])msg.textContent='(is month ka apna link nahi hai - purana single link dikh raha hai. Save karne par is month ke naam par jud jayega)';
    else if(val)msg.textContent='';
   }).catch(function(){if(tries<6)setTimeout(function(){load(tries+1)},1500)});
  }
  sel.onchange=load;load();
  document.getElementById('hubsetSave').onclick=function(){
   var u=inp.value.trim();
   if(!/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(u)&&!/^[A-Za-z0-9_-]{30,}$/.test(u)){msg.textContent='Ye Google Sheet ka link nahi lagta.';msg.style.color='#b91c1c';return}
   msg.textContent='Saving...';msg.style.color='#6b6480';
   rpc('settingsSet',[tok(),{key:'sheet360:'+sel.value,value:u}]).then(function(j){
    if(j&&j.ok){msg.textContent='Saved for '+label(sel.value)+'.';msg.style.color='#15803d'}
    else{msg.textContent=(j&&j.error)||'Save nahi hua.';msg.style.color='#b91c1c'}
   }).catch(function(e){msg.textContent='Save nahi hua: '+e;msg.style.color='#b91c1c'});
  };
 }
 var iv=setInterval(function(){box();if(document.getElementById('hubset'))clearInterval(iv)},1500);
 try{var mo=new MutationObserver(function(){if(!document.getElementById('hubset'))box()});mo.observe(document.body,{childList:true,subtree:true})}catch(e){}
 document.addEventListener('click',function(){setTimeout(box,600)},true);
})();

/* build 261: sheet-cache bar.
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
    if (isNaN(d.getTime())) return '';
    var t = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    /* build 312c: only the clock time was shown, so an old read after midnight looked like a
       time in the future ("pre-warmed 10:04 am" at 12:50 am). Anything not from today carries its day. */
    var ist = new Date(Date.now() + 19800000), dd = new Date(d.getTime() + 19800000);
    var same = ist.getUTCFullYear() === dd.getUTCFullYear() && ist.getUTCMonth() === dd.getUTCMonth() && ist.getUTCDate() === dd.getUTCDate();
    if (same) return t;
    var y = new Date(ist.getTime() - 86400000);
    var yest = y.getUTCFullYear() === dd.getUTCFullYear() && y.getUTCMonth() === dd.getUTCMonth() && y.getUTCDate() === dd.getUTCDate();
    return (yest ? 'yesterday ' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ') + t;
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
      /* build 277b: pages with no cached read (Agent Growth Tracker) used to sit on "reading…"
         forever. Fall back to the page's own "Sheet last read" line, then to the moment this
         page loaded and read the sheets. */
      if (!when) { try { var m = document.body.innerText.match(/Sheet last read:\s*([^\n\u00b7]+)/); if (m) when = m[1].trim(); } catch (e) {} }
      if (!when) { try { when = new Date(performance.timeOrigin || Date.now()).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); } catch (e) {} }
      var warm = info.warmAt ? hhmm(info.warmAt) : '';
      /* build 312d: month rollover label. When the page is showing an older month because the new
         month's files are not uploaded yet, say so in one short line instead of leaving people to
         wonder why the numbers do not move. */
      var mLabel = '';
      try {
        var mm = window.__hubMonth || '';
        var istM = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(mm) && mm !== istM) {
          var MNm = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
          var nm = MNm[Number(mm.slice(5, 7)) - 1] + ' ' + mm.slice(0, 4);
          var nowNm = MNm[Number(istM.slice(5, 7)) - 1] + ' ' + istM.slice(0, 4);
          mLabel = ' · ' + nm + ' data · ' + nowNm + ' files abhi upload nahi hui';
        }
      } catch (e) {}
      txt.textContent = (when ? ('Sheet data read ' + when + ' · Prospect live') : 'Sheet data: reading…')
        + mLabel
        + (warm ? (' · pre-warmed ' + warm) : '')
;
      if (info.owner) btn.style.display = 'inline-block';
    }).catch(function () { txt.textContent = 'Sheet data: —'; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  /* build 262: the bar used to wait a full minute after a sign-in (the page does not reload
     on login), so it looked missing. Watch the token every 3 s and paint the moment it appears;
     the network call still runs at most once a minute. */
  var lastTok = tok(), tick = 0;
  setInterval(function () {
    var t = tok();
    tick++;
    if (t !== lastTok) { lastTok = t; paint(); return; }
    if (tick % 20 === 0) paint();
  }, 3000);
})();

/* build 264: owner-only "Show" in the Access Control panel. The worker decrypts the stored
   password (pwenc:v1) and only answers the owner; everyone else gets a refusal. */
(function () {
  var API = 'https://infinity-performance-hub-data.pages.dev/api/rpc';
  function tok() { try { return sessionStorage.getItem('ap.tok') || ''; } catch (e) { return ''; } }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-pwmail]') : null;
    if (!b) return;
    ev.preventDefault();
    var mail = b.getAttribute('data-pwmail') || '';
    var box = b.nextElementSibling;
    if (b.getAttribute('data-shown') === '1') {
      if (box) box.textContent = '';
      b.textContent = 'Show'; b.removeAttribute('data-shown');
      return;
    }
    b.textContent = '…';
    fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fn: 'pwShow', args: [tok(), { email: mail }] }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.ok && j.v && j.v.password) {
          if (box) box.textContent = j.v.password;
          b.textContent = 'Hide'; b.setAttribute('data-shown', '1');
        } else {
          if (box) box.textContent = (j && j.v && j.v.note) || (j && j.error) || 'No stored password - set a new one.';
          b.textContent = 'Show';
        }
      })
      .catch(function () { b.textContent = 'Show'; if (box) box.textContent = 'Could not read it.'; });
  });
})();
