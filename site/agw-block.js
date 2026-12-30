/* ===== b222: Agent wise month table (ledger sales, 2026 months) =====
   Vikas ka spec: AGENT | Jan-2026..Dec-2026 | TOTAL | L3M AVG | L6M AVG | AVG SINCE DOJ.
   Source: Sales Report ledger (raw sales rows). Pehle tenure tab ka cell use hota hai;
   agar us (agent, month) ki tenure row nahi hai to ledger se roster naam-match karke sale
   us agent ke under jaati hai (build222e). Roster me na mile to "Unmapped" row me.
   AVG SINCE DOJ = pehle data wale month se Dec-2026 tak ka average (roster me DOJ nahi hai). */
(function(){
 var AGW={busy:0,fetched:0};
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
 var M12=["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"];
 var ML=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 var MN={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
 function mkey(lab){
  var s=String(lab||'').trim(),m=s.match(/^(\d{4})-(\d{1,2})/);
  if(m){var i=+m[2];if(i>=1&&i<=12)return m[1]+'-'+('0'+i).slice(-2)}
  m=s.match(/^([A-Za-z]{3})[a-z]*[\s\-]+(\d{4})$/);
  if(!m)return null;
  var mi=MN[m[1].toLowerCase()];if(mi===undefined)return null;
  return m[2]+'-'+('0'+(mi+1)).slice(-2);
 }
 function norm(x){return String(x||'').trim().toLowerCase().replace(/\s+/g,' ').replace(/[^a-z ]/g,'')}
 function g(){var s=document.getElementById('s3');return s?s.querySelector('.g'):null}
 function ensure(){
  var host=g();if(!host)return;
  if(AGW.busy)return;
  if(window.__agwTW&&window.__agwLED){build(host);return}
  AGW.busy=1;
  var done=function(){AGW.busy=0;var h=g();if(h&&window.__agwTW&&window.__agwLED)build(h)};
  try{
   GSR().withSuccessHandler(function(v){
    window.__agwTW=v||{rows:[],roster:[]};
    if(typeof window.ledgerGet==='function'){
     try{window.ledgerGet(function(d){window.__agwLED=d||[];done()},600000);return}catch(e){}
    }
    window.__agwLED=[];done();
   }).withFailureHandler(function(){AGW.busy=0}).getTenureWise();
  }catch(e){AGW.busy=0}
 }
 function build(host){
  var old=document.getElementById('agwm');if(old)old.remove();
  var TW=window.__agwTW||{rows:[],roster:[]},LED=window.__agwLED||[];
  var ros={};
  (TW.roster||[]).forEach(function(r){var k=norm(r[0]);if(k&&!ros[k])ros[k]=String(r[0]).trim()});
  var cell={},has={},led={},names={};
  (TW.rows||[]).forEach(function(r){
   var m=String(r[0]);if(m.indexOf('2026-')!==0)return;
   var k=norm(r[2]);if(!k)return;
   var key=k+'|'+m;cell[key]=(cell[key]||0)+(Number(r[6])||0);has[key]=1;
   if(!names[k])names[k]=String(r[2]).trim();
  });
  for(var i=0;i<LED.length;i++){
   var r=LED[i];var m2=mkey(r[1]);
   if(!m2||m2.indexOf('2026-')!==0)continue;
   var nm=String(r[3]||'').replace(/\s+/g,' ').trim();if(!nm)continue;
   var k2=norm(nm);if(!k2)continue;
   var key2=k2+'|'+m2;led[key2]=(led[key2]||0)+1;
   if(!names[k2])names[k2]=nm;
  }
  /* Vikas 15:49: Neha Pillay ab QA hai, TL nahi - par uski historical sale agent ki hai,
     isliye uska apna agent row (centre Pune). Headcount rule unchanged. */
  var XA={'neha pillay':{name:'Neha Pillay',tag:'QA'},'akash pachare':{name:'Akash Pachare'},'amaan shaikh':{name:'Amaan Shaikh'}};
  var tls={};
  (TW.roster||[]).forEach(function(r){var t=norm(r[4]);if(t&&t!=='inactive')tls[t]=String(r[4]).trim()});
  var keys={};
  Object.keys(has).forEach(function(x){keys[x.split('|')[0]]=1});
  Object.keys(led).forEach(function(x){keys[x.split('|')[0]]=1});
  var rows=[],tlRows=[],un={o:{},tot:0,n:0},unNames=[];
  Object.keys(keys).forEach(function(k){
   var o={},tot=0;
   M12.forEach(function(m){var key=k+'|'+m;var lc=led[key]||0;if(has[key]||lc>0){o[m]=lc;tot+=lc}});
   if(ros[k]){rows.push({k:k,name:ros[k],o:o,tot:tot});return}
   if(XA[k]){rows.push({k:k,name:XA[k].name,o:o,tot:tot,tag:XA[k].tag});return}
   if(tls[k]){rows.push({k:k,name:tls[k],o:o,tot:tot,tl:1});return}
   M12.forEach(function(m){if(o[m]!==undefined)un.o[m]=(un.o[m]||0)+o[m]});
   un.tot+=tot;un.n++;unNames.push(names[k]||k);
  });
  function finish(r){
   var l3=0,l6=0,first=null,n=0;
   ["2026-10","2026-11","2026-12"].forEach(function(m){l3+=r.o[m]||0});
   ["2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"].forEach(function(m){l6+=r.o[m]||0});
   M12.forEach(function(m){if(r.o[m]!==undefined&&first===null)first=m});
   for(var i=M12.indexOf(first);i>=0&&i<M12.length;i++)n++;
   r.l3=l3/3;r.l6=l6/6;r.since=n?r.tot/n:0;
   return r;
  }
  rows.forEach(finish);
  rows.sort(function(a,b){return b.tot-a.tot});
  var tlCount=rows.filter(function(r){return r.tl}).length;
  var h='<div class="cd s12" id="agwm"><h3>Agent wise month table</h3>'
   +'<input id="agwq" type="search" placeholder="Agent search" style="margin:6px 0 10px;padding:8px 10px;border:1px solid #cfd6e6;border-radius:8px;min-width:240px">'
   +'<div class="wrap" style="max-height:560px;overflow:auto"><table data-nogt><thead><tr><th style="position:sticky;left:0;top:0;background:#1f3864;color:#fff;z-index:2">AGENT</th>'
   +ML.map(function(x){return '<th style="position:sticky;top:0;background:#1f3864;color:#fff">'+x.toUpperCase()+'-2026</th>'}).join('')
   +'<th style="position:sticky;top:0;background:#1f3864;color:#fff">TOTAL</th><th style="position:sticky;top:0;background:#1f3864;color:#fff">L3M AVG<br><small>(Oct-Dec)</small></th><th style="position:sticky;top:0;background:#1f3864;color:#fff">L6M AVG<br><small>(Jul-Dec)</small></th><th style="position:sticky;top:0;background:#1f3864;color:#fff">AVG SINCE DOJ</th></tr></thead><tbody>';
  function cells(r,extra){
   var s='';
   M12.forEach(function(m){
    var v=r.o[m];
    if(v===undefined){s+='<td style="color:#94a3b8">N/A</td>';return}
    s+='<td'+(v===0?' style="background:#fef2f2;color:#b91c1c;font-weight:600"':(extra?' style="'+extra+'"':''))+'>'+v+'</td>';
   });
   return s;
  }
  rows.forEach(function(r){
   var tg=r.tl?'TL':(r.tag||'');
   h+='<tr data-ag="'+esc(r.k)+'"><td style="position:sticky;left:0;background:var(--card)">'+esc(r.name)
    +(tg?' <span style="background:#e0e7ff;color:#3730a3;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:700">'+tg+'</span>':'')+'</td>'
    +cells(r)+'<td><b>'+r.tot+'</b></td><td>'+r.l3.toFixed(2)+'</td><td>'+r.l6.toFixed(2)+'</td><td>'+r.since.toFixed(2)+'</td></tr>';
  });
  if(un.n){
   var ur={o:un.o,tot:un.tot};finish(ur);
   h+='<tr data-ag="unmapped"><td style="position:sticky;left:0;background:var(--card);color:#b45309;font-weight:600">Unmapped (naam kisi list me nahi) · '+un.n+'</td>'
    +cells(ur,'background:#fffbeb;color:#b45309;font-weight:600')+'<td><b>'+ur.tot+'</b></td><td>'+ur.l3.toFixed(2)+'</td><td>'+ur.l6.toFixed(2)+'</td><td>'+ur.since.toFixed(2)+'</td></tr>';
  }
  h+='</tbody></table></div><p class="note">Source: Sales Report ledger. Cell = us agent ki us month ki sale; tenure tab ki row na ho to roster naam-match se lagti hai. N/A = us month koi data nahi; 0 = row hai par sale zero (laal). AVG SINCE DOJ = pehle data wale month se Dec-2026 tak ka average (roster me joining date nahi hai). TL tag wale naam team leaders hain - unki sale totals me hai par headcount me nahi; QA tag Neha Pillay (ab QA, pehle agent) ki purani agent sale hai.</p></div>';
  host.insertAdjacentHTML('afterbegin',h);
  var q=document.getElementById('agwq');
  if(q)q.oninput=function(){var v=String(this.value||'').toLowerCase();document.querySelectorAll('#agwm tbody tr').forEach(function(tr){tr.style.display=(tr.getAttribute('data-ag')||'').indexOf(v)>=0?'':'none'})};
 }
 document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('button'):null;if(!b)return;
  if(b.textContent.trim()!=='Agent Wise')return;
  setTimeout(ensure,400);setTimeout(ensure,1600);setTimeout(ensure,4000);
 },true);
 window.__agwEnsure=ensure;
 window.__agwBuild=function(){var h=g();if(h)build(h)};
})();

/* ===== b223: last page yaad rakho (reload ke baad wahi page) =====
   Vikas 16:05: reload par page Overview par chala jata tha. Ab active tab localStorage me
   rehta hai aur load ke baad wahi tab khulta hai. Overview default hai. */
(function(){
 var KEY='hubLastTab';
 function save(n){try{localStorage.setItem(KEY,n)}catch(e){}}
 document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('.tabs button'):null;
  if(!b)return;var t=b.textContent.trim();if(t)save(t);
 },true);
 function onTab(b){return /(^|\s)(on|active)(\s|$)/.test(b.className)||b.getAttribute('aria-selected')==='true'}
 function restore(){
  var want=null;try{want=localStorage.getItem(KEY)}catch(e){}
  if(!want||want==='Overview')return;
  var btns=[].slice.call(document.querySelectorAll('.tabs button'));
  var b=null;for(var i=0;i<btns.length;i++){if(btns[i].textContent.trim()===want){b=btns[i];break}}
  if(b&&!onTab(b)){try{b.click()}catch(e){}}
 }
 [600,1500,3000,6000,10000].forEach(function(ms){setTimeout(restore,ms)});
})();
