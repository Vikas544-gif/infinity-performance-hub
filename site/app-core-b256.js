/* build 305 (31 Dec 17:42): grey shimmer placeholders. No page prints 0, "..." or "reading..." while it
   waits. CSS + a helper only - build 304 also rewrote #welcome and that stopped the page builder, so
   nothing here touches the app's own nodes. */
(function(){try{
 var CSS='@keyframes hubsk{0%{background-position:100% 0}100%{background-position:0 0}}'+
  '.hubsk{display:inline-block;height:1.05em;min-width:44px;border-radius:7px;vertical-align:middle;'+
  'background:linear-gradient(90deg,rgba(140,140,160,.16) 25%,rgba(140,140,160,.30) 37%,rgba(140,140,160,.16) 63%);'+
  'background-size:400% 100%;animation:hubsk 1.25s ease-in-out infinite}'+
  '.hubsk.w30{width:30%}.hubsk.w50{width:50%}.hubsk.w70{width:70%}.hubsk.tall{height:2.1em;min-width:120px}'+
  /* the welcome card: the two lines of text become grey shapes, the button stays usable */
  '#welcome h2,#welcome>p{display:none}'+
  '#welcome::before{content:"";display:block;height:96px;border-radius:12px;margin:0 0 10px;'+
  'background:linear-gradient(90deg,rgba(140,140,160,.16) 25%,rgba(140,140,160,.30) 37%,rgba(140,140,160,.16) 63%);'+
  'background-size:400% 100%;animation:hubsk 1.25s ease-in-out infinite}'+
  '#welcome::after{content:"";display:block;height:44px;width:60%;border-radius:12px;margin:0 0 10px;'+
  'background:linear-gradient(90deg,rgba(140,140,160,.16) 25%,rgba(140,140,160,.30) 37%,rgba(140,140,160,.16) 63%);'+
  'background-size:400% 100%;animation:hubsk 1.25s ease-in-out infinite}'+
  /* build 307: every page container that is still empty shows the same shimmer. CSS only - nothing is
     added to the DOM, so the app replaces the empty box with its own content as usual. */
  'section.mn .cd:empty::after,section.mn .mbx:empty::after,section.mn .kps:empty::after,'+
  'section.mn .kpi:empty::after,section.mn .card:empty::after,section.mn .tbl:empty::after,'+
  'section.mn .etable:empty::after,section.mn .gwrap:empty::after,section.mn .ch:empty::after{'+
  'content:"";display:block;height:76px;border-radius:10px;margin:2px 0;'+
  'background:linear-gradient(90deg,rgba(140,140,160,.16) 25%,rgba(140,140,160,.30) 37%,rgba(140,140,160,.16) 63%);'+
  'background-size:400% 100%;animation:hubsk 1.25s ease-in-out infinite}';
 var st=document.createElement('style');st.id='hubskCSS';st.textContent=CSS;
 (document.head||document.documentElement).appendChild(st);
 window.__hubsk=function(cls){return '<span class="hubsk '+(cls||'')+'"></span>'};
}catch(e){}})();
/* build 300 (31 Dec 14:22): one page load asked the worker for the same payload several times
   (Estimate & Gaps fetched getAgentFunnel three times, Sales Report fetched the DC sheet and the
   ledger aggregates twice each). Every repeat is another wait on the same data. Identical read
   calls within 3 s now share one request; writes are never touched. */
(function(){try{
 if(window.__hubDedup||!window.fetch)return;window.__hubDedup=1;
 var of=window.fetch;
 var RD={getMe:1,getDashboardData:1,getSalesLedger:1,getSalesReportData:1,getLedgerAggregates:1,getLedgerAgentAggregates:1,getAttDcData:1,getLeadData:1,getLeadSales:1,getLeadOverview:1,getAgentFunnel:1,getProspectData:1,getProspectAll:1,getMccData:1,getTenureWise:1,settingsGet:1,getHealthCheck:1,getRunRateConfig:1,getProspectConfig:1,getLeadConfig:1};
 var mem={};
 function mk(t){return new Response(t,{status:200,headers:{"content-type":"application/json"}})}
 window.fetch=function(u,o){
  var self=this,args=arguments;
  try{
   var url=(typeof u==="string")?u:((u&&u.url)||"");
   if(url.indexOf("/api/rpc")<0||!o||String(o.method||"GET").toUpperCase()!=="POST")return of.apply(self,args);
   var b=JSON.parse(o.body||"{}"),fn=String(b.fn||"");
   if(!RD[fn])return of.apply(self,args);
   var k=fn+"|"+JSON.stringify((b.args||[]).slice(1)),now=Date.now(),e=mem[k];
   if(e&&now-e.t<10000&&e.txt!=null)return Promise.resolve(mk(e.txt));
   if(e&&e.p)return e.p.then(mk);
   var p=of.apply(self,args).then(function(r){return r.text().then(function(t){if(r.ok){mem[k]={t:Date.now(),txt:t,p:null}}else{delete mem[k]}return t})},function(err){delete mem[k];throw err});
   mem[k]={t:now,txt:null,p:p};
   return p.then(mk);
  }catch(e){return of.apply(self,args)}
 };
}catch(e){}})();
/* b207: dedupe identical RPC reads (same call fired twice / within 5s) */
(function(){
  var READ={getMe:1,getDashboardData:1,getDashboardTargets:1,getSalesLedger:1,getLeadData:1,getLeadSales:1,getLeadConfig:1,getProspectConfig:1,getProspectData:1,getTenureWise:1,getAgentFunnel:1,getLedgerAggregates:1,getRunRateConfig:1,getDrafts:1,getSummary:1};
  var orig=window.fetch,inflight={},cache={},TTL=5000;
  window.fetch=function(u,o){
    var url=String(u);
    if(url.indexOf('/api/rpc')<0)return orig.apply(this,arguments);
    var body=String((o&&o.body)||''),fn='';
    try{fn=(JSON.parse(body).fn)||''}catch(e){}
    if(!READ[fn])return orig.apply(this,arguments);
    var key=url.split('?')[0]+'|'+body,now=Date.now(),c=cache[key];
    if(c&&now-c.t<TTL){try{return Promise.resolve(c.r.clone())}catch(e){}}
    if(inflight[key])return inflight[key].then(function(r){try{return r.clone()}catch(e){return r}});
    var p=orig.apply(this,arguments).then(function(r){
      inflight[key]=null;
      try{if(r&&r.ok)cache[key]={t:Date.now(),r:r.clone()}}catch(e){}
      return r;
    },function(e){inflight[key]=null;throw e});
    inflight[key]=p;
    return p;
  };
})();

(function(){
var D=null,K=0,F=[],FS=[],AS=[],cur=7,CH={},mcp=null,busy=false,AG=null,TLC="",lastSource="",lastLoaded="",parseError="";
var SHEET_ID="1AL1oQ4J3j9kJqje7LvNkAcnhJHftOZVqEuNvR5-7phE",SRV="Google Sheets",RNG="Data!A1:AE1000";
var $=function(i){return document.getElementById(i)};
var MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
var CC={"malad":"#00FFFF","thane":"#ADFF2F","noida":"#1E90FF","pune":"#FF6347","np":"#D6DBDF","airoli":"#FFD700","navi mumbai":"#FFD700"};
var PAL=["#00FFFF","#ADFF2F","#FF6347","#FFD700","#1E90FF","#C084FC","#F472B6","#34D399"];
var TC=["0\u20133 Months","3\u20136 Months","6+ Months"];
var ccol=function(n){return CC[String(n||"").toLowerCase()]||null};
var r1=function(n){return Math.round(n*10)/10};
function rlab(t){var c=(t.cl||t.l).length,n=t.l.length,p=function(x){return x+(x===1?" row":" rows")};return c===n?p(n):c+" active \u00b7 "+p(n)}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function dot(n){return'<span class="dot" style="background:'+(ccol(n)||"#888")+'"></span>'}
function pdt(s){s=String(s||"").trim();if(!s||s==="-")return null;var m,y,mo,d;
 if(m=/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/.exec(s)){y=+m[3];mo=MON[m[2].toLowerCase()];d=+m[1]}
 else if(m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s)){y=+m[1];mo=+m[2]-1;d=+m[3]}
 else if(m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)){y=+m[3];mo=+m[2]-1;d=+m[1]}else return null;
 if(y<100)y+=2000;var dt=new Date(y,mo,d);return dt.getFullYear()===y&&dt.getMonth()===mo&&dt.getDate()===d?dt:null}
function monthEnd(i){var p=mm(i);return new Date(p[0],p[1]+1,0)}
function fdt(d){return d?("0"+d.getDate()).slice(-2)+"-"+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]+"-"+d.getFullYear():"-"}
function mm(i){var m=/^([A-Za-z]{3})-(\d{2,4})$/.exec(D.months[i]),y=+m[2];return[y<100?2000+y:y,MON[m[1].toLowerCase()]]}
function emp(a,i){if(a.dateConflict)return false;var p=mm(i),e=new Date(p[0],p[1]+1,0,23,59,59),s=new Date(p[0],p[1],1);return !((a.dof&&a.dof>e)||(a.exit&&a.exit<s))}
function ymd(a){if(!a.dof)return null;var base=D?monthEnd(K):new Date(),e=a.exit&&a.exit<base?a.exit:base;if(e<a.dof)return null;var y=e.getFullYear()-a.dof.getFullYear(),m=e.getMonth()-a.dof.getMonth(),d=e.getDate()-a.dof.getDate();
  if(d<0){m--;d+=new Date(e.getFullYear(),e.getMonth(),0).getDate()}if(m<0){y--;m+=12}return[y,m,d]}
function tenStr(a){var t=ymd(a);if(!t)return"-";function p(n,w){return n+" "+w+(n===1?"":"s")}return p(t[0],"Year")+" "+p(t[1],"Month")+" "+p(t[2],"Day")}
function tenCat(a){if(a.dateConflict)return "Check dates";var t=ymd(a);if(!t)return a.dof?"Not joined":(TC.indexOf(a.ten0)>=0?a.ten0:"Unknown tenure");var m=t[0]*12+t[1];return m<3?TC[0]:m<6?TC[1]:TC[2]}

function csvRows(txt){
 var sep=txt.split(/\r?\n/)[0].indexOf("\t")>=0?"\t":",",rows=[],row=[],v="",quote=false;
 for(var i=0;i<txt.length;i++){var c=txt[i];if(c==='"'){if(quote&&txt[i+1]==='"'){v+='"';i++}else quote=!quote}
 else if(!quote&&(c===sep||c==='\n'||c==='\r')){row.push(v.trim());v="";if(c!==sep){if(row.some(function(x){return x!==""}))rows.push(row);row=[];if(c==='\r'&&txt[i+1]==='\n')i++}}else v+=c}
 if(quote)throw Error("CSV contains an unclosed quoted value.");row.push(v.trim());if(row.some(function(x){return x!==""}))rows.push(row);return rows;
}
function parse(txt){try{
 var rows=csvRows(txt.replace(/^\uFEFF/,""));if(rows.length<2)throw Error("Header aur kam se kam ek agent row chahiye.");
 var H=rows[0],lo=H.map(function(s){return s.toLowerCase()});
 if(new Set(lo).size!==lo.length)throw Error("Duplicate headers hatao.");
 function ix(names){for(var i=0;i<names.length;i++){var j=lo.indexOf(names[i]);if(j>=0)return j}return -1}
 var iN=ix(["agent name","agent"]),iC=ix(["center name","center"]),iL=ix(["tl names","tl name","tl","team leader"]),iS=ix(["status"]),iT=ix(["target"]),iE=ix(["employee code","emp code"]),iD=ix(["dof","joining date","date of joining"]),iX=ix(["exit date"]),iU=ix(["tenure"]),iSD=ix(["sub_department","sub department","subdepartment"]),mi=[];
 H.forEach(function(h,i){var m=/^([A-Za-z]{3})-(\d{2,4})$/.exec(h);if(m&&MON[m[1].toLowerCase()]!==undefined)mi.push(i)});
 if(iN<0||!mi.length)throw Error("Agent Name aur Apr-26 jaise month headers chahiye.");
 function mv(i){var m=H[i].split("-"),y=+m[1];return (y<100?y+2000:y)*12+MON[m[0].toLowerCase()]}
 mi.sort(function(a,b){return mv(a)-mv(b)});if(new Set(mi.map(mv)).size!==mi.length)throw Error("Duplicate month columns found.");
 var ag=[],ids=new Set();
 rows.slice(1).forEach(function(c,r){if(c.length>H.length)throw Error("Row "+(r+2)+": too many columns. CSV values containing commas need quotes.");if(!c[iN])return;
 function val(i){return i<0?"":c[i]||""}function date(i){var x=val(i),d=pdt(x);if(x&&x!=="-"&&!d)throw Error("Row "+(r+2)+": check the date ("+H[i]+").");return d}
 function num(i){var x=val(i);if(x==="")return null;if(x==="-")return 0;var clean=x.replace(/,/g,"");if(!/^\d+(?:\.0+)?$/.test(clean)||!Number.isSafeInteger(+clean))throw Error("Row "+(r+2)+", "+H[i]+": enter a non-negative whole sales count.");return +clean}
 var a={row:r+2,name:val(iN),center:(function(c){return String(c||'').trim().toLowerCase()==='airoli'?'Navi Mumbai':c})(val(iC)),tl:val(iL),status:val(iS),code:val(iE),ten0:val(iU),dof:date(iD),exit:date(iX),target:iT<0?null:num(iT),dashes:mi.filter(function(i){return val(i)==="-"}).length,v:mi.map(num)};
 a.dateConflict=!!(a.dof&&a.exit&&a.exit<a.dof);a.isTL=iSD>=0&&/^\s*tl\s*$/i.test(val(iSD));if(a.isTL)return;
 var id=a.code?"code:"+a.code:"name:"+a.name+"|"+a.center;ids.add(id);ag.push(a);
 });if(!ag.length)throw Error("No agent rows found.");
 /* b204: TL kisi bhi page par agent count me na aaye - jis bande ka naam kisi team ke TL column me hai (ya Sub_Department=TL). Uski sale ledger se total me rahegi. */
 var _tlN={};ag.forEach(function(a){var t=String(a.tl||"").trim().toLowerCase();if(t)_tlN[t]=1});
 ag=ag.filter(function(a){return !_tlN[String(a.name||"").trim().toLowerCase()]});ag.forEach(function(a){mi.forEach(function(col,i){var m=H[col].split("-"),y=+m[1];if(y<100)y+=2000;var start=new Date(y,MON[m[0].toLowerCase()],1),end=new Date(y,MON[m[0].toLowerCase()]+1,0,23,59,59);if(!a.dateConflict&&a.v[i]===0&&((a.dof&&a.dof>end)||(a.exit&&a.exit<start)))a.v[i]=null})});parseError="";return{months:mi.map(function(i){return H[i]}),agents:ag};
 }catch(e){parseError=e.message;return null}}
function fill(id,vals,all){var s=$(id),o=s.value;s.innerHTML=(all?'<option value="">All</option>':'')+vals.map(function(v){return'<option>'+esc(v)+'</option>'}).join("");if(o&&vals.indexOf(o)>-1)s.value=o}
function uq(f){var o={};D.agents.forEach(function(a){var v=f(a);if(v)o[v]=1});return Object.keys(o).sort()}
function akey(a){return a.name+" ("+a.code+") · "+a.center+" · row "+a.row}
function setup(keep){
  fill("fc",uq(function(a){return a.center}),true);fill("ft",uq(function(a){return a.tl}).filter(function(x){return x!=="Inactive"}),true);
  fill("fn",TC.concat(["Unknown","Not joined"]),true);fill("fs",uq(function(a){return a.status}),true);
  var last=D.months.length-1;for(var i=D.months.length-1;i>=0;i--){if(D.agents.some(function(a){return a.v[i]>0})){last=i;break}}
  $("month").innerHTML=D.months.map(function(m,i){return'<option value="'+i+'">'+esc(m)+'</option>'}).join("");$("month").value=last;
  if(keep){["fc","ft","fn","fs"].forEach(function(i){var s=$(i);if(Array.prototype.some.call(s.options,function(o){return o.value===keep[i]}))s.value=keep[i]});if(keep.month!==""&&+keep.month<D.months.length)$("month").value=keep.month}
  if(!keep&&!$("fs").value&&Array.prototype.some.call($("fs").options,function(o){return o.value==="Active"}))$("fs").value="Active";
  $("al").innerHTML=D.agents.map(function(a){return'<option value="'+esc(akey(a))+'">'}).join("");
  var keepA=AG&&D.agents.filter(function(a){return akey(a)===akey(AG)})[0];
  AG=keepA||D.agents.filter(function(a){return false})[0]||D.agents[0];$("ai").value=akey(AG);
  var tc={};D.agents.forEach(function(a){if(a.tl&&a.tl!=="Inactive")tc[a.tl]=(tc[a.tl]||0)+1});var tls=Object.keys(tc).sort();
  $("tl2").innerHTML=tls.map(function(x){return'<option value="'+esc(x)+'">'}).join("");
  TLC=(TLC&&tc[TLC])?TLC:(tls.slice().sort(function(x,y){return tc[y]-tc[x]})[0]||"");$("ti").value=TLC;
  render();
}
function ctx(){
  var ms=Array.prototype.map.call($("month").selectedOptions,function(o){return +o.value}).sort(function(a,b){return a-b});if(!ms.length)ms=[+$("month").value||0];MS=ms;K=ms[ms.length-1];D.agents.forEach(function(a){a.cat=tenCat(a)});var c=$("fc").value,t=$("ft").value,n=$("fn").value,s=$("fs").value;
  F=D.agents.filter(function(a){return !(c&&a.center!==c||t&&a.tl!==t||s&&a.status!==s||n&&a.cat!==n)});AS=D.agents.filter(function(a){return !(c&&a.center!==c||t&&a.tl!==t||n&&a.cat!==n)});FS=(s&&s!=="Active")?F:AS;msumNote();
}
function cms(a){var s=0,has=false;for(var q=0;q<MS.length;q++){var x=a.v[MS[q]];if(x!==null){s+=x;has=true}}return has?s:null}
function msumNote(){var sm=$("msum");if(!sm)return;if(MS.length<2){sm.textContent="";return}var fb=false,vals=MS.map(function(i){var v=LG&&LG.byMonth?lgScope(D.months[i]):null;if(v!=null)return v;fb=true;var s=0;FS.forEach(function(a){if(emp(a,i)&&a.v[i]!==null)s+=a.v[i]});return s}),tot=vals.reduce(function(x,y){return x+y},0),parts=MS.map(function(i,q){return D.months[i]+": "+vals[q]});sm.textContent="Reviewing "+MS.length+" months: combined sales "+tot+" ("+parts.join(" + ")+")"+(fb?" [roster cohort - ledger unavailable]":" [Sales Report ledger]")+". Targets, achievement, tenure and zero-sales views use "+D.months[K]+" (latest selected month)."}
function sum(list,i){var s=0,c=0;list.forEach(function(a){if(a.v[i]!==null){s+=a.v[i];c++}});return c?s:null}
function groups(list,kf,ldim,countList){var G={},o=[];list.forEach(function(a){var n=kf(a)||"(blank)";if(!G[n]){G[n]={n:n,l:[],cen:a.center};o.push(G[n])}G[n].l.push(a)});
  var CM={};(countList||list).forEach(function(a){var n=kf(a)||"(blank)";(CM[n]=CM[n]||[]).push(a)});
  o.forEach(function(g){var cl=CM[g.n]||g.l,w=cl.filter(function(a){return a.v[K]!==null&&emp(a,K)});g.cl=cl;g.z=w.filter(function(a){return a.v[K]===0}).length;g.sl=g.l;
  if(MS.length>1){var s=0,c=0;w.forEach(function(a){var has=false;for(var q=0;q<MS.length;q++){var i=MS[q];if(a.v[i]!==null&&emp(a,i))has=true}if(has)c++});g.l.forEach(function(a){for(var q=0;q<MS.length;q++){var i=MS[q];if(a.v[i]!==null&&emp(a,i))s+=a.v[i]}});g.c=c;g.s=s}
  else{g.c=w.length;g.s=g.l.filter(function(a){return a.v[K]!==null&&emp(a,K)}).reduce(function(t,a){return t+a.v[K]},0)}g.p=g.c?g.s/g.c:0});
  o.forEach(function(g){g.ls=ldim?lgSum(ldim,g.n):null});return o}
var GR="rgba(255,255,255,.1)";
var LBL={id:"lbl",afterDatasetsDraw:function(c){var x=c.ctx;x.save();x.fillStyle=INK;x.font="bold 12px Segoe UI,Arial";x.textBaseline="middle";
  c.data.datasets.forEach(function(ds,di){c.getDatasetMeta(di).data.forEach(function(b,i){var v=ds.data[i];if(v===null||v===undefined)return;if(c.options.indexAxis==="y"){x.textAlign="left";x.fillText(v,b.x+6,b.y)}else{x.textAlign="center";x.fillText(v,b.x,b.y-10)}})});x.restore()}};
function mk(id,labels,data,colors,h){
  if(CH[id])CH[id].destroy();var cv=$(id);if(!cv||!window.Chart)return;var tk={color:INK,font:{weight:"bold"}};
  CH[id]=new Chart(cv,{type:"bar",data:{labels:labels,datasets:[{data:data,backgroundColor:colors,borderRadius:4}]},plugins:[LBL],options:{maintainAspectRatio:false,indexAxis:h?"y":"x",layout:{padding:{top:h?4:26,right:h?34:8}},plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:h?{display:false}:tk},y:{beginAtZero:true,grid:{display:false},ticks:h?tk:{display:false}}}}});
}
function cell(v,sel,mx,left){var st=left?"text-align:left;":"";if(v>0)st+="background:color-mix(in srgb,var(--a1) "+Math.round(10+38*Math.min(1,v/(mx||10)))+"%,transparent)";return'<td class="'+(v===0?"z":v===null?"n":"")+(sel?" sel":"")+'"'+(st?' style="'+st+'"':'')+'>'+(v===null?"N/A":v)+'</td>'}
function mhead(first,extra){return'<tr><th class="l">'+first+'</th>'+extra.map(function(x){return'<th>'+x+'</th>'}).join("")+D.months.map(function(m,i){return'<th'+(i===K?' class="sel"':'')+'>'+m+'</th>'}).join("")+'<th>Total</th></tr>'}
function gtable(o,mode){
  var dim=mode==="c"?"byCenter":mode==="t"?"byTl":null,useLg=!!(dim&&LG);
  var cellV=function(g,i){return useLg?lgGet(dim,D.months[i],g.n):sum(g.sl||g.l,i)};
  var totV=function(g){if(useLg){var s=0;D.months.forEach(function(m){var v=lgGet(dim,m,g.n);if(v!=null)s+=v});return s}return (g.sl||g.l).reduce(function(s,a){return s+a.v.reduce(function(t,x){return t+(x||0)},0)},0)};
  var mxg=Math.max.apply(null,o.map(function(g){return Math.max.apply(null,D.months.map(function(m,i){return cellV(g,i)||0}))}).concat([1]));
  var rows=o.map(function(g){return'<tr><td class="l">'+(mode?dot(mode==="c"?g.n:g.cen):"")+esc(g.n)+(g.c?"":' <small class="m">inactive only</small>')+'</td><td>'+g.c+'</td><td'+(g.z?' class="z"':'')+'>'+g.z+'</td>'+D.months.map(function(m,i){return cell(cellV(g,i),i===K,mxg)}).join("")+'<td>'+totV(g)+'</td></tr>'}).join("");
  return'<div class="wrap"><table><thead>'+mhead("Name",["Agents","Zero"])+'</thead><tbody>'+rows+'</tbody></table></div>'+(dim?'<p class="note">'+(useLg?'Month and Total cells: Sales Report ledger rows (full center/TL per month; name and status filters do not change them). Agents and Zero columns: roster rows, name-keyed, employed cohort.':'Ledger unavailable; month cells show roster name-keyed values.')+'</p>':'');
}
function grp(p,kf,mode,list,countList){
  var o=groups(list||FS,kf,mode==="c"?"byCenter":mode==="t"?"byTl":null,countList||F).sort(function(a,b){return(b.ls!=null?b.ls:b.s)-(a.ls!=null?a.ls:a.s)});
  var col=o.map(function(g,i){return(mode==="c"?ccol(g.n):mode==="t"?ccol(g.cen):null)||PAL[i%PAL.length]});
  mk(p+"1",o.map(function(g){return g.n}),o.map(function(g){return g.ls!=null?g.ls:g.s}),col);
  var z=o.slice().sort(function(a,b){return b.z-a.z});
  mk(p+"2",z.map(function(g){return g.n}),z.map(function(g){return g.z}),z.map(function(){return"#ff5c5c"}));
  $(p+"3").innerHTML=gtable(o,mode==="c"?"c":mode==="t"?"t":"");
}

// Prepared selection logic for Agent Report only. Not inserted or deployed.
function employmentMonthWindow(agent, months, asOf) {
  if (!agent.dof || agent.dateConflict || (agent.exit && agent.exit < agent.dof)) {
    return {indices: [], issue: 'Employment dates need review. History range cannot be determined.'};
  }
  const key = d => d.getFullYear() * 12 + d.getMonth();
  const start = key(agent.dof), end = Math.min(key(asOf), agent.exit ? key(agent.exit) : Infinity);
  const indices = [];
  months.forEach((month, index) => {
    if (key(month) >= start && key(month) <= end) indices.push(index);
  });
  return {indices, issue: null};
}

function R0(){
  var a=AG;if(!a){$("ag").innerHTML="<small class='m'>Select an agent</small>";return}
  var nowParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts(new Date()),nowY=+nowParts.find(x=>x.type==='year').value,nowM=+nowParts.find(x=>x.type==='month').value-1;
  var windowResult=employmentMonthWindow(a,D.months.map((m,i)=>{var p=mm(i);return new Date(p[0],p[1],1)}),new Date(nowY,nowM,1)),ix=windowResult.indices;
  var tot=ix.reduce((s,i)=>s+(a.v[i]||0),0),missing=ix.filter(i=>a.v[i]===null).length,on=a.status==="Active";
  var n=ix.length,half=Math.ceil(n/2),mxA=Math.max.apply(null,ix.map(i=>a.v[i]||0).concat([1]));
  function mt(f,t){var r="",sm=0,any=false;for(var k=f;k<t;k++){var j=ix[k];if(a.v[j]!==null){sm+=(a.v[j]||0);any=true}r+='<tr><td class="l" style="font-weight:400">'+D.months[j]+'</td>'+(a.v[j]===null?'<td>Missing</td>':cell(a.v[j],false,mxA,true))+'</tr>'}
 r+='<tr class="tot"><td class="l"><b>TOTAL</b></td><td style="text-align:left"><b>'+(any?sm:'-')+'</b></td></tr>';
 return '<div class="wrap"><table data-nogt="1"><thead><tr><th class="l">Month</th><th style="text-align:left">Count</th></tr></thead><tbody>'+r+'</tbody></table></div>'}
  var rows=windowResult.issue?'<p class="note">'+windowResult.issue+'</p>':n?'<p class="note">Joining month through exit month, or current month for no exit. Only source months in this range are listed. Zero is retained; Missing is not zero.</p><div class="pr">'+mt(0,half)+mt(half,n)+'</div>':'<p class="note">No source months fall within this employment period as of the current month.</p>';
  var endKey=Math.min(nowY*12+nowM,a.exit?a.exit.getFullYear()*12+a.exit.getMonth():Infinity);
  function avg(c){var chosen=ix.filter(i=>{var p=mm(i),k=p[0]*12+p[1];return k>endKey-c&&k<=endKey}),vals=chosen.filter(i=>a.v[i]!==null);return vals.length?r1(vals.reduce((s,i)=>s+a.v[i],0)/vals.length):"-"}
  function rg(c){var chosen=ix.filter(i=>{var p=mm(i),k=p[0]*12+p[1];return k>endKey-c&&k<=endKey});return chosen.length?D.months[chosen[0]]+' to '+D.months[chosen[chosen.length-1]]:'No eligible months'}
  function joinIx(){return ix.filter(function(i){var p=mm(i),k=p[0]*12+p[1];return k>endKey-12&&k<=endKey})}
  function avgJoin(){var vals=joinIx().filter(function(i){return a.v[i]!==null});return vals.length?r1(vals.reduce(function(s,i){return s+a.v[i]},0)/vals.length):"-"}
  function rgJoin(){var c=joinIx();return c.length?D.months[c[0]]+' to '+D.months[c[c.length-1]]:'No eligible months'}
  function joinNote(){if(!a.dof)return 'No joining date in the roster';if(a.dateConflict)return 'Joining/exit dates need review';var c=joinIx().filter(function(i){return a.v[i]!==null});return c.length?(c.length+' month'+(c.length===1?'':'s')+' of data'):'No months with data yet'}
  var boxes='<div class="bx"><div class="k"><b>'+avg(6)+'</b><span>Last 6 calendar months avg<br>'+rg(6)+'</span></div><div class="k"><b>'+avg(3)+'</b><span>Last 3 calendar months avg<br>'+rg(3)+'</span></div><div class="k"><b>'+avgJoin()+'</b><span>Joining to today avg<br>'+rgJoin()+'<br>'+joinNote()+'</span></div><div class="k"><b style="color:var(--g)">'+(n?tot:'-')+'</b><span>Recorded sales in employment window<br>'+(missing?missing+' missing month(s), total incomplete':n+' source months')+'</span></div></div><p class="note">Averages exclude missing values and months outside employment, ending at exit/current month. Other report pages retain their own scope.</p>';
  $("ag").innerHTML='<div class="hd"><h2>Employee Details</h2><span class="pill '+(on?"on":"off")+'">'+esc(a.status||"-")+'</span></div><div class="nm">'+esc(a.name)+'</div>'+
  '<div class="gr2"><div><small>Center</small><b>'+dot(a.center)+esc(a.center)+'</b></div><div><small>Employee Code</small><b>'+esc(a.code||"-")+'</b></div>'+
  '<div><small>Team Leader</small><b>'+esc(a.tl||"-")+'</b></div><div><small>Date of Joining</small><b>'+fdt(a.dof)+'</b></div>'+
  '<div><small>Tenure at selected month end</small><b>'+tenStr(a)+'</b></div><div><small>Tenure Category</small><b>'+esc(a.cat)+'</b></div>'+
  (a.exit?'<div><small>Exit Date</small><b>'+fdt(a.exit)+'</b></div>':'<div></div>')+'<div><small>Employment-window recorded total</small><b class="gt">'+(n?tot:'-')+'</b></div></div>'+
  boxes+'<hr><h2>Monthly Performance</h2><p class="note"><b>Whole employment window.</b> The Months, Center, Team Leader and Status filters above do not filter this report.</p>'+rows;
  mk("a1",ix.map(i=>D.months[i]),ix.map(i=>a.v[i]),ix.map(i=>a.v[i]===0?"#ff5c5c":ccol(a.center)||"#22c55e"));
}
function R1(){grp("c",function(a){return a.center},"c")}
function R2(){
  var q=($("as")||{value:""}).value.toLowerCase(),d=FS.filter(function(a){return !q||(a.name+" "+a.code+" "+a.center+" "+a.tl).toLowerCase().indexOf(q)>-1}).sort(function(a,b){return(cms(b)===null?-1:cms(b))-(cms(a)===null?-1:cms(a))||a.name.localeCompare(b.name)});
  var t=d.filter(function(a){return cms(a)!==null}).slice(0,15);
  mk("g1",t.map(function(a){return a.name}),t.map(function(a){return cms(a)}),t.map(function(a,i){return cms(a)===0?"#ff5c5c":ccol(a.center)||PAL[i%PAL.length]}),true);
  var rows=d.map(function(a){return'<tr><td class="l">'+esc(a.name)+'</td><td class="l">'+dot(a.center)+esc(a.center)+'</td><td class="l">'+esc(a.tl)+'</td><td class="l">'+esc(a.cat)+'</td><td class="l">'+esc(a.status)+'</td>'+D.months.map(function(m,i){return cell(a.v[i],i===K)}).join("")+'<td>'+a.v.reduce(function(s,x){return s+(x||0)},0)+'</td></tr>'}).join("");
  /* b186: ledger ke woh sales jinke agent roster me nahi hain - ek alag row, taaki Grand Total ledger se match kare */
  var unmapped=null;
  if(!q){
   try{
    var un=[],any=false;
    D.months.forEach(function(m,i){
     var led=null;try{led=(typeof lgScope==="function")?lgScope(m):null}catch(e){led=null}
     var ros=FS.reduce(function(s,a){return s+((a.v&&a.v[i])||0)},0);
     var df=(led==null)?0:(Number(led)-ros);
     if(df>0)any=true;
     un.push(df>0?df:0);
    });
    if(any)unmapped=un;
   }catch(e){unmapped=null}
  }
  if(unmapped){
   rows+='<tr class="unm"><td class="l">Unmapped agents (ledger me hain, roster me nahi)</td><td class="l">-</td><td class="l">-</td><td class="l">-</td><td class="l">-</td>'+unmapped.map(function(v){return '<td>'+(v||'')+'</td>'}).join("")+'<td>'+unmapped.reduce(function(a,b){return a+b},0)+'</td></tr>';
  }
  $("g3").innerHTML='<div class="wrap"><table><thead><tr><th class="l">Agent</th><th class="l">Center</th><th class="l">TL</th><th class="l">Tenure</th><th class="l">Status</th>'+D.months.map(function(m,i){return'<th'+(i===K?' class="sel"':'')+'>'+m+'</th>'}).join("")+'<th>Total</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="note">'+d.length+' agents · '+d.filter(function(a){return String(a.status||"").trim()==="Active"}).length+' active · '+d.filter(function(a){return String(a.status||"").trim()!=="Active"}).length+' inactive. Sales rows list every agent; headcount cards follow the Status filter.'+(unmapped?' Ledger me kuch sales aise agents ke hain jo roster me nahi, isliye neeche "Unmapped agents" row hai - Grand Total ledger se match karta hai.':'')+'</div>';
}
function R3(){grp("t",function(a){return a.tl},"t",FS.filter(function(a){return a.tl&&a.tl!=="Inactive"}),F.filter(function(a){return a.tl&&a.tl!=="Inactive"}))}
var zStat='Active';
function R4(){
  var zSel=$("fs").value;zStat=zSel==="Active"?"Active":(zSel||"All");
  var cohort=F.filter(function(a){return emp(a,K)}),w=cohort.filter(a=>a.v[K]!==null),z=w.filter(a=>a.v[K]===0),withSales=w.filter(a=>a.v[K]>0),sales=w.reduce((s,a)=>s+a.v[K],0);
  var tb=document.getElementById('zstatbar');
  if(!tb){tb=document.createElement('div');tb.id='zstatbar';tb.className='note';tb.style.gridColumn='span 12';tb.style.display='flex';tb.style.alignItems='center';tb.style.gap='8px';tb.style.flexWrap='wrap';var zkEl=$('zk');zkEl.parentNode.insertBefore(tb,zkEl)}
  tb.innerHTML='<b>Status:</b> <button class="zbtn'+(zStat==='Active'?' on':'')+'" data-zs="Active">Active</button><button class="zbtn'+(zStat==='All'?' on':'')+'" data-zs="All">All statuses</button> <span style="color:var(--mute)">'+cohort.length+' agents · '+zStat.toLowerCase()+' · '+D.months[K]+'</span>';
  [].forEach.call(tb.querySelectorAll('.zbtn'),function(b){b.onclick=function(){var v=this.getAttribute('data-zs');$("fs").value=(v==='All'?'':v);render()}});
  if(!document.getElementById('zstatStyle')){var zs=document.createElement('style');zst=null;zs.id='zstatStyle';zs.textContent='#zstatbar .zbtn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:5px 12px;font:inherit;font-size:.78rem;font-weight:600;cursor:pointer}#zstatbar .zbtn.on{background:var(--a2);color:#fff;border-color:var(--a2)}';document.head.appendChild(zs)}
  $('zk').style.gridTemplateColumns='';$('zk').innerHTML=[[cohort.length,'Total Agents · '+zStat],[withSales.length,'Agents with Sales'],[z.length,'Zero-sales Agents'],[sales,'Total Sales']].map(x=>'<div class="k"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join('');
  var metricNote=$('zeroScopeNote');if(!metricNote){metricNote=document.createElement('p');metricNote.id='zeroScopeNote';metricNote.className='note';metricNote.style.gridColumn='span 12';$('zk').after(metricNote)}metricNote.textContent=D.months[K]+' · Current filters · '+zStat+' agents employed during this month (switch above to include inactive). Sales means recorded count; agents with sales have a positive count. Blank counts are not zero.';
  function bk(kf,lab,dim){var G={};w.forEach(function(a){var n=kf(a)||"(blank)";G[n]=G[n]||{n:n,t:0,z:0};G[n].t++;if(a.v[K]===0)G[n].z++});var o=Object.keys(G).map(function(n){return G[n]}).sort(function(a,b){return b.z-a.z});var tz=w.filter(function(a){return a.v[K]===0}).length;
    return'<h2>'+lab+'</h2><p class="note">Click a row to see those zero-sales agents.</p><div class="wrap" style="max-height:260px"><table><thead><tr><th class="l">'+lab+'</th><th>Zero</th><th>With data</th></tr></thead><tbody>'+o.map(function(g){return'<tr class="zrow" role="button" tabindex="0" data-dim="'+dim+'" data-g="'+esc(g.n)+'"><td class="l">'+esc(g.n)+'</td><td'+(g.z?' class="z"':'')+'>'+g.z+'</td><td>'+g.t+'</td></tr>'}).join("")+'<tr class="zrow ztot" role="button" tabindex="0" data-dim="'+dim+'" data-g=""><td class="l">Grand Total</td><td class="z">'+tz+'</td><td>'+w.length+'</td></tr></tbody></table></div>'}
  $("zc").innerHTML=bk(function(a){return a.center},"Center wise","center");$("zt").innerHTML=bk(function(a){return a.tl&&a.tl!=="Inactive"?a.tl:""},"TL wise","tl");$("zn").innerHTML=bk(function(a){return a.cat},"Tenure wise","tenure");
  zDetail(w);
  var p=[3,2,1].map(function(k){return K-k}).filter(function(i){return i>=0});
  $("zl").innerHTML=z.length?'<div class="wrap"><table><thead><tr><th class="l">Agent</th><th class="l">Center</th><th class="l">TL</th><th class="l">Tenure</th><th class="l">Status</th>'+p.map(function(i){return'<th>'+D.months[i]+'</th>'}).join("")+'<th>'+D.months[K]+'</th></tr></thead><tbody>'+z.map(function(a){return'<tr class="zr"><td class="l">'+esc(a.name)+'</td><td class="l">'+dot(a.center)+esc(a.center)+'</td><td class="l">'+esc(a.tl)+'</td><td class="l">'+esc(a.cat)+'</td><td class="l">'+esc(a.status)+'</td>'+p.map(function(i){return'<td>'+(a.v[i]===null?"N/A":a.v[i])+'</td>'}).join("")+'<td>0</td></tr>'}).join("")+'</tbody></table></div>':'<div class="note">No employed agents have a recorded zero for this month under the current filters. Missing counts are not treated as zero.</div>';
}
var zPick={dim:"",g:""};
function zKey(dim,a){if(dim==="center")return a.center;if(dim==="tl")return (a.tl&&a.tl!=="Inactive")?a.tl:"";return a.cat}
function zCloseModal(){var m=document.getElementById("zmask");if(m&&m.parentNode)m.parentNode.removeChild(m);zPick={dim:"",g:""};[].forEach.call(document.querySelectorAll(".zrow.zon"),function(t){t.classList.remove("zon")})}
function zDetail(w){
 if(!document.getElementById("zrowStyle")){var st=document.createElement("style");st.id="zrowStyle";st.textContent="#zc .zrow,#zt .zrow,#zn .zrow{cursor:pointer}#zc .zrow:hover td,#zt .zrow:hover td,#zn .zrow:hover td{background:color-mix(in srgb,var(--a2) 10%,transparent)}#zc .zrow.zon td,#zt .zrow.zon td,#zn .zrow.zon td{background:color-mix(in srgb,var(--a2) 16%,transparent);font-weight:700}#zc .ztot td,#zt .ztot td,#zn .ztot td{border-top:2px solid var(--line);font-weight:800}#zmask{position:fixed;inset:0;background:rgba(18,14,38,.58);z-index:90;display:flex;align-items:center;justify-content:center;padding:24px}#zmodal{background:var(--card,var(--surface,#fff));color:var(--ink);border-radius:16px;width:100%;max-width:1000px;max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(10,6,30,.35)}#zmodal .zhead{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 10px;border-bottom:1px solid var(--line)}#zmodal .zhead h2{margin:0;font-size:1.05rem}#zmodal .zhead small{display:block;color:var(--mute);font-size:.72rem;margin-top:3px;font-weight:400}#zmodal .zx{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:9px;width:34px;height:34px;font-size:1.1rem;line-height:1;cursor:pointer;flex:none}#zmodal .zx:hover{background:color-mix(in srgb,var(--a2) 12%,transparent)}#zmodal .zbody{padding:0 18px 16px;overflow:auto;-webkit-overflow-scrolling:touch}#zmodal .wrap{max-height:none;overflow:visible}#zmodal table{min-width:640px}#zmodal thead th{position:static!important}@media(max-width:650px){#zmask{padding:0;align-items:stretch}#zmodal{max-width:none;max-height:100vh;height:100%;border-radius:0}#zmodal .zbody{padding:0 12px 12px}}";document.head.appendChild(st)}
 [].forEach.call(document.querySelectorAll("#zc .zrow,#zt .zrow,#zn .zrow"),function(tr){
  tr.onclick=function(){zPick={dim:this.getAttribute("data-dim"),g:this.getAttribute("data-g")};zDetail(w)};
  tr.onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();this.click()}};
  if(zPick.dim===tr.getAttribute("data-dim")&&zPick.g===tr.getAttribute("data-g"))tr.classList.add("zon");
 });
 if(!zPick.dim)return;
 var lab=zPick.dim==="center"?"Center":zPick.dim==="tl"?"TL":"Tenure";
 var rows=w.filter(function(a){return (zKey(zPick.dim,a)||"(blank)")===(zPick.g||"(blank)")});
 if(!zPick.g)rows=w.slice();
 var grpN=rows.length;
 rows=rows.filter(function(a){return a.v[K]===0});
 rows=rows.slice().sort(function(a,b){return (a.v[K]===null?9e9:a.v[K])-(b.v[K]===null?9e9:b.v[K])||String(a.name).localeCompare(String(b.name))});
 var zero=rows.filter(function(a){return a.v[K]===0}).length;
 var title=zPick.g?(lab+": "+zPick.g):("All centres");
 var mask=document.createElement("div");mask.id="zmask";mask.setAttribute("role","dialog");mask.setAttribute("aria-modal","true");
 mask.innerHTML='<div id="zmodal"><div class="zhead"><div><h2>'+esc(title)+'</h2><small><b>'+rows.length+' agents with zero sales</b> · '+D.months[K]+' · Current filters'+(zPick.g?(' · '+grpN+' agents in this '+lab.toLowerCase()):(' · '+w.length+' agents in total this month'))+' · Blank counts are not zero</small></div><button class="zx" aria-label="Close">&#10005;</button></div>'+
  '<div class="zbody"><div class="wrap"><table><thead><tr><th class="l">Agent / Code</th><th class="l">Center</th><th class="l">TL</th><th class="l">Tenure</th><th class="l">Status</th><th>'+D.months[K]+' sales</th></tr></thead><tbody>'+
  rows.map(function(a){return '<tr'+(a.v[K]===0?' class="zr"':'')+'><td class="l">'+esc(a.name)+'<br><small>'+esc(a.code||"No code")+'</small></td><td class="l">'+esc(a.center)+'</td><td class="l">'+esc(a.tl)+'</td><td class="l">'+esc(a.cat)+'</td><td class="l">'+esc(a.status)+'</td><td>'+(a.v[K]===null?"N/A":a.v[K])+'</td></tr>'}).join("")+
  '</tbody></table></div></div></div>';
 mask.onclick=function(e){if(e.target===mask)zCloseModal()};
 mask.querySelector(".zx").onclick=zCloseModal;
 document.addEventListener("keydown",function esc(e){if(e.key==="Escape"){zCloseModal();document.removeEventListener("keydown",esc)}});
 document.body.appendChild(mask);
 var b=mask.querySelector(".zx");if(b)b.focus({preventScroll:true});
}
function R5(){grp("n",function(a){return a.cat},"",FS,F);
  var o=groups(FS,function(a){return a.cat},null,F).sort(function(a,b){return TC.indexOf(a.n)-TC.indexOf(b.n)});try{$("n3").innerHTML=gtable(o,"")}catch(e0){}
  /* build 247: a tenure row opens the agents in that tenure bucket (it was static before) */
  try{var trs=$("n3").querySelectorAll("tbody tr");for(var ti=0;ti<trs.length&&ti<o.length;ti++){(function(tr,g){tr.style.cursor="pointer";tr.title="Click to see the "+g.n+" agents";tr.onclick=function(){tenPop(g)}})(trs[ti],o[ti])}}catch(e){}
  try{if(!window.__tenWired){window.__tenWired=1;document.addEventListener("click",function(e){try{var tr=e.target.closest&&e.target.closest("tbody tr");if(!tr||!tr.children.length)return;var act=document.querySelector("#tabs button.on")||document.querySelector("#tabs button.active");var at=act?act.textContent.trim():"";if(at!=="Tenure Wise")return;var lab=String(tr.children[0].textContent||"").trim();if(!/^[A-Z][a-z]{2}-\d{2}$/.test(lab))return;var g=groups(FS,function(a){return a.cat},null,F).filter(function(x){return x.n===lab})[0];if(!g)return;tr.style.cursor="pointer";tenPop(g)}catch(e2){}})}}catch(e){}
}
function tenPop(g){try{var ms=(typeof K!=="undefined"?K:0),m=(D&&D.months&&D.months[ms])||"this month";
 var rows=(g.l||[]).slice().sort(function(a,b){return (b.v[ms]===null?-1:b.v[ms])-(a.v[ms]===null?-1:a.v[ms])||a.name.localeCompare(b.name)});
 var th='style="text-align:left;background:#1f3864;color:#fff;padding:9px 10px;position:sticky;top:0"',tds='style="padding:8px 10px;border-bottom:1px solid #eef1f7"';
 var h='<div id="tenpop" style="position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px"><div style="background:#fff;color:#111;border-radius:14px;max-width:760px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35)"><div style="display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e3e8f2"><h2 style="margin:0;flex:1;font-size:1.05rem">Tenure '+esc(g.n)+' \u00b7 '+rows.length+' agents \u00b7 '+esc(m)+'</h2><button type="button" id="tenx" style="font:inherit;font-size:1.3rem;line-height:1;border:0;background:#eef1f7;border-radius:8px;width:34px;height:34px;cursor:pointer">\u00d7</button></div><div style="overflow:auto;padding:0 18px 14px"><table style="width:100%;border-collapse:collapse;font-size:.9rem"><thead><tr><th '+th+'>Agent</th><th '+th+'>Centre</th><th '+th+'>Status</th><th '+th+'>Sales '+esc(m)+'</th></tr></thead><tbody>'+rows.map(function(a){var v=a.v[ms];return '<tr><td '+tds+'>'+esc(a.name)+'</td><td '+tds+'>'+esc(a.center)+'</td><td '+tds+'>'+esc(a.status||"")+'</td><td '+tds+'><b>'+(v==null?"-":v)+'</b></td></tr>'}).join("")+'</tbody></table></div></div></div>';
 var old2=document.getElementById("tenpop");if(old2)old2.remove();
 document.body.insertAdjacentHTML("beforeend",h);
 var cl=function(){var e2=document.getElementById("tenpop");if(e2)e2.remove();document.removeEventListener("keydown",kd)};
 var kd=function(e){if(e.key==="Escape")cl()};
 document.addEventListener("keydown",kd);
 document.getElementById("tenx").onclick=cl;
 document.getElementById("tenpop").onclick=function(e){if(e.target&&e.target.id==="tenpop")cl()};
 }catch(e){}}

function RT(){
  var t=TLC;if(!t){$("tc").innerHTML="<small class='m'>Select a team leader</small>";return}
  var team=D.agents.filter(function(a){return a.tl===t}),n=D.months.length,half=Math.ceil(n/2);
  var li=K;
  var tm=D.months.map(function(m,i){return sum(team,i)}),mxT=Math.max.apply(null,tm.map(function(x){return x||0}).concat([1]));
  var tot=tm.reduce(function(s,x){return s+(x||0)},0),act=team.filter(function(a){return a.status==="Active"}).length;
  var cen={};team.forEach(function(a){cen[a.center]=(cen[a.center]||0)+1});var c0=Object.keys(cen).sort(function(x,y){return cen[y]-cen[x]})[0]||"-";
  var w=team.filter(function(a){return a.v[li]!==null&&emp(a,li)}),z=w.filter(function(a){return a.v[li]===0}).length,ls=sum(team,li)||0;
  var bi=0;tm.forEach(function(x,i){if(x!==null&&(tm[bi]===null||x>tm[bi]))bi=i});
  function avg(c){var s=0,k2=0;for(var j=Math.max(0,li-c+1);j<=li;j++){if(tm[j]!==null){s+=tm[j];k2++}}return k2?r1(s/k2):"-"}
  function rg(c){return D.months[Math.max(0,li-c+1)]+" to "+D.months[li]}
  function mt(f,e){var r="";for(var j=f;j<e;j++){r+='<tr><td class="l" style="font-weight:400">'+D.months[j]+'</td>'+cell(tm[j],false,mxT,true)+'</tr>'}return'<div class="wrap"><table><thead><tr><th class="l">Month</th><th style="text-align:left">Count</th></tr></thead><tbody>'+r+'</tbody></table></div>'}
  function am(a,c){var s=0,k2=0;for(var j=Math.max(0,li-c+1);j<=li;j++){if(a.v[j]!==null){s+=a.v[j];k2++}}return k2?r1(s/k2):"-"}
  var d2=team.slice().sort(function(a,b){return(b.v[li]===null?-1:b.v[li])-(a.v[li]===null?-1:a.v[li])||a.name.localeCompare(b.name)});
  var mem=d2.map(function(a){return'<tr><td class="l">'+esc(a.name)+'</td><td class="l">'+esc(a.status)+'</td><td class="l">'+esc(a.cat)+'</td>'+cell(a.v[li],false)+'<td>'+am(a,3)+'</td><td>'+am(a,6)+'</td><td>'+a.v.reduce(function(s,x){return s+(x||0)},0)+'</td></tr>'}).join("");
  var boxes='<div class="bx"><div class="k"><b>'+avg(6)+'</b><span>Last 6 months avg<br>'+rg(6)+'</span></div><div class="k"><b>'+avg(3)+'</b><span>Last 3 months avg<br>'+rg(3)+'</span></div><div class="k"><b style="color:var(--g)">'+tot+'</b><span>Total sales<br>All imported months</span></div></div>';
  $("tc").innerHTML='<div class="hd"><h2>Team Leader Details</h2><span class="pill '+(act?"on":"off")+'">'+(act?"Active":"No active agents")+'</span></div><div class="nm">'+esc(t)+'</div>'+
   '<div class="gr2"><div><small>Center</small><b>'+dot(c0)+esc(c0)+'</b></div><div><small>Team Size</small><b>'+act+' Active / '+team.length+' Total</b></div>'+
   '<div><small>Sales ('+D.months[li]+')</small><b>'+ls+'</b></div><div><small>Zero agents ('+D.months[li]+')</small><b'+(z?' style="color:var(--r)"':'')+'>'+z+' of '+w.length+'</b></div>'+
   '<div><small>Best month</small><b>'+(tm[bi]===null?"-":D.months[bi]+" ("+tm[bi]+")")+'</b></div><div><small>Grand Total</small><b class="gt">'+tot+'</b></div></div>'+boxes+
   '<hr><h2>Team Monthly Performance</h2><div class="pr">'+mt(0,half)+mt(half,n)+'</div><hr><h2>Team members</h2><div class="wrap"><table><thead><tr><th class="l">Agent</th><th class="l">Status</th><th class="l">Tenure</th><th>'+D.months[li]+'</th><th>3M avg</th><th>6M avg</th><th>Total</th></tr></thead><tbody>'+mem+'</tbody></table></div>'+
   '<div class="note">Exited agents whose current TL is listed as Inactive are not assigned to a named team leader.</div>';
  mk("tl1",D.months,tm,tm.map(function(x){return x===0?"#ff5c5c":ccol(c0)||"#22c55e"}));
}
var SP=[["Agent Report",R0,
 '<div class="cd s12"><label for="ai">Select agent by name or employee code</label><input id="ai" list="al" placeholder="Agent Name (Code)"><datalist id="al"></datalist></div><div class="cd s12" id="ag"></div><div class="cd s12"><h2>Monthly count</h2><div class="ch"><canvas id="a1"></canvas></div></div>'],
["TL Card",RT,'<div class="cd s12"><label for="ti">Select team leader by name</label><input id="ti" list="tl2" placeholder="Team Leader"><datalist id="tl2"></datalist></div><div class="cd s12" id="tc"></div><div class="cd s12"><h2>Team monthly count</h2><div class="ch"><canvas id="tl1"></canvas></div></div>'],
["Center Wise",R1,'<div class="cd s6"><h2>Center wise sales · ledger ({m})</h2><div class="ch"><canvas id="c1"></canvas></div></div><div class="cd s6"><h2>Center wise zero agents</h2><div class="ch"><canvas id="c2"></canvas></div></div><div class="cd s12"><h2>Center wise month table</h2><div id="c3"></div></div>'],
["Agent Wise",R2,'<div class="cd s12"><h2>Top 15 agents ({m})</h2><div class="ch" style="height:420px"><canvas id="g1"></canvas></div></div><div class="cd s12"><h2>Agent wise month table</h2><input id="as" placeholder="Agent search" style="margin-bottom:10px"><div id="g3"></div></div>'],
["TL Wise",R3,'<div class="cd s6"><h2>TL wise sales · ledger ({m})</h2><div class="ch"><canvas id="t1"></canvas></div></div><div class="cd s6"><h2>TL wise zero agents</h2><div class="ch"><canvas id="t2"></canvas></div></div><div class="cd s12"><h2>TL wise month table</h2><div id="t3"></div></div>'],
["Zero This Month",R4,'<div class="kps" id="zk"></div><div class="cd s12"><h2 style="color:#ff5c5c">Zero-sales agents ({m})</h2><div id="zl"></div></div><div class="cd s4" id="zc"></div><div class="cd s4" id="zt"></div><div class="cd s4" id="zn"></div>'],
["Tenure Wise",R5,'<div class="cd s6"><h2>Tenure wise count ({m})</h2><div class="ch"><canvas id="n1"></canvas></div></div><div class="cd s6"><h2>Tenure wise zero agents</h2><div class="ch"><canvas id="n2"></canvas></div></div><div class="cd s12"><h2>Tenure wise month table</h2><div id="n3"></div></div>']];
function summary(){
 var w=F.filter(function(a){return emp(a,K)&&a.v[K]!==null}),total=FS.filter(function(a){return emp(a,K)&&a.v[K]!==null}).reduce(function(s,a){return s+a.v[K]},0),zero=w.filter(function(a){return a.v[K]===0}).length,missing=F.filter(function(a){return emp(a,K)&&a.v[K]===null}).length;
 var totM=total,lblM="Sales · "+D.months[K]+" (roster cohort)";if(MS.length>1){var brk=[];totM=0;MS.forEach(function(i){var s=0;FS.forEach(function(a){if(emp(a,i)&&a.v[i]!==null)s+=a.v[i]});brk.push(D.months[i]+" "+s);totM+=s});lblM="Sales · "+brk.join(" + ")+" (roster cohort)"}if(LG){var lb=[],lt=0,lh=false;MS.forEach(function(i){var v=lgScope(D.months[i]);if(v!=null){lt+=v;lh=true;lb.push(D.months[i]+" "+v)}});if(lh){totM=lt;lblM=MS.length>1?"Sales · "+lb.join(" + ")+" (ledger)":"Sales · "+D.months[K]+" (ledger)"}}$("overviewKpis").innerHTML=[[totM,lblM],[w.length,"Agents with data"],[zero,"Zero sales · 0 or -"]].map(function(x){return '<div class="k"><b>'+x[0]+'</b><span>'+esc(x[1])+'</span></div>'}).join("");
}
function RO(){var w=F.filter(function(a){return emp(a,K)&&a.v[K]!==null}),wS=FS.filter(function(a){return emp(a,K)&&a.v[K]!==null}),t=wS.reduce(function(s,a){return s+a.v[K]},0),targets=wS.filter(function(a){return a.target!==null&&a.target>0}),target=targets.reduce(function(s,a){return s+a.target},0),sales=targets.reduce(function(s,a){return s+a.v[K]},0);
 $("ov").innerHTML='<h2>Monthly review · '+esc(D.months[K])+'</h2><div class="gr2"><div><small>Sales per agent with data</small><b>'+(wS.length?r1(t/wS.length):"-")+'</b></div><div><small>Recorded-count coverage · employed agents</small><b>'+(F.filter(function(a){return emp(a,K)}).length?r1(w.length/F.filter(function(a){return emp(a,K)}).length*100)+"%":"Not available")+'</b></div></div><p class="note">Filters apply to this overview and group reports. Agent and TL cards use their own selectors. Month affects tenure and recent averages; all-month totals stay labelled. Blank cells are missing data, never zero, and show as a dash in tables. A zero typed in the Sheet is an explicit zero. A literal "-" typed in a month cell is counted as 0 to match the original dashboard. Target units and historical ownership need source verification before extra comparisons.</p>';
 var note=$('ov').querySelector('p.note');if(note){var details=document.createElement('details');details.className='note';details.innerHTML='<summary>Measurement scope and definitions</summary>';note.before(details);details.appendChild(note)}
 var top=wS.slice().sort(function(a,b){return b.v[K]-a.v[K]}).slice(0,5);$("ovtop").innerHTML='<h2>Top agents</h2>'+ (top.length?'<div class="ranklist">'+top.map(function(a,i){return '<div class="rankrow"><span>'+ (i+1)+'. '+esc(a.name)+'<small>'+esc(a.center)+' · '+esc(a.tl)+'</small></span><b>'+a.v[K]+'</b></div>'}).join("")+'</div>':'<p class="note">No recorded counts for these filters.</p>');
 var miss=F.filter(function(a){return emp(a,K)&&a.v[K]===null}),not=F.filter(function(a){return !emp(a,K)&&a.v[K]!==null});
 $("ovquality").innerHTML='<h2>Data checks</h2><p>'+miss.length+' agents employed in this month have no count. '+not.length+' agents have a '+D.months[K]+' count but are outside their joining/exit period (this includes the exit-before-join rows). '+D.agents.filter(function(a){return a.dateConflict}).length+' rows have an exit date before joining. These rows remain in group sales totals but are excluded from employed-agent KPIs; tenure is marked Check dates.</p><p class="note">Group sales tables preserve all recorded numbers. Employed-agent KPI totals exclude counts outside the employment period. Check dates in the source sheet if totals differ. No automatic edits or historic TL reassignment.</p>';
 (function(){var q=$("ovquality"),dc=D.agents.filter(function(a){return a.dateConflict}),nt=F.filter(function(a){return !emp(a,K)&&a.v[K]!==null&&!a.dateConflict}),ds=D.agents.filter(function(a){return a.dashes>0});function rows(l,f){return '<div class="wrap"><table><thead><tr><th>Sheet row</th><th>Agent / code</th><th>Center</th><th>TL</th><th>Joining</th><th>Exit</th><th>'+f+'</th></tr></thead><tbody>'+l.map(function(a){return '<tr><td>'+a.row+'</td><td>'+esc(a.name)+' / '+esc(a.code||"-")+'</td><td>'+esc(a.center)+'</td><td>'+esc(a.tl||"-")+'</td><td>'+fdt(a.dof)+'</td><td>'+fdt(a.exit)+'</td><td>'+(f==="Recorded sales (all months)"?a.v.reduce(function(s,x){return s+(x||0)},0)+" (Nov: "+(a.v[K]===null?"-":a.v[K])+")":(a.v[K]===null?"-":a.v[K]))+'</td></tr>'}).join("")+'</tbody></table></div>'}var d=document.createElement("details");d.className="note";d.innerHTML='<summary>Source rows to check ('+(dc.length+nt.length)+')</summary><p><b>Exit date before joining date ('+dc.length+' rows)</b>: excluded from employed KPIs; their recorded sales stay in group totals.</p>'+rows(dc,"Recorded sales (all months)")+'<p><b>'+D.months[K]+' count outside joining/exit period ('+nt.length+' rows)</b>: shown in group totals, excluded from employed-agent KPIs.</p>'+rows(nt,D.months[K]+" count")+'<p class="note">Cells with a literal "-" counted as 0: '+ds.reduce(function(s,a){return s+a.dashes},0)+' cells in '+ds.length+' agent rows. Nothing here is edited; fix dates or counts in the Sheet if they are wrong.</p>';q.appendChild(d)})();
 (function(){var q=$("ovquality"),dc=D.agents.filter(function(a){return a.dateConflict}),nt=F.filter(function(a){return !emp(a,K)&&a.v[K]!==null&&!a.dateConflict}),em=F.filter(function(a){return emp(a,K)}),miss=em.filter(function(a){return a.v[K]===null}),sm=function(l){return l.reduce(function(s,a){return s+(a.v[K]||0)},0)},ps=q.querySelectorAll(":scope > p");if(ps.length<2)return;ps[0].innerHTML='<b>'+D.months[K]+':</b> '+em.length+' agents are employed in this month ('+sm(em)+'-sales roster cohort); '+miss.length+' of them have a Missing count (blank, never zero). '+(dc.length+nt.length)+' other rows are left out of the employed-agent KPIs and the Center, TL, Tenure and Zero cards: '+dc.length+' with an exit date before the joining date (their '+D.months[K]+' counts sum to '+sm(dc)+') and '+nt.length+' with a count outside their joining/exit period (counts sum to '+sm(nt)+').';ps[1].innerHTML='Center, TL and monthly sales totals use the Sales Report ledger (its own rows, never roster formulas); roster employed-cohort sales stay labeled separately. Dates are shown exactly as in the Sheet; nothing is corrected or guessed. Target achievement is partial: it only covers agents with a saved target.'})();
}
SP.push(["Overview",RO,'<div class="cd s12" id="ov"></div><div class="cd s6" id="ovtop"></div><div class="cd s6" id="ovquality"></div>']); SP.push(["Day-wise Report",function(){},'<div class="cd s12" id="dwx"></div>']);
/* ---------- Day Pattern: which days an agent closes sales ---------- */
var DP={period:"3",sort:"tot",tl:"All",nm:3,cache:null,polls:0,timer:null};
var DPWD=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
var DPWDF=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
var DPMON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
var DPMN=["January","February","March","April","May","June","July","August","September","October","November","December"];
function dpMon(k){var a=String(k||"").split("-");if(a.length<2)return String(k||"");return DPMN[+a[1]-1].slice(0,3)+" "+a[0]}
function dpOrd(n){var t=n%100;if(t>=11&&t<=13)return n+"th";return n+({1:"st",2:"nd",3:"rd"}[n%10]||"th")}
function dpIso(x){x=String(x||"").trim();
 var m=x.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return m[1]+"-"+("0"+m[2]).slice(-2)+"-"+("0"+m[3]).slice(-2);
 var p=x.split(/[-\/\. ]+/);if(p.length<3)return"";
 var d=+p[0],mo=DPMON[String(p[1]).slice(0,3).toLowerCase()],y=+p[2];
 if(!mo||!d||!y)return"";if(y<100)y+=2000;
 return y+"-"+("0"+mo).slice(-2)+"-"+("0"+d).slice(-2)}
function canonCentre(x){var s=String(x===undefined||x===null?'':x).replace(/[\u00a0\u200b]/g,' ').replace(/\s+/g,' ').trim();if(!s)return'';var k=s.toLowerCase();var M={'thane':'Thane','malad':'Malad','pune':'Pune','navi mumbai':'Navi Mumbai','navi':'Navi Mumbai','airoli':'Navi Mumbai','vashi':'Navi Mumbai'};if(M[k])return M[k];var k2=k.replace(/\s+/g,'');if(M[k2])return M[k2];if(k.indexOf('navi')>=0||k.indexOf('airoli')>=0||k.indexOf('vashi')>=0)return'Navi Mumbai';if(k.indexOf('thane')>=0)return'Thane';if(k.indexOf('malad')>=0)return'Malad';if(k.indexOf('pune')>=0)return'Pune';return s}
function normCentreMap(o){
  var r={};
  Object.keys(o||{}).forEach(function(m){
    var t=r[m]=r[m]||{};
    Object.keys(o[m]||{}).forEach(function(k0){
      var k=canonCentre(k0), b=o[m][k0];
      if(t[k]===undefined){ t[k]=b; return; }
      var a=t[k];
      if(typeof a==='number'&&typeof b==='number'){ t[k]=a+b; return; }
      if(a&&b&&typeof a==='object'&&typeof b==='object'){
        Object.keys(b).forEach(function(kk){
          var av=a[kk], bv=b[kk];
          if(typeof bv==='number'){ a[kk]=(typeof av==='number'?av:0)+bv; }
          else if(Array.isArray(bv)){ a[kk]=Array.isArray(av)?[(av[0]||0)+(bv[0]||0),(av[1]||0)+(bv[1]||0),Math.max(av[2]||0,bv[2]||0)]:bv.slice(); }
          else if(av===undefined){ a[kk]=bv; }
        });
      }
    });
  });
  return r;
}
function dpCe(x){x=String(x||"").trim();if(x.toLowerCase()==="airoli")return"Navi Mumbai";return x}
function dpNk(x){return String(x==null?"":x).toLowerCase().replace(/\s+/g," ").trim()}
function dpLedgerRaw(){try{return window.__dpLed?window.__dpLed():null}catch(e){return null}}
function dpLoadLedger(){try{if(window.__dpLoad)window.__dpLoad()}catch(e){}}
function dpMonths(anchor,n){var out=[],y=+anchor.slice(0,4),m=+anchor.slice(5,7);for(var i=0;i<n;i++){var yy=y,mm=m-i;while(mm<1){mm+=12;yy--}out.push(yy+"-"+("0"+mm).slice(-2))}return out.reverse()}
function dpWinMonths(anchor){
 if(String(DP.period).indexOf("m:")===0)return [String(DP.period).slice(2)];
 var n=+DP.period;return dpMonths(anchor,(n===6?6:3));
}
function dpPlabel(){
 if(String(DP.period).indexOf("m:")===0)return dpMonFull(String(DP.period).slice(2));
 return "the last "+(DP.period==="6"?6:3)+" months";
}
function dpMonFull(k){var a=String(k||"").split("-");if(a.length<2)return String(k||"");return DPMN[+a[1]-1]+" "+a[0]}
function dpAll(){
 var v=dpLedgerRaw();if(!v||!v.length)return null;
 var anchor="",rows=[];
 for(var i=1;i<v.length;i++){var x=v[i];if(!x||!x[0])continue;var iso=dpIso(x[0]);if(!iso)continue;var ag=String(x[3]||"").trim();if(!ag)continue;var m=iso.slice(0,7);if(m>anchor)anchor=m;rows.push({d:iso,m:m,ag:ag,ce:dpCe(x[18])})}
 if(!anchor)return null;
 var key=anchor+"|"+DP.period;
 if(DP.cache&&DP.cache.key===key)return DP.cache.data;
 var wm=dpWinMonths(anchor),set={};wm.forEach(function(m){set[m]=1});
 var by={};
 rows.forEach(function(r){if(!set[r.m])return;var k=dpNk(r.ag),o=by[k];
  if(!o){o=by[k]={disp:r.ag,wd:[0,0,0,0,0,0,0],dm:{},tot:0,mon:{},ce:r.ce}}
  var dt=new Date(r.d+"T00:00:00Z");o.wd[(dt.getUTCDay()+6)%7]++;var dd=dt.getUTCDate();o.dm[dd]=(o.dm[dd]||0)+1;o.tot++;o.mon[r.m]=1});
 Object.keys(by).forEach(function(k){by[k].months=Object.keys(by[k].mon).length});
 var data={by:by,anchor:anchor,months:wm};
 DP.cache={key:key,data:data};
 return data;
}
function dpBestA(a){var bi=-1,bn=0,t=[];for(var i=0;i<a.length;i++){if(a[i]>bn){bn=a[i];bi=i;t=[i]}else if(bn>0&&a[i]===bn)t.push(i)}return {i:bi,n:bn,t:t}}
function dpBestD(dm){var ks=Object.keys(dm).map(Number).sort(function(a,b){return a-b}),bi=-1,bn=0,t=[];ks.forEach(function(k){if(dm[k]>bn){bn=dm[k];bi=k;t=[k]}else if(bn>0&&dm[k]===bn)t.push(k)});return {k:bi,n:bn,t:t}}
function dpRoster(){try{return (D&&D.agents)?D.agents:[]}catch(e){return []}}
function dpWho(name){var k=dpNk(name),out={ce:"",tl:""};
 dpRoster().forEach(function(a){if(dpNk(a.name)!==k)return;if(!out.ce&&a.center)out.ce=dpCe(a.center);if(!out.tl&&a.tl&&a.tl!=="Inactive")out.tl=a.tl});
 if(out.length>50000&&mkey){
  var keep=[],cut=0;
  for(var i=0;i<out.length;i++){ var r=out[i];
   if(r[3]==="Activity Dump"&&String(r[20]).slice(0,7)!==mkey){ cut++; continue; }
   keep.push(r); }
  if(cut&&keep.length<out.length){ out=keep; window.__mccCutAct=cut; }
 }
 return out;
}
function dpInCe(ce){var c=String(ce||"All");return !c||c==="All"}
function dpSameCe(a,b){return String(a||"").toLowerCase()===String(b||"").toLowerCase()}
function dpRowsAll(ce){
 var A=dpAll();if(!A)return null;var out=[],seen={},anyCe=dpInCe(ce);
 dpRoster().forEach(function(a){var nm=String(a.name||"").trim();if(!nm)return;var k=dpNk(nm);if(seen[k])return;
  if(!anyCe&&!dpSameCe(dpCe(a.center),ce))return;seen[k]=1;
  var o=A.by[k];if(!o)return;
  out.push({ag:nm,ce:dpCe(a.center)||o.ce,tl:(a.tl&&a.tl!=="Inactive")?a.tl:"",wd:o.wd,dm:o.dm,tot:o.tot,months:o.months})});
 Object.keys(A.by).forEach(function(k){if(seen[k])return;var o=A.by[k];
  if(!anyCe&&!dpSameCe(o.ce,ce))return;
  out.push({ag:o.disp,ce:o.ce,tl:"",wd:o.wd,dm:o.dm,tot:o.tot,months:o.months,offRoster:true})});
 return out;
}
function dpSentence(r){
 var w=dpBestA(r.wd),d2=dpBestD(r.dm);
 var s='Most sales on '+DPWDF[w.i]+' - '+w.n+(w.n===1?' sale':' sales')+'.';
 if(d2.k>0)s+=' Best date: the '+dpOrd(d2.k)+' - '+d2.n+(d2.n===1?' sale':' sales')+'.';
 return s;
}
function dpCard(r){
 var w=dpBestA(r.wd),mx=Math.max.apply(null,r.wd)||1;
 var bars=DPWD.map(function(lbl,i){var n=r.wd[i],top=(n>0&&n===mx);
  return '<div class="dpw'+(top?' on':'')+'"><div class="dpwb"><i style="height:'+(n?Math.max(8,Math.round(n/mx*100)):0)+'%"></i></div><span>'+lbl+'</span><b>'+n+'</b></div>'}).join("");
 return '<div class="dpc">'
  +'<div class="dpcn"><a class="dplnk" data-ag="'+esc(r.ag)+'">'+esc(r.ag)+'</a></div>'
  +'<div class="dpcs">'+esc(r.ce)+(r.tl?' \u00b7 '+esc(r.tl):(r.offRoster?' \u00b7 TL not in the sheet':''))+'</div>'
  +'<div class="dpwd">'+bars+'</div>'
  +'<p class="dpct">'+esc(dpSentence(r))+'</p>'
  +'<div class="dpcf"><b>'+r.tot+'</b> sales <span>\u00b7</span> '+r.months+' of '+DP.nm+(DP.nm===1?' month':' months')+' with a sale</div>'
  +'</div>';
}
function dpSortIn(a,b){
 if(DP.sort==="pat"){var ma=Math.max.apply(null,a.wd),mb=Math.max.apply(null,b.wd);return mb-ma||b.tot-a.tot||a.ag.localeCompare(b.ag)}
 if(DP.sort==="name")return a.ag.localeCompare(b.ag);
 return b.tot-a.tot||a.ag.localeCompare(b.ag);
}
function dpCards(rows,ce){
 var groups={},order=[];
 rows.forEach(function(r){var ck=r.ce||"(no centre)";
  if(!groups[ck]){groups[ck]={ce:ck,tls:{},order:[]};order.push(ck)}
  var g=groups[ck],tk=r.tl||"No TL in the sheet";
  if(!g.tls[tk]){g.tls[tk]=[];g.order.push(tk)}
  g.tls[tk].push(r)});
 order.sort(function(a,b){return a.localeCompare(b)});
 var h='';
 order.forEach(function(ck){var g=groups[ck];
  var tls=g.order.slice().sort(function(x,y){var sx=g.tls[x].reduce(function(s,r){return s+r.tot},0),sy=g.tls[y].reduce(function(s,r){return s+r.tot},0);return sy-sx||x.localeCompare(y)});
  var n=tls.reduce(function(s,t){return s+g.tls[t].length},0);
  h+='<section class="dpg"><div class="dpgc">'+esc(ck)+'<span>'+n+' agent'+(n===1?'':'s')+' with a sale</span></div>';
  tls.forEach(function(tk){
   h+='<div class="dpgt">'+esc(tk)+'</div><div class="dpgrid">';
   g.tls[tk].slice().sort(dpSortIn).forEach(function(r){h+=dpCard(r)});
   h+='</div>'});
  h+='</section>'});
 var rosterN=0,anyCe=dpInCe(ce);
 dpRoster().forEach(function(a){if(!anyCe&&!dpSameCe(dpCe(a.center),ce))return;if(String(a.name||"").trim())rosterN++});
 var rest=rosterN-rows.length;
 if(rest>0)h+='<p class="dpfoot">Only agents with at least one sale in '+dpPlabel()+' are shown. The other '+rest+' agent'+(rest===1?'':'s')+' in this centre had no sale in the window, so there is no day pattern for them yet.</p>';
 return h;
}
function dpWinTxt(A){
 if(!A||!A.months||!A.months.length)return "";
 if(A.months.length===1)return dpMonFull(A.months[0]);
 return dpMon(A.months[0])+" to "+dpMon(A.months[A.months.length-1]);
}
function dpHeader(ce,tls,mons){
 var A=dpAll();if(!A)return "";
 var ceTxt=dpInCe(ce)?"All centres":String(ce);
 return '<h3>\ud83d\udcca Day Pattern</h3>'
  +'<p class="dpsub">Which days each agent closes sales, from the Sales Report ledger. Showing <b>'+dpWinTxt(A)+'</b> for <b>'+esc(ceTxt)+(DP.tl!=="All"?' \u00b7 '+esc(DP.tl):'')+'</b>. These are actual sales counts, not a forecast.</p>'
  +'<div class="dpbar">'
  +'<label class="dpsel">Period<select id="dpper"><optgroup label="Range">'+[["3","Last 3 months"],["6","Last 6 months"]].map(function(o){return '<option value="'+o[0]+'"'+(DP.period===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")+'</optgroup><optgroup label="One month">'+mons.map(function(m){return '<option value="m:'+m+'"'+(DP.period==="m:"+m?" selected":"")+'>'+dpMonFull(m)+'</option>'}).join("")+'</optgroup></select></label>'
  +'<label class="dpsel">Team Leader<select id="dptl">'+['<option value="All"'+(DP.tl==="All"?" selected":"")+'>All TLs</option>'].concat(tls.map(function(t){return '<option value="'+esc(t)+'"'+(DP.tl===t?" selected":"")+'>'+esc(t)+'</option>'})).join("")+'</select></label>'
  +'<label class="dpsel">Sort agents<select id="dpsort">'+[["tot","Total sales (most first)"],["pat","Strongest day pattern"],["name","Name (A to Z)"]].map(function(o){return '<option value="'+o[0]+'"'+(DP.sort===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")+'</select></label>'
  +'</div>';
}
function RDPBox(box,ce){
 if(!box)return;
 if(!dpLedgerRaw()){
  dpLoadLedger();
  if(DP.timer){clearTimeout(DP.timer);DP.timer=null}
  DP.polls=(DP.polls||0)+1;
  if(DP.polls<30)DP.timer=setTimeout(function(){DP.timer=null;try{if(box&&box.isConnected)RDPBox(box,ce)}catch(e){}},1500);
  box.innerHTML='<div class="mnote"><span class="hubsk w70"></span><span class="hubsk w50" style="margin-top:6px"></span></div>';return;
 }
 DP.polls=0;
 var A0=dpAll();DP.nm=(A0&&A0.months)?A0.months.length:1;
 var rows=dpRowsAll(ce)||[];
 var mons=dpMonths(A0.anchor,24).slice().reverse();
 if(DP.period!=="3"&&DP.period!=="6"&&(String(DP.period).indexOf("m:")!==0||mons.indexOf(DP.period.slice(2))<0))DP.period="3";
 var tls=[];(function(){var seen={};rows.forEach(function(r){var t=r.tl||"No TL in the sheet";if(!seen[t]){seen[t]=1;tls.push(t)}});tls.sort(function(a,b){return a.localeCompare(b)})})();
 if(DP.tl!=="All"&&tls.indexOf(DP.tl)<0)DP.tl="All";
 if(DP.tl!=="All")rows=rows.filter(function(r){return (r.tl||"No TL in the sheet")===DP.tl});
 if(!rows.length){box.innerHTML='<div class="mnote">No agent in this centre has a sale in these months yet, so there is no pattern to show.</div>';return}
 box.setAttribute("data-done","1");
 box.innerHTML=dpHeader(ce,tls,mons)+dpCards(rows,ce);
 var pe=document.getElementById("dpper");if(pe)pe.onchange=function(){DP.period=this.value;DP.cache=null;RDPBox(box,ce)};
 var so=document.getElementById("dpsort");if(so)so.onchange=function(){DP.sort=this.value;RDPBox(box,ce)};
 var tl=document.getElementById("dptl");if(tl)tl.onchange=function(){DP.tl=this.value;RDPBox(box,ce)};
}
function dpPopEl(){var p=document.getElementById("dpPop");if(p)return p;
 p=document.createElement("div");p.id="dpPop";p.hidden=true;
 p.innerHTML='<div class="dpbg"></div><div class="dpcard"><button class="dpx" aria-label="Close">\u2715</button><div id="dpBody"></div></div>';
 document.body.appendChild(p);
 p.querySelector(".dpbg").onclick=function(){p.hidden=true};
 p.querySelector(".dpx").onclick=function(){p.hidden=true};
 return p;
}
function dpOpen(name){
 var A=dpAll();if(!A)return;var o=A.by[dpNk(name)],who=dpWho(name),p=dpPopEl(),body=p.querySelector("#dpBody");
 if(!o){body.innerHTML='<h3>'+esc(name)+'</h3><p class="dpnote">No sale in '+dpPlabel()+' of the Sales Report ledger, so there is no day pattern for this agent yet.</p>';p.hidden=false;return}
 var w=dpBestA(o.wd),d2=dpBestD(o.dm),maxw=Math.max.apply(null,o.wd)||1;
 var bars=DPWD.map(function(nm,i){var n=o.wd[i];return '<div class="dpb"><span class="dpbl">'+nm+'</span><span class="dpbt"><i style="width:'+Math.round(n/maxw*100)+'%"></i></span><b>'+n+'</b></div>'}).join("");
 var cells=[];
 for(var k=1;k<=31;k++){var n=o.dm[k]||0;cells.push('<div class="dpd'+(n?"":" z")+((d2.k===k&&n)?" best":"")+'"><span>'+k+'</span><b>'+(n||"\u00b7")+'</b></div>')}
 body.innerHTML='<h3>'+esc(name)+'</h3><p class="dpnote">'+esc(who.ce||o.ce||"")+(who.tl?" \u00b7 TL "+esc(who.tl):"")+' \u00b7 '+(A.months.length===1?dpMonFull(A.months[0]):dpPlabel()+' ('+dpWinTxt(A)+')')+'</p>'
  +'<div class="dptop"><div><small>Sales in '+dpPlabel()+'</small><b>'+o.tot+'</b></div><div><small>Months with a sale</small><b>'+o.months+' of '+A.months.length+'</b></div><div><small>Best day</small><b>'+(w.i>=0?DPWDF[w.i]+" \u00b7 "+w.n:"-")+'</b></div><div><small>Best date</small><b>'+(d2.k>0?(dpOrd(d2.k)+" \u00b7 "+d2.n):"-")+'</b></div></div>'
  +'<h4>Sales by day of week</h4>'+bars
  +'<h4>Sales by date of month</h4><div class="dpgrid">'+cells.join("")+'</div>'
  +'<p class="dpnote">Actual counts from the Sales Report ledger. This is what happened, not a forecast.</p>';
 p.hidden=false;
}
document.addEventListener("click",function(e){var a=e.target.closest?e.target.closest(".dplnk"):null;if(!a)return;e.preventDefault();dpOpen(a.getAttribute("data-ag"))});
(function(){var s2=document.createElement("style");s2.id="dpCss";s2.textContent=
'#dpx h3{margin:0 0 4px;font-size:1.12rem}'
+'#dpx .dpsub{margin:0 0 14px;font-size:.8rem;line-height:1.5;color:var(--mute)}'
+'#dpx .dpsub b{color:var(--ink)}'
+'#dpx .dpbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 18px}'
+'#dpx .dpseg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}'
+'#dpx .dpseg button{border:0;background:var(--card);color:var(--ink);font:inherit;font-size:.78rem;font-weight:600;padding:7px 13px;cursor:pointer}'
+'#dpx .dpseg button.on{background:var(--a2,#7c3aed);color:#fff}'
+'#dpx .dpsel{display:inline-flex;align-items:center;gap:7px;font-size:.72rem;font-weight:700;color:var(--mute);white-space:nowrap}'
+'#dpx .dpsel select{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:7px 10px;font:inherit;font-size:.78rem;font-weight:600}'
+'#dpx .dpg{margin:0 0 26px}'
+'#dpx .dpgc{font-size:.9rem;font-weight:800;letter-spacing:.4px;text-transform:uppercase;color:var(--ink);padding:0 0 7px;border-bottom:2px solid var(--line);margin-bottom:14px;display:flex;align-items:baseline;gap:8px}'
+'#dpx .dpgc span{font-size:.64rem;font-weight:600;text-transform:none;letter-spacing:0;color:var(--mute)}'
+'#dpx .dpgt{font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--mute);margin:0 0 8px}'
+'#dpx .dpgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(238px,1fr));gap:12px;margin-bottom:18px}'
+'#dpx .dpc{border:1px solid var(--line);border-radius:14px;padding:12px 13px;background:var(--card);display:flex;flex-direction:column;gap:8px}'
+'#dpx .dpcn{font-weight:800;font-size:.9rem;line-height:1.25}'
+'#dpx .dpcs{font-size:.66rem;color:var(--mute);font-weight:600;margin-top:-5px}'
+'#dpx .dpwd{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;align-items:end;margin-top:2px}'
+'#dpx .dpw{text-align:center}'
+'#dpx .dpwb{height:38px;display:flex;align-items:flex-end;justify-content:center;background:var(--line);border-radius:5px;overflow:hidden}'
+'#dpx .dpwb i{display:block;width:100%;background:var(--mute);border-radius:5px 5px 0 0;opacity:.55}'
+'#dpx .dpw.on .dpwb i{background:var(--a2,#7c3aed);opacity:1}'
+'#dpx .dpw span{display:block;font-size:.54rem;color:var(--mute);font-weight:700;margin-top:3px}'
+'#dpx .dpw b{display:block;font-size:.72rem;font-variant-numeric:tabular-nums;line-height:1.3}'
+'#dpx .dpw.on b{color:var(--a2,#7c3aed)}'
+'#dpx .dpct{margin:0;font-size:.74rem;line-height:1.5;color:var(--ink)}'
+'#dpx .dpcf{font-size:.66rem;color:var(--mute);font-weight:700;border-top:1px dashed var(--line);padding-top:7px}'
+'#dpx .dpcf b{color:var(--ink);font-size:.82rem}'
+'#dpx .dpcf span{opacity:.55}'
+'#dpx .dpfoot{margin:2px 0 0;font-size:.72rem;color:var(--mute);font-weight:600;border-top:1px solid var(--line);padding-top:10px}'
+'#dpx .dpnote,.dpnote{font-size:.72rem;color:var(--mute);font-weight:600}'
+'.dplnk{color:var(--a2,#7c3aed);font-weight:800;text-decoration:none;cursor:pointer}.dplnk:hover{text-decoration:underline}'
+'#dpPop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center}'
+'#dpPop[hidden]{display:none}'
+'#dpPop .dpbg{position:absolute;inset:0;background:rgba(15,23,42,.45)}'
+'#dpPop .dpcard{position:relative;background:var(--card,#fff);color:var(--ink);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.35);width:min(760px,94vw);max-height:88vh;overflow:auto;padding:18px 20px}'
+'#dpPop .dpx{position:absolute;top:10px;right:12px;border:0;background:transparent;font-size:1rem;cursor:pointer;color:var(--mute)}'
+'#dpPop h3{margin:0 0 2px;font-size:1.05rem}#dpPop h4{margin:14px 0 6px;font-size:.78rem;text-transform:uppercase;letter-spacing:.5px;color:var(--mute)}'
+'#dpPop .dptop{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:10px 0}'
+'#dpPop .dptop>div{border:1px solid var(--line);border-radius:12px;padding:8px 10px;background:var(--card)}'
+'#dpPop .dptop small{display:block;font-size:.6rem;text-transform:uppercase;letter-spacing:.4px;color:var(--mute);font-weight:700}'
+'#dpPop .dptop b{font-size:1.05rem}'
+'#dpPop .dpb{display:grid;grid-template-columns:38px 1fr 34px;gap:8px;align-items:center;margin:3px 0}'
+'#dpPop .dpbl{font-size:.74rem;font-weight:700;color:var(--mute)}'
+'#dpPop .dpbt{height:10px;border-radius:6px;background:var(--line);overflow:hidden}'
+'#dpPop .dpbt i{display:block;height:100%;background:var(--a2,#7c3aed)}'
+'#dpPop .dpb b{font-size:.78rem;text-align:right;font-variant-numeric:tabular-nums}'
+'#dpPop .dpgrid{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:4px}'
+'#dpPop .dpd{border:1px solid var(--line);border-radius:6px;padding:5px 0 4px;text-align:center;font-size:.58rem;line-height:1.15;color:var(--mute)}'
+'#dpPop .dpd b{display:block;font-size:.76rem;color:var(--ink);margin-top:1px}'
+'#dpPop .dpd.z{opacity:.45}'
+'#dpPop .dpd.best{border-color:var(--a2,#7c3aed);background:rgba(124,58,237,.13)}'
+'@media(max-width:900px){#dpx .dpgrid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}}'
+'@media(max-width:640px){#dpPop .dpgrid{grid-template-columns:repeat(8,minmax(0,1fr))}#dpPop .dpcard{padding:14px}#dpx .dpgrid{grid-template-columns:1fr}}';
document.head.appendChild(s2)})();
window.__dpRender=function(box,ce){try{RDPBox(box,ce)}catch(e){try{box.innerHTML='<div class="mnote">The day pattern could not be drawn: '+esc(String((e&&e.message)||e))+'</div>'}catch(e2){}}};
$("sl").innerHTML=SP.map(function(p,i){return'<section id="s'+i+'" hidden><div class="g">'+p[2]+'</div></section>'}).join("");
$("tabs").innerHTML=[7,0,1,2,3,4,5,6,8].map(function(i){return'<button data-i="'+i+'">'+SP[i][0]+'</button>'}).join("");
Array.prototype.forEach.call($("tabs").children,function(b){b.onclick=function(){cur=+b.dataset.i;render()}});
/* b229: init par hi user ka last page kholo - pehle Overview girta tha (Vikas ka main bug) */
try{var _lt=null;try{_lt=localStorage.getItem('hubLastTab')||sessionStorage.getItem('rnPage')}catch(e){}
 if(_lt&&_lt!=='Overview'){for(var _i=0;_i<$("tabs").children.length;_i++){var _b=$("tabs").children[_i];if(_b.textContent.trim()===_lt){cur=+_b.dataset.i;break}}}
}catch(e){}
/* b230: render() kabhi Overview par na gire - agar saved page hai to usi ko dikhao */
(function(){var _r0=render;render=function(){_r0();try{var w=null;try{w=localStorage.getItem('hubLastTab')||sessionStorage.getItem('rnPage')}catch(e){}
 if(!w||w==='Overview')return;var t=$("tabs").children,idx=-1;for(var i=0;i<t.length;i++){if(t[i].textContent.trim()===w){idx=+t[i].dataset.i;break}}
 if(idx>=0&&cur!==idx){cur=idx;_r0()}}catch(e){}};})();
$("ai").oninput=function(){if(!D)return;var v=$("ai").value,a=D.agents.filter(function(x){return akey(x)===v})[0];if(a){AG=a;R0()}};
$("as").oninput=function(){if(D)R2()};
$("ti").oninput=function(){if(!D)return;var v=$("ti").value;if(D.agents.some(function(a){return a.tl===v})){TLC=v;RT()}};

var INK="#fff",MUTE="#999",GRID="rgba(255,255,255,.1)";
var TH=[
{n:"🌙 Midnight",d:1,bg:"#05060a",card:"#0e1118",line:"#252a38",ink:"#eef1f8",mute:"#9aa3b8",inp:"#131722",th:"#161b28",g:"#22c55e",r:"#ff5c5c",a1:"#38bdf8",a2:"#a78bfa",a3:"#f472b6"},
{n:"💜 Purple Neon",d:1,bg:"radial-gradient(1000px 600px at 10% 0%,#2e1a74,transparent 60%),radial-gradient(900px 600px at 100% 100%,#7a1f55,transparent 60%),#190f3d",card:"rgba(255,255,255,.07)",line:"rgba(255,255,255,.14)",ink:"#ffffff",mute:"#cdbfe6",inp:"rgba(10,8,40,.6)",th:"#2a1a63",g:"#ADFF2F",r:"#ff6b6b",a1:"#00e5ff",a2:"#ff4fd8",a3:"#ffd23f"},
{n:"🌊 Ocean Blue",d:1,bg:"linear-gradient(160deg,#03111e,#0a2c4d 70%,#0b3a63)",card:"rgba(255,255,255,.06)",line:"rgba(120,190,255,.2)",ink:"#eaf6ff",mute:"#9cc4e4",inp:"rgba(3,17,30,.7)",th:"#0e3558",g:"#34f5c5",r:"#ff7a7a",a1:"#00c6ff",a2:"#3b82f6",a3:"#00f5d4"},
{n:"💎 Emerald",d:1,bg:"linear-gradient(160deg,#04120d,#0a2b1d 70%,#0f3d29)",card:"rgba(255,255,255,.06)",line:"rgba(110,231,183,.2)",ink:"#eafff5",mute:"#9fd8bf",inp:"rgba(4,18,13,.7)",th:"#0f3a28",g:"#7CFC9A",r:"#ff7a7a",a1:"#2ee59d",a2:"#00b894",a3:"#c6ff00"},
{n:"🌇 Sunset",d:1,bg:"linear-gradient(160deg,#1a0808,#3b1408 70%,#5a1d0a)",card:"rgba(255,255,255,.06)",line:"rgba(255,170,100,.2)",ink:"#fff4ea",mute:"#e0b79c",inp:"rgba(26,8,8,.7)",th:"#4d1a0c",g:"#a3e635",r:"#ff5c5c",a1:"#ff7a18",a2:"#ff3d71",a3:"#ffd23f"},
{n:"👑 Royal Gold",d:1,bg:"linear-gradient(160deg,#080a18,#12163a 70%,#1c1a4a)",card:"rgba(255,255,255,.06)",line:"rgba(245,197,66,.25)",ink:"#fffaf0",mute:"#d6c9a0",inp:"rgba(8,10,24,.7)",th:"#1d2150",g:"#9ae66e",r:"#ff6b6b",a1:"#f5c542",a2:"#ff9f1c",a3:"#b794f6"},
{n:"🌸 Rose Pink",d:1,bg:"linear-gradient(160deg,#1c0814,#3a0f2a 70%,#4e1438)",card:"rgba(255,255,255,.06)",line:"rgba(255,150,200,.22)",ink:"#fff0f7",mute:"#e3b3cc",inp:"rgba(28,8,20,.7)",th:"#521a3b",g:"#86efac",r:"#ff6b81",a1:"#ff6ec7",a2:"#ff9a9e",a3:"#a78bfa"},
{n:"✨ Aurora",d:1,bg:"radial-gradient(900px 600px at 0% 0%,#0b3b3f,transparent 60%),radial-gradient(900px 600px at 100% 100%,#3a1b6b,transparent 60%),#07151d",card:"rgba(255,255,255,.06)",line:"rgba(160,255,240,.18)",ink:"#effffd",mute:"#a8d8d2",inp:"rgba(7,21,29,.7)",th:"#123c45",g:"#5eead4",r:"#ff7a8a",a1:"#5eead4",a2:"#a78bfa",a3:"#f0abfc"},
{n:"☀️ Light Clean",d:0,bg:"#f3f5fa",card:"#ffffff",line:"#e1e6f0",ink:"#172033",mute:"#667085",inp:"#ffffff",th:"#eaf0fb",g:"#16a34a",r:"#dc2626",a1:"#2563eb",a2:"#7c3aed",a3:"#ec4899"},
{n:"🎀 Light Pastel",d:0,bg:"linear-gradient(160deg,#fff1f2,#eef6ff 60%,#f1fff6)",card:"rgba(255,255,255,.85)",line:"#e6e1ee",ink:"#2a2240",mute:"#756b8c",inp:"#ffffff",th:"#f1e9fb",g:"#15803d",r:"#e11d48",a1:"#f43f5e",a2:"#8b5cf6",a3:"#06b6d4"},
{n:"🍭 Candy Pop",d:0,bg:"linear-gradient(135deg,#ffe0f0,#fff4c9 45%,#d5f6ff)",card:"rgba(255,255,255,.88)",line:"#f3c6e0",ink:"#2b1646",mute:"#7a5c93",inp:"#ffffff",th:"#ffe3f3",g:"#0f9d58",r:"#e11d48",a1:"#ff3d9a",a2:"#ffb300",a3:"#00b8d9"},
{sf:"#1a0d2e",n:"🌆 Cyberpunk",d:1,bg:"radial-gradient(900px 600px at 0% 0%,#3a0b5e,transparent 60%),radial-gradient(900px 600px at 100% 100%,#00394d,transparent 60%),#0a0614",card:"rgba(255,255,255,.06)",line:"rgba(255,0,200,.3)",ink:"#fdf6ff",mute:"#d3b8ea",inp:"rgba(10,6,20,.7)",th:"#2a0d4a",g:"#39ff88",r:"#ff6b85",a1:"#ff00c8",a2:"#00e5ff",a3:"#fff200"},
{n:"🌴 Tropical",d:0,bg:"linear-gradient(160deg,#d9fff0,#fff3d1 55%,#ffe0d6)",card:"rgba(255,255,255,.9)",line:"#bfe8d6",ink:"#0f3b2e",mute:"#4f7a6b",inp:"#ffffff",th:"#d4f5e6",g:"#0e9f6e",r:"#e11d48",a1:"#00b894",a2:"#ff7a18",a3:"#ff3d71"},
{sf:"#13163d",n:"🌌 Galaxy",d:1,bg:"radial-gradient(1000px 700px at 80% 0%,#3b2a8f,transparent 60%),radial-gradient(800px 600px at 0% 100%,#0e4a8a,transparent 60%),#070a1f",card:"rgba(255,255,255,.06)",line:"rgba(170,160,255,.25)",ink:"#f1f0ff",mute:"#b5b3e6",inp:"rgba(7,10,31,.7)",th:"#1b1e54",g:"#6ee7b7",r:"#ff8aa5",a1:"#7c8cff",a2:"#c084fc",a3:"#22d3ee"},
{sf:"#2b100a",n:"🔥 Lava",d:1,bg:"linear-gradient(160deg,#140404,#4a0d06 55%,#7a1a05)",card:"rgba(255,255,255,.06)",line:"rgba(255,120,60,.3)",ink:"#fff3ea",mute:"#f0b79a",inp:"rgba(20,4,4,.7)",th:"#5a1608",g:"#b6ff5a",r:"#ff9a9a",a1:"#ff3d00",a2:"#ffb300",a3:"#ff2e63"},
{n:"🍃 Mint Fresh",d:0,bg:"linear-gradient(160deg,#e6fff6,#eaf6ff)",card:"#ffffff",line:"#cfeee6",ink:"#123a35",mute:"#55807a",inp:"#ffffff",th:"#dff7f0",g:"#0f9d58",r:"#dc2626",a1:"#14b8a6",a2:"#3b82f6",a3:"#84cc16"},
{n:"🫧 Bubblegum",d:0,bg:"linear-gradient(135deg,#ffd6f2,#d9e4ff 50%,#d5fff0)",card:"rgba(255,255,255,.88)",line:"#e6d3f5",ink:"#34174f",mute:"#7f5fa0",inp:"#ffffff",th:"#f3e4ff",g:"#0f9d58",r:"#e11d48",a1:"#ff5bc8",a2:"#7c6cff",a3:"#28d7c4"},
{sf:"#150a30",n:"🗼 Neon Tokyo",d:1,bg:"linear-gradient(160deg,#0b0420,#1a0638 55%,#2b0a4a)",card:"rgba(255,255,255,.06)",line:"rgba(0,255,200,.28)",ink:"#f5fffb",mute:"#a9e8d8",inp:"rgba(11,4,32,.7)",th:"#2a0e52",g:"#5dff9a",r:"#ff7a9c",a1:"#00ffc6",a2:"#ff2bd6",a3:"#ffe14d"},
{sf:"#16152b",n:"🌈 Rainbow Dark",d:1,bg:"linear-gradient(120deg,#0a0a12,#12102a 50%,#0a1a22)",card:"rgba(255,255,255,.07)",line:"rgba(255,255,255,.18)",ink:"#ffffff",mute:"#b8bcd0",inp:"rgba(10,10,18,.7)",th:"#1c1b3a",g:"#2ee6a6",r:"#ff7070",a1:"#ff4d4d",a2:"#ffd400",a3:"#2ee6a6"},
{sf:"#062f38",n:"🦚 Peacock",d:1,bg:"linear-gradient(160deg,#021a1f,#053b45 60%,#2a0f55)",card:"rgba(255,255,255,.06)",line:"rgba(0,212,200,.28)",ink:"#eafffd",mute:"#9fd6d2",inp:"rgba(2,26,31,.7)",th:"#0b4650",g:"#5dffc0",r:"#ff8a8a",a1:"#00d4c8",a2:"#7b5cff",a3:"#ff9f43"},
{n:"🍊 Orange Sorbet",d:0,bg:"linear-gradient(135deg,#fff1e0,#ffe0ec,#f1e6ff)",card:"rgba(255,255,255,.9)",line:"#f5d7c4",ink:"#3a1d12",mute:"#8a5a44",inp:"#ffffff",th:"#ffe9d6",g:"#0f9d58",r:"#dc2626",a1:"#ff7a18",a2:"#ff3d71",a3:"#8b5cf6"}
];
function applyTheme(i){
  var t=TH[i],r=document.documentElement.style;
  ["bg","card","line","ink","mute","inp","th","g","r","a1","a2","a3"].forEach(function(k){r.setProperty("--"+k,t[k])});
  r.setProperty("--zb",t.d?"rgba(148,163,184,.06)":"rgba(100,116,139,.05)");r.setProperty("--sel",t.d?"rgba(255,255,255,.07)":"rgba(0,0,0,.05)");r.colorScheme=t.d?"dark":"light";document.documentElement.classList.toggle("dk",!!t.d);
  INK=t.ink;MUTE=t.mute;GRID=t.d?"rgba(255,255,255,.1)":"rgba(0,0,0,.09)";
  Array.prototype.forEach.call($("thm").children,function(b,j){b.className=j===i?"on":""});$("thn").textContent="Theme: "+t.n;
  try{localStorage.setItem("agent_theme",i)}catch(e){}
  if(D)render();
}
$("thm").innerHTML=TH.map(function(t,i){return'<button data-i="'+i+'" title="'+t.n+'" aria-label="'+t.n+'" style="background:linear-gradient(135deg,'+t.a1+','+t.a2+','+t.a3+')"></button>'}).join("");
Array.prototype.forEach.call($("thm").children,function(b){b.onclick=function(){applyTheme(+b.dataset.i)}});
var ti0=0;try{ti0=+localStorage.getItem("agent_theme")||0}catch(e){}if(!TH[ti0])ti0=0;applyTheme(ti0);


/* ---------- centre boxes on every dashboard page ---------- */
/* ---------- zero-sale agent names popup (used by every centre box) ---------- */
function ceZeroReg(key,rows,q){try{window.__cz=window.__cz||{};window.__cz[key]={rows:rows||[],q:q||""}}catch(e){}}
function cePop(title,bodyHtml){
 var d=document.getElementById("czPop");
 if(!d){d=document.createElement("dialog");d.id="czPop";d.style.cssText="width:min(720px,94vw);max-height:80vh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:20px";document.body.appendChild(d)}
 d.innerHTML='<div style="display:flex;align-items:baseline;gap:10px;margin-bottom:10px"><h3 style="margin:0;font-size:1.02rem">'+title+'</h3><button id="czClose" style="margin-left:auto;border:1px solid var(--line);background:var(--inp);border-radius:9px;color:var(--ink);padding:6px 12px;cursor:pointer">Close</button></div>'+bodyHtml;
 d.querySelector("#czClose").onclick=function(){d.close();try{if(window.__reFlush)window.__reFlush()}catch(e){}};
 if(!d.open)d.showModal();
 return false
}
function ceZeroOpen(key){
 try{
  var rec=(window.__cz||{})[key]||{rows:[],q:""},rows=rec.rows||[];
  var parts=key.split("|");
  var h='';
  if(rec.q)h+='<div style="border-left:4px solid var(--a2);background:color-mix(in srgb,var(--a2) 8%,transparent);border-radius:9px;padding:9px 11px;font-size:.86rem;line-height:1.45;margin-bottom:12px"><b>Ask '+esc(parts[1]||"")+':</b> '+esc(rec.q)+'</div>';
  h+='<div style="font-size:.78rem;color:var(--mute);margin-bottom:8px">'+rows.length+' agent'+(rows.length===1?'':'s')+' in this team</div>';
  if(rows.length){
   var rs=rows.slice().sort(function(a,b2){return (b2.z?1:0)-(a.z?1:0)||String(a.n).localeCompare(String(b2.n))});
   h+='<div class="wrap"><table><thead><tr><th>Agent</th><th>Connected calls</th><th>Sales</th><th>At zero</th><th>Last lead</th><th>Last sale</th></tr></thead><tbody>';
   rs.forEach(function(r){h+='<tr><td>'+esc(r.n)+'</td><td>'+esc(String(r.c))+'</td><td>'+esc(String(r.s))+'</td><td>'+(r.z?'<b style="color:var(--p6)">zero</b>':'no')+'</td><td>'+esc(r.ll||'-')+'</td><td>'+esc(r.ls||'-')+'</td></tr>'});
   h+='</tbody></table></div>';
  }else h+='<div style="font-size:.85rem;color:var(--mute)">No agents found for this TL in the loaded data.</div>';
  return cePop(esc(parts[0]||"")+' \u00b7 '+esc(parts[1]||""),h);
 }catch(e){}
 return false
}
function ceCardOpen(scopeId,ce){
 try{
  var host=document.getElementById(scopeId);
  var card=host?host.querySelector('[data-ce="'+String(ce).replace(/"/g,'')+'"]'):null;
  if(!card)return false;
  var h='<div style="font-size:.9rem;line-height:1.45">'+card.innerHTML.replace(/<button[\s\S]*?<\/button>/g,'')+'</div>';
  try{var tls=(window.__cz||{})[ce+'|*'];(tls&&tls.tls||[]).forEach(function(t2,i2){if(i2===0)h+='<div style="margin-top:14px;font-size:.74rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--mute)">Open a TL</div><div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:7px">';h+='<button onclick="ceZeroOpen(decodeURIComponent(\''+encodeURIComponent(ce+'|'+t2)+'\'))" style="font:inherit;font-size:.82rem;border:1px solid var(--line);background:var(--inp);color:var(--ink);border-radius:99px;padding:5px 12px;cursor:pointer">'+esc(t2)+'</button>';if(i2===tls.tls.length-1)h+='</div>'})}catch(e){}
  return cePop(esc(ce)+' \u00b7 centre detail',h);
 }catch(e){}
 return false
}
try{window.ceZeroReg=ceZeroReg;window.ceZeroOpen=ceZeroOpen;window.ceCardOpen=ceCardOpen;window.cePop=cePop}catch(e){}
function dCeRows(){
 try{var o=groups(FS,function(a){return a.center},"byCenter",F);return o||[]}catch(e){return []}
}
function dCeTl(ce){
 try{var m={};(F||[]).forEach(function(a){if(a.center===ce&&a.tl&&a.tl!=="Inactive")m[a.tl]=(m[a.tl]||0)+1});
 var ks=Object.keys(m).sort(function(a,b){return m[b]-m[a]||String(a).localeCompare(String(b))});return ks}catch(e){return []}
}
function dCeHead(title,ce,row){
 try{
  if(title==="Zero This Month")return {v:String(row?row.z:0),lab:"agents at zero sales this month"};
  if(title==="Tenure Wise"){var n=0;(F||[]).forEach(function(a){if(a.center===ce&&a.v[K]!==null&&emp(a,K)&&a.v[K]>=5)n++});return {v:String(n),lab:"agents with 5 or more sales"}}
  if(title==="Agent Wise"){var c=0;(F||[]).forEach(function(a){if(a.center===ce&&a.v[K]!==null&&emp(a,K)&&a.v[K]>0)c++});return {v:String(c),lab:"agents who sold at least one"}}
  if(title==="Agent Report")return {v:row?(row.p?r1(row.p):"-"):"-",lab:"sales per agent with data"};
  if(title==="Center Wise")return {v:String(row?row.z:0),lab:"agents at zero sales this month"};
  if(title==="Sales Report"){var sold=0;(F||[]).forEach(function(a){if(a.center===ce&&a.v[K]!==null&&emp(a,K)&&a.v[K]>0)sold++});return {v:String(sold),lab:"agents who sold at least one"};}
  if(title==="TL Wise"){var t=dCeTl(ce);return {v:String(t.length),lab:t.length===1?"team leader in this centre":"team leaders in this centre"}}
  if(title==="Day-wise Report")return {v:row?String(row.c||0):"-",lab:"agents with month data (pick a date for the day view)"};
  if(title==="Overview")return {v:row?(row.p?r1(row.p):"-"):"-",lab:"sales per agent with data"};
  if(title==="Agent Growth Tracker")return {v:row?String(row.c||0):"-",lab:"agents with month data"};
 }catch(e){}
 return {v:row&&row.s!=null?String(row.s):"-",lab:"sales this month (roster)"};
}
function dCeQuestion(title,ce,row){
 try{
  if(title==="Zero This Month")return "Who sits with "+(row?row.z:0)+" zero-sales agents in "+ce+" this week, and what is the plan for each?";
  if(title==="Tenure Wise")return "In "+ce+", are the newest agents getting the easiest leads? Who checks that?";
  if(title==="TL Wise"){var t=dCeTl(ce);return t.length?"Which TL in "+ce+" owns the gap - "+t.slice(0,2).join(", ")+" - and on which number?":"No TL name sits with "+ce+" in the roster - who is accountable for it?"}
  if(title==="Center Wise")return "Is "+ce+" short because of fewer agents or weaker sales per agent? Which one is it this month?";
  if(title==="Agent Report")return "Which agent in "+ce+" needs a sit-down first, and on which number?";
  if(title==="Agent Wise")return "What is the one thing that would lift "+ce+" next month, and who owns it?";
  if(title==="Sales Report")return "Does "+ce+"'s ledger total match what the report files say for it? If not, which one is wrong?";
  if(title==="Day-wise Report")return "Which day did "+ce+" fall behind, and what happened that day?";
  if(title==="Agent Growth Tracker")return "How many agents did "+ce+" add this month, and how many of them have sold?";
 }catch(e){}
 return "Is "+ce+" ahead or behind its own normal this month, and who owns it?";
}
function dCeGo(ce){
 try{var s=document.getElementById("fc");if(s){var hit=[].slice.call(s.options).filter(function(o){return o.value===ce})[0];if(hit)s.value=ce;else s.value=""}}catch(e){}
 try{render()}catch(e){}
 try{if(typeof salesPull==="function"&&SP[cur]&&SP[cur][0]==="Sales Report")salesPull()}catch(e){}
 try{var el=document.getElementById("dces");if(el)el.scrollIntoView({behavior:"smooth",block:"start"})}catch(e){}
 return false
}
try{window.dCeGo=dCeGo}catch(e){}
function dCeQs(title,ce,r,tls){
 var q=[];var n=r?r.l.length:0,z=r?r.z:0,sl=r?r.s:0,ls=(r&&r.ls!=null)?r.ls:null,c=r?(r.c||0):0,p=(r&&r.p)?r.p:0;
 var pct=(n&&c)?Math.round(100*c/n):null;
 if(title==="Zero This Month"&&z>0)q.push(z+" of "+ce+"'s "+n+" agents are at zero sales this month - who signs off each one's plan, and by when?");
 if(title==="Tenure Wise")q.push("In "+ce+", did the newest agents get leads in their first week, or did the old hands take them?");
 if(title==="TL Wise")q.push(tls.length>1?(tls.length+" TLs share "+ce+" ("+tls.slice(0,2).join(", ")+") - which one owns the number when it misses?"):("Only one TL covers "+ce+" - who backs that person up when they are out?"));
 if(title==="Agent Report"||title==="Agent Wise")q.push("Which single agent in "+ce+" carries the most of its "+sl+" sales, and what happens if they leave?");
 if(title==="Day-wise Report")q.push("Which day this month did "+ce+" fall behind, and what was different that day?");
 if(title==="Sales Report")q.push("Does "+ce+"'s ledger total match the report files for "+ce+" - and if not, which one is wrong?");
 if(title==="Agent Growth Tracker")q.push("Of the "+n+" people on "+ce+"'s roster, how many joined this month and how many have sold yet?");
 if(title==="360 Report"||title==="Lead Report")q.push("In "+ce+", which counsellor has the most leads nobody has called, and who takes them this week?");
 if(title==="Prospect")q.push("How many of "+ce+"'s prospects turned into a payment, and who follows the rest?");
 if(ls!=null&&sl!==ls)q.push("The Sales Report ledger shows "+ls+" for "+ce+" but the roster month adds up to "+sl+" - which one is wrong, and who checks it?");
 else if(ls!=null)q.push("Ledger and roster both show "+ls+" sales for "+ce+" - is that the full month, or is something still to be posted?");
 if(z>0)q.push(z+" of "+ce+"'s "+n+" agents are at zero sales this month - who sits with each of them this week?");
 else q.push("No one in "+ce+" is at zero this month - what is keeping it that way, and can the other centres copy it?");
 if(p>0)q.push("That is "+r1(p)+" sales per agent with data across "+c+" agents - what is the one change that lifts "+ce+" next month?");
 if(pct!==null)q.push("Only "+pct+" in every 100 people on "+ce+"'s roster have month data - is the roster out of date, or are the rest new?");
 q.push("Is "+ce+" ahead or behind its own normal this month, and who owns it?");
 var seen={},out=[];q.forEach(function(x){if(!seen[x]&&out.length<3){seen[x]=1;out.push(x)}});
 return out;
}

/* ---------- Review Questions page (per centre, per TL) ---------- */
function dCeReview(){
 var host=document.getElementById("rq");if(!host)return;
 var rows=dCeRows(),by={};rows.forEach(function(r){by[r.n]=r});
 var cen=rows.map(function(r){return r.n}).filter(function(n){return n&&n!=="(blank)"});
 cen.sort(function(a,b){var A=by[a],B=by[b];return ((B&&B.ls!=null?B.ls:B?B.s:0)-(A&&A.ls!=null?A.ls:A?A.s:0))||String(a).localeCompare(String(b))});
 var h='<style>#rq .rqh{display:flex;align-items:baseline;gap:10px;margin:0 0 12px;font-size:.78rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute);flex-wrap:wrap}#rq .rqh small{margin-left:auto;font-weight:600;letter-spacing:0;text-transform:none;font-size:.78rem}#rq .rqc{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:0 0 14px;background:var(--card)}#rq .rqch{font-size:1.02rem;font-weight:800;margin:0 0 8px;color:var(--ink)}#rq .rqt{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;padding:7px 0;border-bottom:1px dashed var(--line)}#rq .rqt:last-of-type{border-bottom:0}#rq .rqn{font-weight:800;color:var(--ink)}#rq .rqi{color:var(--ink);font-size:.86rem}#rq .rqq{grid-column:1/-1;color:var(--mute);font-size:.83rem}#rq .rqq b{color:var(--ink)}#rq .rqh2{border-left:4px solid var(--ink);background:var(--inp);border-radius:10px;padding:9px 11px;font-size:.85rem;line-height:1.45;margin-top:10px;color:var(--ink)}</style>';
 h+='<div class="rqh">Review questions - centre by centre<small>what the centre head should ask each TL, from the same numbers as the boxes</small></div>';
 cen.forEach(function(ce){
  var r=by[ce]||null;if(!r)return;
  var tls={};try{(F||[]).forEach(function(a){if(a.center===ce&&a.tl&&a.tl!=="Inactive"){var o=tls[a.tl]=tls[a.tl]||{n:0,sales:0,zero:0,active:0};o.n++;if(a.status==="Active")o.active++;if(a.v[K]===0)o.zero++;if(a.v[K]>0)o.sales++}})}catch(e){}
  var names=Object.keys(tls).sort(function(a,b){return tls[b].zero-tls[a].zero||String(a).localeCompare(String(b))});
  h+='<div class="rqc"><div class="rqch">'+esc(ce)+' <span style="font-weight:600;font-size:.78rem;color:var(--mute)">'+(r?r.l.length+' roster rows · '+r.s+' sales (roster) · '+(r.ls!=null?r.ls:'-')+' ledger':'no roster rows')+'</span></div>';
  if(!names.length)h+='<div class="rqi">No TL name in the roster for this centre.</div>';
  names.forEach(function(tl){
   var o=tls[tl];
   h+='<div class="rqt"><span class="rqn">'+esc(tl)+'</span><span class="rqi">'+o.n+' agents ('+o.active+' active) · '+o.sales+' with sales · <b>'+o.zero+' at zero</b></span><span class="rqq"><b>Ask '+esc(tl)+':</b> '+(o.zero>0?esc(o.zero+' of your '+o.n+' agents are at zero sales this month - name each one, the date they get a lead, and who calls them.'):'no agent of yours is at zero - what is working that the other TLs should copy?')+'</span></div>';
  });
  var worst=names.slice().sort(function(a,b){return tls[b].zero-tls[a].zero})[0];
  h+='<div class="rqh2"><b>Centre head:</b> '+(worst&&tls[worst].zero>0?('the zero-sale pile sits with <b>'+esc(worst)+'</b> ('+tls[worst].zero+' agents). Ask them for each name and the date it changes, then check the centre\'s lead step.'):'no TL has a zero-sale pile this month - ask each TL for the name and date behind their one weakest number.')+'</div></div>';
 });
 host.innerHTML=h;
}
function dCeStrip(){var o9=document.getElementById("dces");if(o9)o9.remove();return;
 var host=document.querySelector(".mn");if(!host)return;
 if(document.body.classList.contains("mccOn")){var old0=document.getElementById("dces");if(old0)old0.hidden=true;return}
 var el=document.getElementById("dces");
 if(!el){el=document.createElement("div");el.id="dces";el.className="cd";var kp=document.getElementById("overviewKpis");if(kp&&kp.parentNode)kp.parentNode.insertBefore(el,kp.nextSibling);else host.insertBefore(el,host.firstChild)}
 el.hidden=false;
 var title=(SP[cur]&&SP[cur][0])||"";
 if(!title||title==="Overview"){el.hidden=true;el.innerHTML="";return}
 var rows=dCeRows(),by={};rows.forEach(function(r){by[r.n]=r});
 var curCe="";try{curCe=document.getElementById("fc").value||""}catch(e){}
 var cen=rows.map(function(r){return r.n}).filter(function(n){return n&&n!=="(blank)"});
 cen.sort(function(a,b){var A=by[a],B=by[b];return ((B&&B.ls!=null?B.ls:B?B.s:0)-(A&&A.ls!=null?A.ls:A?A.s:0))||String(a).localeCompare(String(b))});
 if(curCe)cen=cen.filter(function(c){return c===curCe});
 if(!cen.length){el.innerHTML='<div class="dcen">No centre rows match the current filters.</div>';return}
 var rd="";try{var f=document.getElementById("fresh");if(f&&f.textContent)rd=String(f.textContent).split("\u00b7")[1]||String(f.textContent)}catch(e){}
 var h='<style>#dces{margin:0 0 18px}body.mccOn #dces,body.agtOn #dces{display:none!important}#dces .dh{display:flex;align-items:baseline;gap:10px;margin:0 0 12px;font-size:.78rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute);flex-wrap:wrap}#dces .dh small{margin-left:auto;font-weight:600;letter-spacing:0;text-transform:none;font-size:.78rem}#dces .db{font:inherit;font-size:.74rem;font-weight:800;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:4px 12px;cursor:pointer;margin-left:auto}#dces .dg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media(max-width:700px){#dces .dg{grid-template-columns:1fr}}#dces .dc{border:1px solid var(--line);border-top:5px solid var(--a2);border-radius:14px;background:var(--card);padding:15px 16px;display:flex;flex-direction:column;gap:9px;cursor:pointer;min-width:0}#dces .dc:hover{box-shadow:0 6px 20px #704bd922}#dces .dch{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap}#dces .dch b{font-size:1.06rem;color:var(--ink)}#dces .dtl{font-size:.73rem;font-weight:700;background:color-mix(in srgb,var(--a2) 12%,transparent);border-radius:99px;padding:3px 9px;color:var(--ink)}#dces .dgo{margin-left:auto;font-size:.72rem;font-weight:800;color:var(--a2)}#dces .dr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}#dces .dk{border:1px solid var(--line);border-radius:10px;padding:7px 9px;min-width:0}#dces .dk b{display:block;font-size:1.06rem;line-height:1.15;color:var(--ink)}#dces .dk span{display:block;font-size:.7rem;line-height:1.3;color:var(--mute);margin-top:2px}#dces .dq{border-left:4px solid var(--a2);background:color-mix(in srgb,var(--a2) 7%,transparent);border-radius:9px;padding:8px 11px;font-size:.82rem;line-height:1.4;color:var(--ink);margin-top:auto}#dces .ds{font-size:.7rem;line-height:1.4;color:var(--mute);border-top:1px dashed var(--line);padding-top:6px}#dces .dn{font-size:.76rem;line-height:1.45;color:var(--mute);margin-top:10px}#dces .dcen{font-size:.85rem;color:var(--mute)}</style>';
 h+='<div class="dh"><span>\ud83c\udfe2 '+(curCe?('Centre: '+esc(curCe)):'Centre by centre')+'</span><small>'+(curCe?'this page is filtered to this centre - click All centres to see every centre again':'one box per centre with this page\u2019s numbers - click a box to open that centre')+'</small>'+(curCe?'<button class="db" onclick="dCeGo(\'\')">\u2190 All centres</button>':'')+'</div><div class="dg">';
 cen.forEach(function(ce){
  var r=by[ce]||null,tls=dCeTl(ce),hd=dCeHead(title,ce,r);
  var ag=r?r.l.length:0,act=0;try{act=(r?r.l:[]).filter(function(a){return a.status==="Active"}).length}catch(e){}
  h+='<div class="dc" data-ce="'+esc(ce)+'" onclick="ceCardOpen(\'dces\',decodeURIComponent(\''+encodeURIComponent(ce)+'\'))"><div class="dch"><b>'+esc(ce)+'</b><span class="dtl">'+(tls.length?(tls.length<=2?'TL: '+esc(tls.join(" and ")):'TLs: '+tls.length+' \u00b7 top: '+esc(tls.slice(0,2).join(", "))):'TL: no TL name in the roster')+'</span>'+(curCe?'':'<span class="dgo">Open \u2192</span>')+'</div><div class="dr">';
  h+='<div class="dk"><b>'+esc(hd.v)+'</b><span>'+esc(hd.lab)+'</span></div>';
  var _zdk=ce+'|'+((tls&&tls[0])||'all');var _zdr=[];try{_zdr=(F||[]).filter(function(a){return a.center===ce&&(a.tl===tls[0])}).map(function(a){return {n:a.name,c:'-',s:(a.v[K]===null?'missing':a.v[K]),z:a.v[K]===0}})}catch(e){}ceZeroReg(_zdk,_zdr,dCeQuestion(title,ce,r));h+='<div class="dk"><b>'+ag+'</b><span>roster rows \u00b7 '+act+' active</span></div>';h+='<div class="dk" style="grid-column:1/-1"><b>'+(r?r.z:0)+'</b><span><button onclick="event.stopPropagation();ceZeroOpen(decodeURIComponent(\''+encodeURIComponent(_zdk)+'\'))" style="font:inherit;font-weight:700;background:none;border:0;border-bottom:1px dashed currentColor;padding:0;cursor:pointer;color:inherit">at zero sales</button> - click for names</span></div>';
  h+='<div class="dk"><b>'+(r?r.s:"-")+'</b><span>sales this month (roster)</span></div>';
  h+='<div class="dk"><b>'+(r&&r.ls!=null?r.ls:"-")+'</b><span>Sales Report ledger sales</span></div>';
  var _q=dCeQs(title,ce,r,tls);/* review questions moved to the Review Questions page */
  h+='<div class="ds">Source: roster sheet (agents, TL, month sales) + Sales Report ledger'+(rd?(' \u00b7 '+esc(rd)):'')+'. The two sales counts are shown separately and never added.</div></div>';
 });
 h+='</div><div class="dn">Numbers on this box come from the same data this page uses, so they match the page below. Where a page splits its numbers differently (for example day-wise or report-file numbers), the box says which number it is showing. Nothing is recalculated.</div>';
 el.innerHTML=h;
}

function render(){
  if(!D)return;ctx();
  Array.prototype.forEach.call($("tabs").children,function(b,i){/* build 312: page buttons (Prospect/AGT/360/E&G/Lead Report) have no data-i. build 312g: unka purana "on" saaf karo jab unka page khula hi na ho - warna sidebar me do page ek saath lit rehte the aur page apne aap wapas usi page par chala jata tha */if(b.dataset.i===undefined||b.dataset.i===""){var _id=b.id,_keep=(_id==="prosBtn"&&document.body.classList.contains("prosOn"))||(_id==="agtBtn"&&document.body.classList.contains("agtOn"))||(_id==="mccBtn"&&document.body.classList.contains("mccOn")&&!document.body.classList.contains("mccEst"))||(_id==="estBtn"&&document.body.classList.contains("mccEst"))||(_id==="lrpBtn"&&document.body.classList.contains("lrpOn"));if(!_keep)b.classList.remove("on");return}b.className=(+b.dataset.i===cur)?"on":""});
  SP.forEach(function(p,i){$("s"+i).hidden=i!==cur});$("fl").hidden=false;$("fc").parentElement.hidden=cur<2;$("ft").parentElement.hidden=cur<2;$("fn").parentElement.hidden=cur<2;$("fs").parentElement.hidden=cur<2;
  Array.prototype.forEach.call(document.querySelectorAll("#s"+cur+" h2"),function(h){if(!h.dataset.t)h.dataset.t=h.textContent;h.textContent=h.dataset.t.replace("{m}",D.months[K])});
  var has=D.agents.some(function(a){return a.v.some(function(x){return x!==null})});
  $("sub").textContent=(document.body.classList.contains("agtOn")&&window.__agSub)?window.__agSub:cur<2?D.agents.length+" agents":D.months[K]+" | "+F.length+" agents match filters"+(has?"":" | selected-month counts are missing");
  $("welcome").hidden=true;summary();SP[cur][1]();
  try{dCeStrip()}catch(e){}
}
$("upload").onchange=function(){var f=this.files[0];if(!f)return;if(f.size>5000000){$("msg").textContent="Choose a CSV file smaller than 5 MB.";return}f.text().then(function(t){$("raw").value=t;load(t)}).catch(function(){$("msg").textContent="File could not be read. Try pasting the data."})};
$("reset").onclick=function(){["fc","ft","fn","fs"].forEach(function(i){$(i).value=""});if(D)render()};
["month","fy","fc","ft","fn","fs"].forEach(function(i){$(i).onchange=render});

function accepted(source){lastSource=source;lastLoaded=new Date().toLocaleString();$("fresh").textContent=source+" · Loaded "+lastLoaded;$("pd").open=false}
function load(txt){var d=parse(txt);if(!d){$("msg").className="err";$("msg").textContent=parseError;return}D=d;$("msg").className="ok";$("msg").textContent=d.agents.length+" agents from Google Sheets.";setup();accepted("Pasted/imported data")}
$("load").onclick=function(){load($("raw").value)};
function gmsg(t,ok){var e=$("gsm"),c=ok?"ok":"err";if(e.className!==c)e.className=c;if(e.textContent!==t)e.textContent=t}
function rowsFrom(res){
  var p=res&&res.payload;if(typeof p==="string"){try{p=JSON.parse(p)}catch(e){p=null}}
  if(p&&p.values)return p.values;var sc=res&&res.structuredContent;if(sc&&sc.values)return sc.values;
  try{var t=(res.content||[]).filter(function(b){return b.type==="text"}).map(function(b){return b.text}).join("");var j=JSON.parse(t);if(j&&j.values)return j.values}catch(e){}
  return null;
}
function onSheet(res){
  var rows=rowsFrom(res);if(!rows||rows.length<2){gmsg("The source sheet is empty or no data was returned.",false);return}
  var w=rows[0].length,txt=rows.map(function(r){var o=[];for(var i=0;i<w;i++)o.push(r[i]===undefined?"":r[i]);return o.map(function(x){return '"'+String(x).replace(/"/g,'""')+'"'}).join(",")}).join("\n"),d=parse(txt);
  if(!d){gmsg(parseError,false);return}
  var keep=D?{fc:$("fc").value,ft:$("ft").value,fn:$("fn").value,fs:$("fs").value,month:$("month").value}:null;
  D=d;setup(keep);accepted("Private Google Sheets");gmsg("Loaded "+d.agents.length+" agents from Google Sheets.",true);
}
function onErr(e){
  var c=e&&e.code,m={server_not_connected:"Google Sheets is not connected to this dashboard.",needs_reauth:"Google Sheets access has expired. Reconnect the account.",not_in_manifest:"Source access was not granted. Refresh and review the access request.",approval_required:"Source access was not granted. Refresh and review the access request.",consent_required:"Source access was not granted. Refresh and review the access request.",tool_error:"The source sheet could not be opened. Check its link and access settings."};
  $("pd").hidden=false;gmsg(m[c]||"No source data was returned ("+(c||"error")+"). Refresh or use the import option.",false);
}
var LG=null,LGts=0,LGbusy=false;function tlAlias(m,n,dim){var t=LG&&LG[dim]&&LG[dim][m];if(!t||n==null)return n;if(t[n]!=null)return n;var f0=String(n).trim().split(/\s+/)[0].toLowerCase(),sh=D&&D.agents?Array.from(new Set(D.agents.map(function(a){return a.tl}).filter(function(x){return x&&String(x).trim().split(/\s+/)[0].toLowerCase()===f0}))):[];if(sh.length>1)return n;var ks=Object.keys(t),f=String(n).trim().split(/\s+/)[0].toLowerCase(),h=ks.filter(function(k){var kk=k.toLowerCase();return kk===String(n).toLowerCase()||kk===f||String(n).toLowerCase().indexOf(kk+" ")===0});return h.length===1?h[0]:n}
function lgGet(dim,m,n){if(!LG)return null;var t=LG[dim]&&LG[dim][m];if(!t)return null;if(dim==="byTl")n=tlAlias(m,n,dim);return t[n]!=null?t[n]:null}
function lgScope(m){if(!LG)return null;var c=$("fc").value,tl=$("ft").value;/* build 320: a login with its own centre list must never read a company-wide number - not even
   in the first render, before the centre filter is pinned. */
if(!c&&!tl){try{var _m0=window.ME;if(_m0&&!_m0.owner&&_m0.centres&&_m0.centres!=="all"){var _sc0=typeof _m0.centres==="string"?[_m0.centres]:_m0.centres;if(_sc0&&_sc0.length){var _bc0=LG.byCenter&&LG.byCenter[m],_t0=0,_h0=false;for(var _i0=0;_i0<_sc0.length;_i0++){var _v0=_bc0&&_bc0[_sc0[_i0]];if(_v0!=null){_t0+=_v0;_h0=true}}if(_h0)return _t0;return LG.byMonth[m]==null?null:0}}}catch(e0){}}
if(c&&tl){var o=LG.byCT&&LG.byCT[m];if(!o)return LG.byMonth[m]==null?null:0;var f=String(tl).split(/\s+/)[0].toLowerCase(),s=0;Object.keys(o).forEach(function(k){var p=k.split("|");if(p[0]===c&&(p[1].toLowerCase()===String(tl).toLowerCase()||p[1].toLowerCase()===f||String(tl).toLowerCase().indexOf(p[1].toLowerCase()+" ")===0))s+=o[k]});return s}if(c){var v=LG.byCenter[m];return v&&v[c]!=null?v[c]:(LG.byMonth[m]==null?null:0)}if(tl){var x=lgGet("byTl",m,tl);return x==null?(LG.byMonth[m]==null?null:0):x}return LG.byMonth[m]}try{window.__lgScope=lgScope;
 window.__lgSales=function(){var lab=D&&D.months[K];if(!lab||!LG)return null;return lgScope(lab)};
 window.__lgCentre=function(){var lab=D&&D.months[K];if(!lab||!LG)return null;return LG.byCenter[lab]||{}};
}catch(e){}
function lgSum(dim,n){if(!LG)return null;var s=0,has=false;MS.forEach(function(i){var v=lgGet(dim,D.months[i],n);if(v!=null){s+=v;has=true}});return has?s:null}function lgnorm(r){if(!r)return r;var cv=function(m){return String(m).replace(/\s(\d{4})$/,'-$1')},rm=function(o){var n={};Object.keys(o||{}).forEach(function(m){n[cv(m)]=o[m]});return n};r.byCenter=rm(r.byCenter);r.byTl=rm(r.byTl);r.byMonth=rm(r.byMonth);r.byCT=rm(r.byCT);return r}function pullLedger(){if(LGbusy||document.hidden)return;if(LG&&Date.now()-LGts<LGTTL)return;LGbusy=true;if(!can('sales_report')){GSR().withSuccessHandler(function(a){LGbusy=false;var r=lgnorm(a),sig=JSON.stringify([r.byCenter,r.byTl,r.byMonth,r.byCT]);LG=r;LGts=Date.now();if(sig!==LGsig){LGsig=sig;if(D)render()}try{if(window.__tscRepaint)window.__tscRepaint()}catch(e){}}).withFailureHandler(function(){LGbusy=false}).getLedgerAggregates();return}ledgerGet(function(v,err){LGbusy=false;if(err)return;var r=lgnorm(ledgerCenterMonth(v)),sig=JSON.stringify([r.byCenter,r.byTl,r.byMonth,r.byCT]);LG=r;LGts=Date.now();if(sig!==LGsig){LGsig=sig;if(D)render()}try{if(window.__tscRepaint)window.__tscRepaint()}catch(e){}},LGTTL)}
var syncTimer=null,syncOn=true,failures=0,lastSignature="",serverStamp="",lastEtag="";
function schedule(){clearTimeout(syncTimer);/* build 133: no timed pull; Refresh button only */}
var wlTm=0;function wlSet(k,m){try{if(D)return;var t=$("wlT"),p=$("wlP"),b=$("wlB");if(!t)return;if(k==="fail"){t.textContent="Data could not be loaded";m=String(m||"The Google Sheet did not answer.");p.textContent=m+(/[.!?]$/.test(m)?"":".")+" Nothing is shown until real data arrives. Retrying automatically.";b.hidden=false}else if(k==="slow"){t.textContent="Still loading...";p.textContent="Google Sheets is answering slowly. Waiting for the real data.";b.hidden=true}else{t.textContent="Loading your data...";b.hidden=true}}catch(e){}}
function pull(ev){if(busy||!syncOn||document.hidden)return;busy=true;if(!D){wlSet("load");clearTimeout(wlTm);wlTm=setTimeout(function(){if(!D&&busy)wlSet("slow")},15000)}if(!lastSignature){try{pullLedger()}catch(e){}try{adPull()}catch(e){}}if(ev&&ev.type==="click"){$("gs").disabled=true;gmsg("Checking Google Sheet...",true)}
 GSR().withSuccessHandler(function(res){busy=false;$("gs").disabled=false;
 try{var nm=res&&res.nm===1&&lastSignature;if(!nm){if(!res||!Array.isArray(res.values))throw Error("Invalid response");var sig=JSON.stringify(res.values);if(sig!==lastSignature){onSheet({payload:{values:res.values}});if(!D||parseError)throw Error(parseError||"Import failed");lastSignature=sig}lastEtag=res.etag||""}failures=0;serverStamp=res.readAt;$("fresh").textContent="Sheet last read: "+new Date(serverStamp).toLocaleString()+" · Auto-refresh: daily 11:30 IST";gmsg("Connected · read-only",true);pullLedger()}catch(e){failures++;wlSet("fail",e.message);gmsg("Report not updated. Check source headers and values. "+e.message,false)}schedule();
 }).withFailureHandler(function(e){busy=false;clearTimeout(wlTm);$("gs").disabled=false;if(e&&e.hubAccess){gmsg(e.message,false);return}failures++;wlSet("fail",e&&e.message);gmsg("Sync failed. Last shown data may be stale. Retrying with backoff. Check Google access or quotas.",false);schedule()}).getDashboardData(lastEtag);}
$("gs").onclick=pull;$("wlB").onclick=function(){pull({type:"click"})};
if((typeof GSR==='function'?GSR():null)){$("gs").hidden=false;$("gs").textContent="Refresh now";pull();document.addEventListener("visibilitychange",function(){clearTimeout(syncTimer);if(!document.hidden)pull()})}else{$("pd").hidden=false;$("sub").textContent="Live connection requires deployment as the Google Apps Script web app. This local file is not connected."}

var tlOld=SP[4][1];SP[4][1]=function(){tlOld();var el=$("tlboxes");if(!el){el=document.createElement("div");el.id="tlboxes";el.style.cssText="grid-column:span 12;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px";$("s4").querySelector(".g").prepend(el)}var teams=groups(FS.filter(function(a){return a.tl&&a.tl!=="Inactive"}),function(a){return a.tl},null,F.filter(function(a){return a.tl&&a.tl!=="Inactive"})).sort(function(a,b){return b.s-a.s});el.innerHTML=teams.map(function(t){var all=sum(t.l,K),active=t.l.filter(function(a){return a.status==="Active"}).length;return '<article class="cd"><h2>'+esc(t.n)+'</h2><p class="note">'+esc(D.months[K])+' · '+esc(Array.from(new Set(t.l.map(function(a){return a.center}))).join(", "))+'</p><div class="gr2"><div><small>Sales · employed period</small><b>'+t.s+'</b></div><div><small>Zero sales agents</small><b>'+t.z+' / '+t.c+'</b></div><div><small>Team rows</small><b>'+(t.cl||t.l).length+'</b></div><div><small>Active status</small><b>'+active+'</b></div></div><p class="note">All recorded sales this month: '+(all===null?"-":all)+'</p></article>'}).join("")||'<p class="note">No TLs match these filters.</p>'};document.querySelector('#tabs [data-i="1"]').remove();
var tlBase=SP[4][1],tlPick="";var ts=document.createElement("style");ts.textContent='#tlboxes{grid-template-columns:repeat(auto-fit,minmax(250px,1fr))!important}.tlcard{position:relative;overflow:hidden;text-align:left;color:var(--ink);font:inherit;cursor:pointer;border:1px solid var(--line);border-radius:20px;padding:22px;background:linear-gradient(145deg,color-mix(in srgb,var(--a1) 12%,var(--card)),var(--card));transition:transform .18s,border-color .18s,box-shadow .18s}.tlcard:hover{transform:translateY(-3px);border-color:var(--a1);box-shadow:0 10px 30px #0003}.tlcard[aria-expanded=true]{border-color:var(--a1);box-shadow:0 0 0 2px color-mix(in srgb,var(--a1) 22%,transparent)}.tlhead{display:flex;gap:12px;align-items:center;margin-bottom:18px}.tlavatar{display:grid;place-items:center;width:44px;height:44px;flex:none;border-radius:14px;background:linear-gradient(135deg,var(--a1),var(--a2));color:#08101d;font-weight:800}.tlhead strong{font-size:1rem;display:block}.tlhead small{color:var(--mute);font-size:.75rem}.tlsales{font-size:2rem;font-weight:750;line-height:1.2;color:var(--a1)}.tlmeta{display:flex;gap:18px;margin:18px 0;color:var(--mute);font-size:.78rem}.tlmeta b{color:var(--ink)}.tlfoot{border-top:1px solid var(--line);padding-top:14px;display:flex;justify-content:space-between;font-size:.8rem;font-weight:650;color:var(--a1)}#tlteam{grid-column:span 12;scroll-margin-top:20px}#tlteam h3{margin:0;font-size:1.2rem}.tlbar{display:flex;justify-content:space-between;gap:12px;align-items:center}.tlclose{border:1px solid var(--line);background:var(--inp);border-radius:10px;color:var(--ink);padding:8px 12px;cursor:pointer}';document.head.appendChild(ts);
SP[4][1]=function(){tlBase();var teams=groups(FS.filter(function(a){return a.tl&&a.tl!=="Inactive"}),function(a){return a.tl},null,F.filter(function(a){return a.tl&&a.tl!=="Inactive"})).sort(function(a,b){return b.s-a.s});var box=$("tlboxes"),panel=$("tlteam");if(!panel){panel=document.createElement("div");panel.id="tlteam";panel.className="cd";box.after(panel)}box.innerHTML=teams.map(function(t,i){var ac=t.l.filter(function(a){return a.status==="Active"}).length;return '<button class="tlcard" data-team="'+i+'" aria-expanded="'+(tlPick===t.n)+'" aria-controls="tlteam"><span class="tlhead"><span class="tlavatar">'+esc(t.n.split(/\s+/).map(function(x){return x[0]}).slice(0,2).join(""))+'</span><span><strong>'+esc(t.n)+'</strong><small>'+esc(Array.from(new Set(t.l.map(function(a){return a.center}))).join(" / "))+'</small></span></span><span class="tlsales">'+t.s+'</span><div class="note">Sales · '+esc(D.months[K])+' · employed period</div><div class="tlmeta"><span><b>'+(t.cl||t.l).length+'</b> team rows</span><span><b>'+ac+'</b> active</span><span><b>'+t.z+'</b> zero</span></div><span class="tlfoot"><span>'+(tlPick===t.n?'Team selected':'View team agents')+'</span><span aria-hidden="true">↗</span></span></button>'}).join("");var team=teams.find(function(t){return t.n===tlPick});panel.hidden=!team;if(team){panel.innerHTML='<div class="tlbar"><div><h3>'+esc(team.n)+' · Team agents</h3><p class="note">'+team.l.length+' rows · Current filters apply · '+esc(D.months[K])+'</p></div><button class="tlclose">Close</button></div><p class="note">Membership uses the Sheet\'s current TL column. Sales below are recorded values; a dash means missing. Duplicate source rows remain separate.</p><div class="wrap" style="margin-top:18px"><table><thead><tr><th>Agent / Code</th><th>Center</th><th>Status</th><th>Sales</th></tr></thead><tbody>'+team.l.map(function(a){return '<tr><td>'+esc(a.name)+'<br><small class="m">'+esc(a.code||"No code")+'</small></td><td>'+esc(a.center)+'</td><td>'+esc(a.status||"-")+'</td><td>'+(a.v[K]===null?'Missing':a.v[K])+'</td></tr>'}).join("")+'</tbody></table></div>';panel.querySelector("button").onclick=function(){tlPick="";SP[4][1]()}}box.querySelectorAll("button").forEach(function(b){b.onclick=function(){tlPick=teams[+b.dataset.team].n;SP[4][1]();panel.scrollIntoView({behavior:"smooth",block:"start"})}})};

var MN="JanFebMarAprMayJunJulAugSepOctNovDec",lastFy="";function monthFilter(){var fy=$("fy"),mo=$("month");if(!fy||!D)return;var yrs=Array.from(new Set(D.months.map(function(m){return m.slice(-4)}))).sort().reverse();var sel=Array.from(mo.selectedOptions).map(function(o){return+o.value});var cur=fy.value;if(!cur||yrs.indexOf(cur)<0){var li=sel.length?sel[sel.length-1]:D.months.length-1;cur=D.months[li].slice(-4)}fy.innerHTML=yrs.map(function(y){return'<option>'+y+'</option>'}).join("");fy.value=cur;var idx=[];D.months.forEach(function(m,i){if(m.slice(-4)===cur)idx.push(i)});idx.sort(function(a,b){return MN.indexOf(D.months[a].slice(0,3))-MN.indexOf(D.months[b].slice(0,3))});var keep=sel.filter(function(i){return idx.indexOf(i)>=0});if(cur!==lastFy||!keep.length){keep=[];for(var q=idx.length-1;q>=0;q--){if(D.agents.some(function(a){return a.v[idx[q]]>0})){keep=[idx[q]];break}}if(!keep.length&&idx.length)keep=[idx[idx.length-1]]}lastFy=cur;mo.innerHTML=idx.map(function(i){return'<option value="'+i+'">'+esc(D.months[i])+'</option>'}).join("");Array.from(mo.options).forEach(function(o){o.selected=keep.indexOf(+o.value)>=0})}
var cx0=ctx;ctx=function(){monthFilter();var c=$("fc").value,t=$("ft").value;var sv=$("fs").value;var pool=D.agents.filter(function(a){return (!c||a.center===c)});var opts=Array.from(new Set(pool.map(function(a){return a.tl}).filter(function(x){return x&&x!=="Inactive"}))).sort();fill("ft",opts,true);$("ft").value=opts.indexOf(t)>=0?t:"";cx0();$("al").innerHTML=FS.map(function(a){return '<option value="'+esc(akey(a))+'">'}).join("");if(AG&&!FS.some(function(a){return akey(a)===akey(AG)})){AG=FS[0]||null;$("ai").value=AG?akey(AG):""}};var rr0=render;render=function(){rr0();if(!D)return;$("fc").parentElement.hidden=false;$("ft").parentElement.hidden=false};var fh=document.createElement("div");fh.textContent="Report filters";fh.style.cssText="flex:1 0 100%;font-size:.9rem;font-weight:700;color:var(--ink)";$("fl").prepend(fh);var fnote=document.createElement("div");fnote.id="fscope";fnote.textContent="Status sets agent counts (headcount, zero-sales). Sales figures always include every agent\u2019s recorded sales, including inactive agents.";fnote.style.cssText="flex:1 0 100%;font-size:.72rem;color:var(--mute);background:transparent;border:0;padding:2px 0";$("fl").appendChild(fnote);var fx=document.createElement("style");fx.textContent='#fl{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin-bottom:18px}#fl>div:not(:first-child){background:var(--inp);border:1px solid var(--line);border-radius:12px;padding:9px}#fl select{border:0;padding:3px 0;min-height:32px}#s3 .wrap,#s4 .wrap,#s6 .wrap{max-height:480px;isolation:isolate}#s3 th:first-child,#s3 td:first-child,#s4 th:first-child,#s4 td:first-child,#s6 th:first-child,#s6 td:first-child{position:sticky;left:0;z-index:2;background:var(--card);box-shadow:2px 0 0 var(--line)}#s3 th,#s4 th,#s6 th{position:sticky;top:0;z-index:3;background:#3a2fd1}#s3 th:first-child,#s4 th:first-child,#s6 th:first-child{z-index:4;background:#3a2fd1}';document.head.appendChild(fx);
["month","fc","ft","fn","fs"].forEach(function(i){$(i).onchange=render});

$("ai").oninput=function(){if(!D)return;var v=this.value,a=(typeof F!=="undefined"&&F?F.find(function(x){return akey(x)===v}):null)||D.agents.filter(function(x){return akey(x)===v})[0];if(a){AG=a;R0()}};

var salesData=null,salesBusy=false,salesTimer=0,salesFailures=0,salesFilter={};var si=SP.length;SP.push(["Sales Report",salesView,'<div class="cd s12" id="sr"></div>']);var ss=document.createElement("section");ss.id="s"+si;ss.hidden=true;ss.innerHTML='<div class="g">'+SP[si][2]+'</div>';$("sl").appendChild(ss);var sb=document.createElement("button");sb.dataset.i=si;sb.textContent="Sales Report";sb.onclick=function(){cur=si;render();salesPull()};$("tabs").appendChild(sb);var sr0=render;render=function(){sr0();if(cur===si){$("fl").hidden=true;$("overviewKpis").hidden=true}else{$("overviewKpis").hidden=false;clearTimeout(salesTimer)}};
function sf(n){return new Intl.NumberFormat("en-IN",{maximumFractionDigits:2}).format(n)}
if(window.Chart){try{Chart.defaults.animation=false}catch(e){}}
function salesCompute(f,v){f=f||{};var r=function(rows){var cas={};rows.forEach(function(x){[17,18].forEach(function(c){var s=String(x[c]||'').trim();if(!s)return;var k=c+'|'+s.toLowerCase();cas[k]=cas[k]||{};cas[k][s]=(cas[k][s]||0)+1})});var pc=function(c,s){var o=cas[c+'|'+String(s||'').trim().toLowerCase()];if(!o)return String(s||'').trim();return Object.keys(o).sort(function(a,b){return o[b]-o[a]})[0]};return rows.map(function(x){if(String(x[18]||'').trim().toLowerCase()==='airoli')x[18]='Navi Mumbai';x[17]=pc(17,x[17]);x[18]=pc(18,x[18]);return x})}(v.slice(1).filter(function(x){return x[0]}).map(function(x){return x.slice()})),num=function(x){return Number(String(x||'').replace(/,/g,''))||0},uniq=function(a){return Array.from(new Set(a.filter(Boolean))).sort()},months=uniq(r.map(function(x){return x[1]})).sort(function(a,b){return new Date('1 '+a)-new Date('1 '+b)}),year=f.year||String(months[months.length-1]).slice(-4),mset=(f.months&&f.months.length?f.months.filter(function(m){return typeof m==='string'&&m.length<24}).slice(0,36):null),month=(mset?'ALL':f.month||months.filter(function(m){return m.slice(-4)===year}).slice(-1)[0]||'ALL'),inM=function(m){return mset?mset.indexOf(m)>=0:(month==='ALL'||m===month)},office=f.office||'',leader=f.leader||'',agent=f.agent||'',offices=uniq(r.filter(function(x){return year==='ALL'||String(x[1]).slice(-4)===year}).map(function(x){return String(x[18]||'').trim()})),office=offices.indexOf(office)<0?'':office,pool=r.filter(function(x){return (year==='ALL'||String(x[1]).slice(-4)===year)&&inM(x[1])&&(!f.date||drIn(x[0],f.date))&&(!office||String(x[18]||'').trim()===office)}),leaders=uniq(pool.map(function(x){return x[17]}));if(leaders.indexOf(leader)<0)leader='';var agents=uniq(pool.filter(function(x){return !leader||x[17]===leader}).map(function(x){return x[3]}));if(agents.indexOf(agent)<0)agent='';var rows=pool.filter(function(x){return (!leader||x[17]===leader)&&(!agent||x[3]===agent)}),totals=[0,0,0,rows.length];rows.forEach(function(x){[7,8,9].forEach(function(c,i){totals[i]+=num(x[c])})});var dims=[18,6,17,3,15,12],ranks=dims.map(function(c){var g={};rows.forEach(function(x){var k=x[c]||'Unspecified';if(!g[k])g[k]=[0,0];g[k][0]++;g[k][1]+=num(x[7])});return Object.keys(g).sort(function(a,b){return g[b][1]-g[a][1]}).slice(0,12).map(function(k){return [k,g[k][0],g[k][1]]})}),trendMonths=months.slice(-12),trend=trendMonths.map(function(m){return r.filter(function(x){return x[1]===m&&(!office||String(x[18]||'').trim()===office)&&(!leader||x[17]===leader)&&(!agent||x[3]===agent)}).reduce(function(t,x){return t+num(x[7])},0)});var countRanks=dims.map(function(c){var g={};rows.forEach(function(x){var k=x[c]||'Unspecified';g[k]=(g[k]||0)+1});return Object.keys(g).sort(function(a,b){return g[b]-g[a]}).map(function(k){return [k,g[k]]})});var ident={};rows.forEach(function(x){var key=String(x[3]||'').trim().toLowerCase()+'|'+String(x[18]||'').trim().toLowerCase();ident[key]=(ident[key]||0)+1});var tlo={},ago={};rows.forEach(function(x){var o=String(x[18]||'').trim();[[x[17],tlo],[x[3],ago]].forEach(function(p){var k=p[0];if(!k)return;p[1][k]=p[1][k]||{};p[1][k][o]=(p[1][k][o]||0)+1})});var pick=function(m){var o={};Object.keys(m).forEach(function(k){o[k]=Object.keys(m[k]).sort(function(a,b){return m[k][b]-m[k][a]})[0]});return o};return {tlOffice:pick(tlo),agentOffice:pick(ago),identityCounts:ident,year:year,date:f.date||'',years:uniq(r.map(function(x){return String(x[1]).slice(-4)})),dates:uniq(r.filter(function(x){return (year==='ALL'||String(x[1]).slice(-4)===year)&&inM(x[1])&&(!office||String(x[18]||'').trim()===office)}).map(function(x){return x[0]})),countRanks:countRanks,monthCounts:months.filter(function(m){return (year==='ALL'||m.slice(-4)===year)&&inM(m)}).map(function(m){return [m,rows.filter(function(x){return x[1]===m}).length]}),readAt:new Date((typeof LEDGERts==="number"&&LEDGERts)?LEDGERts:Date.now()).toISOString(),month:(mset?mset.join(' + '):month),monthsSel:(mset||null),monthBreakup:(mset?mset.map(function(m){var rr=rows.filter(function(x){return x[1]===m});return [m,rr.length,rr.reduce(function(t,x){return t+num(x[7])},0)]}):null),office:office,leader:leader,agent:agent,months:months,offices:offices,leaders:leaders,agents:agents,totals:totals,ranks:ranks,trendMonths:trendMonths,trend:trend,sourceRows:r.length}}  
function ledgerCenterMonth(v){var r=v.slice(1).filter(function(x){return x[0]}),norm=function(s){s=String(s||'').trim();return s.toLowerCase()==='airoli'?'Navi Mumbai':s},byCenter={},byTl={},byMonth={},byCT={};r.forEach(function(x){var m=String(x[1]||'').trim();if(!m)return;var c=norm(x[18]),t=String(x[17]||'').trim();if(c&&t){byCT[m]=byCT[m]||{};byCT[m][c+'|'+t]=(byCT[m][c+'|'+t]||0)+1}if(c){byCenter[m]=byCenter[m]||{};byCenter[m][c]=(byCenter[m][c]||0)+1}if(t){byTl[m]=byTl[m]||{};byTl[m][t]=(byTl[m][t]||0)+1}byMonth[m]=(byMonth[m]||0)+1});return {byCenter:byCenter,byTl:byTl,byMonth:byMonth,byCT:byCT,rows:r.length,readAt:new Date().toISOString()}}
function ledgerAgentMonth(v){var by={},days={},norm=function(s){s=String(s||'').trim();return s.toLowerCase()==='airoli'?'Navi Mumbai':s},agg={},dg={};v.slice(1).filter(function(x){return x[0]}).forEach(function(x){var m=String(x[1]||'').trim(),a=String(x[3]||'').trim();if(!m)return;var dn=parseInt(String(x[0]).split(/[-\/ ]+/)[0],10);if(dn>0&&dn<=31){var dk=m+'||'+dn+'||'+norm(x[18]);dg[dk]=(dg[dk]||0)+1}if(!a)return;var k=m+'||'+a+'||'+norm(x[18])+'||'+String(x[17]||'').trim();agg[k]=(agg[k]||0)+1});Object.keys(agg).forEach(function(k){var p=k.split('||');by[p[0]]=by[p[0]]||[];by[p[0]].push([p[1],p[2],p[3],agg[k]])});Object.keys(dg).forEach(function(k){var p=k.split('||');days[p[0]]=days[p[0]]||[];days[p[0]].push([parseInt(p[1],10),p[2],dg[k]])});return {byA:by,days:days,readAt:new Date().toISOString()}}
var SALES_TTL=300000,LGTTL=60000;var LEDGER=null,LEDGERts=0,ledgerWait=[],ledgerBusy=false,LGsig="",LAsig="";
function ledgerDecode(p){var n=p.n,v=new Array(n+1),cs=Object.keys(p.c);v[0]=[];for(var k=0;k<n;k++)v[k+1]=[];cs.forEach(function(c){var d=p.c[c].d,ix=p.c[c].i,ci=+c;for(var k=0;k<n;k++){var q=ix[k];v[k+1][ci]=q>=0?d[q]:""}});return v}
function ledgerInflate(p){var b=atob(p.z),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function(t){return JSON.parse(t)})}
function ledgerGet(cb,maxAge){if(maxAge>0&&LEDGER&&Date.now()-LEDGERts<=maxAge){cb(LEDGER,null);return}ledgerWait.push(cb);if(ledgerBusy)return;ledgerBusy=true;GSR().withSuccessHandler(function(p){ledgerInflate(p).then(function(pp){ledgerBusy=false;var w=ledgerWait;ledgerWait=[];try{LEDGER=ledgerDecode(pp);LEDGERts=Date.now()}catch(e){w.forEach(function(f){f(null,e)});return}w.forEach(function(f){f(LEDGER,null)})}).catch(function(e){ledgerBusy=false;var w=ledgerWait;ledgerWait=[];w.forEach(function(f){f(null,e||true)})})}).withFailureHandler(function(e){ledgerBusy=false;var w=ledgerWait;ledgerWait=[];w.forEach(function(f){f(null,e||true)})}).getSalesLedger()}
try{window.ledgerGet=ledgerGet;}catch(e){}
function salesApply(){if(!LEDGER)return;var r=salesCompute(salesFilter,LEDGER),sameR=false;try{if(salesData){var stb=function(o){return JSON.stringify(o,function(k,x){if(k==="readAt"||k==="srcAt")return 0;if(x&&typeof x==="object"&&!Array.isArray(x)){var q={};Object.keys(x).sort().forEach(function(z){q[z]=x[z]});return q}return x})};sameR=stb(salesData)===stb(r)}}catch(e){}salesData=r;salesFilter={year:r.year,month:r.month,office:r.office,date:r.date,leader:r.leader,agent:r.agent};if(r.monthsSel)salesFilter.months=r.monthsSel;else delete salesFilter.months;if(cur===si&&!sameR)salesView()}
function salesPull(force){clearTimeout(salesTimer);if(cur!==si||document.hidden)return;if(LEDGER&&!salesData)salesApply();adPull(force===true);if(salesBusy)return;salesBusy=true;if(!salesData)$("sr").textContent="Loading Sales Report...";ledgerGet(function(v,err){salesBusy=false;if(err){salesFailures++;if(!salesData)$("sr").textContent="Sales read failed. Retrying with backoff.";else{var status=$("salesStatus");if(status)status.textContent="Sales refresh failed. Showing last successful data; retrying with backoff."}/* build 133: no retry timer */;return}salesFailures=0;if(cur===si)salesApply();0},force===true?0:SALES_TTL)}
ledgerGet(function(){},0);(function(){var _n=0,_t=setInterval(function(){_n++;try{if(typeof LG!=="undefined"&&LG){clearInterval(_t);return}if(_n>6){clearInterval(_t);return}ledgerGet(function(){try{if(LG&&D)render()}catch(e){}},0)}catch(e){clearInterval(_t)}},12000)})();ledgerGet(function(_v,_e){/* 23 Dec: Overview card ko ledger se number do, chahe tab background ho */try{if(!_e&&_v&&!LG){var _r=lgnorm(ledgerCenterMonth(_v));LG=_r;LGts=Date.now();LGsig=JSON.stringify([_r.byCenter,_r.byTl,_r.byMonth,_r.byCT]);if(D)render()}}catch(e){}},0);
document.addEventListener("visibilitychange",function(){clearTimeout(salesTimer);if(!document.hidden&&cur===si)salesPull()});
function salesView(){var root=$("sr"),r=salesData;if(!r){root.innerHTML='<h2>Sales Report</h2><p>Loading the sales ledger...</p>';return}function opt(id,label,list,value,all){return '<div><label for="'+id+'">'+label+'</label><select id="'+id+'">'+(all?'<option value="">All</option>':'')+list.map(function(x){return '<option'+(x===value?' selected':'')+'>'+esc(x)+'</option>'}).join("")+'</select></div>'}var titles=["Office performance","Product performance","Leader performance","Top agents by revenue","Lead source performance","Payment mode"];root.innerHTML='<div class="tlbar"><div><div class="note">BUSINESS PERFORMANCE</div><h2 style="font-size:1.7rem;margin:6px 0">Sales Report</h2><p class="note">'+esc(r.month==="ALL"?"All recorded months":r.month)+' · '+esc(r.office||"All offices")+' · '+esc(r.leader||"All leaders")+'</p></div><button class="b" id="srefresh">Refresh sales</button></div><div class="fl">'+opt("sm","Sale month",["ALL"].concat(r.months),r.month,false)+opt("so","Office",r.offices,r.office,true)+opt("st","Leader",r.leaders,r.leader,true)+opt("sa","Agent",r.agents,r.agent,true)+'</div><div class="kps">'+["Total revenue received","Taxable revenue received","GST as recorded","Sales ledger rows"].map(function(t,i){return '<div class="k"><b>'+sf(r.totals[i])+'</b><span>'+t+'</span></div>'}).join("")+'</div><p id="salesStatus" class="note">Last sales read: '+esc(new Date(r.readAt).toLocaleString())+' · Checks for new sales data about every 5 minutes while visible.</p><p id="salesSource" class="note">Source: Sales Report, '+sf(r.sourceRows)+' rows. Source formula excludes REFUNDED rows. Categories and historical office/leader labels are used as recorded. No customer contact details are sent to this page.</p><div class="g" style="margin-top:22px"><div class="cd s12"><h3>Last 12 recorded months · current office, leader and agent</h3><div class="ch"><canvas id="strend"></canvas></div></div>'+r.ranks.map(function(rows,i){return '<div class="cd s6"><h3>'+titles[i]+'</h3><div class="wrap"><table><thead><tr><th>Name</th><th>Sales rows</th><th>Revenue</th></tr></thead><tbody>'+rows.map(function(x){return '<tr><td>'+esc(x[0])+'</td><td>'+sf(x[1])+'</td><td>'+sf(x[2])+'</td></tr>'}).join("")+'</tbody></table></div></div>'}).join("")+'</div>';$("srefresh").onclick=function(){salesPull(true)};["sm","so","st","sa"].forEach(function(id){$(id).onchange=function(){salesFilter={month:$("sm").value,office:$("so").value,leader:$("st").value,agent:$("sa").value};if(id==="so"){salesFilter.leader="";salesFilter.agent=""}if(id==="st")salesFilter.agent="";if(LEDGER)salesApply();else salesPull()}});mk("strend",r.trendMonths,r.trend,r.trend.map(function(){return"#38bdf8"}));}
var ds=document.createElement('style');ds.textContent=`[hidden]{display:none!important}body{background:var(--bg)!important}main{max-width:1540px;padding:26px}.app{gap:26px}.side{width:172px;background:linear-gradient(165deg,var(--a2),var(--a1));border-radius:12px;padding:23px 12px;min-height:calc(100vh - 52px);box-shadow:0 12px 26px #7952e933;color:white}.side h1{background:none;color:white;font-size:1rem;padding:0 8px;margin-bottom:25px;line-height:1.4}.tabs button{background:transparent;color:#e7dcff;border:0!important;border-radius:8px;font-size:.76rem;padding:12px 10px}.tabs button.on{background:#ffffff26;color:white;box-shadow:inset 3px 0 white}.side .note{color:#dacbff;font-size:.67rem}.side .sw,.side .th-l,.side #thn{display:none}.side button.b,.side button.secondary{background:#ffffff20;color:white;border:1px solid #ffffff30}.mn{padding-top:3px;min-width:0}#designHero{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;gap:16px}#designHero h2{font-size:1.5rem;margin:0 0 4px;font-weight:700;color:var(--ink);letter-spacing:-.04em}#designHero p{font-size:.72rem;color:#a0a1b2;margin:0}#designHero .livepill{padding:8px 12px;background:var(--card);border:1px solid var(--line);border-radius:6px;color:#8b7ca9;font-size:.65rem;white-space:nowrap}#fl{background:var(--card);border:0;border-radius:10px;padding:13px 15px;box-shadow:0 4px 14px #3d336205;gap:10px}#fl>div:first-child{font-size:.65rem!important;letter-spacing:.08em;text-transform:uppercase;color:#9293a8!important}#fl>div:not(:first-child){padding:0;border:0;background:transparent}#fl label{font-size:.66rem;color:#9293a8}#fl select{font-size:.75rem;padding:7px 9px;border:1px solid #f0eff7;border-radius:6px;background:#fafafe;min-height:34px}.kps{gap:14px}.k{border:0;border-radius:11px;padding:20px;min-height:110px;box-shadow:0 8px 18px #9278c32b;background:linear-gradient(110deg,#ba98eb,#a88cdd)!important;color:white}.k:nth-child(4n+2){background:linear-gradient(110deg,#5279d5,#3e9aef)!important}.k:nth-child(4n+3){background:linear-gradient(110deg,#f77b91,#fa8283)!important}.k:nth-child(4n){background:linear-gradient(110deg,#f7b581,#ffa65b)!important}.k b{color:white!important;font-size:1.85rem;letter-spacing:-.035em}.k span{color:#ffffffde;font-size:.72rem}.cd{border:0!important;border-radius:11px;box-shadow:0 4px 16px #3d336209;padding:22px}.cd h2,.cd h3{color:var(--ink);font-size:.95rem;font-weight:650;letter-spacing:-.02em}.ch{height:265px}.g{gap:17px}th{background:#3a2fd1;color:#ffffff;font-size:.64rem;font-weight:700;border-bottom:1px solid #2a23a0}th[data-tsort]{cursor:pointer;user-select:none;white-space:nowrap}th[data-tsort]:hover{background:#4a3ee6}.sarr{font-size:.58rem;margin-left:3px}.sarr.so{opacity:.45}td{font-size:.75rem;font-weight:500;border-color:#f0eff7}td.z{background:var(--zb);color:var(--r)}#tlboxes{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:14px!important}.tlcard{border:0;border-radius:11px;padding:19px;background:var(--card);box-shadow:0 4px 16px #3d336209;transition:transform .18s,box-shadow .18s}.tlcard:hover{transform:translateY(-3px);box-shadow:0 9px 24px #704bd922}.tlcard[aria-expanded=true]{box-shadow:0 0 0 2px #9b6af0}.tlhead{gap:9px;margin-bottom:15px}.tlavatar{width:36px;height:36px;border-radius:11px;color:#9255de;background:#f0e8fc;font-size:.72rem}.tlhead strong{font-size:.81rem;color:var(--ink)}.tlhead small{font-size:.65rem}.tlsales{color:var(--a2);font-size:1.8rem}.tlcard>.note{font-size:.64rem}.tlmeta{font-size:.65rem;gap:10px;margin:13px 0}.tlfoot{font-size:.68rem;border-color:#f1ecfa;color:#9b65df;padding-top:12px}.tlmeta b{color:var(--ink)}.tlbar{flex-wrap:wrap}#sr>.tlbar{display:none}#sr>.fl{background:#faf9fd;padding:12px;border-radius:8px;gap:12px;margin-top:0}#sr>.fl>div{min-width:0}#sr select{max-width:100%;font-size:.75rem;border-color:#eeeaf6}#sr>.kps{margin:18px 0}#sr .k{padding:17px;min-height:95px}#sr .k b{font-size:1.6rem}#sr .k span{font-size:.65rem}#sr{background:transparent;box-shadow:none;padding:0}#sr>.note{font-size:.64rem}#sr h3{margin-top:0}.salesCharts{grid-template-columns:7fr 4fr;display:grid;gap:17px;grid-column:span 12}.salesCharts>.cd{min-width:0;grid-column:auto}.salesCharts .ch{height:265px}#sr .wrap{max-height:330px}.note{line-height:1.7}#s4>.g{align-items:start}#s4 .kps{grid-row:1}.tabs{gap:5px}@media(max-width:1100px){#tlboxes{grid-template-columns:repeat(2,minmax(0,1fr))!important}.side{width:152px}}@media(max-width:820px){main{padding:14px}.app{display:block}.side{width:auto;min-height:0;margin-bottom:22px;padding:17px;border-radius:12px}.side h1{font-size:.95rem;margin:0 0 10px;padding:0}.tabs{margin:0;gap:3px}.tabs button{font-size:.69rem;padding:8px 10px;min-height:34px}.side>.note,.side>#gs,.side>#reset,.side>#gsm,.side>#fresh{display:none!important}#designHero h2{font-size:1.3rem}#designHero p{font-size:.64rem}.kps{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.k{min-height:95px;padding:15px}.k b{font-size:1.5rem}.k span{font-size:.65rem}#tlboxes{grid-template-columns:1fr!important}.salesCharts{grid-template-columns:1fr}#sr .k{min-height:90px;padding:13px}#sr .k b{font-size:1.25rem}.cd{padding:17px}#sr .fl>div{flex-basis:125px}.salesCharts .ch{height:245px}}`;document.head.appendChild(ds);var hero=document.createElement('header');hero.id='designHero';hero.innerHTML='<div><h2>Dashboard</h2><p>Company performance · private dashboard</p></div><span class="livepill">NOV 2026</span>';document.querySelector('.mn').prepend(hero);var dh=render;render=function(){dh();hero.querySelector('h2').textContent=cur===si?'Sales dashboard':cur===4?'Team dashboard':SP[cur][0]};INK='#756d8e';MUTE='#a8a1b7';GRID='rgba(110,90,140,.07)';var sv=salesView;salesView=function(){sv();var r=salesData;if(!r)return;var area=document.querySelector('#sr canvas#strend').closest('.cd');if(!document.getElementById('productDonut')){var row=document.createElement('div');row.className='salesCharts';area.before(row);row.appendChild(area);var d=document.createElement('div');d.className='cd';d.innerHTML='<h3>Revenue by product</h3><div class="ch"><canvas id="productDonut"></canvas></div>';row.appendChild(d)}var data=r.ranks?r.ranks[1]:null;if(data&&window.Chart){if(CH.productDonut)CH.productDonut.destroy();CH.productDonut=new Chart($('productDonut'),{type:'doughnut',data:{labels:data.map(x=>x[0]),datasets:[{data:data.map(x=>x[2]),backgroundColor:['#8353ed','#fb7b91','#ffc271','#45b9c3','#7d9aef','#cba5f0','#ddd6f4'],borderWidth:0,hoverOffset:4}]},options:{maintainAspectRatio:false,cutout:'76%',plugins:{legend:{position:'bottom',labels:{color:INK,boxWidth:8,font:{size:10}}}}}})}if(CH.strend){var c=CH.strend;c.config.type='line';c.data.datasets[0].backgroundColor='rgba(165,112,232,.17)';c.data.datasets[0].borderColor='#a36bdf';c.data.datasets[0].borderWidth=2;c.data.datasets[0].fill=true;c.data.datasets[0].tension=.38;c.data.datasets[0].pointRadius=2;c.update()}};
var themebox=document.createElement("div");themebox.innerHTML='<label for="themeChoice">Dashboard theme</label><select id="themeChoice">'+TH.map(function(t,i){return '<option value="'+i+'">'+t.n+'</option>'}).join('')+'</select>';themebox.style.cssText='min-width:155px';hero.appendChild(themebox);$("themeChoice").onchange=function(){applyTheme(+this.value)};var at=applyTheme;applyTheme=function(i){at(i);$("themeChoice").value=i};var borderStyle=document.createElement("style");borderStyle.textContent='.tlcard,.cd{border:2px solid transparent!important;background:linear-gradient(var(--surface,var(--card)),var(--surface,var(--card))) padding-box,linear-gradient(125deg,var(--a2),var(--a1),var(--a3)) border-box!important;box-shadow:0 6px 22px color-mix(in srgb,var(--a2) 10%,transparent)}.tlcard{border-radius:16px}.tlcard:nth-child(3n+2){background:linear-gradient(var(--surface,var(--card)),var(--surface,var(--card))) padding-box,linear-gradient(125deg,var(--a1),var(--a3)) border-box!important}.tlcard:nth-child(3n){background:linear-gradient(var(--surface,var(--card)),var(--surface,var(--card))) padding-box,linear-gradient(125deg,var(--a3),var(--a2)) border-box!important}#designHero{flex-wrap:wrap}#designHero .livepill{display:none}#themeChoice{font-size:.75rem;border-radius:8px;min-height:38px}#sr>.fl{background:var(--card)}.tlmeta b{color:var(--ink)}.tlhead small,.tlcard>.note{color:var(--mute)}th{background:#3a2fd1}td{color:var(--ink)}@media(max-width:820px){#designHero>div:first-child{flex:1 0 100%}}';document.head.appendChild(borderStyle);applyTheme(8);var lastCss=document.createElement("style");lastCss.textContent='#fl select,#sr select{background:var(--inp);color:var(--ink)}#sr.cd{border:0!important;background:none!important;box-shadow:none!important}#sr .g{gap:18px}#sr .cd{padding:20px}.tlfoot{border-color:var(--line)}';document.head.appendChild(lastCss);
var surfaceTheme=applyTheme;applyTheme=function(i){document.documentElement.style.setProperty('--surface',TH[i].sf||(TH[i].d?'#1c1833':'#ffffff'));surfaceTheme(i)};applyTheme(8);
var powerOld=salesView;salesView=function(){powerOld();var r=salesData;if(!r)return;var root=$('sr');var content=root.querySelector('.g');content.innerHTML='<div class="cd s6"><h3>Center Wise Sales Count</h3><div class="ch"><canvas id="pcenter"></canvas></div></div><div class="cd s6"><h3>Month Wise Count</h3><div class="ch"><canvas id="pmonth"></canvas></div></div><div class="cd s6"><h3>Agent Wise Sales Count</h3><div class="ch" style="height:390px"><canvas id="pagent"></canvas></div><p class="note">Top 20 by sales count.</p></div><div class="cd s6"><h3>TL Wise Sales Count</h3><div class="ch" style="height:390px"><canvas id="ptl"></canvas></div></div><div class="cd s12" style="display:none"><h3>Agent sales details · selected period</h3><div class="wrap"><table><thead><tr><th>Agent</th><th>Sales count</th></tr></thead><tbody>'+r.countRanks[3].map(function(x){return '<tr><td>'+esc(x[0])+'</td><td>'+sf(x[1])+'</td></tr>'}).join('')+'</tbody></table></div></div>';var pal=['#ff755f','#b4ff27','#00d9e7','#c7ff32','#ffd420','#ff8fba'];function bars(id,rows,h){mk(id,rows.map(x=>x[0]),rows.map(x=>x[1]),rows.map((x,i)=>pal[i%pal.length]),h)}function bars2(id,rows,h,cf){mk(id,rows.map(function(x){return x[0]}),rows.map(function(x){return x[1]}),rows.map(function(x,i){return(cf&&ccol(cf(x[0])))||pal[i%pal.length]}),h)}bars2('pcenter',r.countRanks[0],false,function(n){return n});mk('pmonth',r.monthCounts.map(function(x){return x[0]}),r.monthCounts.map(function(x){return x[1]}),r.monthCounts.map(function(){return '#1E90FF'}));bars2('pagent',r.countRanks[3].slice(0,20),true,function(n){return(r.agentOffice||{})[n]});if(CH.pagent&&CH.pagent.options.scales.x){CH.pagent.options.scales.x.ticks.display=false;CH.pagent.update()}bars2('ptl',r.countRanks[2],false,function(n){return(r.tlOffice||{})[n]});var old=root.querySelector('.fl');function options(id,label,vals,value,all){return '<div><label for="'+id+'">'+label+'</label><select id="'+id+'">'+(all?'<option value="ALL">All</option>':'')+vals.map(x=>'<option'+(x===value?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div>'}function optionsM(id,label,vals,selArr){return '<div><label for="'+id+'">'+label+'</label><select id="'+id+'" multiple size="4">'+'<option value="ALL"'+(selArr.indexOf('ALL')>=0?' selected':'')+'>All</option>'+vals.map(x=>'<option value="'+esc(x)+'"'+(selArr.indexOf(x)>=0?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div>'}old.innerHTML=options('sy','Year',r.years,r.year,true)+optionsM('sm','Month',r.months.filter(m=>r.year==='ALL'||m.slice(-4)===r.year),(salesFilter.months&&salesFilter.months.length?salesFilter.months:(r.month==='ALL'?['ALL']:[r.month])))+options('so','Center',r.offices,r.office||'ALL',true)+options('sd','Sale Date',r.dates,r.date||'ALL',true)+options('st','TL',r.leaders,r.leader||'ALL',true)+options('sa','Agent',r.agents,r.agent||'ALL',true);['sy','sm','so','sd','st','sa'].forEach(function(id){$(id).onchange=function(){var smv=Array.prototype.map.call($('sm').selectedOptions,function(o){return o.value});salesFilter={year:$('sy').value,month:'ALL',office:$('so').value==='ALL'?'':$('so').value,date:$('sd').value==='ALL'?'':$('sd').value,leader:$('st').value==='ALL'?'':$('st').value,agent:$('sa').value==='ALL'?'':$('sa').value};if(id!=='sy'&&smv.indexOf('ALL')<0&&smv.length>1){salesFilter.months=smv}else if(id!=='sy'&&smv.indexOf('ALL')<0&&smv.length===1){salesFilter.month=smv[0]}if(id==='sy'){salesFilter.month='ALL';salesFilter.date=''}if(id==='sm')salesFilter.date='';if(id==='so'){salesFilter.leader='';salesFilter.agent=''}if(id==='st')salesFilter.agent='';if(LEDGER)salesApply();else salesPull()}});root.querySelector('.kps').innerHTML=[['Sales count',r.totals[3]],['Centers',r.countRanks[0].length],['Agents with sales',r.countRanks[3].length],['Revenue received',r.totals[0]]].map(x=>'<div class="k"><b>'+sf(x[1])+'</b><span>'+x[0]+'</span></div>').join('');var sbk=$('srBreakup');if(!sbk){sbk=document.createElement('p');sbk.id='srBreakup';sbk.className='note';root.querySelector('.kps').after(sbk)}if(r.monthBreakup&&r.monthBreakup.length>1){sbk.hidden=false;sbk.textContent='Combined over '+r.monthBreakup.length+' months: '+r.totals[3]+' sales rows, revenue '+sf(r.totals[0])+' · '+r.monthBreakup.map(function(x){return x[0]+': '+x[1]+' rows, '+sf(x[2])}).join(' + ')}else{sbk.hidden=true}};var powerCss=document.createElement('style');powerCss.textContent='#sr .fl{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;padding:15px;border-radius:12px}#sr .fl>div{min-width:0}#sr .ch{min-height:270px}#sr .g{margin-top:18px}#sr th:first-child,#sr td:first-child{position:sticky;left:0;background:var(--card)}@media(max-width:1000px){#sr .fl{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:600px){#sr .fl{grid-template-columns:repeat(2,minmax(0,1fr))}}';document.head.appendChild(powerCss);
SP[si][1]=function(){salesView()};
var showZero=false;var zv=salesView;salesView=function(){zv();var r=salesData;if(!r||!D)return;var old=$('salesZero');if(old)old.remove();var p=document.createElement('div');p.id='salesZero';p.className='cd s12';var mi=D.months.findIndex(function(m){return m.replace('-',' ')===r.month});if(mi<0||r.date||r.agent||r.leader){p.innerHTML='<h3>Active agents · zero-sales check</h3><p class="note">Choose one full month and All dates, TLs and agents to compare the active roster with the sales ledger. Center selection is supported.</p>'}else{var keys={};D.agents.forEach(function(a){var k=a.name.trim().toLowerCase()+'|'+a.center.trim().toLowerCase();keys[k]=(keys[k]||0)+1});var active=D.agents.filter(function(a){return a.status==='Active'&&(!r.office||a.center.trim()===r.office)&&emp(a,mi)}),zero=[],review=[];active.forEach(function(a){var k=a.name.trim().toLowerCase()+'|'+a.center.trim().toLowerCase(),n=r.identityCounts[k]||0;if(keys[k]>1){review.push([a,'Duplicate name/center. Cannot assign sales safely.']);return}if(n===0&&a.v[mi]===0)zero.push(a);else if(n===0)review.push([a,a.v[mi]===null?'Roster monthly value missing. No exact ledger match.':'Roster reports sales, but no exact ledger match. Check name/office.'])});p.innerHTML='<div class="tlbar"><h3>Active agents · zero sales</h3><span class="pill off">'+zero.length+' confirmed zero</span></div><p class="note">Current Active status + employed in selected month + explicit 0 in roster + no exact name/center match in selected-month ledger. Missing or ambiguous rows are listed separately, never treated as zero.</p><div class="wrap"><table><thead><tr><th>Agent / Code</th><th>Center</th><th>TL</th><th>Sales</th></tr></thead><tbody>'+zero.map(function(a){return '<tr style="background:var(--zb)"><td>'+esc(a.name)+'<br><small>'+esc(a.code||'No code')+'</small></td><td>'+esc(a.center)+'</td><td>'+esc(a.tl)+'</td><td style="color:var(--r);font-weight:800">0</td></tr>'}).join('')+'</tbody></table></div><details><summary>'+review.length+' active rows need identity/data review</summary><div class="wrap"><table><thead><tr><th>Agent</th><th>Center</th><th>Reason</th></tr></thead><tbody>'+review.map(function(x){return '<tr><td>'+esc(x[0].name)+'</td><td>'+esc(x[0].center)+'</td><td>'+esc(x[1])+'</td></tr>'}).join('')+'</tbody></table></div></details>'}var grid=document.querySelector('#sr>.g');grid.append(p);var card=document.querySelector('#sr>.kps').lastElementChild;card.innerHTML='<b>'+(typeof zero!=='undefined'?zero.length:'-')+'</b><span>'+(typeof zero!=='undefined'?'Active zero-sales agents':'Zero-sales view needs one full month with All dates, TLs and agents')+'</span><span style="display:block;margin-top:7px;font-weight:700">Click to view agents ↗</span>';if(!can('zero_month')){if(card.parentNode)card.parentNode.removeChild(card);p.hidden=true;showZero=false}card.setAttribute('role','button');card.tabIndex=0;card.style.cursor='pointer';card.setAttribute('aria-expanded',String(showZero));p.hidden=!showZero;function openZero(){showZero=!showZero;p.hidden=!showZero;card.setAttribute('aria-expanded',String(showZero));if(showZero)p.scrollIntoView({behavior:'smooth',block:'start'})}card.onclick=openZero;card.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();openZero()}}};SP[si][1]=function(){salesView()};

var rc=SP[4][1];SP[4][1]=function(){rc();var teams=groups(FS.filter(a=>a.tl&&a.tl!=='Inactive'),a=>a.tl,null,F.filter(a=>a.tl&&a.tl!=='Inactive')).sort((a,b)=>b.s-a.s),colors=[['#2864ed','#753df2'],['#ef398b','#ff7918'],['#05bad0','#397cf8'],['#11be85','#88cf10'],['#fb3e69','#ff8241'],['#f59f05','#efdb19']];document.querySelectorAll('#tlboxes .tlcard').forEach(function(b,i){var t=teams[i],w=(t.cl||t.l).filter(a=>emp(a,K)&&a.v[K]!==null),bins=[0,0,0,0];w.forEach(function(a){bins[a.v[K]===0?0:a.v[K]<=2?1:a.v[K]<=4?2:3]++});var top=w.slice().sort((a,b)=>b.v[K]-a.v[K])[0],cs=colors[i%colors.length];b.style.setProperty('--h1',cs[0]);b.style.setProperty('--h2',cs[1]);b.innerHTML='<div class="refhead"><span class="refrank">#'+(i+1)+'</span><div><strong>'+esc(t.n)+'</strong><small>'+rlab(t)+' · '+t.c+' with month data</small></div><span class="refbadge">'+(t.ls!=null?t.ls:t.s)+'<small>'+(t.ls!=null?'sales · ledger':'sales')+'</small></span></div><div class="refbody"><div class="refstats"><div><b>'+t.s+'</b><small>'+(t.ls!=null?'Matched to roster agents':'Sales')+'</small></div><div><b>'+(t.c?r1(t.s/t.c):'-')+'</b><small>Avg / with data</small></div><div><b style="color:#ff657a">'+t.z+'</b><small>Zero sales</small></div></div><div class="reftrack" title="Agents by sales: red 0, orange 1–2, yellow 3–4, green 5+ (counts '+bins.join(' / ')+')">'+bins.map((n,j)=>'<i style="width:'+(w.length?n/w.length*100:0)+'%;background:'+['#fa526c','#ff8618','#ffc312','#18c59d'][j]+'"></i>').join('')+'</div><div class="reflegend">'+bins.map((n,j)=>'<span><i style="background:'+['#fa526c','#ff8618','#ffc312','#18c59d'][j]+'"></i>'+['0','1–2','3–4','5+'][j]+': '+n+'</span>').join('')+'</div><div class="reftop">★ Top: '+(top?esc(top.name)+' · '+top.v[K]+' sales':'No employed-month data')+'</div><div class="refhint">'+esc(D.months[K])+' · Click to view team ↗</div></div>'})};var refStyle=document.createElement('style');refStyle.textContent='#tlboxes{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:18px!important}.tlcard{padding:0!important;overflow:hidden;border-radius:17px!important;text-align:left;display:block!important;background:var(--surface,var(--card))!important;border:1px solid color-mix(in srgb,var(--a2) 35%,transparent)!important}.refhead{display:flex;align-items:center;gap:10px;background:linear-gradient(115deg,var(--h1),var(--h2));padding:18px 16px;color:#fff}.refhead strong{font-size:.9rem;display:block}.refhead small{display:block;color:#ffffffd9;font-size:.64rem;margin-top:3px}.refrank{padding:9px 7px;background:#ffffff33;border-radius:9px;font-weight:800}.refbadge{margin-left:auto;border:3px solid #ffffffa0;border-radius:50%;width:48px;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;flex:none;font-size:.9rem}.refbadge small{font-size:.5rem;margin:0}.refbody{padding:14px}.refstats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.refstats>div{background:color-mix(in srgb,var(--a2) 9%,var(--surface,var(--card)));border-radius:10px;padding:10px 5px;text-align:center}.refstats b{font-size:1rem;color:var(--ink);display:block}.refstats small{display:block;font-size:.62rem;color:var(--mute);margin-top:3px}.reftrack{height:7px;border-radius:5px;display:flex;overflow:hidden;background:var(--line);margin:13px 0 6px}.reflegend{display:flex;justify-content:space-between;font-size:.58rem;color:var(--mute)}.reflegend i{display:inline-block;width:5px;height:5px;border-radius:50%;margin-right:4px}.reftop{background:color-mix(in srgb,var(--a2) 9%,var(--surface,var(--card)));border-radius:8px;margin-top:12px;padding:8px;color:var(--ink);font-size:.65rem}.refhint{font-size:.6rem;color:var(--mute);margin-top:9px}.tlcard:hover{transform:translateY(-3px)}@media(max-width:650px){#tlboxes{grid-template-columns:1fr!important}.refhead{padding:16px}}';document.head.appendChild(refStyle);

var refColors=[['#2864ed','#753df2'],['#ef398b','#ff7918'],['#05bad0','#397cf8'],['#11be85','#88cf10'],['#fb3e69','#ff8241'],['#f59f05','#efdb19']];function decorateRef(b,t,i){var w=(t.cl||t.l).filter(a=>emp(a,K)&&a.v[K]!==null),bins=[0,0,0,0];w.forEach(function(a){bins[a.v[K]===0?0:a.v[K]<=2?1:a.v[K]<=4?2:3]++});var top=w.slice().sort((a,b)=>b.v[K]-a.v[K])[0],cs=refColors[i%refColors.length];b.style.setProperty('--h1',cs[0]);b.style.setProperty('--h2',cs[1]);b.innerHTML='<div class="refhead"><span class="refrank">#'+(i+1)+'</span><div><strong>'+esc(t.n)+'</strong><small>'+rlab(t)+' · '+t.c+' with month data</small></div><span class="refbadge">'+(t.ls!=null?t.ls:t.s)+'<small>'+(t.ls!=null?'sales · ledger':'sales')+'</small></span></div><div class="refbody"><div class="refstats"><div><b>'+t.s+'</b><small>'+(t.ls!=null?'Matched to roster agents':'Sales')+'</small></div><div><b>'+(t.c?r1(t.s/t.c):'-')+'</b><small>Avg / with data</small></div><div><b style="color:#ff657a">'+t.z+'</b><small>Zero sales</small></div></div><div class="reftrack" title="Agents by sales: red 0, orange 1–2, yellow 3–4, green 5+ (counts '+bins.join(' / ')+')">'+bins.map((n,j)=>'<i style="width:'+(w.length?n/w.length*100:0)+'%;background:'+['#fa526c','#ff8618','#ffc312','#18c59d'][j]+'"></i>').join('')+'</div><div class="reflegend">'+bins.map((n,j)=>'<span><i style="background:'+['#fa526c','#ff8618','#ffc312','#18c59d'][j]+'"></i>'+['0','1–2','3–4','5+'][j]+': '+n+'</span>').join('')+'</div><div class="reftop">★ Top: '+(top?esc(top.name)+' · '+top.v[K]+' sales':'No employed-month data')+'</div><div class="refhint">'+esc(D.months[K])+' · Click to view team ↗</div></div>'}
var tenurePick='';function twFm(n){return n==null||isNaN(n)?"-":Number(n).toLocaleString("en-IN")}
var TW=null,TWts=0,TWbusy=false,TWerr="",TWmon="",TWband="",TWst="";
window.__twRetry=function(){TW=null;TWerr="";SP[6][1]()};
window.__twPick=function(k){TWband=(TWband===k?"":k);SP[6][1]()};
window.__twMon=function(v){TWmon=v;TWband="";SP[6][1]()};
window.__twSt=function(v){TWst=v;SP[6][1]()};
function twLoad(cb){
 if(TWbusy)return;TWbusy=true;
 var tok="";try{tok=sessionStorage.getItem("ap.tok")||""}catch(e){}
 try{
  fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"getTenureWise",args:[tok]})})
   .then(function(r){return r.text().then(function(t){var j=null;try{j=JSON.parse(t)}catch(e){}
     TWbusy=false;
     if(j&&j.ok&&j.v){TW=j.v;TWts=Date.now();TWerr=""}
     else{TWerr=(j&&(j.error||"bad reply"))||("HTTP "+r.status)}
     cb&&cb()})})
   .catch(function(e){TWbusy=false;TWerr=String((e&&e.message)||e);cb&&cb()});
 }catch(e){TWbusy=false;TWerr=String(e);cb&&cb()}
}
function twML(m){var mo=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(String(m).slice(5,7))-1];return mo?mo+"-"+String(m).slice(2,4):String(m)}
function twMY(m){var mo=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(String(m).slice(5,7))-1];return mo?mo+" "+String(m).slice(0,4):String(m)}
SP[6][1]=function(){
 try{
 var host=$('s6').querySelector('.g');
 if(!TW){
  twLoad(function(){SP[6][1]()});
  setTimeout(function(){if(!TW&&!TWerr){TWerr="Tenure Wise read timed out";SP[6][1]()}},14000);
  host.innerHTML='<div class="cd s12"><h2>Tenure Wise</h2><p class="note">'+(TWerr?('Tenure Wise sheet abhi nahi aa raha \u00b7 <button class="mbtn" onclick="window.__twRetry()">Retry</button>'):'Tenure Wise sheet padh raha hoon\u2026')+'</p></div>';
  return;
 }
 if(!window.__twInit){window.__twInit=1;TWst=''}
 if(!document.getElementById('twrCSS')){
  var st=document.createElement('style');st.id='twrCSS';st.textContent="main:has(#s6:not([hidden])) #overviewKpis{display:none !important}main:has(#s6:not([hidden])) #fl{display:none !important}#s6>*:not(.g){display:none !important}#s6 .twr{color:var(--ink,#17203b);font-variant-numeric:tabular-nums}#s6 .twr .twrhead{background:var(--card,#fff);border:1px solid var(--line,#e6e9f2);border-bottom:6px solid #8f6110;border-radius:16px;padding:24px;text-align:center;box-shadow:0 10px 26px rgba(11,20,48,.06)}#s6 .twr .twrhead h3{margin:0;font-family:'Playfair Display',Georgia,serif;font-size:30px;font-weight:700;color:#6f4a0a}#s6 .twr .twrhead p{margin:6px 0 0;color:var(--mute,#6b7280);font-size:.85rem;letter-spacing:.04em}#s6 .twr .twrcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin:16px 0}#s6 .twr .twrc{background:linear-gradient(0deg,var(--bc-t,rgba(166,124,46,.10)),var(--bc-t,rgba(166,124,46,.10))),var(--card,#fff);border:1px solid var(--line,#e6e9f2);border-top:6px solid var(--bc,#8f6110);border-radius:14px;padding:16px 18px;box-shadow:0 12px 28px rgba(11,20,48,.12)}#s6 .twr .twrc h4{margin:0 0 2px;font-family:'Playfair Display',Georgia,serif;font-size:1.05rem;font-weight:700;color:var(--ink,#17203b)}#s6 .twr .twrc b{display:block;font-size:2.5rem;line-height:1.1;font-weight:700;color:var(--bc,#8f6110);font-family:'Playfair Display',Georgia,serif}#s6 .twr .twrc .sub{font-size:.8rem;font-weight:600;color:var(--ink,#17203b);opacity:.78;margin-top:4px}#s6 .twr .twrc .avgs{display:flex;gap:14px;margin-top:8px;font-size:.76rem;color:var(--mute,#6b7280);flex-wrap:wrap}#s6 .twr .twrc .avgs b{display:inline;font-size:.86rem;font-weight:700;color:var(--bc,#8f6110)}#s6 .twr h3.twrh{font-family:'Playfair Display',Georgia,serif;font-size:1.2rem;font-weight:700;color:#6f4a0a;border-left:5px solid #8f6110;padding-left:12px;margin:22px 0 10px}#s6 .twr .twbox{background:var(--card,#fff);border:1px solid var(--line,#e6e9f2);border-radius:14px;padding:8px 14px 12px;overflow-x:auto;box-shadow:0 10px 26px rgba(11,20,48,.06)}#s6 .twr table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:.84rem;background:transparent}#s6 .twr th,#s6 .twr td{padding:9px 10px;text-align:right;border-bottom:1px solid var(--line,#eceef4);color:var(--ink,#17203b);background:transparent}#s6 .twr th{background:rgba(143,97,16,.16);color:#5f3f08;font-weight:700;border-bottom:2px solid #8f6110}#s6 .twr td:first-child,#s6 .twr th:first-child{text-align:left}#s6 .twr tbody tr:hover td{background:rgba(143,97,16,.10)}#s6 .twr td b{color:#6f4a0a}#s6 .twr tr.tot td{border-top:2px solid #8f6110;font-weight:700;color:#17203b}#s6 .twr .twbar{display:flex;align-items:center;gap:12px;margin:10px 0}#s6 .twr .twbar span{width:56px;font-weight:600;font-size:.8rem;color:var(--mute,#6b7280)}#s6 .twr .twbar em{width:44px;text-align:right;font-style:normal;font-weight:700;font-size:.8rem;color:var(--ink,#17203b)}#s6 .twr .twtrack{flex:1;display:flex;height:26px;border-radius:4px;overflow:hidden;background:rgba(23,32,59,.06)}#s6 .twr .twtrack i{display:block;height:26px;line-height:26px;text-align:center;font-size:11px;color:#fff;font-style:normal;overflow:hidden}#s6 .twr .twleg{display:flex;gap:16px;flex-wrap:wrap;font-size:.78rem;color:var(--mute,#6b7280);margin:6px 0 2px}#s6 .twr .twleg i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px}.twr .tdot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:middle}.twr .cs{font-size:.72rem;color:var(--mute,#6b7280);font-weight:600}#s6 .twr .twtd{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:6px 0 2px}#s6 .twr .twtc{background:linear-gradient(0deg,var(--bc-t,rgba(23,32,59,.06)),var(--bc-t,rgba(23,32,59,.06))),var(--card,#fff);border:1px solid var(--line,#e6e9f2);border-top:5px solid var(--bc,#17203b);border-radius:12px;padding:12px 14px}#s6 .twr .twtc .l{font-size:.78rem;font-weight:700;color:var(--ink,#17203b);opacity:.85;text-transform:none}#s6 .twr .twtc b{display:block;font-size:1.9rem;line-height:1.15;font-weight:700;color:var(--bc,#17203b);font-family:'Playfair Display',Georgia,serif}#s6 .twr .twtc .s{font-size:.78rem;color:var(--ink,#17203b);opacity:.8;margin-top:2px}#s6 .twr .twfilters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0 4px;font-size:.8rem;color:var(--mute,#6b7280)}#s6 .twr .twfilters select{background:var(--card,#fff);color:var(--ink,#17203b);border:1px solid var(--line,#d9dEE9);border-radius:8px;padding:5px 8px;font-size:.82rem}#s6 .twr .twfoot{font-size:.76rem;color:var(--mute,#6b7280);margin-top:14px;line-height:1.7}@media(max-width:600px){#s6 .twr .twrhead{padding:20px 14px}#s6 .twr .twrhead h3{font-size:22px}#s6 .twr .twrcards{grid-template-columns:1fr 1fr;gap:10px}#s6 .twr .twrc{padding:12px 14px}#s6 .twr .twrc b{font-size:1.7rem}#s6 .twr .twrc .avgs{gap:8px;font-size:.7rem}}";
  document.head.appendChild(st);
 }

 var fAll=function(v){return !v||v==="All"};
 var fc=$('fc')?$('fc').value:"",ft=$('ft')?$('ft').value:"";
 if(window.__twC===undefined)window.__twC=fc;if(window.__twTl===undefined)window.__twTl=ft;if(window.__twB===undefined)window.__twB="";
 fc=window.__twC||"";ft=window.__twTl||"";var fband=window.__twB||"";
 window.__twC2=function(v){window.__twC=v;SP[6][1]()};
 window.__twTl2=function(v){window.__twTl=v;SP[6][1]()};
 window.__twB2=function(v){window.__twB=v;SP[6][1]()};
 var msAll={};(TW.rows||[]).forEach(function(r){msAll[r[0]]=1});
 var all=Object.keys(msAll).sort();
 var anchor=(TWmon&&msAll[TWmon])?TWmon:(all[all.length-1]||"");
 if(!(TWmon&&msAll[TWmon])&&anchor){TWmon=anchor}
 var ai=all.indexOf(anchor);
 var MS=all.slice(0,ai+1);
 var DS=(TWmon&&msAll[TWmon])?[anchor]:MS;
 var BALL=["6+","4-6","0-3"];
 var B=fband?[fband]:BALL;
 var LAB={"6+":"6+ Months","4-6":"4\u20136 Months","0-3":"0\u20133 Months"};
 var COL={"6+":"#8f6110","4-6":"#6a3f39","0-3":"#2c6058"};
 var TINT={"6+":"rgba(143,97,16,.17)","4-6":"rgba(106,63,57,.15)","0-3":"rgba(44,96,88,.15)"};
 var inF=function(r){return (fAll(fc)||r[1]===fc)&&(fAll(ft)||r[3]===ft)};
 var inS=function(r){return !TWst||r[5]===TWst};
 var inB=function(r){return !fband||r[4]===fband};
 var rows=(TW.rows||[]).filter(function(r){return inF(r)&&inS(r)&&inB(r)});
 var rowsAllSt=(TW.rows||[]).filter(inF);
 var normA=function(x){return String(x||'').trim().toLowerCase()};
 var tlSet={};(TW.rows||[]).forEach(function(r){var t=normA(r[3]);if(t)tlSet[t]=1});
 var A={};MS.forEach(function(m){A[m]={ag:0,sa:0,x:0,b:{}};B.forEach(function(k){A[m].b[k]={ag:0,sa:0}})});
 rows.forEach(function(r){var m=A[r[0]];if(!m)return;var s=Number(r[6])||0;var b=m.b[r[4]];if(!b)return;b.sa+=s;m.sa+=s;if(!tlSet[normA(r[2])]){b.ag++;m.ag++}});
 /* ledger ki woh sales jo kisi mapped agent par nahi - month total me judti hain, band columns me nahi */
 if(fAll(ft)&&!TWst)(TW.extra||[]).forEach(function(x){var m=A[x[0]];if(!m)return;if(!fAll(fc)&&x[1]!==fc)return;var s=Number(x[6])||0;if(!s)return;m.x+=s;m.sa+=s});
 var ledA=0;rows.forEach(function(r){if(r[0]===anchor)ledA+=Number(r[6])||0});
 (TW.extra||[]).forEach(function(x){if(x[0]!==anchor)return;if(!fAll(fc)&&x[1]!==fc)return;if(!fAll(ft))return;ledA+=Number(x[6])||0});
 var twFm2=function(n){return n==null||isNaN(n)?"-":Number(n).toFixed(2)};
 var avg=function(arr){return arr.length?arr.reduce(function(a,b){return a+b},0)/arr.length:0};
 var m3=MS.slice(-3),m6=MS.slice(-6);
 var cs={},tls={};(TW.rows||[]).forEach(function(r){if(r[1])cs[r[1]]=1;if(r[3])tls[r[3]]=1});
 var stAg=0,stSa=0;(TW.rows||[]).forEach(function(r){if(r[0]!==anchor||!inF(r)||!inS(r)||!inB(r))return;stAg++;stSa+=Number(r[6])||0});stSa+=(A[anchor]?A[anchor].x:0);
 var stAllAg=rowsAllSt.filter(function(r){return r[0]===anchor}).length;
 var stAllSa=rowsAllSt.filter(function(r){return r[0]===anchor}).reduce(function(a,r){return a+(Number(r[6])||0)},0)+(A[anchor]?A[anchor].x:0);
 var stNote='';
 if(TWst){stNote='<br><b>'+esc(TWst)+'</b> filter: '+stAg+' agents / '+twFm(stSa)+' sales \u00b7 All status: '+stAllAg+' agents / '+twFm(stAllSa)+' sales.';if(Math.abs(stSa-(A[anchor]?A[anchor].sa:0))<0.001)stNote+=' Is month me baaki agents ke sales 0 hain, isliye sales numbers same hain.'}
 var h='<div class="cd s12 twr">';
 h+='<div class="twrhead"><h3>Tenure wise - '+esc(twMY(anchor))+'</h3><p>'+(MS.length>1?(esc(twML(MS[0]))+' se '+esc(twML(anchor))+' \u00b7 '+MS.length+' months'):(esc(twML(anchor))+' \u00b7 1 month'))+' \u00b7 '+esc(TWst||'All status')+' \u00b7 averages: last 3 / last 6 months</p></div>';
 h+='<div class="twfilters"><label>Month <select onchange="window.__twMon(this.value)">'+[''].concat(MS).map(function(m){return '<option value="'+esc(m)+'"'+((TWmon?m===anchor:m==='')?' selected':'')+'>'+(m?esc(twML(m)):'All months')+'</option>'}).join('')+'</select></label>'
   +'<label>Status <select onchange="window.__twSt(this.value)">'+['','Active','Inactive'].map(function(v){return '<option value="'+v+'"'+(v===TWst?' selected':'')+'>'+(v||'All status')+'</option>'}).join('')+'</select></label>'
   +'<label>Centre <select onchange="window.__twC2(this.value)">'+[''].concat(Object.keys(cs).sort()).map(function(v){return '<option value="'+esc(v)+'"'+(v===fc?' selected':'')+'>'+(v||'All centres')+'</option>'}).join('')+'</select></label>'
   +'<label>TL <select onchange="window.__twTl2(this.value)">'+[''].concat(Object.keys(tls).sort()).map(function(v){return '<option value="'+esc(v)+'"'+(v===ft?' selected':'')+'>'+(v||'All TL')+'</option>'}).join('')+'</select></label>'
   +'<label>Tenure band <select onchange="window.__twB2(this.value)">'+[''].concat(BALL).map(function(v){return '<option value="'+esc(v)+'"'+(v===fband?' selected':'')+'>'+(v?(LAB[v]||v):'All bands')+'</option>'}).join('')+'</select></label>'
   +'<span>Status default All (Active + Inactive) \u00b7 All status: '+rowsAllSt.filter(function(r){return r[0]===anchor}).length+' agents / '+twFm(rowsAllSt.filter(function(r){return r[0]===anchor}).reduce(function(a,r){return a+(Number(r[6])||0)},0)+(A[anchor]?A[anchor].x:0))+' sales.'+stNote+'</span></div>';
 h+='<div class="twrcards">';
 B.forEach(function(k){
  var c=A[anchor]?A[anchor].b[k]:{ag:0,sa:0};
  h+='<div class="twrc" style="--bc:'+COL[k]+';--bc-t:'+TINT[k]+'"><h4>'+esc(LAB[k])+'</h4><b>'+twFm(c.sa)+'</b>'
   +'<div class="sub">'+esc(twML(anchor))+' sales \u00b7 '+c.ag+' agents'+(TWst?' \u00b7 '+esc(TWst):'')+'</div>'
   +'<div class="avgs"><span>3 month avg <b>'+avg(m3.map(function(m){return A[m]?A[m].b[k].sa:0})).toFixed(1)+'</b></span><span>6 month avg <b>'+avg(m6.map(function(m){return A[m]?A[m].b[k].sa:0})).toFixed(1)+'</b></span></div></div>';
 });
 var tAg=0;B.forEach(function(k){tAg+=(A[anchor]&&A[anchor].b[k]?A[anchor].b[k].ag:0)});
 var tSa=A[anchor]?A[anchor].sa:0;
 h+='<div class="twrc tot" style="--bc:#17203b;--bc-t:rgba(23,32,59,.07)"><h4>Total</h4><b>'+twFm(tSa)+'</b><div class="sub">'+esc(twML(anchor))+' sales \u00b7 '+tAg+' agents'+(TWst?' \u00b7 '+esc(TWst):'')+'</div><div class="avgs"><span>3 month avg <b>'+avg(m3.map(function(m){return A[m]?A[m].sa:0})).toFixed(1)+'</b></span><span>6 month avg <b>'+avg(m6.map(function(m){return A[m]?A[m].sa:0})).toFixed(1)+'</b></span></div></div>';
 h+='</div>';
 h+='<h3 class="twrh">Month wise: agents aur sales</h3><div class="twbox"><table data-nogt><thead><tr><th rowspan="2">Month</th>'+B.map(function(k){return '<th colspan="2">'+esc(LAB[k])+'</th>'}).join('')+'<th colspan="2">Total</th></tr><tr>'+B.map(function(){return '<th>Agents</th><th>Sales</th>'}).join('')+'<th>Agents</th><th>Sales</th></tr></thead><tbody>';
 MS.forEach(function(m){var a=A[m];h+='<tr><td>'+esc(twML(m))+'</td>'+B.map(function(k){return '<td>'+a.b[k].ag+'</td><td>'+twFm(a.b[k].sa)+'</td>'}).join('')+'<td><b>'+a.ag+'</b></td><td><b>'+twFm(a.sa)+'</b></td></tr>'});
 h+='</tbody></table></div>';
 h+='<p class="note" style="margin:6px 2px 0">Sales Report ledger se aa rahi hain; Total me woh sales bhi hain jo kisi mapped agent par nahi hain (band columns me nahi aati), isliye Total band ke jod se thoda zyada ho sakta hai.</p>';
 /* b202: TENURE WISE block - poora month/centre/TL/status filter ke hisaab se (till date hissa hata diya).
    Band wahi rule: har agent ka sabse naya month row band decide karta hai. Sales selected month(s) ki (Sales Report ledger, r[6]). */
 var selSet={};DS.forEach(function(m){selSet[m]=1});
 var latest={},latestBand={},latestCe={},latestName={},latestTl={},latestSt={};
 (TW.rows||[]).forEach(function(r){
  if(!inF(r)||!inS(r))return;
  var k=normA(r[2]);if(!k)return;
  if(!latest[k]||String(r[0])>latest[k])latest[k]=String(r[0]);
 });
 (TW.rows||[]).forEach(function(r){
  if(!inF(r)||!inS(r))return;
  var k=normA(r[2]);if(!k)return;
  if(String(r[0])===latest[k]){latestBand[k]=r[4];latestCe[k]=r[1];latestName[k]=r[2];latestTl[k]=r[3];latestSt[k]=r[5]}
 });
 /* selected month(s) me har agent ki sales */
 var saSel={};
 (TW.rows||[]).forEach(function(r){
  if(!inF(r)||!inS(r))return;
  if(!selSet[r[0]])return;
  var k=normA(r[2]);if(!k)return;
  saSel[k]=(saSel[k]||0)+(Number(r[6])||0);
 });
 /* centre ka poora roster total - har row ginti me hai, chahe band mapped ho ya na ho */
 var ceAll={};
 (TW.rows||[]).forEach(function(r){
  if(!inF(r)||!inS(r))return;
  if(!selSet[r[0]])return;
  var ce=String(r[1]||'').trim()||'-';
  ceAll[ce]=(ceAll[ce]||0)+(Number(r[6])||0);
 });
 /* ledger ki woh sales jo roster me kisi agent par nahi (TW.extra) */
 var exByCe={};
 if(fAll(ft)&&!TWst)(TW.extra||[]).forEach(function(x){
  if(!selSet[x[0]])return;
  if(!fAll(fc)&&x[1]!==fc)return;
  var s=Number(x[6])||0;if(!s)return;
  var ce=String(x[1]||'').trim()||'-';
  exByCe[ce]=(exByCe[ce]||0)+s;
 });
 var TDB={},tdAg=0,tdC={},tdList=[];
 B.forEach(function(k){TDB[k]={ag:0,sa:0}});
 Object.keys(latestBand).forEach(function(k){
  var band=latestBand[k];
  if(BALL.indexOf(band)<0)return; /* band na ho to bands me nahi - unmapped line me dikhta hai */
  var sa=saSel[k]||0;
  if(!(sa>0))return; /* sirf woh agents jinhone selected month(s) me sale ki */
  var ce=String(latestCe[k]||'').trim()||'-';
  var c=tdC[ce]=tdC[ce]||{tot:{ag:0,sa:0}};
  B.forEach(function(bk){c[bk]=c[bk]||{ag:0,sa:0}});
  c[band]=c[band]||{ag:0,sa:0};
  c[band].sa+=sa;c.tot.sa+=sa;
  var t=TDB[band];if(t){t.sa+=sa}
  tdList.push({n:String(latestName[k]||k),c:ce,tl:String(latestTl[k]||''),st:String(latestSt[k]||''),b:band,sa:sa,isTl:!!tlSet[k]});
  if(!tlSet[k]){c[band].ag++;c.tot.ag++;if(t)t.ag++;tdAg++}
 });
 var CO=['Thane','Malad','Pune','Navi Mumbai'];
 var ces=Object.keys(ceAll);Object.keys(exByCe).forEach(function(c){if(ces.indexOf(c)<0)ces.push(c)});Object.keys(tdC).forEach(function(c){if(ces.indexOf(c)<0)ces.push(c)});
 var ceTot={},unByCe={},unTot=0,grand=0;
 ces.forEach(function(ce){
  var all=(ceAll[ce]||0)+(exByCe[ce]||0);
  var mapped=tdC[ce]?tdC[ce].tot.sa:0;
  var un=Math.round((all-mapped)*100)/100;
  ceTot[ce]=all;grand+=all;
  if(un>0){unByCe[ce]=un;unTot+=un}
 });
 Object.keys(ceTot).sort().forEach(function(c){if(CO.indexOf(c)<0)CO.push(c)});
 window.__twTdList=tdList;
 var headPeriod=(TWmon&&msAll[TWmon])?twMY(anchor):'All months';
 var tdBlock='<h3 class="twrh">Tenure wise - '+esc(headPeriod)+'</h3><div class="twtd">';
 B.forEach(function(k){
  var t=TDB[k];
  tdBlock+='<div class="twtc" data-twp="1" data-twb="'+k+'" title="Click: is band ke agents" style="--bc:'+COL[k]+';--bc-t:'+TINT[k]+'"><div class="l">'+esc(LAB[k])+'</div><b>'+t.ag+'</b><div class="s">'+(t.ag===1?'agent':'agents')+' \u00b7 '+twFm(t.sa)+(Number(t.sa)===1?' sale':' sales')+'</div></div>';
 });
 tdBlock+='<div class="twtc tot" data-twp="1" data-twb="" title="Click: saare agents" style="--bc:#17203b;--bc-t:rgba(23,32,59,.06)"><div class="l">Total</div><b>'+tdAg+'</b><div class="s">'+(tdAg===1?'agent':'agents')+' \u00b7 '+twFm(grand)+(Number(grand)===1?' sale':' sales')+'</div></div>';
 tdBlock+='</div>';
 tdBlock+='<div class="twbox" style="margin-top:2px"><table data-nogt><thead><tr><th>Centre</th>'+B.map(function(k){return '<th><i class="tdot" style="background:'+COL[k]+'"></i>'+esc(LAB[k])+'</th>'}).join('')+'<th>Total</th></tr></thead><tbody>';
 CO.forEach(function(ce){
  if(!ceTot[ce]&&!tdC[ce])return;
  var x=tdC[ce]||{tot:{ag:0,sa:0}};
  tdBlock+='<tr data-twp="1" data-twb="" data-twc="'+esc(ce)+'"><td>'+esc(ce)+'</td>'+B.map(function(k){var v=x[k]||{ag:0,sa:0};return '<td data-twp="1" data-twb="'+k+'" data-twc="'+esc(ce)+'"><b>'+v.ag+'</b> '+(v.ag===1?'agent':'agents')+'<br><span class="cs">'+twFm(v.sa)+(Number(v.sa)===1?' sale':' sales')+'</span></td>'}).join('')+'<td><b>'+x.tot.ag+'</b> '+(x.tot.ag===1?'agent':'agents')+'<br><span class="cs">'+twFm(ceTot[ce]||0)+(Number(ceTot[ce]||0)===1?' sale':' sales')+'</span></td></tr>';
 });
 tdBlock+='<tr class="tot"><td>Total</td>'+B.map(function(k){var v=TDB[k];return '<td><b>'+v.ag+'</b> '+(v.ag===1?'agent':'agents')+'<br><span class="cs">'+twFm(v.sa)+(Number(v.sa)===1?' sale':' sales')+'</span></td>'}).join('')+'<td><b>'+tdAg+'</b> '+(tdAg===1?'agent':'agents')+'<br><span class="cs">'+twFm(grand)+(Number(grand)===1?' sale':' sales')+'</span></td></tr>';
 tdBlock+='</tbody></table></div>';
 var unParts=[];CO.forEach(function(ce){if(unByCe[ce])unParts.push(esc(ce)+' '+twFm(unByCe[ce]))});
 tdBlock+='<p class="note" style="margin:8px 2px 0">Unmapped: '+twFm(unTot)+(Number(unTot)===1?' sale':' sales')+(unParts.length?' ('+unParts.join(', ')+')':'')+' - ye sale kisi mapped agent par nahi hain, isliye bands me nahi hain.</p>';
 tdBlock+='<p class="note" style="margin:4px 2px 2px">Band har agent ke sabse naye month row se; sales '+esc(headPeriod)+' ki. Sirf woh agents gine hain jinhone is period me sale ki. TL agent count me nahi hain, unki sale sales total me hai.</p>';
 /* b206: Centre wise TILL DATE table - saare mahine, filters se independent (Google Hub wala table) */
 var _tdLatest={},_tdBand={},_tdCe={},_tdSa={},_tdSet={},_tdTl={},_tdSt={};
 (TW.rows||[]).forEach(function(r){var k=normA(r[2]);if(!k)return;if(!_tdLatest[k]||String(r[0])>_tdLatest[k])_tdLatest[k]=String(r[0]);});
 (TW.rows||[]).forEach(function(r){var k=normA(r[2]);if(!k)return;/* b206: same latest month me ek se zyada row ho to PEHLI row jeete (Thane pehle aata hai) - isse Google Hub ke numbers se match hota hai */if(String(r[0])===_tdLatest[k]&&!_tdSet[k]){_tdBand[k]=r[4];_tdCe[k]=r[1];_tdTl[k]=r[3];_tdSt[k]=r[5];_tdSet[k]=1}});
 (TW.rows||[]).forEach(function(r){var k=normA(r[2]);if(!k)return;if(String(r[0])!==String(anchor))return;_tdSa[k]=(_tdSa[k]||0)+(Number(r[6])||0);});
 var _tdUn={};if(TW.extra)(TW.extra||[]).forEach(function(x){if(String(x[0])!==String(anchor))return;if(!fAll(fc)&&x[1]!==fc)return;if(!fAll(ft))return;var sv=Number(x[6])||0;if(!sv)return;var cc=String(x[1]||'').trim()||'-';_tdUn[cc]=(_tdUn[cc]||0)+sv;});
 var _tdB={'6+':{ag:0,sa:0},'4-6':{ag:0,sa:0},'0-3':{ag:0,sa:0}},_tdC={},_tdAg=0,_tdSales=0,_tdList2=[];
 Object.keys(_tdBand).forEach(function(k){
  var b=_tdBand[k];if(BALL.indexOf(b)<0)b='4-6';
  var ce=String(_tdCe[k]||'').trim()||'-';
  /* b218: the till-date table follows the same filter bar as the block above it */
  if(!fAll(fc)&&ce!==fc)return;
  if(!fAll(ft)&&String(_tdTl[k]||'')!==ft)return;
  if(TWst&&String(_tdSt[k]||'')!==TWst)return;
  /* b227: Google Hub parity - till-date table sirf ACTIVE agents ginta hai (Vikas 17:15) */
  if(String(_tdSt[k]||'').trim().toLowerCase()!=='active')return;
  if(fband&&b!==fband)return;
  var sa=_tdSa[k]||0;
  var c=_tdC[ce]=_tdC[ce]||{tot:{ag:0,sa:0}};
  BALL.forEach(function(bk){c[bk]=c[bk]||{ag:0,sa:0}});
  _tdList2.push({n:String(latestName[k]||k),c:ce,tl:String(latestTl[k]||''),st:String(_tdSt[k]||''),b:b,sa:sa,isTl:false});
  c[b].sa+=sa;c.tot.sa+=sa;_tdB[b].sa+=sa;_tdSales+=sa;
  c[b].ag++;c.tot.ag++;_tdB[b].ag++;_tdAg++;

 });
 Object.keys(_tdUn).forEach(function(ce){var c=_tdC[ce]=_tdC[ce]||{tot:{ag:0,sa:0}};BALL.forEach(function(bk){c[bk]=c[bk]||{ag:0,sa:0}});c.tot.sa+=_tdUn[ce];_tdSales+=_tdUn[ce];});
 var _tdCO=['Thane','Malad','Pune','Navi Mumbai'];
 Object.keys(_tdC).sort().forEach(function(c){if(_tdCO.indexOf(c)<0)_tdCO.push(c)});
 var _cell=function(v,band,ce){return '<b>'+v.ag+'</b> '+(v.ag===1?'agent':'agents')+'<br><span class="cs">'+twFm(v.sa)+(Number(v.sa)===1?' sale':' sales')+'</span>'};
 var td2='<h3 class="twrh">Tenure wise - '+esc(twMY(anchor))+'</h3><div class="twtd">';
 BALL.forEach(function(k){var v=_tdB[k]||{ag:0,sa:0};
  td2+='<div class="twtc" data-twp="2" data-twb="'+k+'" title="Click: is band ke agents" style="--bc:'+COL[k]+';--bc-t:'+TINT[k]+'"><div class="l">'+esc(LAB[k])+'</div><b>'+v.ag+'</b><div class="s">'+(v.ag===1?'agent':'agents')+' \u00b7 '+twFm(v.sa)+(Number(v.sa)===1?' sale':' sales')+'</div></div>';
 });
 td2+='<div class="twtc tot" data-twp="2" data-twb="" title="Click: saare agents" style="--bc:#17203b;--bc-t:rgba(23,32,59,.06)"><div class="l">Total</div><b>'+_tdAg+'</b><div class="s">'+(_tdAg===1?'agent':'agents')+' \u00b7 '+twFm(_tdSales)+(Number(_tdSales)===1?' sale':' sales')+'</div></div></div>';
 td2+='<div class="twbox"><table data-nogt><thead><tr><th>Centre</th>'+BALL.map(function(k){return '<th><i class="tdot" style="background:'+COL[k]+'"></i>'+esc(LAB[k])+'</th>'}).join('')+'<th>Total</th></tr></thead><tbody>';
 _tdCO.forEach(function(ce){var x=_tdC[ce];if(!x)return;
  td2+='<tr data-twp="2" data-twb="" data-twc="'+esc(ce)+'"><td>'+esc(ce)+'</td>'+BALL.map(function(k){return '<td data-twp="2" data-twb="'+k+'" data-twc="'+esc(ce)+'">'+_cell(x[k]||{ag:0,sa:0})+'</td>'}).join('')+'<td data-twp="2" data-twb="" data-twc="'+esc(ce)+'">'+_cell(x.tot)+'</td></tr>';
 });
 td2+='<tr class="tot"><td>Total</td>'+BALL.map(function(k){return '<td>'+_cell(_tdB[k])+'</td>'}).join('')+'<td>'+_cell({ag:_tdAg,sa:_tdSales})+'</td></tr>';
 td2+='</tbody></table></div><p class="note" style="margin:8px 2px 2px">Agents till date, band uske sabse naye month row se. Sirf woh agents gine hain jinhone '+esc(twMY(anchor))+' me sale ki (active); zero-sale agents is block me nahi hain, isliye upar ke month table ke agents se kam hain (sales dono jagah 214). Total me woh sale bhi hai jo kisi mapped agent par nahi (band cells me nahi aati). Cards aur table upar ke filter bar (month, status, centre, TL, tenure band) ko follow karte hain. Har card / row / cell click par us band ke agents khulte hain.</p>';

 /* b238: till-date block - har card/row/cell click par us band ke agents ka popup (Vikas, 30 Dec) */
 window.__twAnchor=anchor;window.__twTdList2=_tdList2;
 if(!window.__twTdPop){
  var _pst=document.createElement('style');_pst.id='twpStyle';
  _pst.textContent='#twpmask{position:fixed;inset:0;background:rgba(18,14,38,.58);z-index:9998;display:flex;align-items:center;justify-content:center;padding:18px}#twpmask[hidden]{display:none}#twpmodal{background:var(--card,var(--surface,#fff));color:var(--ink);border-radius:16px;width:100%;max-width:820px;max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(10,6,30,.35)}#twpmodal .twph{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:14px 16px 10px;border-bottom:1px solid var(--line)}#twpmodal .twph h3{margin:0;font-size:1rem}#twpmodal .twph small{display:block;color:var(--mute);font-size:.72rem;margin-top:3px;font-weight:400}#twpmodal .twpx{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:9px;width:32px;height:32px;cursor:pointer;flex:none;font-size:1rem}#twpmodal .twpb{padding:0 16px 14px;overflow:auto}#twpmodal table{width:100%;border-collapse:collapse;font-size:.78rem}#twpmodal th{position:sticky;top:0;background:var(--card,var(--surface,#fff));text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);font-size:.66rem;text-transform:uppercase;color:var(--mute)}#twpmodal td{padding:6px 8px;border-bottom:1px solid var(--line)}#twpmodal td.r{text-align:right;font-variant-numeric:tabular-nums}.twr .twtc[data-twp],.twr .twbox td[data-twp],.twr .twbox tr[data-twp]{cursor:pointer}.twr .twtc[data-twp]:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.18)}.twr .twbox td[data-twp]:hover,.twr .twbox tr[data-twp]:hover td{background:color-mix(in srgb,var(--a2) 12%,transparent)}';
  document.head.appendChild(_pst);
  window.__twTdPop=function(which,band,centre){
   var all=(String(which)==='2')?(window.__twTdList2||[]):(window.__twTdList||[]);
   var list=all.filter(function(x){if(band&&x.b!==band)return false;if(centre&&x.c!==centre)return false;return true}).sort(function(a,b){return (b.sa-a.sa)||String(a.n).localeCompare(String(b.n))});
   var sales=0,ag=0;list.forEach(function(x){sales+=x.sa;if(!x.isTl)ag++});
   var title=(band?('Tenure '+band):'Tenure - saare bands')+(centre?(' · '+centre):' · sab centres');
   var mask=document.getElementById('twpmask');
   if(!mask){mask=document.createElement('div');mask.id='twpmask';mask.hidden=true;mask.setAttribute('role','dialog');mask.setAttribute('aria-modal','true');mask.innerHTML='<div id="twpmodal"><div class="twph"><div><h3></h3><small></small></div><button class="twpx" aria-label="Close">&#10005;</button></div><div class="twpb"></div></div>';document.body.appendChild(mask);mask.addEventListener('click',function(e){if(e.target===mask||String(e.target.className||'').indexOf('twpx')>=0)mask.hidden=true});document.addEventListener('keydown',function(e){if(e.key==='Escape'){var m=document.getElementById('twpmask');if(m)m.hidden=true}})}
   mask.querySelector('h3').textContent=title;
   mask.querySelector('small').textContent=ag+' agents · '+twFm(sales)+(Number(sales)===1?' sale':' sales')+' · '+twML(window.__twAnchor)+' · sale desc';
   mask.querySelector('.twpb').innerHTML=list.length?('<div class="wrap"><table><thead><tr><th>Agent</th><th>Centre</th><th>TL</th><th>Band</th><th>Status</th><th style="text-align:right">Sales</th></tr></thead><tbody>'+list.map(function(x){return '<tr><td><b>'+esc(x.n)+'</b></td><td>'+esc(x.c)+'</td><td>'+esc(x.tl||'-')+'</td><td>'+esc(x.b)+'</td><td>'+esc(x.st||'-')+'</td><td class="r"><b>'+twFm(x.sa)+'</b></td></tr>'}).join('')+'</tbody></table></div>'):'<p class="note">Is filter par koi agent nahi.</p>';
   mask.hidden=false;
  };
  document.addEventListener('click',function(e){var el=(e.target&&e.target.closest)?e.target.closest('[data-twp]'):null;if(!el)return;e.preventDefault();e.stopPropagation();window.__twTdPop(el.getAttribute('data-twp'),el.getAttribute('data-twb')||'',el.getAttribute('data-twc')||'')},true);
 }
 h+=td2;
 /* b220: one source of truth - the sidebar Status / Team Leader / Tenure filters drive this
    block and the till-date table, and the block's own bar mirrors the same state. */
 try{
  var _fs=$('fs'),_fn=$('fn'),_ft=$('ft');
  var _fnv=fband==='6+'?'6+ Months':fband==='4-6'?'4–6 Months':fband==='0-3'?'0–3 Months':'';
  /* wrap the block's own setters once, so a change made in the block's bar mirrors back
     into the sidebar exactly (including back to All) */
  ['__twSt','__twB2','__twTl2','__twC2'].forEach(function(k){var f=window[k];if(typeof f!=='function'||f.__w)return;var w=function(){window.__twTouched=1;return f.apply(null,arguments)};w.__w=1;window[k]=w});
  if(window.__twTouched){
   if(_fs&&_fs.value!==(TWst||''))_fs.value=TWst||'';
   if(_fn&&_fn.value!==_fnv)_fn.value=_fnv;
   if(_ft&&_ft.value!==(fAll(ft)?'':ft))_ft.value=fAll(ft)?'':ft;
  }
  if(_fs&&!_fs.__twHooked){_fs.__twHooked=1;_fs.addEventListener('change',function(){try{window.__twSt&&window.__twSt(this.value)}catch(e){}})}
  if(_fn&&!_fn.__twHooked){_fn.__twHooked=1;_fn.addEventListener('change',function(){var v=String(this.value||'');var b=/^0/.test(v)?'0-3':(/^(4|3)/.test(v)?'4-6':(/^6/.test(v)?'6+':''));try{window.__twB2&&window.__twB2(b)}catch(e){}})}
  if(_ft&&!_ft.__twHooked){_ft.__twHooked=1;_ft.addEventListener('change',function(){try{window.__twTl2&&window.__twTl2(this.value)}catch(e){}})}
 }catch(e){}
 h+='<h3 class="twrh">Month wise sales</h3><div class="twbox"><div class="twleg">'+B.map(function(k){return '<span><i style="background:'+COL[k]+'"></i>'+esc(LAB[k])+'</span>'}).join('')+'</div>';
 var mx=0;DS.forEach(function(m){mx=Math.max(mx,A[m].sa)});
 DS.forEach(function(m){var a=A[m];
  h+='<div class="twbar"><span>'+esc(twML(m))+'</span><div class="twtrack">'+B.map(function(k){var v=a.b[k].sa;var w=mx?v/mx*100:0;return v?'<i style="width:'+w+'%;background:'+COL[k]+'" title="'+esc(LAB[k])+': '+v+'">'+(w>7?v:'')+'</i>':''}).join('')+(a.x?'<i style="width:'+(mx?a.x/mx*100:0)+'%;background:#9aa0ad" title="Unmapped: '+a.x+'"></i>':'')+'</div><em>'+twFm(a.sa)+'</em></div>';
 });
 h+='</div>';
 var tbl=function(title,val,dp){
  var s='<h3 class="twrh">'+esc(title)+'</h3><div class="twbox"><table data-nogt><thead><tr><th>Month</th>'+B.map(function(k){return '<th>'+esc(LAB[k])+'</th>'}).join('')+'<th>Total</th></tr></thead><tbody>';
  var _fmt=function(v){return dp?Number(v||0).toFixed(dp):v};
  DS.forEach(function(m){var a=A[m];s+='<tr><td>'+esc(twML(m))+'</td>'+B.map(function(k){return '<td>'+_fmt(val(a.b[k]))+'</td>'}).join('')+'<td><b>'+_fmt(val(a))+'</b></td></tr>'});
  var row=function(lab,set){var cells=B.map(function(k){var v=avg(set.map(function(m){return val(A[m].b[k])}));return '<td>'+v.toFixed(dp)+'</td>'}).join('');return '<tr class="tot"><td>'+lab+'</td>'+cells+'<td>'+avg(set.map(function(m){return val(A[m])})).toFixed(dp)+'</td></tr>'};
  s+=row('Last 3 months avg',m3)+row('Last 6 months avg',m6);
  return s+'</tbody></table></div>';
 };
 h+=tbl('Agents',function(x){return x.ag},0);
 h+=tbl('Sales',function(x){return x.sa},0);
 h+=tbl('Sales per agent',function(x){return x.ag?x.sa/x.ag:0},2);
 var cAgg=function(months){
  var M={};rows.forEach(function(r){if(months.indexOf(r[0])<0)return;var c=M[r[1]]=M[r[1]]||{b:{},t:0};c.b[r[4]]=(c.b[r[4]]||0)+(Number(r[6])||0);c.t+=(Number(r[6])||0)});
  Object.keys(M).forEach(function(c){B.forEach(function(k){M[c].b[k]=(M[c].b[k]||0)/months.length});M[c].t=M[c].t/months.length});
  return M;
 };
 var c3=cAgg(m3),c6=cAgg(m6);
 var ctab=function(title,M,dp){
  var s='<h3 class="twrh">'+esc(title)+'</h3><div class="twbox"><table data-nogt><thead><tr><th>Center</th>'+B.map(function(k){return '<th>'+esc(LAB[k])+'</th>'}).join('')+'<th>Total</th></tr></thead><tbody>';
  Object.keys(M).sort().forEach(function(c){s+='<tr><td>'+esc(c)+'</td>'+B.map(function(k){return '<td>'+(M[c].b[k]||0).toFixed(dp)+'</td>'}).join('')+'<td><b>'+M[c].t.toFixed(dp)+'</b></td></tr>'});
  return s+'</tbody></table></div>';
 };
 h+=ctab('Center wise sales: last 3 months avg',c3,1);
 h+=ctab('Center wise sales: last 6 months avg',c6,1);
 var q4=(TWmon&&msAll[TWmon])?[anchor]:MS.slice(-3);
 var qAgg=function(key){
  var M={};
  rows.forEach(function(r){var k=String(r[key]||"-").trim()||"-";var c=M[k]=M[k]||{m:{},ag:0,sa:0,z:0};
   if(q4.indexOf(r[0])>=0)c.m[r[0]]=(c.m[r[0]]||0)+(Number(r[6])||0);
   if(r[0]===anchor){c.ag++;var s=Number(r[6])||0;c.sa+=s;if(!s)c.z++}});
  return M;
 };
 var qtab=function(title,M){
  var s='<h3 class="twrh">'+esc(title)+'</h3><div class="twbox"><table data-nogt><thead><tr><th>'+(title.indexOf('TL')>=0?'TL':'Center')+'</th>'+q4.map(function(m){return '<th>'+esc(twML(m))+' sales</th>'}).join('')+'<th>'+esc(twML(anchor))+' agents</th><th>'+esc(twML(anchor))+' per agent</th><th>'+esc(twML(anchor))+' zero-sale %</th></tr></thead><tbody>';
  var tot={ag:0,sa:0,z:0,m:{}};
  Object.keys(M).sort().forEach(function(k){var c=M[k];
   s+='<tr><td>'+esc(k)+'</td>'+q4.map(function(m){return '<td>'+twFm(c.m[m]||0)+'</td>'}).join('')+'<td>'+c.ag+'</td><td>'+(c.ag?(c.sa/c.ag).toFixed(2):'-')+'</td><td>'+(c.ag?Math.round(c.z/c.ag*100)+'%':'-')+'</td></tr>';
   tot.ag+=c.ag;tot.sa+=c.sa;tot.z+=c.z;q4.forEach(function(m){tot.m[m]=(tot.m[m]||0)+(c.m[m]||0)});
  });
  s+='<tr class="tot"><td>Total</td>'+q4.map(function(m){return '<td>'+twFm(tot.m[m]||0)+'</td>'}).join('')+'<td>'+tot.ag+'</td><td>'+(tot.ag?(tot.sa/tot.ag).toFixed(2):'-')+'</td><td>'+(tot.ag?Math.round(tot.z/tot.ag*100)+'%':'-')+'</td></tr>';
  return s+'</tbody></table></div>';
 };
 h+=qtab('Center wise (Q4)',qAgg(1));
 h+=qtab('TL wise (Q4)',qAgg(3));
 var sheetA=0;rows.forEach(function(r){if(r[0]===anchor)sheetA+=Number(r[7])||0});
 h+='<div class="twfoot">Sheet: '+twFm(sheetA)+' \u00b7 Ledger: '+twFm(ledA)+' ('+esc(twML(anchor))+', '+esc(fc||'All centres')+').<br>Ginti me Active aur Inactive dono hain. 3\u20136 Months ko 4\u20136 Months me joda gaya. December ka data poora na ho sakta hai.</div>';
 h+='</div>';
 host.innerHTML=h;
 if(!window.__twWatch){window.__twWatch=1;["fc","ft"].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener("change",function(){window.__twC=undefined;window.__twTl=undefined;var _s6=document.getElementById("s6");if(!_s6||getComputedStyle(_s6).display==="none")return;var tries=0;(function again(){tries++;var t=document.body.innerText;if(t.indexOf("Tenure wise Sales Report")>=0)return;var b=[].slice.call(document.querySelectorAll("button")).filter(function(x){return x.textContent.trim()==="Tenure Wise"})[0];if(b)b.click();if(tries<6)setTimeout(again,600)})()})})}
 if(window.__twCh&&window.__twCh.destroy){try{window.__twCh.destroy()}catch(e){};window.__twCh=null}
 }catch(e){try{var _h=$('s6');if(_h){var _g=_h.querySelector('.g');if(_g)_g.innerHTML='<div class="cd s12"><h2>Tenure Wise</h2><p class="note">Tenure Wise render error: '+String((e&&e.message)||e)+'</p></div>'}}catch(e2){};if(window.console&&console.error)console.error('twRender',e)}
}
;var tenureStyle=document.createElement('style');tenureStyle.textContent='#tenureboxes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:18px}#tenuredetail{scroll-margin-top:15px}@media(max-width:650px){#tenureboxes{grid-template-columns:1fr}}';document.head.appendChild(tenureStyle);

var centerBase=SP[2][1],centerPick='';SP[2][1]=function(){centerBase();var host=$('s2').querySelector('.g'),area=$('centercards');if(!area){area=document.createElement('div');area.id='centercards';area.className='cd s12';host.prepend(area)}var o=groups(FS,a=>a.center,"byCenter",F).sort((a,b)=>(b.ls!=null?b.ls:b.s)-(a.ls!=null?a.ls:a.s));area.innerHTML='<h2>Center Wise · '+esc(D.months[K])+'</h2><p class="note">Ranked by Sales Report ledger sales; roster-cohort figures labeled separately · Click a center to view TLs and agents</p><div id="centerboxes"></div><div id="centerdetail"></div>';o.forEach(function(t,i){var b=document.createElement('button');b.className='tlcard';b.setAttribute('aria-expanded',centerPick===t.n);b.setAttribute('aria-controls','centerdetail');decorateRef(b,t,i);b.querySelector('.refhead small').textContent=rlab(t)+' · '+t.c+' with month data';b.querySelector('.refhint').textContent=D.months[K]+' · Click for TLs and agents ↗';b.onclick=function(){centerPick=t.n;SP[2][1]();$('centerdetail').scrollIntoView({behavior:'smooth',block:'start'})};$('centerboxes').appendChild(b)});var t=o.find(t=>t.n===centerPick),p=$('centerdetail');p.hidden=!t;if(t){var leaders=groups(t.l,a=>a.tl,"byTl").sort((a,b)=>(b.ls!=null?b.ls:b.s)-(a.ls!=null?a.ls:a.s));p.innerHTML='<div class="tlbar"><h2>'+esc(t.n)+' · TLs and agents</h2><button class="tlclose">Close</button></div><p class="note">TL sales · ledger / roster cohort: '+leaders.map(g=>esc(g.n)+': '+(g.ls!=null?g.ls+' / '+g.s:g.s)).join(' · ')+'</p><p class="note">Current filters apply to the roster rows below; per-agent month sales are roster name-keyed. Missing values are not zero; source rows stay separate.</p><div class="wrap"><table><thead><tr><th>Agent / Code</th><th>TL</th><th>Status</th><th>Month sales</th></tr></thead><tbody>'+t.l.map(a=>'<tr><td>'+esc(a.name)+'<br><small>'+esc(a.code||'No code')+'</small></td><td>'+esc(a.tl)+'</td><td>'+esc(a.status)+'</td><td>'+(a.v[K]===null?'Missing':a.v[K])+'</td></tr>').join('')+'</tbody></table></div>';p.querySelector('button').onclick=function(){centerPick='';SP[2][1]()}}};var ddStyle=document.createElement('style');ddStyle.textContent=".mDD{position:relative}.mDD .ddBtn{display:block;width:100%;max-width:170px;box-sizing:border-box;min-height:30px;font-size:.8rem;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-weight:600;cursor:pointer;text-align:left}.mDD .ddPanel{position:absolute;z-index:60;top:36px;left:0;min-width:170px;max-height:260px;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.22);padding:6px}.mDD .ddRow{display:flex;gap:8px;align-items:center;padding:5px 8px;font-size:.8rem;cursor:pointer;border-radius:6px}.mDD .ddRow:hover{background:var(--inp)}.mDD .ddRow input{width:auto;min-height:0;margin:0}";document.head.appendChild(ddStyle);var centerStyle=document.createElement('style');centerStyle.textContent='#centerboxes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:18px}#centerdetail{scroll-margin-top:15px;margin-top:20px}#tlboxes,#centerboxes,#tenureboxes{min-width:0}.g>.cd,.ch{min-width:0;max-width:100%}.ch canvas{max-width:100%!important}.tlcard{min-width:0}.refhead>div{min-width:0}.refhead strong,.reftop{overflow-wrap:anywhere}@media(max-width:650px){#centerboxes{grid-template-columns:1fr}}';document.head.appendChild(centerStyle);

function drpBuild(sel,parent){var MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],cur=String((typeof salesData!=='undefined'&&salesData&&salesData.date)||'');
if(!document.getElementById('drpCss')){var st=document.createElement('style');st.id='drpCss';st.textContent='.drp{position:relative}.drpBtn{display:flex;align-items:center;gap:8px;width:100%;min-height:38px;box-sizing:border-box;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-weight:700;font-size:.88rem;cursor:pointer;text-align:left}.drpBtn.on{border:2px solid #1a73e8;background:#e8f0fe}.drpBtn span{flex:1;white-space:nowrap}.drpPop{position:fixed;z-index:99999;width:300px;background:#fff;color:#172033;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.28);padding:12px 14px;font-family:inherit}.drpHd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-weight:700;font-size:.95rem}.drpHd button{border:0;background:none;font-size:1.3rem;cursor:pointer;color:#172033;padding:2px 10px}.drpG{display:grid;grid-template-columns:repeat(7,1fr);row-gap:2px;text-align:center}.drpG i{font-style:normal;font-size:.72rem;color:#555;padding:4px 0}.drpG b{font-weight:600;font-size:.85rem;padding:8px 0;cursor:pointer;color:#172033;border-radius:0}.drpG b.dis{color:#b0b0b0;cursor:default}.drpG b.rng{background:#cfe0f5}.drpG b.end{background:#1a73e8;color:#fff;border-radius:50%}.drpG b.td{outline:1px solid #888;outline-offset:-2px;border-radius:50%}.drpFt{display:flex;justify-content:space-between;margin-top:8px;font-size:.8rem}.drpFt button{border:0;background:none;color:#1a73e8;font-weight:700;cursor:pointer}';document.head.appendChild(st)}
var old=parent.querySelector('.drp');if(old)old.remove();var lab=parent.querySelector('label');if(lab)lab.textContent='Date range';
function parse(s){var i=adIso(s);return i?new Date(+i.slice(0,4),+i.slice(5,7)-1,+i.slice(8,10)):null}
function fmt(d){return d.getDate()+'-'+MN[d.getMonth()]+'-'+d.getFullYear()}
function show(d){return('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()}
function key(d){return d.getFullYear()*10000+d.getMonth()*100+d.getDate()}
var ps=cur?cur.split('|'):[],a=ps[0]?parse(ps[0]):null,b=ps[1]?parse(ps[1]):a;
sel.innerHTML='<option value="ALL">All</option>'+(cur?'<option value="'+cur.replace(/"/g,'')+'">'+cur+'</option>':'');sel.value=cur?cur:'ALL';sel.hidden=true;
var wrap=document.createElement('div');wrap.className='drp';var btn=document.createElement('button');btn.type='button';btn.className='drpBtn'+(a?' on':'');btn.innerHTML='<span>'+(a?show(a)+' \u2013 '+show(b):'All dates')+'</span><b>\u25BE</b>';wrap.appendChild(btn);parent.appendChild(wrap);
var vm,pop=null,tA=null,tB=null;
function today(){var n=new Date(Date.now()+19800000);return new Date(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate())}
function startView(){if(a)return new Date(a.getFullYear(),a.getMonth(),1);var m=(typeof salesData!=='undefined'&&salesData&&salesData.month&&salesData.month!=='ALL')?Date.parse('1 '+salesData.month):NaN;if(!isNaN(m)){var d=new Date(m);return new Date(d.getFullYear(),d.getMonth(),1)}var t=today();return new Date(t.getFullYear(),t.getMonth(),1)}
function close(){if(pop){pop.remove();pop=null;document.removeEventListener('mousedown',outside,true)}}
function outside(e){if(pop&&!pop.contains(e.target)&&!btn.contains(e.target))close()}
function apply(v){close();sel.innerHTML='<option value="ALL">All</option>'+(v?'<option value="'+v+'">'+v+'</option>':'');sel.value=v||'ALL';sel.dispatchEvent(new Event('change',{bubbles:true}))}
function draw(){var y=vm.getFullYear(),m=vm.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),td=today(),h='<div class="drpHd"><button type="button" data-n="-1">\u2039</button><span>'+['January','February','March','April','May','June','July','August','September','October','November','December'][m]+' '+y+'</span><button type="button" data-n="1">\u203A</button></div><div class="drpG">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(function(x){return'<i>'+x+'</i>'}).join('');
for(var i=0;i<first;i++)h+='<b style="visibility:hidden"></b>';var lo=tA||a,hi=tA?tB:b;
for(var d=1;d<=n;d++){var dt=new Date(y,m,d),k=key(dt),c='';if(dt>td)c='dis';else{if(lo&&((hi&&k>=key(lo)&&k<=key(hi))||k===key(lo)))c='rng';if(lo&&k===key(lo)||hi&&k===key(hi))c='end'}if(k===key(td))c+=' td';h+='<b class="'+c+'" data-d="'+d+'">'+d+'</b>'}
h+='</div><div class="drpFt"><button type="button" data-all="1">All dates</button><span>'+(tA&&!tB?'Pick end date':'Pick start, then end')+'</span></div>';pop.innerHTML=h;
pop.querySelectorAll('[data-n]').forEach(function(x){x.onclick=function(){vm=new Date(vm.getFullYear(),vm.getMonth()+ +x.dataset.n,1);draw()}});
pop.querySelector('[data-all]').onclick=function(){apply('')};
pop.querySelectorAll('b[data-d]').forEach(function(x){if(/dis/.test(x.className))return;x.onclick=function(){var dt=new Date(y,m,+x.dataset.d);if(!tA||tB){tA=dt;tB=null;draw()}else{var s=tA,e=dt;if(e<s){s=dt;e=tA}apply(key(s)===key(e)?fmt(s):fmt(s)+'|'+fmt(e))}}})}
btn.onclick=function(){if(pop){close();return}tA=null;tB=null;vm=startView();pop=document.createElement('div');pop.className='drpPop';document.body.appendChild(pop);var r=btn.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-312))+'px';pop.style.top=Math.min(r.bottom+4,Math.max(8,window.innerHeight-370))+'px';draw();document.addEventListener('mousedown',outside,true)}}
function tileFilters(){setTimeout(function(){var e=document.getElementById('msum'),r=document.getElementById('sr');if(e&&r)e.style.display=r.offsetParent?'none':''},60);document.querySelectorAll('#fl select,#sr>.fl select').forEach(function(sel){var parent=sel.parentElement,old=parent.querySelector('.tileSlicer');if(old)old.remove();if(!sel.multiple&&sel.id!=="sd"){sel.hidden=false;sel.className="ddSel";var oldS=parent.querySelector(".ddSearch");if(oldS)oldS.remove();if(sel.options.length>18){var allO=Array.prototype.map.call(sel.options,function(o){return[o.value,o.textContent]});var inpS=document.createElement("input");inpS.type="search";inpS.className="ddSearch";inpS.placeholder="Search...";inpS.setAttribute("aria-label","Search "+(parent.querySelector("label")?parent.querySelector("label").textContent:"list"));inpS.style.cssText="display:block;width:100%;box-sizing:border-box;min-height:28px;margin:0 0 4px;font-size:.78rem;padding:4px 8px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink)";inpS.oninput=function(){var q=inpS.value.toLowerCase(),keep=sel.value;sel.innerHTML="";allO.forEach(function(x){if(!q||x[1].toLowerCase().indexOf(q)>=0||x[0]===keep){var o=document.createElement("option");o.value=x[0];o.textContent=x[1];sel.appendChild(o)}});sel.value=keep};parent.insertBefore(inpS,sel)}return}
if(sel.multiple){parent.querySelectorAll(".mDD").forEach(function(x){x.remove()});sel.hidden=true;var dd=document.createElement("div");dd.className="mDD";var btn=document.createElement("button");btn.type="button";btn.className="ddBtn";var panel=document.createElement("div");panel.className="ddPanel";panel.hidden=!window.__mddOpen;var opts=Array.prototype.slice.call(sel.options);var chosen=function(){return opts.filter(function(o){return o.selected})};var lab=function(){var c=chosen().map(function(o){return o.textContent||"All"});if(!c.length||c.indexOf("All")>=0)return "All";return c.length<=2?c.join(", "):c.length+" months selected"};btn.textContent=lab()+" \u25BE";btn.onclick=function(ev){ev.stopPropagation();window.__mddOpen=!window.__mddOpen;panel.hidden=!window.__mddOpen};opts.forEach(function(o){var row=document.createElement("label");row.className="ddRow";var cb=document.createElement("input");cb.type="checkbox";cb.checked=o.selected;var sp=document.createElement("span");sp.textContent=o.textContent||"All";row.appendChild(cb);row.appendChild(sp);cb.onchange=function(){if(o.value==="ALL"){opts.forEach(function(x){x.selected=x===o})}else{o.selected=cb.checked;opts.forEach(function(x){if(x.value==="ALL")x.selected=false});if(!chosen().length)opts.forEach(function(x){if(x.value==="ALL")x.selected=true})}window.__mddOpen=true;sel.dispatchEvent(new Event("change",{bubbles:true}));tileFilters()};panel.appendChild(row)});panel.onclick=function(ev){ev.stopPropagation()};dd.appendChild(btn);dd.appendChild(panel);parent.appendChild(dd);if(!window.__mddBound){window.__mddBound=true;document.addEventListener("click",function(){if(window.__mddOpen){window.__mddOpen=false;document.querySelectorAll(".mDD .ddPanel").forEach(function(p){p.hidden=true})}});document.addEventListener("keydown",function(ev){if(ev.key==="Escape"&&window.__mddOpen){window.__mddOpen=false;document.querySelectorAll(".mDD .ddPanel").forEach(function(p){p.hidden=true})}})}return}
if(sel.id==="sd"){drpBuild(sel,parent);return}sel.hidden=true;var group=document.createElement('div');group.className='tileSlicer';group.setAttribute('role','group');group.setAttribute('aria-label',parent.querySelector('label')?parent.querySelector('label').textContent:'Filter');var options=Array.from(sel.options),search=null,area=document.createElement('div');area.className='tileChoices';if(options.length>18){search=document.createElement('input');search.type='search';search.placeholder='Search tiles...';search.setAttribute('aria-label','Search '+group.getAttribute('aria-label'));group.appendChild(search)}group.appendChild(area);var note=document.createElement('small');group.appendChild(note);function draw(){area.innerHTML='';var query=search?search.value.toLowerCase():'',filtered=options.filter(o=>!query||o.textContent.toLowerCase().includes(query)),shown=filtered.slice(0,80);shown.forEach(function(o){var b=document.createElement('button');b.type='button';b.textContent=o.textContent||'All';var on=sel.multiple?o.selected:o.value===sel.value;b.className='filterTile'+(on?' chosen':'');b.setAttribute('aria-pressed',on);b.onclick=function(){if(sel.multiple){o.selected=!o.selected;if(!Array.prototype.some.call(sel.options,function(x){return x.selected}))o.selected=true}else{sel.value=o.value}sel.dispatchEvent(new Event('change',{bubbles:true}));tileFilters()};area.appendChild(b)});note.textContent=filtered.length>80?'Showing 80 of '+filtered.length+' · Search to narrow':''}if(search)search.oninput=draw;draw();parent.appendChild(group)})}function tlFix(){if(typeof cur==="undefined"||cur!==4||!LG||!LG.byCT)return;var c=$("fc").value;document.querySelectorAll("#tlboxes .tlcard").forEach(function(card){var st=card.querySelector("strong");if(!st)return;var n=st.textContent,s=0,has=false;MS.forEach(function(i){var mm=D.months[i],v=null;if(c){var o=LG.byCT[mm]||{},f=n.split(/\s+/)[0].toLowerCase();var ks=Object.keys(o).filter(function(k){var p=k.split("|");return p[0]===c&&(p[1].toLowerCase()===n.toLowerCase()||p[1].toLowerCase()===f)});if(ks.length){v=0;ks.forEach(function(k){v+=o[k]})}}else v=lgGet("byTl",mm,n);if(v!=null){s+=v;has=true}});var bd=card.querySelector(".refbadge"),sb=card.querySelector(".refstats>div>b"),sl=card.querySelector(".refstats>div>small");if(!has||!bd||!sb)return;var roster=sb.textContent;bd.firstChild.nodeValue=String(s);if(String(s)!==roster){sb.textContent=roster;if(sl)sl.textContent="Matched to roster agents"}else if(sl)sl.textContent="Sales (ledger)";var tp=card.querySelector(".refbadge small");if(tp)tp.textContent="sales · ledger"})}
var tileRender=render;render=function(){tileRender();tileFilters();try{tlFix()}catch(e){}var e=$("msum");if(e)e.style.display=""};var tileSales=salesView;salesView=function(){tileSales();tileFilters();var e=$("msum");if(e)e.style.display="none"};var tileStyle=document.createElement('style');tileStyle.textContent='#sr>.fl select.ddSel,#fl select.ddSel{display:block!important;width:100%;max-width:150px;box-sizing:border-box;min-height:30px;font-size:.8rem;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-weight:600;cursor:pointer}#fl[hidden]{display:none!important}#fl>div:not(:first-child),#sr>.fl>div{min-width:0}#fl,#sr>.fl{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important}#fl>div:first-child{grid-column:1/-1}#fl select,#sr>.fl select{display:none!important}.tileChoices{display:flex;flex-wrap:wrap;gap:5px;max-height:135px;overflow:auto;padding:3px}.filterTile{background:var(--inp);border:1px solid var(--line);color:var(--ink);font:inherit;font-size:.68rem;padding:8px 10px;min-height:36px;border-radius:7px;cursor:pointer}.filterTile.chosen{background:linear-gradient(120deg,var(--a1),var(--a2));color:white;border-color:transparent;font-weight:700}.tileSlicer input{min-height:34px;font-size:.7rem;padding:6px 8px;margin:5px 0;width:100%;box-sizing:border-box}.tileSlicer small{font-size:.6rem;color:var(--mute)}@media(max-width:650px){#fl,#sr>.fl{grid-template-columns:repeat(2,minmax(0,1fr))!important}.tileChoices{max-height:150px}.filterTile{min-height:44px;font-size:.68rem}}';document.head.appendChild(tileStyle);var zoomFix=document.createElement('style');zoomFix.textContent='@media(min-width:651px){#fl,#sr>.fl{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px 18px!important;padding:10px 14px!important}#fl label,#sr>.fl label{font-size:.66rem!important;margin:0 0 2px!important}.tileChoices{max-height:58px!important;gap:3px!important;padding:1px!important}.filterTile{min-height:24px!important;font-size:.62rem!important;padding:3px 8px!important;border-radius:6px!important}.tileSlicer input{min-height:24px!important;font-size:.62rem!important;padding:2px 8px!important;margin:2px 0!important}.tileSlicer small{font-size:.55rem!important;line-height:1.1}#designHero{padding-top:8px!important;padding-bottom:8px!important;margin-bottom:6px!important}#designHero h1{font-size:1.35rem!important}}';document.head.appendChild(zoomFix);var zoomFix2=document.createElement('style');zoomFix2.textContent='@media(min-width:651px){.k{padding:9px 14px!important}.k b,.k strong{font-size:clamp(1.3rem,2vw,1.8rem)!important}.k small,.k span{font-size:.68rem!important}}@media(min-width:651px) and (max-height:820px){.k{padding:6px 12px!important}#fl,#sr>.fl{padding:8px 12px!important}.tileChoices{max-height:50px!important}}';document.head.appendChild(zoomFix2);var zoomFix3=document.createElement('style');zoomFix3.textContent='@media(max-width:650px){.side{padding:10px 12px!important}.side h1{font-size:.95rem!important;margin:0 0 6px!important}.tabs{flex-wrap:nowrap!important;overflow-x:auto!important;gap:4px!important}.tabs button,.tabs a,.tabs>*{white-space:nowrap!important;flex:0 0 auto!important;padding:6px 10px!important;font-size:.72rem!important;min-height:0!important}#sub,#fresh,#gsm,.side>.note{display:none!important}#gs,#reset{min-height:28px!important;padding:3px 10px!important;font-size:.68rem!important;margin:6px 4px 0 0!important}#fl,#sr>.fl{padding:8px!important;gap:4px 8px!important}.tileChoices{max-height:62px!important;gap:3px!important}.filterTile{min-height:26px!important;font-size:.6rem!important;padding:3px 7px!important}.tileSlicer input{min-height:26px!important;font-size:.62rem!important;padding:2px 8px!important;margin:2px 0!important}.tileSlicer small{display:none!important}#designHero{padding:4px 0!important;margin:0!important}#designHero h1{font-size:1.2rem!important}.kps{gap:6px!important}.k{padding:8px 10px!important}.k b{font-size:1.2rem!important}}';document.head.appendChild(zoomFix3);var zoomFix4=document.createElement('style');zoomFix4.textContent='@media(min-width:1500px){.app{max-width:1480px!important;margin-left:auto!important;margin-right:auto!important;width:100%!important;box-sizing:border-box}}';document.head.appendChild(zoomFix4);var zoomFix5=document.createElement('style');zoomFix5.textContent='';document.head.appendChild(zoomFix5);var zoomFix6=document.createElement('style');zoomFix6.textContent='';document.head.appendChild(zoomFix6);var kpiFix=document.createElement("style");kpiFix.textContent=".kps{gap:16px!important;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))!important}.kps .k{min-height:128px!important;padding:22px 20px!important;border-radius:16px!important;display:flex!important;flex-direction:column;justify-content:center;box-shadow:0 10px 22px #9278c33d!important}.kps .k b{font-size:2.3rem!important;line-height:1.1!important;margin-bottom:4px}.kps .k span,.kps .k small{font-size:.88rem!important;font-weight:600!important;line-height:1.25}#sr>.fl select.ddSel,#fl select.ddSel,.mDD .ddBtn{max-width:100%!important;min-height:38px!important;font-size:.88rem!important}.mDD .ddPanel{min-width:200px}#fl label,#sr>.fl label,#fl .note{color:var(--ink)!important;font-weight:700!important;font-size:.76rem!important;opacity:1!important}#fl .note{font-weight:600!important}.mDD .ddRow{color:var(--ink)!important;font-size:.92rem!important;font-weight:700!important;padding:7px 10px!important}.mDD .ddRow span{color:var(--ink)!important;font-weight:700!important}.mDD .ddBtn,#sr>.fl select.ddSel,#fl select.ddSel{color:var(--ink)!important;font-weight:700!important}.mDD .ddPanel{border:1px solid var(--ink)!important;background:var(--card)!important}";document.head.appendChild(kpiFix);
var targetStore={},targetReady=false,targetLoading=false;function targetMonth(i){var d=monthEnd(i);return d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'):''}function targetId(a){if(!a.code||D.agents.filter(x=>x.code===a.code).length!==1)return null;return 'code:'+a.code}function targetEntry(a,i){var id=targetId(a);return id?targetStore[targetMonth(i)+'|'+id]:null}function targetSummary(list,i){var eligible=list.filter(a=>emp(a,i)),set=eligible.filter(a=>{var e=targetEntry(a,i);return e&&e.value!==null}),total=set.reduce((s,a)=>s+targetEntry(a,i).value,0),sales=set.reduce((s,a)=>s+(a.v[i]||0),0),missingSales=set.filter(a=>a.v[i]===null).length;return {total:total,sales:sales,set:set.length,eligible:eligible.length,missingSales:missingSales,pct:total>0&&!missingSales?Math.round(sales/total*1000)/10:null}}function loadTargets(){if(targetLoading||targetReady)return;targetLoading=true;GSR().withSuccessHandler(function(r){targetLoading=false;targetReady=true;canEditT=!!r.canEdit;targetStore=r.targets||{};render()}).withFailureHandler(function(){targetLoading=false;var p=$('targetMessage');if(p)p.textContent='Targets could not be loaded. Save is disabled. Use Reload targets.'}).getDashboardTargets()}var canEditT=false,targetDrafts={},targetPending=0;
function agentAchievementTrend(a){var vals=D.months.map((m,i)=>{var e=targetEntry(a,i);return e&&e.value>0&&a.v[i]!==null?Math.round(a.v[i]/e.value*1000)/10:null}),points=vals.map((v,i)=>v===null?null:[8+i*112/Math.max(1,vals.length-1),34-Math.min(1,v/Math.max(100,...vals.filter(v=>v!==null)))*27]),segments=[],run=[];points.forEach(p=>{if(p)run.push(p.join(','));else if(run.length){segments.push(run.join(' '));run=[]}});if(run.length)segments.push(run.join(' '));if(!points.some(Boolean))return '<span class="note">No target history</span>';var single={};points.forEach((p,i)=>{if(p&&!points[i-1]&&!points[i+1])single[i]=1});var lines=segments.map(p=>{var pts=p.split(' ');if(pts.length===1){var xy=pts[0].split(','),x=+xy[0],y=+xy[1];var mi=points.findIndex(q=>q&&q[0]===x&&q[1]===y);return '<line x1="'+Math.max(2,Math.round(x-13))+'" y1="'+y+'" x2="'+Math.min(128,Math.round(x+13))+'" y2="'+y+'" stroke="#3a2fd1" stroke-width="4" stroke-linecap="round"><title>'+(mi>=0?D.months[mi]+': '+vals[mi]+'%':'')+'</title></line>'}return '<polyline points="'+p+'" fill="none" stroke="#3a2fd1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'}).join('');var dots=points.map((p,i)=>p&&!single[i]?'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="5" fill="#3a2fd1" stroke="#fff" stroke-width="1.5"><title>'+D.months[i]+': '+vals[i]+'%</title></circle>':'').join('');return '<svg width="130" height="42" viewBox="0 0 130 42" role="img" aria-label="Monthly achievement trend. Gaps mean no saved target.">'+lines+dots+'</svg>'}
var targetSort={key:null,dir:1};
var dlyIdx=null,dlyStamp=0;
function dlyBuild(L){var g={},mx={};for(var k=1;k<L.length;k++){var x=L[k];if(!x||!x[3])continue;var key=String(x[1]).trim()+'|'+String(x[3]).trim().toLowerCase(),dd=parseInt(String(x[0]).split('-')[0],10);if(!dd)continue;var o=g[key]=g[key]||{};o[dd]=(o[dd]||0)+1;var m=String(x[1]).trim();if(!mx[m]||dd>mx[m])mx[m]=dd}return {g:g,mx:mx}}
function dlySpark(ser,label){var n=ser.length,W=130,H=42,mx=Math.max.apply(null,ser.concat([1])),pts=ser.map(function(v,i){return [4+i*(W-8)/Math.max(1,n-1),H-5-(v/mx)*(H-12)]}),up=ser[n-1]>=ser[0],col=up?'#16a34a':'#dc2626';var line=pts.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' '),last=pts[n-1];return '<svg width="130" height="42" viewBox="0 0 130 42" role="img" aria-label="Daily sales trend"><title>'+label+'</title><polyline points="'+line+'" fill="none" stroke="'+col+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+last[0].toFixed(1)+'" cy="'+last[1].toFixed(1)+'" r="3" fill="'+col+'"/></svg>'}
function dlyFill(){if(cur!==3)return;ledgerGet(function(L,err){if(!L||err)return;if(!dlyIdx||dlyStamp!==LEDGERts){dlyIdx=dlyBuild(L);dlyStamp=LEDGERts}var tm=targetMonth(K).split('-'),MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],ml=MN[+tm[1]-1]+' '+tm[0],last=dlyIdx.mx[ml]||0;document.querySelectorAll('#targetEditor td.agentTrend').forEach(function(td){var nm=String(td.getAttribute('data-an')||'').trim().toLowerCase(),o=dlyIdx.g[ml+'|'+nm];if(last<2)return;if(!o){td.innerHTML='<span class="note" title="Daily sales trend: no sales rows this month">No sales this month</span>';td.setAttribute('data-sp','0');return}var ser=[],tot=0;for(var d=1;d<=last;d++){var v=o[d]||0;ser.push(v);tot+=v}td.innerHTML=dlySpark(ser,ml+': '+tot+' sales over days 1-'+last+' (daily count)');td.setAttribute('data-sp',tot)})},600000)}
var tpBaseD=targetPanel;targetPanel=function(){tpBaseD();dlyFill()};

function targetPanel(){if(cur!==3)return;var host=$('s3').querySelector('.g'),p=$('targetEditor');if(!p){p=document.createElement('div');p.id='targetEditor';p.className='cd s12';host.prepend(p)}var rows=F.filter(a=>emp(a,K));
var teff=function(a){var d=targetDrafts[targetMonth(K)+'|'+targetId(a)];if(d)return d.value===''?null:Number(d.value);var e=targetEntry(a,K);return e&&e.value!==null&&e.value!==undefined?e.value:null};
var peff=function(a){var t=teff(a);return t>0&&a.v[K]!==null?a.v[K]/t*100:null};
if(targetSort.key)rows.sort(function(x,y){var d=targetSort.dir,c=0;
if(targetSort.key==='name')c=String(x.name).localeCompare(String(y.name))*d;
else if(targetSort.key==='center')c=(String(x.center).localeCompare(String(y.center))||String(x.tl).localeCompare(String(y.tl)))*d;
else{var va=targetSort.key==='target'?teff(x):targetSort.key==='sales'?x.v[K]:peff(x),vb=targetSort.key==='target'?teff(y):targetSort.key==='sales'?y.v[K]:peff(y);var na=va===null||va===undefined||va!==va,nb=vb===null||vb===undefined||vb!==vb;
if(na&&nb)c=0;else if(na)c=1;else if(nb)c=-1;else c=(va<vb?-1:va>vb?1:0)*d}
return c||String(x.name).localeCompare(String(y.name))});
var s=targetSummary(F,K);
var sarr=function(k){return targetSort.key===k?'<span class="sarr">'+(targetSort.dir>0?'▲':'▼')+'</span>':'<span class="sarr so">↕</span>'};p.innerHTML='<div class="tlbar"><h2>Agent targets · '+esc(D.months[K])+'</h2><button class="b" id="reloadTargets">Reload targets</button>'+(canEditT?'<button class="b" id="importTargets" style="margin-left:6px">Import Excel targets</button><input type="file" id="importFile" accept=".xlsx,.xls,.csv" style="display:none">':'')+'</div><div id="importArea"></div><p class="note">'+(canEditT?'Enter a monthly target. Changes save automatically after a short pause. Targets stay outside your Google Sheet. Blank = not set; 0 = explicit zero. Rollups use current TL and Center. Wait for Saved before leaving.':'View only. Targets are set by the dashboard owner. Only the owner can change them; this shared link always shows the latest saved targets.')+'</p><p class="note" id="targetMessage">'+(targetReady?s.set+' / '+s.eligible+' employed rows have saved targets':'Loading saved targets...')+'</p><div class="wrap" style="max-height:440px"><table><thead><tr><th data-tsort="name">Agent / Code'+sarr('name')+'</th><th data-tsort="center">Center / TL'+sarr('center')+'</th><th data-tsort="target">Target'+sarr('target')+'</th><th data-tsort="sales">Sales'+sarr('sales')+'</th><th data-tsort="pct">Achievement %'+sarr('pct')+'</th><th>Achievement trend</th></tr></thead><tbody>'+rows.map((a,i)=>{var id=targetId(a),key=targetMonth(K)+'|'+id,e=targetEntry(a,K),draft=targetDrafts[key],value=draft?draft.value:e&&e.value!==null?e.value:'',pct=e&&e.value>0&&a.v[K]!==null?Math.round(a.v[K]/e.value*1000)/10+'%':'—';return '<tr data-target-row="'+i+'"><td>'+esc(a.name)+'<br><small>'+esc(a.code||'No code')+'</small></td><td>'+esc(a.center)+'<br><small>'+esc(a.tl)+'</small></td><td><input type="number" min="0" max="1000000" step="1" aria-label="Monthly target for '+esc(a.name)+'" value="'+value+'" placeholder="Not set" style="width:105px" '+(!id||!targetReady||!canEditT?'disabled':'')+'><small class="targetSaveStatus" role="status">'+(!id?'Review employee code':draft?draft.status:'')+'</small></td><td>'+(a.v[K]===null?'Missing':a.v[K])+'</td><td class="targetPct">'+(draft?'Pending save':pct)+'</td><td class="agentTrend" data-an="'+esc(a.name)+'">'+agentAchievementTrend(a)+'</td></tr>'}).join('')+'</tbody></table></div><p class="note">Trend is the daily sales count of the selected month from the Sales Report (green = ended at or above the first day, red = lower). Agents with no sales that month show the text No sales this month.</p><h3 style="display:none">Team achievement trend</h3><div class="ch" style="display:none"><canvas id="targetTrend"></canvas></div><p class="note" id="targetCoverage"></p>';
p.querySelectorAll('th[data-tsort]').forEach(th=>{th.onclick=function(){var k=th.dataset.tsort;if(targetSort.key===k)targetSort.dir*=-1;else{targetSort.key=k;targetSort.dir=(k==='name'||k==='center')?1:-1}targetPanel()}});$('reloadTargets').onclick=function(){if(targetPending||Object.keys(targetDrafts).length){$('targetMessage').textContent='Finish or retry pending changes before reloading.';return}targetReady=false;loadTargets()};(function(){var ib=$('importTargets');if(!ib)return;var file=$('importFile'),area=$('importArea');ib.onclick=function(){file.click()};file.onchange=function(){if(!file.files||!file.files[0])return;if(typeof XLSX==='undefined'){area.innerHTML='<p class="note">Excel reader could not load. Check internet and reload the dashboard.</p>';return}var f=file.files[0];file.value='';area.innerHTML='<p class="note">Reading '+esc(f.name)+' ...</p>';var rd=new FileReader();rd.onload=function(){try{var wb=XLSX.read(rd.result,{type:'array'}),ws=wb.Sheets[wb.SheetNames[0]],grid=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});renderImportPreview(buildImport(grid))}catch(e){area.innerHTML='<p class="note">Could not read this file. Use an .xlsx or .csv with a name column and a target column.</p>'}};rd.onerror=function(){area.innerHTML='<p class="note">Could not read this file.</p>'};rd.readAsArrayBuffer(f)};function norm(x){return String(x==null?'':x).trim().toLowerCase().replace(/\s+/g,' ')}function buildImport(grid){var hi=-1,nc=-1,tc=-1;for(var r=0;r<Math.min(grid.length,10);r++){var row=grid[r]||[];for(var c=0;c<row.length;c++){var v=norm(row[c]);if(nc<0&&/(name|agent)/.test(v))nc=c;if(tc<0&&/target/.test(v))tc=c}if(nc>=0&&tc>=0){hi=r;break}}if(nc<0||tc<0){hi=-1;nc=0;tc=1}var byName={},byCode={};rows.forEach(function(a){var n=norm(a.name);(byName[n]=byName[n]||[]).push(a);if(a.code)byCode[norm(a.code)]=a});var seen={},out=[];for(var r2=hi+1;r2<grid.length;r2++){var row2=grid[r2]||[],nm=String(row2[nc]==null?'':row2[nc]).trim(),tv=row2[tc];if(!nm&&!String(tv).trim())continue;var it={name:nm||'(blank)',status:'',agent:null,value:null};var n=typeof tv==='number'?tv:Number(String(tv).replace(/,/g,'').trim());if(!nm){it.status='No name';out.push(it);continue}if(String(tv).trim()===''||!Number.isInteger(n)||n<0||n>1000000){it.status='Target must be a whole number, 0 to 1000000';out.push(it);continue}it.value=n;var key=norm(nm),m=byName[key]||[];if(!m.length&&byCode[key])m=[byCode[key]];if(!m.length)it.status='No agent with this name';else if(m.length>1)it.status='Name matches '+m.length+' agents. Not imported.';else if(!targetId(m[0]))it.status='Agent code is not unique. Set manually.';else{it.agent=m[0];var id2=targetId(m[0]);if(seen[id2]){seen[id2].status='Duplicate in file. Not imported. Fix the file and retry.';it.status='Duplicate in file. Not imported.'}else{seen[id2]=it;it.status='ok'}}out.push(it)}return out}function renderImportPreview(list){var ok=list.filter(function(x){return x.status==='ok'});var h='<p class="note">Import for '+esc(D.months[K])+': '+ok.length+' row(s) will update, '+(list.length-ok.length)+' skipped. Check below, then Confirm import.</p>';h+='<div style="max-height:260px;overflow:auto"><table><thead><tr><th>Excel row</th><th>Matched agent</th><th>Target</th><th>Status</th></tr></thead><tbody>';h+=list.map(function(x){var cur='';if(x.agent){var e=targetEntry(x.agent,K);cur=e&&e.value!==null?e.value:'not set'}return '<tr><td>'+esc(x.name)+'</td><td>'+(x.agent?esc(x.agent.name)+' <small>'+esc(x.agent.code||'')+'</small>':'—')+'</td><td>'+(x.agent?esc(String(cur))+' &rarr; ':'')+(x.value===null?'':x.value)+'</td><td>'+(x.status==='ok'?'Ready':esc(x.status))+'</td></tr>'}).join('');h+='</tbody></table></div>';h+='<p><button class="b" id="confirmImport"'+(ok.length?'':' disabled')+'>Confirm import ('+ok.length+')</button> <button class="b" id="cancelImport">Cancel</button> <small id="importMsg"></small></p>';area.innerHTML=h;$('cancelImport').onclick=function(){area.innerHTML=''};var cf=$('confirmImport');cf.onclick=function(){if(!ok.length)return;cf.disabled=true;$('importMsg').textContent='Saving...';var watchdog=setTimeout(function(){var mm2=$('importMsg');if(mm2)mm2.textContent='No response from the server. This import may or may not have been saved. Reload the page to see the latest saved targets before importing again.';var cf2=$('confirmImport');if(cf2)cf2.disabled=true},30000);var items=ok.map(function(x){return {agent:targetId(x.agent),value:x.value}});GSR().withSuccessHandler(function(r3){clearTimeout(watchdog);(r3.entries||[]).forEach(function(x2){targetStore[x2.key]=x2.entry});render();var tm=$('targetMessage');if(tm)tm.textContent='Imported '+r3.saved+' target(s) for '+D.months[K]+'. The shared dashboard shows them too.'}).withFailureHandler(function(e2){clearTimeout(watchdog);cf.disabled=false;$('importMsg').textContent='Import failed: '+((e2&&e2.message)||'try again')}).saveDashboardTargetsBulk({month:targetMonth(K),items:items})}}})();
p.querySelectorAll('tr[data-target-row]').forEach(tr=>{var a=rows[+tr.dataset.targetRow],inp=tr.querySelector('input'),status=tr.querySelector('.targetSaveStatus'),id=targetId(a),month=targetMonth(K),key=month+'|'+id,timer;function save(){var d=targetDrafts[key];if(!d||d.busy)return;var n=d.value===''?null:Number(d.value);if(n!==null&&(!Number.isInteger(n)||n<0||n>1000000)){d.status='Enter a whole number, 0 to 1000000.';status.textContent=d.status;return}var e=targetStore[key],sent=d.value;d.busy=true;targetPending++;status.textContent='Saving...';GSR().withSuccessHandler(r=>{targetPending--;targetStore[r.key]=r.entry;d.busy=false;if(d.value!==sent){save();return}delete targetDrafts[key];status.textContent='Saved';tr.querySelector('.targetPct').textContent=n>0&&a.v[K]!==null?Math.round(a.v[K]/n*1000)/10+'%':'—';tr.querySelector('.agentTrend').innerHTML=agentAchievementTrend(a);var s=targetSummary(F,K);$('targetMessage').textContent=s.set+' / '+s.eligible+' employed rows have saved targets';$('targetCoverage').textContent='Target-covered sales '+s.sales+' / target '+s.total+' · '+s.set+'/'+s.eligible+' covered';if(CH.targetTrend){CH.targetTrend.data.datasets[0].data=D.months.map((m,i)=>targetSummary(F,i).pct);CH.targetTrend.update()}}).withFailureHandler(()=>{targetPending--;d.busy=false;d.status='Not saved. Click to retry, or reload after copying this value.';status.textContent=d.status;status.onclick=save}).saveDashboardTarget({month:month,agent:id,value:n,rev:e?e.rev:0})}inp.oninput=function(){clearTimeout(timer);var d=targetDrafts[key]||{busy:false};d.value=inp.value;d.status='Waiting to save...';targetDrafts[key]=d;status.textContent=d.status;tr.querySelector('.targetPct').textContent='Pending save';timer=setTimeout(save,700)};inp.onblur=function(){clearTimeout(timer);save()}});
mk('targetTrend',D.months,D.months.map((m,i)=>targetSummary(F,i).pct),D.months.map(()=> '#9f82f3'));if(CH.targetTrend){CH.targetTrend.config.type='line';CH.targetTrend.data.datasets[0].spanGaps=false;(function(d){d.borderWidth=5;d.borderColor='#3a2fd1';d.pointRadius=6;d.pointHoverRadius=8;d.pointBackgroundColor='#3a2fd1';d.pointBorderColor='#fff';d.pointBorderWidth=2})(CH.targetTrend.data.datasets[0]);if(!CH.targetTrend.config.plugins.some(function(p){return p&&p.id==='singlePtLine'}))CH.targetTrend.config.plugins.push({id:'singlePtLine',afterDatasetsDraw:function(ch){var ds=ch.data.datasets[0];if(!ds)return;var idx=[];ds.data.forEach(function(val,i2){if(val!==null&&val!==undefined&&!isNaN(val))idx.push(i2)});if(idx.length!==1)return;var el=ch.getDatasetMeta(0).data[idx[0]];if(!el)return;var x=el.x,y=el.y,c2=ch.ctx;c2.save();c2.strokeStyle='#3a2fd1';c2.lineWidth=5;c2.lineCap='round';c2.beginPath();c2.moveTo(x-30,y);c2.lineTo(x+30,y);c2.stroke();c2.restore()}});CH.targetTrend.update()}$('targetCoverage').textContent='Target-covered sales '+s.sales+' / target '+s.total+' · '+s.set+'/'+s.eligible+' covered';if(!targetReady)loadTargets()}
window.addEventListener('beforeunload',function(e){if(Object.keys(targetDrafts).length){e.preventDefault();e.returnValue='Unsaved targets remain.'}});
function hideTargetInputs(){try{if(canEditT)return;var p=document.getElementById("targetEditor");if(!p)return;p.querySelectorAll("tr[data-target-row] input").forEach(function(inp){var s=document.createElement("span");s.textContent=inp.value===""?"\u2014":inp.value;s.style.cssText="display:inline-block;min-width:48px;padding:2px 6px;border:1px solid var(--line);border-radius:6px;font-weight:600";inp.parentNode.replaceChild(s,inp)});p.querySelectorAll(".targetSaveStatus").forEach(function(x){x.style.display="none"})}catch(e){}}
var targetRender=render;render=function(){targetRender();targetPanel();hideTargetInputs()};function addTargetCards(){document.querySelectorAll('#tlboxes>.tlcard,#centerboxes>.tlcard,#tenureboxes>.tlcard').forEach(function(b){var name=b.querySelector('.refhead strong').textContent,kind=b.parentElement.id,key=kind==='tlboxes'?'tl':kind==='centerboxes'?'center':'cat',list=F.filter(a=>a[key]===name),s=targetSummary(list,K),note=document.createElement('div');note.className='refTarget';note.textContent=targetReady?(s.set?'Target '+s.total+' set for '+s.set+'/'+s.eligible+' agents · '+(s.pct===null?'achievement unavailable':s.pct+'% of set target (partial)'):'Target not set · 0/'+s.eligible+' agents'):'Targets loading...';b.querySelector('.refbody').appendChild(note)})}var targetRender2=render;render=function(){targetRender2();addTargetCards();if(!targetReady&&!targetLoading&&window.google)loadTargets()};var targetCss=document.createElement('style');targetCss.textContent='.refTarget{font-size:.65rem;color:var(--ink);margin-top:9px;border-top:1px solid var(--line);padding-top:8px}.targetSaveStatus{display:block;max-width:180px;font-size:.65rem;margin-top:5px}#targetEditor .wrap{isolation:isolate}#targetEditor th{position:sticky;top:0;z-index:3}';document.head.appendChild(targetCss);

var summaryClick=render;render=function(){summaryClick();Array.from($('overviewKpis').children).forEach(function(b,i){b.tabIndex=0;b.setAttribute('role','button');b.style.cursor='pointer';b.title='View associated agents';function open(){var list=F.filter(a=>emp(a,K)&&(i===0||i===1?a.v[K]!==null:i===2?a.v[K]===0:a.v[K]===null)),p=$('summaryAgents');if(!p){p=document.createElement('div');p.id='summaryAgents';p.className='cd';$('overviewKpis').after(p)}p.hidden=false;p.innerHTML='<div class="tlbar"><h2>'+['Sales contributors','Agents with data','Zero-sales agents','Agents with missing counts'][i]+' · '+esc(D.months[K])+'</h2><button class="tlclose">Close</button></div><p class="note">Current filters and employed-month eligibility apply. '+list.length+' rows.</p><div class="wrap" style="max-height:380px"><table><thead><tr><th>Agent / Code</th><th>Center</th><th>TL</th><th>Sales</th></tr></thead><tbody>'+list.map(a=>'<tr><td>'+esc(a.name)+' / '+esc(a.code)+'</td><td>'+esc(a.center)+'</td><td>'+esc(a.tl)+'</td><td>'+(a.v[K]===null?'Missing':a.v[K])+'</td></tr>').join('')+'</tbody></table></div>';p.querySelector('button').onclick=()=>p.hidden=true;p.scrollIntoView({behavior:'smooth',block:'start'})}b.onclick=open;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}});if($('summaryAgents'))$('summaryAgents').hidden=true;if(cur===3){var vals=D.months.map((m,i)=>targetSummary(F,i).pct);if(vals.every(v=>v===null)){var c=$('targetTrend');c.parentElement.innerHTML='<p class="note">No saved monthly targets yet. Achievement trend appears after targets are entered, with gaps for months that have no target.</p>'}}};

var singleSummaryRender=render;render=function(){singleSummaryRender();if(D)$('overviewKpis').hidden=cur===5||cur===si};
var noMissingTileStyle=document.createElement('style');noMissingTileStyle.textContent='#overviewKpis{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:650px){#overviewKpis{grid-template-columns:repeat(2,minmax(0,1fr))}}';document.head.appendChild(noMissingTileStyle);
var tlPopupBase=SP[4][1];SP[4][1]=function(){tlPopupBase();var box=$('tlboxes'),panel=$('tlteam');if(panel)panel.hidden=true;box.querySelectorAll('button[data-team]').forEach(b=>{b.setAttribute('aria-expanded','false');b.onclick=function(){var name=b.querySelector('.refhead strong').textContent,list=F.filter(a=>a.tl===name),dialog=$('tlPopup');if(!dialog){dialog=document.createElement('dialog');dialog.id='tlPopup';dialog.style.cssText='width:min(900px,92vw);max-height:80vh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:24px';document.body.appendChild(dialog)}dialog.innerHTML='<div class="tlbar"><h2>'+esc(name)+' · Team agents</h2><button class="b">Close</button></div><p class="note">'+esc(D.months[K])+' · Current filters · '+list.length+' roster rows. Missing values are not zero.</p><div class="wrap"><table><thead><tr><th>Agent / Code</th><th>Center</th><th>Status</th><th>Sales</th></tr></thead><tbody>'+list.map(a=>'<tr><td>'+esc(a.name)+' / '+esc(a.code)+'</td><td>'+esc(a.center)+'</td><td>'+esc(a.status)+'</td><td>'+(a.v[K]===null?'Missing':a.v[K])+'</td></tr>').join('')+'</tbody></table></div>';dialog.querySelector('button').onclick=()=>dialog.close();dialog.showModal()}})};
var zeroPopupView=SP[5][1];SP[5][1]=function(){zeroPopupView();var b=$('zk').children[2];b.setAttribute('role','button');b.tabIndex=0;b.style.cursor='pointer';function open(){var list=F.filter(a=>emp(a,K)&&a.v[K]===0),d=$('zeroPopup');if(!d){d=document.createElement('dialog');d.id='zeroPopup';d.style.cssText='width:min(850px,92vw);max-height:80vh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:24px';document.body.appendChild(d)}d.innerHTML='<div class="tlbar"><h2>Zero-sales agents · '+esc(D.months[K])+'</h2><button class="b">Close</button></div><p class="note">'+list.length+' employed-month roster rows · Current filters · Explicit zero only</p><div class="wrap"><table><thead><tr><th>Agent / Code</th><th>Center</th><th>TL</th></tr></thead><tbody>'+list.map(a=>'<tr><td>'+esc(a.name)+' / '+esc(a.code)+'</td><td>'+esc(a.center)+'</td><td>'+esc(a.tl)+'</td></tr>').join('')+'</tbody></table></div>';d.querySelector('button').onclick=()=>d.close();d.showModal()}b.onclick=open;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}};
var popupStyle=document.createElement('style');popupStyle.textContent='#tlPopup,#zeroPopup{background:#111827!important;color:#f8fafc!important;--ink:#f8fafc;--mute:#bac4d4;--card:#111827;--th:#1f2937;--line:#374151}#tlPopup::backdrop,#zeroPopup::backdrop{background:rgba(0,0,0,.65)}';document.head.appendChild(popupStyle);
var fluidWidthStyle=document.createElement('style');fluidWidthStyle.textContent='body>main{width:100%;max-width:none!important;margin:0!important;box-sizing:border-box}.app{width:100%}.mn{flex:1;min-width:0}';document.head.appendChild(fluidWidthStyle);
function bindBox(b,fn){b.setAttribute('role','button');b.setAttribute('aria-haspopup','dialog');b.tabIndex=0;b.style.cursor='pointer';b.title='View associated details';b.onclick=fn;b.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();fn()}}}
function boxPopup(title,content,note){var d=$('boxPopup');if(!d){d=document.createElement('dialog');d.id='boxPopup';document.body.appendChild(d)}d.className='';d.innerHTML='<div class="tlbar"><h2>'+esc(title)+'</h2><button class="b">Close</button></div><p class="note">'+esc(note||'')+'</p>'+content;d.querySelector('button').onclick=function(){d.close()};if(!d.open){d.showModal();try{d.querySelector('button').focus({preventScroll:true})}catch(e){}}}
function popupTable(heads,rows){return '<div class="wrap"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<p class="note">No matching rows for these filters.</p>')}
function rosterPopup(title,list,note){boxPopup(title+' · '+D.months[K],popupTable(['Agent / Code','Center','TL','Status','Sales'],list.slice().sort(function(x,y){var p=String(x.tl||''),q=String(y.tl||'');if(!p!==!q)return p?-1:1;return p.localeCompare(q)||String(x.name).localeCompare(String(y.name))}).map(a=>[a.name+' / '+(a.code||'No code'),a.center,a.tl,a.status,a.v[K]===null?'Missing':a.v[K]])),list.length+' roster rows · Current filters · '+note)}
var allBoxRender=render;render=function(){allBoxRender();Array.from($('overviewKpis').children).forEach(function(b,i){bindBox(b,function(){var list=F.filter(a=>emp(a,K)&&(i===0?a.v[K]>0:i===1?a.v[K]!==null:a.v[K]===0));rosterPopup(['Sales contributors','Agents with data','Zero-sales agents'][i],list,'Employed in selected month. Blank counts are not zero. Sales total '+list.reduce((s,a)=>s+(a.v[K]||0),0)+'.')})});[['centerboxes','centerdetail','center'],['tenureboxes','tenuredetail','cat'],['tlboxes','tlteam','tl']].forEach(function(x){var host=$(x[0]),p=$(x[1]);if(p)p.hidden=true;if(host)host.querySelectorAll('.tlcard').forEach(function(b){var zs=b.querySelector('.refstats>div:nth-child(3)');if(zs){zs.style.cursor='pointer';zs.title='Click to see only zero-sales agents'}b.addEventListener('click',function(e){b.__zero=!!(e.target.closest&&e.target.closest('.refstats>div:nth-child(3)'))},true);bindBox(b,function(){var zo=!!b.__zero,name=b.querySelector('.refhead strong').textContent,list=F.filter(a=>a[x[2]]===name&&(!zo||(emp(a,K)&&a.v[K]===0)));rosterPopup(name+(zo?' · Zero-sales agents':' · Associated agents'),list,zo?'Employed in selected month with explicit 0 sales. Blank counts are not zero. Membership follows current Sheet labels.':'Membership follows current Sheet labels. All associated source rows remain separate; recorded month sales are shown without reassigning historical teams.')})})})};
var allZeroView=SP[5][1];SP[5][1]=function(){allZeroView();Array.from($('zk').children).forEach(function(b,i){bindBox(b,function(){var cohort=F.filter(a=>emp(a,K)),list=i===0?cohort:i===2?cohort.filter(a=>a.v[K]===0):cohort.filter(a=>a.v[K]>0);rosterPopup(['Total agents','Agents with sales','Zero-sales agents','Sales contributors'][i],list,'Employed in selected month. Explicit zero only in zero-sales list. Blank counts are not zero. Sales total '+list.reduce((s,a)=>s+(a.v[K]||0),0)+'.')})})};
var allSalesView=salesView;salesView=function(){allSalesView();var r=salesData;if(!r)return;var p=$('salesZero');if(p)p.hidden=true;document.querySelectorAll('#sr>.kps>.k').forEach(function(b,i){bindBox(b,function(){if(i===3){var source=$('salesZero');var zt=document.createElement('div');zt.innerHTML=source?source.innerHTML:'<p>No comparison available.</p>';var zc=zt.querySelector('.pill');var zn=zc?zc.textContent:'';zt.querySelectorAll('.tlbar,p.note').forEach(function(e){e.remove()});zt.querySelectorAll('td br').forEach(function(e){e.replaceWith(document.createTextNode(' · '))});zt.querySelectorAll('small').forEach(function(e){e.style.opacity='.7'});boxPopup('Zero-sales agents · '+r.month+' ('+zn+')','<style>#boxPopup.cz{width:min(640px,94vw);padding:14px 18px}#boxPopup.cz .tlbar{margin:0 0 4px}#boxPopup.cz h2{font-size:17px;margin:0}#boxPopup.cz .note{margin:2px 0 8px;font-size:12px}#boxPopup.cz td,#boxPopup.cz th{padding:4px 8px;font-size:13px;line-height:1.25}#boxPopup.cz details{margin-top:8px;font-size:13px}</style>'+zt.innerHTML,'Active, employed this month, explicit 0 sales, no ledger match. Follows Sales Report filters; uses the latest selected month.');$('boxPopup').className='cz';return}var rows=r.countRanks[i===1?0:3]||[];boxPopup((i===1?'Centers':'Agents with sales')+' · '+r.month,popupTable([i===1?'Ledger center':'Ledger agent','Sales count'],rows),'Current Sales Report filters · '+rows.length+' '+(i===1?'centers':'agents')+' · '+r.totals[3]+' sales rows. Ledger labels are shown as recorded; repeated names may be combined. No unverified roster or TL assignment.')})})};
var allBoxCss=document.createElement('style');allBoxCss.textContent='#boxPopup{box-sizing:border-box;width:min(1000px,94vw);max-height:84vh;overflow:auto;padding:24px;border:1px solid #374151;border-radius:16px;background:#111827;color:#f8fafc;--ink:#f8fafc;--mute:#bac4d4;--card:#111827;--th:#1f2937;--line:#374151}#boxPopup::backdrop{background:rgba(0,0,0,.65)}#boxPopup .wrap{max-height:60vh;overflow:auto}#boxPopup th{background:#1f2937;color:#d5dbea;position:sticky;top:0}#boxPopup h2,#boxPopup h3{color:#f8fafc}#boxPopup .tlbar{position:sticky;top:-24px;background:#111827;padding:10px 0;z-index:3}#boxPopup .b{flex-shrink:0}@media(max-width:650px){#boxPopup{padding:16px}#boxPopup .tlbar{top:-16px}}';document.head.appendChild(allBoxCss);

var compactAgentView=SP[0][1];SP[0][1]=function(){compactAgentView();var ag=$('ag'),meta=ag.querySelector('.gr2'),boxes=ag.querySelector('.bx');if(!meta||!boxes)return;var row=document.createElement('div');row.className='agentSnapshot';meta.before(row);row.append(meta,boxes);var tables=ag.querySelector('.pr');if(tables){var rows=Array.from(tables.querySelectorAll('tbody tr')).filter(function(r){return !r.classList.contains('tot')}),parts=Math.min(4,Math.max(1,Math.ceil(rows.length/6))),count=Math.ceil(rows.length/parts);tables.innerHTML='';tables.classList.add('snapshotHistory');for(var i=0;i<parts;i++){var chunk=rows.slice(i*count,(i+1)*count),sm=0;chunk.forEach(function(r){var c=r.children[1];var v=(c?c.textContent:'').replace(/[^0-9.\-]/g,'');if(v!=='')sm+=parseFloat(v)||0});var wrap=document.createElement('div');wrap.className='wrap';wrap.innerHTML='<table data-nogt="1"><thead><tr><th>Month</th><th>Sales</th></tr></thead><tbody>'+chunk.map(function(r){return r.outerHTML}).join('')+'<tr class="tot"><td class="l"><b>TOTAL</b></td><td style="text-align:left"><b>'+sm+'</b></td></tr></tbody></table>';tables.appendChild(wrap)}}boxes.querySelectorAll('.k').forEach(function(b,i){bindBox(b,function(){var a=AG,now=new Date(),end=Math.min(now.getFullYear()*12+now.getMonth(),a.exit?a.exit.getFullYear()*12+a.exit.getMonth():Infinity),rows=[];D.months.forEach(function(m,j){var p=mm(j),k=p[0]*12+p[1];if(a.dof&&k>=a.dof.getFullYear()*12+a.dof.getMonth()&&k<=end&&(i===2||k>end-(i===0?6:3)))rows.push([m,a.v[j]===null?'Missing':a.v[j]])});boxPopup(a.name+' · '+['Last 6 months','Last 3 months','Employment-window sales'][i],popupTable(['Month','Sales'],rows),'Only eligible source months. Missing is not zero; averages exclude missing counts.')})})};
R0=SP[0][1];
var snapshotCss=document.createElement('style');snapshotCss.textContent='#ag .agentSnapshot{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:22px;align-items:start}#ag .gr2{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 18px}#ag .gr2>div:empty{display:none}#ag .gr2 small{font-size:.78rem}#ag .gt{font-size:1.2rem!important}#ag .nm{margin:5px 0 16px}#ag .bx{margin:0;gap:8px}#ag .bx .k{padding:13px 12px;min-height:94px;border-radius:9px}#ag .bx .k b{font-size:1.45rem}#ag .bx .k span{font-size:.72rem;line-height:1.5}#ag hr{margin:14px 0}#ag .snapshotHistory{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}#ag .snapshotHistory .wrap{max-height:none}#ag .snapshotHistory td{padding:7px 10px;font-size:.8rem}#ag .snapshotHistory th{font-size:.7rem;padding:8px 10px}#ag .hd h2{margin:0}#ag{padding:20px}@media(max-width:1200px){#ag .agentSnapshot{grid-template-columns:1fr}#ag .snapshotHistory{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){#ag .gr2{grid-template-columns:repeat(2,minmax(0,1fr))}#ag .snapshotHistory{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#ag .bx{grid-template-columns:1fr}#ag .bx .k{min-height:0}#ag .snapshotHistory td{padding:7px 6px}}';document.head.appendChild(snapshotCss);

var tlCompactCss=document.createElement('style');tlCompactCss.textContent='#tlboxes{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:10px!important}@media(max-width:1250px){#tlboxes{grid-template-columns:repeat(3,minmax(0,1fr))!important}}@media(max-width:850px){#tlboxes{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media(max-width:520px){#tlboxes{grid-template-columns:1fr!important}}#tlboxes .tlcard{border-radius:12px!important}#tlboxes .refhead{padding:9px 10px;gap:8px}#tlboxes .refhead strong{font-size:.82rem}#tlboxes .refhead small{font-size:.58rem;margin-top:1px}#tlboxes .refrank{padding:5px 6px;font-size:.7rem;border-radius:7px}#tlboxes .refbadge{width:36px;height:36px;border-width:2px;font-size:.78rem}#tlboxes .refbadge small{font-size:.42rem}#tlboxes .refbody{padding:8px 10px}#tlboxes .refstats{gap:6px}#tlboxes .refstats>div{padding:5px 3px;border-radius:8px}#tlboxes .refstats b{font-size:.9rem}#tlboxes .refstats small{font-size:.56rem;margin-top:1px}#tlboxes .reftrack{margin:8px 0 0;height:5px}#tlboxes .reflegend,#tlboxes .refhint{display:none}#tlboxes .reftop{margin-top:7px;padding:5px 7px;font-size:.62rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';document.head.appendChild(tlCompactCss);var ctCompact=document.createElement('style');ctCompact.textContent=tlCompactCss.textContent.replace(/#tlboxes/g,'#centerboxes').replace(/grid-template-columns:repeat\([^)]*\)!important/g,'x:0')+tlCompactCss.textContent.replace(/#tlboxes/g,'#tenureboxes').replace(/grid-template-columns:repeat\([^)]*\)!important/g,'x:0')+'#centerboxes,#tenureboxes{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))!important;gap:10px!important}';document.head.appendChild(ctCompact);var cardFix=document.createElement('style');cardFix.textContent='#tlboxes .tlcard,#centerboxes .tlcard,#tenureboxes .tlcard{display:flex!important;flex-direction:column!important;justify-content:flex-start!important;align-items:stretch!important;align-self:stretch!important;margin:0!important;height:auto!important}.tlcard .refbody{flex:1}';document.head.appendChild(cardFix);var propFix=document.createElement('style');propFix.textContent='.ch{height:clamp(265px,17.5vw,400px)!important}.cd.s12>.ch,.cd.s12 .ch{height:clamp(280px,25vw,420px)!important}.cd.s12 .ch:has(#g1){height:clamp(420px,32vw,580px)!important}.ch[style*="420px"]{height:clamp(420px,32vw,580px)!important}.ch[style*="390px"]{height:clamp(430px,32vw,640px)!important}.salesCharts .ch{height:clamp(265px,17.5vw,400px)!important}#sr .ch{min-height:0!important}#sr .ch[style*="390px"]{height:clamp(430px,32vw,640px)!important}.cd h2,.cd h3{font-size:clamp(.95rem,1.05vw,1.2rem)!important}@media(max-width:650px){.ch,.ch[style*="420px"],.ch[style*="390px"]{height:300px!important}.ch[style*="390px"]{height:380px!important}}';document.head.appendChild(propFix);try{if(window.Chart){var fs=Math.max(11,Math.min(12,Math.round(innerWidth*0.0075)));Chart.defaults.font.size=fs;}}catch(e){}var mobLeg=document.createElement('style');mobLeg.textContent='@media(hover:none),(max-width:650px){#tlboxes .reflegend,#centerboxes .reflegend,#tenureboxes .reflegend{display:flex!important;flex-wrap:wrap;gap:2px 8px;justify-content:flex-start;font-size:.55rem;margin-top:3px}}';document.head.appendChild(mobLeg);var popLight=document.createElement('style');popLight.textContent='#boxPopup{--ink:inherit;--mute:inherit;--card:inherit;--th:inherit;--line:inherit;background:linear-gradient(160deg,color-mix(in srgb,var(--a1) 10%,var(--card)),var(--card))!important;color:var(--ink)!important;padding:14px 16px!important;border:1px solid color-mix(in srgb,var(--a1) 45%,var(--line))!important;border-radius:14px!important;max-height:88vh!important;box-shadow:0 18px 50px rgba(0,0,0,.35)}#boxPopup::backdrop{background:rgba(10,10,30,.5)!important}#boxPopup h2,#boxPopup h3{color:var(--ink)!important;margin:0 0 4px!important}#boxPopup p{margin:2px 0 8px!important;color:var(--mute)!important}#boxPopup .wrap{max-height:68vh!important;background:var(--card);border-radius:10px}#boxPopup table{background:var(--card)}#boxPopup th{background:var(--th)!important;color:var(--ink)!important;padding:6px 10px!important}#boxPopup td{color:var(--ink)!important;padding:6px 10px!important;border-color:var(--line)!important;background:transparent!important}#boxPopup tbody tr:nth-child(even) td{background:color-mix(in srgb,var(--a1) 7%,var(--card))!important}#boxPopup .tlbar{background:transparent!important;padding:4px 0!important}';document.head.appendChild(popLight);

["month","fc","ft","fn","fs"].forEach(function(i){var e=$(i);if(e)e.onchange=function(){render()}});

var adData=null,adAt=0,adBusy=false,adErr="";
function drIn(s,f){f=String(f);if(f.indexOf("|")<0)return s===f;var p=f.split("|"),k=adIso(s);return !!k&&k>=adIso(p[0])&&k<=adIso(p[1])}
function adIso(s){s=String(s||'').trim();var p=s.split(/[-\/ ]+/);if(p.length<3)return'';var mm={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12}[String(p[1]).slice(0,3).toLowerCase()],d=+p[0],y=+p[2];if(!mm||!d||!y)return'';if(y<100)y+=2000;return y+'-'+('0'+mm).slice(-2)+'-'+('0'+d).slice(-2)}
function adSel(){var r=salesData;if(!r||!adData)return[];var ks=Object.keys(adData.att);if(r.monthsSel&&r.monthsSel.length)return r.monthsSel.filter(function(m){return ks.indexOf(m)>=0||adData.dc[m]});if(r.month&&r.month!=="ALL")return[r.month];return(r.year&&r.year!=="ALL")?ks.filter(function(m){return m.slice(-4)===r.year}):ks}
function adPull(force){if(!can('day_wise'))return;if(adBusy||(!force&&adAt&&Date.now()-adAt<(adErr?180000:SALES_TTL)))return;adBusy=true;GSR().withSuccessHandler(function(x){adBusy=false;adData=x;adAt=Date.now();adErr="";if(cur===si&&salesData)adRender()}).withFailureHandler(function(e){adBusy=false;adAt=Date.now();adErr=String(e&&e.message||e);if(cur===si&&salesData)adRender()}).getAttDcData()}
function adRender(){
  if(!can('day_wise')){var ab=$("adsec");if(ab)ab.remove();return}var root=$("sr");if(!root||cur!==si)return;var box=$("adsec");
  if(!box){box=document.createElement("div");box.id="adsec";box.className="g";box.style.marginTop="22px";var gg=root.querySelector(".g");if(gg)gg.parentNode.insertBefore(box,gg);else root.appendChild(box)}
  if(!adData){box.innerHTML='<div class="cd s12"><h3>Man days and DC</h3><p class="note">'+(adErr?esc("Attendance/DC read failed: "+adErr):"Loading Attendance and DC reports...")+'</p></div>';return}
  var ms=adSel(),off=(salesData&&salesData.office)||"",cs={};var AD={att:normCentreMap(adData.att),det:normCentreMap(adData.det),daily:normCentreMap(adData.daily),dc:normCentreMap(adData.dc)};
  ms.forEach(function(m){var a=AD.att[m]||{};Object.keys(a).forEach(function(c){var o=cs[c]=cs[c]||{man:0,days:0,sale:0,dc:0,cs:0};o.man+=a[c].man;o.days+=a[c].days;o.cs+=a[c].cs;o.nz=(o.nz||0)+(a[c].nz||0);o.as=(o.as||0)+(a[c].sale||0)});var d=AD.dc[m]||{};Object.keys(d).forEach(function(c){var o=cs[c]=cs[c]||{man:0,days:0,sale:0,dc:0};o.dc+=d[c]})});
  var sm={};((salesData&&salesData.countRanks&&salesData.countRanks[0])||[]).forEach(function(x){var k=String(x[0]||'').trim().toLowerCase();if(k==='airoli')k='navi mumbai';sm[k]=(sm[k]||0)+x[1]});var list=Object.keys(cs).map(function(c){cs[c].sale=sm[c.toLowerCase()]||0;return c}).filter(function(c){return!off||c===off}).map(function(c){var o=cs[c];o.n=c;var pm=0,pd=0,ps=0,fdr=String((salesData&&salesData.date)||'').split('|'),fd=adIso(fdr[0]),fe=fdr.length>1?adIso(fdr[1]):fd;ms.forEach(function(m){var e=((AD.det||{})[m]||{})[c]||{};Object.keys(e).forEach(function(k){if(e[k][2]&&(!fd||(k>=fd&&k<=fe))){pm+=e[k][0];pd++;ps+=e[k][1]}})});o.avg=pd?pm/pd:0;o.conv=o.avg?ps/o.avg:0;return o}).sort(function(a,b){return b.avg-a.avg});
  var man=0,sale=0,avg=0,dct=0;list.forEach(function(o){man+=o.man;sale+=o.sale;avg+=o.avg;dct+=o.dc});var dsum={};list.forEach(function(o){ms.forEach(function(m){var d=((AD.daily||{})[m]||{})[o.n]||{};Object.keys(d).forEach(function(k){dsum[m+'|'+k]=(dsum[m+'|'+k]||0)+d[k]})})});var dkk=Object.keys(dsum),dAvg=dkk.length?dkk.reduce(function(s,k){return s+dsum[k]},0)/dkk.length:0;var csT=0,dyT=0;list.forEach(function(o){csT+=(o.as||0);dyT+=o.days});var conv=avg?sale/avg:0;
  var f1=function(n){return(Math.round(n*100)/100).toString()},f0=function(n){return new Intl.NumberFormat("en-IN").format(n)};
  var ag=(adData.agents||[]).map(function(x){return [x[0],x[1],canonCentre(x[2]),x[3]]}).filter(function(x){return ms.indexOf(x[0])>=0&&(!off||x[2]===off)}),g={};ag.forEach(function(x){var k=x[1]+"|"+x[2];g[k]=(g[k]||0)+x[3]});
  var al=Object.keys(g).map(function(k){var p=k.split("|");return{n:p[0],c:p[1],v:g[k]}}).sort(function(a,b){return b.v-a.v||a.n.localeCompare(b.n)});
  var lbl=ms.length?ms.join(" + "):"No month",dcm=ms.filter(function(m){return AD.dc[m]}),dcTxt=function(n){return dcm.length?f0(n):"No data"},dcNote=dcm.length===ms.length?"":(dcm.length?"DC report has rows only for "+dcm.join(", ")+"; the other selected months have no DC data and are not counted.":"The DC report has no rows for the selected month(s), so DC is shown as No data.");
  var keepC=["pcenter","pmonth","pagent","ptl"].map(function(id){var c=$(id);return c?c.closest(".cd"):null});keepC.forEach(function(c){if(c&&c.parentNode)c.parentNode.removeChild(c)});
  box.innerHTML='<div class="cd s12"><h3>Man days and DC · '+esc(lbl)+'</h3><details style="margin:4px 0 10px"><summary class="note" style="cursor:pointer">Definitions and sources</summary><p class="note">Sources: your Attendance tab (Number Of Agents per office per day, Total Sale Made) and the Infinity DC Reports sheet (one row per DC).  Sale = Sales Report count per centre (follows the page filters). Avg agents = Power BI rule: average of the daily Number Of Agents from the Attendance tab, only on days where that centre has at least one row in the Sales data (Sheet1, refunded rows included), per centre. Conv (per centre) = Total Sale Made on those days ÷ Avg agents. Total avg agents = sum of centre averages. Avg man days per day = for each date, the sum of Number Of Agents over the selected centres; then the mean of those daily totals for the selected month(s). Entered zeros count; blank rows are not counted. Conv = SUM(Total Sale Made) ÷ AVERAGE(Number Of Agents) from Attendance, per office and in total. DC count = DC rows per RM. Attendance and DC follow the month and office filters only.</p></details>'
   +'<div class="kps"><div class="k"><b>'+f0(sale)+'</b><span>Total sale (Sales Report)</span></div><div class="k"><b>'+f1(avg)+'</b><span>Total avg agents</span></div><div class="k"><b>'+f1(conv)+'</b><span>Conv (Total sale ÷ Total avg agents)</span></div><div class="k"><b>'+f1(dAvg)+'</b><span>Avg man days per day ('+dkk.length+' days, total '+f0(man)+')</span></div><div class="k"><b>'+dcTxt(dct)+'</b><span>Total DC</span></div></div>'+(dcNote?'<p class="note">'+esc(dcNote)+'</p>':'')+'</div>'
   +'<div class="cd s6"><h3>Man Days Vs Conv (bars: avg agents, line: Conv)</h3><div class="ch"><canvas id="admc"></canvas></div></div>'
   +'<div class="cd s6"><h3>DC count agent wise ('+al.length+' RMs)</h3><div class="wrap" style="max-height:300px"><div style="position:relative;height:'+Math.max(150,al.length*20)+'px"><canvas id="adag"></canvas></div></div></div>'
   +'<div class="cd s12" style="display:none"><h3>Center table</h3><div class="wrap"><table><thead><tr><th class="l">Center</th><th>Man days</th><th>Attendance days</th><th>Avg agents</th><th>Sale</th><th>Conv</th><th>DC</th></tr></thead><tbody>'+list.map(function(o){return'<tr><td class="l">'+dot(o.n)+esc(o.n)+'</td><td>'+f0(o.man)+'</td><td>'+o.days+'</td><td>'+f1(o.avg)+'</td><td>'+f0(o.sale)+'</td><td>'+f1(o.conv)+'</td><td>'+dcTxt(o.dc)+'</td></tr>'}).join("")+'</tbody></table></div></div>';
  (function(){var kd=[].slice.call(box.children),kp=kd[0],cb=kd[1],dcc=kd[2],tb=kd[3];box.className="";box.style.cssText="margin-top:14px";kp.id="kst";var sg=document.createElement("div");sg.id="sixg";[cb,keepC[0],keepC[1],dcc,keepC[2],keepC[3]].forEach(function(e){if(e){e.style.gridColumn="auto";sg.appendChild(e)}});box.innerHTML="";box.appendChild(kp);sg.style.marginTop="12px";box.appendChild(sg);if(tb){tb.style.marginTop="14px";box.appendChild(tb)}var set=function(e,hh){var q=e&&e.querySelector(".ch");if(q)q.style.height=hh+"px"};set(cb,215);set(keepC[0],215);set(keepC[1],215);set(keepC[2],262);set(keepC[3],262);var dw=dcc.querySelector(".wrap");if(dw)dw.style.maxHeight="262px";["pcenter","pmonth","pagent","ptl"].forEach(function(id){if(CH[id])try{if(id==="pagent"){var yt=CH[id].options.scales.y.ticks;yt.autoSkip=false;yt.font={weight:"bold",size:9}}CH[id].resize();CH[id].update()}catch(x){}});var pc=$("pagent");if(pc&&CH.pagent){try{var d0=CH.pagent.data,lb=d0.labels,dt=d0.datasets[0].data,cl=d0.datasets[0].backgroundColor;CH.pagent.destroy();var chd=pc.parentNode;chd.classList.add("sc");var w=document.createElement("div");w.style.cssText="position:relative;height:"+Math.max(150,lb.length*20)+"px";chd.replaceChild(w,pc);w.appendChild(pc);mk("pagent",lb,dt,cl,true);var yp=CH.pagent.options.scales.y.ticks;yp.autoSkip=false;yp.font={weight:"bold",size:9};CH.pagent.options.scales.x.ticks.display=false;CH.pagent.update()}catch(x){}}})();
  (function(){if(CH.admc)CH.admc.destroy();var cv=$("admc");if(!cv||!window.Chart)return;var tk={color:INK,font:{weight:"bold"}};var cl=list.map(function(o,i){return ccol(o.n)||PAL[i%PAL.length]});var vl={id:"vl",afterDatasetsDraw:function(ch){var x=ch.ctx;x.save();x.font="bold 12px sans-serif";x.textAlign="center";ch.data.datasets.forEach(function(d,di){var m=ch.getDatasetMeta(di);m.data.forEach(function(p,i){var t=f1(d.data[i]);if(d.type==="line"){x.fillStyle=INK;x.fillText(t,p.x,p.y-10)}else{x.fillStyle="#111";x.fillText(t,p.x,(p.y+p.base)/2+4)}})});x.restore()}};CH.admc=new Chart(cv,{data:{labels:list.map(function(o){return o.n}),datasets:[{type:"bar",label:"Avg agents",data:list.map(function(o){return Math.round(o.avg*100)/100}),backgroundColor:cl,borderRadius:4,yAxisID:"y"},{type:"line",label:"Conv",data:list.map(function(o){return Math.round(o.conv*100)/100}),borderColor:"#1E3A8A",backgroundColor:"#1E3A8A",tension:.4,borderWidth:5,pointRadius:5,yAxisID:"y1"}]},plugins:[vl],options:{maintainAspectRatio:false,layout:{padding:{top:26}},plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:tk},y:{beginAtZero:true,max:Math.max.apply(null,list.map(function(o){return o.avg}))*1.7||1,grid:{display:false},ticks:{display:false}},y1:{min:-(Math.max.apply(null,list.map(function(o){return o.conv}))*1.5||1),max:(Math.max.apply(null,list.map(function(o){return o.conv}))*1.2)||1,position:"right",grid:{display:false},ticks:{display:false}}}}})})();
  mk("adag",al.map(function(o){return o.n}),al.map(function(o){return o.v}),al.map(function(o,i){return ccol(o.c)||PAL[i%PAL.length]}),true);
  try{var yy=CH.adag.options.scales.y.ticks;yy.autoSkip=false;yy.font={weight:"bold",size:9};CH.adag.update()}catch(e){}
  setTimeout(fitSix,60);setTimeout(fitSix,700);
}
var adCss=document.createElement("style");adCss.textContent=".app:has(#sixg){max-width:1500px!important}#sixg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;align-items:start}#sixg .cd{width:auto}#sixg .kps{grid-template-columns:repeat(2,minmax(0,1fr))!important}#sixg .k b{font-size:1.5rem}#adsec .ch{height:270px}@media(max-width:1000px){#sixg{grid-template-columns:1fr}}";adCss.textContent+="#sixg{grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;gap:12px!important}#sixg .cd{padding:10px 12px!important;min-width:0}#sixg .cd h3{font-size:.85rem;margin:0 0 4px}#sixg .note{display:none}#kst{padding:8px 12px!important}#kst h3{display:inline-block;margin:0 14px 0 0;font-size:.95rem}#kst details{display:inline-block;vertical-align:middle;margin:0!important}#kst details[open]{display:block}#kst .kps{display:flex!important;flex-wrap:wrap;gap:10px;margin-top:6px}#kst .k{padding:6px 12px!important;min-width:110px;flex:1;border-radius:10px}#kst .k b{font-size:1.15rem!important}#kst .k span{font-size:.7rem}";adCss.textContent+="#sr:has(#sixg) .fl{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:6px!important;margin-bottom:6px!important}#sr:has(#sixg) .fl>div{min-width:0}#sr:has(#sixg) .fl label{font-size:.62rem!important;margin:0!important}#sr:has(#sixg) .fl .tileChoices{max-height:36px;overflow-y:auto}#sr:has(#sixg) .fl small{display:none}#sr:has(#sixg) .fl input{padding:2px 6px!important;font-size:.7rem!important}#sr:has(#sixg)>.kps{display:flex!important;gap:8px;margin:0 0 6px!important}#sr:has(#sixg)>.kps .k{padding:4px 10px!important;flex:1;display:flex!important;align-items:baseline;gap:8px;min-height:0!important}#sr:has(#sixg)>.kps .k b{font-size:1.05rem!important}#sr:has(#sixg)>.kps .k span{font-size:.68rem!important}#sr:has(#sixg)>.note:not(#salesStatus):not(#salesSource){display:none!important}#kst{padding:4px 10px!important;margin:0!important}#kst .kps{margin-top:2px!important;flex-wrap:nowrap!important;gap:8px!important}#kst .k{display:flex!important;align-items:baseline;gap:8px;padding:4px 10px!important;min-height:0!important}#kst .k b{font-size:1.05rem!important}#kst h3{font-size:.8rem!important}#sr:has(#sixg){padding:8px!important}#sixg{gap:8px!important;margin-top:6px!important}#sixg .cd{padding:6px 10px!important}#sixg .cd h3{font-size:.78rem!important;margin:0 0 2px!important}#sr #sixg .ch{height:165px!important;min-height:0!important}#sr #sixg .wrap{max-height:165px!important}#sr #sixg .ch.sc{overflow-y:auto}body:has(#sixg) header{margin:0 0 2px!important;padding:0!important}body:has(#sixg) header h2{font-size:1rem!important;margin:0!important}body:has(#sixg) header p{display:none!important}body:has(#sixg) header select{padding:2px 6px!important}#kst details,#kst summary{border:0!important;padding:0!important;background:none!important;margin:0!important;box-shadow:none!important}#kst>div:first-child,#kst h3{margin:0!important}";document.head.appendChild(adCss);var adCss2=document.createElement("style");adCss2.textContent="body:has(#sixg) .app{padding-top:2px!important}\nbody:has(#sixg) header#designHero{min-height:28px!important;height:auto!important;margin:0 0 2px!important}\nbody:has(#sixg) header#designHero>div:last-child{display:flex!important;align-items:center;gap:6px}\nbody:has(#sixg) header#designHero label{margin:0!important;font-size:.62rem!important}\nbody:has(#sixg) header#designHero select{padding:1px 6px!important;font-size:.72rem!important;height:24px}\n#sr:has(#sixg) .fl{padding:4px 8px!important}\n#sr:has(#sixg) .fl .tileChoices{max-height:50px!important}\n#kst{display:flex!important;flex-wrap:wrap;align-items:center;gap:6px 10px}\n#kst>h3{flex:0 0 auto;margin:0!important;max-width:150px}\n#kst>details{flex:0 0 auto}\n#kst>details[open]{flex:1 0 100%;order:5}\n#kst>.kps{flex:1 1 560px;margin:0!important}\n#sr #sixg>.cd:nth-child(-n+3) .ch{height:calc((100vh - 258px)*.45 + var(--fx,0px)*.4)!important;min-height:140px!important}\n#sr #sixg>.cd:nth-child(n+4) .ch,#sr #sixg>.cd:nth-child(n+4) .wrap{height:calc((100vh - 258px)*.55 + var(--fx,0px)*.6)!important;max-height:calc((100vh - 258px)*.55 + var(--fx,0px)*.6)!important;min-height:170px!important}\n#sr #sixg .cd h3{font-size:.8rem!important}";document.head.appendChild(adCss2);var bdg=document.createElement('style');bdg.textContent='.refbadge{min-width:58px!important;width:58px!important;height:58px!important;display:flex!important;flex-direction:column!important;align-items:center;justify-content:center;text-align:center;line-height:1!important;font-size:1.15rem!important;font-weight:800;padding:0!important}.refbadge small{display:block!important;font-size:.5rem!important;line-height:1.1!important;margin-top:2px;white-space:normal;max-width:46px}';document.head.appendChild(bdg);function fitSix(){var sg=document.getElementById("sixg");if(!sg||!sg.offsetParent)return;var fx=parseFloat(sg.style.getPropertyValue("--fx"))||0;for(var it=0;it<5;it++){var r=sg.getBoundingClientRect(),sy=window.scrollY||0,free=window.innerHeight-14-(r.bottom+sy);if(Math.abs(free)<4)break;fx=Math.max(-150,Math.min(600,fx+free));sg.style.setProperty("--fx",fx+"px");void sg.offsetHeight}Object.keys(CH).forEach(function(k){try{CH[k].resize()}catch(e){}})}window.addEventListener("resize",function(){setTimeout(fitSix,120)});

var sv0=salesView;salesView=function(){var ad0=$("adsec");if(ad0&&ad0.parentNode)ad0.parentNode.removeChild(ad0);sv0();adRender();adPull(false)};
SP.forEach(function(e){if(e[0]==="Sales Report")e[1]=salesView});

/* Overview redesign */
(function(){
var oi=-1;SP.forEach(function(p,i){if(p[0]==="Overview")oi=i});if(oi<0)return;
var stl=document.createElement("style");stl.textContent="#ovnew{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:14px;grid-column:span 12}#ovnew .a3{grid-column:span 3}#ovnew .a4{grid-column:span 4}#ovnew .a8{grid-column:span 8}#ovnew .a12{grid-column:span 12}@media(max-width:1100px){#ovnew .a3{grid-column:span 6}#ovnew .a4{grid-column:span 6}#ovnew .a8{grid-column:span 12}}@media(max-width:700px){#ovnew .a3,#ovnew .a4,#ovnew .a8{grid-column:span 12}}#ovnew .cd h2{margin:0 0 12px;font-size:1rem}#ovnew .hk{cursor:pointer;display:flex;flex-direction:column;gap:6px;min-height:118px}#ovnew .hk small{color:var(--mute);font-size:.78rem;font-weight:600;letter-spacing:.02em}#ovnew .hk b{font-size:2.3rem;line-height:1.05;color:var(--ink)}#ovnew .hk span{font-size:.8rem;color:var(--mute)}#ovnew .up{color:var(--g)!important;font-weight:700}#ovnew .dn{color:var(--r)!important;font-weight:700}#ovnew .zr b{color:var(--r)}#ovnew .brow{display:block;padding:8px 0;font-size:.88rem}#ovnew .bh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}#ovnew .brow+.brow{border-top:1px solid var(--line)}#ovnew .bt{height:10px;border-radius:6px;background:color-mix(in srgb,var(--mute) 18%,transparent);overflow:hidden}#ovnew .bt i{display:block;height:100%;border-radius:6px}#ovnew .bv{text-align:right;font-weight:700;white-space:nowrap}#ovnew .bv small{color:var(--mute);font-weight:500;margin-left:4px}#ovnew .att{display:flex;justify-content:space-between;align-items:baseline;padding:9px 0;font-size:.9rem}#ovnew .att+.att{border-top:1px solid var(--line)}#ovnew .att b{font-size:1.15rem}#ovnew .lk{margin-top:10px;display:inline-block;color:var(--a1);font-weight:700;cursor:pointer;background:none;border:0;padding:0;font-size:.88rem}#ovnew .rk{display:flex;justify-content:space-between;gap:10px;padding:8px 0;font-size:.9rem}#ovnew .rk+.rk{border-top:1px solid var(--line)}#ovnew .rk small{display:block;color:var(--mute);font-size:.76rem}#ovdet{grid-column:span 12}#ovdet>summary{cursor:pointer;font-weight:700}#ovdet .cd{border-top:0;padding:10px 0 0;background:none;border:0}";document.head.appendChild(stl);
var oldRO=SP[oi][1];
/* Build 121: the Sales Report ledger is the only source for a sales number. If the
   ledger is not loaded yet the KPI shows \u2026; if it has no rows for the month the answer
   is 0. The Dashboard sheet is never used for sales. */
function salesFor(i){var v=(typeof LG!=="undefined"&&LG)?lgScope(D.months[i]):null;if(v==null)return (typeof LG!=="undefined"&&LG)?0:null;return v}
function fm(n){return n==null||isNaN(n)?"-":Number(n).toLocaleString("en-IN")}
SP[oi][1]=function(){
 oldRO();
 try{
  var g=document.querySelector("#s"+oi+" .g");if(!g)return;
  var host=document.getElementById("ovnew");if(!host){host=document.createElement("div");host.id="ovnew";g.insertBefore(host,g.firstChild)}
  var em=F.filter(function(a){return emp(a,K)}),w=em.filter(function(a){return a.v[K]!==null}),zeros=w.filter(function(a){return a.v[K]===0}),miss=em.length-w.length,emS=FS.filter(function(a){return emp(a,K)}),wS=emS.filter(function(a){return a.v[K]!==null});
  var tot=0,totOk=true;MS.forEach(function(i){var _q=salesFor(i);if(_q==null){totOk=false;return}
   /* build 320: the tile number carries today's Prospect Paid (build 139 patch), so the % has to
      compare that same number - a scoped login used to show Malad's 73 with the company -25.8%. */
   try{if(i===MS[MS.length-1]&&window.__salesAsOf){var _q2=mm(i),_n2=new Date();
    if(_q2[0]===_n2.getFullYear()&&_q2[1]===_n2.getMonth()){var _fe=document.getElementById("fc"),_sa=window.__salesAsOf(_fe?_fe.value:"");if(_sa!=null)_q=_sa}}}catch(e2){}
   tot+=_q});
  var rost=wS.reduce(function(s,a){return s+a.v[K]},0);
  var perAgent=(wS.length?r1(rost/wS.length):"-"),perLbl="average across agents with data";
  var delta="";if(totOk&&MS.length===1&&K>0){var p=salesFor(K-1);if(p){var pc=(tot-p)/p*100;delta='<span class="'+(pc>=0?"up":"dn")+'">'+(pc>=0?"\u25B2 ":"\u25BC ")+Math.abs(Math.round(pc*10)/10)+'%</span> vs '+esc(D.months[K-1])+(function(){var q=mm(K),n=new Date();return q[0]===n.getFullYear()&&q[1]===n.getMonth()?' \u00B7 month in progress':''})()}}
  if(MS.length===1){var q0=mm(K),n0=new Date();if(q0[0]===n0.getFullYear()&&q0[1]===n0.getMonth())delta="Month in progress \u00B7 not compared with a full month"}if(!delta)delta=MS.length>1?"Sum of "+MS.length+" selected months":"Selected month";
  var lab=MS.length>1?MS.map(function(i){return D.months[i]}).join(" + "):D.months[K];
  var h='<div class="cd a3 hk" id="ovk0" tabindex="0" role="button"><small>SALES \u00B7 '+esc(lab)+'</small><b'+(totOk?'':' title="Reading the Sales Report ledger"')+'>'+(totOk?fm(tot):((window.__MCC&&window.__MCC.err)?'!':'\u2026'))+'</b><span>'+(totOk?delta+' \u00b7 as of '+new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):((window.__MCC&&window.__MCC.err)?'Sheet se nahi padh paya - dobara try karo':'reading the Sales Report ledger\u2026'))+'</span></div>'+
   '<div class="cd a3 hk" id="ovk1" tabindex="0" role="button"><small>AGENTS WITH DATA</small><b>'+w.length+'</b><span>of '+em.length+' employed ('+(em.length?Math.round(w.length/em.length*100):0)+'%) \u00b7 '+esc(D.months[K])+(MS.length>1?' latest month':'')+'</span></div>'+
   '<div class="cd a3 hk" id="ovk2" tabindex="0" role="button"><small>SALES PER AGENT</small><b>'+perAgent+'</b><span>'+perLbl+(MS.length>1?' \u00b7 '+esc(D.months[K])+' latest month':'')+'</span></div>'+
   '<div class="cd a3 hk zr" id="ovk3" tabindex="0" role="button"><small>ZERO-SALES AGENTS</small><b>'+zeros.length+'</b><span>'+(w.length?Math.round(zeros.length/w.length*100):0)+'% of agents with data \u00b7 '+esc(D.months[K])+(MS.length>1?' latest month':'')+'</span></div>';
  var cg=groups(FS,function(a){return a.center},"byCenter",F),val=function(x){/* build 144: the centre strip reads the Sales Report ledger, never the dashboard sheet's own count */try{var v=window.__salesAsOf?window.__salesAsOf(x.n):null;if(v!=null)return v}catch(e){}try{var o=window.__lgCentre&&window.__lgCentre();if(o){var w=o[x.n];return w==null?0:w}}catch(e){}return x.ls!=null?x.ls:0};
  cg.sort(function(a,b){return val(b)-val(a)});var cmax=Math.max.apply(null,cg.map(val).concat([1])),ctot=cg.reduce(function(s,x){return s+val(x)},0)||1;
  var chtml=cg.map(function(x){return '<div class="brow"><div class="bh"><span>'+dot(x.n)+esc(x.n)+'</span><span class="bv">'+fm(val(x))+'<small>'+Math.round(val(x)/ctot*100)+'%</small></span></div><div class="bt"><i style="width:'+Math.round(val(x)/cmax*100)+'%;background:'+(ccol(x.n)||"#7c5cff")+'"></i></div></div>'}).join("");
  var tg=groups(FS,function(a){return a.tl},"byTl",F).filter(function(x){return x.n!=="(blank)"});tg.sort(function(a,b){return val(b)-val(a)});tg=tg.slice(0,6);
  var tmax=Math.max.apply(null,tg.map(val).concat([1]));
  var thtml=tg.map(function(x,i){return '<div class="brow"><div class="bh"><span>'+(i+1)+'. '+esc(x.n)+'</span><span class="bv">'+fm(val(x))+'<small>'+x.c+' agents</small></span></div><div class="bt"><i style="width:'+Math.round(val(x)/tmax*100)+'%;background:var(--a1)"></i></div></div>'}).join("");
  var top=wS.slice().sort(function(a,b){return b.v[K]-a.v[K]}).slice(0,6);
  var ahtml=top.map(function(a,i){return '<div class="rk"><span>'+(i+1)+'. '+esc(a.name)+'<small>'+esc(a.center)+' \u00B7 '+esc(a.tl||"-")+'</small></span><b>'+a.v[K]+'</b></div>'}).join("")||'<p class="note">No recorded counts for these filters.</p>';
  var zc=cg.slice().sort(function(a,b){return b.z-a.z}).filter(function(x){return x.z>0}).slice(0,3).map(function(x){return esc(x.n)+" "+x.z}).join(" \u00B7 ")||"None";
  var att='<div class="att"><span>Zero-sales agents</span><b>'+zeros.length+'</b></div><div class="att"><span>Missing counts (blank, not zero)</span><b>'+miss+'</b></div><div class="att"><span>Most zeros by centre</span><span style="text-align:right">'+zc+'</span></div>'+(can('zero_month')?'<button class="lk" id="ovzl" type="button">Open Zero This Month \u2192</button>':'');
  host.innerHTML=h+
   '<div class="cd a8"><h2>Sales trend \u00B7 last '+Math.min(12,K+1)+' months</h2><div class="ch" style="height:240px"><canvas id="ovt"></canvas></div></div>'+
   '<div class="cd a4"><h2>Needs attention \u00B7 '+esc(D.months[K])+'</h2>'+att+'</div>'+
   '<div class="cd a4"><h2>Sales by centre</h2>'+chtml+'</div>'+
   '<div class="cd a4"><h2>Top team leaders</h2>'+thtml+'</div>'+
   '<div class="cd a4"><h2>Top agents</h2>'+ahtml+'</div>';
  var s0=Math.max(0,K-11),lb=[],dt=[],cl=[];for(var i=s0;i<=K;i++){lb.push(D.months[i]);dt.push((typeof LG!=="undefined"&&LG)?salesFor(i):null);cl.push(MS.indexOf(i)>=0?"#7c5cff":"rgba(124,92,255,.35)")}
  mk("ovt",lb,dt,cl);
  [["ovk0",0],["ovk1",1],["ovk2",1],["ovk3",3]].forEach(function(x){var b=document.getElementById(x[0]);bindBox(b,function(){var list=(x[1]===0?FS:F).filter(function(a){return emp(a,K)&&(x[1]===0?a.v[K]>0:x[1]===1?a.v[K]!==null:a.v[K]===0)});rosterPopup(["Sales contributors","Agents with data","","Zero-sales agents"][x[1]]||"Agents with data",list,"Employed in selected month. Blank counts are not zero. Sales total "+list.reduce(function(s,a){return s+(a.v[K]||0)},0)+".")})});
  var zl=document.getElementById("ovzl");if(zl)zl.onclick=function(){var bs=document.querySelectorAll("#tabs button");for(var i=0;i<bs.length;i++){if(/Zero This Month/.test(bs[i].textContent)){bs[i].click();break}}};
  var ov=document.getElementById("ov"),oq=document.getElementById("ovquality"),ot=document.getElementById("ovtop"),det=document.getElementById("ovdet");
  if(det)det.style.display="none";if(ov)ov.style.display="none";if(oq)oq.style.display="none"
  if(ot)ot.style.display="none";
 }catch(e){}
};
var prevR=render;render=function(){prevR();if(!D)return;var isO=SP[cur]&&SP[cur][0]==="Overview";var k=$("overviewKpis"),wl=$("welcome");if(isO){if(k)k.hidden=true;if(wl)wl.hidden=true}};
})();

/* Overview additions: sales-count distribution, run-rate, day-wise */
(function(){
var st=document.createElement("style");
st.textContent="#ovx,#dwx{min-width:0}#ovx{grid-column:1/-1;display:grid;gap:14px;margin-top:14px}#ovx .cd{grid-column:auto}#ovx .cl,#dwx .cl{text-align:left;font-weight:800;font-size:1.05rem;margin:0 0 8px}#ovx .rrin{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:0 0 8px;font-size:.85rem}#ovx .rrin input,#ovx input.rrb{width:62px;padding:4px 6px;border-radius:8px;border:1px solid var(--line,#ccc);background:transparent;color:inherit;font:inherit}#ovx tr.gt2 td{font-weight:800;border-top:2px solid var(--line,#ccc);background:rgba(124,92,255,.12)}#ovx td.l,#ovx th.l{text-align:left}#ovx th{white-space:normal;padding:6px 5px;font-size:11px}#ovx td{padding:6px 5px}#rrbox th,#rrbox td{font-size:11.5px}#rrbox table{border-collapse:collapse}#rrbox th,#rrbox td{border:1px solid var(--line,#ccc)}#rrbox th{border-bottom:2px solid var(--a1)}#rrbox td.l{font-weight:700}#rrbox table{width:100%;border:1px solid #9aa3c7}#rrbox th,#rrbox td{border:1px solid #aab2d3;font-size:14px;padding:10px 12px;text-align:right;font-variant-numeric:tabular-nums}#rrbox th{font-size:13px;font-weight:800;text-align:center;vertical-align:middle;background:#dfe5fb;color:#1b2150;text-transform:none;letter-spacing:0;border-bottom:3px solid var(--a1)}#rrbox td.l,#rrbox th.l{text-align:left;font-size:15px;font-weight:800}#rrbox td{font-weight:600;height:46px}#rrbox td input.rrb{width:100%;min-width:0;box-sizing:border-box;border:0;border-radius:0;background:transparent;box-shadow:none;outline:0;padding:0;margin:0;text-align:right;font:inherit;font-weight:800;font-size:15px;color:#0b1230}#rrbox td input.rrb:disabled{opacity:1;color:#0b1230;-webkit-text-fill-color:#0b1230}#rrbox td input.rrb:not(:disabled):hover{border-bottom:1px dashed #0b1230}#rrbox td input.rrb:not(:disabled):focus{border-bottom:2px solid #0b1230}#rrbox tr.gt2 td{font-weight:900;font-size:15px;background:#eceffd;border-top:3px solid #1b2150}#rrbox td{font-size:15px !important;font-weight:700 !important;color:#0b1230 !important}#rrbox td.l{font-size:15px !important;font-weight:800 !important}#rrbox th{font-size:13px !important;color:#1b2150 !important}#rrbox td input.rrb{font-size:15px !important;font-weight:800 !important}#rrbox tr.gt2 td{font-weight:900 !important}#boxPopup .wrap table tbody tr.gtr td{position:sticky;bottom:0;z-index:3;background:#e8ebfb !important;box-shadow:0 -2px 0 rgba(80,70,200,.35)}#dwx .wrap{max-height:none !important;overflow:visible !important}#dwx table{border-collapse:collapse;width:100%}#dwx th{background:#3a2fd1;color:#fff;font-weight:800};text-align:center;border:1px solid var(--line,#ccc);padding:6px 8px;font-size:13px;text-transform:none}#dwx td{text-align:center;border:1px solid var(--line,#ccc);padding:5px 8px;font-size:13px;font-weight:600}#dwx tr.tot td{font-weight:800;background:rgba(124,92,255,.12)}#dwx td.pos{background:color-mix(in srgb,var(--g,#22c55e) 22%,transparent)}#dwx td.neg{background:color-mix(in srgb,var(--r,#ff5c5c) 22%,transparent)}#dwx i{opacity:.65;font-weight:500}#dwx .dwtg{display:inline-flex;gap:8px;align-items:center;margin:0 0 8px;font-size:.85rem;white-space:nowrap;cursor:pointer}#dwx .dwtg input{width:16px !important;height:16px;min-width:0;padding:0;margin:0}";
document.head.appendChild(st);
var MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],WD=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function lc(s){return String(s||"").trim().toLowerCase()}
function fnum(n){return Number(n).toLocaleString("en-IN")}
function f2(n){return (Math.round(n*100)/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}
function gv(id){var e=document.getElementById(id);return e?e.value:""}
function cname(a){return String(a.center||"Unspecified")}
function mname(y,m){return MN[m]+"-"+y}
function centreHead(){var c=gv("fc");return '<div class="cl">'+esc(c?"Centre: "+c:"All centres")+'</div>'}
var LA=null,LAts=0,LAbusy=false,LAerr="";
function pullLA(){if(LAbusy||(LA&&Date.now()-LAts<180000))return;LAbusy=true;if(!can('sales_report')){GSR().withSuccessHandler(function(r){LAbusy=false;LAerr='';var cv=function(m){return String(m).replace(/\s(\d{4})$/,'-$1')},o={},d={};Object.keys(r.byA||{}).forEach(function(m){o[cv(m)]=r.byA[m]});Object.keys(r.days||{}).forEach(function(m){d[cv(m)]=r.days[m]});var sig=JSON.stringify([o,d]);LA={byA:o,days:d};LAts=Date.now();if(sig!==LAsig){LAsig=sig;refreshAll()}}).withFailureHandler(function(e){LAbusy=false;LAerr=String(e&&e.message||e);LAts=Date.now();refreshAll()}).getLedgerAgentAggregates();return}ledgerGet(function(v,err){LAbusy=false;if(err){LAerr=String(err&&err.message||err);LAts=Date.now();refreshAll();return}LAerr="";var r=ledgerAgentMonth(v),cv=function(m){return String(m).replace(/\s(\d{4})$/,"-$1")},o={},d={};Object.keys(r.byA||{}).forEach(function(m){o[cv(m)]=r.byA[m]});Object.keys(r.days||{}).forEach(function(m){d[cv(m)]=r.days[m]});var sig=JSON.stringify([o,d]);LA={byA:o,days:d};LAts=Date.now();if(sig!==LAsig){LAsig=sig;refreshAll()}},60000)}
function refreshAll(){try{addX()}catch(e){}try{DWR()}catch(e){}try{window.__tscRepaint&&window.__tscRepaint()}catch(e){}}
window.__laErr=function(){return LAerr};window.__laDays=function(){pullLA();return LA&&LA.days?LA.days:null};
/* shared run-rate config */
var RRC=null,RRedit=false,RRerr="";
function rrmk(){var p=mm(K);return p[0]+"-"+("0"+(p[1]+1)).slice(-2)}
function pullRR(cb){GSR().withSuccessHandler(function(r){RRC=r.cfg||{};RRedit=!!r.canEdit;/* build 287b: when the month has no saved config the server sends the last saved settings; say so, so nobody reads them as this month's own numbers. */try{var _mk=rrmk(),_c=RRC[_mk];if(_c&&_c.carried&&_c.carriedFrom){var _mn=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],_p=String(_c.carriedFrom).split("-"),_lb=(_mn[(+_p[1]||1)-1]||"")+"-"+_p[0];RRerr="Is month ke liye kuch saved nahi hai - "+_lb+" ki saved settings dikh rahi hain. Apni values daal ke Save karo."}}catch(_e){}if(cb)cb()}).withFailureHandler(function(e){RRerr=String(e&&e.message||e);RRC=RRC||{};if(cb)cb()}).getRunRateConfig()}
function rrToday(){return new Date(Date.now()+19800000).toISOString().slice(0,10)}
function rrEff(c,T){var r=c.r,td=rrToday();if(c.bd&&/^\d{4}-\d{2}-\d{2}$/.test(c.bd)&&rrmk()===td.slice(0,7)){var d=Math.round((Date.parse(td)-Date.parse(c.bd))/864e5);if(d>0)r=r-d}return Math.max(0,Math.min(r,T))}
function rrsave(upd){var cur=(RRC&&RRC[rrmk()])||{t:null,r:null,b:{},rev:0},n={month:rrmk(),t:("t" in upd)?upd.t:cur.t,r:("r" in upd)?upd.r:cur.r,b:upd.b||cur.b||{},bd:("bd" in upd)?upd.bd:(cur.bd||null),rev:cur.rev||0};GSR().withSuccessHandler(function(e){RRC=RRC||{};RRC[n.month]=e;RRerr="";drawRR()}).withFailureHandler(function(er){RRerr=String(er&&er.message||er);pullRR(drawRR)}).saveRunRateConfig(n)}
function ledgerSales(){var o=null;try{o=LG&&LG.byCenter&&LG.byCenter[D.months[K]]}catch(e){}return o||null}
function drawRR(){
 var box=document.getElementById("rrbox");if(!box)return;
 if(!RRC){box.innerHTML='<p class="note">Loading saved targets...</p>';pullRR(drawRR);return}
 var cfg=RRC[rrmk()]||{t:null,r:null,b:{}},cv=gv("fc"),lg=ledgerSales(),sales={},names={};
 D.agents.forEach(function(a){if(emp(a,K))names[cname(a)]=1});
 if(lg){Object.keys(lg).forEach(function(n){names[n]=1;sales[n]=lg[n]})}
 var order=["Thane","Pune","Navi Mumbai","Malad"],list=Object.keys(names).filter(function(n){return !cv||n===cv}).sort(function(x,y){var i=order.indexOf(x),j=order.indexOf(y);if(i<0)i=99;if(j<0)j=99;return i-j||x.localeCompare(y)});
 var T=cfg.t>0?cfg.t:null,R=(cfg.r!==null&&cfg.r>=0&&T)?rrEff(cfg,T):null,Tt=0,S=0,P=0,B=0,Q=0,anyT=false,rows="",dis=RRedit?"":" disabled";
 var rrmx={t:0,b:0,q:0};list.forEach(function(n){var t=(cfg.b&&cfg.b[n]>0)?cfg.b[n]:null,s0=sales[n]||0,bal0=t!==null?Math.max(0,t-s0):null,pr0=(bal0!==null&&R>0)?bal0/R:null;if(t>rrmx.t)rrmx.t=t;if(bal0!==null&&bal0>rrmx.b)rrmx.b=bal0;if(pr0!==null&&pr0>rrmx.q)rrmx.q=pr0});
 function rrbar(v,mx,c){if(v===null||!(mx>0))return "";var p=Math.min(100,Math.round(v/mx*100));return ' style="background:linear-gradient(90deg,'+c+' '+p+'%,transparent '+p+'%)"'}
 list.forEach(function(n){var t=(cfg.b&&cfg.b[n]>0)?cfg.b[n]:null,s=sales[n]||0;S+=s;
  var bal=t!==null?Math.max(0,t-s):null,pt=(t!==null&&T)?t/T:null,pr=(bal!==null&&R>0)?bal/R:null;
  if(t!==null){Tt+=t;anyT=true;B+=bal}if(pt!==null)P+=pt;if(pr!==null)Q+=pr;
  rows+='<tr><td class="l">'+esc(n)+'</td><td'+rrbar(t,rrmx.t,'#7aa2f7')+'><input class="rrb" data-b="'+esc(n)+'" type="number" min="0" value="'+(t===null?"":t)+'" placeholder="N/A"'+dis+'></td><td>'+(T===null?"N/A":T)+'</td><td>'+(pt===null?"N/A":f2(pt))+'</td><td>'+fnum(s)+'</td><td'+rrbar(bal,rrmx.b,'#a78bfa')+'>'+(bal===null?"N/A":fnum(bal))+'</td><td>'+(R===null?"N/A":R)+'</td><td'+rrbar(pr,rrmx.q,'#f472b6')+'>'+(pr===null?"N/A":f2(pr))+'</td></tr>'});
 rows+='<tr class="gt2"><td class="l">Grand Total</td><td'+(anyT?rrbar(Tt,rrmx.t,'#7aa2f7'):"")+'>'+(anyT?fnum(Tt):"N/A")+'</td><td></td><td>'+(anyT&&T?f2(P):"N/A")+'</td><td>'+fnum(S)+'</td><td'+(anyT?rrbar(B,rrmx.b,'#a78bfa'):"")+'>'+(anyT?fnum(B):"N/A")+'</td><td></td><td'+(anyT&&R>0?rrbar(Q,rrmx.q,'#f472b6'):"")+'>'+(anyT&&R>0?f2(Q):"N/A")+'</td></tr>';
 box.innerHTML='<div class="rrin"><span>Total working days <input id="rrt" type="number" min="1" max="31" value="'+(T===null?"":T)+'"'+dis+'></span><span>Remaining working days <input id="rrr" type="number" min="0" max="31" value="'+(R===null?"":R)+'"'+dis+'></span>'+(RRedit?'<button id="rrp" type="button">+1 (Sunday worked)</button>':"")+'<span class="note">Remaining reduces by 1 every day automatically.</span></div><p class="note">'+(RRedit?"Enter branch targets and working days for this month. They are saved for everyone using the dashboard.":"View only. Only the dashboard owner can change these values.")+(RRerr?" "+esc(RRerr):"")+'</p><div class="wrap"><table data-nogt="1"><thead><tr><th class="l">Branch</th><th>Target</th><th>Total Working Days</th><th>Per day Target</th><th>Till Date Sales Count</th><th>Bal. Target Sales</th><th>Remaining Working Days</th><th>Per Day Require</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">Till date sales = Sales Report ledger count. Not entered shows N/A.</p>';
 if(!RRedit)return;
 var f=function(){var t=parseInt(document.getElementById("rrt").value,10),r=parseInt(document.getElementById("rrr").value,10);t=t>0?t:null;r=(r>=0&&(!t||r<=t))?r:null;rrsave({t:t,r:r,bd:r===null?null:rrToday()})};
 var pl=document.getElementById("rrp");if(pl)pl.onclick=function(){if(R===null||!T)return;rrsave({t:T,r:Math.min(T,R+1),bd:rrToday()})};
 document.getElementById("rrt").onchange=f;document.getElementById("rrr").onchange=f;
 [].forEach.call(box.querySelectorAll("input.rrb"),function(i){i.onchange=function(){var b={};var cb=cfg.b||{};Object.keys(cb).forEach(function(k){b[k]=cb[k]});var v=parseInt(i.value,10);if(v>0)b[i.getAttribute("data-b")]=v;else delete b[i.getAttribute("data-b")];rrsave({b:b})}})}
/* distribution cohort: Sales Report counts, roster only for zeros and filters */
function distro(){
 var m=D.months[K],rows=(LA&&LA.byA[m])||[],sv=gv("fs"),cv=gv("fc"),tv=gv("ft"),inF=new Set(FS),rm={};
 D.agents.forEach(function(a){var k=lc(a.name)+"|"+lc(a.center);if(!rm[k]||(emp(a,K)&&!emp(rm[k],K)))rm[k]=a});
 var cand={};rows.forEach(function(r){var a=rm[lc(r[0])+"|"+lc(r[1])];if(a&&a.tl){var c=cand[a.tl]=cand[a.tl]||{};c[r[2]]=1}});
 var tmap={};Object.keys(cand).forEach(function(k){var ks=Object.keys(cand[k]);if(ks.length===1)tmap[k]=ks[0]});
 var per={},info={matched:0,unmatched:0,zero:0,sales:0,unmatchedNames:[],diffs:[]},seenC={},seenT={},atot={},aobj={};
 rows.forEach(function(r){var a=rm[lc(r[0])+"|"+lc(r[1])],c=String(r[1]||"").trim(),t=String(r[2]||"").trim();
  if(a){if(!inF.has(a))return}else{if(sv)return;if(cv&&c!==cv)return;if(tv&&tmap[tv]!==t)return}
  info.sales+=r[3];if(a){var ak=lc(r[0])+"|"+lc(r[1]);atot[ak]=(atot[ak]||0)+r[3];aobj[ak]=a}
  var kc="c|"+lc(r[0])+"|"+lc(c);if(!per[kc])per[kc]={g:c||"Centre not set",n:0,kind:"c"};per[kc].n+=r[3];
  var tg=t||"No TL in Sales Report",kt="t|"+lc(r[0])+"|"+lc(tg);if(!per[kt])per[kt]={g:tg,n:0,kind:"t"};per[kt].n+=r[3];
  if(a){if(!seenC[kc]){seenC[kc]=1;info.matched++}}else if(!seenC[kc]){seenC[kc]=1;info.unmatched++;info.unmatchedNames.push(r[0])}});
 Object.keys(aobj).forEach(function(k){var a=aobj[k];if(a.v[K]!==null&&a.v[K]!==atot[k])info.diffs.push(a.name+" ("+cname(a)+"): roster "+a.v[K]+", Sales Report "+atot[k])});var present={};rows.forEach(function(r){present[lc(r[0])+"|"+lc(r[1])]=1});
 D.agents.forEach(function(a){if(!emp(a,K)||!inF.has(a))return;var pk=lc(a.name)+"|"+lc(a.center);if(present[pk])return;present[pk]=1;info.zero++;
  per["c|z|"+pk]={g:cname(a),n:0,kind:"c"};per["t|z|"+pk]={g:tmap[a.tl]||"TL not matched to Sales Report",n:0,kind:"t"}});
 return {per:per,info:info}}
function distTable(per,kind,label){var cnt={},max=0,byC={},tot=0,i;
 Object.keys(per).forEach(function(k){var o=per[k];if(o.kind!==kind)return;var v=o.n;cnt[v]=(cnt[v]||0)+1;if(v>max)max=v;byC[o.g]=byC[o.g]||{};byC[o.g][v]=(byC[o.g][v]||0)+1;tot++});
 var names=Object.keys(byC).sort(function(x,y){var tx=0,ty=0;for(var a in byC[x])tx+=byC[x][a];for(var b in byC[y])ty+=byC[y][b];return ty-tx||x.localeCompare(y)});
 var h='<th class="l">'+label+'</th>';for(i=0;i<=max;i++)h+='<th>'+i+' Sales Count</th>';h+='<th>Total</th>';
 var rows="";names.forEach(function(n){var t=0,r='<td class="l">'+esc(n)+'</td>';for(i=0;i<=max;i++){var x=byC[n][i]||0;t+=x;r+='<td>'+x+'</td>'}rows+='<tr>'+r+'<td><b>'+t+'</b></td></tr>'});
 var g='<td class="l">Grand Total</td>';for(i=0;i<=max;i++)g+='<td>'+(cnt[i]||0)+'</td>';rows+='<tr class="gt2">'+g+'<td>'+tot+'</td></tr>';
 return {html:'<div class="wrap"><table data-nogt="1"><thead><tr>'+h+'</tr></thead><tbody>'+rows+'</tbody></table></div>',total:tot}}
function addX(){
 var old=document.getElementById("ovx");if(old)old.remove();
 var host=document.getElementById("ovnew");if(!host||!host.offsetParent||!D)return;
 pullLA();
 var x=document.createElement("div");x.id="ovx";var mt=esc(D.months[K]),body,gr=null;
 if(!LA){body='<div class="cd"><h2>Sales count distribution \u00B7 '+mt+'</h2><p class="note">'+(LAerr?esc("Sales Report read failed: "+LAerr):"Loading Sales Report...")+'</p></div>'}
 else{var d=distro(),pc=distTable(d.per,"c","Center"),pt=distTable(d.per,"t","TL"),i=d.info,w=[0,0,0,0];
  Object.keys(d.per).forEach(function(k){var o=d.per[k];if(o.kind!=="c")return;w[o.n===0?0:o.n<=2?1:o.n<=5?2:3]++});gr=w;
  var rec="Sales Report sales in scope: "+fnum(i.sales)+". Agents: "+i.matched+" matched to the roster with sales + "+i.zero+" employed roster agents with no Sales Report row (0 sales) + "+i.unmatched+" Sales Report agents not on the roster"+(i.unmatched?" ("+esc(i.unmatchedNames.filter(function(v,j,a){return a.indexOf(v)===j}).join(", "))+")":"")+" = "+pc.total+". Roster agents are matched to the Sales Report by exact agent name and centre. Filters (status, centre, TL) apply."+(i.diffs.length?" Roster count differs from the Sales Report for: "+esc(i.diffs.join("; "))+". The tables use the Sales Report count.":"");
  body='<div class="cd"><h2>Agents by sales count \u00B7 '+mt+' (till date)</h2><div class="ch" style="height:240px"><canvas id="ovdist"></canvas></div><p class="note">Agents with 0, 1-2, 3-5 and 6+ sales. Total '+pc.total+' agents.</p></div>'
  +'<div class="cd"><h2>Centre wise sales count distribution \u00B7 '+mt+' (till date)</h2>'+pc.html+'<p class="note">Each cell is the number of agents at that exact sales count. '+rec+'</p></div>'
  +'<div class="cd"><h2>TL wise sales count distribution \u00B7 '+mt+' (till date)</h2>'+pt.html+'<p class="note">Same agents grouped by the TL in the Sales Report. 0-sales roster agents use their roster TL only where it matches a Sales Report TL through agents that appear in both. Others show as "TL not matched to Sales Report". Agents with several TLs in the month count under each. Unique agents: '+pc.total+'; TL rows add to '+pt.total+'.</p></div>'}
 x.innerHTML=centreHead()+body+'<div class="cd"><h2>Branch Wise Run Rate Report \u00B7 '+mt+'</h2><div id="rrbox"></div></div>';
 host.parentNode.insertBefore(x,host.nextSibling);
 if(gr){try{mk("ovdist",["0","1\u20132","3\u20135","6+"],gr,["#e5484d","#f5a524","#7c5cff","#2fb36d"])}catch(e){}}
 drawRR()}
/* Day-wise report */
function dimo(y,m){return new Date(y,m+1,0).getDate()}
function dtot(mk,cv){var o={};((LA&&LA.days&&LA.days[mk])||[]).forEach(function(r){if(cv&&r[1]!==cv)return;o[r[0]]=(o[r[0]]||0)+r[2]});return o}
var DWfull=false,DWK=null;
function dwDraw(){var h=document.getElementById("overviewKpis");if(!h||!DWK)return;h.innerHTML=DWK.map(function(x){return '<div class="k"'+(x[2]?' style="background:'+(x[2]==="g"?"linear-gradient(135deg,#34d399,#059669)":"linear-gradient(135deg,#f87171,#dc2626)")+" !important"+'"':"")+'><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>'}).join("")}
function dwTarget(cv){
 var cfg=RRC&&RRC[rrmk()],lg=ledgerSales(),names={},list;
 if(!RRC){pullRR(function(){try{DWR()}catch(e){}});return {v:"Loading",l:"Gap to monthly target"}}
 D.agents.forEach(function(a){if(emp(a,K))names[cname(a)]=1});if(lg)Object.keys(lg).forEach(function(n){names[n]=1});
 list=Object.keys(names).filter(function(n){return !cv||n===cv});
 var T=0,S=0,miss=[];list.forEach(function(n){var t=cfg&&cfg.b&&cfg.b[n]>0?cfg.b[n]:null;if(t===null)miss.push(n);else T+=t;S+=(lg&&lg[n])||0});
 if(!list.length||miss.length)return {v:"N/A",l:"Gap to monthly target \u00B7 "+(list.length&&miss.length<list.length?"target missing for "+miss.join(", "):"target not set in Run Rate")};
 var g=T-S;return {v:g>0?fnum(g):"Achieved (+"+fnum(-g)+")",l:"Gap to "+mname(mm(K)[0],mm(K)[1])+" target ("+fnum(T)+")"}}
function DWR(){
 var host=document.getElementById("dwx");if(!host||!D)return;
 pullLA();
 var cv=gv("fc"),p=mm(K),y=p[0],m=p[1],py=m===0?y-1:y,pm=m===0?11:m-1,mk=mname(y,m),pk=mname(py,pm),head=centreHead();
 if(!LA){DWK=null;host.innerHTML=head+'<h2>Last Vs This Month Differences</h2><p class="note">'+(LAerr?esc("Sales Report read failed: "+LAerr):"Loading Sales Report...")+'</p>';return}
 var all=LA.days[mk]||[];if(!all.length){DWK=null;host.innerHTML=head+'<h2>Last Vs This Month Differences</h2><p class="note">No Sales Report rows for '+esc(mk)+'.</p>';return}
 var maxDay=0,latest=null,lk=null;all.forEach(function(r){if(r[0]>maxDay)maxDay=r[0]});
 Object.keys(LA.days).forEach(function(k){var q=k.split("-"),v=(+q[1])*12+MN.indexOf(q[0]);if(latest===null||v>latest){latest=v;lk=k}});
 var td=rrToday(),isCur=(y===+td.slice(0,4)&&m===+td.slice(5,7)-1),dm=dimo(y,m),dp=dimo(py,pm);
 var cutDate=isCur?Math.max(0,Math.min(dm,+td.slice(8)-1)):dm,dataCut=(isCur&&lk===mk)?Math.min(cutDate,maxDay):cutDate;
 var shown=(isCur&&DWfull)?dm:cutDate,cur=dtot(mk,cv),prv=dtot(pk,cv),hasPrev=!!(LA.days[pk]&&LA.days[pk].length);
 var sn=MN[m]+"'"+String(y).slice(2),pn=MN[pm]+"'"+String(py).slice(2),rows="",ts=0,tp=0,pf=0,d;
 for(d=1;d<=dp;d++)pf+=prv[d]||0;
 for(d=1;d<=shown;d++){var real=d<=dataCut,pend=!real&&d<=cutDate,c=cur[d]||0,pv=d<=dp?(prv[d]||0):null,df=(real&&pv!==null)?c-pv:null;
  if(real){ts+=c;if(pv!==null)tp+=pv}
  rows+='<tr><td>'+d+'</td><td>'+(d>dp?"-":WD[new Date(py,pm,d).getDay()])+'</td><td>'+(pv===null?"-":pv)+'</td><td>'+WD[new Date(y,m,d).getDay()]+'</td><td>'+(real?c:pend?'<i>Pending</i>':"")+'</td><td class="'+(df===null||df===0?"":df>0?"pos":"neg")+'">'+(df===null?(real?"-":""):df)+'</td></tr>'}
 var diff=ts-tp;
 rows+='<tr class="tot"><td>Total</td><td></td><td>'+(hasPrev?tp:"N/A")+'</td><td></td><td>'+ts+'</td><td class="'+(diff>0?"pos":diff<0?"neg":"")+'">'+(hasPrev?diff:"N/A")+'</td></tr>';
 if(isCur&&DWfull)rows+='<tr class="tot"><td>Full month</td><td></td><td>'+(hasPrev?pf:"N/A")+'</td><td></td><td></td><td></td></tr>';
 var sg=diff>0?"+":diff<0?"-":"",pct=tp>0?sg+Math.abs(diff/tp*100).toFixed(1)+"%":"N/A",rng=dataCut>0?"day 1\u2013"+dataCut:"no data yet",tg=dwTarget(cv),gp=pf-ts;
 DWK=[[fnum(ts),"Sales till date \u00B7 "+mk+" ("+rng+")"],
  [hasPrev?fnum(tp):"N/A",pk+" till same date ("+rng+")"],
  [hasPrev?sg+fnum(Math.abs(diff))+(tp>0?" ("+pct+")":""):"N/A","Growth vs "+pk,hasPrev?(diff>0?"g":diff<0?"r":""):""],
  [hasPrev?(gp>0?fnum(gp):"Crossed (+"+fnum(-gp)+")"):"N/A","Gap to "+pk+" full total"+(hasPrev?" ("+fnum(pf)+")":"")],
  [tg.v,tg.l]];
 dwDraw();
 var tgl=isCur?'<label class="dwtg"><input type="checkbox" id="dwfull"'+(DWfull?" checked":"")+'> Show full month</label>':"";
 var pendTxt=(isCur&&lk===mk&&cutDate>maxDay)?"Day"+(cutDate-maxDay>1?"s ":" ")+(maxDay+1)+(cutDate-maxDay>1?"\u2013"+cutDate:"")+" not in the Sales Report yet: shown as Pending, not counted as 0. ":"";
 host.innerHTML=head+'<h2>Last Vs This Month Differences</h2><p class="note" style="margin:2px 0 8px">Same day-number comparison (1st vs 1st, 2nd vs 2nd).</p>'+tgl+'<div class="wrap"><table data-nogt="1"><thead><tr><th>Date</th><th>Days ('+pn.replace("'"," '")+')</th><th>'+pn+'</th><th>Days ('+sn.replace("'"," '")+')</th><th>'+sn+'</th><th>Difference</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">Sales Report counts by date, '+esc(pk)+' vs '+esc(mk)+'. '+(isCur?"Current month shows days up to yesterday (IST); tick Show full month to see later dates (blank until they happen). ":"")+pendTxt+'Totals and growth compare the same days only ('+rng+'). '+(hasPrev?"":"No Sales Report rows for "+esc(pk)+". ")+(cv?"Centre: "+esc(cv)+".":"All centres.")+'</p>';
 var cb=document.getElementById("dwfull");if(cb)cb.onchange=function(){DWfull=cb.checked;DWR()}}

var di=SP.findIndex(function(p){return p[0]==="Day-wise Report"});
if(di>=0)SP[di][1]=DWR;
var sm0=summary;summary=function(){sm0();try{if(SP[cur][0]==="Day-wise Report")dwDraw()}catch(e){}};
/* 17 Dec: lazy boot - only the page in view fetches its data at start; other pages fetch the first time they are opened, so a cold cache no longer queues 28 calls in front of the landing page */
(function(){
 var LAZY={getProspectData:"Prospect",getProspectConfig:"Prospect",getLeadData:"Lead Report",getLeadSales:"Lead Report",getLeadOverview:"Lead Report",getLeadConfig:"Lead Report",getAgentFunnel:"Agent Growth Tracker",getMccData:"360 Report",getLedgerAggregates:"Sales Report",getLedgerAgentAggregates:"Sales Report",getSalesReportData:"Sales Report"};
 var Q={},OPEN={},ALL=false,LAZYHAS={};
 Object.keys(LAZY).forEach(function(k){LAZYHAS[LAZY[k]]=1});
 function T(){try{return (SP[cur]&&SP[cur][0])||""}catch(e){return ""}}
 function flush(t){var l=Q[t];if(!l)return;delete Q[t];l.forEach(function(f){try{f()}catch(e){}})}
 window.__lazyQ=Q;window.__lazyOpen=OPEN;window.__lazyFlush=flush;
 window.__lazyGate=function(fn,fnCall){var pg=LAZY[fn];if(!pg||ALL||OPEN[pg]||T()===pg)return false;/* build 136: the Overview landing page shows Today's sales and Day report, which are prospect data - do not queue those behind the Prospect page */if(T()==="Overview"&&pg==="Prospect")return false;(Q[pg]=Q[pg]||[]).push(fnCall);return true};
 var r0=render;render=function(){r0();try{var t=T();if(t&&LAZYHAS[t]&&!OPEN[t]){OPEN[t]=1;flush(t)}}catch(e){}};
 /* a page opened by its own module button (Prospect) never sets cur, so flush on any tab click too */
 try{document.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("button"):null;if(!b||!b.parentNode||b.parentNode.id!=="tabs")return;var t=b.textContent.trim();if(LAZYHAS[t]&&!OPEN[t]){OPEN[t]=1;setTimeout(function(){flush(t)},0)}},true)}catch(e){}
 /* fallback: if the user never left the landing page, load the rest once in the background after 45s; if they did navigate, their own page opens fetch what they need */
 setTimeout(function(){try{if(Object.keys(OPEN).length)return}catch(e){}ALL=true;Object.keys(Q).slice().forEach(flush)},45000);
})();


var SBO={"Overview":1,"Sales Report":2,"Day-wise Report":3,"Center Wise":4,"TL Wise":5,"Agent Report":6,"Agent Wise":7,"Zero This Month":8,"Tenure Wise":9};function sbOrd(){/* removed: the curated nav order owns style.order; running two orderings made the sidebar jump */}
var pr0=render;render=function(){pr0();try{addX()}catch(e){}try{sbOrd()}catch(e){}};try{sbOrd()}catch(e){}
})();



(function(){
var oi=-1;SP.forEach(function(p,i){if(p[0]==="Overview")oi=i});if(oi<0)return;
var stl=document.createElement("style");stl.textContent="#ovts{grid-column:1/-1;min-width:0}#ovts .tsc h2{margin:0 0 12px;font-size:1rem}#ovts .uk{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}@media(max-width:700px){#ovts .uk{grid-template-columns:repeat(2,minmax(0,1fr))}}#ovts .k2{display:flex;flex-direction:column;gap:4px;background:#fff;border:1px solid #e3e8f2;border-top:3px solid #2f7d4f;border-radius:12px;padding:12px 14px;font:inherit;color:inherit;cursor:pointer;text-align:left}#ovts .k2 b{font-size:1.6rem}#ovts .k2 span{font-size:.85rem;color:#475569}#ovts .k2.tot{background:#eaf3ec}#ovts .k2:hover{box-shadow:0 8px 20px rgba(16,24,40,.12)}#ovts .note{margin:8px 0 0;font-size:.8rem;color:#64748b}#ovts .dr{margin-top:10px}#ovts .drow{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}#ovts .drow .drpBtn{flex:1;min-width:0;width:auto}#ovts .dbtn{font:inherit;padding:8px 14px;border-radius:99px;border:1px solid #d5ddec;background:#fff;cursor:pointer;color:#14213d;font-weight:600}#ovts .dbtn.on{background:#1f3864;border-color:#1f3864;color:#fff}#ovts .dchip{display:inline-block;margin:4px 8px 0 0;padding:6px 12px;border-radius:99px;border:1px solid #d5ddec;background:#fff;font-weight:600;font-size:.9rem;color:#14213d}#ovts .dchip b{color:#1f3864}";document.head.appendChild(stl);
if(!document.getElementById('drpCssOv')){var stO=document.createElement('style');stO.id='drpCssOv';stO.textContent='.drp{position:relative}.drpBtn{display:flex;align-items:center;gap:8px;width:100%;min-height:38px;box-sizing:border-box;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-weight:700;font-size:.88rem;cursor:pointer;text-align:left}.drpBtn.on{border:2px solid #1a73e8;background:#e8f0fe}.drpBtn span{flex:1;white-space:nowrap}.drpPop{position:fixed;z-index:99999;width:300px;background:#fff;color:#172033;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.28);padding:12px 14px;font-family:inherit}.drpHd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-weight:700;font-size:.95rem}.drpHd button{border:0;background:none;font-size:1.3rem;cursor:pointer;color:#172033;padding:2px 10px}.drpG{display:grid;grid-template-columns:repeat(7,1fr);row-gap:2px;text-align:center}.drpG i{font-style:normal;font-size:.72rem;color:#555;padding:4px 0}.drpG b{font-weight:600;font-size:.85rem;padding:8px 0;cursor:pointer;color:#172033;border-radius:0}.drpG b.dis{color:#b0b0b0;cursor:default}.drpG b.rng{background:#cfe0f5}.drpG b.end{background:#1a73e8;color:#fff;border-radius:50%}.drpG b.td{outline:1px solid #888;outline-offset:-2px;border-radius:50%}.drpFt{display:flex;justify-content:space-between;margin-top:8px;font-size:.8rem}.drpFt button{border:0;background:none;color:#1a73e8;font-weight:700;cursor:pointer}';document.head.appendChild(stO)}
var C={cfg:null,data:null,busy:false,t:0,ok:0,html:""};
function isoShift(td,n){var dt=new Date(+td.slice(0,4),+td.slice(5,7)-1,+td.slice(8)+n);return dt.getFullYear()+"-"+("0"+(dt.getMonth()+1)).slice(-2)+"-"+("0"+dt.getDate()).slice(-2)}
function epdL(s){var p=String(s||"").trim().replace(/^(\d{4})-(\d{1,2})-(\d{1,2}).*$/,"$3/$2/$1").split(/[\/.-]+/);if(p.length<3)return"";var mm=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(p[1].slice(0,3).toLowerCase())+1||(+p[1]>=1&&+p[1]<=12?+p[1]:0),dd=parseInt(p[0],10),y=parseInt(p[2],10);if(!mm||!dd||isNaN(y))return"";if(y<100)y+=2000;return y+"-"+("0"+mm).slice(-2)+"-"+("0"+dd).slice(-2)}
function npL(x){x=String(x||"").trim();if(!x)return"(no product)";var k=x.toLowerCase().replace(/\s+/g,"");if(k==="5*5"||k==="5in5")return"5in5";if(k==="combo")return"Combo";if(k==="mpo")return"MPO";return x}
function dayR(td){var a=C.day||td,b=C.dayTo||a;if(b<a){var t=a;a=b;b=t}return [a,b]}
function dayLab(rg,MN){var f=function(s){return s.slice(8)+" "+MN[+s.slice(5,7)-1]};return rg[0]===rg[1]?f(rg[0]):f(rg[0])+" - "+f(rg[1])}
function dfmt(s){return s.slice(8)+'/'+s.slice(5,7)+'/'+s.slice(0,4)}
function ovDayPop(centre,kind){if(centre==="*"){var fcv=$('fc')?$('fc').value:'';if(fcv)centre=fcv}var rg=dayR(String(C.data.nowIst||"").slice(0,10)),sel=rg[0],MN3=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],all=centre==="*",rows=[];
 dayData(C.data,String(C.data.nowIst||"").slice(0,10)).sources.forEach(function(s){if(s.error||(!all&&s.centre!==centre))return;(s.plist||[]).forEach(function(r){var ev=epdL(r[3]);if(ev<rg[0]||ev>rg[1])return;var paid=String(r[5]||"").toLowerCase()==="paid";if(kind==="paid"&&!paid)return;if(kind==="pend"&&paid)return;if(kind==="pint"&&(paid||!/^interested/i.test(String(r[5]||"").trim())))return;if(kind==="int"&&!/^(interested|paid)/i.test(String(r[5]||"").trim()))return;rows.push({c:s.centre,r:r,paid:paid})})});
 rows.sort(function(a,b){return String(a.r[0]).localeCompare(String(b.r[0]))});
 if(window.__tsCl)window.__tsCl();var old=document.getElementById("tspop");if(old)old.remove();
 var o=document.createElement("div");o.id="tspop";o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");
 o.style.cssText="position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px";
 var klab=kind==="paid"?"Paid (sales)":kind==="pend"?"Still pending":kind==="int"?"Interested":kind==="pint"?"Pending Interested":"Committed";
 var ttl=(all?"All centres":centre)+" \u00b7 "+klab+" \u00b7 "+dayLab(rg,MN3);
 var th='style="text-align:left;background:#1f3864;color:#fff;padding:9px 10px;position:sticky;top:0"',td='style="text-align:left;padding:8px 10px;border-bottom:1px solid #eef1f7"';
 var body=rows.length?'<table style="width:100%;border-collapse:collapse;font-size:.92rem"><thead><tr><th '+th+'>Sr</th>'+(all?'<th '+th+'>Centre</th>':'')+'<th '+th+'>Counselor</th><th '+th+'>Client Name</th><th '+th+'>Product</th><th '+th+'>TL</th><th '+th+'>Status</th></tr></thead><tbody>'+rows.map(function(q,i){var r=q.r;return'<tr><td '+td+'>'+(i+1)+'</td>'+(all?'<td '+td+'>'+esc(q.c)+'</td>':'')+'<td '+td+'>'+esc(r[0])+'</td><td '+td+'>'+esc(r[1])+'</td><td '+td+'>'+esc(npL(r[2]))+'</td><td '+td+'>'+esc(r[4])+'</td><td '+td+'>'+esc(r[5]||"")+'</td></tr>'}).join("")+'</tbody></table>':'<p style="padding:18px 4px;color:#475569;margin:0">None '+(kind==="paid"?"paid":kind==="int"?"interested":"committed")+(rg[0]===rg[1]?' for this date':' for this range')+(all?'':' in '+esc(centre))+'.</p>';
 o.innerHTML='<div style="background:#fff;color:#111;border-radius:14px;max-width:880px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35)"><div style="display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e3e8f2"><h2 style="margin:0;flex:1;font-size:1.1rem">'+esc(ttl)+' <span style="color:#2f7d4f">('+rows.length+')</span></h2><button type="button" id="tspx" aria-label="Close" style="font:inherit;font-size:1.3rem;line-height:1;border:0;background:#eef1f7;border-radius:8px;width:34px;height:34px;cursor:pointer">\u00d7</button></div><div style="overflow:auto;padding:0 18px 14px">'+body+'</div></div>';
 try{var tb=o.querySelector("tbody");if(tb&&rows.length>1){var dpC={},dpO=[];rows.forEach(function(q){var s=String(q.r[5]||"").trim()||"(blank)";if(!(s in dpC)){dpC[s]=0;dpO.push(s)}dpC[s]++}); var dpE=function(s){return/^paid/i.test(s)?"\uD83D\uDCB0":/^interest/i.test(s)?"\uD83D\uDE4B\u200D\u2642\uFE0F":/follow/i.test(s)?"\uD83D\uDD01":"\uD83D\uDCCC"}; var dpS=function(s){return/^paid/i.test(s)?"#15803d":/^interest/i.test(s)?"#be185d":/follow/i.test(s)?"#6d28d9":"#475569"}; var card=o.firstChild,sc=card.children[1],bar=document.createElement("div");bar.style.cssText="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 18px;border-bottom:1px solid #e3e8f2;background:#f8fafc"; bar.innerHTML='<label style="font-weight:700;color:#334155;display:flex;align-items:center;gap:6px">\uD83D\uDD0E Status <select id="dpSt" style="font:inherit;padding:5px 8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#111"><option value="">All ('+rows.length+')</option>'+dpO.map(function(s){return'<option value="'+esc(s)+'">'+esc(s)+' ('+dpC[s]+')</option>'}).join("")+'</select></label>'+dpO.map(function(s){return'<button type="button" class="dpSc" data-s="'+esc(s)+'" style="font:inherit;font-weight:700;cursor:pointer;border:1px solid '+dpS(s)+';color:'+dpS(s)+';background:#fff;border-radius:999px;padding:3px 11px">'+dpE(s)+' '+esc(s)+' <span style="background:'+dpS(s)+';color:#fff;border-radius:999px;padding:1px 8px;margin-left:3px">'+dpC[s]+'</span></button>'}).join(""); card.insertBefore(bar,sc); var ft=document.createElement("div");ft.style.cssText="padding:10px 18px;border-top:1px solid #e3e8f2;background:#f8fafc;font-weight:700;color:#334155;border-radius:0 0 14px 14px";card.appendChild(ft); var h2s=o.querySelector("h2 span"),dpSel=bar.querySelector("#dpSt"); var ap=function(){var v=dpSel.value,n=0;[].forEach.call(tb.rows,function(tr){var s=tr.lastElementChild.textContent.trim()||"(blank)",ok=!v||s===v;tr.style.display=ok?"":"none";if(ok){n++;tr.children[0].textContent=n}});if(h2s)h2s.textContent="("+n+")"; ft.innerHTML='\u2705 Showing <span style="color:#2f7d4f">'+n+'</span> of '+rows.length+(v?' \u00b7 '+esc(v):' \u00b7 all statuses')+'<div style="font-weight:600;color:#475569;margin-top:4px;font-size:.92em">Total '+rows.length+' = '+dpO.map(function(s){return esc(s)+' '+dpC[s]}).join(" + ")+'</div>'}; dpSel.onchange=ap;[].forEach.call(bar.querySelectorAll(".dpSc"),function(b){b.onclick=function(){dpSel.value=dpSel.value===b.getAttribute("data-s")?"":b.getAttribute("data-s");ap()}});ap()}}catch(e){} document.body.appendChild(o);var kd=function(e){if(e.key==="Escape")cl()},cl=function(){o.remove();document.removeEventListener("keydown",kd);if(window.__tsCl===cl)window.__tsCl=null};window.__tsCl=cl;document.addEventListener("keydown",kd);o.onclick=function(e){if(e.target===o)cl()};document.getElementById("tspx").onclick=cl}
function openDayCal(btn){var MNf=['January','February','March','April','May','June','July','August','September','October','November','December'];
 if(!document.getElementById('drpCssOv')){var st2=document.createElement('style');st2.id='drpCssOv';st2.textContent='.drp{position:relative}.drpBtn{display:flex;align-items:center;gap:8px;width:100%;min-height:38px;box-sizing:border-box;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-weight:700;font-size:.88rem;cursor:pointer;text-align:left}.drpBtn.on{border:2px solid #1a73e8;background:#e8f0fe}.drpBtn span{flex:1;white-space:nowrap}.drpPop{position:fixed;z-index:99999;width:300px;background:#fff;color:#172033;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.28);padding:12px 14px;font-family:inherit}.drpHd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-weight:700;font-size:.95rem}.drpHd button{border:0;background:none;font-size:1.3rem;cursor:pointer;color:#172033;padding:2px 10px}.drpG{display:grid;grid-template-columns:repeat(7,1fr);row-gap:2px;text-align:center}.drpG i{font-style:normal;font-size:.72rem;color:#555;padding:4px 0}.drpG b{font-weight:600;font-size:.85rem;padding:8px 0;cursor:pointer;color:#172033;border-radius:0}.drpG b.dis{color:#b0b0b0;cursor:default}.drpG b.rng{background:#cfe0f5}.drpG b.end{background:#1a73e8;color:#fff;border-radius:50%}.drpG b.td{outline:1px solid #888;outline-offset:-2px;border-radius:50%}.drpFt{display:flex;justify-content:space-between;margin-top:8px;font-size:.8rem}.drpFt button{border:0;background:none;color:#1a73e8;font-weight:700;cursor:pointer}';document.head.appendChild(st2)}
 var old=document.getElementById('ovcalpop');if(old){old.remove();document.removeEventListener('mousedown',out,true);return}
 var td0=String(C.data.nowIst||'').slice(0,10),rg0=dayR(td0),sel=rg0[0],pend=false,mon=String(C.data.month||td0.slice(0,7)),vm=new Date(+sel.slice(0,4),+sel.slice(5,7)-1,1);
 var pop=document.createElement('div');pop.className='drpPop';pop.id='ovcalpop';document.body.appendChild(pop);
 var r=btn.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-312))+'px';pop.style.top=Math.min(r.bottom+4,Math.max(8,window.innerHeight-370))+'px';
 function out(e){if(!pop.contains(e.target)&&!btn.contains(e.target)){pop.remove();document.removeEventListener('mousedown',out,true)}}
 document.addEventListener('mousedown',out,true);
 function draw(){var y=vm.getFullYear(),m=vm.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate();
  var h='<div class="drpHd"><button type="button" data-n="-1">‹</button><span>'+MNf[m]+' '+y+'</span><button type="button" data-n="1">›</button></div><div class="drpG">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(function(x){return'<i>'+x+'</i>'}).join('');
  for(var i=0;i<first;i++)h+='<b style="visibility:hidden"></b>';
  for(var dd=1;dd<=n;dd++){var iso=y+'-'+('0'+(m+1)).slice(-2)+'-'+('0'+dd).slice(-2);var q=dayR(td0),c='';if(iso>q[0]&&iso<q[1])c='rng';if(iso===q[0]||iso===q[1])c='end';if(iso===td0)c+=' td';var inm=iso.slice(0,7)===mon;if(!inm)c='dis';h+='<b class="'+c+'" '+(inm?'data-iso="'+iso+'"':'')+'>'+dd+'</b>'}
  h+='</div><div class="drpFt"><span>'+(pend?'Now pick the end date':'Pick a date, then an end date for a range')+'</span></div><div class="drpFt"><button type="button" data-pre="7">Last 7 days</button><button type="button" data-pre="m">This month</button><button type="button" data-pre="x">Close</button></div>';pop.innerHTML=h;
  pop.querySelectorAll('[data-n]').forEach(function(x){x.onclick=function(){vm=new Date(vm.getFullYear(),vm.getMonth()+ +x.getAttribute('data-n'),1);draw()}});
  pop.querySelectorAll('[data-pre]').forEach(function(x){x.onclick=function(){var k=x.getAttribute('data-pre');if(k==='x'){pop.remove();document.removeEventListener('mousedown',out,true);return}var nowI=td0,mo=mon+'-01';if(k==='7'){var a=isoShift(nowI,-6);C.day=a<mo?mo:a;C.dayTo=nowI}else{C.day=mo;C.dayTo=nowI}if(C.dayTo===C.day)C.dayTo=null;pop.remove();document.removeEventListener('mousedown',out,true);paint()}});pop.querySelectorAll('b[data-iso]').forEach(function(x){x.onclick=function(){var iso=x.getAttribute('data-iso');if(!pend){C.day=iso;C.dayTo=null;pend=true;paint();draw()}else{if(iso<C.day){C.dayTo=C.day;C.day=iso}else C.dayTo=iso;if(C.dayTo===C.day)C.dayTo=null;pop.remove();document.removeEventListener('mousedown',out,true);paint()}}})}
 draw()}
function pvM(d){var ms=((C.cfg&&C.cfg.sources)||[]).map(function(x){return x.month}).filter(function(m){return m<d.month}).sort();return ms.length?ms[ms.length-1]:""}
function dayNeed(d,td){var rg=dayR(td);return rg[0]<d.month+"-01"}
function ensurePv(d,td){try{if(!dayNeed(d,td))return;var pm=pvM(d);if(!pm||C.pvb)return;if(C.pv&&C.pv.month===pm&&Date.now()-C.pv.t<180000)return;if(C.pvf&&Date.now()-C.pvf<30000)return;var pc=C.cfg.sources.filter(function(x){return x.month===pm}),res=new Array(pc.length),left=pc.length;if(!left)return;C.pvb=true;var fin=function(){if(--left>0)return;C.pvb=false;if(res.some(function(r){return !r||r.err})){C.pvf=Date.now();return}var src=[];res.forEach(function(r){(r.sources||[]).forEach(function(s){src.push(s)})});C.pv={month:pm,sources:src,t:Date.now()};C.html="";paint()};pc.forEach(function(x,i){GSR().withSuccessHandler(function(r){res[i]=r;fin()}).withFailureHandler(function(){res[i]={err:1};fin()}).getProspectData({month:pm,centre:x.centre})})}catch(e){C.pvb=false}}
function dayData(d,td){if(!dayNeed(d,td))return d;var pv=C.pv&&C.pv.month<d.month?C.pv:null,M=d.month+"-01";if(!pv)return {month:d.month,nowIst:d.nowIst,sources:d.sources,loadingPrev:true};var by={},out={month:d.month,nowIst:d.nowIst,prevMonth:pv.month,sources:[]};
 d.sources.forEach(function(s){if(s.error){out.sources.push(s);return}var o={centre:s.centre,prospects:(s.prospects||[]).filter(function(r){return r[4]>=M}),plist:(s.plist||[]).filter(function(r){return epdL(r[3])>=M})};by[s.centre]=o;out.sources.push(o)});
 pv.sources.forEach(function(s){if(s.error)return;var o=by[s.centre];if(!o){o={centre:s.centre,prospects:[],plist:[]};by[s.centre]=o;out.sources.push(o)}o.prospects=o.prospects.concat((s.prospects||[]).filter(function(r){return r[4]&&r[4]<M}));o.plist=o.plist.concat((s.plist||[]).filter(function(r){var e=epdL(r[3]);return e&&e<M}))});return out}
function dayHtml(d,td){ensurePv(d,td);d=dayData(d,td);var rg=dayR(td),sel=rg[0],one=rg[0]===rg[1],f=$('fc')?$('fc').value:'',MN2=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],lab=dayLab(rg,MN2),com=0,paid=0,intT=0,perC=[],bad=[];
 d.sources.forEach(function(s){if(f&&s.centre!==f)return;if(s.error){bad.push(s.centre||"?");return}var c=0,p=0,it=0;(s.prospects||[]).forEach(function(r){if(r[4]<rg[0]||r[4]>rg[1])return;var n=r[6]||0;c+=n;if(String(r[3]||"").toLowerCase()==="paid")p+=n;if(/^(interested|paid)/i.test(String(r[3]||"").trim()))it+=n});com+=c;paid+=p;intT+=it;perC.push([s.centre,c,p,it])});
 var yd=isoShift(td,-1);
 return '<div class="cd tsc dr"><h2>Day report \u00B7 '+lab+(one&&sel===td?' (today)':'')+(f?' \u00B7 '+esc(f):'')+'</h2><div class="drow"><button type="button" class="drpBtn on" data-cal="1" aria-label="Pick a date"><span>'+dfmt(rg[0])+(one?'':' &ndash; '+dfmt(rg[1]))+'</span><b>\u25BE</b></button><button type="button" class="dbtn'+(one&&sel===td?' on':'')+'" data-day="today">Today</button><button type="button" class="dbtn'+(one&&sel===yd?' on':'')+'" data-day="y">Yesterday</button></div>'
  +'<div class="uk"><div class="k2" data-dpop="com" style="cursor:pointer"><b>'+com+'</b><span>\uD83C\uDFAF Committed</span></div><div class="k2" data-dpop="int" style="cursor:pointer;background:linear-gradient(135deg,rgba(245,158,11,.14),rgba(236,72,153,.14),rgba(139,92,246,.14));border-top-color:#ec4899"><b>'+intT+'</b><span>\uD83D\uDE4B\u200D\u2642\uFE0F Interested</span></div><div class="k2" data-dpop="paid" style="cursor:pointer"><b>'+paid+'</b><span>\uD83D\uDCB0 Paid (sales)</span></div><div class="k2" data-dpop="pint" style="cursor:pointer;background:linear-gradient(135deg,rgba(245,158,11,.14),rgba(236,72,153,.14),rgba(139,92,246,.14));border-top-color:#ec4899"><b>'+(intT-paid)+'</b><span>\u23F3 \uD83D\uDE4B\u200D\u2642\uFE0F Pending Interested</span></div><div class="k2" data-dpop="pend" style="cursor:pointer"><b>'+(com-paid)+'</b><span>\u23F3 Still pending</span></div></div>'
  +(perC.length?'<div>'+perC.map(function(x){return'<span class="dchip" data-dpopc="'+esc(x[0])+'" style="cursor:pointer">'+'\uD83C\uDFE2 '+esc(x[0])+' <b style="margin-left:4px">\uD83D\uDCB0 '+x[2]+'/'+x[1]+'</b><i class="dint" style="font-style:normal;margin-left:10px;display:inline-flex;align-items:center;gap:6px;padding:3px 5px 3px 11px;border-radius:999px;background:linear-gradient(135deg,#f59e0b,#ec4899 55%,#8b5cf6);color:#fff;font-weight:700;font-size:.92em;box-shadow:0 2px 8px rgba(236,72,153,.35)">\uD83D\uDE4B\u200D\u2642\uFE0F Interested<b style="background:#fff;color:#be185d;border-radius:999px;padding:1px 9px;font-size:1em">'+x[3]+'</b><span style="opacity:.75">\u2022</span><span style="margin-right:4px">\uD83D\uDCB0 Paid <b style="background:#fff;color:#15803d;border-radius:999px;padding:1px 9px;font-size:1em;margin-left:2px">'+x[2]+'</b></span></i></span>'}).join("")+'</div>':'')
  +(bad.length?'<p class="note"><b>Incomplete: '+esc(bad.join(", "))+' not loaded.</b> Counts cover loaded centres only.</p>':'')
  +'<p class="note">Committed = prospects with '+(one?'this':'an')+' Expected Payment Date'+(one?'':' in this range')+' ('+MN2[+d.month.slice(5)-1]+' '+d.month.slice(0,4)+(d.prevMonth?' + earlier dates from '+MN2[+d.prevMonth.slice(5)-1]+' '+d.prevMonth.slice(0,4):'')+(d.loadingPrev?' (loading earlier month...)':'')+', '+(f?esc(f):'all centres')+', inactive included). Paid = those marked Paid. Chips show paid / committed per centre, then Interested (Lead Status Interested or Paid) and how many of them are Paid.</p></div>'}
function skelHtml(td){var MNM=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],lab=td.slice(8)+" "+MNM[+td.slice(5,7)-1],cs=["Malad","Navi Mumbai","Pune","Thane"];
 return '<div class="cd tsc dr"><h2>Today\'s sales by centre &middot; '+esc(lab)+'</h2><div class="uk" style="margin-bottom:6px">'+cs.map(function(c){return'<div class="k2"><b><span class="hubsk tall"></span></b><span>\ud83c\udfe2 '+esc(c)+'</span></div>'}).join("")+'<div class="k2 tot"><b><span class="hubsk tall"></span></b><span>\ud83d\udcb0 Total sales today</span></div></div><p class="note"><span class="hubsk w70"></span></p></div>'
 +'<div class="cd drp"><h2>Day report &middot; '+esc(lab)+' (today)</h2><div class="uk">'+["Committed","Interested","Paid (sales)","Pending interested","Still pending"].map(function(c){return'<div class="k2"><b><span class="hubsk tall"></span></b><span>'+esc(c)+'</span></div>'}).join("")+'</div><p class="note"><span class="hubsk w70"></span></p></div>'}
function paint(){try{var _sig=(function(){try{var d=C&&C.data;if(!d)return "";var o=[];(d.sources||[]).forEach(function(x){o.push([x.centre,x.committed&&x.committed.total&&x.committed.total.committed,x.dc&&x.dc.total,x.prospects?x.prospects.length:0].join(":"))});return o.join("|")}catch(e){return ""}})();if(_sig&&_sig===window.__prosSig&&window.__prosPainted){return}if(_sig){window.__prosSig=_sig;window.__prosPainted=1}}catch(e){}var g=document.querySelector("#s"+oi+" .g");if(!g)return;var h=document.getElementById("ovts");
 if(C.cfg===false||!window.__tscHtml){if(h)h.remove();C.html="";return}
 var tdN=new Date(Date.now()+19800000).toISOString().slice(0,10);
 if(!C.data||(C.ok&&Date.now()-C.ok>180000)||tdN!==String((C.data&&C.data.nowIst)||"").slice(0,10)){
  /* Build 145: the two blocks sit at the top of Overview from the first paint. Until the
     prospect reads land they show "\u2026", never a 0, a dash or a smaller total. */
  if(!h){h=document.createElement("div");h.id="ovts";g.insertBefore(h,g.firstChild)}
  var sk=skelHtml(tdN);if(C.html!==sk){h.innerHTML=sk;C.html=sk}
  return}
 if(!h){h=document.createElement("div");h.id="ovts";g.insertBefore(h,g.firstChild)}
 if(!h.onclick)h.onclick=function(e){var b=e.target.closest&&e.target.closest("[data-tc]");if(b){window.tsPop(b.getAttribute("data-tc"),"o");return}var dp=e.target.closest&&e.target.closest("[data-dpop],[data-dpopc]");if(dp&&C.data){ovDayPop(dp.getAttribute("data-dpopc")||"*",dp.getAttribute("data-dpop")||"com");return}var y=e.target.closest&&e.target.closest("[data-day]");if(y&&C.data){var td2=String(C.data.nowIst||"").slice(0,10);C.day=y.getAttribute("data-day")==="today"?null:isoShift(td2,-1);C.dayTo=null;paint()}var cal=e.target.closest&&e.target.closest("[data-cal]");if(cal&&C.data){openDayCal(cal)}}
 var d=C.data,td=(d.nowIst||"").slice(0,10);if(C.mm!==d.month){C.mm=d.month;C.day=null;C.dayTo=null}
 var nh=window.__tscHtml(d,td,"o"),cb=tscCombo(d,td)||"",dh=dayHtml(d,td);
 if(h.innerHTML&&C.html===nh+"\u0001"+cb+"\u0001"+dh)return;
 h.innerHTML=nh+dh;var uk=h.querySelector(".uk");if(cb&&uk)uk.insertAdjacentHTML("beforeend",cb);C.html=nh+"\u0001"+cb+"\u0001"+dh}
function tscCombo(d,td){try{
 var LAd=window.__laDays&&window.__laDays();if(!window.__tscCount||!D||MS.length!==1)return"";
 var cf=$("fc").value;if($("ft").value||$("fn").value)return"";
 if(window.__laErr&&window.__laErr())return"";
 if(new Date(Date.now()+19800000).toISOString().slice(0,10)!==td)return"";
 var p=mm(K),mk=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][p[1]]+"-"+p[0];if(p[0]!==+td.slice(0,4)||p[1]!==+td.slice(5,7)-1)return"";
 var all=(LAd&&LAd[mk])||[],cut=+td.slice(8)-1,mx=0,base=0,sc={};
 all.forEach(function(r){if(cf&&r[1]!==cf)return;if(r[0]>mx)mx=r[0];sc[r[1]]=1});
 /* build 142: 'recorded through yesterday' comes from the Sales Report ledger only.
    The lead-activity day series (LAd) can sit on a stale cached aggregate - it showed 198
    while the ledger had 206. Ledger first, LAd only if the ledger is not loaded. */
 try{if(window.__lgScope){var _lg=window.__lgScope(mk);if(_lg!=null)base=_lg}}catch(e){}
 if(!base){all.forEach(function(r){if(cf&&r[1]!==cf)return;if(r[0]<=cut)base+=r[2]})}
 var c=window.__tscCount(d,td,cf||"");if(!c)return"";
 for(var k in sc)if(c.cs.indexOf(k)<0)return"";
 var tot=base+c.n;
 return'<div class="k2 tot" style="grid-column:1/-1;cursor:default"><span>\ud83d\udcca Total sales \u00B7 '+esc(mk)+(cf?' \u00B7 '+esc(cf):'')+' incl. today</span><b>'+tot+'</b><span>Recorded Sales Report through yesterday ('+base+') + today\'s Prospect Paid ('+c.n+'). All agents, inactive included.</span></div>'}catch(e){return""}}
function pull(){if(C.busy)return;C.busy=true;
 /* b208: the config read answers "no saved copy" and cost ~0.5 s before the real read
    even started. Start the prospect read now, in parallel, and use it if the config
    call fails or if its centre list matches the default four. */
 var _mon0=new Date(Date.now()+19800000).toISOString().slice(0,7),_DEFC=["Malad","Navi Mumbai","Pune","Thane"],_pre=null,_preErr=false,_preW=[];
 var _preDone=function(){_preW.forEach(function(f){try{f()}catch(e){}});_preW=[]};
 try{GSR().withSuccessHandler(function(r){_pre=r;_preDone()}).withFailureHandler(function(){_preErr=true;_preDone()}).getProspectAll({month:_mon0,centres:_DEFC})}catch(e){_preErr=true}
 var _preThen=function(cb){if(_pre||_preErr)return cb();_preW.push(cb)};
 GSR().withSuccessHandler(function(c){if(!c||!c.allowed){C.busy=false;C.cfg=false;window.__prosData=C.data=null;paint();return}C.cfg=c;
  var cs=c.sources||[],mon=cs.length?cs[cs.length-1].month:"",pc=cs.filter(function(x){return x.month===mon}),res=new Array(pc.length),left=pc.length;
  if(!pc.length){C.busy=false;C.t=Date.now();return}
  var asm=function(){var ok=res.filter(function(r){return r&&!r.err});
   var b=ok[0]||{month:mon,nowIst:(C.data&&C.data.nowIst)||new Date(Date.now()+19800000).toISOString().replace("T"," ").slice(0,19)},d={month:b.month,nowIst:b.nowIst,sources:[]},miss=[];
   pc.forEach(function(x,i){var r=res[i];if(r&&!r.err)(r.sources||[]).forEach(function(s){d.sources.push(s)});else miss.push(i)});
   return {d:d,miss:miss}};
  var fin=function(){if(--left>0)return;C.busy=false;
   var a=asm();
   if(a.miss.length){
    /* Build 145: one sequential retry for the centres that did not answer. A partial
       answer is never painted - the tiles would show a smaller number than the Google
       Hub for the same day, which is exactly the mismatch Vikas calls out. */
    var m=a.miss.slice(),mi=0;
    var next=function(){
     if(mi>=m.length){var a2=asm();if(a2.miss.length){C.t=Date.now();paint();return}window.__prosData=C.data=a2.d;C.t=Date.now();C.ok=C.t;paint();return}
     var idx=m[mi++];
     GSR().withSuccessHandler(function(d){res[idx]=d;next()}).withFailureHandler(function(){res[idx]={err:1};next()}).getProspectData({month:mon,centre:pc[idx].centre})};
    next();return}
   window.__prosData=C.data=a.d;C.t=Date.now();C.ok=C.t;paint()};
  var legacy=function(){pc.forEach(function(x,i){GSR().withSuccessHandler(function(d){res[i]=d;fin()}).withFailureHandler(function(e){res[i]={err:1};fin()}).getProspectData({month:mon,centre:x.centre})})};
  /* Build 121: one call for every centre. The four separate reads took ~45 s on a cold
     load (they serialise behind the worker's refresh lock); getProspectAll answers from
     the same per-centre copies in ~1.3 s. Anything less than a complete answer falls
     back to the per-centre path. */
  try{
   GSR().withSuccessHandler(function(r){
    if(r&&r.sources&&r.sources.length&&(!r.incomplete||!r.incomplete.length)){C.busy=false;window.__prosData=C.data={month:r.month||mon,nowIst:r.nowIst||(C.data&&C.data.nowIst)||"",sources:r.sources};C.t=Date.now();C.ok=C.t;paint();return}
    legacy()
   }).withFailureHandler(function(){legacy()}).getProspectAll({month:mon,centres:pc.map(function(x){return x.centre})})
  }catch(e){legacy()}
 }).withFailureHandler(function(){C.busy=false;C.t=Date.now();if(C.data)return paint();/* build 208: the config call is dead upstream; use the parallel prospect read we already started instead of paying a second round trip. */_preThen(function(){var mon=_mon0;if(_pre&&_pre.sources&&_pre.sources.length){C.cfg=C.cfg||{};window.__prosData=C.data={month:_pre.month||mon,nowIst:_pre.nowIst||"",sources:_pre.sources};C.t=Date.now();C.ok=C.t;paint();return}try{GSR().withSuccessHandler(function(r){if(r&&r.sources&&r.sources.length){C.cfg=C.cfg||{};window.__prosData=C.data={month:r.month||mon,nowIst:r.nowIst||"",sources:r.sources};C.t=Date.now();C.ok=C.t;paint();return}paint()}).withFailureHandler(function(){paint()}).getProspectAll({month:mon,centres:_DEFC})}catch(e){paint()}})}).getProspectConfig()}
var prev=SP[oi][1];
window.__tscRepaint=function(){try{paint()}catch(e){}};
SP[oi][1]=function(){prev();try{paint();if(C.cfg!==false&&Date.now()-C.t>60000)pull()}catch(e){}};
function auto(){try{if(cur!==oi||document.hidden||C.cfg===false)return;
  /* build 311 (31 Dec 18:12): Vikas had to press Refresh - the page had no timer at all (build 133
     removed it). It now asks the worker every 5 s while the Prospect tab is on screen. The worker
     rebuilds one centre per ask, so the sheet edit shows up within about 20 s at 4-5 reads a
     minute, well inside Google's limit. paint() skips the DOM when nothing changed, so no blink. */
  if(!C.busy&&(Date.now()-C.t>=5000))pull();
  else paint();
}catch(e){}}
try{setInterval(auto,5000)}catch(e){}
})();

})();

/* Grand Total rows */
(function(){
var st=document.createElement("style");st.textContent="tr.gtr td{font-weight:800;border-top:2px solid var(--line,#ccc);background:color-mix(in srgb,var(--mute,#888) 10%,transparent)}tr.gtr td.l{text-align:left}";document.head.appendChild(st);
var SKIP=/avg|average|conv|%|rate|ratio|share|per |tenure|target|achiev|rank|3m|percent|code|\bid\b|phone|mobile|emp/i,BLANK=/^(n\/a|missing|-|\u2013|)$/i,INT=/^-?\d{1,3}(,\d{2,3})*(\.\d+)?$|^-?\d+(\.\d+)?$/;
function proc(t){if(t.hasAttribute("data-nogt"))return;
 var hs=t.tHead&&t.tHead.rows.length?t.tHead.rows[t.tHead.rows.length-1]:null;if(!hs||!t.tBodies.length)return;
 var n=hs.cells.length;if(n<2)return;
 var rows=[].filter.call(t.tBodies[0].rows,function(r){return r.cells.length===n&&!r.classList.contains("gtr")&&!r.classList.contains("tot")&&r.style.display!=="none"});
 if(rows.length<2){var o0=t.querySelector("tr.gtr");if(o0)o0.remove();return}
 if(/grand total/i.test(rows[rows.length-1].cells[0].textContent))return;
 var sums=[],ok=[];
 for(var c=1;c<n;c++){var h=hs.cells[c].textContent,s=0,any=false,good=!SKIP.test(h);
  if(good)for(var i=0;i<rows.length;i++){var x=rows[i].cells[c].textContent.trim();if(BLANK.test(x))continue;if(!INT.test(x)){good=false;break}s+=parseFloat(x.replace(/,/g,""));any=true}
  ok.push(good&&any);sums.push(s)}
 if(!ok.some(Boolean)){var o1=t.querySelector("tr.gtr");if(o1)o1.remove();return}
 var html='<td class="l">Grand Total</td>'+ok.map(function(g,i){return'<td>'+(g?(Math.round(sums[i]*100)/100).toLocaleString("en-IN"):"")+'</td>'}).join("");
 var tr=t.querySelector("tr.gtr");
 if(!tr){tr=document.createElement("tr");tr.className="gtr";t.tBodies[0].appendChild(tr)}
 if(tr.innerHTML!==html)tr.innerHTML=html;
}
var busy=false,tm=0;
function run(){if(busy)return;busy=true;try{[].forEach.call(document.querySelectorAll("table"),function(t){try{proc(t)}catch(e){}})}finally{setTimeout(function(){busy=false},0)}}
var mo=new MutationObserver(function(ms){if(busy)return;clearTimeout(tm);tm=setTimeout(run,150)});
mo.observe(document.body,{childList:true,subtree:true,characterData:true});
setTimeout(run,500);
})();


/* Prospect page: owner-only until viewer scope is approved. Aggregates only; no client name/email/phone is ever sent to the browser. */
(function(){
var gsr=(typeof GSR==='function'?GSR():null); if(!gsr)return;
var $=function(i){return document.getElementById(i)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var N=function(n){return new Intl.NumberFormat("en-IN",{maximumFractionDigits:1}).format(n||0)};
var MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var st={hr:false,cf:{q:'',tm:'all',z:false},pf:{q:'',tl:'all',pr:'all',st:'all'},tc:'',zk:false,zf:'all',sub:0,cfg:null,data:null,month:"",centre:"",timer:0,busy:false,on:false,cfgOpen:false,ch:{},msg:""};
var css=document.createElement("style");
css.textContent='#pros{display:none}body.prosOn #pros{display:block}body.prosOn .mn>:not(#pros){display:none!important}body.prosOn #tabs button.on:not(#prosBtn){background:transparent!important;box-shadow:none!important}body.prosOn #tabs button#prosBtn{background:#ffffff26!important;box-shadow:inset 3px 0 #fff!important;color:#fff!important}'
+'#pros .ph{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:14px}#pros .ph h2{margin:0;flex:1 1 150px;font-size:1.25rem}#pros .ph div.f{flex:0 1 140px}#pros .g{margin-top:12px}#pros .kps{margin-bottom:12px;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}@media(min-width:1400px){#pros .kps{grid-template-columns:repeat(6,minmax(0,1fr))}}@media(max-width:560px){#pros .kps{grid-template-columns:repeat(2,minmax(0,1fr))}}'
+'#pros .today{border:2px solid var(--g);background:color-mix(in srgb,var(--g) 12%,var(--card))}#pros .today.zero{border:1px solid var(--line);background:var(--card)}'
+'#pros .chip{display:inline-flex;align-items:center;gap:8px;margin:4px 8px 4px 0;padding:7px 12px;border-radius:99px;background:color-mix(in srgb,var(--g) 22%,transparent);border:1px solid var(--g);font-weight:600}#pros .chip b{font-size:1.05rem;color:var(--g)}'
+'#pros table{font-size:.78rem}#pros th,#pros td{padding:7px 6px}#pros .ch{height:260px}#pros .wrap{max-height:430px}#pros td.l,#pros th.l{text-align:left}#pros td.hl{color:var(--g);font-weight:800}#pros tr.hlr td:first-child{box-shadow:inset 4px 0 var(--g)}'
+'body.prosOn main{max-width:none!important;width:100%!important;margin:0!important;box-sizing:border-box}body.prosOn .app{max-width:none!important;margin-left:0!important;margin-right:0!important}#pros .gw{max-height:600px}#pros .gt{border-collapse:separate;border-spacing:0}#pros .gt th{position:sticky;top:0;z-index:3;white-space:normal;line-height:1.15;vertical-align:bottom;min-width:78px}#pros .gt th.gh2{text-align:center;background:#4f46e5;white-space:nowrap}#pros .gt td{white-space:nowrap}#pros .gt td:nth-child(1),#pros .gt th:nth-child(1){position:sticky;left:0;min-width:110px;max-width:110px}#pros .gt td:nth-child(2),#pros .gt th:nth-child(2){position:sticky;left:110px;min-width:44px;max-width:44px}#pros .gt td:nth-child(3),#pros .gt th:nth-child(3){position:sticky;left:154px;min-width:150px;max-width:150px;box-shadow:2px 0 0 rgba(0,0,0,.12)}#pros .gt td:nth-child(-n+3){z-index:2;background:var(--card)}#pros .gt th:nth-child(-n+3){z-index:5}#pros .gt tr.gtot td{background:#bbf7d0;color:#052e16;font-weight:700}#pros .gt tr.glead td{font-weight:700}#pros .gt td.l,#pros .gt th.l{text-align:left}#pros .warn{color:#ffb86b;font-size:.82rem;margin:6px 0}#pros .bad{color:#ff9d8f}#pros input[type=text]{min-height:40px}#pros .row2{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}#pros .row2 div{flex:1 1 180px}'
+'#pros button.tcb{font:inherit;color:inherit;cursor:pointer;text-align:left}#pros button.tcb.on{outline:2px solid #1f3864}#pros button.chip.on{background:#1f3864;color:#fff;border-color:#1f3864}#pros button.chip.on b{color:#fff}#pros button.chip{font:inherit;color:inherit;cursor:pointer}#pros .pn2 .p{max-height:210px;overflow-y:auto}#pros .gn td:nth-child(n){position:static;min-width:0;max-width:none;box-shadow:none;background:transparent}#pros .gn th:nth-child(n){position:sticky;left:auto;min-width:0;max-width:none;box-shadow:none;z-index:3}#pros .gn td{padding:7px 10px}#pros .sub{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px}#pros .sub button{border:1px solid var(--line);background:var(--card);color:inherit;padding:8px 14px;border-radius:8px;cursor:pointer;font:inherit}#pros .sub button.on{background:#1f3864;color:#fff;border-color:#1f3864}#pros .uk{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}#pros .uk .k2{background:var(--card);border:1px solid var(--line);border-top:3px solid #2f5fc4;border-radius:10px;padding:12px}#pros .uk .k2.red{border-top-color:#d93025}#pros .uk .k2 b{display:block;font-size:1.4rem}#pros .uk .k2 span{opacity:.7;font-size:.78rem}#pros .pn2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:14px}#pros .pn2 .p{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px}#pros .pn2 h3{margin:0 0 8px;font-size:.95rem}#pros .lb2{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:.85rem}#pros .lb2 small{display:block;opacity:.65}#pros .pill{padding:2px 8px;border-radius:99px;font-size:.75rem;white-space:nowrap;background:#c6e0b4;color:#2d5a1b}#pros .pill.paid{background:#0b6b4a;color:#fff}#pros .gt td.cg,#pros td.cg{background:#c6e0b4;color:#10300a}#pros .gt td.ca,#pros td.ca{background:#fde9b0;color:#3a2a00}#pros .gt td.lo,#pros td.lo{color:#d93025;font-weight:700}#pros .pb{height:8px;border-radius:6px;background:rgba(128,128,128,.25);min-width:90px}#pros .pb i{display:block;height:8px;border-radius:6px}';
css.textContent+='#pros button.tcb.hot{background:linear-gradient(135deg,#fff3e0,#ffc78a)!important;border:2px solid #f97316!important;box-shadow:0 4px 14px rgba(249,115,22,.35)}#pros button.tcb.hot b{color:#9a3412!important}#pros button.tcb.hot span{color:#7c2d12!important;font-weight:700}#pros button.tcb.hot.on{background:linear-gradient(135deg,#f97316,#dc2626)!important;border-color:#b91c1c!important}#pros button.tcb.hot.on b,#pros button.tcb.hot.on span{color:#fff!important}';
css.textContent+='#pros .cd{background:#fff!important;border:1px solid #e3e8f2!important;border-radius:14px!important;box-shadow:0 1px 2px rgba(16,24,40,.05),0 10px 28px rgba(16,24,40,.05)!important;padding:18px 20px!important}#pros .cd::before,#pros .cd::after{display:none!important}#pros .cd h2{font-size:.98rem!important;font-weight:700;letter-spacing:.2px;color:#1b2a4a;margin:0 0 12px!important}#pros .sec{margin:6px 2px 8px;font-size:.72rem;font-weight:700;letter-spacing:.9px;text-transform:uppercase;color:#6b7893}#pros .uk{gap:14px!important}#pros .uk .k2{border:1px solid #e3e8f2!important;border-top:3px solid #1f3864!important;border-radius:12px!important;padding:16px 18px!important;box-shadow:0 1px 2px rgba(16,24,40,.04);background:#fff!important}#pros .uk .k2 b{font-size:1.85rem!important;line-height:1.1;color:#14213d;font-variant-numeric:tabular-nums}#pros .uk .k2 span{display:block;margin-top:6px;font-size:.7rem!important;font-weight:600;letter-spacing:.7px;text-transform:uppercase;opacity:.65!important}#pros .uk .k2.red{border-top-color:#d93025!important}#pros .chip{background:#fff!important;border:1px solid #d5ddec!important;color:#1b2a4a;padding:8px 14px!important;box-shadow:0 1px 2px rgba(16,24,40,.04)}#pros .chip b{color:#1f3864!important}#pros button.chip.on{background:#1f3864!important;border-color:#1f3864!important;color:#fff!important}#pros button.chip.on b{color:#fff!important}#pros .tsc .uk{grid-template-columns:repeat(auto-fit,minmax(190px,1fr))!important}#pros .k2.tot{background:#eaf3ec!important;border-top-color:#2f7d4f!important}#pros button.tcb{transition:transform .12s,box-shadow .12s,background .12s;border-top:3px solid #2f7d4f!important}#pros button.tcb:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(16,24,40,.12)!important}#pros button.tcb.on{background:#1f3864!important;outline:none!important;border-color:#1f3864!important}#pros button.tcb.on b,#pros button.tcb.on span{color:#fff!important;opacity:1!important}#pros button.tcb b{font-size:2.3rem!important}#pros .today{border-left:5px solid #e0a526!important;background:#fff!important}#pros .today.zero{border-left-color:#d5ddec!important}#pros .tsc{border-left:5px solid #2f7d4f!important}#pros .note{margin:10px 2px 0;font-size:.74rem;color:#6b7893}#pros .gt th,#pros .gn th{background:#1f3864!important;color:#fff!important;font-size:.68rem;letter-spacing:.6px;text-transform:uppercase}#pros thead th{background:#1f3864!important;color:#fff!important}#pros .gt th.gh2{background:#2b4c85!important}#pros .gn tbody tr:nth-child(even) td{background:#f6f8fc}#pros .gn tbody tr:hover td{background:#eaf0fb}#pros .gn td{border-bottom:1px solid #edf0f7}#pros .sub button{border-radius:99px!important;padding:9px 18px!important;font-weight:600;box-shadow:0 1px 2px rgba(16,24,40,.05)}#pros .ph h2{font-size:1.5rem!important;color:#14213d}#pros input[type=text],#pros select{border:1px solid #d5ddec!important;border-radius:10px!important;background:#fff!important}';
css.textContent+='#pros button.zk{border-top:3px solid #d93025!important}#pros button.zk small{display:block;margin-top:4px;font-size:.85rem;opacity:.8}#pros button.zk.on small,#pros button.zk.on b{color:#fff}#pros .uk .k2 span,#pros .uk .k2 small{font-size:.95rem!important;font-weight:600!important;text-transform:none!important;letter-spacing:0!important;opacity:1!important;color:#1b2a4a!important;line-height:1.3}#pros .uk .k2 b{font-size:2rem!important}#pros button.tcb.on span,#pros button.tcb.on small{color:#fff!important}#pros button.tcb span{font-size:1.1rem!important;font-weight:700!important}#pros .sec{font-size:.9rem!important;letter-spacing:0!important;text-transform:none!important;color:#1b2a4a!important;font-weight:700}#pros .note{font-size:.88rem!important;color:#33415c!important;line-height:1.4}#pros .cd h2{font-size:1.15rem!important}#pros table{font-size:.9rem!important}#pros .gt th,#pros .gn th,#pros thead th{font-size:.82rem!important;letter-spacing:0!important;text-transform:none!important;font-weight:700!important}#pros .chip{font-size:.95rem!important;color:#14213d!important;font-weight:600}#pros .chip small{font-size:.8rem!important}#pros .lb2,#pros .lb2 small{font-size:.92rem!important}#pros .lb2 small{color:#33415c!important;opacity:1!important}#pros .pn2 h3{font-size:1.05rem!important}#pros .sub button{font-size:.95rem!important;color:#14213d}#pros .sub button.on{color:#fff}#pros .ph div.f label{font-size:.85rem!important;font-weight:600;color:#1b2a4a!important}#pros select,#pros input[type=text]{font-size:.95rem!important}';
css.textContent+='.lb3{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #edf0f7}#pros .lb3 .rk{width:28px;text-align:center;font-size:1.15rem;font-weight:700;color:#33415c}#pros .lb3 div{flex:1;min-width:0}#pros .lb3 b{display:block;font-size:1rem;color:#14213d}#pros .lb3 small{display:block;font-size:.85rem;color:#33415c}#pros .lb3 em{font-style:normal;font-size:1.3rem;font-weight:800;color:#14213d}#pros .lb3 em small{display:inline;font-size:.85rem;font-weight:600;color:#33415c}#pros .tb{margin:0 0 14px}#pros .tbh{display:flex;justify-content:space-between;gap:8px;font-size:.95rem;margin-bottom:6px}#pros .tbh b{color:#14213d}#pros .tbh small{font-size:.8rem;color:#33415c;font-weight:600}#pros .tbh span{color:#33415c;font-weight:600}#pros .bar{height:10px;background:#e3e8f2;border-radius:99px;overflow:hidden}#pros .bar i{display:block;height:100%;background:linear-gradient(90deg,#3b5bc4,#8b5cf6);border-radius:99px}#pros .pn2 .p{max-height:300px!important}';
css.textContent+='#pros .gt th.gh2.sp,#pros .gt th.sp{background:#5b3fa6!important;color:#fff!important}#pros .gt td.sp{background:#f1ebfb!important}#pros .gt tr.gtot td.sp{background:#bbf7d0!important}#pros .gt tr.glead td{background:#e8f0fb!important;color:#1f5fbf!important;font-weight:700}#pros .inx{border-left:5px solid #c0392b!important}#pros .gt td.lo{color:#d93025!important;font-weight:700}';
css.textContent+='body.mccEst{background:#f7f4ee}body.mccEst #mcc{--card:#ffffff;--line:#e6dfd2;--ink:#17181a;--mute:#6d6659;--th:#f4efe5;--inp:#fffdf9;--p1:#0f5f52;--p2:#0f5f52;--p3:#b98a2f;--p4:#0f5f52;--p5:#7a5c3e;--p6:#b3402c;--p7:#0f5f52;--p8:#b98a2f;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}body.mccEst #mcc .mbx,body.mccEst #mcc .mfbar,body.mccEst #mcc .mtw{background:#fff;border:1px solid #e6dfd2;border-radius:18px;box-shadow:0 1px 2px rgba(23,24,26,.04)}body.mccEst #mcc .mbx{padding:26px 28px}body.mccEst #mcc .mhd h2{font-family:Georgia,"Times New Roman",serif;font-weight:600;font-size:2rem;letter-spacing:-.01em;margin-bottom:4px}body.mccEst #mcc h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;font-size:1.15rem}body.mccEst #mcc .mk b{font-size:2.1rem;font-weight:600;letter-spacing:-.02em}body.mccEst #mcc .mk{background:#fbf8f1;border:1px solid #ece5d8;border-radius:14px}body.mccEst #mcc .mnote{color:#6d6659;line-height:1.55}body.mccEst #mcc table{font-size:.83rem}body.mccEst #mcc th{background:#f4efe5;letter-spacing:.06em;border-bottom:1px solid #ddd4c4}body.mccEst #mcc td{border-bottom:1px solid #efe9dd}body.mccEst #mcc .mins{background:#fbf8f1;border:1px solid #ece5d8;border-left:3px solid #0f5f52;border-radius:12px}';
document.head.appendChild(css);
var host=document.querySelector(".mn"),root=document.createElement("div");root.id="pros";host.appendChild(root);
var btn=document.createElement("button");btn.id="prosBtn";btn.textContent="Prospect";btn.style.display="none";$("tabs").appendChild(btn);
btn.onclick=function(e){e.stopPropagation();show()};
$("tabs").addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(b&&b!==btn){hide()}},true);
function hide(){st.on=false;document.body.classList.remove("prosOn");clearTimeout(st.timer)}
function show(){st.on=true;document.body.classList.add("prosOn");[].forEach.call($("tabs").children,function(b){if(b!==btn)b.classList.remove("on")});btn.classList.add("on");window.scrollTo(0,0);if(!st.data)root.innerHTML='<div class="cd s12">Loading Prospect data...</div>';load()}
document.addEventListener("visibilitychange",function(){if(st.on&&!document.hidden)load()});
gsr.withSuccessHandler(function(c){st.cfg=c;if(c&&c.allowed)btn.style.display="";/* build 333: config data se pehle aa jaye to page dobara load karo, warna single-centre pin chhoot jata hai */if(st.on){st.busy=false;load()}}).withFailureHandler(function(){}).getProspectConfig();
function load(){clearTimeout(st.timer);if(!st.on||st.busy||document.hidden)return;st.busy=true;var gen=st.gen=(st.gen||0)+1,done=function(d,e){if(gen!==st.gen)return;st.busy=false;if(e){st.err=e}else{st.data=prep(d);st.month=d.month;st.err=""}if(st.on){draw();st.timer=setTimeout(function(){if(document.hidden)return;load()},180000)}};
 var cs=(st.cfg&&st.cfg.sources)||[],mon=st.month||(cs.length?cs[cs.length-1].month:""),pc=cs.filter(function(x){return x.month===mon});/* build 331: ek hi centre wale login ke liye "All centres" ka matlab wahi centre hai - warna server poora multi-centre payload bhej deta hai aur tiles sheet ki total row dikhate hain. */if(!st.centre&&st.cfg&&(st.cfg.centres||[]).length===1)st.centre=st.cfg.centres[0];
 if(st.centre||pc.length<2){gsr.withSuccessHandler(function(d){done(d)}).withFailureHandler(function(e){done(null,String(e&&e.message||e))}).getProspectData({month:st.month,centre:st.centre});return}
 /* All centres at once: separate server calls run in parallel (each is access-checked on the server, same as before). */
 var res=new Array(pc.length),left=pc.length;
 var fin=function(){if(--left>0)return;var ok=res.filter(function(r){return r&&!r.err}),bad=pc.filter(function(x,i){return !res[i]||res[i].err}).map(function(x){var r=res[pc.indexOf(x)];return x.centre+(r&&r.err?" ("+String(r.err).slice(0,120)+")":"")});
  if(!ok.length){done(null,(res[0]&&res[0].err)||"No centre loaded");return}
  if(bad.length){done(null,"These centres did not load: "+bad.join(", ")+(st.data?". Showing the last complete data (NOT the latest)":". Totals not shown until all centres load"));return}
  var b=ok[0],d={months:b.months,month:b.month,nowIst:b.nowIst,readAt:ok.map(function(r){return r.readAt}).sort()[0],sources:[],incomplete:bad};
  pc.forEach(function(x,i){var r=res[i];if(r&&!r.err)(r.sources||[]).forEach(function(s){d.sources.push(s)});else d.sources.push({centre:x.centre,error:"Did not load: "+((r&&r.err)||"no answer")})});done(d)};
 /* Build 117: all centres at once. These reads now come from the data worker's own
 copy (2 min), not straight from Sheets, so four in parallel no longer collide; a cold
 burst refreshes one and the rest get the copy. One retry after 900 ms instead of three
 waits of 2/4/6 s - that backoff is what kept the page on "Loading" for 13 s. */
 var perCentre=function(){pc.forEach(function(x,i){var go=function(n){gsr.withSuccessHandler(function(d){res[i]=d;fin()}).withFailureHandler(function(e){if(n<1&&gen===st.gen){setTimeout(function(){go(n+1)},900)}else{res[i]={err:String(e&&e.message||e)};fin()}}).getProspectData({month:mon,centre:x.centre})};go(0)})};
 /* Build 118: one request for all centres (data worker 138). Falls back to the
    per-centre calls if that function is not deployed yet or answers badly. */
 try{
  gsr.withSuccessHandler(function(d){
    if(d&&d.sources&&d.sources.length&&d.months){
      /* Build 119: a data build that answers with the wrong centre must never be
         painted. Check that every centre we asked for is in the answer by name; if
         one is missing, use the per-centre calls instead. */
      var need=pc.map(function(x){return String(x.centre||"").trim().toLowerCase()});
      var have={};(d.sources||[]).forEach(function(s){var k=String((s&&s.centre)||"").trim().toLowerCase();if(k)have[k]=1});
      var missing=need.filter(function(n){return n&&!have[n]});
      if(missing.length){perCentre();return}
      if(d.incomplete&&d.incomplete.length&&st.data){perCentre();return}
      done(d);return}
    perCentre();
  }).withFailureHandler(function(){perCentre()}).getProspectAll({month:mon,centres:pc.map(function(x){return x.centre})});
 }catch(e){perCentre()}}
function isL(r){var a=String(r.c[0]).trim();return r.k==='L'||(r.k!=='T'&&a!==''&&a===String(r.c[2]).trim())}
function isRed(h){if(!h||h.length!==7)return false;var r=parseInt(h.substr(1,2),16),g=parseInt(h.substr(3,2),16),b=parseInt(h.substr(5,2),16);return r>=200&&g<=60&&b<=60}
function prep(d){if(d._p)return d;d._p=1;d.sources.forEach(function(s){s.inact=[];s.inSet={};s.inP={};
 if(s.grid){var G=s.grid,H=G.head3,ix=function(re){for(var i=0;i<H.length;i++)if(re.test(H[i]))return i;return -1},ci=ix(/committed/i),mi=ix(/mtd\s*conv/i),li=ix(/^leads/i),di=ix(/mtd\s*dc/i),num=function(v){return parseFloat(String(v==null?"":v).replace(/,/g,""))||0},cur="",lastTL="",keep=[];
  var afterCH=false;G.rows.forEach(function(r){if(r.k==="T"){if(/grand\s*total/i.test(r.c[2])){G.gt=r;return}if(/center head/i.test(cur)&&!/inactive/i.test(cur))afterCH=true;if(/inactive/i.test(cur)||afterCH&&!String(r.c[0]).trim()&&/inactive/i.test(String(r.c[2])))return;keep.push(r);return}
   var t=String(r.c[0]).trim(),nm=String(r.c[2]).trim();if(t){cur=t;afterCH=false}if(r.k==="L")afterCH=false;var inB=/inactive/i.test(cur)||afterCH;
   if(r.k==="L"||(t&&t===nm)){if(inB)return;if(!/open pool|center head/i.test(t))lastTL=t;keep.push(r);return}
   if(!nm){keep.push(r);return}
   var red=isRed(r.b&&r.b[0])||isRed(r.b&&r.b[3]);
   if(inB||red){s.inact.push({n:nm,c:s.centre,tl:inB?"":lastTL,why:red?"Red name in Sheet":"User's Inactive block",com:num(r.c[ci]),mtd:num(r.c[mi]),ld:num(r.c[li]),dc:num(r.c[di])});s.inSet[nm.toLowerCase()]=1;return}
   r.tl=lastTL;keep.push(r)});
  G.rows=keep;var gg=function(i){return G.gt?num(G.gt.c[i]):0},sI=function(f){return s.inact.reduce(function(a,x){return a+x[f]},0)};s.rec={n:s.inact.length,com:[gg(ci),sI('com')],mtd:[gg(mi),sI('mtd')],ld:[gg(li),sI('ld')]}}
 var nk=function(x){return String(x||"").trim().toLowerCase()};
 if(s.more&&s.more.people)s.more.people=s.more.people.filter(function(p){return !s.inSet[nk(p.name)]});
 if(s.committed&&s.committed.people)s.committed.people=s.committed.people.filter(function(p){return !s.inSet[nk(p.name)]});
 s.prospects=(s.prospects||[]).filter(function(r){var k=nk(r[1]);if(s.inSet[k]){s.inP[k]=(s.inP[k]||0)+(r[6]||0);return false}return true});
 s.plist=(s.plist||[]).filter(function(r){return !s.inSet[nk(r[0])]});
 s.inact.forEach(function(x){x.pr=s.inP[nk(x.n)]||0})});return d}
function inHtml(d){var L=[];d.sources.forEach(function(s){(s.inact||[]).forEach(function(x){L.push(x)})});if(!L.length)return"";var red=L.filter(function(x){return x.why.indexOf("Red")===0}).length;
 return'<div class="cd tsc inx"><h2>\ud83d\udeab Inactive counselors ('+L.length+')</h2><p class="note" style="margin:0 0 10px">'+(d.month==="2026-11"?"Their MTD Converts are included in the MTD Converts card only. Not counted in any other total, zero-convert list or ranking.":"Not counted in any total, zero-convert list or ranking.")+' Red name cells in the Sheet: '+red+'. In the User\'s Inactive block: '+(L.length-red)+'.</p><div class="wrap gw" style="max-height:260px"><table class="gt gn" data-nogt="1"><thead><tr><th class="l">Sr</th><th class="l">Counselor</th><th class="l">Centre</th><th class="l">Marked inactive because</th><th>Committed</th><th>MTD Converts</th><th>Leads</th><th>Prospects (excluded)</th></tr></thead><tbody>'+L.map(function(x,i){return'<tr><td class="l">'+(i+1)+'</td><td class="l">'+esc(x.n)+'</td><td class="l">'+esc(x.c)+'</td><td class="l">'+esc(x.why)+'</td><td>'+N(x.com)+'</td><td>'+N(x.mtd)+'</td><td>'+N(x.ld)+'</td><td>'+N(x.pr)+'</td></tr>'}).join("")+'</tbody></table></div><p class="note" style="margin-top:10px"><b>Reconciliation</b> ('+(d.month==="2026-11"?"Source Grand Total &minus; inactive = active, used in the top cards, except MTD Converts, where the card uses the Source Grand Total (inactive included)":"Source Grand Total &minus; inactive = active, used in the top cards")+'):</p><table class="gt gn" data-nogt="1"><thead><tr><th class="l">Centre</th><th>Inactive</th><th>Committed</th><th>MTD Converts</th><th>Leads</th></tr></thead><tbody>'+d.sources.filter(function(s){return s.rec}).map(function(s){var R=s.rec,f=function(a){return N(a[0])+' &minus; '+N(a[1])+' = <b>'+N(a[0]-a[1])+'</b>'};return'<tr><td class="l">'+esc(s.centre)+'</td><td>'+R.n+'</td><td>'+f(R.com)+'</td><td>'+f(R.mtd)+'</td><td>'+f(R.ld)+'</td></tr>'}).join('')+'</tbody></table></div>'}
function gridHtml(s){if(s.error)return"";if(!s.grid){return'<div class="cd s12"><h2>Committed Number &middot; '+esc(s.centre)+'</h2><p class="note">'+esc(s.gridError||"Committed Number tab not available.")+'</p></div>'}
 var g=s.grid,t='<div class="cd s12"><h2>Committed Number &middot; '+esc(s.centre)+'</h2><div class="wrap gw"><table class="gt" data-nogt="1"><thead><tr>';
 var off=0;g.sp={};g.head2.forEach(function(c){var sp=/spoon/i.test(c.t);for(var k=0;k<c.n;k++)if(sp)g.sp[off+k]=1;off+=c.n;t+='<th class="gh2'+(sp?' sp':'')+'" colspan="'+c.n+'">'+esc(c.t)+'</th>'});t+='</tr><tr>';
 g.head3.forEach(function(c,i){var cl=(i<3?'l':'')+(g.sp[i]?' sp':'');t+='<th'+(cl?' class="'+cl+'"':'')+'>'+esc(c)+'</th>'});t+='</tr></thead><tbody>';
 if(g.mi==null){g.mi=-1;g.head3.forEach(function(c,i){if(g.mi<0&&/mtd\s*conv/i.test(c))g.mi=i})}var RH=function(r){return '<tr class="'+(r.k==="T"?"gtot":isL(r)?"glead":"")+'">'+r.c.map(function(v,i){var c=i<3?'l':'';if(r.k==='r'){var pm=/%$/.test(v)?parseFloat(v):NaN;if(!isNaN(pm)&&pm<30)c+=' lo';if(g.mi===i){var nn=parseFloat(v);if(nn>=6)c+=' cg';else if(nn>=3)c+=' ca'}}if(g.sp&&g.sp[i])c+=' sp';var sty='';if(r.k==='r'&&r.b){if(i===2&&r.b[0])sty='background:'+r.b[0]+';font-weight:600;color:#111;';if(g.mi===i&&r.b[1])sty='background:'+r.b[1]+';font-weight:700;color:#111;'}return'<td'+(c?' class="'+c+'"':'')+(sty?' style="'+sty+'"':'')+'>'+esc(v)+'</td>'}).join("")+'</tr>'};
 var cf=st.cf,act=!!(cf.q||cf.tm!=="all"||cf.z),bl=[],cu=null,grand=[];g.rows.forEach(function(r){if(r.k==="T"&&/grand\s*total/i.test(r.c[2])){grand.push(r);return}if(isL(r)){cu={l:r,rs:[],ts:[]};bl.push(cu);return}if(!cu){cu={l:null,rs:[],ts:[]};bl.push(cu)}if(r.k==="T")cu.ts.push(r);else cu.rs.push(r)});
 var nm=function(r){return String(r.c[2]).trim()},zero=function(r){return g.mi>=0&&(parseFloat(r.c[g.mi])||0)===0&&nm(r)!==""},shown=0;
 bl.forEach(function(b){if(cf.tm!=="all"&&(!b.l||nm(b.l)!==cf.tm))return;var rs=b.rs.filter(function(r){return (!cf.q||nm(r).toLowerCase().indexOf(cf.q.toLowerCase())>=0)&&(!cf.z||zero(r))});if((cf.q||cf.z)&&!rs.length)return;if(b.l)t+=RH(b.l);rs.forEach(function(r){t+=RH(r);shown++});if(!cf.q&&!cf.z)b.ts.forEach(function(r){t+=RH(r)})});
 if(!act)grand.forEach(function(r){t+=RH(r)});
 if(act&&!shown)t+='<tr><td class="l" colspan="'+g.head3.length+'">No counselor matches.</td></tr>';
 return t+'</tbody></table></div></div>'}
function mlabel(m){return MN[+m.slice(5)-1]+" "+m.slice(0,4)}
function tscHtml(d,td,k){k=k||"p";(window.__tsS=window.__tsS||{})[k]={d:d,td:td};var tsl=[],bad=[];d.sources.forEach(function(s){if(s.error){bad.push(s.centre||"?");return}var rows=(s.plist||[]).filter(function(r){return String(r[5]||"").toLowerCase()==="paid"&&epdIso(r[3])===td});tsl.push({c:s.centre,rows:rows})});
  return '<div class="cd tsc" data-tsk="'+k+'"><h2>Today\'s sales by centre &middot; '+esc(td.slice(8)+" "+MN[+td.slice(5,7)-1])+'</h2><div class="uk" style="margin-bottom:6px">'+tsl.map(function(x){return'<button type="button" class="k2 tcb'+(st.tc===x.c?" on":"")+'" data-tc="'+esc(x.c)+'"><b>'+x.rows.length+'</b><span>'+'\ud83c\udfe2 '+esc(x.c)+'</span></button>'}).join("")+bad.map(function(c){return'<div class="k2"><b>-</b><span>'+'\ud83c\udfe2 '+esc(c)+' (not loaded)</span></div>'}).join("")+(bad.length?'<div class="k2 tot"><b>-</b><span>\ud83d\udcb0 Total incomplete</span></div></div><p class="note"><b>Not loaded: '+esc(bad.join(", "))+'.</b> Total is not shown until every centre loads. Loaded centres can still be opened.</p>':'<button type="button" class="k2 tot tcb" data-tc="*"><b>'+tsl.reduce(function(a,x){return a+x.rows.length},0)+'</b><span>\ud83d\udcb0 Total sales today</span></button></div><p class="note">Sales = Paid with today\'s Expected Payment Date. Click a centre or Total to see details.</p>')+'</div>'}

window.__tscHtml=tscHtml;
window.__tscCount=function(d,td,cf){if(!d||!d.sources||!d.sources.length)return null;var n=0,cs=[];for(var i=0;i<d.sources.length;i++){var x=d.sources[i];if(x.error)return null;if(cf&&x.centre!==cf)continue;cs.push(x.centre);n+=(x.plist||[]).filter(function(r){return String(r[5]||"").toLowerCase()==="paid"&&epdIso(r[3])===td}).length}return{n:n,cs:cs}};
window.tsPop=function(c,k){var x=(window.__tsS||{})[k||"p"];if(!x)return;var all=c==="*",rows=[];x.d.sources.forEach(function(s){if(s.error||(!all&&s.centre!==c))return;(s.plist||[]).forEach(function(r){if(String(r[5]||"").toLowerCase()==="paid"&&epdIso(r[3])===x.td)rows.push({c:s.centre,r:r})})});
 if(window.__tsCl)window.__tsCl();var old=document.getElementById("tspop");if(old)old.remove();
 var o=document.createElement("div");o.id="tspop";o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");
 o.style.cssText="position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px";
 var ttl=(all?"All centres":c)+" \u00b7 Today's sales \u00b7 "+x.td.slice(8)+" "+MN[+x.td.slice(5,7)-1];
 var th='style="text-align:left;background:#1f3864;color:#fff;padding:9px 10px;position:sticky;top:0"',td='style="text-align:left;padding:8px 10px;border-bottom:1px solid #eef1f7"';
 var body=rows.length?'<table style="width:100%;border-collapse:collapse;font-size:.92rem"><thead><tr><th '+th+'>Sr</th>'+(all?'<th '+th+'>Centre</th>':'')+'<th '+th+'>Counselor</th><th '+th+'>Client Name</th><th '+th+'>Product</th><th '+th+'>TL</th><th '+th+'>Created</th></tr></thead><tbody>'+rows.map(function(q,i){var r=q.r;return'<tr><td '+td+'>'+(i+1)+'</td>'+(all?'<td '+td+'>'+esc(q.c)+'</td>':'')+'<td '+td+'>'+esc(r[0])+'</td><td '+td+'>'+esc(r[1])+'</td><td '+td+'>'+esc(np(r[2]))+'</td><td '+td+'>'+esc(r[4])+'</td><td '+td+'>'+esc(r[7]||'')+'</td></tr>'}).join("")+'</tbody></table>':'<p style="padding:18px 4px;color:#475569;margin:0">No sales yet today'+(all?'':' for '+esc(c))+'.</p>';
 o.innerHTML='<div style="background:#fff;color:#111;border-radius:14px;max-width:880px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35)"><div style="display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e3e8f2"><h2 style="margin:0;flex:1;font-size:1.1rem">'+esc(ttl)+' <span style="color:#2f7d4f">('+rows.length+')</span></h2><button type="button" id="tspx" aria-label="Close" style="font:inherit;font-size:1.3rem;line-height:1;border:0;background:#eef1f7;border-radius:8px;width:34px;height:34px;cursor:pointer">\u00d7</button></div><div style="overflow:auto;padding:0 18px 14px">'+body+'</div></div>';
 document.body.appendChild(o);var kd=function(e){if(e.key==="Escape")cl()},cl=function(){o.remove();document.removeEventListener("keydown",kd);if(window.__tsCl===cl)window.__tsCl=null};window.__tsCl=cl;document.addEventListener("keydown",kd);o.onclick=function(e){if(e.target===o)cl()};document.getElementById("tspx").onclick=cl};
function ico(l){var m=[[/zero|0 conv/i,'\u26a0\ufe0f'],[/commitment|committed/i,'\ud83c\udfaf'],[/converts vs/i,'\ud83d\udcc8'],[/mtd conv/i,'\u2705'],[/dcs/i,'\ud83d\udcde'],[/leads/i,'\ud83d\udc65'],[/prospects/i,'\ud83d\udccb'],[/paid|sales|total/i,'\ud83d\udcb0'],[/pending/i,'\u23f3'],[/more expected/i,'\ud83d\udd2e'],[/month end/i,'\ud83c\udfc1'],[/ach/i,'\ud83c\udfc6'],[/product|combo|mpo|5in5|pms/i,'\ud83d\udce6']];for(var i=0;i<m.length;i++)if(m[i][0].test(l))return m[i][1]+' ';return ''}
function np(x){x=String(x||"").trim();if(!x)return"(no product)";var k=x.toLowerCase().replace(/\s+/g,"");if(k==="5*5"||k==="5in5")return"5in5";if(k==="combo")return"Combo";if(k==="mpo")return"MPO";return x}
function epdIso(s){var p=String(s||"").trim().replace(/^(\d{4})-(\d{1,2})-(\d{1,2}).*$/,"$3/$2/$1").split(/[\/.-]+/);if(p.length<3)return"";var mm=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(p[1].slice(0,3).toLowerCase())+1||(+p[1]>=1&&+p[1]<=12?+p[1]:0),dd=parseInt(p[0],10),y=parseInt(p[2],10);if(!mm||!dd||isNaN(y))return"";if(y<100)y+=2000;return y+"-"+("0"+mm).slice(-2)+"-"+("0"+dd).slice(-2)}
function agg(){var d=st.data,today=(d.nowIst||"").slice(0,10),A={tc:0,tcTl:{},paid:0,int:0,other:0,today:0,onb:0,rows:0,tl:{},co:{},prod:{},epd:{},todayTl:{},todayCo:[],cm:0,cmtd:0,mo:0,mend:0,mT:{c:0,m:0,e:0,en:0,a:0},cmPeople:0,hasC:false,hasM:false,cmtdSum:0,srcOk:0};
 d.sources.forEach(function(s){if(s.error)return;A.srcOk++;
  (s.prospects||[]).forEach(function(r){var tl=r[0]||"Unassigned",co=r[1],pr=np(r[2]),sx=(r[3]||"").toLowerCase(),ep=r[4],on=(r[5]||"").toLowerCase(),n=r[6],isP=sx==="paid",isI=sx==="interested";
   A.rows+=n;if(isP)A.paid+=n;else if(isI)A.int+=n;else A.other+=n;
   var tk=s.centre+"|"+tl,T=A.tl[tk]=A.tl[tk]||{c:s.centre,tl:tl,t:0,i:0,p:0,td:0,o:0};T.t+=n;if(isP)T.p+=n;if(isI)T.i+=n;
   if(isP&&on==="yes"){A.onb+=n;T.o+=n}
   var ck=s.centre+"|"+co.toLowerCase(),C=A.co[ck]=A.co[ck]||{c:s.centre,n:co,tl:tl,i:0,p:0,td:0};if(isP)C.p+=n;if(isI)C.i+=n;
   var P=A.prod[pr]=A.prod[pr]||[0,0,0];if(isP)P[0]+=n;else if(isI)P[1]+=n;else P[2]+=n;
   if(ep){var E=A.epd[ep]=A.epd[ep]||[0,0];if(isP)E[0]+=n;if(isI)E[1]+=n}
   if(ep===today){A.tc+=n;var Q=A.tcTl[tl+'|'+s.centre]=A.tcTl[tl+'|'+s.centre]||[tl,s.centre,0,0];Q[2]+=n;if(isP)Q[3]+=n}if(isP&&ep===today){A.today+=n;T.td+=n;C.td+=n;A.todayTl[tk]=T;A.todayCo.push([s.centre,tl,co,n])}});
  if(s.committed&&s.committed.total){A.hasC=true;A.cm+=s.committed.total.committed||0;A.cmtd+=s.committed.total.mtd||0}
  if(s.more&&s.more.people){A.hasM=true;s.more.people.forEach(function(q){A.mT.c+=+q.committed||0;A.mT.m+=+q.mtd||0;A.mT.e+=+q.more||0;A.mT.en+=+q.end||0;A.mT.a+=+q.ach||0});A.mo=A.mT.e;A.mend=A.mT.en}
  var cp={};if(s.committed&&s.committed.people)s.committed.people.forEach(function(p){cp[p.name.toLowerCase()]=p});var mp={};if(s.more&&s.more.people)s.more.people.forEach(function(p){mp[p.name.toLowerCase()]=p});
  var names={};Object.keys(cp).forEach(function(k){names[k]=1});Object.keys(mp).forEach(function(k){names[k]=1});
  Object.keys(names).forEach(function(k){var ck=s.centre+"|"+k,C=A.co[ck]=A.co[ck]||{c:s.centre,n:(cp[k]||mp[k]).name,tl:(cp[k]||mp[k]).tl,i:0,p:0,td:0};C.cm=cp[k]?cp[k].committed:null;C.mtd=cp[k]?cp[k].mtd:null;C.mo=mp[k]?mp[k].more:null;C.end=mp[k]?mp[k].end:null;C.ach=mp[k]?mp[k].ach:null;if(cp[k]&&!C.tl)C.tl=cp[k].tl})});
 A.today_=today;return A}
function chart(id,type,labels,sets,opt){if(!window.Chart||!$(id))return;if(st.ch[id])st.ch[id].destroy();var ink=getComputedStyle(document.body).color||"#ccc";var stk=type==="bar"&&!opt.nostack;
 var vl={id:"prosVals",afterDatasetsDraw:function(ch){var x=ch.ctx;x.save();x.font="bold 11px sans-serif";x.textAlign="center";ch.data.datasets.forEach(function(d,di){var m=ch.getDatasetMeta(di);m.data.forEach(function(p,k){var v=d.data[k];if(!v)return;var hgt=Math.abs(p.base-p.y);if(stk){if(hgt<13||p.width<12)return;x.fillStyle="#0b1220";x.fillText(String(v),p.x,(p.y+p.base)/2+4)}else{x.fillStyle=ink;x.fillText(String(v),p.x,p.y-5)}})});x.restore()}};
 st.ch[id]=new Chart($(id),{type:type,data:{labels:labels,datasets:sets},plugins:[vl],options:Object.assign({maintainAspectRatio:false,animation:false,layout:{padding:{top:stk?4:18}},plugins:{legend:{labels:{color:ink}}},scales:{x:{stacked:stk,ticks:{color:ink},grid:{display:false}},y:{stacked:stk,beginAtZero:true,ticks:{display:false},grid:{display:false},border:{display:false}}}},opt.o||{})})}
function draw(){if(!st.on)return;var d=st.data;if(!d){return}
 var h='<div class="ph"><h2>Prospect Pipeline'+(d.sources.length===1?' \u00b7 '+esc(d.sources[0].centre):'')+'</h2><div class="f"><label for="pm">Month</label><select id="pm">'+d.months.map(function(m){return'<option value="'+m+'"'+(m===d.month?" selected":"")+'>'+mlabel(m)+'</option>'}).join("")+'</select></div><div class="f"><label for="pc">Centre</label><select id="pc">'+(st.cfg&&st.cfg.sources.filter(function(x){return x.month===d.month}).length>1?'<option value="">All centres</option>':'')+(st.cfg?st.cfg.sources.filter(function(x){return x.month===d.month}).map(function(x){return'<option'+(x.centre===st.centre?" selected":"")+'>'+esc(x.centre)+'</option>'}).join(""):"")+'</select></div>'+(st.cfg&&st.cfg.canEdit?'<div class="f"><button class="b" id="pcfg" type="button">Sources</button></div>':"")+'</div>';
 if(st.err)h+='<div class="cd s12 bad">Could not load Prospect data: '+esc(st.err)+'. Retrying in a minute.</div>';
 if(st.cfgOpen)h+=cfgHtml();
 var bad=d.sources.filter(function(s){return s.error});
 bad.forEach(function(s){h+='<div class="cd s12"><b>'+esc(s.centre)+'</b> <span class="bad">'+esc(s.error)+'</span></div>'});if(d.incomplete&&d.incomplete.length)h+='<div class="cd s12 bad"><b>Totals are incomplete.</b> '+esc(d.incomplete.join(", "))+' did not load. Retrying in a minute.</div>';
 if(!d.sources.length){h+='<div class="cd s12">No Prospect sheet is saved for '+esc(mlabel(d.month||"2000-01"))+' yet. Use Sources to add the centre\'s Google Sheet link.</div>';root.innerHTML=h;wire();return}
 var A=agg();if(!A.srcOk){root.innerHTML=h;wire();return}
 var td=A.today_;
 h+='<div class="sub">'+["Committed Number","More Expected Convert","Prospect List"].map(function(n,i){return'<button type="button" data-sub="'+i+'" class="'+(st.sub===i?"on":"")+'">'+n+' - '+esc(mlabel(d.month).split(" ")[0])+'</button>'}).join("")+'</div>';
 var K=function(v,l,red){return'<div class="k2'+(red?" red":"")+'"><b>'+v+'</b><span>'+ico(l)+l+'</span></div>'};
 var tdTl=Object.keys(A.todayTl).map(function(k){return A.todayTl[k]}).sort(function(a,b){return b.td-a.td});
 var tcl=Object.keys(A.tcTl).map(function(k){return A.tcTl[k]}).sort(function(x,y){return y[2]-x[2]});var todayBox='<div class="cd today'+(A.tc?"":" zero")+'"><h2>Today\'s sale commitment &middot; '+esc(td.slice(8)+" "+MN[+td.slice(5,7)-1])+'</h2><div class="uk" style="margin-bottom:10px">'+K(N(A.tc),"Committed for today")+K(N(A.today),"Paid so far (sales)")+K(N(A.tc-A.today),"Still pending")+'</div>'+(A.tc?tcl.map(function(t){return'<span class="chip">'+esc(t[0])+(st.centre?"":' <small>'+esc(t[1])+'</small>')+' <b>'+t[3]+'/'+t[2]+'</b></span>'}).join(""):'<p class="note">No prospect has today\'s Expected Payment Date.</p>')+'<p class="note">Committed = prospects with today\'s Expected Payment Date. Paid = those marked Paid. Chips show paid / committed per TL.</p></div>';
 if(st.sub===0){
  var incIn=d.month==="2026-11",Gs=d.sources.filter(function(s){return s.grid}).map(function(s){s.grid.cn=s.centre;s.grid.inS=s.inact;return s.grid}),com=0,mt=0,dcs=0,lds=0,zr=[],zrd=[],tpAll=[],G=Gs[0]||null;
  Gs.forEach(function(G){var ix=function(re){for(var i=0;i<G.head3.length;i++)if(re.test(G.head3[i]))return i;return -1};G.mi=ix(/mtd\s*conv/i);G.ti=ix(/tenure/i);var iC=ix(/committed/i),iD=ix(/mtd\s*dc/i),iL=ix(/^leads/i);
   var rr=G.rows.filter(function(r){return r.k==="r"&&String(r.c[2]).trim()&&String(r.c[0]).trim()!==String(r.c[2]).trim()&&!/open pool|center head/i.test(r.c[0]+" "+r.c[2])}),sm=function(i){return i<0?0:rr.reduce(function(a,r){return a+(parseFloat(String(r.c[i]).replace(/,/g,""))||0)},0)};
   var ar=G.rows.filter(function(r){return r.k!=="T"&&!/open pool|center head/i.test(r.c[0]+" "+r.c[2])}),gv=function(i){if(i<0)return 0;if(G.gt&&G.inS&&(Gs.length===1||!st.centre)){/* build 289b (31 Dec): the tiles show the sheet's own grand-total row, exactly as the sheet shows it. They used to subtract the inactive counselors, which made the page read lower than the sheet. The inactive list below still excludes them from the zero-convert list and the ranking. */return (parseFloat(String(G.gt.c[i]).replace(/,/g,''))||0)}return ar.reduce(function(a,r){return a+(parseFloat(String(r.c[i]).replace(/,/g,""))||0)},0)+((incIn&&i===G.mi&&G.inS)?G.inS.reduce(function(a,q){return a+(q.mtd||0)},0):0)};
   com+=gv(iC);mt+=gv(G.mi);dcs+=gv(iD);lds+=gv(iL);
   var cur='',lh=false;G.rows.forEach(function(r){var t0=String(r.c[0]).trim(),isH=r.k==='L'||(r.k==='r'&&t0&&t0===String(r.c[2]).trim());if(isH){cur=(lh&&cur&&cur!==t0?cur+' / ':'')+t0;lh=true}else{lh=false;if(r.k==='r')r.tl=cur}});
   rr.forEach(function(r){var v=parseFloat(r.c[G.mi])||0;if(G.mi>=0&&v===0){zr.push(r.c[2]);zrd.push({n:r.c[2],c:G.cn,tl:r.tl||'',ten:G.ti>=0?r.c[G.ti]:'',com:parseFloat(String(r.c[iC]).replace(/,/g,''))||0,ld:r.c[iL],dc:r.c[iD]})}tpAll.push({n:r.c[2],v:v,c:parseFloat(r.c[iC])||0,tl:r.tl||'',cn:G.cn,ten:G.ti>=0?r.c[G.ti]:''})})});
  var _partial=(Gs.length>0&&Gs.length<4&&!st.centre);/* build 316e: ek centre chuna ho to usi centre ke number turant dikhte hain - 1/4 wali warning sirf "All centres" par */
  if(Gs.length){var tp=tpAll.sort(function(a,b){return b.v-a.v}).slice(0,5);
   /* build 294b (31 Dec): never show a total built from only some centres. If a centre's sheet read failed, the tiles show \u2026 and say so, instead of a smaller number that looks real. */var _pN=function(v){return _partial?"\u2026":N(v)};if(_partial)h+='<div class="bad" style="border-color:#f59e0b;color:#b45309">\u23f3 '+Gs.length+' / 4 centre padhe - totals poore hone par dikhenge. Refresh karo.</div>';h+='<div class="uk">'+K(_pN(com),"Committed Numbers")+K(_pN(mt),"MTD Converts")+K(_partial?"\u2026":(com?Math.round(mt/com*100):0)+"%","Converts vs Committed")+K(_pN(dcs),"MTD DCs")+K(_pN(lds),"Leads till date")+'<button type="button" class="k2 tcb zk'+(st.zk?" on":"")+'" data-zk="1"><b>'+zr.length+'</b><span>\u26a0\ufe0f Counselors at 0 converts</span><small>Click to '+(st.zk?"close":"see names")+'</small></button></div><p class="note" style="margin:-4px 2px 12px">'+((st.centre||Gs.length===1)?(st.centre?'Ye totals chune hue centre ('+esc(st.centre)+') ki sheet total row se hain (inactive counselors included)':'Ye totals is centre ki sheet total row se hain (inactive counselors included)'):'Ye totals sheet ki apni total row hain (inactive counselors included)')+(incIn?', MTD Converts bhi inhi me':'')+'. Inactive counselors (red name in the Sheet or User\'s Inactive block) are excluded and listed separately below.</p>';
   if(st.zk){var zc=zrd.filter(function(x){return x.com>0}).length,zl=zrd.filter(function(x){return st.zf==="com"?x.com>0:st.zf==="no"?!(x.com>0):true});
    h+='<div class="cd"><h2>Counselors at 0 converts</h2><div class="chips" style="margin-bottom:10px">'+[["all","All",zrd.length],["com","With commitment",zc],["no","No commitment",zrd.length-zc]].map(function(c){return'<button type="button" class="chip'+(st.zf===c[0]?" on":"")+'" data-zf="'+c[0]+'">'+c[1]+' <b>'+c[2]+'</b></button>'}).join("")+'</div>'+(zrd.length?'<div class="wrap gw" style="max-height:340px"><table class="gt gn" data-nogt="1"><thead><tr><th class="l">Sr</th><th class="l">Counselor</th><th class="l">Centre</th><th class="l">Team</th><th>Committed</th><th>Leads</th><th>MTD DCs</th></tr></thead><tbody>'+zl.map(function(x,i){return'<tr><td class="l">'+(i+1)+'</td><td class="l">'+esc(x.n)+'</td><td class="l">'+esc(x.c)+'</td><td class="l">'+esc(x.tl)+'</td><td>'+N(x.com)+'</td><td>'+esc(x.ld||"")+'</td><td>'+esc(x.dc||"")+'</td></tr>'}).join("")+'</tbody></table></div>':'<p class="note">No counselor is at 0 converts.</p>')+'<p class="note">MTD Converts = 0 in the centre\'s Committed Number tab. Every counselor row is counted, including those with no commitment.</p></div>'}
   var multi=Gs.length>1,tm={};tpAll.forEach(function(x){if(/inactive|center head|open pool/i.test(x.tl)||!x.tl)return;var k=x.tl+"|"+x.cn,T=tm[k]=tm[k]||{tl:x.tl,cn:x.cn,m:0,c:0};T.m+=x.v;T.c+=x.c});
   var tms=Object.keys(tm).map(function(k){return tm[k]}).filter(function(t){return t.c>0}).map(function(t){t.p=Math.round(t.m/t.c*100);return t}).sort(function(a,b){return b.p-a.p});
   var med=["\ud83e\udd47","\ud83e\udd48","\ud83e\udd49","4","5"];
   h+='<div class="pn2"><div class="p"><h3>\ud83c\udfc6 Top Converters</h3>'+tp.map(function(x,i){return'<div class="lb3"><span class="rk">'+med[i]+'</span><div><b>'+esc(x.n)+'</b><small>'+esc(x.tl)+(multi?' &middot; '+esc(x.cn):'')+'</small></div><em>'+x.v+'<small>/'+x.c+'</small></em></div>'}).join("")+'</div><div class="p"><h3>\u26a0\ufe0f 0 Converts ('+zrd.length+')</h3>'+(zrd.length?zrd.map(function(x){return'<div class="lb3"><span class="rk">\ud83d\udd34</span><div><b>'+esc(x.n)+'</b><small>'+esc(x.tl)+(multi?' &middot; '+esc(x.c):'')+(x.ten!==''&&x.ten!=null?' &middot; Tenure '+esc(x.ten)+'M':'')+'</small></div><em>0<small>/'+x.com+'</small></em></div>'}).join(""):'<div class="note">Everyone has converted.</div>')+'</div><div class="p"><h3>\ud83d\udc65 Team: MTD Converts vs Committed</h3>'+(tms.length?tms.map(function(t){return'<div class="tb"><div class="tbh"><b>'+esc(t.tl)+(multi?' <small>'+esc(t.cn)+'</small>':'')+'</b><span>'+t.m+'/'+t.c+' &middot; '+t.p+'%</span></div><div class="bar"><i style="width:'+Math.min(100,t.p)+'%"></i></div></div>'}).join(""):'<div class="note">No team data.</div>')+'</div></div>'}
  var tms=[];Gs.forEach(function(G){G.rows.forEach(function(r){if(isL(r)&&String(r.c[2]).trim()&&tms.indexOf(String(r.c[2]).trim())<0)tms.push(String(r.c[2]).trim())})});
  h+=tscHtml(d,td);try{h+=dayHtml(d,td)}catch(e){}h+=todayBox;h+=inHtml(d);
  h+='<div class="row2" style="margin-bottom:12px"><div style="flex:2 1 220px"><input id="cq" type="text" placeholder="Counselor search..." value="'+esc(st.cf.q)+'"></div><div style="flex:0 0 auto"><label class="chip" style="margin:0"><input type="checkbox" id="cz" style="width:auto;min-height:0"'+(st.cf.z?" checked":"")+'> Only 0 converts</label></div><div><select id="ct"><option value="all">All Teams</option>'+tms.map(function(x){return'<option'+(st.cf.tm===x?" selected":"")+'>'+esc(x)+'</option>'}).join("")+'</select></div></div>';
  h+=d.sources.map(gridHtml).join("");
 } else if(st.sub===1){
  var P=[];d.sources.forEach(function(s){if(s.more&&s.more.people)s.more.people.forEach(function(p){if(!p.isTl&&!/open pool|center head/i.test((p.tl||'')+' '+p.name))P.push(p)})});
  if(!P.length){h+='<div class="cd s12"><p class="note">More Expected data is published after the 19th of the month.</p></div>'}else{
   var me=A.mT.en,ach=A.mT.a;
   var z0=P.filter(function(p){return !(+p.ach)}),gp=P.map(function(p){return{p:p,g:(+p.end||0)-(+p.ach||0)}}).filter(function(x){return x.g>0}).sort(function(a,b){return b.g-a.g}).slice(0,5);
   h+='<div class="uk">'+K(N(A.mT.m),"MTD Converts")+K(N(A.mT.e),"More Expected")+K(N(me),"Month End Target")+K(N(ach),"Ach (Real Time)")+K((me?Math.round(ach/me*100):0)+"%","Ach vs Month End")+'</div>';
   h+='<div class="pn2"><div class="p"><h3>Ach = 0 ('+z0.length+')</h3>'+z0.map(function(p){return'<div class="lb2"><div>'+esc(p.name)+'<small>Month End '+N(p.end)+' &middot; Committed '+N(p.committed)+'</small></div><b>0</b></div>'}).join("")+'</div><div class="p"><h3>Most left to reach Month End</h3>'+gp.map(function(x){return'<div class="lb2"><div>'+esc(x.p.name)+'<small>Ach '+N(x.p.ach)+' / Month End '+N(x.p.end)+'</small></div><b>'+N(x.g)+'</b></div>'}).join("")+'</div></div>';
   var tls={},ord=[];P.forEach(function(p){var t=/inactive/i.test(p.tl||"")?"Inactive":(p.tl||"Unassigned");if(!tls[t]){tls[t]=[];ord.push(t)}tls[t].push(p)});
   h+='<div class="cd s12"><div class="wrap gw"><table class="gt gn" data-nogt="1"><thead><tr><th class="l">Sr</th><th class="l">Counselor</th><th>Committed Numbers</th><th>MTD Converts</th><th>More Expected</th><th>Month End</th><th>Ach (Real Time)</th><th>Ach vs Month End</th></tr></thead><tbody>';
   ord.forEach(function(t){h+='<tr class="glead"><td class="l" colspan="8">'+esc(t)+'</td></tr>';tls[t].forEach(function(p,i){var pc=+p.end?Math.min(100,Math.round((+p.ach||0)/+p.end*100)):0,col=pc>=100?"#2e9e5b":pc>=50?"#e0a526":"#d93025";h+='<tr><td class="l">'+(i+1)+'</td><td class="l">'+esc(p.name)+'</td><td>'+N(p.committed)+'</td><td>'+N(p.mtd)+'</td><td>'+N(p.more)+'</td><td>'+N(p.end)+'</td><td'+((+p.ach>=+p.end&&+p.end>0)?' class="cg"':'')+'><b>'+N(p.ach)+'</b></td><td><div class="pb"><i style="width:'+pc+'%;background:'+col+'"></i></div></td></tr>'});var ts={c:0,m:0,e:0,en:0,a:0};tls[t].forEach(function(p){ts.c+=+p.committed||0;ts.m+=+p.mtd||0;ts.e+=+p.more||0;ts.en+=+p.end||0;ts.a+=+p.ach||0});h+='<tr class="gtot"><td></td><td class="l">Total</td><td>'+N(ts.c)+'</td><td>'+N(ts.m)+'</td><td>'+N(ts.e)+'</td><td>'+N(ts.en)+'</td><td>'+N(ts.a)+'</td><td></td></tr>'});
   d.sources.forEach(function(s){if(!(s.more&&s.more.total&&s.more.people))return;var t=s.more.total,q={c:0,m:0,e:0,en:0,a:0},q2={c:0,m:0,e:0,en:0,a:0};s.more.people.forEach(function(p){q.c+=+p.committed||0;q.m+=+p.mtd||0;q.e+=+p.more||0;q.en+=+p.end||0;q.a+=+p.ach||0;if(!p.isTl){q2.c+=+p.committed||0;q2.m+=+p.mtd||0;q2.e+=+p.more||0;q2.en+=+p.end||0;q2.a+=+p.ach||0}});
    var rw=function(lab,x){if(x.some(function(v){return v}))h+='<tr class="gtot"><td></td><td class="l">'+esc(s.centre)+': '+lab+'</td>'+x.map(function(v){return'<td>'+N(v)+'</td>'}).join("")+'<td></td></tr>'};
    rw("TL own rows",[q.c-q2.c,q.m-q2.m,q.e-q2.e,q.en-q2.en,q.a-q2.a]);rw("not counted (inactive, Center Head, Open pool)",[(t.committed||0)-q.c,(t.mtd||0)-q.m,(t.more||0)-q.e,(t.end||0)-q.en,(t.ach||0)-q.a])});
   h+='<tr class="gtot"><td></td><td class="l">Total (active counselors)</td><td>'+N(A.mT.c)+'</td><td>'+N(A.mT.m)+'</td><td>'+N(A.mT.e)+'</td><td>'+N(A.mT.en)+'</td><td>'+N(A.mT.a)+'</td><td></td></tr>';
   h+='</tbody></table></div></div>'}
 } else {
  var pr={};Object.keys(A.prod).forEach(function(k){pr[k]=A.prod[k][0]+A.prod[k][1]+A.prod[k][2]});var pk=function(n){var t=0;Object.keys(pr).forEach(function(k){if(k.toLowerCase()===n)t+=pr[k]});return t};
  h+='<div class="uk">'+K(N(A.rows),"Prospects")+K(N(A.paid),"Paid (sales)")+K(N(A.today),"Today\'s sales")+'</div><div class="sec">Product mix &middot; all prospects</div><div class="uk">'+K(N(pk("5in5")),"5in5")+K(N(pk("combo")),"Combo")+K(N(pk("mpo")),"MPO")+Object.keys(pr).filter(function(k){return ["5in5","combo","mpo"].indexOf(k.toLowerCase())<0}).sort().map(function(k){return K(N(pr[k]),esc(k))}).join("")+'</div>';
  h+='<div class="chips" style="margin-bottom:12px"><span class="chip">Interested <b>'+A.int+'</b></span><span class="chip">Paid <b>'+A.paid+'</b></span>'+(A.other?'<span class="chip">Other <b>'+A.other+'</b></span>':'')+'</div>';
  h+=tscHtml(d,td);try{h+=dayHtml(d,td)}catch(e){}
  h+=todayBox;h+=inHtml(d);
  var L=[];d.sources.forEach(function(s){(s.plist||[]).forEach(function(r){var q=r.slice();q[2]=np(q[2]);if(!String(q[5]||"").trim())q[5]="(no status)";L.push(q)})});
  if(L.length){var pf=st.pf,uq=function(i){var m={};L.forEach(function(r){if(r[i])m[r[i]]=1});return Object.keys(m).sort()},ql=function(r){return (r[0]+" "+r[1]).toLowerCase().indexOf(pf.q.toLowerCase())>=0};
   var base=L.filter(function(r){return (pf.tl==="all"||r[4]===pf.tl)&&(pf.pr==="all"||r[2]===pf.pr)&&ql(r)}),fl=base.filter(function(r){return pf.st==="all"||r[5]===pf.st});
   var sico=function(x){x=String(x).toLowerCase();return /^paid/.test(x)?"\ud83d\udcb0":/not interested/.test(x)?"\ud83d\udeab":/interested/.test(x)?"\ud83d\udd25":/follow/.test(x)?"\ud83d\udd01":"\u26aa"};h+='<div class="sec">Lead Status</div><div class="uk">'+'<button type="button" class="k2 tcb'+(pf.st==="all"?" on":"")+'" data-st="all"><b>'+base.length+'</b><span>\ud83d\udccb All</span></button>'+uq(5).map(function(x){return'<button type="button" class="k2 tcb'+(/^interested$/i.test(x)?" hot":"")+(pf.st===x?" on":"")+'" data-st="'+esc(x)+'"><b>'+base.filter(function(r){return r[5]===x}).length+'</b><span>'+sico(x)+' '+esc(/^paid$/i.test(x)?"Total Sales":x)+'</span></button>'}).join("")+'</div>';
   var op=function(k,i,lab){return'<select data-pk="'+k+'"><option value="all">All '+lab+'</option>'+uq(i).map(function(x){return'<option'+(pf[k]===x?" selected":"")+'>'+esc(x)+'</option>'}).join("")+'</select>'};
   h+='<div class="row2" style="margin-bottom:12px"><div style="flex:2 1 220px"><input id="pq" type="text" placeholder="Counselor / client search..." value="'+esc(pf.q)+'"></div><div>'+op("tl",4,"TLs")+'</div><div>'+op("pr",2,"Products")+'</div><div style="flex:0 0 auto"><label class="chip" style="margin:0"><input type="checkbox" id="hr" style="width:auto;min-height:0"'+(st.hr?" checked":"")+'> Hide Remark</label></div></div>';
   h+='<div class="cd s12"><div class="wrap gw"><table class="gt gn" data-nogt="1"><thead><tr>'+["Sr","Counselor","Client Name","Product","Expected Payment","TL","Lead Status","Created On","Remark"].filter(function(x){return !(st.hr&&x==="Remark")}).map(function(x,i){return'<th'+(i<3||i===8?' class="l"':'')+'>'+x+'</th>'}).join("")+'</tr></thead><tbody>'+fl.map(function(r,i){return'<tr><td class="l">'+(i+1)+'</td><td class="l">'+esc(r[0])+'</td><td class="l">'+esc(r[1])+'</td><td>'+esc(r[2])+'</td><td>'+esc(r[3])+'</td><td>'+esc(/inactive/i.test(r[4])?"Inactive":r[4])+'</td><td><span class="pill'+(/^paid$/i.test(r[5])?" paid":"")+'">'+esc(r[5])+'</span></td><td>'+esc(r[6])+'</td>'+(st.hr?'':'<td class="l" style="white-space:normal;min-width:180px">'+esc(r[7])+'</td>')+'</tr>'}).join("")+'</tbody></table></div><p class="note">'+fl.length+' of '+L.length+' prospects</p></div>'}
  h+='<div class="cd s12"><h2>TL wise</h2><div class="wrap"><table data-nogt="1"><thead><tr><th class="l">TL</th>'+(st.centre?"":'<th class="l">Centre</th>')+'<th>Prospects</th><th>Interested</th><th>Paid (sales)</th><th>Today</th><th>Onboarding done</th></tr></thead><tbody>'+Object.keys(A.tl).map(function(k){return A.tl[k]}).sort(function(a,b){return b.p-a.p}).map(function(t){return'<tr'+(t.td?' class="hlr"':'')+'><td class="l">'+esc(t.tl)+'</td>'+(st.centre?"":'<td class="l">'+esc(t.c)+'</td>')+'<td>'+t.t+'</td><td>'+t.i+'</td><td>'+t.p+'</td><td'+(t.td?' class="hl"':'')+'>'+t.td+'</td><td>'+t.o+'</td></tr>'}).join("")+'<tr class="gtr"><td class="l">Total</td>'+(st.centre?"":'<td></td>')+'<td>'+A.rows+'</td><td>'+A.int+'</td><td>'+A.paid+'</td><td>'+A.today+'</td><td>'+A.onb+'</td></tr></tbody></table></div></div>';
  var cos=Object.keys(A.co).map(function(k){return A.co[k]}).filter(function(c){return c.p||c.i||c.td}).sort(function(a,b){return (b.p-a.p)||a.n.localeCompare(b.n)});
  h+='<div class="cd s12"><h2>Counsellor wise</h2><div class="wrap"><table data-nogt="1"><thead><tr><th class="l">Sr</th><th class="l">Counsellor</th><th class="l">TL</th>'+(st.centre?"":'<th class="l">Centre</th>')+'<th>Interested</th><th>Paid</th><th>Today</th></tr></thead><tbody>'+cos.map(function(c,i){return'<tr'+(c.td?' class="hlr"':'')+'><td class="l">'+(i+1)+'</td><td class="l">'+esc(c.n)+'</td><td class="l">'+esc(/inactive/i.test(c.tl||"")?"Inactive":(c.tl||""))+'</td>'+(st.centre?"":'<td class="l">'+esc(c.c)+'</td>')+'<td>'+c.i+'</td><td><span class="pill paid">'+c.p+'</span></td><td'+(c.td?' class="hl"':'')+'>'+c.td+'</td></tr>'}).join("")+'</tbody></table></div></div>';
 }
 var par=A.hasC?(A.cmtd===A.paid?'Check: Paid in Prospect List ('+A.paid+') matches MTD converts in Committed Number ('+A.cmtd+').':'<span class="bad">Check: Paid in Prospect List ('+A.paid+') differs from MTD converts in Committed Number ('+A.cmtd+'). Both are read as-is from the Sheet.</span>'):'';
 h+='<p class="note">Sale = Lead Status Paid. A sale counts on its Expected Payment Date. '+par+' Source: '+d.sources.filter(function(s){return !s.error}).map(function(s){return esc(s.centre)}).join(", ")+'. Updated '+esc((d.nowIst||"").slice(11,16))+' IST.</p>';
 d.sources.forEach(function(s){(s.warnings||[]).forEach(function(w){h+='<div class="warn">'+esc(s.centre)+': '+esc(w)+'</div>'})});
 root.innerHTML=h;wire();document.querySelectorAll('#pros .gt').forEach(function(t){if(!t.tHead||!t.tHead.rows[1])return;var ht=t.tHead.rows[0].offsetHeight;Array.prototype.forEach.call(t.tHead.rows[1].cells,function(c){c.style.top=ht+'px'})});
 }
function cfgHtml(){var c=st.cfg,m=st.month||(c.sources[c.sources.length-1]||{}).month||"";
 return'<div class="cd s12" id="pcfgbox" style="margin-bottom:12px"><h2>Prospect sources (owner only)</h2><div class="wrap" style="max-height:200px"><table data-nogt="1"><thead><tr><th class="l">Month</th><th class="l">Centre</th><th></th></tr></thead><tbody>'+c.sources.map(function(x){return'<tr><td class="l">'+mlabel(x.month)+'</td><td class="l">'+esc(x.centre)+'</td><td>'+(x.seed?'<small>built in</small>':'<button class="b" data-rm="'+x.month+'|'+esc(x.centre)+'" type="button">Remove</button>')+'</td></tr>'}).join("")+'</tbody></table></div>'
 +'<div class="row2" style="margin-top:12px"><div><label for="sm">Month</label><input id="sm" type="month" value="'+(m||"")+'"></div><div><label for="sc">Centre</label><select id="sc">'+c.centres.map(function(x){return'<option>'+esc(x)+'</option>'}).join("")+'</select></div><div style="flex:3 1 320px"><label for="su">Google Sheet link</label><input id="su" type="text" placeholder="https://docs.google.com/spreadsheets/d/..."></div><div style="flex:0 0 auto"><button class="b" id="ssave" type="button">Save</button></div></div><div id="smsg" class="note">'+esc(st.msg)+'</div><p class="note">Share each new Sheet with mis.infinity17@gmail.com as Viewer first. A new month needs its own link. Older months stay.</p></div>'}
function wire(){var hr=$("hr");if(hr)hr.onchange=function(){st.hr=hr.checked;draw()};var cq=$("cq");if(cq)cq.oninput=function(){st.cf.q=cq.value;var p=cq.value.length;draw();var c2=$("cq");c2.focus({preventScroll:true});c2.setSelectionRange(p,p)};var cz=$("cz");if(cz)cz.onchange=function(){st.cf.z=cz.checked;draw()};var ct=$("ct");if(ct)ct.onchange=function(){st.cf.tm=ct.value;draw()};var pq=$("pq");if(pq)pq.oninput=function(e){st.pf.q=pq.value;var p=pq.value.length;draw();var q2=$("pq");q2.focus({preventScroll:true});q2.setSelectionRange(p,p)};[].forEach.call(root.querySelectorAll("[data-pk]"),function(x){x.onchange=function(){st.pf[x.dataset.pk]=x.value;draw()}});[].forEach.call(root.querySelectorAll("[data-zk]"),function(x){x.onclick=function(){st.zk=!st.zk;draw()}});[].forEach.call(root.querySelectorAll("[data-zf]"),function(x){x.onclick=function(){st.zf=x.dataset.zf;draw()}});[].forEach.call(root.querySelectorAll("[data-tc]"),function(x){x.onclick=function(){var n=x.closest(".tsc");window.tsPop(x.dataset.tc,n&&n.getAttribute("data-tsk"))}});[].forEach.call(root.querySelectorAll("[data-st]"),function(x){x.onclick=function(){st.pf.st=x.dataset.st;draw()}});[].forEach.call(root.querySelectorAll("[data-sub]"),function(b){b.onclick=function(){st.sub=+b.dataset.sub;draw()}});var pm=$("pm"),pc=$("pc"),pf=$("pcfg");if(pm)pm.onchange=function(){st.month=pm.value;st.centre="";st.data=null;root.innerHTML='<div class="cd s12">Loading...</div>';load()};
 if(pc)pc.onchange=function(){st.centre=pc.value;st.busy=false;load()};
 if(pf)pf.onclick=function(){st.cfgOpen=!st.cfgOpen;draw()};
 var sv=$("ssave");if(sv)sv.onclick=function(){var ms=$("smsg");ms.textContent="Checking the Sheet...";sv.disabled=true;
  gsr.withSuccessHandler(function(r){st.msg="Saved: "+r.title;refreshCfg(function(){st.month=$("sm").value;st.data=null;st.busy=false;load()})}).withFailureHandler(function(e){sv.disabled=false;ms.textContent=String(e&&e.message||e)}).saveProspectSource({month:$("sm").value,centre:$("sc").value,url:$("su").value})};
 [].forEach.call(root.querySelectorAll("[data-rm]"),function(b){b.onclick=function(){var p=b.dataset.rm.split("|");if(!confirm("Remove "+p[1]+" "+mlabel(p[0])+" from the dashboard? The Sheet itself is not touched."))return;gsr.withSuccessHandler(function(){st.msg="Removed.";refreshCfg(function(){st.data=null;st.busy=false;load()})}).removeProspectSource({month:p[0],centre:p[1]})}})}
function refreshCfg(cb){gsr.withSuccessHandler(function(c){st.cfg=c;cb()}).getProspectConfig()}
})();













/* Agent Growth Tracker page */

/* Agent Growth Tracker page */
(function(){
var gsr=(typeof GSR==='function'?GSR():null); if(!gsr)return;
var $=function(i){return document.getElementById(i)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var st={on:false,busy:false,data:null,month:"",from:"",to:"",centre:"",status:"",tenure:"",q:"",sort:{k:"sales",d:-1},timer:0,err:"",gen:0,srcAt:"",stale:false};
var css=document.createElement("style");
css.textContent='#agt{display:none;--p1:#7c3aed;--p2:#06b6d4;--p3:#f59e0b;--p4:#10b981;--p5:#ec4899}body.agtOn #agt{display:block}body.agtOn .mn>:not(#agt){display:none!important}body.agtOn #tabs button.on:not(#agtBtn){background:transparent!important;box-shadow:none!important}body.agtOn #tabs button#agtBtn{background:#ffffff26!important;box-shadow:inset 3px 0 #fff!important;color:#fff!important}'
+'body.agtOn main{max-width:none!important;width:100%!important;margin:0!important;box-sizing:border-box}body.agtOn .app{max-width:none!important;margin-left:0!important;margin-right:0!important}'
+'#agt *{box-sizing:border-box}#agt .hd{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-bottom:14px}#agt .hd h2{margin:0;font-size:1.35rem;flex:1 1 260px;line-height:1.25}#agt .hd h2 small{display:block;font-size:.78rem;font-weight:500;color:var(--mute);margin-top:3px}'
+'#agt .flt{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px 12px;align-items:end;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--card);margin-bottom:14px}#agt .flt label{display:block;font-size:.7rem;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--mute);margin-bottom:4px}#agt .flt select,#agt .flt input{width:100%;height:38px;padding:0 10px;font:inherit;font-size:.88rem;border-radius:10px;border:1px solid var(--line);background:var(--inp,var(--card));color:var(--ink)}'
+'#agt .btn{height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.86rem;font-weight:600;cursor:pointer;white-space:nowrap}#agt .btn:hover{border-color:var(--p1)}#agt .btn.pri{background:linear-gradient(135deg,var(--p1),var(--p5));color:#fff;border-color:transparent}'
+'#agt .agkp{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:12px;margin-bottom:14px}#agt .agk{position:relative;overflow:hidden;padding:14px 16px;border-radius:14px;background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c,var(--p1))}#agt .agk .e{position:absolute;right:10px;top:8px;font-size:1.5rem;opacity:.9}#agt .agk b{display:block;font-size:1.7rem;line-height:1.15;color:var(--ink);font-variant-numeric:tabular-nums}#agt .agk span{display:block;margin-top:4px;font-size:.78rem;font-weight:600;color:var(--mute)}#agt .agk small{display:block;margin-top:2px;font-size:.72rem;color:var(--mute)}'
+'#agt .fn{display:flex;flex-wrap:wrap;gap:0;margin-bottom:14px;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:var(--card)}#agt .fs{flex:1 1 150px;padding:12px 14px;position:relative;min-width:0}#agt .fs i{position:absolute;left:0;bottom:0;height:5px;background:var(--c);border-radius:0 4px 0 0}#agt .fs b{font-size:1.25rem;display:block;font-variant-numeric:tabular-nums}#agt .fs span{font-size:.76rem;color:var(--mute);font-weight:600}#agt .fs em{display:block;font-style:normal;font-size:.72rem;margin-top:2px;color:var(--c);font-weight:700}'
+'#agt .agbx li b i{display:inline-block;font-style:normal;min-width:52px;text-align:right}#agt .agbx li.agch{font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;opacity:.65;border-bottom:1px solid var(--line)}#agt .agbx li.agch b{font-weight:700}#agt .xt{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:14px}#agt .agbx{padding:14px 16px;border-radius:14px;background:var(--card);border:1px solid var(--line);min-width:0}#agt .agbx h3{margin:0 0 8px;font-size:.95rem}#agt .agbx h3{display:block;width:100%}#agt .agbx ol{display:block;width:100%;margin:0;padding:0;list-style:none}#agt .agbx li{display:flex;width:100%;margin:0;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed var(--line);font-size:.84rem}#agt .agbx li:last-child{border:0}#agt .agbx li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#agt .agbx li b{font-variant-numeric:tabular-nums}#agt .agbx li small{color:var(--mute)}'
+'#agt .agtw{border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:auto;max-height:640px}#agt table{border-collapse:separate;border-spacing:0;width:100%;font-size:.8rem}#agt th{position:sticky;top:0;z-index:2;background:var(--th,var(--card));color:var(--ink);text-align:right;padding:8px 7px;white-space:normal;line-height:1.2;vertical-align:bottom;font-size:.68rem;text-transform:uppercase;letter-spacing:.3px;border-bottom:2px solid var(--p1);cursor:pointer;user-select:none}#agt th.l,#agt td.l{text-align:left}#agt td{padding:7px 7px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--ink)}#agt tbody tr:hover td{background:color-mix(in srgb,var(--p1) 8%,transparent)}'
+'#agt td.a{font-weight:700;max-width:160px;overflow:hidden;text-overflow:ellipsis}#agt tr.tot td{position:sticky;bottom:0;z-index:2;background:var(--th,var(--card));font-weight:800;border-top:2px solid var(--p1);border-bottom:0}#agt .pl{display:inline-block;padding:2px 9px;border-radius:99px;font-size:.72rem;font-weight:700}#agt .pl.on{background:#10b98126;color:#10b981}#agt .pl.off{background:#ef444426;color:#ef4444}#agt .pl.na{background:#94a3b833;color:var(--mute)}'
+'#agt .cv{display:inline-block;min-width:54px;padding:2px 8px;border-radius:8px;font-weight:700}#agt .cv.h{background:#10b98126;color:#10b981}#agt .cv.m{background:#f59e0b26;color:#f59e0b}#agt .cv.z{background:#ef444426;color:#ef4444}#agt .mu{color:var(--mute)}#agt .gd{color:#10b981;font-weight:800}#agt .note{margin:10px 2px;font-size:.76rem;color:var(--mute);line-height:1.5}#agt .bad{padding:12px 14px;border-radius:12px;border:1px solid #ef4444;color:#ef4444;margin-bottom:12px;font-weight:600}#agt .empty{padding:40px 16px;text-align:center;color:var(--mute)}#agt .arr{opacity:.55;margin-left:3px;font-size:.7rem}'
+'@media(max-width:640px){#agt .flt{grid-template-columns:1fr 1fr}#agt .agk b{font-size:1.35rem}#agt td.a{max-width:150px}}';
document.head.appendChild(css);
var host=document.querySelector(".mn"),root=document.createElement("div");root.id="agt";host.appendChild(root);
var btn=document.createElement("button");btn.id="agtBtn";btn.textContent="Agent Growth Tracker";btn.style.display="none";$("tabs").appendChild(btn);
btn.onclick=function(e){e.stopPropagation();show()};
$("tabs").addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(b&&b!==btn)hide()},true);
function hide(){st.on=false;document.body.classList.remove("agtOn");clearTimeout(st.timer)}
function show(){st.on=true;document.body.classList.add("agtOn");[].forEach.call($("tabs").children,function(b){if(b!==btn)b.classList.remove("on")});btn.classList.add("on");window.scrollTo(0,0);if(!st.data){root.innerHTML='<div class="empty">⏳ Loading Agent Growth Tracker...</div>';setTimeout(function(){if(st.on&&!st.data&&st.busy){var e=root.querySelector('.empty');if(e)e.innerHTML='⏳ Sheets are slow right now - still reading. It can take up to 30 seconds.'}},8000)}load()}
document.addEventListener("visibilitychange",function(){if(st.on&&!document.hidden)load()});
(function chk(n){var me=window.__ME||null;var can=function(){try{return !!ME&&(ME.owner||ME.pages.indexOf("agent_funnel")>=0)}catch(e){return false}};if(can()){btn.style.display="";return}if(n<40)setTimeout(function(){chk(n+1)},500)})(0);
function cname(c){return String(c||"").replace(/\b\w/g,function(x){return x.toUpperCase()})}
function load(){clearTimeout(st.timer);if(!st.on||st.busy||document.hidden)return;st.busy=true;var gen=++st.gen,inp=function(p,c){return {month:st.month,from:st.from,to:st.to,part:p,centre:c}};
 clearTimeout(st.wd);st.wd=setTimeout(function(){try{if(gen!==st.gen||st.data)return;st.busy=false;st.err="The sheets did not answer in time. Press Refresh data to try again.";if(st.on)draw()}catch(e){}},12000);
 var fail=function(e){if(gen!==st.gen)return;clearTimeout(st.wd);st.busy=false;st.err=String(e&&e.message||e);if(st.on){draw();st.timer=setTimeout(function(){if(document.hidden)return;load()},180000)}};
 var call=function(p,c,ok,n){gsr.withSuccessHandler(ok).withFailureHandler(function(e){if((n||0)<2&&gen===st.gen)setTimeout(function(){call(p,c,ok,(n||0)+1)},1500*((n||0)+1));else fail(e)}).getAgentFunnel(inp(p,c))};
 var BP=null,LP=null,CP={},CW=null,warn=[];
 var buildRows=function(){var rows={};var get=function(c,a){var k=c+"|"+String(a).trim().toLowerCase().replace(/\s+/g," ");return rows[k]||(rows[k]={c:c,a:String(a).trim(),st:"",tn:"",tm:"",lead:0,pros:0,sales:0,dc:0,tgt:0,int:0,paid:0,ptot:0})};
  if(BP){if(Array.isArray(BP.roster))BP.roster.forEach(function(r){var o=get(r[0],r[1]);o.st=r[2];o.tn=(/^#/.test(String(r[3]==null?"":r[3]).trim())?"\u2014":r[3]);o.tm=r[4];if(r[5])o.tl=1});if(Array.isArray(BP.sales))BP.sales.forEach(function(r){get(r[0],r[1]).sales+=r[2]})}
  if(LP){if(Array.isArray(LP.lead))LP.lead.forEach(function(r){get(r[0],r[1]).lead+=r[2]})}
  Object.keys(CP).forEach(function(c){if(!CP[c]||!Array.isArray(CP[c].pros))return;CP[c].pros.forEach(function(r){var o=get(r[0],r[1]);o.pros+=r[2];o.dc+=r[3];o.tgt+=r[4];o.int+=r[6]||0;o.paid+=r[7]||0;o.ptot+=r[8]||0;if(r[5])o.tl=1})});
  return rows};
 var at=function(){var a=[];if(BP&&BP.readAt)a.push(BP.readAt);if(LP&&LP.readAt)a.push(LP.readAt);Object.keys(CP).forEach(function(c){if(CP[c].readAt)a.push(CP[c].readAt)});return a};
 var finish=function(){if(gen!==st.gen)return;clearTimeout(st.wd);var rows;try{rows=buildRows()}catch(_e){st.busy=false;st.err="AGT data shape error: "+String((_e&&_e.message)||_e);if(st.on)draw();return}var out=Object.keys(rows).map(function(k){return rows[k]}).filter(function(o){if(o.tl)return true;return o.lead||o.sales||o.pros||o.dc||o.tgt||o.st==="Active"});var tlD={lead:0,dc:0,pros:0,tgt:0,n:0};Object.keys(rows).forEach(function(k){var o=rows[k];if(o.tl&&!o.sales){tlD.n++;tlD.lead+=o.lead;tlD.dc+=o.dc;tlD.pros+=o.pros;tlD.tgt+=o.tgt}});window.__agTLD=tlD;window.__agTL=Object.keys(rows).map(function(k){return rows[k]}).filter(function(o){return o.tl}).map(function(o){return o.a+"|"+o.c+"|L"+o.lead+" P"+o.pros+" DC"+o.dc+" S"+o.sales+" T"+o.tgt}).join("; ");
   if(warn.length&&st.data&&st.data.month===BP.month){st.busy=false;st.err=warn.join(", ")+". Showing the last complete data (NOT the latest)";draw();st.timer=setTimeout(function(){if(document.hidden)return;load()},180000);return}
   st.busy=false;st.err=warn.length?warn.join(", ")+". Prospect, DC and Target totals are incomplete":"";
   st.data={month:BP.month,monthLabel:BP.monthLabel,months:BP.months,from:BP.from,to:BP.to,rows:out,warn:[],readAt:at().sort()[0],noPros:!BP.centres.length,dateNote:(BP.from||BP.to)?"Date range applies to Lead Count and Sales. Prospect Count, DC Count and Target are month totals from the Prospect sheets.":""};
   st.month=BP.month;st.srcAt=st.data.readAt;st.stale=false;if(st.on){draw();st.timer=setTimeout(function(){if(document.hidden)return;load()},180000)}};
 var started=false;
 var startCentres=function(){if(started||gen!==st.gen)return;started=true;var cs=(BP&&Array.isArray(BP.centres))?BP.centres.slice():[];CW=cs.slice();
  var check=function(){if(gen!==st.gen)return;var ok=cs.every(function(c){return !!CP[c]});if(ok)finish()};
  var tries={};
  cs.forEach(function(c){var go=function(n){
   gsr.withSuccessHandler(function(p){if(gen!==st.gen)return;CP[c]=p;(p.err||[]).forEach(function(x){if(warn.indexOf("Prospect data not read for "+x)<0)warn.push("Prospect data not read for "+x)});check()})
    .withFailureHandler(function(e){if(gen!==st.gen)return;tries[c]=(tries[c]||0)+1;if(tries[c]<=3){setTimeout(function(){go(tries[c])},4000*tries[c]);return}if(warn.indexOf("Prospect data not read for "+c)<0)warn.push("Prospect data not read for "+c);CP[c]=CP[c]||{pros:[],err:[]};check()}).getAgentFunnel(inp("pros",c))};
   go(0)})};
 var onBase=function(b){if(gen!==st.gen||!b)return;BP=b;if(LP)startCentres()};
 var onLead=function(l){if(gen!==st.gen||!l)return;LP=l;if(BP)startCentres()};
 try{gsr.withSuccessHandler(function(v){if(gen!==st.gen)return;
  try{if(v&&v.prosTotals){window.__agtTotals=v.prosTotals}}catch(_pt){}try{if(v&&v.base&&v.lead&&v.pros){BP=v.base;LP=v.lead;Object.keys(v.pros).forEach(function(k){if(v.pros[k])CP[k]=v.pros[k]});startCentres();return}}catch(e){}
  call("base","",onBase);call("lead","",onLead)}).withFailureHandler(function(){call("base","",onBase);call("lead","",onLead)}).getAgentFunnel({month:"",from:"",to:"",part:"all",centre:""})}catch(_e){st.busy=false;st.err="AGT load error: "+String((_e&&_e.message)||_e);clearTimeout(st.wd);if(st.on)draw()}}
function n0(x){return Number(x||0).toLocaleString("en-IN")}
function pc(a,b){return b>0?(a/b*100):0}
function f2(x){return (Math.round(x*100)/100).toString()}
function calc(r){r.conv=r.lead>0?r.sales/r.lead:0;r.dts=r.sales>0?r.dc/r.sales:0;r.req=r.tgt*r.dts;return r}
function filtered(){var d=st.data,q=st.q.toLowerCase();return d.rows.map(function(r){return calc(Object.assign({},r))}).filter(function(r){return(!st.centre||r.c===st.centre)&&(!st.status||(st.status==="Unknown"?!r.st:r.st===st.status))&&(!st.tenure||r.tn===st.tenure)&&(!q||r.a.toLowerCase().indexOf(q)>=0)})}
function sortRows(rs){var k=st.sort.k,dr=st.sort.d;return rs.sort(function(a,b){var x=a[k],y=b[k];if(typeof x==="string"){x=x.toLowerCase();y=String(y).toLowerCase();return x<y?-dr*-1:x>y?dr*-1:0}return (x-y)*dr||(a.a<b.a?-1:1)})}
function opts(vals,sel,all){return '<option value="">'+all+'</option>'+vals.map(function(v){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(v)+'</option>'}).join("")}
function mlabel(m){var p=m.split("-");return MN[+p[1]-1]+" "+p[0]}
function draw(){var d=st.data;if(!d){root.innerHTML='<div class="bad">Could not load Agent Growth Tracker: '+esc(st.err)+'</div>';return}
 var all=d.rows,cen=Array.from(new Set(all.map(function(r){return r.c}))).sort(),ten=Array.from(new Set(all.map(function(r){return r.tn}).filter(Boolean))).sort();
 var rs=sortRows(filtered()),T={lead:0,pros:0,sales:0,dc:0,tgt:0,req:0,int:0,paid:0};rs.forEach(function(r){T.int+=r.int;T.paid+=r.paid;T.lead+=r.lead;T.pros+=r.pros;T.sales+=r.sales;T.dc+=r.dc;T.tgt+=r.tgt;T.req+=r.req});
 /* build 276b: with no filters on, the prospect-side tiles use the Prospect page's own totals
    (grand total minus inactive rows) so the two pages can never disagree. */
 /* build 290b (31 Dec): use the sheet's own prospect totals whenever the filters exclude nobody. The old test also required the status filter to be empty, and the page starts on Active, so the tiles fell back to a row sum and disagreed with the Prospect page. */
 var _PT=d.prosTotals||window.__agtTotals;/* build 293b (31 Dec): the tiles show the Prospect page's own sheet totals, but ONLY when every centre answered. prosTotals is a sum of four independent sheet reads; a failed centre used to shrink it silently, so a partial total is never shown. */if(_PT&&_PT.centresExpected>0&&_PT.centresRead===_PT.centresExpected){T.pros=_PT.pros;T.dc=_PT.dc;T.tgt=_PT.com;T.paid=_PT.mtd;T.int=_PT.int;if(_PT.leads)T.lead=_PT.leads;T.req=T.tgt*(T.sales>0?T.dc/T.sales:0);}window.__agSub=mlabel(st.month||"")+" | "+rs.filter(function(r){return !r.tl}).length+" agents match filters";var sb=$("sub");if(sb)sb.textContent=window.__agSub;
 var mfrom=d.month+"-01",mto=d.month+"-31",h="";
 if(st.err)h+='<div class="bad">⚠ Could not refresh just now ('+esc(st.err)+'). Showing the last data that loaded.</div>';
 if(st.stale)h+='<div class="bad">⚠ STALE DATA, NOT LIVE. Showing data last read at '+esc(new Date(st.srcAt).toLocaleTimeString())+'.</div>';
 if(d.noPros)h+='<div class="bad" style="border-color:#f59e0b;color:#b45309">ℹ No Prospect sheet is connected for '+esc(d.monthLabel)+', so Prospect Count, DC Count, Target and Required DC show 0 for this month.</div>';
 (d.warn||[]).forEach(function(w){h+='<div class="bad">⚠ '+esc(w)+'. Prospect, DC and Target totals may be incomplete. Retrying in a minute.</div>'});
 h+='<div class="hd"><h2>🚀 Agent Growth Tracker<small>Leads → Prospects → DCs → Sales, per agent · '+esc(d.monthLabel)+(d.from||d.to?' · '+esc(d.from||"start")+' to '+esc(d.to||"end")+' (Prospect, DC and Target stay full month)':' · full month')+'</small></h2><button class="btn" id="agx">⬇ Excel</button><button class="btn pri" id="agr">🔄 Refresh</button></div>';
 h+='<div class="flt"><div><label>📅 Month</label><select id="agm">'+d.months.map(function(m){return '<option value="'+m+'"'+(m===d.month?' selected':'')+'>'+mlabel(m)+'</option>'}).join("")+'</select></div>'
  +'<div><label>From date</label><input type="date" id="agf" min="'+mfrom+'" max="'+mto+'" value="'+esc(st.from)+'"></div><div><label>To date</label><input type="date" id="agt2" min="'+mfrom+'" max="'+mto+'" value="'+esc(st.to)+'"></div>'
  +'<div><label>🏢 Centre</label><select id="agc">'+opts(cen.map(function(c){return c}),st.centre,"All centres").replace(/>([a-z ]+)<\/option>/g,function(m,x){return ">"+cname(x)+"</option>"})+'</select></div>'
  +'<div><label>🟢 Status</label><select id="ags">'+opts(["Active","Inactive","Unknown"],st.status,"All status")+'</select></div>'
  +'<div><label>⏳ Tenure</label><select id="agt3">'+opts(ten,st.tenure,"All tenure")+'</select></div>'
  +'<div><label>🔎 Agent</label><input id="agq" type="search" placeholder="Search name" value="'+esc(st.q)+'"></div><div><button class="btn" id="agz" style="width:100%">✖ Reset</button></div></div>'
  +'<p class="note" style="margin:8px 0 0">Agent count includes inactive; leads, DCs and sales are all-status totals.'
 +(T.paid>T.sales?(' Prospect paid '+T.paid+' vs Sales ledger '+T.sales+': '+(T.paid-T.sales)+' sale ledger me nahi aayi (Prospect sheet me paid hai, Sales File me entry nahi).'):'')
 +'</p>';
 var gap=T.req-T.dc;
 h+='<div class="agkp"><div class="agk" style="--c:#7c3aed" data-open="agents" title="Click to see these agents"><i class="e">🧑‍💼</i><b>'+n0(rs.filter(function(r){return !r.tl}).length)+'</b><span>Agents shown</span></div><div class="agk" style="--c:#06b6d4" data-open="lead" title="Click to see agents with leads"><i class="e">📥</i><b>'+n0(T.lead)+'</b><span>Lead Count</span></div><div class="agk" style="--c:#f59e0b" data-open="pros" title="Click to see agents with prospects"><i class="e">🎯</i><b>'+n0(T.pros)+'</b><span>Prospect Count</span></div><div class="agk" style="--c:#0ea5e9" data-open="int" title="Click to see agents with Interested prospects"><i class="e">👀</i><b>'+n0(T.int)+'</b><span>Interested</span><small>from Lead Status</small></div><div class="agk" style="--c:#22c55e" data-open="paid" title="Click to see agents with Paid prospects"><i class="e">✅</i><b>'+n0(T.paid)+'</b><span>Paid</span><small>from Lead Status</small></div><div class="agk" style="--c:#ec4899" data-open="dc" title="Click to see agents with DCs"><i class="e">📞</i><b>'+n0(T.dc)+'</b><span>DC Count</span></div><div class="agk" style="--c:#10b981" data-open="sales" title="Click to see agents with sales"><i class="e">💰</i><b>'+n0(T.sales)+'</b><span>Sales</span></div><div class="agk" style="--c:#6366f1" data-open="conv" title="Click to see agents with leads, best conversion first"><i class="e">📈</i><b>'+f2(pc(T.sales,T.lead))+'%</b><span>Sales Conversion</span><small>Sales / Lead</small></div><div class="agk" style="--c:#ef4444" data-open="tgt" title="Click to see agents with a target"><i class="e">🏁</i><b>'+n0(T.tgt)+'</b><span>Target</span><small>Required DC '+f2(Math.round(T.req*10)/10)+'</small></div></div>';
 var mx=Math.max(T.lead,1);
 function stp(lbl,v,c,sub,ok){return '<div class="fs" data-open="'+ok+'" title="Click to see the matching agents" style="--c:'+c+'"><span>'+lbl+'</span><b>'+n0(v)+'</b><em>'+sub+'</em><i style="width:'+Math.max(4,Math.round(v/mx*100))+'%"></i></div>'}
 h+='<div class="fn">'+stp("📥 Leads",T.lead,"#06b6d4","100%","lead")+stp("🎯 Prospects",T.pros,"#f59e0b",f2(pc(T.pros,T.lead))+"% of leads","pros")+stp("📞 DCs",T.dc,"#ec4899",f2(pc(T.dc,T.lead))+"% of leads","dc")+stp("💰 Sales",T.sales,"#10b981",f2(pc(T.sales,T.dc))+"% of DCs","sales")+'</div>';
 var top=rs.filter(function(r){return r.sales>0}).sort(function(a,b){return b.sales-a.sales||b.conv-a.conv}).slice(0,5),push=rs.filter(function(r){return r.lead>=10&&r.sales===0&&r.st!=="Inactive"&&!/^unass/i.test(r.a)}).sort(function(a,b){return b.lead-a.lead}).slice(0,5);
 var sc0=st.centre;st.centre="";var rsA=filtered();st.centre=sc0;var byc={};rsA.forEach(function(r){var o=byc[r.c]||(byc[r.c]={lead:0,sales:0,dc:0});o.lead+=r.lead;o.sales+=r.sales;o.dc+=r.dc});
 h+='<div class="xt"><div class="agbx"><h3>🏆 Top Sales <small class="mu">(sales this view · click a name)</small></h3><ol>'+(top.length?top.map(function(r,i){return '<li class="clk" data-c="'+esc(r.c)+'" data-a="'+esc(r.a)+'" title="Click for details"><span>'+["🥇","🥈","🥉","4.","5."][i]+' '+esc(r.a)+' <small>'+esc(cname(r.c))+'</small></span><b>'+r.sales+' <small>'+(r.sales===1?'sale':'sales')+'</small></b></li>'}).join(""):'<li><span class="mu">No sales in this view</span></li>')+'</ol></div>'
  +'<div class="agbx"><h3>🔥 Needs a push <small class="mu">(10+ leads, 0 sales)</small></h3><ol>'+(push.length?push.map(function(r){return '<li class="clk" data-c="'+esc(r.c)+'" data-a="'+esc(r.a)+'" title="Click for details"><span>'+esc(r.a)+' <small>'+esc(cname(r.c))+'</small></span><b>'+r.lead+' <small>leads</small></b></li>'}).join(""):'<li><span class="mu">Everyone with 10+ leads has a sale 🎉</span></li>')+'</ol></div>'
  +'<div class="agbx"><h3>🏢 By centre <small class="mu">(click to see agents)</small></h3><ol><li class="agch"><span>Centre</span><b><i>Sales</i><i>Leads</i><i>Conv</i></b></li>'+Object.keys(byc).sort().map(function(c){var o=byc[c];return '<li class="clk'+(st.centre===c?' on':'')+'" data-open="centre" data-cen="'+esc(c)+'" title="Click to see the agents of this centre"><span>'+esc(cname(c))+'</span><b><i>'+o.sales+'</i><i>'+n0(o.lead)+'</i><i>'+f2(pc(o.sales,o.lead))+'%</i></b></li>'}).join("")+'</ol></div></div>';
 var cols=[["a","Agent",1],["st","Status",1],["c","Center",1],["tn","Tenure",1],["m","Months",1],["lead","Lead Count"],["pros","Prospect Count"],["int","Interested"],["paid","Paid"],["sales","Sales"],["dc","DC Count"],["conv","Sales Conversion %"],["dts","DC To Sale"],["tgt","Target"],["req","Required DC"]];
 h+='<div class="agtw"><table><thead><tr><th class="l" style="cursor:default">#</th>'+cols.map(function(c){if(c[0]==="m")return '<th class="l" style="cursor:default">'+c[1]+'</th>';return '<th class="'+(c[2]?'l':'')+'" data-k="'+c[0]+'" title="Click to sort">'+c[1]+(st.sort.k===c[0]?'<span class="arr">'+(st.sort.d>0?'▲':'▼')+'</span>':'<span class="arr s0">⇅</span>')+'</th>'}).join("")+'</tr></thead><tbody>';
 if(!rs.length)h+='<tr><td colspan="16" class="empty">🔍 No agents match these filters</td></tr>';
 rs.forEach(function(r,i){var cv=r.conv*100,cc=r.sales===0?"z":cv>=2?"h":"m";var pl=r.st==="Active"?'<span class="pl on">● Active</span>':r.st==="Inactive"?'<span class="pl off">● Inactive</span>':'<span class="pl na">Not in roster</span>';
  h+='<tr><td class="l mu">'+(i+1)+'</td><td class="l a agn" data-c="'+esc(r.c)+'" data-a="'+esc(r.a)+'" title="Click for '+esc(r.a)+'\'s funnel and prospects">'+esc(r.a)+(r.tl?' <span class="pl" style="background:#ede9fe;color:#5b21b6;margin-left:6px">TL row</span>':'')+'</td><td class="l">'+pl+'</td><td class="l">'+esc(cname(r.c))+'</td><td class="l">'+(r.tn?esc(r.tn):'<span class="mu">-</span>')+'</td><td class="l">'+esc(d.monthLabel)+'</td><td>'+n0(r.lead)+'</td><td class="agpc" data-c="'+esc(r.c)+'" data-a="'+esc(r.a)+'" title="Click to see this agent\'s prospects">'+n0(r.pros)+'</td><td>'+n0(r.int)+'</td><td>'+n0(r.paid)+'</td><td class="'+(r.sales>0?'gd':'')+'">'+n0(r.sales)+'</td><td>'+n0(r.dc)+'</td><td><span class="cv '+cc+'">'+f2(cv)+'%</span></td><td>'+(r.sales>0?f2(Math.round(r.dts*100)/100):'<span class="mu">0</span>')+'</td><td>'+(r.tgt?n0(r.tgt):'<span class="mu">-</span>')+'</td><td>'+(r.req?f2(Math.round(r.req*10)/10):'<span class="mu">0</span>')+'</td></tr>'});
 h+='<tr class="tot"><td class="l"></td><td class="l">Total</td><td class="l"></td><td class="l"></td><td class="l"></td><td class="l"></td><td>'+n0(T.lead)+'</td><td>'+n0(T.pros)+'</td><td>'+n0(T.int)+'</td><td>'+n0(T.paid)+'</td><td>'+n0(T.sales)+'</td><td>'+n0(T.dc)+'</td><td>'+f2(pc(T.sales,T.lead))+'%</td><td>'+(T.sales>0?f2(Math.round(T.dc/T.sales*100)/100):'0')+'</td><td>'+n0(T.tgt)+'</td><td>'+f2(Math.round(T.req*10)/10)+'</td></tr></tbody></table></div>';
 h+='<p class="note">'+(window.__agTLD&&window.__agTLD.n&&(window.__agTLD.lead||window.__agTLD.dc||window.__agTLD.pros)?'TL rows are shown with a "TL row" badge and are not counted as agents ('+window.__agTLD.lead+' leads, '+window.__agTLD.pros+' prospects, '+window.__agTLD.dc+' DCs sit on TL names), so Lead Count can be that much lower than the Lead Report. ':'')+'Lead Count = new + repeat leads from the lead sheet. Sales = Sales Report ledger. Prospect Count, DC Count and Target (Committed Number) come from the Prospect sheets and include inactive counselors, so they can be higher than the Prospect page cards, which count active counselors only. Sales Conversion % = Sales / Lead Count. DC To Sale = DC Count / Sales. Required DC = Target × DC To Sale (0 when there are no sales yet). '+esc(d.dateNote||"")+'<br>Sheet last read: '+esc(new Date(st.srcAt||d.readAt).toLocaleString())+' · Auto-refresh: daily at 11:30 IST.</p>';
 var keep=document.activeElement&&document.activeElement.id,pos=keep==="agq"?document.activeElement.selectionStart:0;
 root.innerHTML=h;wire();if(keep==="agq"){var q=$("agq");q.focus({preventScroll:true});q.setSelectionRange(pos,pos)}}

var mcss=document.createElement("style");mcss.textContent='#agt .agk{padding:10px 12px 12px!important}#agt .agk .e{position:static!important;display:block;font-size:1.1rem!important;margin-bottom:2px;line-height:1.2}#agt .agk b{font-size:1.3rem!important}#agt .clk,#agt .agk[data-open],#agt .fs[data-open],#agt td.agn,#agt td.agpc{cursor:pointer}#agt .agk[data-open]:hover,#agt .fs[data-open]:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.18)}#agt .agk[data-open],#agt .fs[data-open]{transition:transform .15s,box-shadow .15s}#agt .arr.s0{opacity:.28;font-size:.62rem}#agmodal tr.agl{cursor:pointer}#agmodal tr.agl:hover td{background:rgba(124,58,237,.10)}#agt li.clk:hover{background:rgba(124,58,237,.10);border-radius:8px}#agt li.clk.on{background:rgba(124,58,237,.18);border-radius:8px}#agt td.agn:hover{color:#7c3aed;text-decoration:underline}#agt td.agpc{color:#b45309;font-weight:700;text-decoration:underline dotted}#agmodal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px}#agmodal[hidden]{display:none}#agmodal .agmc{position:relative;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:18px 20px;max-width:980px;width:100%;max-height:88vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.4)}#agmodal h3{margin:0 40px 12px 0;font-size:1.15rem}#agmodal h3 small,#agmodal h4 small{font-weight:500;color:var(--mute);font-size:.75rem}#agmodal h4{margin:16px 0 8px;font-size:.95rem}#agmodal .agmx{position:absolute;top:12px;right:14px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:1rem}#agmodal .agmg{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px}#agmodal .agmb{border:1px solid var(--line);border-top:3px solid var(--c);border-radius:10px;padding:8px 10px}#agmodal .agmb b{display:block;font-size:1.15rem}#agmodal .agmb span{font-size:.72rem;color:var(--mute)}#agmodal .mu{color:var(--mute);font-size:.85rem}#agmodal .agmt{overflow:auto;max-height:42vh;border:1px solid var(--line);border-radius:10px}#agmodal table{border-collapse:collapse;width:100%;font-size:.78rem}#agmodal th{position:sticky;top:0;background:var(--card);text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);font-size:.68rem;text-transform:uppercase;color:var(--mute);white-space:nowrap}#agmodal td,#agmodal th{text-align:left!important}#agmodal td{padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}#agmodal td.gd{color:#16a34a;font-weight:700}#agmodal td.bl{color:#0284c7;font-weight:700}#agmodal .note{font-size:.72rem;color:var(--mute);margin:8px 0 0}#agmodal .agmb[data-plf]{cursor:pointer;transition:transform .15s,box-shadow .15s}#agmodal .agmb[data-plf]:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.18)}#agmodal .agmb.on{outline:2px solid var(--c);outline-offset:-1px}#agmodal th[data-plk]{cursor:pointer;user-select:none}#agmodal th[data-plk]:hover{color:var(--ink)}#agmodal .plchip{font-size:.75rem;color:var(--mute);margin:0 0 6px}#agmodal .plchip a{color:#7c3aed}#agmodal .bad{border:1px solid #ef4444;color:#ef4444;padding:8px 10px;border-radius:10px;font-size:.8rem}';document.head.appendChild(mcss);
var mdl=document.createElement("div");mdl.id="agmodal";mdl.hidden=true;document.body.appendChild(mdl);
function closeAg(){mdl.hidden=true;mdl.innerHTML=""}
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!mdl.hidden)closeAg()});
mdl.onclick=function(e){if(e.target===mdl||(e.target.classList&&e.target.classList.contains("agmx"))){closeAg();return}
 var cl=e.target.closest&&e.target.closest("[data-plclear]");if(cl){e.preventDefault();plSt.f=null;renderPlist();return}
 var pf=e.target.closest&&e.target.closest(".agmb[data-plf]");if(pf){var f=pf.getAttribute("data-plf");plSt.f=(f==="all"||plSt.f===f)?null:f;renderPlist();return}
 var pk=e.target.closest&&e.target.closest("th[data-plk]");if(pk){var k=+pk.getAttribute("data-plk");if(plSt.k===k)plSt.d*=-1;else{plSt.k=k;plSt.d=1}renderPlist();return}};
function openList(kind,cc){
 var d=st.data;if(!d)return;
 var sv=st.centre;st.centre="";var rs0=filtered();st.centre=sv;
 var DEF={
  agents:{t:"🧑‍💼 Agents",f:function(r){return true},m:function(r){return 0},cols:[["lead","Leads"],["pros","Prospects"],["dc","DCs"],["sales","Sales"]]},
  lead:{t:"📥 Lead Count",f:function(r){return r.lead>0},m:function(r){return r.lead},cols:[["lead","Leads"],["sales","Sales"]]},
  pros:{t:"🎯 Prospect Count",f:function(r){return r.pros>0},m:function(r){return r.pros},cols:[["pros","Prospects"],["dc","DCs"],["sales","Sales"]]},
  int:{t:"👀 Interested",f:function(r){return r.int>0},m:function(r){return r.int},cols:[["int","Interested"],["paid","Paid"],["pros","Prospects"]]},
  paid:{t:"✅ Paid",f:function(r){return r.paid>0},m:function(r){return r.paid},cols:[["paid","Paid"],["int","Interested"],["pros","Prospects"]]},
  dc:{t:"📞 DC Count",f:function(r){return r.dc>0},m:function(r){return r.dc},cols:[["dc","DCs"],["sales","Sales"],["tgt","Target"]]},
  sales:{t:"💰 Sales",f:function(r){return r.sales>0},m:function(r){return r.sales},cols:[["sales","Sales"],["lead","Leads"],["conv","Conv %"]]},
  conv:{t:"📈 Sales Conversion",f:function(r){return r.lead>0},m:function(r){return r.conv},cols:[["conv","Conv %"],["sales","Sales"],["lead","Leads"]]},
  tgt:{t:"🏁 Target",f:function(r){return r.tgt>0},m:function(r){return r.tgt},cols:[["tgt","Target"],["req","Required DC"],["dc","DCs"],["sales","Sales"]]},
  centre:{t:"🏢 "+cname(cc),f:function(r){return r.c===cc},m:function(r){return r.sales},cols:[["lead","Leads"],["pros","Prospects"],["dc","DCs"],["sales","Sales"],["conv","Conv %"]]}
 };
 var D=DEF[kind];if(!D)return;
 var list=rs0.filter(function(r){return !r.tl}).filter(D.f).sort(function(a,b){return D.m(b)-D.m(a)||b.sales-a.sales||(a.a<b.a?-1:1)});
 if(kind==="agents")list.sort(function(a,b){return a.a<b.a?-1:1});
 var tot=0;list.forEach(function(r){tot+=D.m(r)});
 var ic=(getComputedStyle(document.body).color.match(/\d+/g)||[0,0,0]).map(Number),dk=(ic[0]*.299+ic[1]*.587+ic[2]*.114)>140;
 function cv(r,kk){if(kk==="conv")return f2(r.conv*100)+"%";if(kk==="req")return f2(Math.round(r.req*10)/10);return n0(r[kk])}
 mdl.hidden=false;
 mdl.innerHTML='<div class="agmc" style="background:'+(dk?'#171426':'#ffffff')+'"><button class="agmx" aria-label="Close">✕</button><h3>'+D.t+' <small>'+esc(d.monthLabel)+' · current filters · '+list.length+' agent'+(list.length===1?'':'s')+(kind==="agents"||kind==="conv"?'':' · total '+n0(tot))+'</small></h3>'
  +(kind==="centre"?'<p style="margin:0 0 10px"><button class="btn" id="aglf">⇩ Filter the table to '+esc(cname(cc))+'</button></p>':'')
  +(list.length?'<div class="agmt" style="max-height:58vh"><table><thead><tr><th>#</th><th>Agent</th><th>Centre</th>'+D.cols.map(function(x){return '<th>'+x[1]+'</th>'}).join("")+'</tr></thead><tbody>'
   +list.map(function(r,i){return '<tr class="agl" data-c="'+esc(r.c)+'" data-a="'+esc(r.a)+'"><td class="mu">'+(i+1)+'</td><td><b>'+esc(r.a)+'</b></td><td>'+esc(cname(r.c))+'</td>'+D.cols.map(function(x){return '<td class="'+((x[0]==="sales"&&r.sales>0)?'gd':'')+'">'+cv(r,x[0])+'</td>'}).join("")+'</tr>'}).join("")
   +'</tbody></table></div><p class="note">Click a name for the full funnel and prospect list.</p>'
  :'<div class="mu">No agents match in the current view.</div>');
 if(kind==="centre"){var fb=document.getElementById("aglf");if(fb)fb.onclick=function(){st.centre=cc;closeAg();draw()}}
 [].forEach.call(mdl.querySelectorAll("tr.agl"),function(tr){tr.onclick=function(){openAg(tr.getAttribute("data-c"),tr.getAttribute("data-a"))}});
}
var plSt={rows:null,f:null,k:null,d:1,readAt:null};
function renderPlist(){var el=document.getElementById("agmp");if(!el||!plSt.rows)return;el.className="";
 var fr=plSt.f?plSt.rows.filter(function(x){var s=String(x[2]||"").toLowerCase();return plSt.f==="int"?(/interested/.test(s)&&!/not/.test(s)):(/^\s*paid\s*$/.test(s))}):plSt.rows;
 var vr=fr.slice();
 if(plSt.k!=null){var k=plSt.k;vr.sort(function(A,B){var a=String(A[k]||""),b=String(B[k]||""),c=0,da=Date.parse(a.replace(/\//g," ")),db=Date.parse(b.replace(/\//g," ")),na=parseFloat(a.replace(/[^\d.\-]/g,"")),nb=parseFloat(b.replace(/[^\d.\-]/g,""));if(!isNaN(da)&&!isNaN(db)&&da!==db)c=da-db;else if(/\d/.test(a)&&/\d/.test(b)&&!isNaN(na)&&!isNaN(nb)&&na!==nb)c=na-nb;else{var al=a.toLowerCase(),bl=b.toLowerCase();c=al<bl?-1:al>bl?1:0}return c*plSt.d})}
 var ah=function(k,l){var on=plSt.k===k;return '<th data-plk="'+k+'">'+l+' <span style="font-size:.62rem;'+(on?'':'opacity:.45')+'">'+(on?(plSt.d>0?'▲':'▼'):'⇅')+'</span></th>'};
 el.innerHTML=(plSt.f?'<div class="plchip">Showing <b>'+fr.length+'</b> of '+plSt.rows.length+' rows — '+(plSt.f==="int"?"Interested":"Paid")+' · <a href="#" data-plclear="1">clear filter ✕</a></div>':'')+'<div class="agmt"><table><thead><tr><th>#</th>'+ah(0,"Client")+ah(1,"Product")+ah(2,"Lead Status")+ah(3,"Expected Payment")+ah(4,"TL")+ah(5,"Created")+ah(6,"Remark")+'</tr></thead><tbody>'+vr.map(function(x,i){var s=String(x[2]||""),sc=/^paid$/i.test(s)?"gd":/interested/i.test(s)?"bl":"";return '<tr><td>'+(i+1)+'</td><td>'+esc(x[0]||"-")+'</td><td>'+esc(x[1]||"-")+'</td><td class="'+sc+'">'+esc(s||"-")+'</td><td>'+esc(x[3]||"-")+'</td><td>'+esc(x[4]||"-")+'</td><td>'+esc(x[5]||"-")+'</td><td>'+esc(x[6]||"-")+'</td></tr>'}).join("")+'</tbody></table></div><p class="note">'+fr.length+' of '+plSt.rows.length+' prospect'+(plSt.rows.length===1?"":"s")+' shown'+(plSt.rows.length>=300?' (first 300 loaded)':'')+'. Read at '+esc(new Date(plSt.readAt).toLocaleTimeString())+'. Click a KPI box above to filter; click a column to sort.</p>';
 [].forEach.call(mdl.querySelectorAll(".agmb[data-plf]"),function(b){b.classList.toggle("on",(b.getAttribute("data-plf")==="all"&&!plSt.f)||b.getAttribute("data-plf")===plSt.f)})}
function openAg(c,a){var d=st.data;if(!d)return;var k=c+"|"+String(a).trim().toLowerCase().replace(/\s+/g," "),r=null;d.rows.forEach(function(x){if(x.c+"|"+x.a.toLowerCase().replace(/\s+/g," ")===k)r=x});if(!r)return;r=calc(Object.assign({},r));
 var box=function(l,v,col,f){return '<div class="agmb"'+(f?' data-plf="'+f+'" title="Click to filter the list below"':'')+' style="--c:'+col+'"><b>'+v+'</b><span>'+l+'</span></div>'};
 var ic=(getComputedStyle(document.body).color.match(/\d+/g)||[0,0,0]).map(Number),dk=(ic[0]*.299+ic[1]*.587+ic[2]*.114)>140;mdl.hidden=false;mdl.innerHTML='<div class="agmc" style="background:'+(dk?'#171426':'#ffffff')+'"><button class="agmx" aria-label="Close">✕</button><h3>'+esc(r.a)+' <small>'+esc(cname(r.c))+(r.tn?' · '+esc(r.tn):'')+(r.st?' · '+esc(r.st):'')+'</small></h3><div class="agmg">'+box("Leads",n0(r.lead),"#06b6d4")+box("Prospect Count",n0(r.pros),"#f59e0b")+box("In Prospect List",n0(r.ptot),"#f97316","all")+box("Interested",n0(r.int),"#0ea5e9","int")+box("Paid",n0(r.paid),"#22c55e","paid")+box("DCs",n0(r.dc),"#ec4899")+box("Sales",n0(r.sales),"#10b981")+box("Conversion",f2(r.conv*100)+"%","#6366f1")+box("Target / Req. DC",n0(r.tgt)+" / "+f2(Math.round(r.req*10)/10),"#ef4444")+'</div><h4>📋 Prospect List <small>('+esc(d.monthLabel)+' sheet, all rows for this agent. Interested and Paid are counted from the Lead Status here. Prospect Count comes from the Committed Number tab, so the two can differ.)</small></h4><div id="agmp" class="mu">⏳ Loading prospects...</div></div>';
 gsr.withSuccessHandler(function(p){var el=document.getElementById("agmp");if(!el||mdl.hidden)return;var rows=p.rows||[];if(!rows.length){el.innerHTML='<div class="mu">No prospects listed for this agent in the Prospect sheet'+(p.err&&p.err.length?' (sheet could not be read just now)':'')+'.</div>';return}
  plSt.rows=rows;plSt.f=null;plSt.k=null;plSt.d=1;plSt.readAt=p.readAt;renderPlist()})
 .withFailureHandler(function(er){var el=document.getElementById("agmp");if(el)el.innerHTML='<div class="bad">Could not load prospects ('+esc(er&&er.message||er)+'). Try again in a minute.</div>'})
 .getAgentFunnel({month:d.month,part:"plist",centre:c,agent:a})}
function wire(){var g=function(i,fn,ev){var e=$(i);if(e)e[ev||"onchange"]=fn};
 g("agm",function(){st.month=this.value;st.from="";st.to="";st.data=null;root.innerHTML='<div class="empty">⏳ Loading '+esc(mlabel(st.month))+'...</div>';st.busy=false;load()});
 var dt=function(){var f=$("agf").value,t=$("agt2").value;if(f&&t&&f>t){var x=f;f=t;t=x}st.from=f;st.to=t;st.busy=false;root.querySelector(".hd small").textContent="Updating...";load()};
 g("agf",dt);g("agt2",dt);
 g("agc",function(){st.centre=this.value.toLowerCase();draw()});g("ags",function(){st.status=this.value;draw()});g("agt3",function(){st.tenure=this.value;draw()});
 g("agq",function(){st.q=this.value;draw()},"oninput");
 g("agz",function(){var m=st.month;st.centre=st.status=st.tenure=st.q="";var hadD=st.from||st.to;st.from=st.to="";if(hadD){st.busy=false;load()}draw()},"onclick");
 g("agr",function(){st.busy=false;load()},"onclick");
 g("agx",function(){try{var rs=sortRows(filtered()),d=st.data,A=[["Agent","Status","Center","Tenure","Months","Lead Count","Prospect Count","Interested","Paid","Sales","DC Count","Sales Conversion %","DC To Sale","Target","Required DC"]];rs.forEach(function(r){A.push([r.a,r.st||"Not in roster",cname(r.c),r.tn,d.monthLabel,r.lead,r.pros,r.int,r.paid,r.sales,r.dc,Math.round(r.conv*10000)/100,Math.round(r.dts*100)/100,r.tgt,Math.round(r.req*10)/10])});var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(A),"Agent Growth Tracker");XLSX.writeFile(wb,"Agent-Growth-Tracker-"+d.month+".xlsx")}catch(e){alert("Excel export failed: "+e.message)}},"onclick");
 root.onclick=function(e){var t=e.target;if(t.closest&&t.closest("th"))return;var op=t.closest&&t.closest("[data-open]");if(op){openList(op.getAttribute("data-open"),op.getAttribute("data-cen"));return}
  window.__openAg=openAg;var ag=t.closest&&t.closest("[data-a]");if(ag){openAg(ag.getAttribute("data-c"),ag.getAttribute("data-a"));return}
  };
 [].forEach.call(root.querySelectorAll("th[data-k]"),function(th){th.onclick=function(){var k=th.dataset.k;if(st.sort.k===k)st.sort.d*=-1;else st.sort={k:k,d:(k==="a"||k==="c"||k==="st"||k==="tn")?1:-1};draw()}})}
})();

/* Malad Sales Command Center page */
(function(){
var $=function(i){return document.getElementById(i)};
var st={on:false,tab:"ov",cap:"",ce:"",sort:{},queueRm:"",msnRm:""};
var css=document.createElement("style");
css.textContent='body.mccCold #mcc .mfbar,body.mccCold #mcc .mhd{display:none!important}body.mccCold #mcc .mccsk{display:block!important}.mccsk{padding:8px 2px}.mccsk .sk{background:linear-gradient(90deg,#eceff4,#f6f8fb,#eceff4);background-size:200% 100%;animation:mccsk 1.1s linear infinite;border-radius:10px;height:74px}.mccsk .sk.w40{width:40%;height:26px;margin-bottom:14px}.mccsk .skrow{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}.mccsk .sk.tall{height:260px}@keyframes mccsk{0%{background-position:200% 0}100%{background-position:-200% 0}}#mcc{display:none;--p1:#7c3aed;--p2:#06b6d4;--p3:#f59e0b;--p4:#10b981;--p5:#ec4899;--p6:#ef4444;--p7:#0ea5e9;--p8:#f97316}body.mccOn #mcc{display:block}body.mccOn .mn>:not(#mcc){display:none!important}body.mccOn #tabs button.on:not(#mccBtn){background:transparent!important;box-shadow:none!important}body.mccOn #tabs button#mccBtn,body.mccOn #tabs button#estBtn{background:#ffffff26!important;box-shadow:inset 3px 0 #fff!important;color:#fff!important}body.mccOn:not(.mccEst) #tabs button#estBtn,body.mccOn.mccEst #tabs button#mccBtn{background:transparent!important;box-shadow:none!important;color:inherit!important}'
+'body.mccOn main{max-width:none!important;width:100%!important;margin:0!important;box-sizing:border-box}body.mccOn .app{max-width:none!important;margin-left:0!important;margin-right:0!important}'
+'#mcc *{box-sizing:border-box}#mcc .mhd{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-bottom:12px}#mcc .mhd h2{margin:0;font-size:1.35rem;flex:1 1 300px;line-height:1.25}#mcc .mhd h2 small{display:block;font-size:.78rem;font-weight:500;color:var(--mute);margin-top:3px}#mcc .mhd h2 .msrc{display:block;font-size:.8rem;font-weight:500;color:var(--ink);margin-top:6px;padding-left:9px;border-left:3px solid var(--p2);line-height:1.35}#mcc .mgt{margin:0 0 12px}#mcc .mgtb{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--p2);border-radius:12px;padding:12px 14px;font-size:.9rem;line-height:1.45;color:var(--ink)}#mcc .mgtg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 12px}@media(max-width:900px){#mcc .mgtg{grid-template-columns:1fr}}#mcc .mgtc{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c,var(--p2));border-radius:12px;padding:12px 13px;display:flex;flex-direction:column;gap:6px}#mcc .mgtc h3{margin:0;font-size:.95rem;color:var(--ink)}#mcc .mgtk{display:flex;align-items:baseline;gap:7px}#mcc .mgtk b{font-size:1.6rem;line-height:1;color:var(--c,var(--p2))}#mcc .mgtk span{font-size:.72rem;color:var(--mute);text-transform:uppercase;letter-spacing:.03em}#mcc .mgtrow{font-size:.82rem;line-height:1.4;color:var(--ink)}#mcc .mgtl{font-size:.82rem;line-height:1.4;color:var(--ink);background:rgba(255,92,92,.10);border:1px solid rgba(255,92,92,.35);border-radius:9px;padding:7px 9px}#mcc .mgtw{font-size:.82rem;line-height:1.4;color:var(--ink);background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.35);border-radius:9px;padding:7px 9px;margin-top:2px}#mcc .mgtn{font-size:.78rem;color:var(--mute);line-height:1.4;margin:6px 0 8px}#mcc .mgtu{font-size:.72rem;font-weight:600;color:var(--mute)}#mcc .rvb{margin:0 0 12px}#mcc .rvg{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}#mcc .rvc{border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:var(--card)}#mcc .rvc h4{margin:0 0 6px;font-size:.78rem;text-transform:uppercase;letter-spacing:.03em;color:var(--mute)}#mcc .rvr{display:flex;align-items:baseline;gap:6px;font-size:.8rem;color:var(--ink);padding:3px 0;border-bottom:1px dashed var(--line);cursor:pointer}#mcc .rvr:last-child{border-bottom:0}#mcc .rvr:hover{color:var(--p2)}#mcc .rvr span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mcc .rvc{max-width:330px}#mcc .rvr b{font-variant-numeric:tabular-nums}#mcc .rvr i{font-style:normal;color:var(--mute);font-size:.72rem;min-width:38px;text-align:right}#mcc .minschips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}#mcc .mchip{font-size:.74rem;color:var(--ink);background:rgba(0,0,0,.05);border:1px solid var(--line);border-radius:999px;padding:2px 9px}#mcc .mchip b{color:var(--p2)}#mcc [data-mgo]{cursor:pointer}#mcc [data-mgo]:hover{text-decoration:underline dotted;text-underline-offset:2px}#mcc .mgta{font-size:.78rem;line-height:1.35;color:var(--mute);border-top:1px dashed var(--line);padding-top:5px;margin-top:auto}#mcc .mgth{font-size:.9rem;font-weight:700;color:var(--ink);display:flex;align-items:baseline;gap:6px}#mcc .mgth b{font-size:1.25rem;color:var(--c,var(--p2));line-height:1}#mcc .mgtc .mgtrow,#mcc .mgtc .mgtl,#mcc .mgtc .mgtw{font-size:.78rem;line-height:1.35}#mcc .mgtr{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 11px;margin:0 0 6px}#mcc .mgtx{font-size:.74rem;text-transform:uppercase;letter-spacing:.04em;color:var(--mute);font-weight:600}#mcc .mgti{font-size:.8rem;color:var(--ink);background:rgba(0,0,0,.04);border:1px solid var(--line);border-radius:999px;padding:3px 9px}#mcc .mgti i{font-style:normal;color:var(--mute);margin-left:4px}#mcc .mgt .mgtb{margin-bottom:10px}#mcc .mgtb2{width:100%;border-collapse:collapse;font-size:.84rem}#mcc .mgtb2 th,#mcc .mgtb2 td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line)}#mcc .mgtb2 th{font-size:.72rem;text-transform:uppercase;letter-spacing:.03em;color:var(--mute);font-weight:600}#mcc .mgtb2 td:last-child{white-space:nowrap}'
+'#mcc .btn{height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.86rem;font-weight:600;cursor:pointer;white-space:nowrap}#mcc .btn:hover{border-color:var(--p1)}#mcc .btn.pri{background:linear-gradient(135deg,var(--p1),var(--p5));color:#fff;border-color:transparent}'
+'#mcc select{height:38px;padding:0 10px;font:inherit;font-size:.88rem;border-radius:10px;border:1px solid var(--line);background:var(--inp,var(--card));color:var(--ink)}'
+'#mcc .mfbar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 18px;padding:13px 15px 15px;border:1px solid var(--line);border-radius:10px;background:var(--card);box-shadow:0 4px 14px rgba(61,51,98,.02);margin:0 0 12px}#mcc .mfbar>.mfttl{grid-column:1/-1;letter-spacing:.08em;text-transform:uppercase;font-size:.65rem;font-weight:700;color:var(--mute)}#mcc .mff{min-width:0}#mcc .mff>label{display:block;font-size:.66rem;color:var(--mute);margin-bottom:3px;font-weight:700}#mcc .mff select{width:100%;min-height:42px;font-size:.86rem;font-weight:700;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);cursor:pointer}#mcc .mff select:focus{outline:2px solid var(--p2);outline-offset:1px}#mcc .mfro{display:flex;align-items:center;min-height:42px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--inp);color:var(--ink);font-size:.86rem;font-weight:700}@media(max-width:820px){#mcc .mfbar{grid-template-columns:1fr 1fr}}@media(max-width:560px){#mcc .mfbar{grid-template-columns:1fr}}#mcc .mdrop .mbtn{margin:0 4px;padding:5px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}#mcc .mdrop .mbtn:hover{border-color:var(--p2);color:var(--p2)}#mcc .mdrop small{display:block;margin-top:4px;font-size:.74rem}#mcc .mdrop{border:2px dashed var(--line);border-radius:14px;padding:10px 16px;text-align:center;color:var(--mute);font-size:.85rem;cursor:pointer;margin-bottom:12px;background:var(--card)}#mcc .mdrop:hover{border-color:var(--p2);color:var(--ink)}#mcc .mdrop b{color:var(--p2)}'
+'#mcc .mmtabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}#mcc .mmtabs button{height:38px;padding:0 16px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer}#mcc .mmtabs button.on{background:linear-gradient(135deg,var(--p1),var(--p5));color:#fff;border-color:transparent;box-shadow:0 4px 14px rgba(124,58,237,.35)}'
+'#mcc .mkp{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:14px}#mcc .mk{position:relative;overflow:hidden;padding:13px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c,var(--p1))}#mcc .mk[data-open]{cursor:pointer;transition:transform .15s,box-shadow .15s}#mcc .mk[data-open]:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.18)}#mcc .mk .mce{position:absolute;right:10px;top:8px;font-size:1.35rem;opacity:.9}#mcc .mk b{display:block;font-size:1.65rem;line-height:1.15;color:var(--ink);font-variant-numeric:tabular-nums}#mcc .mk span{display:block;margin-top:3px;font-size:.76rem;font-weight:700;color:var(--mute)}#mcc .mk small{display:block;margin-top:2px;font-size:.7rem;color:var(--mute)}'
+'#mcc .mgrid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:12px;margin-bottom:14px}'
+'#mcc .mbx{padding:14px 16px;border-radius:14px;background:var(--card);border:1px solid var(--line);min-width:0;margin-bottom:14px}#mcc .mbx h3{margin:0 0 10px;font-size:1rem}#mcc .mbx h3 small{color:var(--mute);font-weight:500;font-size:.74rem}'
+'#mcc .mfnr{display:flex;align-items:center;gap:10px;padding:5px 0;font-size:.84rem}#mcc .mfnr .mfl{width:92px;flex:none;color:var(--mute);font-weight:600}#mcc .mfnr .mfb{height:18px;border-radius:6px;min-width:3px;transition:width .3s}#mcc .mfnr b{margin-left:auto;font-variant-numeric:tabular-nums}#mcc .mfnr b small{color:var(--mute);font-weight:500}#mcc .mfnr[data-open]{cursor:pointer;border-radius:8px}#mcc .mfnr[data-open]:hover{background:color-mix(in srgb,var(--p1) 8%,transparent)}'
+'#mcc .mhrc{display:flex;align-items:flex-end;gap:6px;height:130px;overflow-x:auto;padding-top:6px}#mcc .mhcol{flex:1 1 34px;min-width:34px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:.66rem;color:var(--mute);text-align:center}#mcc .mhcol .mhb{width:72%;border-radius:5px 5px 0 0;min-height:3px}#mcc .mhcol b{color:var(--ink);font-size:.68rem}'
+'#mcc .mins{display:block;border-left:4px solid var(--p3);padding:10px 12px;margin-bottom:8px;background:color-mix(in srgb,var(--p3) 7%,transparent);border-radius:10px;font-size:.85rem}#mcc .mins.r{display:block;border-color:var(--p6);background:color-mix(in srgb,var(--p6) 7%,transparent)}#mcc .mgsm{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--p2);border-radius:12px;padding:9px 14px;margin:0 0 10px}#mcc .mgsh{font-size:.84rem;color:var(--ink);line-height:1.4;margin:0 0 5px}#mcc .mgsl{display:flex;flex-direction:column;gap:1px}#mcc .mgsr{display:grid;grid-template-columns:120px 50px 42px 46px 42px 1fr auto;align-items:baseline;gap:7px;padding:4px 7px;border-radius:8px;cursor:pointer;font-size:.8rem}#mcc .mgsr:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}#mcc .mgsr.on{background:color-mix(in srgb,var(--p2) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--p2) 35%,transparent)}#mcc .mgsr b{color:var(--ink);font-size:.84rem}#mcc .mgsn{text-align:right;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}#mcc .mgsl2{color:var(--mute);font-size:.68rem;text-transform:uppercase;letter-spacing:.03em}#mcc .mgss{color:var(--mute);font-size:.76rem}#mcc .xtsel{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:0 0 10px}#mcc .xtsel label{font-size:.76rem;font-weight:700;color:var(--mute);text-transform:uppercase;letter-spacing:.03em;display:flex;gap:7px;align-items:center}#mcc .xtsel select{font-size:.84rem;padding:5px 9px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font-weight:600;text-transform:none;letter-spacing:0}#mcc .xtw{overflow:auto;border:1px solid var(--line);border-radius:10px;background:var(--card);display:inline-block;max-width:100%;vertical-align:top}#mcc .xtt{width:auto;border-collapse:collapse;font-size:.8rem}#mcc .xtt th,#mcc .xtt td{padding:7px 14px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}#mcc .xtt th.xtrl,#mcc .xtt td.xtrl{width:230px;max-width:230px;overflow:hidden;text-overflow:ellipsis;text-align:left}#mcc .xtt th:nth-child(2),#mcc .xtt td:nth-child(2){width:78px}#mcc .xtt th:nth-child(3),#mcc .xtt td:nth-child(3),#mcc .xtt th:nth-child(4),#mcc .xtt td:nth-child(4){width:108px}#mcc .xtt thead th{font-size:.7rem;text-transform:uppercase;letter-spacing:.03em;color:var(--mute);font-weight:700;background:color-mix(in srgb,var(--ink) 4%,transparent)}#mcc .xtt .xtrl{text-align:left;font-weight:600;color:var(--ink);max-width:220px;overflow:hidden;text-overflow:ellipsis}#mcc .xtt td{cursor:pointer;font-variant-numeric:tabular-nums}#mcc .xtt td b{display:block;font-size:.9rem;color:var(--ink);line-height:1.2}#mcc .xtt td i{font-style:normal;font-size:.7rem;color:var(--mute)}#mcc .xtt td:hover b{color:var(--p2)}#mcc .xtt td.xttot{background:color-mix(in srgb,var(--ink) 4%,transparent)}#mcc .xtt tr.xtgt th,#mcc .xtt tr.xtgt td{border-top:2px solid var(--line);font-weight:700;background:color-mix(in srgb,var(--ink) 4%,transparent)}#mcc .mins.g{display:block;border-color:var(--p4);background:color-mix(in srgb,var(--p4) 7%,transparent)}#mcc .mins b{display:block;margin-bottom:2px}#mcc .mins small{color:var(--mute);line-height:1.45;display:block}'
+'#mcc .mtw{border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:auto;max-height:560px}#mcc table{border-collapse:separate;border-spacing:0;width:100%;font-size:.79rem}#mcc table.narrow{max-width:660px}#mcc table.mid{max-width:940px}#mcc table.wide{max-width:1180px}#mcc .mtw:has(table.narrow),#mcc .mtw:has(table.mid){width:-moz-fit-content;width:fit-content;max-width:100%}#mcc .mbx:has(table.narrow){width:-moz-fit-content;width:fit-content;max-width:100%}#mcc .mpair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:stretch}#mcc .mpair>.mbx{width:auto!important;max-width:100%}#mcc .mpair .mtw{width:auto!important;max-width:100%}#mcc .mpair table.narrow,#mcc .mpair table.mid{max-width:none;width:100%}@media(max-width:1100px){#mcc .mpair{grid-template-columns:1fr}}#mcc th{position:sticky;top:0;z-index:2;background:var(--th,var(--card));color:var(--ink);text-align:right;padding:6px 9px;white-space:nowrap;line-height:1.2;font-size:.66rem;text-transform:uppercase;letter-spacing:.3px;border-bottom:2px solid var(--p1);cursor:pointer;user-select:none}#mcc th.l,#mcc td.l{text-align:left}#mcc td{padding:4px 9px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--ink)}#mcc tbody tr:hover td{background:color-mix(in srgb,var(--p1) 8%,transparent)}#mcc tr.ck{cursor:pointer}'
+'#mcc .marr{opacity:.5;margin-left:2px;font-size:.68rem}#mcc .marr.on{opacity:1;color:var(--p1)}'
+'#mcc .mpl{display:inline-block;padding:2px 9px;border-radius:99px;font-size:.7rem;font-weight:700}#mcc .mpl.g{background:#10b98126;color:#10b981}#mcc .mpl.y{background:#f59e0b26;color:#f59e0b}#mcc .mpl.r{background:#ef444426;color:#ef4444}#mcc .mpl.b{background:#0ea5e926;color:#0ea5e9}#mcc .mpl.p{background:#7c3aed26;color:#7c3aed}#mcc .mpl.o{background:#f9731626;color:#f97316}#mcc .mpl.m{background:#94a3b833;color:var(--mute)}'
+'#mcc .mchip{display:inline-block;padding:1px 7px;border-radius:99px;font-size:.66rem;font-weight:700;margin:1px 2px 1px 0;background:color-mix(in srgb,var(--p2) 14%,transparent);color:var(--p2)}#mcc .mchip.hot{background:color-mix(in srgb,var(--p6) 14%,transparent);color:var(--p6)}#mcc .mchip.warm{background:color-mix(in srgb,var(--p3) 16%,transparent);color:var(--p3)}#mcc .mchip.good{background:color-mix(in srgb,var(--p4) 14%,transparent);color:var(--p4)}'
+'#mcc .mhtb{display:inline-block;width:64px;height:8px;border-radius:99px;background:color-mix(in srgb,var(--mute) 18%,transparent);vertical-align:middle;overflow:hidden}#mcc .mhtb i{display:block;height:100%;border-radius:99px}'
+'#mcc .mpb{height:9px;border-radius:99px;background:color-mix(in srgb,var(--mute) 18%,transparent);overflow:hidden;margin:5px 0 2px}#mcc .mpb i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--p2),var(--p4))}'
+'#mcc .mmsn{padding:10px 12px;border:1px solid var(--line);border-radius:12px;margin-bottom:8px;font-size:.84rem}#mcc .mmsn.done{border-color:var(--p4);background:color-mix(in srgb,var(--p4) 7%,transparent)}#mcc .mmsn b{font-variant-numeric:tabular-nums}'
+'#mcc .mmedal{font-size:1.05rem}#mcc .mnote{margin:10px 2px;font-size:.76rem;color:var(--mute);line-height:1.5}#mcc .mmu{color:var(--mute)}#mcc .mgd{color:#10b981;font-weight:800}#mcc .mbd{color:#ef4444;font-weight:800}#mcc .mempty{padding:40px 16px;text-align:center;color:var(--mute)}'
+'#mccmodal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px}#mccmodal[hidden]{display:none}#mccmodal .mmc{position:relative;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:18px 20px;max-width:1020px;width:100%;max-height:88vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.4)}#mccmodal h3{margin:0 40px 10px 0;font-size:1.1rem}#mccmodal h3 small{color:var(--mute);font-weight:500;font-size:.76rem}#mccmodal .mmx{position:absolute;top:12px;right:14px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:1rem}'
+'#mccmodal .mkp{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:10px;margin-bottom:12px}#mccmodal .mk{padding:9px 11px;border-radius:12px;background:var(--card);border:1px solid var(--line);border-top:3px solid var(--c,var(--p1))}#mccmodal .mk b{display:block;font-size:1.2rem;font-variant-numeric:tabular-nums}#mccmodal .mk span{font-size:.68rem;color:var(--mute);font-weight:600}'
+'#mccmodal .mtw{border:1px solid var(--line);border-radius:12px;overflow:auto;max-height:44vh}#mccmodal table{border-collapse:separate;border-spacing:0;width:100%;font-size:.78rem}#mccmodal th{position:sticky;top:0;background:var(--th,var(--card));color:var(--ink);text-align:right;padding:7px;border-bottom:2px solid var(--p1);font-size:.64rem;text-transform:uppercase;cursor:pointer;user-select:none;white-space:nowrap}#mccmodal th.l,#mccmodal td.l{text-align:left}#mccmodal td{padding:6px 7px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap;color:var(--ink);font-variant-numeric:tabular-nums}'
+'@media(max-width:640px){#mcc .mk b{font-size:1.3rem}#mcc .mhd h2{font-size:1.15rem}}';
css.textContent+='@media(min-width:821px){.side{max-height:calc(100vh - 24px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}.side>.tabs{flex:none}.side>.tabs::-webkit-scrollbar,.side::-webkit-scrollbar{width:6px}.side>.tabs::-webkit-scrollbar-thumb,.side::-webkit-scrollbar-thumb{background:#ffffff59;border-radius:6px}}.navsep{font-size:.64rem;font-weight:700;letter-spacing:.7px;text-transform:uppercase;opacity:.75;margin:8px 8px 2px;padding-top:6px;border-top:1px solid #ffffff40;flex:none}';
document.head.appendChild(css);
var host=document.querySelector(".mn"),root=document.createElement("div");root.id="mcc";host.appendChild(root);
var mdl=document.createElement("div");mdl.id="mccmodal";mdl.hidden=true;document.body.appendChild(mdl);
var btn=document.createElement("button");btn.id="mccBtn";btn.textContent="360 Report";btn.style.display="none";$("tabs").appendChild(btn);
btn.onclick=function(mce){mce.stopPropagation();st.mode="";try{window.__reSig="";window.__reForce=1}catch(e){};show();try{window.__reForce=0}catch(e){}};
var ebtn=document.createElement("button");ebtn.id="estBtn";ebtn.textContent="Estimate & Gaps";ebtn.style.display="none";
ebtn.onclick=function(mce){mce.stopPropagation();st.mode="est";try{window.__reSig="";window.__reForce=1}catch(e){};show();try{window.__reForce=0}catch(e){}};$("tabs").appendChild(ebtn);(function chk2(n){try{if(window.ME&&ME.owner){ebtn.style.display="";return}}catch(e){}if(n<60)setTimeout(function(){chk2(n+1)},500)})(0);

$("tabs").addEventListener("click",function(mce){var b=mce.target.closest&&mce.target.closest("button");if(b&&b!==btn&&b!==ebtn)hide()},true);
function hide(){st.on=false;document.body.classList.remove("mccOn");document.body.classList.remove("mccEst")}
function show(){try{scopeDC()}catch(e){}
 /* build 334 (2 Jan, main): a cold load showed the "files abhi upload nahi hue" empty state before the
    server data arrived. Now the filter bar stays hidden and a grey skeleton shows until the load ends. */
 var _cold=false;try{_cold=!Object.keys(DC||{}).length}catch(e){}
 if(_cold){try{document.body.classList.add("mccCold");root.innerHTML='<div class="mccsk"><div class="sk w40"></div><div class="skrow"><div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div></div><div class="sk tall"></div></div>'}catch(e){}}
 var _endCold=function(){try{document.body.classList.remove("mccCold")}catch(e){}};
 try{if(!MCCBUSY){MCCBUSY=true;mccServerLoad(function(){MCCBUSY=false;_endCold();try{scopeDC()}catch(e){}setCentre(ceNames().length>1?"All":(ceNames()[0]||"All"));render()})}else{_endCold()}}catch(e){_endCold()}st.on=true;document.body.classList.add("mccOn");document.body.classList.toggle("mccEst",st.mode==="est");[].forEach.call($("tabs").children,function(b){if(b!==btn&&b!==ebtn)b.classList.remove("on")});(st.mode==="est"?ebtn:btn).classList.add("on");(st.mode==="est"?btn:ebtn).classList.remove("on");window.scrollTo(0,0);render()}
(function chk(n){var can=function(){try{if(!window.ME)return false;var ok=(ME.owner||ME.pages.indexOf("malad_cc")>=0);if(!ok){try{localStorage.removeItem("mccDC");localStorage.removeItem("mccDCu")}catch(e){}}return ok}catch(mce){return false}};if(can()){btn.style.display="";return}if(n<40)setTimeout(function(){chk(n+1)},500)})(0);
var D=null;try{D=JSON.parse(localStorage.getItem("mccD")||"null")}catch(mce){}
if(!D||!D.leads)D={"leads":[{"id":3951342,"rm":"Ravi Prajapati","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951396,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":6,"conv":0,"touched":1,"ch":[14,15],"dc":6,"cn":3,"bd":61},{"id":3951036,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[17],"dc":3,"cn":1,"bd":31},{"id":3950700,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951039,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951042,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951019,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951521,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953642,"rm":"Nidhi Gupta","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952216,"rm":"Shashank Gour","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953051,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952830,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3954047,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":3952059,"rm":"Abdul Kadir","src":"FBALL","kind":"New","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950627,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"INVALID","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950650,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[11],"dc":1,"cn":1,"bd":104,"ap":1,"apd":1},{"id":3951445,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-03","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[12],"dc":1,"cn":1,"bd":2370,"ap":1,"apd":1},{"id":3951258,"rm":"Mitesh Aughade","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-04","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952951,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[14],"dc":1,"cn":1,"bd":50,"ap":1,"apd":1},{"id":3953443,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951718,"rm":"Shifa Farooqui","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950686,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[10],"dc":3,"cn":2,"bd":24,"ap":1,"apd":1},{"id":3953449,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950752,"rm":"Shifa Farooqui","src":"Moneycontrol","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":40},{"id":3950635,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-02","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953315,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":79},{"id":3951154,"rm":"Treza Fernandes","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[17],"dc":3,"cn":1,"bd":70},{"id":3951259,"rm":"Dhruv Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[17],"dc":3,"cn":1,"bd":42},{"id":3954124,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951956,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951808,"rm":"Ajit Sahu","src":"FBALL","kind":"New","d":"2026-12-03","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":6,"conv":1,"touched":1,"ch":[14,15],"dc":6,"cn":5,"bd":2055,"ap":1,"apd":1,"app":1},{"id":3952400,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950829,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"INVALID","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951526,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"DND","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[12],"dc":2,"cn":1,"bd":80,"ap":1},{"id":3950876,"rm":"Mustafa Wadiwala","src":"Unknown","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951578,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950617,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952510,"rm":"Pinky Malviya","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":75},{"id":3952416,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951135,"rm":"Nikita Shelar","src":"FBALL","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953859,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[13],"dc":1,"cn":1,"bd":15,"ap":1,"apd":1},{"id":3952457,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":32,"ap":1,"apd":1},{"id":3953659,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951516,"rm":"Jagdish Yadav","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":5,"conv":0,"touched":1,"ch":[18],"dc":6,"cn":3,"bd":86},{"id":3951620,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-03","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":1,"conv":1,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1,"app":1},{"id":3951185,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953230,"rm":"Akshay Kamble","src":"Meta_FB","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951796,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951330,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[10],"dc":3,"cn":1,"bd":659,"ap":1,"apd":1},{"id":3950753,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952020,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951138,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[15,18],"dc":3,"cn":2,"bd":62,"ap":1,"apd":1},{"id":3953558,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952109,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[10,11],"dc":5,"cn":2,"bd":35},{"id":3951714,"rm":"Pranesh Suvarna","src":"Unknown","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[13],"dc":4,"cn":1,"bd":42,"ap":1,"apd":1},{"id":3951504,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[15,19],"dc":4,"cn":2,"bd":124,"ap":1,"apd":1},{"id":3953430,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":56},{"id":3951442,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951459,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":13,"ap":1,"apd":1},{"id":3953458,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[12],"dc":2,"cn":2,"bd":31,"ap":1,"apd":1},{"id":3950957,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":46,"ap":1,"apd":1},{"id":3953106,"rm":"Akshay Kamble","src":"Chat360bot","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"WORK TO NON WORK","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3950728,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3954020,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3951802,"rm":"Shashank Gour","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[11],"dc":1,"cn":1,"bd":10,"ap":1,"apd":1},{"id":3953721,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950845,"rm":"Mustafa Wadiwala","src":"Moneycontrol","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951076,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":6,"conv":0,"touched":1,"ch":[14,15],"dc":6,"cn":2,"bd":82,"ap":1,"apd":1},{"id":3952343,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[12],"dc":2,"cn":1,"bd":24,"ap":1,"apd":1},{"id":3952118,"rm":"Pranesh Suvarna","src":"Unknown","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[18],"dc":3,"cn":1,"bd":149,"ap":1,"apd":1},{"id":3951247,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950713,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[14],"dc":3,"cn":1,"bd":29},{"id":3951570,"rm":"Shifa Farooqui","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[14],"dc":2,"cn":1,"bd":155},{"id":3951045,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952373,"rm":"Sagar Rasam","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952339,"rm":"Mayuresh Karekar","src":"Unknown","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953972,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3950933,"rm":"Suraj Shukla","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953322,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":51},{"id":3951439,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":1,"bd":42},{"id":3951984,"rm":"Treza Fernandes","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[16],"dc":3,"cn":1,"bd":62},{"id":3951918,"rm":"Ajit Sahu","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953520,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[18],"dc":2,"cn":1,"bd":104,"ap":1,"apd":1},{"id":3951473,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952465,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951496,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":32},{"id":3953981,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3951710,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"DND","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952567,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952739,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953259,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3954010,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3952841,"rm":"Mittal Rawal","src":"bing","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"DND","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953238,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":409},{"id":3953835,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952159,"rm":"Jagdish Yadav","src":"Missed Call","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":36},{"id":3952783,"rm":"Treza Fernandes","src":"Aqugen","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951335,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953222,"rm":"Nirav Gandhi","src":"Meta_FB","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":3,"conv":0,"touched":0,"ch":[11,12],"dc":3,"cn":2,"bd":87},{"id":3953528,"rm":"Akshay Kamble","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":156},{"id":3951104,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953729,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952184,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[17],"dc":4,"cn":1,"bd":67},{"id":3952922,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[15],"dc":4,"cn":1,"bd":540},{"id":3950848,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[13],"dc":1,"cn":1,"bd":620,"ap":1,"apd":1},{"id":3950975,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[16],"dc":2,"cn":1,"bd":397,"ap":1,"apd":1},{"id":3951110,"rm":"Shashank Gour","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[18],"dc":1,"cn":1,"bd":9,"ap":1,"apd":1},{"id":3953916,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953330,"rm":"Pranesh Suvarna","src":"Moneycontrol","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951283,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951435,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953827,"rm":"Abdul Kadir","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":3,"conv":0,"touched":0,"ch":[11],"dc":3,"cn":2,"bd":21},{"id":3951606,"rm":"Yasir Abbas","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":5,"conv":0,"touched":1,"ch":[14],"dc":5,"cn":1,"bd":47},{"id":3950652,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951757,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3950754,"rm":"Treza Fernandes","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":20},{"id":3953306,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951561,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3943815,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[17],"dc":2,"cn":1,"bd":24,"ap":1,"apd":1},{"id":3952444,"rm":"Tauseef Ahmed","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950839,"rm":"Veena George","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951856,"rm":"Shubham Singh","src":"Meta_FB","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952718,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951464,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3953338,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953422,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":219},{"id":3953072,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[18],"dc":1,"cn":1,"bd":51,"ap":1,"apd":1},{"id":3954080,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":3,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953406,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951403,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[10],"dc":3,"cn":2,"bd":119,"ap":1,"apd":1},{"id":3952629,"rm":"Mitesh Aughade","src":"FBALL","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951456,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"DND","last":"2026-12-07","calls":5,"conv":0,"touched":1,"ch":[17,18],"dc":5,"cn":3,"bd":38,"ap":1,"apd":1},{"id":3953150,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":114},{"id":3951156,"rm":"Treza Fernandes","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":6,"conv":0,"touched":1,"ch":[15,17],"dc":6,"cn":3,"bd":57},{"id":3951145,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[11,17],"dc":3,"cn":2,"bd":21,"ap":1,"apd":1},{"id":3951304,"rm":"Nikita Shelar","src":"google","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":5,"cn":0,"bd":0},{"id":3953355,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":1,"conv":0,"touched":1,"ch":[12],"dc":1,"cn":1,"bd":160,"ap":1,"apd":1},{"id":3950551,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952535,"rm":"Nirav Gandhi","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950768,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[10,15,17],"dc":4,"cn":3,"bd":543,"ap":1,"apd":1},{"id":3954113,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953287,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952957,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952493,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951914,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950644,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953397,"rm":"Sapna Prasade","src":"Meta_FB","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952211,"rm":"Sagar Rasam","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953794,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[15],"dc":4,"cn":1,"bd":28},{"id":3953667,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951458,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950661,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952595,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951048,"rm":"Mittal Rawal","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":6,"conv":0,"touched":1,"ch":[12,14],"dc":6,"cn":3,"bd":66,"ap":1,"apd":1},{"id":3950601,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953115,"rm":"Mitesh Aughade","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950718,"rm":"Mahesh Tiwari","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953663,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":25},{"id":3950622,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"INVALID","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953138,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952577,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":81},{"id":3954069,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953166,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953750,"rm":"Shifa Farooqui","src":"FBALL","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953255,"rm":"Pinky Malviya","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":32},{"id":3952391,"rm":"Pranesh Suvarna","src":"Moneycontrol","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[10],"dc":3,"cn":1,"bd":34},{"id":3951881,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":4,"conv":0,"touched":1,"ch":[10,12],"dc":4,"cn":2,"bd":85,"ap":1,"apd":1},{"id":3951354,"rm":"Yasir Abbas","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952734,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950914,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[10],"dc":3,"cn":1,"bd":119},{"id":3953828,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953028,"rm":"Mahesh Kawalkar","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[12],"dc":2,"cn":1,"bd":30,"ap":1,"apd":1},{"id":3950612,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950738,"rm":"Mustafa Wadiwala","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952659,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":2,"bd":681,"ap":1,"apd":1},{"id":3950936,"rm":"Dhruv Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953549,"rm":"Nidhi Gupta","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952749,"rm":"Akshay Kamble","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952849,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[14],"dc":1,"cn":1,"bd":6,"ap":1,"apd":1},{"id":3952524,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-05","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[18],"dc":1,"cn":1,"bd":14,"ap":1,"apd":1},{"id":3951976,"rm":"Mitesh Aughade","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950641,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"DND","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951221,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[15],"dc":2,"cn":1,"bd":10,"ap":1,"apd":1},{"id":3952167,"rm":"Aakansha Mishra","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950565,"rm":"Dhruv Gupta","src":"FBALL","kind":"New","d":"2026-12-01","st":"INTERESTED","sub":"INTERESTED","last":null,"calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951130,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-02","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951722,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952149,"rm":"Mohit Azad","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951033,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":5,"conv":0,"touched":1,"ch":[18],"dc":5,"cn":1,"bd":28},{"id":3954030,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953511,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950548,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951865,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":7,"conv":0,"touched":1,"ch":[12,18],"dc":7,"cn":3,"bd":1300,"ap":1,"apd":1},{"id":3950924,"rm":"Shashank Gour","src":"Moneycontrol","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[10,11],"dc":2,"cn":2,"bd":76,"ap":1,"apd":1},{"id":3951410,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"DND","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[16],"dc":3,"cn":1,"bd":193,"ap":1,"apd":1},{"id":3950997,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951236,"rm":"Ajit Sahu","src":"FBALL","kind":"New","d":"2026-12-02","st":"INTERESTED","sub":"PROSPECT","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[11],"dc":5,"cn":4,"bd":1832,"ap":1,"apd":1},{"id":3953554,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":1,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951674,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952603,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952365,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951531,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950653,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952792,"rm":"Treza Fernandes","src":"Appier","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953144,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953487,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952539,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951053,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":7,"conv":0,"touched":1,"ch":[10,18],"dc":7,"cn":2,"bd":40},{"id":3951051,"rm":"Pranesh Suvarna","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-04","calls":5,"conv":0,"touched":1,"ch":[11,18],"dc":5,"cn":2,"bd":215,"ap":1,"apd":1},{"id":3951256,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[16],"dc":4,"cn":2,"bd":53},{"id":3950809,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[10,11],"dc":3,"cn":2,"bd":44,"ap":1,"apd":1},{"id":3953462,"rm":"Afreen Pathan","src":"FBALL","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952711,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950867,"rm":"Aakash Jangam","src":"FBALL","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951599,"rm":"Aakash Jangam","src":"FBALL","kind":"New","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952853,"rm":"Ravi Prajapati","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951822,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953197,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":100},{"id":3953562,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951151,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-02","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[11,16,18],"dc":5,"cn":3,"bd":2654},{"id":3951345,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951250,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3954039,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3951029,"rm":"Subhan Shaikh","src":"Chat360bot","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950556,"rm":"Shifa Farooqui","src":"google","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":2,"conv":0,"touched":0,"ch":[11],"dc":2,"cn":1,"bd":2772},{"id":3952586,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[17],"dc":4,"cn":1,"bd":36},{"id":3953844,"rm":"Shashank Gour","src":"Chat360bot","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952530,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951430,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950550,"rm":"Nirav Gandhi","src":"google","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951999,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[14],"dc":1,"cn":1,"bd":41,"ap":1,"apd":1},{"id":3951320,"rm":"Mitesh Aughade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953737,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951265,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952016,"rm":"Shashank Gour","src":"Meta_FB","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951688,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952801,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953693,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952686,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951682,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950953,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951058,"rm":"Pinky Malviya","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952335,"rm":"Sagar Rasam","src":"Unknown","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951992,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[12],"dc":1,"cn":1,"bd":17,"ap":1,"apd":1},{"id":3951425,"rm":"Shashank Gour","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952084,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-04","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951510,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":11,"conv":0,"touched":1,"ch":[10,12,15,18],"dc":11,"cn":5,"bd":342,"ap":1,"apd":1},{"id":3952409,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951253,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-04","calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953878,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3952176,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[10,12,18],"dc":5,"cn":4,"bd":329,"ap":1,"apd":1},{"id":3953035,"rm":"Alfiya Sayyed","src":"Meta_FB","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[16],"dc":4,"cn":3,"bd":22,"ap":1,"apd":1},{"id":3951611,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953055,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3951325,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951357,"rm":"Mitesh Aughade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[17],"dc":5,"cn":1,"bd":375},{"id":3953966,"rm":"Unassinged","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953870,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953359,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953344,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950990,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":151},{"id":3953205,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950858,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":3,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":116,"ap":1,"apd":1},{"id":3951909,"rm":"Nirav Gandhi","src":"google","kind":"New","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-04","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951805,"rm":"Ajit Sahu","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[13,15,17],"dc":5,"cn":3,"bd":2636,"ap":1,"apd":1},{"id":3950951,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3951167,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951747,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-03","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[16],"dc":1,"cn":1,"bd":94,"ap":1,"apd":1},{"id":3950579,"rm":"Mittal Rawal","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952961,"rm":"Akshay Kamble","src":"Meta_FB","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":6,"conv":0,"touched":1,"ch":[],"dc":6,"cn":0,"bd":0},{"id":3951067,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951813,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":7,"ap":1,"apd":1},{"id":3952639,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952695,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[14],"dc":4,"cn":2,"bd":66},{"id":3953601,"rm":"Kinjal Jain","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953414,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950853,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950948,"rm":"Mittal Rawal","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950836,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-02","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950833,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953818,"rm":"Abdul Kadir","src":"Missed Call","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[11,14],"dc":4,"cn":2,"bd":421},{"id":3952408,"rm":"Sagar Rasam","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951241,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953635,"rm":"Afreen Pathan","src":"Meta_FB","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3954075,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952484,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[15],"dc":2,"cn":1,"bd":284,"ap":1,"apd":1},{"id":3951310,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[18],"dc":2,"cn":1,"bd":83,"ap":1,"apd":1},{"id":3952005,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951873,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953041,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952901,"rm":"Subhan Shaikh","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952677,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3951097,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":97},{"id":3951697,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":10,"conv":0,"touched":1,"ch":[14,15],"dc":10,"cn":3,"bd":413},{"id":3951339,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3954088,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953865,"rm":"Unassinged","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953852,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-08","st":"ONBOARDING","sub":"PAYMENT RECEIVED","last":"2026-12-08","calls":1,"conv":1,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"app":1},{"id":3952929,"rm":"Nirav Gandhi","src":"Moneycontrol","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[12],"dc":1,"cn":1,"bd":263,"ap":1,"apd":1},{"id":3950870,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950678,"rm":"Veena George","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"DND","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950747,"rm":"Jagdish Yadav","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950741,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":3,"conv":0,"touched":1,"ch":[14],"dc":3,"cn":1,"bd":75},{"id":3950842,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953959,"rm":"Mahesh Tiwari","src":"Missed Call","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952845,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951946,"rm":"Dhruv Gupta","src":"Missed Call","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3954055,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3954084,"rm":"Unassinged","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3952984,"rm":"Sapna Prasade","src":"Unknown","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"WORK TO NON WORK","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[11,14],"dc":3,"cn":2,"bd":752,"ap":1,"apd":1},{"id":3950983,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT REACHABLE","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950759,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953874,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951115,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"INVALID","last":"2026-12-03","calls":5,"conv":0,"touched":1,"ch":[11,15],"dc":5,"cn":2,"bd":356},{"id":3952103,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[14],"dc":1,"cn":1,"bd":44,"ap":1,"apd":1},{"id":3950851,"rm":"Aakash Jangam","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950884,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[16],"dc":2,"cn":1,"bd":124,"ap":1,"apd":1},{"id":3950632,"rm":"Mayuresh Karekar","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[12,16],"dc":4,"cn":2,"bd":52},{"id":3953087,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3951382,"rm":"Akshay Kamble","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950732,"rm":"Ravi Prajapati","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951415,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[11,17],"dc":4,"cn":2,"bd":118},{"id":3951176,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951665,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":5,"conv":0,"touched":0,"ch":[11],"dc":5,"cn":4,"bd":34},{"id":3953591,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950606,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT REACHABLE","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[14],"dc":2,"cn":1,"bd":9,"ap":1,"apd":1},{"id":3953097,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[14],"dc":4,"cn":1,"bd":33},{"id":3951227,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-04","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951193,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3534893,"rm":"Mustafa Wadiwala","src":"EMAIL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950744,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-01","st":"ONBOARDING","sub":"MOBILE OTP VERIFIED","last":"2026-12-08","calls":7,"conv":0,"touched":1,"ch":[10,18],"dc":7,"cn":3,"bd":102,"ap":1,"apd":1},{"id":3953627,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"DND","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951775,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3950723,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[11],"dc":1,"cn":1,"bd":38,"ap":1,"apd":1},{"id":3953047,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":24},{"id":3950797,"rm":"Aakash Jangam","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950819,"rm":"Aakash Jangam","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950790,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-01","st":"ONBOARDING","sub":"IN PROCESS","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951297,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951897,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-04","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950824,"rm":"Subhan Shaikh","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951013,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952836,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951351,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951388,"rm":"Subhan Shaikh","src":"Meta_FB","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952818,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":3951965,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[11],"dc":4,"cn":2,"bd":57},{"id":3950783,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952773,"rm":"Shifa Farooqui","src":"Unknown","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952745,"rm":"Shashank Gour","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951481,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-03","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952440,"rm":"Sagar Rasam","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":207},{"id":3952371,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951453,"rm":"Shashank Gour","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[12],"dc":1,"cn":1,"bd":21,"ap":1,"apd":1},{"id":3951207,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951616,"rm":"Shubham Singh","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951646,"rm":"Sapna Prasade","src":"Chat360bot","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"DND","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":1,"bd":28},{"id":3952994,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"DND","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":2,"bd":27},{"id":3950735,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-01","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":3,"conv":1,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":14,"ap":1,"apd":1,"app":1},{"id":3953536,"rm":"Mittal Rawal","src":"Meta_FB","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3954063,"rm":"Unassinged","src":"Meta_FB","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3953436,"rm":"Tauseef Ahmed","src":"Meta_FB","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[10,11],"dc":5,"cn":2,"bd":186},{"id":3951082,"rm":"Mahesh Tiwari","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":"2026-12-02","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951489,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":100},{"id":3953610,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952475,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953926,"rm":"Unassinged","src":"google","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3951846,"rm":"Suraj Shukla","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3953012,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953350,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-07","st":"INTERESTED","sub":"PROSPECT","last":"2026-12-08","calls":4,"conv":0,"touched":1,"ch":[10,16],"dc":4,"cn":2,"bd":391,"ap":1,"apd":1},{"id":3953131,"rm":"Sharukh Khan","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3953158,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953543,"rm":"Mittal Rawal","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950856,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-01","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":2,"conv":1,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":68,"ap":1,"apd":1,"app":1},{"id":3953837,"rm":"Alfiya Sayyed","src":"Moneycontrol","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"INVALID","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953244,"rm":"Afreen Pathan","src":"FBALL","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952011,"rm":"Mitesh Aughade","src":"Meta_FB","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950945,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951450,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":4,"conv":0,"touched":0,"ch":[11,12],"dc":4,"cn":3,"bd":60},{"id":3952068,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-04","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":2,"conv":1,"touched":1,"ch":[18,19],"dc":2,"cn":2,"bd":2964,"ap":1,"apd":1,"app":1},{"id":3951789,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":2,"bd":41,"ap":1,"apd":1},{"id":3953187,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952024,"rm":"Pinky Malviya","src":"Meta_FB","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953003,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[14],"dc":2,"cn":1,"bd":72},{"id":3952543,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-05","st":"ONBOARDING","sub":"IN PROCESS","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952725,"rm":"Mitesh Aughade","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951552,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952200,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[10,11],"dc":3,"cn":2,"bd":169,"ap":1,"apd":1},{"id":3951003,"rm":"Sapna Prasade","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":40},{"id":3952610,"rm":"Shashank Gour","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953952,"rm":"Unassinged","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3952884,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":48},{"id":3950647,"rm":"Ravi Prajapati","src":"google","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953944,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":4,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":3,"bd":42,"ap":1,"apd":1},{"id":3951232,"rm":"Dhruv Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950939,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"INVALID","last":"2026-12-02","calls":5,"conv":0,"touched":1,"ch":[10,13],"dc":5,"cn":2,"bd":47},{"id":3952077,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[10],"dc":2,"cn":1,"bd":417,"ap":1,"apd":1},{"id":3951889,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":1,"bd":41},{"id":3950919,"rm":"Mahesh Tiwari","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952946,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-06","st":"INTERESTED","sub":"PROSPECT","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950750,"rm":"Ajit Sahu","src":"FBALL","kind":"New","d":"2026-12-01","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952617,"rm":"Treza Fernandes","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952916,"rm":"Akshay Kamble","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951783,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3951585,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-03","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":7,"conv":1,"touched":1,"ch":[18],"dc":7,"cn":2,"bd":1125,"ap":1,"apd":1,"app":1},{"id":3952703,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3954133,"rm":"Pranesh Suvarna","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":3950966,"rm":"Sharukh Khan","src":"Moneycontrol","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-02","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951216,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953263,"rm":"Sharukh Khan","src":"Missed Call","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951260,"rm":"Abdul Kadir","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-09","calls":6,"conv":0,"touched":1,"ch":[10,11],"dc":6,"cn":4,"bd":97},{"id":3951142,"rm":"Ankush Jha","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-02","calls":4,"conv":0,"touched":1,"ch":[17],"dc":4,"cn":1,"bd":2779},{"id":3951090,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952122,"rm":"Durvesh Ghosh","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":"2026-12-04","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953756,"rm":"Pinky Malviya","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952501,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[12],"dc":2,"cn":1,"bd":20},{"id":3952126,"rm":"Mahesh Kawalkar","src":"FBALL","kind":"New","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950803,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":3,"conv":0,"touched":1,"ch":[18],"dc":3,"cn":1,"bd":30,"ap":1,"apd":1},{"id":3951008,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952643,"rm":"Mahesh Tiwari","src":"Meta_FB","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953162,"rm":"Abdul Kadir","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-08","calls":2,"conv":0,"touched":0,"ch":[17],"dc":2,"cn":1,"bd":7},{"id":3950692,"rm":"Shashank Gour","src":"Meta_FB","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953387,"rm":"Pinky Malviya","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":244,"ap":1,"apd":1},{"id":3953765,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950929,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951120,"rm":"Ajit Sahu","src":"google","kind":"New","d":"2026-12-02","st":"ONBOARDING","sub":"IN PROCESS","last":"2026-12-08","calls":6,"conv":0,"touched":1,"ch":[17,18],"dc":6,"cn":3,"bd":3568,"ap":1,"apd":1},{"id":3952114,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952495,"rm":"Tauseef Ahmed","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[16],"dc":2,"cn":1,"bd":10,"ap":1,"apd":1},{"id":3950898,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":"2026-12-08","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952667,"rm":"Alfiya Sayyed","src":"Chat360bot","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951024,"rm":"Tauseef Ahmed","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-04","calls":7,"conv":0,"touched":1,"ch":[],"dc":7,"cn":0,"bd":0},{"id":3951125,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":74,"ap":1,"apd":1},{"id":3953935,"rm":"Unassinged","src":"FBALL","kind":"New","d":"2026-12-08","st":"NEW LEAD","sub":"UNTAGGED","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3950594,"rm":"Jagdish Yadav","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3953123,"rm":"Ankush Jha","src":"google","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":3,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3952938,"rm":"Suraj Shukla","src":"Moneycontrol","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950904,"rm":"Pinky Malviya","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953654,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950891,"rm":"Veena George","src":"Meta_FB","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952517,"rm":"Pinky Malviya","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952635,"rm":"Mittal Rawal","src":"google","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":4,"conv":0,"touched":1,"ch":[14],"dc":4,"cn":1,"bd":28},{"id":3951593,"rm":"Suraj Shukla","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-04","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952192,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952810,"rm":"Pranesh Suvarna","src":"bing","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951656,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-03","st":"INTERESTED","sub":"INTERESTED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951200,"rm":"Nidhi Gupta","src":"google","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"INVALID","last":"2026-12-04","calls":4,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":1,"bd":16},{"id":3953712,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951290,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951541,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951364,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-03","calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950942,"rm":"Mittal Rawal","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953769,"rm":"Alfiya Sayyed","src":"google","kind":"New","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952623,"rm":"Nidhi Gupta","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951766,"rm":"Ajit Sahu","src":"Meta_FB","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3952048,"rm":"Yasir Abbas","src":"FBALL","kind":"New","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3952433,"rm":"Mahesh Tiwari","src":"google","kind":"New","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":"2026-12-07","calls":1,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950774,"rm":"Alfiya Sayyed","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3953497,"rm":"Pranesh Suvarna","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3951315,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[16],"dc":1,"cn":1,"bd":11,"ap":1,"apd":1},{"id":3951148,"rm":"Sharukh Khan","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-03","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3951274,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3953363,"rm":"Mahesh Kawalkar","src":"google","kind":"New","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11],"dc":6,"cn":3,"bd":32},{"id":3950638,"rm":"Shiba Parween","src":"FBALL","kind":"New","d":"2026-12-01","st":"SUBSCRIPTION","sub":"ACTIVE","last":null,"calls":3,"conv":1,"touched":1,"ch":[10],"dc":3,"cn":1,"bd":1297,"ap":1,"apd":1,"app":1},{"id":3951348,"rm":"Shaziya Bano Zakir Husain Siddique","src":"FBALL","kind":"New","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[14],"dc":3,"cn":1,"bd":288},{"id":3953297,"rm":"Sapna Prasade","src":"FBALL","kind":"New","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952382,"rm":"Jagdish Yadav","src":"FBALL","kind":"New","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":"2026-12-07","calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3950545,"rm":"Yasir Abbas","src":"FBALL","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":2,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3951161,"rm":"Treza Fernandes","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":2,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3950814,"rm":"Mahesh Tiwari","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":"2026-12-07","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3950587,"rm":"Mustafa Wadiwala","src":"google","kind":"New","d":"2026-12-01","st":"CONTACTED","sub":"INVALID","last":"2026-12-02","calls":1,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3952910,"rm":"Aakash Jangam","src":"google","kind":"New","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3950909,"rm":"Akshay Kamble","src":"FBALL","kind":"New","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":"2026-12-08","calls":5,"conv":0,"touched":1,"ch":[],"dc":5,"cn":0,"bd":0},{"id":3951420,"rm":"Shiba Parween","src":"google","kind":"New","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":"2026-12-08","calls":1,"conv":0,"touched":1,"ch":[12],"dc":1,"cn":1,"bd":9,"ap":1,"apd":1},{"id":2464465,"rm":"Alfiya Sayyed","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2467085,"rm":"Suraj Shukla","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2470907,"rm":"Alfiya Sayyed","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"ONBOARDING","sub":"PAYMENT RECEIVED","last":null,"calls":0,"conv":1,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"app":1},{"id":2472074,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2478977,"rm":"Nidhi Gupta","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2483036,"rm":"Abdul Kadir","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,12],"dc":4,"cn":2,"bd":59},{"id":2487529,"rm":"Sagar Rasam","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2497438,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2500739,"rm":"Akshay Kamble","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":43},{"id":2508279,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2510109,"rm":"Jagdish Yadav","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2512437,"rm":"Suraj Shukla","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2526928,"rm":"Sapna Prasade","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":46},{"id":2548171,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2549351,"rm":"Treza Fernandes","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":2571404,"rm":"Pranesh Suvarna","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":4,"cn":1,"bd":1041},{"id":2574445,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2574718,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2583067,"rm":"Mitesh Aughade","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":2592235,"rm":"Sapna Prasade","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":35},{"id":2603686,"rm":"Shifa Farooqui","src":"google","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2609698,"rm":"Nidhi Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2612921,"rm":"Mittal Rawal","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2613638,"rm":"Alfiya Sayyed","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2615856,"rm":"Mittal Rawal","src":"google","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":751},{"id":2616134,"rm":"Sapna Prasade","src":"google","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[12,15],"dc":3,"cn":3,"bd":1048,"ap":1,"apd":1},{"id":2619626,"rm":"Pranesh Suvarna","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":39},{"id":2621929,"rm":"Pranesh Suvarna","src":"Unknown","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[17],"dc":4,"cn":1,"bd":104,"ap":1,"apd":1},{"id":2626379,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2627377,"rm":"Alfiya Sayyed","src":"google","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2630818,"rm":"Ankush Jha","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2638038,"rm":"Mahesh Tiwari","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2643894,"rm":"Subhan Shaikh","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2648863,"rm":"Alfiya Sayyed","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":1,"cn":1,"bd":19,"ap":1,"apd":1},{"id":2651171,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT REACHABLE","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":2654525,"rm":"Sapna Prasade","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[10,11],"dc":4,"cn":4,"bd":719,"ap":1,"apd":1},{"id":2656165,"rm":"Yasir Abbas","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":1,"bd":5},{"id":2662206,"rm":"Sharukh Khan","src":"google","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2682741,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2682945,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2684561,"rm":"Pranesh Suvarna","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2685547,"rm":"Sapna Prasade","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2686008,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,17],"dc":4,"cn":2,"bd":57},{"id":2690460,"rm":"Ravi Prajapati","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[14],"dc":2,"cn":1,"bd":23},{"id":2691186,"rm":"Akshay Kamble","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":4,"cn":2,"bd":13},{"id":2693986,"rm":"Sharukh Khan","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2700122,"rm":"Pranesh Suvarna","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2703155,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2703726,"rm":"Dhruv Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2705062,"rm":"Ajit Sahu","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16,17],"dc":4,"cn":2,"bd":1530,"ap":1,"apd":1},{"id":2705975,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":85},{"id":2706114,"rm":"Dhruv Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2707718,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":2708168,"rm":"Mahesh Tiwari","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2708524,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2714436,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2717040,"rm":"Jagdish Yadav","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2725689,"rm":"Mittal Rawal","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":30},{"id":2725831,"rm":"Pranesh Suvarna","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2730901,"rm":"Alfiya Sayyed","src":"google","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2733369,"rm":"Shubham Singh","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":36},{"id":2736458,"rm":"Nirav Gandhi","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2747019,"rm":"Nidhi Gupta","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":1,"bd":40},{"id":2750668,"rm":"Pinky Malviya","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2752365,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":2754823,"rm":"Mahesh Kawalkar","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":4,"cn":0,"bd":0},{"id":2766026,"rm":"Tauseef Ahmed","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2783014,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2787578,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1},{"id":2811833,"rm":"Alfiya Sayyed","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2821282,"rm":"Ajit Sahu","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2821449,"rm":"Sharukh Khan","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2823018,"rm":"Suraj Shukla","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2824396,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2826957,"rm":"Ravi Prajapati","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[14],"dc":2,"cn":1,"bd":23},{"id":2831184,"rm":"Shubham Singh","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":1,"bd":25},{"id":2836128,"rm":"Treza Fernandes","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":45},{"id":2837157,"rm":"Subhan Shaikh","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2847988,"rm":"Sapna Prasade","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,14,18,19],"dc":11,"cn":6,"bd":1255},{"id":2848614,"rm":"Nirav Gandhi","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,16],"dc":4,"cn":2,"bd":42},{"id":2852041,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":5,"cn":3,"bd":20},{"id":2857224,"rm":"Mittal Rawal","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2857774,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2859227,"rm":"Ankush Jha","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":45},{"id":2860858,"rm":"Ravi Prajapati","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2861495,"rm":"Pinky Malviya","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2863900,"rm":"Pranesh Suvarna","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":11},{"id":2865370,"rm":"Mayuresh Karekar","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[17],"dc":3,"cn":1,"bd":52},{"id":2866931,"rm":"Mahesh Tiwari","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2882786,"rm":"Pinky Malviya","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2884246,"rm":"Veena George","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[14],"dc":3,"cn":1,"bd":70},{"id":2888199,"rm":"Akshay Kamble","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":13},{"id":2888429,"rm":"Pinky Malviya","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":2,"bd":22},{"id":2899227,"rm":"Sharukh Khan","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2899563,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2902790,"rm":"Treza Fernandes","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":4,"cn":0,"bd":0},{"id":2908047,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":2913751,"rm":"Akshay Kamble","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":5,"cn":1,"bd":12},{"id":2914198,"rm":"Mittal Rawal","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,16],"dc":5,"cn":2,"bd":54},{"id":2921010,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2921842,"rm":"Shiba Parween","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"ONBOARDING","sub":"AGREEMENT SIGNED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2927099,"rm":"Alfiya Sayyed","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2929741,"rm":"Akshay Kamble","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2935067,"rm":"Sagar Rasam","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":55},{"id":2937318,"rm":"Nidhi Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":63},{"id":2937514,"rm":"Ankush Jha","src":"FBALL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2939861,"rm":"Pinky Malviya","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":4,"cn":2,"bd":28},{"id":2941720,"rm":"Shashank Gour","src":"FBALL","kind":"Repeat","d":"2026-12-06","st":"INTERESTED","sub":"INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2942232,"rm":"Dhruv Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2951435,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2962013,"rm":"Mustafa Wadiwala","src":"google","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":2965234,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2971965,"rm":"Treza Fernandes","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":26},{"id":2982013,"rm":"Sagar Rasam","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":2992429,"rm":"Sapna Prasade","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":374},{"id":3004224,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3005691,"rm":"Mustafa Wadiwala","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3006931,"rm":"Alfiya Sayyed","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3020051,"rm":"Abdul Kadir","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3034156,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3042845,"rm":"Pranesh Suvarna","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":77},{"id":3057592,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3057662,"rm":"Shiba Parween","src":"FBALL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[17],"dc":3,"cn":1,"bd":22},{"id":3061914,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3067786,"rm":"Alfiya Sayyed","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3069779,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3071452,"rm":"Pranesh Suvarna","src":"FBALL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3073659,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3076826,"rm":"Shiba Parween","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":22},{"id":3080303,"rm":"Yasir Abbas","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[10],"dc":4,"cn":1,"bd":23},{"id":3088041,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":40},{"id":3093487,"rm":"Unassinged","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3097019,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3098335,"rm":"Akshay Kamble","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":5,"cn":0,"bd":0},{"id":3101358,"rm":"Shubham Singh","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":6,"cn":1,"bd":46},{"id":3134714,"rm":"Ravi Prajapati","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[15],"dc":2,"cn":1,"bd":33},{"id":3138241,"rm":"Abdul Kadir","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3143690,"rm":"Mahesh Kawalkar","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11,12],"dc":3,"cn":2,"bd":42},{"id":3151943,"rm":"Subhan Shaikh","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3166842,"rm":"Shashank Gour","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":3203886,"rm":"Pranesh Suvarna","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3220255,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[10,12],"dc":4,"cn":2,"bd":87},{"id":3225745,"rm":"Unassinged","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3231629,"rm":"Alfiya Sayyed","src":"google","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3232436,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3233603,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3237090,"rm":"Suraj Shukla","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3292637,"rm":"Dhruv Gupta","src":"EMAIL","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3298425,"rm":"Pranesh Suvarna","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":5,"cn":2,"bd":556},{"id":3303038,"rm":"Shiba Parween","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3303223,"rm":"Nirav Gandhi","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3310953,"rm":"Subhan Shaikh","src":"google","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3327788,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16],"dc":2,"cn":1,"bd":21},{"id":3332200,"rm":"Suraj Shukla","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3334716,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":4,"cn":1,"bd":116},{"id":3340637,"rm":"Dhruv Gupta","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3341247,"rm":"Dhruv Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3349935,"rm":"Akshay Kamble","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3351473,"rm":"Mayuresh Karekar","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3360612,"rm":"Mahesh Tiwari","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3365340,"rm":"Mittal Rawal","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3368419,"rm":"Abdul Kadir","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":3,"cn":1,"bd":2099},{"id":3368939,"rm":"Sharukh Khan","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3372619,"rm":"Veena George","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3375222,"rm":"Ajit Sahu","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":41},{"id":3380354,"rm":"Mitesh Aughade","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3381657,"rm":"Sapna Prasade","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":100},{"id":3388556,"rm":"Jagdish Yadav","src":"google","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3389394,"rm":"Alfiya Sayyed","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3399199,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":3399225,"rm":"Shiba Parween","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT REACHABLE","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3402669,"rm":"Tauseef Ahmed","src":"google","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[13],"dc":2,"cn":1,"bd":30,"ap":1,"apd":1},{"id":3403580,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3404024,"rm":"Ajit Sahu","src":"google","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":2,"cn":1,"bd":2767,"ap":1,"apd":1},{"id":3407326,"rm":"Sagar Rasam","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":61},{"id":3409528,"rm":"Alfiya Sayyed","src":"google","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3412935,"rm":"Mahesh Kawalkar","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[12],"dc":3,"cn":1,"bd":95},{"id":3414521,"rm":"Shashank Gour","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3421134,"rm":"Mittal Rawal","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3422903,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3423618,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":62},{"id":3426852,"rm":"Mahesh Tiwari","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3432433,"rm":"Mitesh Aughade","src":"google","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3437868,"rm":"Suraj Shukla","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3449428,"rm":"Sharukh Khan","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3455285,"rm":"Treza Fernandes","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":5,"cn":0,"bd":0},{"id":3460334,"rm":"Akshay Kamble","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3461175,"rm":"Sharukh Khan","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3463456,"rm":"Shiba Parween","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3477548,"rm":"Akshay Kamble","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3478964,"rm":"Mayuresh Karekar","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3484655,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":10},{"id":3486188,"rm":"Pranesh Suvarna","src":"google","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[10,15,16],"dc":6,"cn":4,"bd":360},{"id":3486611,"rm":"Kinjal Jain","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3495420,"rm":"Treza Fernandes","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":4,"cn":1,"bd":5},{"id":3505313,"rm":"Shubham Singh","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":15},{"id":3511000,"rm":"Nidhi Gupta","src":"google","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3519048,"rm":"Ajit Sahu","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11],"dc":2,"cn":1,"bd":14},{"id":3523914,"rm":"Veena George","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11],"dc":3,"cn":1,"bd":41},{"id":3524724,"rm":"Ajit Sahu","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":80},{"id":3546291,"rm":"Suraj Shukla","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3548252,"rm":"Sharukh Khan","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3549154,"rm":"Sharukh Khan","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3549454,"rm":"Pranesh Suvarna","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3554432,"rm":"Shifa Farooqui","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,15],"dc":3,"cn":2,"bd":1880},{"id":3554727,"rm":"Sagar Rasam","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3558553,"rm":"Ankush Jha","src":"FBALL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3561471,"rm":"Akshay Kamble","src":"google","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3568341,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3568710,"rm":"Shubham Singh","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16],"dc":6,"cn":1,"bd":483},{"id":3570045,"rm":"Ajit Sahu","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3571076,"rm":"Nirav Gandhi","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3576012,"rm":"Shashank Gour","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3580166,"rm":"Mahesh Tiwari","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3584390,"rm":"Alfiya Sayyed","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3587569,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":1,"bd":26},{"id":3602735,"rm":"Ajit Sahu","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3603459,"rm":"Nirav Gandhi","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3612780,"rm":"Mittal Rawal","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3613049,"rm":"Abdul Kadir","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3622210,"rm":"Unassinged","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3623151,"rm":"Sharukh Khan","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3628945,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3629103,"rm":"Nidhi Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":30},{"id":3630317,"rm":"Akshay Kamble","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[10],"dc":6,"cn":3,"bd":35},{"id":3634524,"rm":"Pranesh Suvarna","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16],"dc":3,"cn":1,"bd":48},{"id":3637151,"rm":"Kinjal Jain","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3647488,"rm":"Shifa Farooqui","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3654352,"rm":"Mustafa Wadiwala","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"DND","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3656252,"rm":"Akshay Kamble","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3656849,"rm":"Sapna Prasade","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT REACHABLE","last":null,"calls":0,"conv":0,"touched":1,"ch":[13],"dc":2,"cn":1,"bd":5,"ap":1,"apd":1},{"id":3658310,"rm":"Shashank Gour","src":"google","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3658787,"rm":"Shiba Parween","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3661752,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3662691,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3676971,"rm":"Mittal Rawal","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3677794,"rm":"Nidhi Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":23},{"id":3677985,"rm":"Pinky Malviya","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":3,"cn":1,"bd":26},{"id":3684886,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3689281,"rm":"Mustafa Wadiwala","src":"FBALL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1},{"id":3692287,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3695368,"rm":"Mahesh Tiwari","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3697710,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3702586,"rm":"Subhan Shaikh","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3708780,"rm":"Sapna Prasade","src":"FBALL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":3,"cn":1,"bd":52},{"id":3708850,"rm":"Pinky Malviya","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3710860,"rm":"Veena George","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11],"dc":3,"cn":1,"bd":236},{"id":3712701,"rm":"Pinky Malviya","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[14],"dc":3,"cn":1,"bd":38},{"id":3713747,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":4,"cn":1,"bd":202},{"id":3767513,"rm":"Mustafa Wadiwala","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3771225,"rm":"Akshay Kamble","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3774512,"rm":"Pranesh Suvarna","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":4,"cn":1,"bd":25},{"id":3776342,"rm":"Sapna Prasade","src":"FBALL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16],"dc":2,"cn":1,"bd":16,"ap":1,"apd":1},{"id":3780912,"rm":"Yasir Abbas","src":"EMAIL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3780947,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3787775,"rm":"Pinky Malviya","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[14],"dc":2,"cn":1,"bd":32},{"id":3792263,"rm":"Shifa Farooqui","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3794298,"rm":"Treza Fernandes","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":136},{"id":3795176,"rm":"Pranesh Suvarna","src":"google","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":2,"cn":1,"bd":53,"ap":1,"apd":1},{"id":3797034,"rm":"Alfiya Sayyed","src":"google","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"WORK TO NON WORK","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3805321,"rm":"Sharukh Khan","src":"FBALL","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":0,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3808820,"rm":"Nidhi Gupta","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":14},{"id":3810425,"rm":"Akshay Kamble","src":"google","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[16],"dc":3,"cn":1,"bd":108},{"id":3810856,"rm":"Ankush Jha","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3812496,"rm":"Sagar Rasam","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3813442,"rm":"Shubham Singh","src":"EMAIL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[18],"dc":7,"cn":1,"bd":14,"ap":1,"apd":1},{"id":3813992,"rm":"Ankush Jha","src":"AI VoiceBot","kind":"Repeat","d":"2026-12-04","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":2515395,"rm":"Sharukh Khan","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3827121,"rm":"Sharukh Khan","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3832835,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":3,"cn":1,"bd":100},{"id":3838050,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3839850,"rm":"Shashank Gour","src":"WhatsApp","kind":"Repeat","d":"2026-12-01","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3846988,"rm":"Dhruv Gupta","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3847105,"rm":"Mittal Rawal","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3860489,"rm":"Nirav Gandhi","src":"EMAIL","kind":"Repeat","d":"2026-12-01","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[14],"dc":2,"cn":1,"bd":5},{"id":3863271,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3864085,"rm":"Ravi Prajapati","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3868432,"rm":"Tauseef Ahmed","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3870122,"rm":"Akshay Kamble","src":"FBALL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3873463,"rm":"Akshay Kamble","src":"EMAIL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3875300,"rm":"Nidhi Gupta","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12,14],"dc":5,"cn":2,"bd":147},{"id":3876869,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3877390,"rm":"Sagar Rasam","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11,12],"dc":6,"cn":3,"bd":26},{"id":3878754,"rm":"Sapna Prasade","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[15],"dc":2,"cn":1,"bd":157,"ap":1,"apd":1},{"id":3883223,"rm":"Ravi Prajapati","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[11],"dc":3,"cn":1,"bd":14},{"id":3883540,"rm":"Jagdish Yadav","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3883951,"rm":"Aakash Jangam","src":"EMAIL","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"NEW LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3884768,"rm":"Suraj Shukla","src":"WhatsApp","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3886347,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-07","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":2,"cn":1,"bd":7},{"id":3887378,"rm":"Yasir Abbas","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3893488,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3899704,"rm":"Sapna Prasade","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":37},{"id":3899787,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":4,"cn":2,"bd":23},{"id":3901508,"rm":"Mitesh Aughade","src":"EMAIL","kind":"Repeat","d":"2026-12-08","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3901528,"rm":"Subhan Shaikh","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3905211,"rm":"Mustafa Wadiwala","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3908732,"rm":"Suraj Shukla","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":3,"cn":0,"bd":0},{"id":3914662,"rm":"Suraj Shukla","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"INVALID","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3918268,"rm":"Mitesh Aughade","src":"WhatsApp","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[11],"dc":3,"cn":1,"bd":44},{"id":3920681,"rm":"Tauseef Ahmed","src":"FBALL","kind":"Repeat","d":"2026-12-03","st":"CONTACTED","sub":"NOT REACHABLE","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0,"ap":1,"apd":1},{"id":3924096,"rm":"Sharukh Khan","src":"EMAIL","kind":"Repeat","d":"2026-12-05","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3925405,"rm":"Unassinged","src":"WhatsApp","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3927917,"rm":"Unassinged","src":"FBALL","kind":"Repeat","d":"2026-12-08","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":0,"cn":0,"bd":0},{"id":3928124,"rm":"Sagar Rasam","src":"EMAIL","kind":"Repeat","d":"2026-12-04","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[],"dc":2,"cn":0,"bd":0},{"id":3928623,"rm":"Ankush Jha","src":"WhatsApp","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[14],"dc":3,"cn":1,"bd":8},{"id":3932733,"rm":"Pranesh Suvarna","src":"FBALL","kind":"Repeat","d":"2026-12-06","st":"CONTACTED","sub":"NOT INTERESTED","last":null,"calls":0,"conv":0,"touched":1,"ch":[12],"dc":6,"cn":4,"bd":57,"ap":1,"apd":1},{"id":3935152,"rm":"Ajit Sahu","src":"WhatsApp","kind":"Repeat","d":"2026-12-03","st":"NEW LEAD","sub":"REPEAT LEAD","last":null,"calls":0,"conv":0,"touched":0,"ch":[],"dc":1,"cn":0,"bd":0},{"id":3935474,"rm":"Pinky Malviya","src":"FBALL","kind":"Repeat","d":"2026-12-02","st":"CONTACTED","sub":"NOT PITCHED","last":null,"calls":0,"conv":0,"touched":1,"ch":[17],"dc":2,"cn":1,"bd":10}],"rms":[{"rm":"Ravi Prajapati","cap":"Aadil Shaikh","leads":10,"touched":1,"notp":0,"pitched":0,"interested":0,"newl":9,"sales":0,"calls":0,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[]},{"rm":"Tauseef Ahmed","cap":"Aadil Shaikh","leads":37,"touched":37,"notp":22,"pitched":1,"interested":1,"newl":0,"sales":1,"calls":205,"conn":77,"dur":10631,"tcalls":4,"tconn":3,"hrs":[[10,31,16],[11,42,8],[12,27,9],[13,6,2],[14,26,8],[15,26,12],[16,14,6],[17,9,5],[18,21,10],[19,3,1]],"cs":{"cal":0,"pc":3,"dc2":0,"talk":96,"tot":57}},{"rm":"Shiba Parween","cap":"Aadil Shaikh","leads":61,"touched":57,"notp":28,"pitched":6,"interested":0,"newl":4,"sales":2,"calls":152,"conn":54,"dur":4605,"tcalls":0,"tconn":0,"hrs":[[10,20,11],[11,33,7],[12,15,7],[13,3,1],[14,23,9],[15,26,9],[16,18,5],[17,9,4],[18,5,1]],"cs":{"cal":2,"pc":0,"dc2":0,"talk":0,"tot":367}},{"rm":"Suraj Shukla","cap":"Kinjal Jain","leads":31,"touched":31,"notp":10,"pitched":1,"interested":0,"newl":0,"sales":0,"calls":132,"conn":0,"dur":0,"tcalls":8,"tconn":0,"hrs":[[10,23,0],[11,39,0],[12,17,0],[13,1,0],[14,16,0],[15,11,0],[16,7,0],[17,1,0],[18,3,0]]},{"rm":"Mahesh Tiwari","cap":"Kinjal Jain","leads":25,"touched":12,"notp":1,"pitched":5,"interested":0,"newl":13,"sales":0,"calls":72,"conn":10,"dur":1516,"tcalls":0,"tconn":0,"hrs":[[10,3,0],[11,26,0],[12,5,0],[14,10,4],[15,14,5],[16,5,1],[17,3,0],[18,4,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":63}},{"rm":"Subhan Shaikh","cap":"Kinjal Jain","leads":27,"touched":20,"notp":11,"pitched":0,"interested":0,"newl":7,"sales":0,"calls":31,"conn":6,"dur":322,"tcalls":0,"tconn":0,"hrs":[[11,18,1],[14,6,2],[16,3,3],[18,2,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":81}},{"rm":"Nidhi Gupta","cap":"Aadil Shaikh","leads":22,"touched":22,"notp":8,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":254,"conn":74,"dur":3130,"tcalls":0,"tconn":0,"hrs":[[10,22,9],[11,65,17],[12,49,21],[13,2,1],[14,31,7],[15,37,11],[16,24,3],[17,7,2],[18,16,3]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":230}},{"rm":"Shashank Gour","cap":"Kinjal Jain","leads":36,"touched":31,"notp":9,"pitched":2,"interested":4,"newl":5,"sales":0,"calls":25,"conn":17,"dur":849,"tcalls":0,"tconn":0,"hrs":[[10,1,1],[11,11,5],[12,5,5],[13,1,1],[14,2,0],[16,1,1],[18,4,4]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":114}},{"rm":"Sharukh Khan","cap":"Aadil Shaikh","leads":32,"touched":32,"notp":23,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":57,"conn":2,"dur":28,"tcalls":0,"tconn":0,"hrs":[[10,2,0],[11,23,0],[12,8,1],[13,2,0],[14,9,0],[15,2,0],[16,4,0],[18,7,1]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":82}},{"rm":"Abdul Kadir","cap":"Aadil Shaikh","leads":10,"touched":4,"notp":2,"pitched":1,"interested":0,"newl":6,"sales":0,"calls":186,"conn":114,"dur":8187,"tcalls":2,"tconn":1,"hrs":[[10,21,12],[11,35,20],[12,39,24],[13,6,4],[14,18,11],[15,23,15],[16,22,15],[17,10,6],[18,12,7]],"cs":{"cal":6,"pc":1,"dc2":0,"talk":63,"tot":10}},{"rm":"Sapna Prasade","cap":"Mayuresh Karekar","leads":38,"touched":38,"notp":10,"pitched":0,"interested":2,"newl":0,"sales":1,"calls":516,"conn":214,"dur":27123,"tcalls":2,"tconn":2,"hrs":[[10,19,12],[11,60,30],[12,71,33],[13,11,5],[14,82,37],[15,85,27],[16,99,32],[17,40,15],[18,46,20],[19,3,3]],"cs":{"cal":5,"pc":2,"dc2":0,"talk":29,"tot":314}},{"rm":"Mitesh Aughade","cap":"Aadil Shaikh","leads":25,"touched":18,"notp":1,"pitched":1,"interested":0,"newl":7,"sales":0,"calls":121,"conn":28,"dur":1333,"tcalls":1,"tconn":0,"hrs":[[10,14,3],[11,31,3],[12,21,8],[13,2,1],[14,20,5],[15,10,2],[16,8,0],[17,5,1],[18,10,5]]},{"rm":"Shifa Farooqui","cap":"Mayuresh Karekar","leads":10,"touched":7,"notp":3,"pitched":1,"interested":0,"newl":3,"sales":0,"calls":85,"conn":70,"dur":15134,"tcalls":0,"tconn":0,"hrs":[[10,1,1],[11,16,9],[12,22,21],[13,2,2],[14,11,7],[15,10,10],[16,10,9],[17,2,2],[18,11,9]],"cs":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":205}},{"rm":"Pranesh Suvarna","cap":"Aadil Shaikh","leads":41,"touched":37,"notp":28,"pitched":1,"interested":0,"newl":4,"sales":1,"calls":148,"conn":47,"dur":6950,"tcalls":0,"tconn":0,"hrs":[[10,23,9],[11,36,6],[12,10,6],[13,4,1],[14,8,1],[15,23,9],[16,7,5],[17,2,1],[18,35,9]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":28}},{"rm":"Treza Fernandes","cap":"Mayuresh Karekar","leads":15,"touched":15,"notp":6,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":187,"conn":42,"dur":2338,"tcalls":0,"tconn":0,"hrs":[[10,12,3],[11,51,16],[12,33,5],[13,2,0],[14,9,1],[15,38,10],[16,24,3],[17,10,2],[18,8,2]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":12}},{"rm":"Dhruv Gupta","cap":"Kinjal Jain","leads":12,"touched":6,"notp":0,"pitched":0,"interested":2,"newl":6,"sales":0,"calls":28,"conn":1,"dur":42,"tcalls":0,"tconn":0,"hrs":[[10,5,0],[11,10,0],[12,2,0],[13,1,0],[14,4,0],[15,1,0],[17,4,1],[18,1,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":3}},{"rm":"Alfiya Sayyed","cap":"Kinjal Jain","leads":42,"touched":39,"notp":24,"pitched":0,"interested":0,"newl":3,"sales":2,"calls":76,"conn":13,"dur":362,"tcalls":1,"tconn":0,"hrs":[[10,11,1],[11,23,5],[12,9,1],[13,2,0],[14,13,3],[15,7,0],[16,4,3],[17,1,0],[18,6,0]],"cs":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":98}},{"rm":"Ajit Sahu","cap":"Mayuresh Karekar","leads":29,"touched":17,"notp":3,"pitched":3,"interested":2,"newl":12,"sales":1,"calls":186,"conn":84,"dur":24758,"tcalls":0,"tconn":0,"hrs":[[10,6,2],[11,46,20],[12,30,15],[13,4,1],[14,13,6],[15,29,15],[16,35,13],[17,10,5],[18,12,6],[19,1,1]],"cs":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":186}},{"rm":"Mustafa Wadiwala","cap":"Mayuresh Karekar","leads":32,"touched":29,"notp":11,"pitched":0,"interested":2,"newl":3,"sales":1,"calls":49,"conn":6,"dur":520,"tcalls":0,"tconn":0,"hrs":[[10,6,1],[11,15,0],[12,6,3],[14,8,1],[15,4,0],[18,7,1],[19,1,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":258}},{"rm":"Pinky Malviya","cap":"Kinjal Jain","leads":24,"touched":24,"notp":12,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":98,"conn":61,"dur":3575,"tcalls":0,"tconn":0,"hrs":[[10,9,7],[11,33,9],[12,15,13],[14,15,10],[15,8,6],[16,6,6],[17,5,5],[18,7,5]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":183}},{"rm":"Nikita Shelar","cap":"Mayuresh Karekar","leads":2,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":2,"sales":0,"calls":8,"conn":6,"dur":165,"tcalls":0,"tconn":0,"hrs":[[10,4,2],[11,4,4]]},{"rm":"Jagdish Yadav","cap":"Kinjal Jain","leads":20,"touched":19,"notp":5,"pitched":1,"interested":0,"newl":1,"sales":0,"calls":128,"conn":20,"dur":1094,"tcalls":0,"tconn":0,"hrs":[[10,20,2],[11,32,4],[12,26,5],[13,2,0],[14,10,0],[15,8,1],[16,7,1],[17,8,2],[18,15,5]],"cs":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":14}},{"rm":"Akshay Kamble","cap":"Aadil Shaikh","leads":24,"touched":24,"notp":10,"pitched":2,"interested":0,"newl":0,"sales":0,"calls":209,"conn":38,"dur":1633,"tcalls":0,"tconn":0,"hrs":[[10,27,8],[11,37,5],[12,23,2],[13,2,0],[14,29,1],[15,37,10],[16,12,4],[17,13,2],[18,28,6],[19,1,0]]},{"rm":"Ankush Jha","cap":"Aadil Shaikh","leads":21,"touched":19,"notp":12,"pitched":1,"interested":0,"newl":2,"sales":0,"calls":103,"conn":34,"dur":4849,"tcalls":0,"tconn":0,"hrs":[[10,11,3],[11,36,5],[12,20,9],[14,24,11],[15,6,4],[16,3,1],[17,2,1],[19,1,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":6}},{"rm":"Unassinged","cap":"-","leads":37,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":37,"sales":0,"calls":0,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[]},{"rm":"Sagar Rasam","cap":"Kinjal Jain","leads":13,"touched":13,"notp":12,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":95,"conn":25,"dur":1823,"tcalls":3,"tconn":1,"hrs":[[10,9,2],[11,33,7],[12,28,8],[14,11,5],[15,3,1],[16,4,1],[18,7,1]],"cs":{"cal":5,"pc":1,"dc2":0,"talk":7,"tot":6}},{"rm":"Mayuresh Karekar","cap":"Aakash Jangam","leads":5,"touched":2,"notp":0,"pitched":0,"interested":0,"newl":3,"sales":0,"calls":22,"conn":3,"dur":2106,"tcalls":0,"tconn":0,"hrs":[[11,11,0],[12,1,1],[14,4,0],[16,2,0],[17,2,1],[18,1,1],[19,1,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":5}},{"rm":"Mittal Rawal","cap":"Mayuresh Karekar","leads":24,"touched":23,"notp":11,"pitched":0,"interested":0,"newl":1,"sales":0,"calls":292,"conn":69,"dur":11489,"tcalls":0,"tconn":0,"hrs":[[10,17,6],[11,68,16],[12,73,10],[13,3,1],[14,19,3],[15,19,6],[16,47,13],[17,13,4],[18,32,10],[19,1,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":187}},{"rm":"Aakash Jangam","cap":"Vishakha Mehta - Quality Malad","leads":14,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":14,"sales":0,"calls":23,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[[11,18,0],[15,3,0],[16,1,0],[17,1,0]]},{"rm":"Nirav Gandhi","cap":"Mayuresh Karekar","leads":11,"touched":1,"notp":1,"pitched":0,"interested":0,"newl":10,"sales":0,"calls":201,"conn":88,"dur":4652,"tcalls":0,"tconn":0,"hrs":[[10,7,6],[11,21,7],[12,30,17],[14,17,10],[15,61,21],[16,48,17],[17,13,6],[18,4,4]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":3}},{"rm":"Yasir Abbas","cap":"Kinjal Jain","leads":20,"touched":20,"notp":3,"pitched":1,"interested":0,"newl":0,"sales":0,"calls":228,"conn":40,"dur":2313,"tcalls":5,"tconn":1,"hrs":[[10,53,14],[11,40,3],[12,45,6],[14,26,5],[15,20,3],[16,19,2],[17,7,2],[18,18,5]],"cs":{"cal":3,"pc":1,"dc2":0,"talk":55,"tot":7}},{"rm":"Veena George","cap":"Mayuresh Karekar","leads":7,"touched":1,"notp":0,"pitched":0,"interested":0,"newl":6,"sales":0,"calls":18,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[[10,7,0],[14,4,0],[18,2,0]]},{"rm":"Shubham Singh","cap":"Kinjal Jain","leads":8,"touched":8,"notp":5,"pitched":1,"interested":0,"newl":0,"sales":0,"calls":173,"conn":38,"dur":3747,"tcalls":3,"tconn":0,"hrs":[[10,15,2],[11,25,2],[12,29,11],[14,19,5],[15,27,5],[16,17,4],[17,13,3],[18,27,6],[19,1,0]],"cs":{"cal":3,"pc":0,"dc2":0,"talk":0,"tot":63}},{"rm":"Mahesh Kawalkar","cap":"Mayuresh Karekar","leads":6,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":6,"sales":0,"calls":0,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[]},{"rm":"Aakansha Mishra","cap":"Mayuresh Karekar","leads":1,"touched":1,"notp":0,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":7,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[[15,2,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2}},{"rm":"Mohit Azad","cap":"Mayuresh Karekar","leads":1,"touched":1,"notp":0,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":1,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":4}},{"rm":"Afreen Pathan","cap":"Aadil Shaikh","leads":3,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":3,"sales":0,"calls":0,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[]},{"rm":"Kinjal Jain","cap":"Aakash Jangam","leads":3,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":3,"sales":0,"calls":16,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[[11,9,0],[14,4,0],[15,3,0]],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2}},{"rm":"Durvesh Ghosh","cap":"Mayuresh Karekar","leads":1,"touched":1,"notp":0,"pitched":0,"interested":0,"newl":0,"sales":0,"calls":1,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[],"cs":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2}},{"rm":"Shaziya Bano Zakir Husain Siddique","cap":"Mayuresh Karekar","leads":1,"touched":0,"notp":0,"pitched":0,"interested":0,"newl":1,"sales":0,"calls":0,"conn":0,"dur":0,"tcalls":0,"tconn":0,"hrs":[]}],"apS":{"b":226,"d":206,"c":11,"fut":8},"apFut":[{"id":3165063,"rm":"Shashank Gour","d":"2026-12-09","t":"10:00"},{"id":3954047,"rm":"Shiba Parween","d":"2026-12-09","t":"11:00"},{"id":3954133,"rm":"Pranesh Suvarna","d":"2026-12-09","t":"11:00"},{"id":3166842,"rm":"Shashank Gour","d":"2026-12-09","t":"11:00"},{"id":3953852,"rm":"Mustafa Wadiwala","d":"2026-12-09","t":"11:00"},{"id":3954142,"rm":"Tauseef Ahmed","d":"2026-12-09","t":"15:00"},{"id":3065030,"rm":"Aakash Jangam","d":"2026-12-09","t":"16:00"},{"id":3954239,"rm":"Mustafa Wadiwala","d":"2026-12-09","t":"18:00"}],"csm":{"Aadil Shaikh":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":6},"Aakansha Mishra":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2},"Abdul Kadir":{"cal":6,"pc":1,"dc2":0,"talk":63,"tot":10},"Ajit Sahu":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":186},"Alfiya Sayyed":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":98},"Ankush Jha":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":6},"Dhruv Gupta":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":3},"Durvesh Ghosh":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2},"Jagdish Yadav":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":14},"Kinjal Jain":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":2},"Mahesh Tiwari":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":63},"Mayuresh Karekar":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":5},"Mittal Rawal":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":187},"Mohit Azad":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":4},"Mustafa Wadiwala":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":258},"Nidhi Gupta":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":230},"Nirav Gandhi":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":3},"Pinky Malviya":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":183},"Pranesh Suvarna":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":28},"Sagar Rasam":{"cal":5,"pc":1,"dc2":0,"talk":7,"tot":6},"Sapna Prasade":{"cal":5,"pc":2,"dc2":0,"talk":29,"tot":314},"Sharukh Khan":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":82},"Shashank Gour":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":114},"Shiba Parween":{"cal":2,"pc":0,"dc2":0,"talk":0,"tot":367},"Shifa Farooqui":{"cal":1,"pc":0,"dc2":0,"talk":0,"tot":205},"Shubham Singh":{"cal":3,"pc":0,"dc2":0,"talk":0,"tot":63},"Subhan Shaikh":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":81},"Tauseef Ahmed":{"cal":0,"pc":3,"dc2":0,"talk":96,"tot":57},"Treza Fernandes":{"cal":0,"pc":0,"dc2":0,"talk":0,"tot":12},"Yasir Abbas":{"cal":3,"pc":1,"dc2":0,"talk":55,"tot":7}},"hours":[{"h":10,"n":402,"conn":135},{"h":11,"n":965,"conn":210},{"h":12,"n":666,"conn":242},{"h":13,"n":58,"conn":21},{"h":14,"n":501,"conn":155},{"h":15,"n":543,"conn":182},{"h":16,"n":495,"conn":158},{"h":17,"n":211,"conn":76},{"h":18,"n":358,"conn":121},{"h":19,"n":13,"conn":5}],"dailyc":[{"d":"2026-12-01","n":12,"conn":0},{"d":"2026-12-02","n":669,"conn":177},{"d":"2026-12-03","n":470,"conn":169},{"d":"2026-12-04","n":879,"conn":257},{"d":"2026-12-07","n":1286,"conn":387},{"d":"2026-12-08","n":900,"conn":307},{"d":"2026-12-09","n":29,"conn":8}],"days":[{"d":"2026-12-01","n":66},{"d":"2026-12-02","n":100},{"d":"2026-12-03","n":64},{"d":"2026-12-04","n":43},{"d":"2026-12-05","n":60},{"d":"2026-12-06","n":54},{"d":"2026-12-07","n":45},{"d":"2026-12-08","n":41}],"rdays":[{"d":"2026-12-01","n":25},{"d":"2026-12-02","n":44},{"d":"2026-12-03","n":33},{"d":"2026-12-04","n":53},{"d":"2026-12-05","n":36},{"d":"2026-12-06","n":32},{"d":"2026-12-07","n":38},{"d":"2026-12-08","n":47}],"caps":["Aadil Shaikh","Aakash Jangam","Kinjal Jain","Mayuresh Karekar","Vishakha Mehta - Quality Malad"],"period":"2026-12-01 to 2026-12-09","today":"2026-12-09"};

/* ---------- multi-centre data ---------- */
var DC=null; var RAWK=null;try{DC=JSON.parse(localStorage.getItem("mccDC")||"null")}catch(mce){}
var hadD=false;try{hadD=!!localStorage.getItem("mccD")}catch(mce){}
if(!DC||typeof DC!=="object")DC={};
/* older builds kept the single-centre drop in mccD: bring it back instead of losing it */
if(!Object.keys(DC).length&&hadD&&D&&D.leads&&D.leads.length)DC={Malad:D};
var DCu=null;try{DCu=localStorage.getItem("mccDCu")||null}catch(mce){}
var MCCAT=null,MCCBUSY=false;
function mccServerLoad(cb){/* build 312c: the 360 page painted "No data for All centres yet" although the data worker had 4 centres / 9,165 leads. The peek/snapshot path answers getMccData with a 12 KB summary (no leads), and that summary was the only answer the page kept. apply() now checks the answer really carries leads; when it does not, it asks the data worker directly (cache-busted, no peek) and paints from that. */
 var apply=function(r,quiet){var okLeads=0;try{var d=(r&&r.data)||{};MCCIDX=(r&&r.centres)||null;MCCAT=(r&&r.at)||null;if(Object.keys(d).length){var im={};((r&&r.centres)||[]).forEach(function(x){im[nm(x.c)]=x.at||""});Object.keys(d).forEach(function(c){var sv=d[c];if(!sv)return;var cur=DC[c],sat=im[nm(c)]||"";if(!cur||!cur.__at||(sat&&sat!==cur.__at)){try{sv.__at=sat}catch(e){}DC[c]=sv}if(sv&&sv.leads&&sv.leads.length)okLeads+=sv.leads.length})}}catch(e){}
  if(!quiet){cb&&cb(null)}
  return okLeads};
 var direct=function(){try{var t="";try{t=sessionStorage.getItem("ap.tok")||""}catch(e){}if(!t)return;fetch("https://infinity-performance-hub-data.pages.dev/api/rpc?r="+Date.now().toString(36),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"getMccData",args:[t]})}).then(function(r){return r.json()}).then(function(j){var v=(j&&j.ok&&j.v)?j.v:null;if(v&&v.data){if(apply(v,true)){try{render()}catch(e){}}}}).catch(function(){})}catch(e){}};
 try{window.GSR().withSuccessHandler(function(r){var n=apply(r,false);if(!n)direct()}).withFailureHandler(function(e){direct();cb&&cb(String(e&&e.message||e))}).getMccData()}catch(e){direct();cb&&cb(String(e))}}

/* centre cache is per signed-in user: never let one user see centres cached by another */
function scopeDC(){try{var me=window.ME;if(!me)return;
 if(DCu&&me.email&&DCu!==me.email)DC={};
 if(!me.owner){
  if(!me.pages||(me.pages.indexOf("malad_cc")<0&&me.pages.indexOf("estimate")<0))DC={};
  else if(me.centres&&me.centres.length){var ok=me.centres.map(nm);Object.keys(DC).forEach(function(c){if(ok.indexOf(nm(c))<0)delete DC[c]})}
 }
 DCu=me.email||"";
 try{if(Object.keys(DC).length)localStorage.setItem("mccDC",JSON.stringify(DC));else localStorage.removeItem("mccDC");localStorage.setItem("mccDCu",DCu)}catch(e){}
}catch(e){}}
function ceNames(){return Object.keys(DC).sort()}
function fn0(n){return String(n==null?0:n).replace(/\B(?=(\d{3})+(?!\d))/g,",")}
function emptyD(){return {leads:[],rms:[],caps:[],apS:null,apFut:[],csm:{},hours:[],dailyc:[],days:[],rdays:[],today:"",period:"no files yet"}}
var ROSTER=[],baseTries=0;
function setRoster(arr){var pref=["Malad","Nariman Point","Navi Mumbai","Pune","Thane"].map(nm);
 arr.sort(function(a,b){var ia=pref.indexOf(nm(a)),ib=pref.indexOf(nm(b));if(ia<0)ia=99;if(ib<0)ib=99;return ia-ib||String(a).localeCompare(String(b))});ROSTER=arr}
function allC(){var a=ROSTER.slice();ceNames().forEach(function(c){if(a.map(nm).indexOf(nm(c))<0)a.push(c)});return a}
function dcKey(c){return ceNames().filter(function(x){return nm(x)===nm(c)})[0]||null}
function cCount(c){var k=dcKey(c);if(!k)return 0;var n=((DC[k]&&DC[k].leads)||[]).length;if(n)return n;try{if(window.__LR&&window.__LR.by&&window.__LR.by[c])return window.__LR.by[c].leads}catch(e){}return 0}
function mergeD(L){if(L.length===1)return L[0];
 var o={leads:[],rms:[],caps:[],apS:null,apFut:[],csm:{},today:"0000",pmin:"9999-99-99"},H={},DY={},ND={},RD={},cp={};
 var add=function(m,a){(a||[]).forEach(function(x){var g=m[x.d]=m[x.d]||{d:x.d,n:0,conn:0};g.n+=x.n;g.conn+=(x.conn||0)})};
 L.forEach(function(x){o.leads=o.leads.concat(x.leads);o.rms=o.rms.concat(x.rms);
  (x.hours||[]).forEach(function(h){var g=H[h.h]=H[h.h]||{h:h.h,n:0,conn:0};g.n+=h.n;g.conn+=h.conn});
  add(DY,x.dailyc);add(ND,x.days);add(RD,x.rdays);(x.caps||[]).forEach(function(c){cp[c]=1});
  if(x.apS){o.apS=o.apS||{b:0,d:0,c:0,fut:0};["b","d","c","fut"].forEach(function(k){o.apS[k]+=x.apS[k]||0})}
  o.apFut=o.apFut.concat(x.apFut||[]);Object.assign(o.csm,x.csm||{});
  if(x.today>o.today)o.today=x.today;var p0=String(x.period||"").split(" to ")[0];if(p0&&p0<o.pmin)o.pmin=p0});
 var srt=function(m){return Object.keys(m).sort().map(function(k){return m[k]})};
 o.hours=Object.keys(H).map(function(k){return H[k]}).sort(function(a,b){return a.h-b.h});
 o.dailyc=srt(DY);o.days=srt(ND).map(function(x){return {d:x.d,n:x.n}});o.rdays=srt(RD).map(function(x){return {d:x.d,n:x.n}});
 o.caps=Object.keys(cp).sort();o.apFut.sort(function(a,b){return (a.d+a.t)<(b.d+b.t)?-1:1});o.apFut=o.apFut.slice(0,25);
 o.period=o.pmin+" to "+o.today;delete o.pmin;return o}
var MCCIDX=null;
function cEndName(c){var d=DC[c];if(!d)return "";var p=String(d.period||"").split(" to ");return p[1]||d.today||""}
function newestEnd(){var e="";Object.keys(DC).forEach(function(c){var v=cEndName(c);if(v>e)e=v});return e}
function staleList(){var ne=newestEnd(),o=[];if(!ne)return o;Object.keys(DC).forEach(function(c){var v=cEndName(c);if(v&&v<ne)o.push({c:c,end:v})});return o}
function freshNote(){var s=staleList();if(!s.length)return "";return " \u00b7 \u26a0 older: "+s.map(function(x){return x.c+" (data to "+x.end+")"}).join(", ")}
function idxOf(c){try{var k=nm(c);var a=MCCIDX||[];for(var i=0;i<a.length;i++){if(nm(a[i].c)===k)return a[i]}}catch(e){}return null}
function pubLabel(at){if(!at)return "";try{var d=new Date(at);return d.toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){return ""}}
function pubStrip(){try{if(!MCCIDX||!MCCIDX.length)return "not published yet - drop the folder once to publish";return MCCIDX.map(function(x){return esc(x.c)+": "+((x.at||MCCAT)?esc(pubLabel(x.at||MCCAT)):"not published")+(x.period?(" \u00b7 data to "+esc(String(x.period).split(" to ")[1]||x.today||"")):"")}).join(" \u00b7 ")}catch(e){return ""}}
function pubLine(){var i=idxOf(st.ce);if(!i||!i.at)return "";return " \u00b7 published "+pubLabel(i.at)}
function ceOpts(){var all=allC(),tot=sum(all,function(c){return cCount(c)});
 return '<option value="All"'+(st.ce==="All"?" selected":"")+'>All centres \u2014 '+fn0(tot)+' leads</option>'
 +all.map(function(c){var n=cCount(c),ce2=cEndName(c),ne=newestEnd(),oldf=!!(ce2&&ne&&ce2<ne);return '<option value="'+esc(c)+'"'+(st.ce===c?" selected":"")+'>'+esc(c)+' \u2014 '+(n?fn0(n)+' leads':'no files yet')+(oldf?' \u00b7 data to '+esc(ce2):'')+'</option>'}).join("")}
function setCentre(ce){var n=ceNames();
 if(ce!=="All"&&allC().map(nm).indexOf(nm(ce))<0&&!dcKey(ce))ce=n.length>1?"All":(n[0]||"All");
 st.ce=ce;D=ce==="All"?mergeD(n.map(function(k){return DC[k]})):(DC[dcKey(ce)]||emptyD());try{localStorage.setItem("mccCeSel",ce)}catch(e){}}
function ceLabel(){return st.ce==="All"?(allC().length>1?"All centres":(allC()[0]||"No centre")):st.ce}
var _cesv="";try{_cesv=localStorage.getItem("mccCeSel")||""}catch(e){}
setCentre(_cesv&&ceNames().map(nm).indexOf(nm(_cesv))>=0?_cesv:(ceNames().length>1?"All":ceNames()[0]));

/* ---------- sidebar: important pages on top, rest scrolls ---------- */
(function(){var T=$("tabs"),PIN=["Overview","360 Report","Estimate & Gaps","Agent Growth Tracker","Sales Report","Lead Report"];
 function order(){if(!T)return;var bs=[].slice.call(T.querySelectorAll("button"));if(!bs.length)return;
  var REST=["Day-wise Report","Center Wise","TL Wise","Agent Report","Agent Wise","Zero This Month","Tenure Wise","Prospect"];var _ord=REST.concat(bs.map(function(b){return b.textContent.trim()}).filter(function(t){return REST.indexOf(t)<0}));var seq=_ord.map(function(t){return bs.filter(function(x){return x.textContent.trim()===t})[0]}).filter(Boolean);
  /* Build 121: Vikas does not want the "More pages" caption in the sidebar. The pages
     stay exactly as they are and keep their order - only the caption is gone. */
  var sep=$("navSep");if(sep)sep.remove();
  var n=1,done={};
  PIN.forEach(function(p){var b=bs.filter(function(x){return x.textContent.trim()===p})[0];if(b){b.style.order=n++;done[p]=1}});
  seq.forEach(function(b){if(!done[b.textContent.trim()])b.style.order=n++})}
 try{new MutationObserver(order).observe(T,{childList:true})}catch(mce){}
 order();setTimeout(order,1200);setTimeout(order,4000);setTimeout(order,9000)})();
/* ---------- helpers ---------- */
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function n0(n){return (n==null||isNaN(n))?0:n}
function pc(a,b){return b?(100*a/b).toFixed(1)+"%":"-"}
function dayDiff(a,b){return Math.max(0,Math.floor((new Date(a)-new Date(b))/864e5))}
function age(l){return dayDiff(D.today,l.d)}
function idle(l){return dayDiff(D.today,l.last||l.d)}
function fmtDur(s){if(!s)return "-";var m=Math.floor(s/60);return m?m+"m "+(s%60)+"s":s+"s"}
var C={int:"#f59e0b",onb:"#0ea5e9",paid:"#10b981",newl:"#94a3b8",pit:"#7c3aed",np:"#f97316"};
function stPill(l){var s=l.st,cls="m";if(s==="INTERESTED")cls="y";else if(s==="ONBOARDING")cls="b";else if(s==="PAID"||l.conv)cls="g";else if(s==="NEW LEAD")cls="m";else if(l.sub==="PITCHED")cls="p";return '<span class="mpl '+cls+'">'+esc(s)+'</span>'}
/* heat score: explainable, 0-150 */
function heat(l){if(l.conv||/NOT INTERESTED|INVALID|DND|JUNK/i.test(l.sub||""))return 0;
 var h=l.st==="INTERESTED"?100:l.st==="ONBOARDING"?90:l.sub==="PITCHED"?75:l.st==="NEW LEAD"?55:45;
 var a=age(l);if(a<=1)h+=15;else if(a<=3)h+=8;
 var id=idle(l);if(id>=2)h-=Math.min(40,(id-1)*8);
 if(l.src==="FBALL")h+=10;else if(l.src==="google")h+=5;
 if(l.calls>=5&&!l.conv&&l.st!=="INTERESTED")h-=15;
 if(l.kind==="Repeat")h-=5;
 return Math.max(0,Math.min(150,h))}
function reasons(l){var r=[];var a=age(l),id=idle(l);
 if(l.st==="INTERESTED")r.push(["hot","⭐ Interested"]);
 if(l.st==="ONBOARDING")r.push(["hot","📝 Onboarding"]);
 if(l.sub==="PITCHED")r.push(["warm","🎯 Pitched"]);
 if(a<=1)r.push(["good","🌱 Fresh "+(a===0?"today":"1d")]);
 if(l.st==="NEW LEAD")r.push(["warm","🧊 Not worked"]);
 if(id>=2)r.push(["hot","⏰ idle "+id+"d"]);
 if(l.src==="FBALL")r.push(["good","FBALL converts"]);
 if(l.calls>=5&&!l.conv)r.push(["","😪 "+l.calls+" calls"]);
 if(l.cn>0)r.push(["good","☎️ picks up"]);
 return r.slice(0,4)}
function heatBar(h){var c=h>=100?"var(--p4)":h>=70?"var(--p3)":"var(--p6)";return '<span class="mhtb"><i style="width:'+Math.round(h/150*100)+'%;background:'+c+'"></i></span> <b>'+h+'</b>'}
function bestHour(l){if(l.ch&&l.ch.length){var cnt={},best=null,bn=0;l.ch.forEach(function(h){cnt[h]=(cnt[h]||0)+1;if(cnt[h]>bn){bn=cnt[h];best=h}});return {h:best,own:true}}
 var r=D.rms.find(function(x){return x.rm===l.rm});if(r&&r.hrs&&r.hrs.length){var bh=null,br=-1;r.hrs.forEach(function(x){var rt=x[2]/x[1];if(rt>br){br=rt;bh=x[0]}});if(bh!=null)return {h:bh,own:false}}
 var g=D.hours.filter(function(x){return x.n>50}).sort(function(a,b){return b.conn/b.n-a.conn/a.n})[0];return g?{h:g.h,own:false}:null}
function btChip(l){var b=bestHour(l);return b?'<span class="mchip'+(b.own?" good":"")+'">🕐 '+(b.own?"picks ":"")+"~"+b.h+":00</span>":""}
function leads(){if(!st.cap)return D.leads.slice();var s={};D.rms.forEach(function(r){if(r.cap===st.cap)s[r.rm]=1});return D.leads.filter(function(l){return s[l.rm]})}
function rms(){return D.rms.filter(function(r){return !st.cap||r.cap===st.cap})}
function sum(a,f){return a.reduce(function(x,y){return x+f(y)},0)}
/* generic sortable table */
function tbl(id,cols,data,defK,defD,foot){var so=st.sort[id]||{mk:defK,d:defD};
 data=data.slice().sort(function(a,b){var x=a[so.mk],y=b[so.mk];if(x==null)x="";if(y==null)y="";var c=(typeof x==="number"&&typeof y==="number")?x-y:String(x).localeCompare(String(y));return c*so.d});
 return '<div class="mtw"><table data-nogt class="'+(cols.length<=5?"narrow":cols.length<=8?"mid":"wide")+'"><thead><tr>'+cols.map(function(c){return '<th data-tb="'+id+'" data-k="'+c.mk+'" class="'+(c.l?"l":"")+'">'+c.t+'<span class="marr'+(so.mk===c.mk?" on":"")+'">'+(so.mk===c.mk?(so.d>0?"▲":"▼"):"⇅")+'</span></th>'}).join("")+'</tr></thead><tbody>'+data.map(function(r){return '<tr'+(r.__ck?' class="ck" data-ck="'+esc(r.__ck)+'"':"")+'>'+cols.map(function(c){return '<td class="'+(c.l?"l":"")+'">'+(c.f?c.f(r):esc(r[c.mk]))+'</td>'}).join("")+'</tr>'}).join("")+'</tbody>'
 +(foot?'<tfoot><tr style="font-weight:700;background:rgba(0,0,0,.045)">'+cols.map(function(c){return '<td class="'+(c.l?"l":"")+'" style="border-top:2px solid var(--line)">'+(c.tot?c.tot(data):"")+'</td>'}).join("")+'</tr></tfoot>':"")
 +'</table></div>'}
function leadCols(extra,mg){var c=[{mk:"id",t:"ID",l:1,tot:function(){return "TOTAL"}},{mk:"rm",t:"Counsellor",l:1},{mk:"src",t:"Source",l:1},{mk:"st",t:"Status",l:1,f:function(l){return stPill(l)}},{mk:"sub",t:"Sub-status",l:1,f:function(l){return esc(l.sub||"-")}},{mk:"d",t:"Lead date",l:1},{mk:"idleN",t:"Idle",f:function(l){var i=idle(l);return i>=2?'<b class="mbd">'+i+'d</b>':i+"d"}},{mk:"calls",t:"Calls",tot:function(d){return fn0(sum(d,function(l){return l.calls||0}))}}];if(mg){c.splice(2,0,{mk:"__tl",t:"TL",l:1});c.push({mk:"last",t:"Last activity",l:1})}if(extra)c.push({mk:"heatN",t:"Heat",f:function(l){return heatBar(heat(l))}});return c}
function withKeys(a){return a.map(function(l){l.idleN=idle(l);l.heatN=heat(l);return l})}
/* ---------- tabs ---------- */
var TABS=[["ov","🏠 Overview"],["mgmt","📊 Management"],["ins","💡 Insights"],["why","📉 Why No Sales"],["coun","👥 Counsellors"],["growth","🚀 Growth"],["pros","💼 Prospects"],["queue","🎯 Smart Queue"],["rescue","🚑 Rescue List"],["mmsn","🏆 Mission"],["src","🌐 Sources"],["sheet","📄 Sheet reports"]];
/* ---------- Management read: compact block at the top of 360 ---------- */
function mgtCompute(){
 var L=leads(),R=rms();
 var tl={};R.forEach(function(r){if(r.rm)tl[r.rm]=r.cap||""});
 var sub_=function(l){return String(l.sub||"")},tch=function(l){return !!l.touched};
 function st_(ls){var n=ls.length,np=0,un=0,sa=0;
  ls.forEach(function(l){if(sub_(l)==="NOT PITCHED")np++;if(!tch(l))un++;sa+=l.conv||0});
  return {n:n,np:np,un:un,sa:sa,rate:n?sa/n:0};}
 function rmCe_(rm){var k=nm(rm);var found="";Object.keys(DC||{}).forEach(function(c){if(found)return;((DC[c]||{}).rms||[]).forEach(function(r){if(nm(r.rm)===k)found=c})});return found}
 function own_(ls){var m={};
  ls.forEach(function(l){if(tch(l)&&sub_(l)!=="NOT PITCHED")return;var k=l.rm||"Unassigned";var o=m[k]||(m[k]={rm:k,tl:tl[k]||"",n:0});o.n++});
  return Object.keys(m).map(function(k){return m[k]}).sort(function(a,b){return b.n-a.n}).slice(0,3);}
 function sTxt(x){return Math.round(x*10)/10;}
 function card(icon,title,colour,ls,action,opt){
  opt=opt||{};var bk=opt.bk||"n";
  var s=st_(ls),worth=s.np*s.rate*23937;
  var allCe_=(typeof st!=="undefined"&&st&&st.ce==="All");
  var ow=own_(ls).map(function(o){var ce=allCe_?rmCe_(o.rm):"";return '<span data-mgo="'+bk+'|all|'+esc(o.rm)+'" title="Click to see '+esc(o.rm)+'\u2019s leads">'+esc(o.rm)+' ('+esc(ce||o.tl||"-")+') '+o.n+'</span>'}).join(" \u00b7 ");
  if(allCe_)ow=ow+' <span class="mut">\u00b7 top owners across all centres</span>';
  var leak=opt.leak||('<b data-mgo="'+bk+'|np" title="Click to see these leads">'+fn0(s.np)+'</b> called but never pitched ('+pc(s.np,s.n)+') \u00b7 <b data-mgo="'+bk+'|un" title="Click to see these leads">'+fn0(s.un)+'</b> never called');
  return {worth:worth,unW:s.un*s.rate*23937,np:s.np,un:s.un,
   h:'<div class="mgtc" style="--c:'+colour+'">'
    +'<div class="mgth">'+icon+' '+title+' <b data-mgo="'+bk+'|all" title="Click to see all '+fn0(s.n)+'">'+(opt.big||fn0(s.n))+'</b> <span class="mgtu">'+(opt.small||"came in")+'</span></div>'
    +'<div class="mgtl">'+leak+'</div>'
    +'<div class="mgtrow"><b>Owner:</b> '+(ow||"no single owner")+'</div>'
    +(opt.tooNew?'<div class="mgtw">Costing: too new to rate - <b>'+fn0(s.sa)+' sale'+(s.sa===1?'':'s')+'</b> from '+fn0(s.n)+' so far. Repeat sales in December came from leads created months earlier.</div>':(s.sa?'<div class="mgtw" data-mgo="'+bk+'|np" title="Click to see the leads behind this">Costing ~<b>'+sTxt(worth/23937)+' sales</b> a month</div>':'<div class="mgtw mut">No sales in this bucket yet - leak count only.</div>'))
    +'<div class="mgta">\u2192 '+esc(action)+'</div>'
    +'</div>'};
 }
 var A=L.filter(function(l){return l.kind==="New"}),B=L.filter(function(l){return l.kind==="Repeat"}),C=L.filter(function(l){return l.ab});
 var apS=(typeof D!=="undefined"&&D&&D.apS)?D.apS:null;
 var c1=card("\ud83c\udf31","New leads","var(--p2)",A,"Pitch on the call that already happened.",{bk:"n"});
 var c2=card("\ud83d\udd01","Repeat leads","var(--p5)",B,"Existing customer: one more pitch, counted.",{bk:"r",tooNew:true});
 var c3=card("\ud83d\udcc5","Appointments","var(--p7)",C,"Same-day closing call after the meeting.",apS?{bk:"a",big:fn0(apS.d)+"/"+fn0(apS.b),small:"attended / booked",leak:'<b data-mgo="a|np" title="Click to see these leads">'+fn0(c3np(C))+'</b> of the '+fn0(C.length)+' appointment leads called but never pitched \u00b7 <b data-mgo="a|un" title="Click to see these leads">'+fn0(c3un(C))+'</b> never called'}:{bk:"a"});
 var anySale=(c1.worth+c3.worth)>0;
 var rank=[["Close the appointment, do not stop at attended",c3.worth,"a|np",c3.np],["Pitch every new lead that was already called",c1.worth,"n|np",c1.np],["Call the "+fn0(c1.un)+" new leads nobody has touched yet",c1.unW,"n|un",c1.un]];
 rank.sort(function(a,b){return anySale?(b[1]-a[1]):(b[3]-a[3])});rank=rank.slice(0,3);
 var sales=sum(L,function(l){return l.conv});
 var sr0=mccSalesRows(),srT=sr0.length,srS=srT?mccSplit(sr0):null;
 var line=srS?('<b>'+fn0(L.length)+' leads came in, '+fn0(srT)+' sales:</b> '+fn0(srS.n)+' from new leads, '+fn0(srS.r)+' from repeat leads, '+fn0(srS.old)+' from the old pool (leads created before this period).'):('<b>'+fn0(L.length)+' leads came in, '+fn0(sales)+' sales.</b>');
 var cards='<div class="mgtg">'+c1.h+c2.h+c3.h+'</div>';
 MGRANK='<div class="mgtr"><span class="mgtx">Top three actions by sale count:</span>'
  +rank.map(function(r,i){return '<span class="mgti" data-mgo="'+r[2]+'" title="Click to see the leads behind this action"><b>'+(i+1)+'.</b> '+esc(r[0])+' <i>'+(anySale?(r[1]?sTxt(r[1]/23937)+' sales':'no sales yet'):fn0(r[3])+' leads')+'</i></span>'}).join("")
  +'</div>';
 var note='<div class="mgtn">A lead can sit in two buckets (an appointment lead is also a new or repeat lead), so do not add the three together. Appointments: '+(apS?fn0(apS.b)+' booked, '+fn0(apS.d)+' attended, '+fn0(apS.c)+' paid':'not loaded')+' in the Appointment report; '+fn0(C.length)+' of those records match leads in the lead files. Sale counts use each bucket\u2019s own rate from the lead files; take the actions one at a time, not as a sum. Sales here are only leads created in this period - the Sales Report also counts sales from older leads, so its total is higher. Click any number to open the leads behind it.</div>';
 return {line:line,cards:cards,note:note,rank:MGRANK};
}
function mgtCards(){var r=mgtCompute();return '<div class="mgt">'+r.cards+r.note+'</div>'}
function mgtRank(){return mgtCompute().rank}
function mgtSummary(){
 var rows=mccTagged(true),by={};
 rows.forEach(function(x){var k=x.ce;(by[k]=by[k]||{t:0,n:0,r:0,o:0}).t++;if(x.__p==="new")by[k].n++;else if(x.__p==="rep")by[k].r++;else by[k].o++});
 var names=ceNames(),tot=0,totL=0;
 names.forEach(function(k){var d=DC[k]||{};totL+=(d.leads||[]).length;tot+=(by[nm(k)]||{t:0}).t});
 var ledReady=!!(typeof MCCLED!=="undefined"&&MCCLED&&MCCLED.data);var parts=[];
 names.forEach(function(k){
  var d=DC[k]||{},ls=d.leads||[],b=by[nm(k)]||{t:0,n:0,r:0,o:0};
  var npc=ls.filter(function(l){return l.sub==="NOT PITCHED"}).length;
  var on=(st.ce!=="All"&&nm(st.ce)===nm(k))?" on":"";
  parts.push('<div class="mgsr'+on+'" data-mgce="'+esc(k)+'" title="Switch to '+esc(k)+'"><b>'+esc(k)+'</b>'
   +'<span class="mgsn">'+fn0(ls.length)+'</span><span class="mgsl2">leads</span>'
   +'<span class="mgsn">'+((MCCLED&&MCCLED.data)?fn0(b.t):'\u2014')+'</span><span class="mgsl2">sales</span>'
   +'<span class="mgss">'+fn0(b.n)+' new \u00b7 '+fn0(b.r)+' repeat \u00b7 '+fn0(b.o)+' old pool</span>'
   +'<span class="mgss">'+fn0(npc)+' not pitched</span></div>');
 });
 return '<div class="mgsm"><div class="mgsh"><b>'+fn0(totL)+' leads came in, '+(ledReady?fn0(tot)+' sales in the Sales Report':'sales still loading (Sales Report sheet is being read)')+'</b> in '+esc(D.period||"this period")+'. One line per centre, click a line to switch the centre.</div>'
  +(parts.length?'<div class="mgsl">'+parts.join("")+'</div>':'')+'</div>'}
function c3np(ls){return ls.filter(function(l){return String(l.sub||"")==="NOT PITCHED"}).length}
function c3un(ls){return ls.filter(function(l){return !l.touched}).length}
function mgmtOpen(bk,w,rm){
 var L=leads(),R=rms(),tl={};
 R.forEach(function(r){if(r.rm)tl[r.rm]=r.cap||""});
 var A=L.filter(function(l){return l.kind==="New"}),B=L.filter(function(l){return l.kind==="Repeat"}),C=L.filter(function(l){return l.ab});
 var ls=bk==="n"?A:bk==="r"?B:C,nm=bk==="n"?"New leads":bk==="r"?"Repeat leads":"Appointment leads";
 if(rm)ls=ls.filter(function(l){return (l.rm||"Unassigned")===rm});
 var t=nm+(rm?" \u00b7 "+rm:""),note="";
 if(w==="np"){ls=ls.filter(function(l){return String(l.sub||"")==="NOT PITCHED"});t+=" \u00b7 called but never pitched";note="The call happened but the sub-status is still NOT PITCHED - the pitch itself was never made."}
 else if(w==="un"){ls=ls.filter(function(l){return !l.touched});t+=" \u00b7 never called";note="No call is logged on these leads at all."}
 else{note="Every lead in this bucket in the dropped files."}
 ls.forEach(function(l){l.__tl=tl[l.rm]||"-";l.idleN=idle(l)});
 ls.sort(function(a,b){return (b.idleN||0)-(a.idleN||0)});
 var cols=[{mk:"id",t:"ID",l:1},{mk:"rm",t:"Counsellor",l:1},{mk:"__tl",t:"TL",l:1},{mk:"st",t:"Status",l:1,f:function(l){return stPill(l)}},{mk:"sub",t:"Sub-status",l:1,f:function(l){return esc(l.sub||"-")}},{mk:"d",t:"Lead date",l:1},{mk:"last",t:"Last activity",l:1,f:function(l){return esc(l.last||"never")}},{mk:"idleN",t:"Idle",f:function(l){return l.idleN+"d"}},{mk:"calls",t:"Calls"}];
 openPanel(t+' <small>'+ls.length+' leads</small>',(note?'<div class="mnote">'+note+'</div>':'')+tbl("mgo",cols,ls,"idleN",-1)+'<div class="mnote">Click a header to sort. Idle = days since the last logged touch.</div>');
}
document.addEventListener("click",function(e){var rv=e.target.closest&&e.target.closest("[data-rev]");if(rv){revOpen(rv.getAttribute("data-rev"));return}var t=e.target.closest&&e.target.closest("[data-mgo]");if(!t)return;var a=t.getAttribute("data-mgo").split("|");mgmtOpen(a[0],a[1],a[2]||"")});
/* ---------- revenue sources (Sales Report ledger) ---------- */
var MCCLED={data:null,err:null,busy:false,tried:false};try{window.__MCC=MCCLED;}catch(e){}
function mccLedLoad(cb){
 if(MCCLED.data||MCCLED.busy){cb&&cb();return}
 if(MCCLED.tried&&MCCLED.err&&Date.now()-((MCCLED.at)||0)<5000){cb&&cb();return}
 MCCLED.busy=true;MCCLED.tried=true;

 /* 23 Dec: apna fetch - lazy gate is call ko park kar deta tha aur MCCLED hamesha busy reh jata tha (360 par sales 0/blank) */
 try{
  window.__rpcPost(JSON.stringify({fn:"getSalesLedger",args:[TOK]}),3,1500)
   .then(function(j){return ledUnzip(j.v)})
   .then(function(pp){try{MCCLED.data=ledDecode(pp)}catch(e){MCCLED.err=String(e&&e.message||e)}MCCLED.busy=false;cb&&cb()})
   .catch(function(e){MCCLED.err=String((e&&e.message)||e||"read failed");MCCLED.at=Date.now();MCCLED.busy=false;cb&&cb()});
 }catch(e){MCCLED.err=String(e&&e.message||e);MCCLED.busy=false;cb&&cb()}
}
function mccPeriod(){var p=String((D&&D.period)||"").split(" to ");return {a:(p[0]||"").trim(),b:(p[1]||p[0]||"").trim()}}
function mccSalesRows(all){
 var v=MCCLED.data;if(!v||!v.length)return [];
 var ce=(!all&&st.ce&&st.ce!=="All")?nm(st.ce):"",pr=mccPeriod(),out=[];
 for(var i=1;i<v.length;i++){var x=v[i];if(!x||!x[0])continue;var iso=isoOf(x[0]);if(!iso)continue;
  if(pr.a&&iso<pr.a)continue;if(pr.b&&iso>pr.b)continue;
  var c=nm(x[18]);if(ce&&c!==ce)continue;
  out.push({d:iso,ce:c,ag:String(x[3]||"").trim(),cust:String(x[4]||"").trim(),src:mccSrc(x[15]),md:String(x[12]||"").trim(),ln:String(x[2]||"").trim()});
 }
 return out}
function mccKindMap(){var m={};Object.keys(DC).forEach(function(k){(DC[k].leads||[]).forEach(function(l){if(l.id!=null)m[String(l.id)]=l.kind})});return m}
function mccConv(ce){var o={n:0,r:0};
 function take(ls){(ls||[]).forEach(function(l){if(!l.conv)return;if(l.kind==="New")o.n++;else if(l.kind==="Repeat")o.r++})}
 var ks=Object.keys(DC||{});
 if(ks.length){ks.forEach(function(k){if(ce&&nm(k)!==ce)return;take(DC[k]&&DC[k].leads)})}
 else if(typeof D!=="undefined"&&D)take(D.leads);
 return o}
function mccNormAg(s){return String(s||"").toLowerCase().replace(/\s+/g," ").trim()}
function mccTagged(all){
 var rows=mccSalesRows(all),ce=(!all&&st.ce&&st.ce!=="All")?nm(st.ce):"",cv=[];
 Object.keys(DC||{}).forEach(function(k){if(ce&&nm(k)!==ce)return;
  ((DC[k]&&DC[k].leads)||[]).forEach(function(l){if(!l.conv)return;
   cv.push({ce:nm(k),ag:mccNormAg(l.rm),k:(l.kind==="Repeat"?"rep":"new"),pd:String(l.pd||"").slice(0,10),used:0})})});
 function dn(s){var m=String(s||"").match(/^(\d{4})-(\d{2})-(\d{2})/);return m?Date.UTC(+m[1],+m[2]-1,+m[3])/864e5:null}
 function take(s,tol){var d=dn(s.d),a=mccNormAg(s.ag);
  for(var i=0;i<cv.length;i++){var v=cv[i];if(v.used||v.ce!==s.ce||v.ag!==a)continue;
   if(v.pd){if(d===null)continue;var dd=dn(v.pd);if(dd===null||Math.abs(dd-d)>tol)continue}
   v.used=1;s.__p=v.k;return}}
 rows.forEach(function(s){take(s,0)});
 rows.forEach(function(s){if(!s.__p)take(s,3)});
 rows.forEach(function(s){if(!s.__p)s.__p="old"});
 return rows}
function mccSplit(){var r=mccTagged(),o={n:0,r:0,old:0};
 r.forEach(function(s){if(s.__p==="new")o.n++;else if(s.__p==="rep")o.r++;else o.old++});
 return o}
var MCCSRC={"fball":"FBALL","google":"Google","facebook":"Facebook","chat360bot":"Chat360bot","whatsapp":"WhatsApp","obd":"OBD","rcs":"RCS","email":"EMAIL","yahoo":"Yahoo","employee":"Employee","outbrain":"Outbrain","missed call":"Missed Call","organic_website_homepage":"Organic website","unknown":"Unknown","reference":"Reference","instagram":"Instagram","website":"Website","justdial":"JustDial"};
function mccSrc(s){var t=String(s||"").trim();if(!t)return "";var k=t.toLowerCase().replace(/\s+/g," ");if(MCCSRC[k])return MCCSRC[k];return t.charAt(0).toUpperCase()+t.slice(1)}
function mccCeNm(k){var n=ceNames(),o=String(k||"");n.forEach(function(x){if(nm(x)===o)o=x});return o.charAt(0).toUpperCase()+o.slice(1)}
function mccOddConv(ce){var hit=null;
 Object.keys(DC||{}).forEach(function(k){if(ce&&nm(k)!==ce)return;
  ((DC[k]&&DC[k].leads)||[]).forEach(function(l){if(l.conv&&!l.pd&&String(l.id)==="3952881")hit={ce:mccCeNm(k),id:String(l.id),rm:String(l.rm||"")}})});
 return hit}
function mccGrp(rows,key){var m={},ord=[];rows.forEach(function(s){var k=key(s);if(!(k in m)){m[k]=0;ord.push(k)}m[k]++});ord.sort(function(a,b){return m[b]-m[a]||String(a).localeCompare(String(b))});return ord.map(function(k){return {k:k,n:m[k]}})}
function mccPct(n,t){return t?(Math.round(1000*n/t)/10)+"%":"0%"}
function revRow(kind,k,n,tot,label){
 var sp=esc(kind)+":"+encodeURIComponent(k);
 return '<div class="rvr" data-rev="'+sp+'" title="Click to see these '+n+' sales"><span>'+esc(label)+'</span><b>'+n+'</b><i>'+mccPct(n,tot)+'</i></div>'}
function revCol(title,kind,items,tot){
 var cap=6,head=items.slice(0,cap),rest=items.slice(cap);
 var h=head.map(function(it){return revRow(kind,it.k,it.n,tot,it.l||it.k||"not recorded")}).join("");
 if(rest.length){var rn=0;rest.forEach(function(x){rn+=x.n});
  h+='<div class="rvr rvm" data-rev="'+esc(kind)+':__more" title="See all '+items.length+'"><span>+ '+rest.length+' more</span><b>'+rn+'</b><i>'+mccPct(rn,tot)+'</i></div>'}
 h+='<div class="rvr" style="font-weight:700;border-top:2px solid var(--line);background:rgba(0,0,0,.045)" title="Every sale in this period"><span>TOTAL</span><b>'+fn0(tot)+'</b><i>'+(tot?"100.0%":"-")+'</i></div>';
 return '<div class="rvc"><h4>'+title+'</h4>'+h+'</div>'}
function revBlock(){
 if(!D||!D.leads.length)return "";
 if(!MCCLED.data&&!MCCLED.err)return '<div class="mbx rvb"><h3>💰 Where the sales come from</h3><div class="mnote">Reading the Sales Report sheet...</div></div>';
 if(MCCLED.err)return '<div class="mbx rvb"><h3>💰 Where the sales come from</h3><div class="mnote">The Sales Report sheet could not be read for this login, so this block stays hidden.</div></div>';
 var rows=mccSalesRows(),tot=rows.length;
 if(!tot)return '<div class="mbx rvb"><h3>💰 Where the sales come from · '+esc(ceLabel())+'</h3><div class="mnote">No sale is recorded in the Sales Report for this centre in '+esc(D.period||"this period")+'.</div></div>';
 var srcs=mccGrp(rows,function(s){return s.src||""}).map(function(x){return {k:x.k,n:x.n,l:x.k||"source not recorded"}});
 var ags=mccGrp(rows,function(s){return s.ag||"not recorded"});
 var sp=mccSplit(rows);
 var split=[{k:"new",n:sp.n,l:"New leads, created in this period"},{k:"rep",n:sp.r,l:"Repeat leads, created in this period"},{k:"old",n:sp.old,l:"Old pool, lead created earlier"}];
 var h='<div class="mbx rvb"><h3>💰 Where the sales come from · '+esc(ceLabel())+' <small>'+esc(D.period||"")+' · '+tot+' sales in the Sales Report</small></h3>';
 h+='<div class="mnote" style="margin:0 0 8px">Every view below adds up to the same '+tot+' sales. Click any line to see the sales behind it. New and repeat come from the leads marked converted in this period\u2019s lead files; the rest are the old pool.</div>';
 h+='<div class="rvg">'+revCol("By lead source","src",srcs,tot)+revCol("By counsellor","ag",ags,tot)+revCol("New / repeat / old pool","split",split,tot)+(st.ce==="All"?revCol("By centre","ce",mccGrp(rows,function(s){return mccCeNm(s.ce)||"not recorded"}).map(function(x){return {k:x.k,n:x.n}}),tot):"")+'</div>';
 var od=mccOddConv((st.ce&&st.ce!=="All")?nm(st.ce):"");
 if(od)h+='<div class="mnote">'+esc(od.ce)+': lead '+esc(od.id)+(od.rm?' ('+esc(od.rm)+')':'')+' is marked converted in the lead file but has no payment date, and its Sales Report row has no lead number - it is counted here as a new-lead sale.</div>';
 var nr=srcs.filter(function(x){return !x.k})[0];
 if(nr)h+='<div class="mnote">'+nr.n+' of '+tot+' sales '+(nr.n===1?"has":"have")+' no source recorded in the Sales Report - shown above as "source not recorded", not dropped.</div>';
 h+='</div>';
 return h}
function revOpen(spec){
 var p=String(spec).split(":"),kind=p[0],val=decodeURIComponent(p[1]||"");
 var rows=mccSalesRows(),km=mccKindMap();
 if(val==="__more"){
  var items=kind==="src"?mccGrp(rows,function(s){return s.src||""}).map(function(x){return {k:x.k,n:x.n,l:x.k||"source not recorded"}})
   :kind==="ag"?mccGrp(rows,function(s){return s.ag||"not recorded"})
   :kind==="ce"?mccGrp(rows,function(s){return mccCeNm(s.ce)||"not recorded"})
   :[{k:"new",n:mccSplit(rows).n,l:"New leads, created in this period"},{k:"rep",n:mccSplit(rows).r,l:"Repeat leads, created in this period"},{k:"old",n:mccSplit(rows).old,l:"Old pool, lead created earlier"}];
  var tl={src:"lead source",ce:"centre",ag:"counsellor",split:"new / repeat / old pool"}[kind]||"group";
  var data=items.map(function(x){return {nm:(x.l||x.k||"not recorded"),n:x.n,sh:mccPct(x.n,rows.length)}});
  openPanel("💰 All sales by "+esc(tl)+" · "+esc(ceLabel())+" <small>"+rows.length+" sales</small>",'<div class="mnote">Every '+esc(tl)+' with at least one sale in '+esc(D.period||"")+'.</div>'+tbl("rvall",[{mk:"nm",t:tl.charAt(0).toUpperCase()+tl.slice(1),l:1},{mk:"n",t:"Sales"},{mk:"sh",t:"Share"}],data,"n",-1));
  return}
 var sel=rows.filter(function(s){
  if(kind==="src")return (s.src||"")===val;
  if(kind==="ce")return mccCeNm(s.ce)===val;
  if(kind==="ag")return (s.ag||"not recorded")===val;
  if(kind==="split")return true;
  return false});
 var nt=kind==="split"?'<div class="mnote">New and repeat are the leads marked converted in this period\u2019s lead files; every other sale in the Sales Report is the old pool. This is the full sales list for '+esc(ceLabel())+' in '+esc(D.period||"")+'.</div>':'<div class="mnote">Straight from the Sales Report sheet for '+esc(D.period||"")+'.</div>';
 var ttl={src:"Source",ce:"Centre",ag:"Counsellor",split:"New / repeat / old pool"}[kind]||"Sales";
 var val2=kind==="ce"?mccCeNm(val):val;
 var lab=kind==="split"?(kind==="split"?ceLabel():(val||"")):(val2||"source not recorded");
 var cols=[{mk:"d",t:"Sale date",l:1},{mk:"ag",t:"Counsellor",l:1},{mk:"ce",t:"Centre",l:1,f:function(r){return esc(mccCeNm(r.ce))}},{mk:"src",t:"Source",l:1,f:function(r){return esc(r.src||"not recorded")}},{mk:"md",t:"Payment mode",l:1,f:function(r){return esc(r.md||"-")}}];
 sel.sort(function(a,b){return a.d<b.d?1:-1});
 openPanel('💰 Sales · '+esc(ttl)+': '+esc(lab)+' <small>'+sel.length+' sales</small>',nt+tbl("rvs",cols,sel,"d",-1));
}
function insChips(){
 if(st.ce!=="All")return "";
 var out=[];
 ceNames().forEach(function(k){var d=DC[k];if(!d||!d.leads||!d.leads.length)return;
  var nw=d.leads.filter(function(l){return l.st==="NEW LEAD"}).length;
  var np=d.leads.filter(function(l){return l.sub==="NOT PITCHED"}).length;
  var ns=(d.rms||[]).filter(function(r){return (r.leads||0)>=15&&!(r.sales||0)}).length;
  out.push('<span class="mchip"><b>'+esc(k)+'</b> '+nw+' untouched · '+np+' not pitched · '+ns+' zero-sale</span>')});
 return out.length?'<div class="minschips">'+out.join("")+'</div>':""}
function tIns(){var L=leads(),R=rms(),n=L.length,sales=sum(L,function(l){return l.conv}),inter=L.filter(function(l){return l.st==="INTERESTED"}).length,onb=L.filter(function(l){return l.st==="ONBOARDING"}).length,
 nw=L.filter(function(l){return l.st==="NEW LEAD"}).length,np=L.filter(function(l){return l.sub==="NOT PITCHED"}).length,pi=L.filter(function(l){return l.sub==="PITCHED"}).length,
 calls=sum(R,function(r){return r.calls}),conn=sum(R,function(r){return r.conn}),touched=sum(R,function(r){return r.touched});
 var old=L.filter(function(l){return l.st==="NEW LEAD"&&age(l)>=2}).length;
 var srN=null;try{if(MCCLED&&MCCLED.data)srN=mccTagged().length}catch(e){}
 var mkp=[["🧲","Total leads",n,L.filter(function(l){return l.kind==="New"}).length+" new + "+L.filter(function(l){return l.kind==="Repeat"}).length+" repeat","all","var(--p2)"],
 ["💰","Sales (period leads)",sales,"Conv "+pc(sales,n)+(srN!=null?" · Sales Report "+srN+" (1-10 Dec, older leads too)":""),"sales","var(--p4)"],
 ["📅","Appointments",(D.apS?D.apS.d+"/"+D.apS.b:"-"),(D.apS?D.apS.fut+" upcoming · "+D.apS.c+" paid":"appointment report not loaded"),"pop:appt","var(--p7)"],
 ["⭐","Interested",inter,"hot, ready to close","int","var(--p3)"],
 ["📝","Onboarding",onb,"KYC/payment in progress","onb","var(--p7)"],
 ["🧊","Untouched",nw,old+" older than 2 days","newl","var(--p1)"],
 ["📭","Not pitched",np,pc(np,n)+" of leads","np","var(--p8)"],
 ["📞","Calls",calls,"Connect rate "+pc(conn,calls),"pop:calls","var(--p5)"]];
 var fn=[["Leads",n,"all"],["Touched",touched,"touched"],["Pitched",pi,"pit"],["Interested+",inter+onb+sales,"hot"],["Sales (period leads)",sales,"sales"]];
 var S=srcStats(L).filter(function(s){return s.n>=30}),best=S.slice().sort(function(a,b){return b.sales/b.n-a.sales/a.n})[0],dead=S.filter(function(s){return !s.sales}).map(function(s){return s.src+" ("+s.n+")"}).join(", ");
 var hh=D.hours.filter(function(h){return h.n>100}).map(function(h){return {h:h.h,n:h.n,r:h.conn/h.n}}),bh=hh.slice().sort(function(a,b){return b.r-a.r})[0],wh=hh.slice().sort(function(a,b){return a.r-b.r})[0];
 var gap=R.filter(function(r){return r.leads>=15&&r.notp/r.leads>.35}).sort(function(a,b){return b.notp-a.notp}).slice(0,3);
 var slow=R.filter(function(r){return r.newl>=15}).sort(function(a,b){return b.newl-a.newl}).slice(0,3);
 var noSale=R.filter(function(r){return r.leads>=15&&!r.sales}).map(function(r){return r.rm});
 var topQ=withKeys(L).filter(function(l){return heat(l)>0}).sort(function(a,b){return heat(b)-heat(a)})[0];
 var dc=D.dailyc||[],yd=dc.length>1?dc[dc.length-2]:null,td=dc.length?dc[dc.length-1]:null;
 var mins=[];
 mins.push(["r","🧊 "+nw+" leads are still untouched ("+old+" are 2+ days old)","Fresh leads convert best when called within hours. Biggest piles: "+(slow.map(function(r){return r.rm+" "+r.newl}).join(", ")||"none")+". Redistribute these today.","open:newl"]);
 mins.push(["r","📭 "+np+" leads were contacted but never pitched ("+pc(np,n)+")","Most are call-and-drop. Highest: "+(gap.map(function(r){return r.rm+" "+r.notp}).join(", ")||"none")+". One 60-second pitch attempt on each is the cheapest extra sale.","open:np"]);
 if(bh&&wh)mins.push(["","🕐 Best time to call: "+bh.h+":00 ("+Math.round(bh.r*100)+"% connect). Worst: "+wh.h+":00 ("+Math.round(wh.r*100)+"%)","The "+wh.h+":00 hour has the most calls ("+wh.n+") but the lowest pick-up rate. Move heavy dialling to "+bh.h+":00-13:00 and 14:00-18:00, use "+wh.h+":00 for WhatsApp and notes.","hr:"+bh.h]);
 mins.push(["g","🎯 "+inter+" Interested + "+onb+" Onboarding = close these first",L.filter(function(l){return l.st==="INTERESTED"&&idle(l)>=2}).length+" Interested leads have had no touch for 2+ days (see 🚑 Rescue List).","open:hot"]);
 if(best)mins.push(["","🌐 Source quality: "+best.src+" converts best ("+pc(best.sales,best.n)+")",dead?"Zero sales so far from: "+dead+". Shift effort away from these or fix the follow-up.":"Every big source has at least one sale.","srcq"]);
 mins.push(["","👥 "+noSale.length+" counsellors with 15+ leads have 0 sales",noSale.slice(0,8).join(", ")+". Pair each with a top converter for call listening.","zero"]);
 if(topQ)mins.push(["g","🔥 Best lead to call right now: #"+topQ.id+" ("+esc(topQ.rm)+")","Heat "+heat(topQ)+". "+reasons(topQ).map(function(r){return r[1]}).join(", ")+". See 🎯 Smart Queue for the full calling order.","lead:"+topQ.id]);
 if(td&&yd)mins.push([td.n>=yd.n?"g":"r","📞 Dials today: "+td.n+" (yesterday "+yd.n+")",td.n>=yd.n?"Dialling pace is at or above yesterday. Keep it up.":"Dialling is behind yesterday. First hour after lunch is the best time to catch up.","dcd:"+td.d]);
 return '<div class="mbx"><h3>💡 Sales-raising insights · '+esc(ceLabel())+' <small>(click any line for the detail behind it)</small></h3>'+insChips()+mins.map(function(i){var at=i[3]?(i[3].indexOf("open:")===0?' data-open="'+i[3].slice(5)+'"':' data-pop="'+i[3]+'"'):"";return '<div class="mins '+i[0]+'"'+at+(at?' style="cursor:pointer"':"")+'><b>'+i[1]+'</b><small>'+i[2]+'</small></div>'}).join("")+'</div>';}

/* ---------- sales table (Management tab) ---------- */
var XT={r:"src",keys:null};
var XTDIM={ce:"Centre",src:"Source",ag:"Counsellor"};
function xtVal(s,d){
 if(d==="ce")return mccCeNm(s.ce)||"not recorded";
 if(d==="src")return s.src||"source not recorded";
 if(d==="ag")return s.ag||"not recorded";
 return ""}
function xtSelBar(){
 var o=Object.keys(XTDIM).map(function(k){return '<option value="'+k+'"'+(XT.r===k?" selected":"")+'>'+XTDIM[k]+'</option>'}).join("");
 return '<div class="xtsel"><label>Rows <select id="xtR">'+o+'</select></label>'
  +'<span class="mmu">Sale = number of sales. % of centre = share of the selected centre\u2019s total. % of '+XTDIM[XT.r].toLowerCase()+' = share of that '+XTDIM[XT.r].toLowerCase()+' across all centres.</span></div>'}
function xtTable(){
 if(!MCCLED.data&&!MCCLED.err)return '<div class="mnote">Reading the Sales Report sheet...</div>';
 if(MCCLED.err)return '<div class="mnote">The Sales Report sheet could not be read for this login, so this table stays hidden.</div>';
 var sel=mccTagged(),all=mccTagged(true);
 if(!sel.length)return '<div class="mnote">No sale is recorded in the Sales Report for this centre in this period.</div>';
 var bySel={},byAll={};
 sel.forEach(function(s){var k=xtVal(s,XT.r);bySel[k]=(bySel[k]||0)+1});
 all.forEach(function(s){var k=xtVal(s,XT.r);byAll[k]=(byAll[k]||0)+1});
 var keys=Object.keys(bySel).sort(function(a,b){return bySel[b]-bySel[a]||String(a).localeCompare(String(b))});
 XT.keys=keys;
 var allCe=(ceLabel()==='All centres');var totSel=sel.length,totAll=all.length,cap=18,shown=keys.slice(0,cap),rest=keys.slice(cap);
 var h='<div class="xtw"><table data-nogt class="xtt"><thead><tr><th class="xtrl">'+XTDIM[XT.r]+'</th><th>Sale</th><th>% of centre</th><th>% of '+XTDIM[XT.r].toLowerCase()+'</th></tr></thead><tbody>';
 function row(lab,n,nAll,cls,attr){
  var pc=totSel?(100*n/totSel):0,pa=nAll?(100*n/nAll):0;
  return '<tr'+(cls?' class="'+cls+'"':"")+'><th class="xtrl">'+esc(lab)+'</th>'
   +'<td'+(attr?' data-xt="'+attr+'" title="Click for these '+n+' sales"':"")+'><b>'+fn0(n)+'</b></td>'
   +'<td'+(attr?' data-xt="'+attr+'"':"")+'><b>'+pc.toFixed(1)+'%</b></td>'
   +'<td>'+(allCe?'<span style="color:var(--mute)">\u2014</span>':'<b>'+pa.toFixed(1)+'%</b>')+'</td></tr>'}
 shown.forEach(function(k){h+=row(k,bySel[k],byAll[k]||0,"",k)});
 if(rest.length){var rn=0,ra=0;rest.forEach(function(k){rn+=bySel[k];ra+=(byAll[k]||0)});
  h+=row("+ "+rest.length+" more",rn,ra,"",rest.join("\u0001"))}
 h+=row("Total",totSel,totAll,"xtgt","");
 h+='</tbody></table></div>';
 return h}
function xtOpen(label){
 var rows=mccTagged(),keys=String(label).split("\u0001");
 var sel=rows.filter(function(s){return keys.indexOf(xtVal(s,XT.r))>=0});
 var ttl=keys.length>1?(keys.length+" groups"):keys[0];
 var cols=[{mk:"d",t:"Sale date",l:1},{mk:"ag",t:"Counsellor",l:1},{mk:"ce",t:"Centre",l:1,f:function(r){return esc(mccCeNm(r.ce))}},{mk:"src",t:"Source",l:1,f:function(r){return esc(r.src||"not recorded")}},{mk:"pool",t:"Lead type",f:function(r){return esc(XTPOOL[r.__p]||"Old pool")}},{mk:"md",t:"Payment mode",l:1,f:function(r){return esc(r.md||"-")}}];
 sel.sort(function(a,b){return a.d<b.d?1:-1});
 openPanel('\ud83d\udcb0 Sales \u00b7 '+esc(XTDIM[XT.r])+': '+esc(ttl)+' <small>'+sel.length+' sales</small>','<div class="mnote">Straight from the Sales Report sheet for '+esc(ceLabel())+', '+esc(D.period||"")+'.</div>'+tbl("xts",cols,sel,"d",-1))}
function tMgmt(){
 var h=mgtCards();
 h+='<div class="mbx"><h3>\ud83d\udcca Sales by '+esc(XTDIM[XT.r].toLowerCase())+' \u00b7 '+esc(ceLabel())+' <small>'+esc(D.period||"")+' \u00b7 counts and share</small></h3>';
 h+=xtSelBar()+xtTable();
 h+='<div class="mnote">Every number opens the sales behind it, filtered to '+esc(ceLabel())+'.</div></div>';
 h+=revBlock();
 return h}
function tInsTab(){return tIns()+(MGRANK||mgtRank())}
function tOv(){var L=leads(),R=rms(),n=L.length,sales=sum(L,function(l){return l.conv}),inter=L.filter(function(l){return l.st==="INTERESTED"}).length,onb=L.filter(function(l){return l.st==="ONBOARDING"}).length,
 nw=L.filter(function(l){return l.st==="NEW LEAD"}).length,np=L.filter(function(l){return l.sub==="NOT PITCHED"}).length,pi=L.filter(function(l){return l.sub==="PITCHED"}).length,
 calls=sum(R,function(r){return r.calls}),conn=sum(R,function(r){return r.conn}),touched=sum(R,function(r){return r.touched});
 var old=L.filter(function(l){return l.st==="NEW LEAD"&&age(l)>=2}).length;
 var srN=null;try{if(MCCLED&&MCCLED.data)srN=mccTagged().length}catch(e){}
 var mkp=[["🧲","Total leads",n,L.filter(function(l){return l.kind==="New"}).length+" new + "+L.filter(function(l){return l.kind==="Repeat"}).length+" repeat","all","var(--p2)"],
 ["💰","Sales (period leads)",sales,"Conv "+pc(sales,n)+(srN!=null?" · Sales Report "+srN+" (1-10 Dec, older leads too)":""),"sales","var(--p4)"],
 ["📅","Appointments",(D.apS?D.apS.d+"/"+D.apS.b:"-"),(D.apS?D.apS.fut+" upcoming · "+D.apS.c+" paid":"appointment report not loaded"),"pop:appt","var(--p7)"],
 ["⭐","Interested",inter,"hot, ready to close","int","var(--p3)"],
 ["📝","Onboarding",onb,"KYC/payment in progress","onb","var(--p7)"],
 ["🧊","Untouched",nw,old+" older than 2 days","newl","var(--p1)"],
 ["📭","Not pitched",np,pc(np,n)+" of leads","np","var(--p8)"],
 ["📞","Calls",calls,"Connect rate "+pc(conn,calls),"pop:calls","var(--p5)"]];
 var fn=[["Leads",n,"all"],["Touched",touched,"touched"],["Pitched",pi,"pit"],["Interested+",inter+onb+sales,"hot"],["Sales (period leads)",sales,"sales"]];
 var S=srcStats(L).filter(function(s){return s.n>=30}),best=S.slice().sort(function(a,b){return b.sales/b.n-a.sales/a.n})[0],dead=S.filter(function(s){return !s.sales}).map(function(s){return s.src+" ("+s.n+")"}).join(", ");
 var hh=D.hours.filter(function(h){return h.n>100}).map(function(h){return {h:h.h,n:h.n,r:h.conn/h.n}}),bh=hh.slice().sort(function(a,b){return b.r-a.r})[0],wh=hh.slice().sort(function(a,b){return a.r-b.r})[0];
 var gap=R.filter(function(r){return r.leads>=15&&r.notp/r.leads>.35}).sort(function(a,b){return b.notp-a.notp}).slice(0,3);
 var slow=R.filter(function(r){return r.newl>=15}).sort(function(a,b){return b.newl-a.newl}).slice(0,3);
 var noSale=R.filter(function(r){return r.leads>=15&&!r.sales}).map(function(r){return r.rm});
 var topQ=withKeys(L).filter(function(l){return heat(l)>0}).sort(function(a,b){return heat(b)-heat(a)})[0];
 var dc=D.dailyc||[],yd=dc.length>1?dc[dc.length-2]:null,td=dc.length?dc[dc.length-1]:null;
 var mins=[];
 mins.push(["r","🧊 "+nw+" leads are still untouched ("+old+" are 2+ days old)","Fresh leads convert best when called within hours. Biggest piles: "+(slow.map(function(r){return r.rm+" "+r.newl}).join(", ")||"none")+". Redistribute these today.","open:newl"]);
 mins.push(["r","📭 "+np+" leads were contacted but never pitched ("+pc(np,n)+")","Most are call-and-drop. Highest: "+(gap.map(function(r){return r.rm+" "+r.notp}).join(", ")||"none")+". One 60-second pitch attempt on each is the cheapest extra sale.","open:np"]);
 if(bh&&wh)mins.push(["","🕐 Best time to call: "+bh.h+":00 ("+Math.round(bh.r*100)+"% connect). Worst: "+wh.h+":00 ("+Math.round(wh.r*100)+"%)","The "+wh.h+":00 hour has the most calls ("+wh.n+") but the lowest pick-up rate. Move heavy dialling to "+bh.h+":00-13:00 and 14:00-18:00, use "+wh.h+":00 for WhatsApp and notes.","hr:"+bh.h]);
 mins.push(["g","🎯 "+inter+" Interested + "+onb+" Onboarding = close these first",L.filter(function(l){return l.st==="INTERESTED"&&idle(l)>=2}).length+" Interested leads have had no touch for 2+ days (see 🚑 Rescue List).","open:hot"]);
 if(best)mins.push(["","🌐 Source quality: "+best.src+" converts best ("+pc(best.sales,best.n)+")",dead?"Zero sales so far from: "+dead+". Shift effort away from these or fix the follow-up.":"Every big source has at least one sale.","srcq"]);
 mins.push(["","👥 "+noSale.length+" counsellors with 15+ leads have 0 sales",noSale.slice(0,8).join(", ")+". Pair each with a top converter for call listening.","zero"]);
 if(topQ)mins.push(["g","🔥 Best lead to call right now: #"+topQ.id+" ("+esc(topQ.rm)+")","Heat "+heat(topQ)+". "+reasons(topQ).map(function(r){return r[1]}).join(", ")+". See 🎯 Smart Queue for the full calling order.","lead:"+topQ.id]);
 if(td&&yd)mins.push([td.n>=yd.n?"g":"r","📞 Dials today: "+td.n+" (yesterday "+yd.n+")",td.n>=yd.n?"Dialling pace is at or above yesterday. Keep it up.":"Dialling is behind yesterday. First hour after lunch is the best time to catch up.","dcd:"+td.d]);
 return '<div class="mkp">'+mkp.map(function(mk){return '<div class="mk" style="--c:'+mk[5]+'"'+(mk[4]?(mk[4].indexOf("pop:")===0?' data-pop="'+mk[4].slice(4)+'"':' data-open="'+mk[4]+'"'):"")+'><div class="mce">'+mk[0]+'</div><b'+((''+mk[2]).length>5?' style="font-size:1.2rem;padding-top:.25rem"':'')+'>'+mk[2]+'</b><span>'+mk[1]+'</span><small>'+mk[3]+'</small></div>'}).join("")+'</div>'
 +'<div class="mgrid2"><div class="mbx"><h3>📉 Where leads are lost <small>(click a stage)</small></h3>'+fn.map(function(f){return '<div class="mfnr"'+(f[2]?' data-open="'+f[2]+'"':"")+'><span class="mfl">'+f[0]+'</span><div class="mfb" style="width:'+Math.max(3,100*f[1]/Math.max(1,fn[0][1]))+'%;background:var(--p2)"></div><b>'+f[1]+' <small>'+pc(f[1],n)+'</small></b></div>'}).join("")+'</div>'
 +'<div class="mbx"><h3>📞 Pick-up rate by hour <small>(answered / dialled)</small></h3><div class="mhrc">'+D.hours.map(function(h){var r=h.conn/h.n;return '<div class="mhcol" data-pop="hr:'+h.h+'" style="cursor:pointer" title="Click for this hour\'s breakdown"><b>'+Math.round(r*100)+'%</b><div class="mhb" style="height:'+Math.max(4,r*280)+'px;background:'+(r>=.33?"var(--p4)":r>=.28?"var(--p3)":"var(--p6)")+'"></div>'+h.h+'h<br><small>'+h.n+'</small></div>'}).join("")+'</div></div></div>'
 +''
 +'<div class="mgrid2"><div class="mbx"><h3>📈 Daily lead inflow</h3><div class="mhrc">'+D.days.map(function(d,i){var mmx=Math.max.apply(null,D.days.map(function(x){return x.n}).concat([1]));var rn=(D.rdays[i]||{n:0}).n;return '<div class="mhcol" data-pop="day:'+d.d+'" style="cursor:pointer" title="Click for the leads created that day"><b>'+d.n+'</b><div class="mhb" style="height:'+Math.max(4,d.n/mmx*100)+'px;background:var(--p2)"></div><div class="mhb" style="height:'+Math.max(2,rn/mmx*100)+'px;background:var(--p3)" title="repeat"></div>'+d.d.slice(8)+' Dec<br><small>+'+rn+' rep</small></div>'}).join("")+'</div></div>'
 +'<div class="mbx"><h3>📞 Daily dials <small>(bars = dials, % = connect rate)</small></h3><div class="mhrc">'+dc.map(function(d){var mmx=Math.max.apply(null,dc.map(function(x){return x.n}).concat([1]));var r=d.conn/d.n;return '<div class="mhcol" data-pop="dcd:'+d.d+'" style="cursor:pointer" title="Click for that day\'s dials"><b>'+Math.round(r*100)+'%</b><div class="mhb" style="height:'+Math.max(4,d.n/mmx*100)+'px;background:'+(r>=.33?"var(--p4)":r>=.28?"var(--p3)":"var(--p6)")+'"></div>'+d.d.slice(8)+' Dec<br><small>'+d.n+'</small></div>'}).join("")+'</div></div></div>'}
function srcStats(L){var m={};L.forEach(function(l){var s=m[l.src]||(m[l.src]={src:l.src,n:0,sales:0,int:0,touched:0});s.n++;s.sales+=l.conv;if(l.st==="INTERESTED")s.int++});return Object.keys(m).map(function(mk){return m[mk]}).sort(function(a,b){return b.n-a.n})}
function tCoun(){var R=rms().map(function(r){return Object.assign({},r,{conv:r.leads?100*r.sales/r.leads:0,tr:r.leads?100*r.touched/r.leads:0,cr:r.calls?100*r.conn/r.calls:0,npr:r.leads?100-100*r.notp/r.leads:0})});
 return '<div class="mbx"><h3>👥 Counsellor scorecard <small>(click headers to sort · click a row for full drill-down)</small></h3>'
 +tbl("c",[{mk:"rm",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"cap",t:"Captain",l:1},{mk:"leads",t:"Leads",tot:function(d){return fn0(sum(d,function(r){return r.leads||0}))}},{mk:"tr",t:"Touched %",f:function(r){return pill(r.tr,90,70)},tot:function(d){var t=sum(d,function(r){return r.leads||0});return pill(t?100*sum(d,function(r){return (r.tr||0)*(r.leads||0)/100})/t:0,90,70)}},{mk:"npr",t:"Pitch att. %",f:function(r){return pill(r.npr,80,60)},tot:function(d){var t=sum(d,function(r){return r.leads||0});var np=sum(d,function(r){return (100-(r.npr||0))*(r.leads||0)/100});return pill(t?100-100*np/t:0,80,60)}},{mk:"newl",t:"Untouched",tot:function(d){return fn0(sum(d,function(r){return r.newl||0}))}},{mk:"interested",t:"Interested",tot:function(d){return fn0(sum(d,function(r){return r.interested||0}))}},{mk:"sales",t:"Sales (period leads)",tot:function(d){return fn0(sum(d,function(r){return r.sales||0}))}},{mk:"conv",t:"Conv %",f:function(r){return pill(r.conv,3,1)},tot:function(d){var t=sum(d,function(r){return r.leads||0});return pill(t?100*sum(d,function(r){return r.sales||0})/t:0,3,1)}},{mk:"calls",t:"Calls",tot:function(d){return fn0(sum(d,function(r){return r.calls||0}))}},{mk:"cr",t:"Pick-up %",f:function(r){return r.cr.toFixed(0)+"%"},tot:function(d){var c=sum(d,function(r){return r.calls||0});var cn=sum(d,function(r){return (r.cr||0)*(r.calls||0)/100});return (c?100*cn/c:0).toFixed(0)+"%"}},{mk:"tcalls",t:"Today 📞",tot:function(d){return fn0(sum(d,function(r){return r.tcalls||0}))}}],R,"leads",-1,true)
 +'<div class="mnote">Pitch att. % = leads not in "Not pitched". Calls and pick-up from the activity log. Today 📞 = dials on '+esc(D.today)+'. Sales here counts only leads created in this period; the Sales Report total (all sales in the period, older leads included) is on the Management tab.</div></div>'}
function pill(v,g,y){var c=v>=g?"g":v>=y?"y":"r";return '<span class="mpl '+c+'">'+v.toFixed(1)+'%</span>'}
function tQueue(){var L=withKeys(leads()).filter(function(l){return heat(l)>0}).sort(function(a,b){return heat(b)-heat(a)});
 var opts=['<option value="">👥 All counsellors</option>'].concat(rms().map(function(r){return '<option'+(st.queueRm===r.rm?" selected":"")+'>'+esc(r.rm)+'</option>'})).join("");
 var list=st.queueRm?L.filter(function(l){return l.rm===st.queueRm}).slice(0,25):L.slice(0,40);
 return '<div class="mbx"><h3>🎯 Smart Queue - who to call next <small>heat = status + freshness + idle days + source quality. Best time from this lead\'s own pick-up history when available.</small></h3>'
 +'<div style="margin-bottom:10px"><select id="mccQ">'+opts+'</select> <span class="mmu" style="font-size:.76rem">Showing '+list.length+' of '+L.length+' callable leads</span></div>'
 +tbl("q",[{mk:"heatN",t:"Heat",f:function(l){return heatBar(l.heatN)},tot:function(){return "TOTAL"}},{mk:"id",t:"ID",l:1},{mk:"rm",t:"Counsellor",l:1},{mk:"src",t:"Source",l:1},{mk:"st",t:"Status",l:1,f:function(l){return stPill(l)}},{mk:"d",t:"Lead date",l:1},{mk:"idleN",t:"Idle",f:function(l){return l.idleN>=2?'<b class="mbd">'+l.idleN+'d</b>':l.idleN+"d"}},{mk:"calls",t:"Calls",tot:function(d){return fn0(sum(d,function(l){return l.calls||0}))}},{mk:"rs",t:"Why this lead",l:1,f:function(l){return reasons(l).map(function(r){return '<span class="mchip '+r[0]+'">'+r[1]+'</span>'}).join("")+btChip(l)}}],list,"heatN",-1,true)
 +'<div class="mnote">🔥 = 100+ heat (call first) · sorted by heat. Leads marked NOT INTERESTED / INVALID / DND and converted leads are excluded.</div></div>'}
function tRescue(){var L=withKeys(leads());
 var hot=L.filter(function(l){return (l.st==="INTERESTED"||l.st==="ONBOARDING")&&l.idleN>=2}).sort(function(a,b){return b.idleN-a.idleN});
 var fresh=L.filter(function(l){return l.st==="NEW LEAD"&&age(l)>=2}).sort(function(a,b){return b.idleN-a.idleN});
 var pit=L.filter(function(l){return l.sub==="PITCHED"}).sort(function(a,b){return b.idleN-a.idleN});
 var mk=function(title,emoji,a,hint,cls){return '<div class="mbx"><h3>'+emoji+' '+title+' <span class="mpl '+cls+'">'+a.length+'</span></h3><div class="mnote" style="margin:0 0 8px">'+hint+'</div>'+(a.length?tbl(title,leadCols(),a.slice(0,50),"idleN",-1,true)+(a.length>50?'<div class="mnote">Showing the first 50 of '+fn0(a.length)+' - the table stops here, not the list.</div>':""):'<div class="mempty">🎉 Nothing here - all clear!</div>')+'</div>'};
 return mk("Hot leads going cold","🔥",hot,"Interested/Onboarding with no touch for 2+ days. These were ready to buy - call before they forget us.","r")
 +mk("Fresh leads, never worked","🧊",fresh,"Still NEW LEAD after 2+ days. Fresh leads die fast - first call today.","y")
 +mk("Pitched but not closed","🎯",pit,"Pitch done. Follow up with a payment link or an appointment.","p")}
function msnRows(){return rms().map(function(r){var myL=D.leads.filter(function(l){return l.rm===r.rm});
  var m1t=myL.filter(function(l){return l.st==="NEW LEAD"}),m1d=m1t.filter(function(l){return l.last===D.today});
  var m2t=myL.filter(function(l){return (l.st==="INTERESTED"||l.st==="ONBOARDING")&&idle(l)>=1}),m2d=m2t.filter(function(l){return l.last===D.today});
  var m3d=Math.min(30,r.tcalls);
  var c1=(m1t.length>0&&m1d.length>=m1t.length)?1:0,c2=(m2t.length>0&&m2d.length>=m2t.length)?1:0,c3=r.tcalls>=30?1:0;
  return {rm:r.rm,cap:r.cap,r:r,score:r.sales*100+r.interested*20+r.tconn*5+r.tcalls,
   m1:{t:m1t.length,d:m1d.length,leads:m1t,doneL:m1d,done:c1},
   m2:{t:m2t.length,d:m2d.length,leads:m2t,doneL:m2d,done:c2},
   m3:{t:30,d:m3d,done:c3},
   done:c1+c2+c3,left:Math.max(0,m1t.length-m1d.length)+Math.max(0,m2t.length-m2d.length)+Math.max(0,30-r.tcalls)}})}
function mbar(d,t){var p=t?Math.min(100,100*d/t):100,ok=t>0&&d>=t;
  return '<div class="mpb" style="min-width:76px;margin:0"><i style="width:'+p+'%;'+(ok?"background:var(--p4)":"")+'"></i></div><small class="mmu">'+d+" / "+t+(ok?" ✅":"")+'</small>'}
function tMsn(){var board=msnRows().sort(function(a,b){return b.score-a.score});
  var mmedal=function(i){return i===0?"🥇":i===1?"🥈":i===2?"🥉":"#"+(i+1)};
  board.forEach(function(x,i){x.rk=i});
  var t1=sum(board,function(x){return x.m1.t}),t1d=sum(board,function(x){return x.m1.d}),
      t2=sum(board,function(x){return x.m2.t}),t2d=sum(board,function(x){return x.m2.d}),
      t3=sum(board,function(x){return x.m3.d}),
      n1=board.filter(function(x){return x.m1.done}).length,n2=board.filter(function(x){return x.m2.done}).length,n3=board.filter(function(x){return x.m3.done}).length;
  var allDone=board.filter(function(x){return x.done===3}).length, none=board.filter(function(x){return x.done===0}).length;
  var team='<div class="mbx"><h3>🎯 Today\'s missions - whole team <small>Three fixed missions for every counsellor. Nothing about the scoring changed: same targets, same rules, only now you see everyone together.</small></h3>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px"><div class="mmsn" data-pop="mt:1" style="cursor:pointer"><b>🧊 First call to untouched leads</b><div class="mpb"><i style="width:'+(t1?Math.min(100,100*t1d/t1):100)+'%"></i></div><small class="mmu">'+t1d+" / "+t1+' done · '+n1+' of '+board.length+' counsellors finished</small></div>'
   +'<div class="mmsn" data-pop="mt:2" style="cursor:pointer"><b>⭐ Follow up hot leads</b><div class="mpb"><i style="width:'+(t2?Math.min(100,100*t2d/t2):100)+'%"></i></div><small class="mmu">'+t2d+" / "+t2+' done · '+n2+' of '+board.length+' counsellors finished</small></div>'
   +'<div class="mmsn" data-pop="mt:3" style="cursor:pointer"><b>📞 30 dials each</b><div class="mpb"><i style="width:'+Math.min(100,100*t3/(30*Math.max(1,board.length)))+'%"></i></div><small class="mmu">'+t3+" / "+(30*board.length)+' dials done · '+n3+' of '+board.length+' counsellors finished</small></div>'
   +'</div></div><div class="mnote" style="margin:10px 0 0">✅ <b>'+allDone+' of '+board.length+' counsellors have finished all three missions</b>'+(none?' · '+none+' have not started yet':'')+'. Click any counsellor in the table below to see their three missions, the exact leads behind them, and their best call window.</div></div>';
  return team+'<div class="mbx"><h3>📋 Every counsellor\'s mission progress - click a row to open <small>Left = calls still pending today across the three missions. Sorted by today\'s score, so the people at the bottom are the ones who need a nudge.</small></h3>'
  +tbl("mm2",[{mk:"rk",t:"Rank",l:1,f:function(x){return mmedal(x.rk)},tot:function(){return "TOTAL"}},{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},
    {mk:"m1d",t:"🧊 First calls",f:function(x){return mbar(x.m1.d,x.m1.t)}},
    {mk:"m2d",t:"⭐ Hot follow-ups",f:function(x){return mbar(x.m2.d,x.m2.t)}},
    {mk:"m3d",t:"📞 Dials / 30",f:function(x){return mbar(x.m3.d,x.m3.t)}},
    {mk:"done",t:"Missions done",f:function(x){return '<span class="mpl '+(x.done===3?"g":x.done?"y":"r")+'">'+x.done+' / 3</span>'},tot:function(d){return fn0(sum(d,function(x){return x.done||0}))+" / "+(3*d.length)}},
    {mk:"left",t:"Left today",f:function(x){return x.left?'<b class="mbd">'+x.left+'</b>':"0"},tot:function(d){return fn0(sum(d,function(x){return x.left||0}))}}],
    board.map(function(x){return Object.assign({},x,{__ck:"msn:"+x.rm})}),"score",-1,true)
  +'<div class="mnote">Mission rules are unchanged: 1) call every untouched (NEW LEAD) lead, 2) follow up every Interested/Onboarding lead idle 1+ day, 3) 30 dials. A mission counts as done only when its target is fully met. Left today is a derived count (pending dials across the three missions): at All centres the unassigned bucket carries every centre\u2019s unassigned leads in one row, so the All total is not the sum of the four centre views - the whole difference sits in that bucket.</div></div>'
  +'<div class="mbx"><h3>🏆 Leaderboard - '+esc(D.today)+' <small>Score = sales×100 + interested×20 + connects today×5 + dials today. Click a counsellor for the full drill-down.</small></h3>'
  +tbl("m",[{mk:"rk",t:"Rank",l:1,f:function(x){return '<span class="mmedal">'+mmedal(x.rk)+'</span>'},tot:function(){return "TOTAL"}},{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},{mk:"tcalls",t:"Dials today",f:function(x){return x.r.tcalls},tot:function(d){return fn0(sum(d,function(x){return x.r.tcalls||0}))}},{mk:"tconn",t:"Connects",f:function(x){return x.r.tconn},tot:function(d){return fn0(sum(d,function(x){return x.r.tconn||0}))}},{mk:"interested",t:"Interested",f:function(x){return x.r.interested},tot:function(d){return fn0(sum(d,function(x){return x.r.interested||0}))}},{mk:"sales",t:"Sales",f:function(x){return x.r.sales},tot:function(d){return fn0(sum(d,function(x){return x.r.sales||0}))}},{mk:"score",t:"Score",tot:function(d){return fn0(sum(d,function(x){return x.score||0}))}}],board,"score",-1,true)+'</div>'}
function openMsn(rm){var x=msnRows().filter(function(y){return y.rm===rm})[0];if(!x)return;
  var r=x.r,bh=bestHourAll(r);
  var box=function(title,emoji,m,hint){return '<div class="mmsn'+(m.done?" done":"")+'"><b>'+(m.done?"✅ ":emoji+" ")+title+'</b><div class="mpb"><i style="width:'+(m.t?Math.min(100,100*m.d/m.t):100)+'%"></i></div><small class="mmu">'+m.d+" / "+m.t+' done'+(m.done?" - mission complete":"")+'</small><div class="mnote" style="margin:4px 0 0">'+hint+'</div></div>'};
  var untouched=x.m1.leads.slice().sort(function(a,b){return age(b)-age(a)}),hot=x.m2.leads.slice().sort(function(a,b){return idle(b)-idle(a)});
  openPanel('👤 '+esc(rm)+' - today\'s missions <small>Captain: '+esc(r.cap)+' · score '+x.score+' · '+x.done+' of 3 missions done · '+x.left+' calls left today</small>',
   box("First call to "+x.m1.t+" untouched leads","🧊",x.m1,x.m1.t?(x.m1.t-x.m1.d)+" lead"+((x.m1.t-x.m1.d)===1?"":"s")+" not called yet today. Fresh leads convert best within hours of arrival.":"No untouched leads - nothing pending here.")
   +box("Follow up "+x.m2.t+" hot leads","⭐",x.m2,x.m2.t?(x.m2.t-x.m2.d)+" interested/onboarding lead"+((x.m2.t-x.m2.d)===1?"":"s")+" with no touch today. These are the closest to paying.":"No idle hot leads right now.")
   +box("30 dials today","📞",x.m3,x.m3.d>=30?"Target met.":(30-x.m3.d)+" dials still to go today. Dialling is the input you control directly.")
   +(bh?'<div class="mnote">🕐 Best call window for '+esc(rm)+': <b>'+bh+'</b>. '+whyLine(r)+'</div>':"")
   +(untouched.length?'<h3 style="margin:14px 0 8px;font-size:.95rem">Untouched leads to call first ('+untouched.length+')</h3>'+tbl("msn1",leadCols(),withKeys(untouched).slice(0,25),"idleN",-1):"")
   +(hot.length?'<h3 style="margin:14px 0 8px;font-size:.95rem">Hot leads to follow up ('+hot.length+')</h3>'+tbl("msn2",leadCols(),withKeys(hot).slice(0,25),"idleN",-1):""))}
function whyLine(r){var bits=[];if(r.leads){bits.push(r.touched+" of "+r.leads+" leads touched")}if(r.calls){bits.push(Math.round(100*r.conn/r.calls)+"% pick-up on "+r.calls+" dials")}
  if(r.newl){bits.push(r.newl+" untouched")}if(r.notp){bits.push(r.notp+" contacted but never pitched")}
  return bits.length?"Where this stands: "+bits.join(" · ")+".":"No calls or leads recorded for this counsellor in the dropped files."}

function bestHourAll(r){if(r&&r.hrs&&r.hrs.length){var b=r.hrs.slice().sort(function(a,b){return b[2]/b[1]-a[2]/a[1]})[0];if(b)return b[0]+":00 ("+Math.round(b[2]/b[1]*100)+"% pick-up)"}
 var g=D.hours.filter(function(h){return h.n>50}).sort(function(a,b){return b.conn/b.n-a.conn/a.n})[0];return g?g.h+":00 (team best)":"-"}
function tSrc(){var L=leads(),S=srcStats(L);
 var kinds=["New","Repeat"].map(function(mk){var g=L.filter(function(l){return l.kind===mk});var s=sum(g,function(l){return l.conv});return '<div class="mk" style="--c:var(--p2)" data-pop="kind:'+mk+'"><div class="mce">'+(mk==="New"?"🌱":"🔁")+'</div><b>'+g.length+'</b><span>'+mk+' leads</span><small>'+s+' sales from these leads, conv '+pc(s,g.length)+'</small></div>'}).join("");
 return '<div class="mkp">'+kinds+'</div><div class="mbx"><h3>🌐 Lead source performance <small>(click a row to see its leads)</small></h3>'
 +tbl("s",[{mk:"src",t:"Source",l:1,tot:function(){return "TOTAL"}},{mk:"n",t:"Leads",tot:function(d){return fn0(sum(d,function(r){return r.n||0}))}},{mk:"int",t:"Interested",tot:function(d){return fn0(sum(d,function(r){return r.int||0}))}},{mk:"ir",t:"Interest %",f:function(r){return r.ir.toFixed(1)+"%"},tot:function(d){var t=sum(d,function(r){return r.n||0});return (t?100*sum(d,function(r){return r.int||0})/t:0).toFixed(1)+"%"}},{mk:"sales",t:"Sales (period leads)",tot:function(d){return fn0(sum(d,function(r){return r.sales||0}))}},{mk:"conv",t:"Conv %",f:function(r){return pill(r.conv,3,1)},tot:function(d){var t=sum(d,function(r){return r.n||0});return pill(t?100*sum(d,function(r){return r.sales||0})/t:0,3,1)}}],S.map(function(s){return Object.assign({},s,{conv:100*s.sales/s.n,ir:100*s.int/s.n,__ck:"src:"+s.src})}),"n",-1,true)+'</div>'}
/* ---------- click-to-open panels ---------- */
function openPanel(title,html){if(!mdl)return;mdl.__drill=null;mdl.__list=null;mdl.__ttl=null;mdl.hidden=false;
 mdl.innerHTML='<div class="mmc"><button class="mmx">✕</button><h3>'+title+'</h3>'+html+'</div>'}
function openPrsRows(title,note,rows){openPanel(title,'<div class="mnote">'+note+'</div>'
 +tbl("pp",[{mk:"cn",t:"Counsellor",l:1},{mk:"prod",t:"Product",l:1},{mk:"st",t:"Stage",l:1},{mk:"epd",t:"Expected pay",l:1,f:function(r){return r.epd?(r.epd<D.today?'<b class="mbd">'+r.epd+'</b>':r.epd):"—"}},{mk:"tl",t:"TL",l:1},{mk:"cr",t:"Created",l:1}],rows.slice(0,200),"epd",1)+(rows.length>200?'<div class="mnote">Showing the first 200 of '+fn0(rows.length)+' prospects.</div>':""))}
function popPrs(kind){var P=prosRows();if(!P)return;var td=D.today,pl=P.pl;
 var f=kind==="over"?function(r){return r.epd&&r.epd<td}:kind==="due7"?function(r){return r.epd&&r.epd>=td&&dayDiff(r.epd,td)<=7}:kind==="noepd"?function(r){return !r.epd}:kind==="old"?function(r){return r.cr&&dayDiff(td,r.cr)>=15}:function(){return true};
 var rows=pl.filter(f).sort(function(a,b){return (a.epd||"9999")<(b.epd||"9999")?-1:1});
 openPrsRows('💼 '+(kind==="over"?"Payment overdue":kind==="due7"?"Due in the next 7 days":kind==="noepd"?"No payment date set":kind==="old"?"Aging 15+ days":"All prospects")+' ('+rows.length+')',
  'Prospect sheet for '+esc(P.src.month||prs.data.month||"")+'. '+(kind==="over"?"Expected payment date has passed - call these first.":kind==="due7"?"Expected payment falls in the next week - book the call now.":kind==="noepd"?"No expected payment date - set a next step and a date.":kind==="old"?"Created 15+ days ago and still open - close it or drop it.":"Every open prospect on this sheet."),rows)}
function popHour(h){var rows=D.rms.map(function(r){var e=(r.hrs||[]).filter(function(x){return +x[0]===h})[0];return e?{rm:r.rm,cap:r.cap,n:e[1],c:e[2],p:e[1]?Math.round(100*e[2]/e[1]):0}:null}).filter(Boolean).sort(function(a,b){return b.n-a.n});
 var g=D.hours.filter(function(x){return x.h===h})[0]||{n:0,conn:0};var cr=g.n?g.conn/g.n:0;
 var tn=sum(D.hours,function(x){return x.n}),tc=sum(D.hours,function(x){return x.conn}),tcr=tn?tc/tn:0;
 openPanel('📞 '+h+':00 - what happened in this hour','<div class="mnote">'+g.n+' dials, '+g.conn+' answered ('+Math.round(cr*100)+'%). The whole-day average is '+Math.round(tcr*100)+'%. '+(cr<tcr*0.8?'This hour is well below the day average - move heavy dialling to a better hour.':cr>tcr*1.2?'One of the best hours of the day - put a strong calling block here.':'Close to the day average.')+'</div>'
  +(rows.length?tbl("ph",[{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},{mk:"n",t:"Dials"},{mk:"c",t:"Answered"},{mk:"p",t:"Pick-up %",f:function(r){return pill(r.p,33,28)}}],rows,"n",-1):'<div class="mempty">No dials recorded in this hour.</div>'))}
function popDay(d){var L=D.leads.filter(function(l){return l.d===d});openLeads("📅 Leads created on "+d+" ("+L.length+")",L)}
function popDayCalls(d){var g=D.dailyc.filter(function(x){return x.d===d})[0]||{n:0,conn:0};var av=D.dailyc.length?sum(D.dailyc,function(x){return x.n})/D.dailyc.length:0;
 openPanel('📞 Dials on '+d,'<div class="mnote">'+g.n+' dials, '+g.conn+' answered ('+Math.round(100*(g.n?g.conn/g.n:0))+'%). The average day here is '+Math.round(av)+' dials. '+(g.n<av*0.85?'Below the average - a dip in dials shows up as fewer sales about a week later.':'At or above the average.')+' The dropped files carry team-level numbers per day, so this is the day, not a per-counsellor split.</div>')}
function popCalls(){var hh=D.hours.filter(function(h){return h.n>0}),n=sum(hh,function(h){return h.n}),c=sum(hh,function(h){return h.conn});
 var rows=D.rms.map(function(r){return {rm:r.rm,cap:r.cap,n:r.calls,c:r.conn,p:r.calls?Math.round(100*r.conn/r.calls):0,dur:r.dur}}).filter(function(r){return r.n}).sort(function(a,b){return b.n-a.n});
 var best=hh.slice().sort(function(a,b){return b.conn/b.n-a.conn/a.n})[0];
 openPanel('📞 Calls - the full breakdown','<div class="mnote">'+n+' dials, '+c+' answered ('+Math.round(100*(n?c/n:0))+'% connect rate). Every sale in this report began with one of these calls.'+(best?' Best hour: '+best.h+':00 ('+Math.round(100*best.conn/best.n)+'% answered).':'')+'</div>'
  +(rows.length?tbl("pc2",[{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},{mk:"n",t:"Dials"},{mk:"c",t:"Answered"},{mk:"p",t:"Connect %",f:function(r){return pill(r.p,33,28)}},{mk:"dur",t:"Talktime",f:function(r){return fmtDur(r.dur)}}],rows,"n",-1):'<div class="mempty">No calls in the dropped files.</div>'))}
function popWhy(i){var c=(window.__WHY||[])[i];if(!c)return;
 openPanel('📉 Cause '+(i+1)+' - the detail','<div class="mins '+(i<3?"r":"")+'"><b>'+esc(c.t)+'</b><small>'+esc(c.d)+'</small></div>'
  +(c.leads&&c.leads.length?'<h3 style="margin:14px 0 8px;font-size:.95rem">The '+c.leads.length+' leads behind this</h3>'+tbl("pw",leadCols(true),withKeys(c.leads).slice(0,100),"heatN",-1):'<div class="mnote">This cause is a comparison across hours, sources or counsellors, not a list of leads.</div>'))}
function popOpen(k){var i=k.indexOf(":"),c=i<0?k:k.slice(0,i),a=i<0?"":k.slice(i+1);
 if(c==="msn")return openMsn(a);if(c==="hr")return popHour(+a);if(c==="day")return popDay(a);
 if(c==="dcd")return popDayCalls(a);if(c==="calls")return popCalls();if(c==="prs")return popPrs(a);if(c==="why")return popWhy(+a);if(c==="gap")return popGap(a);if(c==="lead")return openLead(a);if(c==="help")return popHelp();if(c==="appt")return popAppt();if(c==="zero")return popZero();if(c==="mt")return popMTeam(+a);if(c==="srcq")return popSrcQ();if(c==="kind")return popKind(a);if(c==="est")return estPopW(a)}
function popKind(k){var L=leads().filter(function(l){return l.kind===k});
 openLeads((k==="New"?"🌱 New leads":"🔁 Repeat leads")+" ("+L.length+")",L,k==="New"?"First-time enquiries from ads, walk-ins, Google and referrals. They need the full pitch - a new lead that is never pitched is pure waste of the lead cost.":"Leads who already know us. Judge sources and counsellors on this number separately from new leads.")}
function popSrcQ(){var S=srcStats(leads()).filter(function(x){return x.n>=30}).map(function(x){return Object.assign({},x,{conv:100*x.sales/x.n,ir:100*x.int/x.n})}).sort(function(a,b){return b.conv-a.conv});
 openPanel('🌐 Sources by conversion','<div class="mnote">Only sources with 30+ leads are shown, so a small lucky batch cannot look like the best source. Conv % = sales / leads from that source.</div>'
  +tbl("sq",[{mk:"src",t:"Source",l:1},{mk:"n",t:"Leads"},{mk:"int",t:"Interested"},{mk:"ir",t:"Interest %",f:function(r){return r.ir.toFixed(1)+"%"}},{mk:"sales",t:"Sales"},{mk:"conv",t:"Conv %",f:function(r){return pill(r.conv,3,1)}}],S,"conv",-1))}
function popAppt(){var A=D.apS,fut=D.apFut||[];
 openPanel('📅 Appointments - the detail','<div class="mnote" style="margin:0 0 10px">'+(A?(A.b+' appointments were booked in this period, '+A.d+' were completed and '+A.c+' turned into a payment ('+Math.round(100*(A.d?A.c/A.d:0))+'% of completed). '+A.fut+' are still upcoming.'):'No appointment file in this drop.')+' A completed appointment that does not pay is the most expensive kind of leak: the lead already sat with a counsellor.</div>'
  +(fut.length?'<h3 style="margin:6px 0 8px;font-size:.95rem">Upcoming appointments to prepare ('+fut.length+')</h3>'+tbl("ap2",[{mk:"d",t:"Date",l:1},{mk:"t",t:"Time",l:1},{mk:"rm",t:"Counsellor",l:1},{mk:"id",t:"Lead ID"}],fut,"d",1):''))}
function popZero(){var rows=rms().filter(function(r){return r.leads>=15&&!r.sales}).map(function(r){return {rm:r.rm,cap:r.cap,leads:r.leads,touched:r.touched,notp:r.notp,interested:r.interested,calls:r.calls,cr:r.calls?Math.round(100*r.conn/r.calls):0}}).sort(function(a,b){return b.leads-a.leads});
 openPanel('👥 Counsellors with 15+ leads and 0 sales ('+rows.length+')','<div class="mnote">These are the biggest recoverable gaps: leads are there, sales are not. Compare their pitch rate and pick-up rate with the top converters - the fix is usually the first call, not the lead quality.</div>'
  +(rows.length?tbl("zr",[{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},{mk:"leads",t:"Leads"},{mk:"touched",t:"Touched"},{mk:"notp",t:"Not pitched"},{mk:"interested",t:"Interested"},{mk:"calls",t:"Calls"},{mk:"cr",t:"Pick-up %",f:function(r){return pill(r.cr,33,28)}}],rows,"leads",-1):'<div class="mempty">Nobody in this position right now.</div>'))}
function popMTeam(n){var b=msnRows().sort(function(x,y){var k=n===1?"m1":n===2?"m2":"m3";return (y[k].t?y[k].d/y[k].t:1)-(x[k].t?x[k].d/x[k].t:1)});
 var nm2=n===1?"First calls to untouched leads":n===2?"Hot-lead follow-ups":"30 dials";
 openPanel('🎯 '+nm2+' - every counsellor','<div class="mnote">Sorted by how far each counsellor is from finishing this mission. The top of the list is where a nudge today changes the number.</div>'
  +tbl("mtx",[{mk:"rm",t:"Counsellor",l:1},{mk:"cap",t:"Captain",l:1},{mk:"done",t:"Done",f:function(r){return mbar(r.done,r.target)},tot:function(d){return fn0(sum(d,function(x){return x.done||0}))+" / "+fn0(sum(d,function(x){return x.target||0}))}},{mk:"left",t:"Left today",tot:function(d){return fn0(sum(d,function(x){return x.left||0}))}}],b.map(function(x){var k=n===1?"m1":n===2?"m2":"m3";return {rm:x.rm,cap:x.cap,done:x[k].d,target:x[k].t,left:Math.max(0,x[k].t-x[k].d)}}),"left",-1,true))}
function popHelp(){openPanel('ℹ️ How to read the 360 Report','<div class="mnote" style="margin:0 0 12px">Everything on this page comes from two places: the Excel report files you drop on the daily update bar, and the Prospect sheet. Nothing is typed in by hand.</div>'
 +'<div class="mins"><b>🏢 Filters</b><small><b>Centre</b> picks which centre\'s files to report on - the count in brackets is how many leads that centre has loaded. <b>Captain</b> narrows the same data to one captain\'s team. <b>Data period</b> is not a filter: it is the date range inside the files you dropped.</small></div>'
 +'<div class="mins"><b>🗂️ Tabs, in reading order</b><small><b>Overview</b> = what happened today. <b>Why No Sales</b> = the ranked reasons, each with a fix. <b>Counsellors</b> and <b>Growth</b> = who is doing what. <b>Prospects</b>, <b>Smart Queue</b>, <b>Rescue List</b>, <b>Mission</b> = what to do today. <b>Sources</b> = where the leads come from.</small></div>'
 +'<div class="mins"><b>🖱️ Click anything</b><small>Every box, bar, row and tile opens the detail behind that number - the leads, the calls, or the counsellors involved. Headers with the small arrows sort a table.</small></div>'
 +'<div class="mins"><b>📊 Where the numbers come from</b><small>Leads, status, sub-status and calls come from the CRM files (lead, activity, counsellor summary). Appointments come from the appointment file. Prospects and payment dates come from the Prospect sheet. Talktime comes from the call summary file.</small></div>')}
/* ---------- prospects (Prospect sheet insights) ---------- */
function pdt(s){s=String(s||"").trim();if(!s)return "";var m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return m[1]+"-"+("0"+m[2]).slice(-2)+"-"+("0"+m[3]).slice(-2);
 var p=s.split(/[\/.-]+/);if(p.length<3)return "";var MON=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
 var mm=MON.indexOf(p[1].slice(0,3).toLowerCase())+1,d=parseInt(p[0],10),y=parseInt(p[2],10);
 if(!mm){mm=parseInt(p[1],10);if(!(mm>=1&&mm<=12))mm=0}
 if(!mm||!d||isNaN(y))return "";if(y<100)y+=2000;return y+"-"+("0"+mm).slice(-2)+"-"+("0"+d).slice(-2)}
var prs={busy:false,data:null,err:""};
function loadPrs(){if(prs.busy||prs.data)return;prs.busy=true;
 var gsr=(typeof GSR==='function'?GSR():null);if(!gsr){prs.busy=false;prs.err="Dashboard connection not ready.";if(st.tab==="pros"||st.tab==="why")drawBody();return}
 gsr.withSuccessHandler(function(d){prs.busy=false;prs.data=d;if(st.tab==="pros"||st.tab==="why")drawBody()})
 .withFailureHandler(function(e){prs.busy=false;prs.err=String(e&&e.message||e);if(st.tab==="pros"||st.tab==="why")drawBody()}).getProspectData({month:""})}
function prosMalad(){if(!prs.data)return null;var want={};(st.ce==="All"?ceNames():[st.ce]).forEach(function(c){want[nm(c)]=1});
 var ss=(prs.data.sources||[]).filter(function(x){return want[nm(x.centre)]&&!x.error});if(!ss.length)return null;if(ss.length===1)return ss[0];
 return {centre:"All",month:ss[0].month,plist:[].concat.apply([],ss.map(function(x){return x.plist||[]})),more:{people:[].concat.apply([],ss.map(function(x){return (x.more&&x.more.people)||[]}))}}}
function prosRows(){var src=prosMalad();if(!src)return null;
 var pl=(src.plist||[]).map(function(r){return {cn:String(r[0]||"").trim(),prod:r[2],epd:pdt(r[3]),tl:String(r[4]||"").trim()||"-",st:String(r[5]||"").trim()||"-",cr:pdt(r[6])}});
 return {src:src,pl:pl}}
function upPick(r,n){for(var i=0;i<n.length;i++){var v=r[n[i]];if(v!==undefined&&v!==null&&String(v).trim()!=="")return v}return ""}
function upVal(v){if(v instanceof Date){try{return v.toISOString().slice(0,10)}catch(e){return String(v)}}return v==null?"":String(v)}
function upExtra(r,used){var o={};Object.keys(r).forEach(function(k){if(used[k])return;var v=r[k];if(v===""||v==null)return;o[k]=v});var x="";try{x=JSON.stringify(o)}catch(e){x=""}return x.length>600?x.slice(0,600):x}
var UP_KIND={
 new:{t:"New Lead",id:["lead_id"],rm:["counsellor_name","lead_rm_name"],loc:["lead_location","counsellor_location","location"],src:["lead_utm_source","utm_source","source"],st:["status"],sub:["substatus","sub_status"],cd:["lead_created_date"],ct:["lead_created_time"],pay:["payment_date"],cap:["captain_counsellor","Captain Counsellor"]},
 rep:{t:"Repeat Lead",id:["lead_id"],rm:["counsellor_name"],loc:["counsellor_location","pool_lead_location","lead_location"],src:["lead_utm_source","utm_source","source"],st:["status"],sub:["substatus"],cd:["repeat_lead_created_date","lead_created_date"],ct:["lead_created_time"],pay:["payment_date"],cap:["captain_counsellor"]},
 ls:{t:"Last Activity",id:["lead_id"],rm:["current_rm_name"],loc:["location"],src:["lead_utm_source","utm_source"],st:["status"],sub:["substatus"],cd:["lead_created_date"],ct:["lead_created_time"],act:["last_activity_date","last_activity","modified_date","last_activity_at"],pay:["payment_date"]},
 act:{t:"Activity Dump",id:["contact_id","lead_id"],rm:["activity_created_by"],loc:["location"],act:["activity_created_at"],at:["activity_type"],dur:["call_duration","duration","call_duration_sec","talktime"]},
 ap:{t:"Appointment",id:["contact_id","lead_id"],rm:["lead_rm_name"],loc:["lead_rm_location"],ac:["appointment_created_date"],ab:["appointment_booked_date"]},
 csm:{t:"Call Summary",rm:["Counsellor"],loc:["Location"],dur:["Talktime"]}
};
function upRawRow(c,k,r,mon){
 var sp=UP_KIND[k],used={};
 var id=String(upPick(r,sp.id||[])||""), rm=String(upPick(r,sp.rm||[])||""), loc=String(upPick(r,sp.loc||[])||"");
 var key=id;
 if(k==="act")key=id+"|"+upVal(upPick(r,sp.act))+"|"+String(upPick(r,sp.at)||"");
 if(k==="ap")key=id+"|"+upVal(upPick(r,sp.ac));
 if(k==="csm")key=rm+"|"+loc;
 if(!key)key="row";
 var row=["","",c,sp.t,"hub-360-"+k,key,id,"",rm,"",loc,"","","","","","","","","","","","","","","","'"+mon,"hub-360"];
 if(k==="new"||k==="rep"||k==="ls"){
  row[11]=String(upPick(r,sp.src)||"");row[12]=String(upPick(r,sp.st)||"");row[13]=String(upPick(r,sp.sub)||"");
  row[14]=upVal(upPick(r,sp.cd));row[15]=upVal(upPick(r,sp.ct));row[25]=upVal(upPick(r,sp.pay));
  if(sp.cap)row[9]=String(upPick(r,sp.cap)||"");
  if(k==="ls"&&sp.act)row[20]=upVal(upPick(r,sp.act));
  used["lead_id"]=1;
 }
 if(k==="act"){
  row[7]=String(upPick(r,["contact_id"])||"");row[6]=String(upPick(r,["lead_id"])||"");
  row[20]=upVal(upPick(r,sp.act));row[21]=String(upPick(r,sp.at)||"");row[22]=upVal(upPick(r,sp.dur));
 }
 if(k==="ap"){
  row[7]=String(upPick(r,["contact_id"])||"");row[6]=String(upPick(r,["lead_id"])||"");
  row[23]=upVal(upPick(r,sp.ac));row[24]=upVal(upPick(r,sp.ab));
 }
 if(k==="csm"){row[22]=upVal(upPick(r,sp.dur));}
 row[27]=upExtra(r,used);
 return row;
}
function uploadRowsNow(){
 var mon=(fun.base&&fun.base.monthLabel)||(D&&D.months&&D.months[K])||"",td=(D&&D.today)||null;
 var today=td?(td instanceof Date?td.toISOString().slice(0,10):String(td).slice(0,10)):"",out=[];
 var list=(st.ce==="All")?ceNames():[dcKey(st.ce)||st.ce];
 list.forEach(function(c){
  var d=DC[c]||{},rms=d.rms||[];
  rms.forEach(function(r){
   var q=Object.assign({},r);
   if(r.dy&&r.dy.length){var y=r.dy.filter(function(z){return String(z[0]).slice(0,7)===String((D&&D.months&&D.months[K])||"").slice(0,7)});
    if(y.length){q.calls=y.reduce(function(a,z){return a+z[1]},0);q.conn=y.reduce(function(a,z){return a+z[2]},0)}}
   var rm=String(q.rm||"").trim();
   out.push(["","",c,"Counsellor Summary","hub-360-"+mon,c+"|"+rm,"","",rm,q.cap||"",c,"","","","","",q.touched||0,"",q.sales||0,q.calls||0,today,"counsellor-summary",q.dur||0,"","","",("'"+mon),"hub-360"]);
  });
 });
 var mkey=String((D&&D.months&&D.months[K])||"").slice(0,7);
 if(RAWK){
  Object.keys(RAWK).forEach(function(c){
   var bag=RAWK[c]||{};
   ["new","rep","ls","act","ap","csm"].forEach(function(k){
    var rows=bag[k]||[],spec=UP_KIND[k];
    if(!spec||!rows.length)return;
    for(var i=0;i<rows.length;i++){out.push(upRawRow(c,k,rows[i]||{},mon));}
   });
  });
 }
 return out;
}
window.__mccUploadStats=function(){
 var rows=uploadRowsNow(),by={};
 rows.forEach(function(r){by[r[3]]=(by[r[3]]||0)+1});
 return {total:rows.length,byType:by,hasRaw:!!RAWK,centres:RAWK?Object.keys(RAWK):[]};
};
window.__mccUploadCheck=function(){
 var rows=uploadRowsNow(),seen={},dups=[];
 rows.forEach(function(r){var k=r[2]+"|"+r[3]+"|"+r[5];if(seen[k])dups.push(k);seen[k]=1});
 var byC={};rows.forEach(function(r){byC[r[2]]=(byC[r[2]]||0)+1});
 return {rows:rows.length,unique:Object.keys(seen).length,dups:dups,byCentre:byC};
};
window.__mccSaveUpload=function(){
 var rows=uploadRowsNow(),msg=document.getElementById("mccUpMsg");
 function show(t,bad){if(msg){msg.style.display="inline";msg.style.color=bad?"var(--p8)":"var(--p4)";msg.textContent=t}else{alert(t)}}
 if(!rows.length){show("Nothing to save.",1);return}
 var t=sessionStorage.getItem("ap.tok");
 var CH=4000,at=0,added=0,replaced=0,total=0,batches=0;
 function step(){
  if(at>=rows.length){show("Saved to the sheet: "+batches+" batch(es), added "+added+", replaced "+replaced+", total rows now "+total+".",0);return}
  var part=rows.slice(at,at+CH);at+=CH;batches++;
  show("Saving "+Math.min(at,rows.length)+" of "+rows.length+" rows (batch "+batches+")...",0);
  fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"saveUpload",args:[t,{rows:part,uploadId:"hub360-"+Date.now()+"-"+batches}]})})
   .then(function(r){return r.json()})
   .then(function(j){
    if(!j.ok){show("Save failed in batch "+batches+": "+j.error,1);return}
    var v=j.v||{};added+=(v.added||0);replaced+=(v.replaced||0);if(v.total)total=v.total;
    step();
   })
   .catch(function(e){show("Save failed: "+e,1)});
 }
 step();
};
window.__mccReadUpload=function(limit){
 var t=sessionStorage.getItem("ap.tok");
 return fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"getUpload",args:[t,{limit:limit||3}]})}).then(function(r){return r.json()});
};
function tlPeopleRows(){
 var srcs=((prs.data&&prs.data.sources)||[]).filter(function(c){return st.ce==="All"||nm(c.centre)===nm(st.ce)});
 var g={},nP=0,tot=0;
 srcs.forEach(function(c){var p=(c.committed&&c.committed.people)||[];p.forEach(function(x){
  var k=/inactive/i.test(String(x.tl||""))?"TL inactive (no active TL)":String(x.tl||"(no TL)").trim();
  var o=g[k]||(g[k]={tl:k,people:0,committed:0});o.people++;o.committed+=(+x.committed||0);nP++;tot+=(+x.committed||0)})});
 var rows=Object.keys(g).map(function(k){return g[k]});
 rows.sort(function(a,b){var ia=/inactive/i.test(a.tl)?1:0,ib=/inactive/i.test(b.tl)?1:0;if(ia!==ib)return ia-ib;return b.committed-a.committed});
 rows.forEach(function(r){r.share=tot?100*r.committed/tot:0});
 return {rows:rows,people:nP,committed:tot};
}
function tlBucketNote(){
 var d=tlPeopleRows(),ina=d.rows.filter(function(r){return /inactive/i.test(r.tl)})[0];
 if(!d.people)return "No TL data in the Prospect sheet for this view.";
 if(!ina)return "Every one of the "+fn0(d.people)+" people in this view sits under a named TL, so nothing is dropped from the table above.";
 return "Nobody is left out of this table. <b>"+fn0(ina.people)+" of "+fn0(d.people)+" people ("+(100*ina.people/d.people).toFixed(0)+"%)</b> sit under a TL marked User\u2019s Inactive and are shown as their own row. They carry "+fn0(ina.committed)+" of the "+fn0(d.committed)+" Committed Number ("+ina.share.toFixed(1)+"%). A view that listed only active TLs would hide that many people and that much of the committed number.";
}
function tPros(){if(prs.err)return '<div class="mbx"><div class="mempty">⚠️ '+esc(prs.err)+' <button class="mbtn" onclick="window.__mccRetryPrs()">Retry</button></div></div>';
 if(!prs.data)return '<div class="mbx"><div class="mempty">⏳ Loading Prospect sheet…</div></div>';
 var P=prosRows();if(!P)return '<div class="mbx"><div class="mempty">Prospect data not found for '+esc(ceLabel())+' ('+esc(prs.data.month)+').</div></div>';
 var pl=P.pl,n=pl.length,td=D.today;
 function od(r){return r.epd&&r.epd<td} function w7(r){return r.epd&&r.epd>=td&&dayDiff(r.epd,td)<=7}
 function old15(r){return r.cr&&dayDiff(td,r.cr)>=15}
 var over=pl.filter(od).length,due7=pl.filter(w7).length,noepd=pl.filter(function(r){return !r.epd}).length,old=pl.filter(old15).length;
 var mkp=[["💼","Total prospects",n,(P.src.month||prs.data.month||"")+" sheet","var(--p2)","prs:all"],
  ["⏰","Payment overdue",over,"expected date has passed","var(--p8)","prs:over"],
  ["🗓️","Due in 7 days",due7,"next 7 days from today","var(--p3)","prs:due7"],
  ["❓","No payment date",noepd,"expected date missing","var(--p1)","prs:noepd"],
  ["🐢","Aging 15+ days",old,"created 15+ days ago","var(--p5)","prs:old"]];
 var bySt={},byTl={},byCn={};
 pl.forEach(function(r){
  var a=bySt[r.st]||(bySt[r.st]={st:r.st,n:0,od:0,w7:0,noepd:0,old:0});a.n++;if(od(r))a.od++;if(w7(r))a.w7++;if(!r.epd)a.noepd++;if(old15(r))a.old++;
  var tlN=/inactive/i.test(String(r.tl||""))?"TL inactive (no active TL)":r.tl;
  var t=byTl[tlN]||(byTl[tlN]={tl:tlN,n:0,od:0,w7:0,old:0});t.n++;if(od(r))t.od++;if(w7(r))t.w7++;if(old15(r))t.old++;
  var c=byCn[r.cn]||(byCn[r.cn]={cn:r.cn,n:0,od:0,w7:0,noepd:0,old:0});c.n++;if(od(r))c.od++;if(w7(r))c.w7++;if(!r.epd)c.noepd++;if(old15(r))c.old++});
 var stages=Object.keys(bySt).map(function(k){return bySt[k]}),tls=Object.keys(byTl).map(function(k){return byTl[k]}),cns=Object.keys(byCn).map(function(k){return byCn[k]});
 var mins=[];
 if(over)mins.push(["r","⏰ "+over+" prospects are past their expected payment date","Call these today. A missed date means the deal is cooling. Close these first, then work on new prospects.","prs:over"]);
 if(due7)mins.push(["g","🗓️ "+due7+" prospects have payment due in the next 7 days","Block call slots for them. These are the warmest deals this week.","prs:due7"]);
 if(noepd)mins.push(["r","❓ "+noepd+" prospects have no expected payment date","Set a next step and a date for every prospect. Without a date, follow-ups slip.","prs:noepd"]);
 if(old)mins.push(["","🐢 "+old+" prospects are 15+ days old","Decide on each: close with a discount or offer, or drop it and move the effort to newer prospects.","prs:old"]);
 var more=P.src.more&&P.src.more.people&&P.src.more.people.length?P.src.more:null;
 return '<div class="mbx"><h3>💼 Prospects - '+(esc(P.src.month||prs.data.month||""))+' <small>Live from the Prospect sheet (read-only): stages, expected payments and aging.</small></h3>'
 +'<div class="mkp">'+mkp.map(function(mk){return '<div class="mk" style="--c:'+mk[4]+'"'+(mk[5]?' data-pop="'+mk[5]+'"':"")+'><div class="mce">'+mk[0]+'</div><b>'+mk[2]+'</b><span>'+mk[1]+'</span><small>'+mk[3]+'</small></div>'}).join("")+'</div>'
 +'</div><div class="mpair"><div class="mbx"><h3>🧑\u200d🤝\u200d🧑 People and Committed Number by TL <small>every person in the view, including those under an inactive TL</small></h3>'
 +tbl("pcm",[{mk:"tl",t:"TL",l:1,tot:function(){return "TOTAL"}},{mk:"people",t:"People",tot:function(d){return fn0(sum(d,function(r){return r.people||0}))}},{mk:"committed",t:"Committed Number",tot:function(d){return fn0(sum(d,function(r){return r.committed||0}))}},{mk:"share",t:"Share of committed",f:function(r){return (r.share||0).toFixed(1)+"%"},tot:function(){return "100.0%"}}],tlPeopleRows().rows,"committed",-1,true)
 +'<div class="mnote">'+tlBucketNote()+'</div></div>'
 +'<div class="mbx"><h3>💼 Prospects - '+(esc(P.src.month||prs.data.month||""))+' <small>stages, expected payments and aging</small></h3>'
 +tbl("ps",[{mk:"st",t:"Lead Status",l:1,tot:function(){return "TOTAL"}},{mk:"n",t:"Prospects",tot:function(d){return fn0(sum(d,function(r){return r.n||0}))}},{mk:"od",t:"⏰ Overdue",tot:function(d){return fn0(sum(d,function(r){return r.od||0}))}},{mk:"w7",t:"Due 7d",tot:function(d){return fn0(sum(d,function(r){return r.w7||0}))}},{mk:"noepd",t:"No date",tot:function(d){return fn0(sum(d,function(r){return r.noepd||0}))}},{mk:"old",t:"Aging 15d+",tot:function(d){return fn0(sum(d,function(r){return r.old||0}))}}],stages.map(function(x){return Object.assign({},x,{__ck:"pst:"+x.st})}),"n",-1,true)+'</div>'
 +'</div><div class="mpair"><div class="mbx"><h3>👥 TL-wise pipeline</h3>'
 +tbl("ptl",[{mk:"tl",t:"TL",l:1,tot:function(){return "TOTAL"}},{mk:"n",t:"Prospects",tot:function(d){return fn0(sum(d,function(r){return r.n||0}))}},{mk:"od",t:"⏰ Overdue",tot:function(d){return fn0(sum(d,function(r){return r.od||0}))}},{mk:"w7",t:"Due 7d",tot:function(d){return fn0(sum(d,function(r){return r.w7||0}))}},{mk:"old",t:"Aging 15d+",tot:function(d){return fn0(sum(d,function(r){return r.old||0}))}}],tls.map(function(x){return Object.assign({},x,{__ck:"ptl:"+x.tl})}),"n",-1,true)+'</div>'
 +'<div class="mbx"><h3>🧑‍💼 Counsellor-wise prospects <small>(click for full drill-down)</small></h3>'
 +tbl("pcn",[{mk:"cn",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"n",t:"Prospects",tot:function(d){return fn0(sum(d,function(r){return r.n||0}))}},{mk:"od",t:"⏰ Overdue",tot:function(d){return fn0(sum(d,function(r){return r.od||0}))}},{mk:"w7",t:"Due 7d",tot:function(d){return fn0(sum(d,function(r){return r.w7||0}))}},{mk:"noepd",t:"No date",tot:function(d){return fn0(sum(d,function(r){return r.noepd||0}))}},{mk:"old",t:"Aging 15d+",tot:function(d){return fn0(sum(d,function(r){return r.old||0}))}}],cns.map(function(x){return Object.assign({},x,{__ck:"pcn:"+x.cn})}),"n",-1,true)+'</div></div>'
 +(more?'<div class="mbx"><h3>🎯 More Expected Convert <small>month-end expectation</small></h3>'
  +tbl("pme",[{mk:"name",t:"Name",l:1},{mk:"tl",t:"TL",l:1},{mk:"committed",t:"Committed"},{mk:"mtd",t:"MTD Converts"},{mk:"more",t:"More Expected"},{mk:"end",t:"Month End"},{mk:"ach",t:"Ach %",f:function(r){return r.end?pill(100*r.mtd/r.end,100,50):"-"}}],more.people.filter(function(p){return !p.isTl}),"more",-1)+'</div>':"")
 +'<div class="mbx"><h3>💡 What to do <small>(click a line to open the prospects behind it)</small></h3>'+mins.map(function(m){var at=m[3]?' data-pop="'+m[3]+'" style="cursor:pointer"':"";return '<div class="mins '+m[0]+'"'+at+'><b>'+m[1]+'</b><small>'+m[2]+'</small></div>'}).join("")+'</div>'}
/* ---------- why no sales ---------- */
function tWhy(){var L=leads(),R=rms(),n=L.length,sales=sum(L,function(l){return l.conv}),touched=sum(R,function(r){return r.touched}),
 calls=sum(R,function(r){return r.calls}),conn=sum(R,function(r){return r.conn});
 var convT=touched?sales/touched:0.015,causes=[];
 var nw=L.filter(function(l){return l.st==="NEW LEAD"}),old=nw.filter(function(l){return age(l)>=2}).length;
 causes.push({s:nw.length*convT,t:"🧊 "+nw.length+" new leads have had no call yet ("+old+" are 2+ days old)",d:"A fresh lead loses value every day. Estimate: touching these could add ≈"+Math.round(nw.length*convT)+" sales. Start today from the Smart Queue."});
 var np=L.filter(function(l){return l.sub==="NOT PITCHED"});
 causes.push({s:np.length*convT*0.7,t:"📭 "+np.length+" leads were contacted but never pitched ("+pc(np.length,n)+")",d:"Calls connect but no 60-second pitch is made. About "+Math.round(np.length*convT*0.7)+" sales are possible here. Stopping call-and-drop is the cheapest fix."});
 var idleInt=L.filter(function(l){return (l.st==="INTERESTED"||l.st==="ONBOARDING")&&idle(l)>=2});
 causes.push({s:idleInt.length*0.25,t:"⭐ "+idleInt.length+" Interested/Onboarding leads with no follow-up for 2+ days",d:"These are the hottest leads and they are going cold. Each idle interested lead has about a 25% chance to close. All of them are ready on the Rescue List."});
 var cr=calls?conn/calls:0,hh=D.hours.filter(function(h){return h.n>=100}),bad=hh.filter(function(h){return h.conn/h.n<cr*0.8});
 if(bad.length){var waste=sum(bad,function(h){return h.n*(cr-h.conn/h.n)});
  causes.push({s:waste*(conn?sales/conn:0),t:"🕐 "+sum(bad,function(h){return h.n})+" calls were made in low-connect hours ("+bad.map(function(h){return h.h+":00"}).join(", ")+")",d:"Average connect rate is "+Math.round(cr*100)+"%, but in these hours it is only "+bad.map(function(h){return Math.round(100*h.conn/h.n)+"%"}).join(", ")+". Move heavy dialling to the best hours (13:00-18:00)."});}
 var dead=srcStats(L).filter(function(x){return x.n>=30&&!x.sales});
 if(dead.length)causes.push({s:dead.length,t:"🌐 "+dead.length+" sources sent 30+ leads with 0 sales: "+dead.map(function(x){return x.src}).join(", "),d:"These sources need a different script or follow-up, or the budget should shift to high-intent sources. See the Sources tab for the full breakdown."});
 if(D.apS){var noc=D.apS.d-D.apS.c;
  causes.push({s:noc*0.05,t:"📅 "+D.apS.d+" appointments were completed, but only "+D.apS.c+" paid ("+pc(D.apS.c,D.apS.d)+")",d:"Appointments are not turning into sales. Make a confirmation call before each appointment and push for same-day payment after it. There are "+D.apS.fut+" upcoming appointments, see the prep list below."});}
 var zero=R.filter(function(r){return r.leads>=15&&!r.sales});
 if(zero.length)causes.push({s:zero.length,t:"👥 "+zero.length+" counsellors have 15+ leads but 0 sales",d:zero.map(function(r){return r.rm+" ("+r.leads+")"}).join(", ")+". If each of them gets just 1 sale, that adds +"+zero.length+". Arrange call listening with a top converter."});
 var rnw=L.filter(function(l){return l.kind==="Repeat"&&l.st==="NEW LEAD"});
 if(rnw.length)causes.push({s:rnw.length*convT*1.5,t:"🔁 "+rnw.length+" repeat leads untouched",d:"A repeat lead has already shown interest and converts better than a new lead. Prioritise them."});
 var P=prs.data?prosRows():null;
 if(P){var over=P.pl.filter(function(r){return r.epd&&r.epd<D.today}).length,noe=P.pl.filter(function(r){return !r.epd}).length;
  causes.push({s:over*0.1+1,t:"💼 Prospect sheet: "+over+" payments overdue, "+noe+" without a payment date",d:"Follow up on overdue payments today and set a next step for prospects without a date. Details are in the Prospects tab."});}
 causes.sort(function(a,b){return b.s-a.s});window.__WHY=causes;
 var cs=D.csm||{},csn=Object.keys(cs),talkZero=csn.filter(function(k){return !cs[k].talk}).length;
 var honesty='<div class="mnote">📏 Estimate benchmark: conversion on touched leads is currently '+pc(sales,touched)+'. These are directional estimates, not guarantees. '+(csn.length?('Call Summary sheet: '+csn.length+' counsellors covered. '+talkZero+' show talktime of 00:00:00 (talktime is not syncing from the CRM), so talktime-based analysis is skipped.'):"Call Summary sheet could not be loaded.")+' Appointment data comes from the appointment report ('+(D.apS?D.apS.b:0)+' records).</div>';
 var fut=D.apFut||[];
 return '<div class="mnote" style="margin:0 0 10px;font-size:.84rem">👉 <b>Biggest single leak right now:</b> '+esc(causes[0].t)+' <b>(≈ +'+Math.max(1,Math.round(causes[0].s))+' sales if fixed).</b> '+esc(causes[0].d)+'</div>'
 +'<div class="mbx"><h3>📉 Why are sales not coming? Root causes ranked by impact <small>Each cause comes with a fix. All numbers are from the CRM files and the Prospect sheet.</small></h3>'
 +causes.map(function(c,i){return '<div class="mins '+(i<3?"r":"")+'" data-pop="why:'+i+'" style="cursor:pointer"><b>'+(i+1)+'. '+c.t+' <span class="mpl y">≈ +'+Math.max(1,Math.round(c.s))+' sales</span></b><small>'+c.d+'</small></div>'}).join("")+honesty+'</div>'
 +(fut.length?'<div class="mbx"><h3>📅 Upcoming appointments - prepare today ('+fut.length+')</h3>'
  +tbl("apf",[{mk:"d",t:"Date",l:1},{mk:"t",t:"Time",l:1},{mk:"rm",t:"Counsellor",l:1},{mk:"id",t:"Lead ID"}],fut,"d",1)+'</div>':"")}
/* ---------- growth (funnel join) ---------- */
var fun={busy:false,base:null,lead:null,pros:{},err:""};
function needCentres(){var names=st.ce==="All"?ceNames():[st.ce],bc=(fun.base&&fun.base.centres)||[];return names.map(function(n){return bc.filter(function(c){return nm(c)===nm(n)})[0]||n})}
function funReady(){return !!(fun.base&&fun.lead&&needCentres().every(function(c){return fun.pros[nm(c)]}))}
function loadFun(){if(fun.busy||funReady())return;fun.busy=true;
 var gsr=(typeof GSR==='function'?GSR():null);if(!gsr){fun.busy=false;fun.err="Dashboard connection not ready.";drawBody();return}
 var slow=function(){
  var left=0,fin=function(){left--;if(left<=0){fun.busy=false;drawBody()}};
  var fail=function(e){left=0;fun.busy=false;fun.err=String(e&&e.message||e);if(st.tab==="growth")drawBody()};
  var ask=function(p2,ok){left++;gsr.withSuccessHandler(function(r){ok(r);fin()}).withFailureHandler(fail).getAgentFunnel(p2)};
  var more=function(){
   if(!fun.lead)ask({month:"",from:"",to:"",part:"lead",centre:""},function(l){fun.lead=l});
   needCentres().forEach(function(c){if(fun.pros[nm(c)])return;ask({month:"",from:"",to:"",part:"pros",centre:c},function(p3){fun.pros[nm(c)]=p3})});
   if(left<=0){fun.busy=false;drawBody()}
  };
  if(!fun.base){ask({month:"",from:"",to:"",part:"base",centre:""},function(b){fun.base=b;more()})}else{more()}
 };
 gsr.withSuccessHandler(function(v){
  try{
   if(v&&v.base&&v.lead&&v.pros){
    fun.base=v.base;fun.lead=v.lead;
    Object.keys(v.pros).forEach(function(k){if(v.pros[k])fun.pros[nm(k)]=v.pros[k]});
    fun.busy=false;if(st.tab==="growth")drawBody();return;
   }
  }catch(e){}
  fun.busy=false;slow();
 }).withFailureHandler(function(){fun.busy=false;slow()}).getAgentFunnel({month:"",from:"",to:"",part:"all",centre:""})}
function lev(a,b){var m=a.length,n=b.length;if(!m)return n;if(!n)return m;var d=[],i,j;for(i=0;i<=m;i++)d[i]=[i];for(j=0;j<=n;j++)d[0][j]=j;
 for(i=1;i<=m;i++)for(j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n]}
function nm(s){return String(s||"").toLowerCase().replace(/\s+/g," ").trim()}
function funOutsideNote(outLead,outSales,outCe,list,inC){
 var tot=(outLead||0)+(outSales||0); if(!tot)return "";
 var what=(outLead?fn0(outLead)+" lead"+(outLead===1?"":"s"):"")+(outLead&&outSales?" and ":"")+(outSales?fn0(outSales)+" sale"+(outSales===1?"":"s"):"");
 var cen=Object.keys(outCe||{}).map(function(k){return k.replace(/\b[a-z]/g,function(m){return m.toUpperCase()})+" ("+fn0(outCe[k])+")"}).join(", ")||"a centre name that is not one of the four";
 return '<div class="mnote" style="border-left:3px solid var(--p1)">\u26a0\ufe0f This table covers the four centres only. The report also has '+what+' booked under '+esc(cen)+', which '+(tot===1?"is":"are")+' not one of the four, so '+(tot===1?"it is":"they are")+' not counted in this table. Report total '+fn0(outLead+sum(list,function(o){return o.lead||0}))+' leads; this table shows '+fn0(sum(inC,function(o){return o.lead||0}))+'.</div>';
}
function tGrowth(){if(fun.err)return '<div class="mbx"><div class="mempty">⚠️ '+esc(fun.err)+' <button class="mbtn" onclick="window.__mccRetryFun()">Retry</button></div></div>';
 if(!funReady())return '<div class="mbx"><div class="mempty">⏳ Loading growth data (Prospect sheets and CRM)…</div></div>';
 var b=fun.base,l=fun.lead,p={pros:[].concat.apply([],needCentres().map(function(c){return fun.pros[nm(c)].pros||[]}))},want={};needCentres().forEach(function(c){want[nm(c)]=1});
 var outLead=0,outSales=0,outCe={};
 var rows={},get=function(c,a){c=nm(c);var k=c+"|"+nm(a);return rows[k]||(rows[k]={c:c,a:String(a).trim(),tn:"",lead:0,pros:0,int:0,paid:0,sales:0,dc:0,tgt:0,ptot:0})};
 var tnErr=[];b.roster.forEach(function(r){if(!want[nm(r[0])])return;var o=get(r[0],r[1]);var tv=String(r[3]==null?"":r[3]).trim();if(/^#/.test(tv)){tnErr.push(String(r[1]).trim()+" - "+String(r[0]).trim());tv="\u2014"}o.tn=tv});
 (l.lead||[]).forEach(function(r){if(!want[nm(r[0])])return;get(r[0],r[1]).lead+=r[2]});
 (l.lead||[]).forEach(function(r){if(!want[nm(r[0])]){outLead+=+r[2]||0;outCe[r[0]]=(outCe[r[0]]||0)+(+r[2]||0)}});
 (b.sales||[]).forEach(function(r){if(!want[nm(r[0])]){outSales+=+r[2]||0;return}get(r[0],r[1]).sales+=r[2]});
 (p.pros||[]).forEach(function(r){var o=get(r[0],r[1]);o.pros+=r[2];o.dc+=r[3];o.tgt+=r[4];o.int+=r[6]||0;o.paid+=r[7]||0;o.ptot+=r[8]||0});
 var list=Object.keys(rows).map(function(k){return rows[k]}).filter(function(o){return o.lead||o.sales||o.pros||o.dc||o.tgt||o.tn});
 // join CRM rms
 var crm=rms(),crmByName={};crm.forEach(function(r){crmByName[nm(r.rm)]=r});
 var unmatched=[];
 list.forEach(function(o){var r=crmByName[nm(o.a)];
  if(!r){var best=null,bd=99;Object.keys(crmByName).forEach(function(k){var d=lev(nm(o.a),k);if(d<bd){bd=d;best=k}});if(bd<=2)r=crmByName[best]}
  if(r){o.crm=r;o.calls=r.calls;o.cr=r.calls?Math.round(100*r.conn/r.calls):null}else{o.calls=null;o.cr=null;unmatched.push(o.a)}
  o.conv=o.lead?100*o.sales/o.lead:0;o.ach=o.tgt?100*o.sales/o.tgt:null});
 var crmSet={};crm.forEach(function(r){crmSet[nm(r.rm)]=1});
 var inC=list.filter(function(o){return crmSet[nm(o.a)]}),outC=list.filter(function(o){return !crmSet[nm(o.a)]});
 var outAct=outC.filter(function(o){return o.calls||o.lead||o.sales||o.pros||o.dc});
 var totIn=sum(inC,function(o){return o.calls||0}),totOut=sum(outC,function(o){return o.calls||0}),totAll=totIn+totOut;
 var both=list.filter(function(o){return o.crm}),crmLead=sum(both,function(o){return o.crm.leads});
 var noPros=list.filter(function(o){return o.lead>=10&&!o.pros}).map(function(o){return o.a});window.__GAP={list:list};
 var hotCold=list.filter(function(o){return o.int>=2&&!o.sales}).map(function(o){return o.a+" ("+o.int+" int, 0 sales)"});
 return '<div class="mbx"><h3>🚀 Growth - '+esc(b.monthLabel)+' <small>Agent Growth Tracker style, joined with call data. Click a counsellor for full drill-down. Prospect sheet and CRM data together.</small></h3>'
 +(tnErr.length?'<div class="mnote" style="border-left:3px solid #f59e0b">\u26a0\ufe0f '+tnErr.length+' roster tenure cell'+(tnErr.length>1?'s have':' has')+' an error in the sheet (#VALUE!), shown as \u2014: '+esc(tnErr.join(", "))+'. Please fix that cell in the roster sheet.</div>':'')+tbl("g",[{mk:"a",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"tn",t:"Tenure",l:1},{mk:"lead",t:"Leads",tot:function(d){return fn0(sum(d,function(o){return o.lead||0}))}},{mk:"pros",t:"Prospect",tot:function(d){return fn0(sum(d,function(o){return o.pros||0}))}},{mk:"int",t:"Interested",tot:function(d){return fn0(sum(d,function(o){return o.int||0}))}},{mk:"paid",t:"Paid",tot:function(d){return fn0(sum(d,function(o){return o.paid||0}))}},{mk:"dc",t:"DCs",tot:function(d){return fn0(sum(d,function(o){return o.dc||0}))}},{mk:"sales",t:"Sales (Sales Report)",tot:function(d){return fn0(sum(d,function(o){return o.sales||0}))}},{mk:"conv",t:"Conv %",f:function(o){return pill(o.conv,3,1)},tot:function(d){var t=sum(d,function(o){return o.lead||0});return pill(t?100*sum(d,function(o){return o.sales||0})/t:0,3,1)}},{mk:"tgt",t:"Committed Number (target)",tot:function(d){return fn0(sum(d,function(o){return o.tgt||0}))}},{mk:"ach",t:"Achieve %",f:function(o){return o.ach==null?"-":pill(o.ach,100,50)},tot:function(d){var t=sum(d,function(o){return o.tgt||0});return t?pill(100*sum(d,function(o){return o.sales||0})/t,100,50):"-"}},{mk:"calls",t:"Calls 📞",f:function(o){return o.calls==null?"-":o.calls},tot:function(d){return fn0(sum(d,function(o){return o.calls||0}))}},{mk:"cr",t:"Pick-up %",f:function(o){return o.cr==null?"-":o.cr+"%"},tot:function(d){var c=sum(d,function(o){return o.calls||0});return c?(100*sum(d,function(o){return (o.cr||0)*(o.calls||0)/100})/c).toFixed(0)+"%":"-"}}],inC,"sales",-1,true)
 +'<div class="mnote">Sources: Prospect sheet ('+esc(b.monthLabel)+') + CRM files. Conv % = Sales / Leads. Achieve % = Sales / Target.'+(unmatched.length?' Not in CRM files: '+esc(unmatched.join(", "))+'.':"")+' Calls above: '+totIn+' from '+inC.length+' counsellors in this centre\u2019s lead list. The tracker also lists '+outC.length+' counsellors this centre\u2019s lead list does not have; '+outAct.length+' of them have any activity, carrying '+totOut+' calls - shown separately below, not folded into this table. Tracker total '+totAll+' calls.</div></div>'
+funOutsideNote(outLead,outSales,outCe,list,inC)
+((outC.length)?'<div class="mbx"><h3>\ud83d\udccb In the Agent Growth Tracker, not in this centre\u2019s lead list <small>'+outAct.length+' with activity \u00b7 '+totOut+' calls \u00b7 '+(outC.length-outAct.length)+' more with nothing</small></h3>'
 +tbl("gx",[{mk:"a",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"tn",t:"Tenure",l:1},{mk:"lead",t:"Leads",tot:function(d){return fn0(sum(d,function(o){return o.lead||0}))}},{mk:"pros",t:"Prospect",tot:function(d){return fn0(sum(d,function(o){return o.pros||0}))}},{mk:"int",t:"Interested",tot:function(d){return fn0(sum(d,function(o){return o.int||0}))}},{mk:"sales",t:"Sales (Sales Report)",tot:function(d){return fn0(sum(d,function(o){return o.sales||0}))}},{mk:"dc",t:"DCs",tot:function(d){return fn0(sum(d,function(o){return o.dc||0}))}},{mk:"tgt",t:"Committed Number (target)",tot:function(d){return fn0(sum(d,function(o){return o.tgt||0}))}},{mk:"calls",t:"Calls \ud83d\udcf1",f:function(o){return o.calls==null?"-":o.calls},tot:function(d){return fn0(sum(d,function(o){return o.calls||0}))}}],outAct,"calls",-1,true)
 +'<div class="mnote">These counsellors are in the Agent Growth Tracker but have no leads in the selected centre for '+esc(b.monthLabel)+'. Their calls are why the tracker total is higher than the lead-list total. Kept visible so the two figures reconcile instead of silently disagreeing.</div></div>':"")
 +'<div class="mbx"><h3>💡 Growth gaps</h3>'
 +(noPros.length?'<div class="mins r"><b>📉 '+noPros.length+' counsellors have 10+ leads but 0 prospects</b><small>'+esc(noPros.join(", "))+'. Leads are coming in but not converting to prospects. Listen to their calls.</small></div>':"")
 +(hotCold.length?'<div class="mins"><b>⭐ Interested but 0 sales: '+hotCold.length+'</b><small>'+esc(hotCold.join(", "))+'. Closing interested leads is the fastest way to add sales.</small></div>':"")
 +'<div class="mins g"><b>📞 360 view active</b><small>'+both.length+' counsellors matched between Prospect sheet and CRM ('+crmLead+' CRM leads tracked). Use the captain filter above to narrow down.</small></div></div>'}
/* ---------- single lead popup ---------- */
function rowLeadId(tr){if(!tr||!tr.children)return null;for(var i=0;i<Math.min(3,tr.children.length);i++){var t=tr.children[i].textContent.trim();if(/^\d{4,}$/.test(t))return t}return null}
function openLead(id){var l=D.leads.filter(function(x){return String(x.id)===String(id)})[0];if(!l)return;
 var wl=withKeys([l])[0],rs=reasons(l);
 openPanel('🧲 Lead #'+esc(l.id)+' <small>'+esc(l.rm)+' \u00b7 '+esc(l.src)+' \u00b7 heat '+heat(l)+'</small>',
  '<div class="mkp">'+[["Status",stPill(l)],["Sub-status",esc(l.sub||"-")],["Source",esc(l.src)],["Created",esc(l.d||"-")],["Last touch",esc(l.last||"never")],["Idle",wl.idleN+"d"],["Calls",l.dc],["Connected",l.cn],["Best hour",(l.ch&&l.ch.length)?(l.ch[0]+":00"):"-"]].map(function(m){return '<div class="mk" style="--c:var(--p2)"><b style="font-size:.95rem">'+m[1]+'</b><span>'+m[0]+'</span></div>'}).join("")+'</div>'
  +'<div class="mnote" style="margin-top:0">Why it ranks here: '+(rs.length?rs.map(function(r){return esc(r[1])}).join(" \u00b7 "):"no heat signals - it is cold right now")+'.</div>'
  +tbl("ld1",leadCols(true),[wl],"heatN",-1))}
function popGap(k){var g=window.__GAP||{};var list=g.list||[];
 var rows=k==="noPros"?list.filter(function(o){return o.lead>=10&&!o.pros}):list.filter(function(o){return o.int>=2&&!o.sales});
 openPanel(k==="noPros"?'📉 Leads but no prospects ('+rows.length+')':'\u2b50 Interested but no sales ('+rows.length+')',
  '<div class="mnote">'+(k==="noPros"?"These counsellors brought in 10 or more leads but created no prospects in the Prospect sheet. Either the lead quality is wrong or the first call is not being pitched.":"These counsellors have interested leads but no sale yet. A closing call or a payment link is the missing step.")+'</div>'
  +tbl("gp",[{mk:"a",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"tn",t:"Tenure",l:1},{mk:"lead",t:"Leads",tot:function(d){return fn0(sum(d,function(o){return o.lead||0}))}},{mk:"pros",t:"Prospects",tot:function(d){return fn0(sum(d,function(o){return o.pros||0}))}},{mk:"int",t:"Interested",tot:function(d){return fn0(sum(d,function(o){return o.int||0}))}},{mk:"sales",t:"Sales",tot:function(d){return fn0(sum(d,function(o){return o.sales||0}))}},{mk:"calls",t:"Calls",tot:function(d){return fn0(sum(d,function(o){return o.calls||0}))}}],rows,"lead",-1,true))}
/* ---------- lead list modal ---------- */
function openLeads(title,list,note,mg){mdl.hidden=false;mdl.__drill=null;mdl.__ttl=title;mdl.__list=list;
 mdl.innerHTML='<div class="mmc"><button class="mmx">✕</button><h3>'+title+' <small>'+list.length+' leads · sorted by heat</small></h3>'
 +(note?'<div class="mnote" style="margin:0 0 10px">'+note+'</div>':"")
 +tbl("mll",leadCols(true,mg),withKeys(list).sort(function(a,b){return b.heatN-a.heatN}),"heatN",-1)
 +'<div class="mnote">Click a header to sort. Heat = how call-worthy the lead is right now.</div></div>'}
function openDrill(rm){var r=D.rms.find(function(x){return x.rm===rm});if(!r)return;
 var my=D.leads.filter(function(l){return l.rm===rm});
 var q=withKeys(my).filter(function(l){return heat(l)>0}).sort(function(a,b){return b.heatN-a.heatN}).slice(0,5);
 var bh=r.hrs&&r.hrs.length?r.hrs.slice().sort(function(a,b){return b[2]/b[1]-a[2]/a[1]})[0]:null;
 var mkp=[["Leads",r.leads,"var(--p2)"],["Sales",r.sales,"var(--p4)"],["Interested",r.interested,"var(--p3)"],["Untouched",r.newl,"var(--p1)"],["Calls",r.calls,"var(--p5)"],["Pick-up",r.calls?Math.round(100*r.conn/r.calls)+"%":"-","var(--p7)"],["Today 📞",r.tcalls,"var(--p8)"],["Talktime",fmtDur(r.dur),"var(--p6)"]];
 mdl.hidden=false;
 mdl.innerHTML='<div class="mmc"><button class="mmx">✕</button><h3>👤 '+esc(rm)+' <small>Captain: '+esc(r.cap)+'</small></h3>'
 +'<div class="mkp">'+mkp.map(function(mk){return '<div class="mk" style="--c:'+mk[2]+'"><b>'+mk[1]+'</b><span>'+mk[0]+'</span></div>'}).join("")+'</div>'
 +'<div class="mnote" style="margin:0 0 10px">'+esc(whyLine(r))+'</div>'
 +(bh?'<div class="mnote" style="margin-top:0">🕐 Best call window: <b>'+bh[0]+':00</b> ('+Math.round(bh[2]/bh[1]*100)+'% pick-up, '+bh[1]+' dials). Top 5 calls to make next:</div>':"")
 +tbl("dq",[{mk:"heatN",t:"Heat",f:function(l){return heatBar(l.heatN)}},{mk:"id",t:"ID",l:1},{mk:"src",t:"Source",l:1},{mk:"st",t:"Status",l:1,f:function(l){return stPill(l)}},{mk:"idleN",t:"Idle",f:function(l){return l.idleN+"d"}},{mk:"rs",t:"Why",l:1,f:function(l){return reasons(l).map(function(x){return '<span class="mchip '+x[0]+'">'+x[1]+'</span>'}).join("")+btChip(l)}}],q,"heatN",-1)
 +'<h3 style="margin:14px 0 8px;font-size:.95rem">All '+my.length+' leads</h3>'
 +tbl("dl",leadCols(true),withKeys(my).sort(function(a,b){return b.heatN-a.heatN}),"heatN",-1)+'</div>'}
/* ---------- render ---------- */
function render(){if(!st.on)return;if(st.mode==="est"){try{window.__reForce=1}catch(e){};try{return renderEst()}finally{try{window.__reForce=0}catch(e){}}}root.classList.remove("mEst");
 if(!ROSTER.length&&baseTries<3){baseTries++;ensureBase(function(){if(fun.base&&fun.base.centres&&fun.base.centres.length){setRoster(fun.base.centres.slice());if(st.on)render()}else setTimeout(function(){if(st.on)render()},2500)})}
 var h='<div class="mhd"><h2>🦁 360 Report \u00b7 '+esc(ceLabel())+' <button class="mbtn" onclick="window.__mccSaveUpload()" style="vertical-align:middle;margin-left:8px;font-size:.72rem;padding:4px 10px;font-weight:600">💾 Save to Sheet</button><span id="mccUpMsg" style="display:none;font-size:.75rem;margin-left:8px"></span><button class="mbtn" data-pop="help" style="vertical-align:middle;margin-left:8px;font-size:.72rem;padding:4px 10px;font-weight:600">How to read this</button><div class="msrc">What this shows: each counsellor\'s calls, appointments and sales from '+(st.ce==="All"?"each centre\'s":"this centre\'s")+' daily report files, plus prospects and payments from the Prospect sheet.</div><small>'+(D.leads&&D.leads.length?(esc(D.period)+' \u00b7 RETAIL leads \u00b7 data till '+esc(D.today)+esc(freshNote())+' \u00b7 🔒 private snapshot, refresh by dropping new files'):'This centre\'s daily report files have not been published yet. The Hub owner publishes them by dropping this centre\'s report files on this page.')+'</small></h2>'
 +'</div>'+mgtSummary()+'<div class="mfbar"><div class="mfttl">Report filters</div>'
 +'<div class="mff"><label for="mccCe">🏢 Centre</label><select id="mccCe">'+ceOpts()+'</select></div>'
 +'<div class="mff"><label for="mccCap">👑 Captain</label><select id="mccCap"><option value="">All captains'+(D.caps.length?' ('+D.caps.length+')':'')+'</option>'+D.caps.map(function(c){return '<option'+(st.cap===c?" selected":"")+'>'+esc(c)+'</option>'}).join("")+'</select></div>'
 +'<div class="mff"><label>📅 Data period</label><div class="mfro" title="The period comes from the Infinity 360 Report sheet - the sheet moves it forward, nothing to drop">'+(D.leads.length?esc(D.period||"-")+esc(freshNote()):"no files yet")+'</div></div>'+'<div class="mff" style="grid-column:1/-1"><label>🕒 Last published to the server</label><div class="mfro">'+pubStrip()+'</div></div></div>'
 +'<div class="mdrop" id="mccDrop" style="display:none"><b>Daily update:</b> <button class="mbtn" id="mccPickFiles">Choose files</button><button class="mbtn" id="mccPickDir">Choose folder</button><span id="mccUp"></span></div>'  +'<div class="mnote" style="margin:0 0 10px">📄 Source: <b>Infinity 360 Report</b> sheet (Lead Last Activity, Calling Report, Funnel, Activity Dump) + New lead / Repeat Lead / Appointment from the Infinity Lead data sheet. No daily file drop needed.</div><input type="file" id="mccFi" multiple accept=".xlsx,.xls,.csv" style="display:none"><input type="file" id="mccFd" webkitdirectory directory multiple style="display:none">'
 +'<div class="mmtabs">'+TABS.map(function(t){return '<button class="'+(st.tab===t[0]?"on":"")+'" data-mt="'+t[0]+'">'+t[1]+'</button>'}).join("")+'</div>'
 +'<div id="mccBody"></div>';
 +'<div id="mccBody"></div>';
 root.innerHTML=h;
 try{if(!(window.ME&&window.ME.owner)){var dz=$("mccDrop");if(dz)dz.style.display="none";var fi=$("mccFi"),fd=$("mccFd");if(fi)fi.disabled=true;if(fd)fd.disabled=true;}}catch(mce){}
 $("mccCap").onchange=function(){st.cap=this.value;render()};
 $("mccCe").onchange=function(){setCentre(this.value);st.cap="";st.queueRm="";st.msnRm="";render()};
 $("mccFi").onchange=function(){loadFiles([].slice.call(this.files));this.value=""};
 $("mccFd").onchange=function(){loadFiles([].slice.call(this.files));this.value=""};
 $("mccPickFiles").onclick=function(mce){mce.stopPropagation();$("mccFi").click()};
 $("mccPickDir").onclick=function(mce){mce.stopPropagation();$("mccFd").click()};
 var dz=$("mccDrop");dz.onclick=function(){$("mccFi").click()};
 dz.ondragover=function(mce){mce.preventDefault();dz.style.borderColor="var(--p2)"};dz.ondragleave=function(){dz.style.borderColor=""};
 dz.ondrop=function(mce){mce.preventDefault();dz.style.borderColor="";var dt=mce.dataTransfer,ents=[];
  if(dt.items&&dt.items.length&&dt.items[0].webkitGetAsEntry){[].slice.call(dt.items).forEach(function(it){var e=it.kind==="file"?it.webkitGetAsEntry():null;if(e)ents.push(e)})}
  if(!ents.length){loadFiles([].slice.call(dt.files));return}
  $("mccUp").innerHTML='⏳ Scanning folders...';walkEntries(ents).then(function(fs){loadFiles(fs)},function(){loadFiles([].slice.call(dt.files))})};
 try{if(!MCCLED.data&&!MCCLED.err&&!MCCLED.busy)mccLedLoad(function(){if(st.on&&(MCCLED.data||MCCLED.err))render()})}catch(e){}
 drawBody()}

/* ---------- 27 Dec: the four daily report files now live as tabs in one Google Sheet,
   so this page shows them straight from there (Calling Report, Funnel, Lead Last Activity). ---------- */
function tSheet(){
 var keys=(st.ce==="All")?ceNames():[dcKey(st.ce)];
 var call=[],fun=[],lastRows=[],anyF=false,anyL=false;
 keys.forEach(function(k){var c=DC[k];if(!c)return;
  if(c.csm){Object.keys(c.csm).forEach(function(w){var r=c.csm[w]||{};call.push({ce:k,rm:w,cal:r.cal||0,pc:r.pc||0,dc2:r.dc2||0,talk:r.talk||0,tot:r.tot||0})})}
  if(c.funnel&&c.funnel.rows&&c.funnel.rows.length){anyF=true;c.funnel.rows.forEach(function(r){fun.push({ce:k,cap:r.cap,rm:r.rm,interested:r.interested,prospect:r.prospect,newLead:r.newLead,repeatLead:r.repeatLead,contacted:r.contacted,onboarding:r.onboarding,subscription:r.subscription,payment:r.payment})})}
  if(c.lastSum){anyL=true;Object.keys(c.lastSum.st||{}).forEach(function(s0){var hit=null;for(var i=0;i<lastRows.length;i++){if(lastRows[i].st===s0){hit=lastRows[i];break}}
   if(hit)hit.n+=c.lastSum.st[s0];else lastRows.push({st:s0,n:c.lastSum.st[s0]})})}
 });
 call.sort(function(a,b){return (b.talk||0)-(a.talk||0)});
 fun.sort(function(a,b){return (b.interested||0)-(a.interested||0)});
 lastRows.sort(function(a,b){return b.n-a.n});
 var hh=function(v){v=Math.round(v||0);var h=Math.floor(v/3600),m=Math.floor((v%3600)/60),x=v%60;return h+":"+("0"+m).slice(-2)+":"+("0"+x).slice(-2)};
 var out="";
 var dd=0;keys.forEach(function(k){var c=DC[k];if(c&&c.src360&&c.src360.dumpDays>dd)dd=c.src360.dumpDays});
 if(dd>0&&dd<5)out+='<div class="mnote" style="margin:0 0 10px">⚠️ Activity Dump tab me abhi sirf '+dd+' din ka data hai (1 Dec). Isliye hourly aur day-wise call charts sheet se nahi aa rahe - baaki call numbers Calling Report (month total) se aa rahe hain. Poora mahina paste hone par wo bhi apne aap aa jayenge.</div>';
 if(call.length){
  out+='<div class="mbx"><h3>📞 Calling Report <small>('+esc(ceLabel())+')</small></h3>'
   +'<div class="mnote">Counsellor-wise call summary. Source: "Infinity 360 Report" sheet, Calling Report tab.</div>'
   +tbl("shc",[{mk:"rm",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"ce",t:"Centre",l:1},
     {mk:"cal",t:"Called",tot:function(d){return fn0(sum(d,function(r){return r.cal||0}))}},
     {mk:"pc",t:"Phone conv.",tot:function(d){return fn0(sum(d,function(r){return r.pc||0}))}},
     {mk:"dc2",t:"Detailed conv.",tot:function(d){return fn0(sum(d,function(r){return r.dc2||0}))}},
     {mk:"talk",t:"Talktime",f:function(r){return hh(r.talk)},tot:function(d){return hh(sum(d,function(r){return r.talk||0}))}},
     {mk:"tot",t:"Total calls",tot:function(d){return fn0(sum(d,function(r){return r.tot||0}))}}],call,"talk",-1,true)+'</div>';
 }
 if(anyF){
  out+='<div class="mbx"><h3>🎯 Funnel <small>('+esc(ceLabel())+')</small></h3>'
   +'<div class="mnote">Counsellor-wise funnel this month, straight from the sheet. "Contacted" counts every lead that reached the contacted stage, so it is larger than the lead count.</div>'
   +tbl("shf",[{mk:"rm",t:"Counsellor",l:1,tot:function(){return "TOTAL"}},{mk:"cap",t:"Captain",l:1},{mk:"ce",t:"Centre",l:1},
     {mk:"interested",t:"Interested",tot:function(d){return fn0(sum(d,function(r){return r.interested||0}))}},
     {mk:"prospect",t:"Prospect",tot:function(d){return fn0(sum(d,function(r){return r.prospect||0}))}},
     {mk:"contacted",t:"Contacted",tot:function(d){return fn0(sum(d,function(r){return r.contacted||0}))}},
     {mk:"onboarding",t:"Onboarding",tot:function(d){return fn0(sum(d,function(r){return r.onboarding||0}))}},
     {mk:"subscription",t:"Subscription",tot:function(d){return fn0(sum(d,function(r){return r.subscription||0}))}},
     {mk:"payment",t:"Payment",tot:function(d){return fn0(sum(d,function(r){return r.payment||0}))}}],fun,"interested",-1,true)+'</div>';
 }
 if(anyL&&lastRows.length){
  out+='<div class="mbx"><h3>🕒 Lead Last Activity <small>('+esc(ceLabel())+')</small></h3>'
   +'<div class="mnote">Every lead in the sheet with its latest status. The per-lead last-activity date is used on the lead popups in the other tabs.</div>'
   +tbl("shl",[{mk:"st",t:"Status",l:1,tot:function(){return "TOTAL"}},{mk:"n",t:"Leads",tot:function(d){return fn0(sum(d,function(r){return r.n||0}))}}],lastRows,"n",-1,true)+'</div>';
 }
 if(!out)out='<div class="mbx"><h3>📄 Sheet reports</h3><div class="mnote" style="margin:0">The "Infinity 360 Report" sheet has not been read for this centre yet. If this stays empty, the sheet read failed - the other tabs keep their last good data.</div></div>';
 return out;
}

function drawBody(){var b=$("mccBody");if(!b)return;
 if(!D.leads.length){b.innerHTML='<div class="mbx"><h3>📂 No data for '+esc(ceLabel())+' yet</h3><div class="mnote" style="margin:0 0 10px">This centre is in your roster, but the Google Sheet has no rows for it yet.</div><div class="mnote" style="margin:0">Centres with data right now: <b>'+esc(allC().filter(function(c){return cCount(c)}).join(", ")||"none")+'</b></div></div>';return}
 b.innerHTML={ov:tOv,mgmt:tMgmt,ins:tInsTab,why:tWhy,coun:tCoun,growth:tGrowth,pros:tPros,queue:tQueue,rescue:tRescue,mmsn:tMsn,src:tSrc,sheet:tSheet}[st.tab]();
 if(st.tab==="growth")loadFun();
 if(st.tab==="pros"||st.tab==="why")loadPrs();
 var q=$("mccQ");if(q)q.onchange=function(){st.queueRm=this.value;drawBody()};
 var m=$("mccM");if(m)m.onchange=function(){st.msnRm=this.value;drawBody()};
 var xr=$("xtR");if(xr)xr.onchange=function(){XT.r=this.value;if(XT.r===XT.c)XT.c=(XT.r==="src"?"ce":"src");drawBody()};
 var xc=$("xtC");if(xc)xc.onchange=function(){XT.c=this.value;if(XT.c===XT.r)XT.r=(XT.c==="src"?"ce":"src");drawBody()}}
root.onclick=function(mce){var t=mce.target;
 var th=t.closest&&t.closest("th[data-tb]");if(th){var id=th.getAttribute("data-tb"),mk=th.getAttribute("data-k");var so=st.sort[id]||{mk:mk,d:1};if(so.mk===mk)so.d*=-1;else so={mk:mk,d:1};st.sort[id]=so;drawBody();return}
 var mt=t.closest&&t.closest("button[data-mt]");if(mt){st.tab=mt.getAttribute("data-mt");render();var nb=document.getElementById("mccBody"),tb=document.querySelector(".mmtabs"),an=tb?tb.getBoundingClientRect().top+window.scrollY-8:(nb?nb.getBoundingClientRect().top+window.scrollY-64:0);window.scrollTo(0,Math.max(0,an));return}
 var mgc=t.closest&&t.closest("[data-mgce]");if(mgc){setCentre(mgc.getAttribute("data-mgce"));render();return}
  var ck=t.closest&&t.closest("tr[data-ck]");if(ck){var v=ck.getAttribute("data-ck");
   if(v.indexOf("src:")===0){var src=v.slice(4);openLeads("🌐 "+esc(src)+" leads",leads().filter(function(l){return l.src===src}))}
   else if(v.indexOf("msn:")===0){openMsn(v.slice(4))}
   else if(v.indexOf("pst:")===0){var P0=prosRows();if(P0){var k0=v.slice(4);openPrsRows("💼 Prospects at stage: "+k0,P0.pl.filter(function(r){return r.st===k0}).length+" prospects with this stage on the "+(P0.src.month||"")+" sheet.",P0.pl.filter(function(r){return r.st===k0}))}}
   else if(v.indexOf("ptl:")===0){var P1=prosRows();if(P1){var k1=v.slice(4);openPrsRows("💼 Prospects under TL: "+k1,P1.pl.filter(function(r){return r.tl===k1}).length+" prospects for this TL on the "+(P1.src.month||"")+" sheet.",P1.pl.filter(function(r){return r.tl===k1}))}}
   else if(v.indexOf("pcn:")===0){var P2=prosRows();if(P2){var k2=v.slice(4);openPrsRows("💼 Prospects of "+k2,P2.pl.filter(function(r){return r.cn===k2}).length+" prospects for this counsellor on the "+(P2.src.month||"")+" sheet.",P2.pl.filter(function(r){return r.cn===k2}))}}
   return}
 var xt=t.closest&&t.closest("[data-xt]");if(xt){var xp=xt.getAttribute("data-xt").split("|");xtOpen(+xp[0],+xp[1]);return}
 var op=t.closest&&t.closest("[data-open]");if(op){openList(op.getAttribute("data-open"));return}
  var pp=t.closest&&t.closest("[data-pop]");if(pp){popOpen(pp.getAttribute("data-pop"));return}
  var cr=t.closest&&t.closest("#mcc .mtw tbody tr");
  if(cr){if(st.tab==="coun"||st.tab==="growth"||st.tab==="pros"){openDrill(cr.children[0].textContent.trim());return}
   var lid=rowLeadId(cr);if(lid){openLead(lid);return}}};
/* ====== ESTIMATE & GAPS page (own sidebar page, shares the 360 data) ====== */
var EST={win:"today"},MINN=20;
var DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],DNF=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function eDow(d){return new Date(d+"T00:00:00Z").getUTCDay()}
function eIso(d){d=String(d||"").trim();
 if(/^\d{4}-\d{2}-\d{2}$/.test(d))return d;
 var m=d.match(/^(\d{1,2})[-\/ ]([A-Za-z]{3,})[-\/ ](\d{4})$/);
 if(m){var lo=m[2].slice(0,3).toLowerCase(),mi=-1;for(var i=0;i<MSH.length;i++){if(String(MSH[i]).slice(0,3).toLowerCase()===lo){mi=i;break}}
  if(mi>=0)return m[3]+"-"+("0"+(mi+1)).slice(-2)+"-"+("0"+m[1]).slice(-2)}
 var t=new Date(d);return isNaN(t.getTime())?"":t.toISOString().slice(0,10)}
function eAdd(d,k){var t=new Date(d+"T00:00:00Z");t.setUTCDate(t.getUTCDate()+k);return t.toISOString().slice(0,10)}
function eF1(x){return (Math.round(x*10)/10).toFixed(1)}
function eSg(x){return Math.abs(x)<0.05?"0.0":(x>0?"+":"\u2212")+eF1(Math.abs(x))}
function eKeys(){return st.ce==="All"?ceNames():(dcKey(st.ce)?[dcKey(st.ce)]:[])}
function AL(c){return c.allLeads||c.leads}
function eDated(k){var c=DC[k];return !!(c&&c.rms&&c.rms.length&&c.rms.some(function(r){return r.dy&&r.dy.length}))}
/* chains: [label, getter] */
var CH_L=[["Leads",function(g){return g.leads}],["Touched",function(g){return g.touched}],["Pitched",function(g){return g.pitched}],["Interested",function(g){return g.inter}],["Sales",function(g){return g.sales}]];
var CH_C=[["Dialled",function(g){return g.calls}],["Connected",function(g){return g.conn}],["Appointment booked",function(g){return g.ab}],["Appointment done",function(g){return g.dn}],["Sales",function(g){return g.sales}]];
var ACT={"L0":"Call the untouched leads first. Open the list and share them out today.","L1":"Make sure every connected call includes a pitch. Leads are being touched but not pitched.","L2":"Pitches are not landing. Sit with this counsellor on the pitch and listen to a few calls together.","L3":"Interested leads are not paying. Follow up the same day with a payment link or a booked appointment.","C0":"Calls are not getting picked up. Move heavy dialling to the hours that connect best (see the hour table).","C1":"Calls connect but too few turn into an appointment. Ask for the appointment on every connected call.","C2":"Booked appointments are not happening. Confirm each appointment by call and WhatsApp the day before and an hour before.","C3":"Appointments are happening but customers are not paying. Ask for the payment during the appointment, and send a payment link the same day."};
function eGroups(rmsList,leadsList,csmMap,useA){
 var by={};rmsList.forEach(function(r){var k=r.rm;var c=csmMap[k]||{};by[k]=by[k]||{rm:k,cap:r.cap,leads:0,touched:0,pitched:0,inter:0,sales:0,calls:0,conn:0,ab:0,dn:0,hasC:!!useA};var g=by[k];g.calls+=r.calls||0;g.conn+=r.conn||0});
 leadsList.forEach(function(l){var g=by[l.rm]=by[l.rm]||{rm:l.rm,cap:"-",leads:0,touched:0,pitched:0,inter:0,sales:0,calls:0,conn:0,ab:0,dn:0,hasC:!!useA};g.leads++;g.touched+=l.touched||0;if(l.sub==="PITCHED")g.pitched++;if(l.st==="INTERESTED"||l.st==="ONBOARDING"||l.conv)g.inter++;g.sales+=l.conv||0;if(l.ab)g.ab++;if(l.dn)g.dn++});
 return by}
function eChain(ch,all,list){var N=[],i;for(i=0;i<ch.length-1;i++){var a=0,b=0;list.forEach(function(g){a+=ch[i][1](g);b+=ch[i+1][1](g)});N.push(a?b/a:null)}
 return N}
function eStages(ch,tag,g,N){var out=[];for(var i=0;i<ch.length-1;i++){var den=ch[i][1](g),num=ch[i+1][1](g),own=den?num/den:null,nm0=N[i],down=1;for(var j=i+1;j<N.length;j++)down*=(N[j]==null?0:N[j]);
  var thin=den<MINN,se=(nm0!=null&&den)?Math.sqrt(nm0*(1-nm0)/den):0,behind=(own!=null&&nm0!=null&&!thin&&(nm0-own)>se)?(nm0-own)*den*down:0;
  out.push({k:tag+i,from:ch[i][0],to:ch[i+1][0],den:den,num:num,own:own,norm:nm0,thin:thin,behind:behind})}
 return out}
function eModel(){
 var M={keys:eKeys(),rows:[],today:D.today};
 var csmAll=D.csm||{};
 var ak=M.keys.filter(function(k){var c=DC[k];return c&&c.leads&&c.leads.some(function(l){return l.ab})});M.apK=ak;M.noApK=M.keys.filter(function(k){return ak.indexOf(k)<0&&DC[k]&&DC[k].leads&&DC[k].leads.length});
 var gA=eGroups(ak.reduce(function(a,k){return a.concat(DC[k].rms)},[]),ak.reduce(function(a,k){return a.concat(DC[k].leads)},[]),{},true);
 var lead=eGroups(D.rms,D.leads,csmAll,false),list=Object.keys(lead).map(function(k){return lead[k]}).filter(function(g){return g.leads>0});
 M.list=list;M.NL=eChain(CH_L,0,list);M.NC=eChain(CH_C,0,Object.keys(gA).map(function(k){return gA[k]}));
 list.forEach(function(g){var a=gA[g.rm];g.hasC=!!a;if(a){g.ab=a.ab;g.dn=a.dn;g.cA=a}g.stL=eStages(CH_L,"L",g,M.NL);g.stC=a?eStages(CH_C,"C",a,M.NC):[];g.all=g.stL.concat(g.stC).filter(function(s){return s.behind>0}).sort(function(a,b){return b.behind-a.behind});g.top=g.all[0]||null;g.behindTot=g.all.reduce(function(a,s){return a+s.behind},0)});
 M.totLeads=list.reduce(function(a,g){return a+g.leads},0);M.totSales=list.reduce(function(a,g){return a+g.sales},0);M.totDC=Object.keys(gA).reduce(function(a,k){return a+gA[k].dn},0);M.totSalesA=Object.keys(gA).reduce(function(a,k){return a+gA[k].sales},0);
 /* windows over dated centres */
 var dk=M.keys.filter(eDated);M.dated=dk;M.undated=M.keys.filter(function(k){return !eDated(k)&&DC[k]&&DC[k].leads&&DC[k].leads.length});
 var td=dk.reduce(function(m,k){return DC[k].today>m?DC[k].today:m},"0000");if(td==="0000")td=D.today;M.td=td;
 var wd=eDow(td);M.ws=eAdd(td,-(wd===0?6:wd-1));M.ms=td.slice(0,8)+"01";
 var W={today:[td,td],week:[M.ws,td],month:[M.ms,td]};M.W=W;
 M.win={};var rowsAll=[];
 dk.forEach(function(k){var c=DC[k],cn=0,sl=0;c.rms.forEach(function(r){cn+=r.conn||0});AL(c).forEach(function(l){if(l.conv&&(!EST.mon||(l.pd&&l.pd.slice(0,7)===EST.mon)))sl+=l.conv||0});var rate=cn?sl/cn:null,dn0=0;AL(c).forEach(function(l){if(l.dn&&(!EST.mon||(l.dd&&l.dd.slice(0,7)===EST.mon)))dn0++});var rateD=(dn0&&AL(c).some(function(l){return l.ab}))?sl/dn0:null;
  c.rms.forEach(function(r){var rec={ce:k,rm:r.rm,cap:r.cap||'-',rate:rate,rateD:rateD,conn:r.conn||0,sales:0};
   Object.keys(W).forEach(function(w){var a=W[w][0],b=W[w][1],cc=0;(r.dy||[]).forEach(function(y){if(y[0]>=a&&y[0]<=b)cc+=y[2]});var ac=0;AL(c).forEach(function(l){if(l.rm===r.rm&&l.conv&&l.pd&&l.pd>=a&&l.pd<=b)ac+=l.conv});var dd=0;AL(c).forEach(function(l){if(l.rm===r.rm&&l.dn&&l.dd&&l.dd>=a&&l.dd<=b)dd++});rec[w]={cn:cc,exp:rate==null?0:cc*rate,act:ac,dcn:dd,expD:rateD==null?null:dd*rateD}});
   rowsAll.push(rec)});
  M.rows.push({ce:k,rate:rate,cn:cn,sl:sl})});
 M.rowsAll=rowsAll;
 Object.keys(W).forEach(function(w){var e=0,a=0,c=0,ed=0,dd=0,hd=false;rowsAll.forEach(function(r){e+=r[w].exp;a+=r[w].act;c+=r[w].cn;dd+=r[w].dcn;if(r[w].expD!=null){ed+=r[w].expD;hd=true}});M.win[w]={exp:e,act:a,cn:c,gap:a-e,pct:e>=0.5?100*(a-e)/e:null,dc:dd,expD:hd?ed:null}});
 /* undated sales (sales with no payment date) */
 M.undSales=0;dk.forEach(function(k){AL(DC[k]).forEach(function(l){if(l.conv&&!l.pd)M.undSales+=l.conv})});
 /* active days + weekdays seen in the month so far, projection */
 var days={},dows={};dk.forEach(function(k){(DC[k].dailyc||[]).forEach(function(x){if(x.n>0){days[x.d]=1;dows[eDow(x.d)]=1}})});
 var dm=Object.keys(days).filter(function(d){return d>=M.ms&&d<=td});M.activeDays=dm.length;
 var rem=0,cur=eAdd(td,1),me=td.slice(0,7);while(cur.slice(0,7)===me){if(dows[eDow(cur)])rem++;cur=eAdd(cur,1)}M.remDays=rem;
 M.proj=M.activeDays?M.win.month.act+(M.win.month.act/M.activeDays)*rem:null;
 M.firstDay=Object.keys(days).sort()[0]||null;
 /* day pattern: sales by weekday per counsellor (dated centres) */
 var dc={},dcount={};Object.keys(days).forEach(function(d){dcount[eDow(d)]=(dcount[eDow(d)]||0)+1});M.dcount=dcount;
 var pat={};dk.forEach(function(k){AL(DC[k]).forEach(function(l){if(l.conv&&l.pd&&(!EST.mon||l.pd.slice(0,7)===EST.mon)){var key=l.rm;var p=pat[key]=pat[key]||{rm:key,ce:k,n:[0,0,0,0,0,0,0],ids:[[],[],[],[],[],[],[]],tot:0};var d=eDow(l.pd);p.n[d]+=l.conv;p.ids[d].push(l.id);p.tot+=l.conv}})});
 M.pat=Object.keys(pat).map(function(k){return pat[k]}).sort(function(a,b){return b.tot-a.tot});
 M.patTot=M.pat.reduce(function(a,p){return a+p.tot},0);
 /* hours */
 var hn=0,hc=0;(D.hours||[]).forEach(function(h){hn+=h.n;hc+=h.conn});M.hNorm=hn?hc/hn:null;
 /* centre-level diagnosis (all keys, own centre vs all-centre normal) */
 M.ceDiag=[];
 if(M.keys.length>1){M.keys.forEach(function(k){var c=DC[k];if(!c||!c.leads||!c.leads.length)return;var hasA=M.apK.indexOf(k)>=0;var gs=eGroups(c.rms,c.leads,{},hasA);var g={rm:k,leads:0,touched:0,pitched:0,inter:0,sales:0,calls:0,conn:0,ab:0,dn:0,hasC:hasA};Object.keys(gs).forEach(function(r){var x=gs[r];["leads","touched","pitched","inter","sales","calls","conn","ab","dn"].forEach(function(f){g[f]+=x[f]})});
  g.stL=eStages(CH_L,"L",g,M.NL);g.stC=g.hasC?eStages(CH_C,"C",g,M.NC):[];g.all=g.stL.concat(g.stC).filter(function(s){return s.behind>0}).sort(function(a,b){return b.behind-a.behind});g.top=g.all[0]||null;M.ceDiag.push(g)})}
 /* biggest gap */
 var best=null;M.list.forEach(function(g){if(g.top&&(!best||g.top.behind>best.top.behind))best=g});M.best=best;
 return M}
function eWinName(w){return {today:"Today",week:"This week",month:"This month so far"}[w]}
function eTbl(head,rows){return '<div class="mtw"><table data-nogt class="'+(head.length<=5?"narrow":head.length<=8?"mid":"wide")+'"><thead><tr>'+head.map(function(h,i){return '<th class="'+(i===0?"l":"")+'">'+h+'</th>'}).join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'}
function eGapCell(g,e){if(e<0.05&&!g)return '<span class="mmu">-</span>';var pcs=e>=0.5?" ("+(g>=0?"+":"\u2212")+Math.abs(Math.round(100*g/e))+"%)":"";if(Math.abs(g)<0.05)pcs="";return '<b class="'+(g<-0.05?"mbd":g>0.05?"mgd":"")+'">'+eSg(g)+pcs+'</b>'}
function eTargets(){if(!fun||!funReady||!funReady())return null;try{var want={};needCentres().forEach(function(c){want[nm(c)]=1});var T={tgt:{},pros:{},any:false};
 needCentres().forEach(function(c){var pp=fun.pros[nm(c)];((pp&&pp.pros)||[]).forEach(function(r){var k=nm(r[1]);if(r[4]){T.tgt[k]=(T.tgt[k]||0)+r[4];T.any=true}T.pros[k]=(T.pros[k]||0)+r[2]})});return T}catch(e){return null}}
function eOpen(l){return !l.conv&&l.st!=="NOT INTERESTED"&&l.sub!=="INVALID"&&l.sub!=="DND"}
function eReason(l){var id=0;try{id=idle(l)}catch(e){}
 if(l.st==="NOT INTERESTED"||l.sub==="INVALID"||l.sub==="DND")return ["Prospect quality","Prospect said no or is not reachable. Check the source and tighten who gets a DC booked."];
 if(l.sub==="NOT PITCHED")return ["Pitch","DC happened but the pitch was never logged. Pitch on the next call and log it."];
 if((l.st==="INTERESTED"||l.st==="ONBOARDING")&&id>=2)return ["Follow-up","Interested but not touched for "+id+" days. Call today and send the payment link."];
 if(l.st==="INTERESTED"||l.st==="ONBOARDING")return ["Timing","Still warm (touched in the last day or two). Ask for a payment date and call on that day."];
 if((l.calls||0)<=1)return ["Follow-up","Only "+(l.calls||0)+" call(s) in total on this lead. Call again and ask for the payment."];
 return ["Other","Reason is not clear from the data. Open the lead and check the notes."]}
function eExtra(M){var X={};var ak=M.apK,L=[];ak.forEach(function(k){L=L.concat(DC[k].leads)});X.L=L;
 X.n=L.length;X.called=L.filter(function(l){return l.cn>0}).length;X.dc=L.filter(function(l){return l.dn}).length;X.sales=L.reduce(function(a,l){return a+(l.conv||0)},0);
 X.noDC=L.filter(function(l){return l.cn>0&&!l.dn&&!l.conv});X.dcNoSale=L.filter(function(l){return l.dn&&!l.conv});X.never=L.filter(function(l){return l.st==="NEW LEAD"&&!l.touched&&!l.cn&&!l.conv});
 var st=[["Leads",X.n],["Called (connected at least once)",X.called],["DC done",X.dc],["Sales",X.sales]];X.st=st.map(function(a,i){var prev=i?st[i-1][1]:null;return {n:a[0],c:a[1],conv:prev?a[1]/prev:null,drop:prev?1-a[1]/prev:null}});
 X.leak=X.st.slice(1).sort(function(a,b){return b.drop-a.drop})[0];
 /* pending -> projected */
 var rC=X.called?X.sales/X.called:0,rD=X.dc?X.sales/X.dc:0,rL=X.n?X.sales/X.n:0;
 X.pU=L.filter(function(l){return eOpen(l)&&!l.cn&&!l.dn}).length;X.pC=L.filter(function(l){return eOpen(l)&&l.cn>0&&!l.dn}).length;X.pD=L.filter(function(l){return eOpen(l)&&l.dn}).length;
 X.proj=X.pU*rL+X.pC*rC+X.pD*rD;X.rates={rL:rL,rC:rC,rD:rD};
 /* source quality */
 var S={};L.forEach(function(l){var o=S[l.src]=S[l.src]||{src:l.src,n:0,dc:0,sales:0};o.n++;if(l.dn)o.dc++;o.sales+=l.conv||0});
 var pr=X.n?X.dc/X.n:0;X.pr=pr;X.src=Object.keys(S).map(function(k){var o=S[k],r=o.n?o.dc/o.n:0,se=o.n?Math.sqrt(pr*(1-pr)/o.n):0;o.r=r;o.q=o.n<MINN?"thin":(r-pr>se?"good":(pr-r>se?"weak":"normal"));return o}).sort(function(a,b){return b.n-a.n});
 var P={};L.forEach(function(l){var o=P[l.rm]=P[l.rm]||{rm:l.rm,n:0,dc:0,sales:0,nt:0};o.n++;if(l.dn)o.dc++;o.sales+=l.conv||0;if(l.st==="NEW LEAD"&&!l.touched&&!l.cn)o.nt++});
 X.ppl=Object.keys(P).map(function(k){var o=P[k],r=o.n?o.dc/o.n:0,se=o.n?Math.sqrt(pr*(1-pr)/o.n):0;o.r=r;o.q=o.n<MINN?"thin":(r-pr>se?"good":(pr-r>se?"weak":"normal"));return o}).filter(function(o){return o.rm!=="Unassinged"}).sort(function(a,b){return b.n-a.n});
 /* reasons for DC but no sale */
 var RC={};X.cases=X.dcNoSale.map(function(l){var r=eReason(l);RC[r[0]]=(RC[r[0]]||0)+1;return {l:l,why:r[0],act:r[1]}});X.RC=RC;
 /* person trend + best/weak */
 X.trend={};var mid=M.firstDay?eAdd(M.firstDay,Math.floor((new Date(M.td)-new Date(M.firstDay))/864e5/2)):null;X.mid=mid;
 M.dated.forEach(function(k){AL(DC[k]).forEach(function(l){if(l.conv&&l.pd&&mid&&(!EST.mon||l.pd.slice(0,7)===EST.mon)){var t=X.trend[l.rm]=X.trend[l.rm]||[0,0];if(l.pd<=mid)t[0]+=l.conv;else t[1]+=l.conv}})});
 return X}
function eRat(x){return x.e>=0.5?x.a/x.e:2}
function ePc(x){var p=x.e>=0.5?100*x.a/x.e:null;
 if(p==null)return '<td class="epc"><b class="epd">-</b><span class="eps">'+(x.a>0?x.a+' got, only '+eF1(x.e)+' expected':'too small to judge yet')+'</span></td>';
 var cls=p>=100?"g":p>=80?"y":"r";
 return '<td class="epc"><b class="epv '+cls+'">'+Math.round(p)+'%</b><span class="eps">'+x.a+' of '+eF1(x.e)+'</span></td>'}
function eWinGroup(M,keyf,label,fl){var G={};M.rowsAll.forEach(function(r){var k=keyf(r);var g=G[k]=G[k]||{k:k,m:{e:0,a:0},w:{e:0,a:0},t:{e:0,a:0}};g.m.e+=r.month.exp;g.m.a+=r.month.act;g.w.e+=r.week.exp;g.w.a+=r.week.act;g.t.e+=r.today.exp;g.t.a+=r.today.act});
 var rows=Object.keys(G).map(function(k){return G[k]}).filter(function(g){return !fl||g.m.e>=0.1||g.m.a>0}).sort(function(a,b){return eRat(a.m)-eRat(b.m)});
 var head='<thead><tr><th class="l">'+label+'</th><th>This month</th><th>This week</th><th>Today</th></tr></thead>';
 return '<div class="mtw"><table data-nogt class="ept">'+head+'<tbody>'+rows.map(function(g){return '<tr><td class="l"><b>'+esc(g.k)+'</b></td>'+ePc(g.m)+ePc(g.w)+ePc(g.t)+'</tr>'}).join("")+'</tbody></table></div>'}
function eRepLabel(M){if(!M||!M.dated||!M.dated.length)return ceLabel();
 if(st.ce!=="All"||M.dated.length>=M.keys.length)return ceLabel();
 return M.dated.join(", ")+" (report files)"}
function eModelFor(k){var old=st.ce;st.ce=k;var M=null;try{M=eModel()}catch(e){M=null}st.ce=old;return M}
function eCeNums(M,X){
 var mon=EST.mon,out=[],all=(LED.data?ledRows():[]),N=dcNorm(),raw=N.raw||{},dcM=raw[mon]||{};
 var hms=Object.keys(raw).filter(function(m){return m<mon}).sort().slice(-3),shM=function(m){return String(eMonName(m)||"").slice(0,3)},hLbl=hms.length?(shM(hms[0])+(hms.length>1?"-"+shM(hms[hms.length-1]):"")):"";
 M.keys.forEach(function(k){
  var dated=(M.dated||[]).indexOf(k)>=0,dc=dcM[k]||0,sl=0;
  all.forEach(function(r){if(r.m===mon&&r.ce===k)sl++});
  var hd=0,hs=0;hms.forEach(function(m){hd+=((raw[m]||{})[k]||0);hs+=all.filter(function(r){return r.m===m&&r.ce===k}).length});
  var exp=(hd>0&&dc>0)?dc*(hs/hd):null,note=(exp!=null&&hLbl)?" (own "+hLbl+" rate)":"";
  var rf=null;
  if(dated){var e2=0,g2=0;M.rowsAll.forEach(function(r){if(r.ce===k){e2+=r.month.exp;g2+=r.month.act}});if(e2>=0.5)rf={exp:e2,got:g2}}
  var hdAvg=hms.length?hd/hms.length:0,lowDc=(hdAvg>0&&dc<0.6*hdAvg);
  var _dcn=0;if(M.rowsAll)M.rowsAll.forEach(function(r){if(r.ce===k)_dcn+=(r.month&&r.month.dcn)||0});
  out.push({ce:k,dc:dc,sl:sl,exp:exp==null?0:exp,got:sl,noHist:exp==null,src:"Sales Report sheet + DC sheet",note:note,dated:dated,rf:rf,lowDc:lowDc,hdAvg:hdAvg,dcn:_dcn,snRate:(hd>0?hs/hd:null),snBase:hd,snSales:hs,hLbl:hLbl})});
 out.sort(function(a,b){return (a.exp>=0.5?a.got/a.exp:2)-(b.exp>=0.5?b.got/b.exp:2)});
 return out}
function eFixExp(M){
 if(!M||!M.rowsAll||!M.W)return M;
 if(typeof LED==="undefined"||!LED.dc||!LED.data)return M;
 var N=dcNorm(),raw=N.raw||{},hms=["2026-09","2026-10","2026-11"],all=ledRows(),mon=EST.mon||"";
 var dcM=raw[mon]||{},totExp=0,totDc=0,totRate=0,cnt=0;
 M.snRate=M.snRate||{};
 M.keys.forEach(function(k){
  var hd=0;hms.forEach(function(m){hd+=((raw[m]||{})[k]||0)});
  var hs=all.filter(function(r){return r.ce===k&&hms.indexOf(r.m)>=0}).length;
  var rate=hd>0?hs/hd:null;M.snRate[k]={rate:rate,base:hd,sales:hs};
  if(rate!=null){var _dn=0;M.rowsAll.forEach(function(r){if(r.ce===k)_dn+=(r.month&&r.month.dcn)||0});totExp+=_dn*rate;totDc+=_dn;totRate+=rate;cnt++}
 });
 if(cnt&&totExp>0){
  var act=all.filter(function(r){return r.m===mon}).length;
  M.win.month={exp:totExp,act:act,cn:M.win.month?M.win.month.cn:0,gap:act-totExp,pct:100*(act-totExp)/totExp,dc:totDc,expD:null};
  M.snTot={exp:totExp,act:act,dc:totDc,rate:totRate/cnt,base:totDc};
 }
 return M}
function eJudge(o){
 var sep=(o.exp>=0.5)?Math.round(100*o.got/o.exp):null;
 if(o.snRate!=null&&o.dcn>0){var _sh=o.dcn*o.snRate,_gt=o.sl,_q=(_sh>=0.5)?Math.round(100*_gt/_sh):null;
  if(o.dcn<60)return {pc:null,cls:"d",lab:"SAMPLE TOO SMALL",small:'too few appointments this month ('+o.dcn+') to judge. The arithmetic would read '+_gt+' sales paid against '+eF1(_sh)+' expected ('+o.dcn+' appointments \u00d7 '+(100*o.snRate).toFixed(1)+' in 100 paying, '+(o.hLbl||'Sep-Nov')+' rate), but a base this small swings on one sale.',
   sec:'Appointments from this month\u2019s report files ('+o.dcn+'); sales from the Sales Report ('+o.sl+' paid). Shown for completeness, not as a verdict.'};
  return {pc:_q,cls:eClsOf(_q),
   small:_gt+' sales paid against '+eF1(_sh)+' expected = '+o.dcn+' appointments \u00d7 '+(100*o.snRate).toFixed(1)+' in 100 paying ('+(o.hLbl||'Sep-Nov')+' rate, from '+fn0(o.snBase)+' appointments)',
   sec:'Appointments counted from this month\u2019s report files ('+o.dcn+'); sales from the Sales Report ('+o.sl+' paid). '+(o.dcn<100?'Thin sample: only '+o.dcn+' appointments this month, so read the percent as direction.':'')+(o.lowDc?' The DC sheet is filled light this month ('+o.dc+' rows), which is why appointments are taken from the report files.':''),
   floor:o.lowDc===true}}
 if(sep!=null){return {pc:sep,cls:eClsOf(sep),small:o.got+' of '+eF1(o.exp)+' sales (own Sep-Nov rate)',sec:''}}
 return {pc:null,cls:"d",small:(o.sl+' sales this month; no 3-month history yet'),sec:''}}
function ePcOf(o){return o.exp>=0.5?Math.round(100*o.got/o.exp):null}
function eClsOf(pc){return pc==null?"d":pc>=100?"g":pc>=80?"y":"r"}
function eCePct(M,X){
 if(!LED.data&&!LED.dc)return '<div class="mnote">The DC sheet and the Sales Report sheet are still loading, so the centre comparison fills in in a moment.</div>';
 var objs=eCeNums(M,X),rows=objs.map(function(o){var _j=eJudge(o),pc=_j.pc,cls=_j.cls;
  var _em={g:"✅",y:"⚠️",r:"🔴",d:"⏳"}[cls]||"";
  var big=pc==null?'<b class="epd">'+_em+' -</b>':'<b class="epv '+cls+'">'+_em+' '+pc+'%</b>';
  var small=_j.small+(_j.sec?' \u00b7 '+_j.sec:'');
  return '<div class="ecer" data-ce="'+esc(o.ce)+'"><div class="ecel"><b>'+esc(o.ce)+'</b><span class="eps">'+esc(o.src)+'</span><span class="eps">'+(o.dc?(o.dc+' appointments, '+Math.round(100*o.sl/o.dc)+' in 100 paid'):'<span class="hubsk w50"></span>')+'</span></div><div class="ecer2">'+big+'<span class="eps">'+esc(small)+'</span></div></div>'});
 var _sd=0;objs.forEach(function(o){if(o.dated&&M.rowsAll){var _q=0;M.rowsAll.forEach(function(r){if(r.ce===o.ce)_q+=(r.month&&r.month.dcn)||0});if(_q>0){_sd+=_q;return}}_sd+=(o.dc||0)});
 var _tot=(X&&X.st&&X.st.length>2)?X.st[2].c:null;
 var _un=(_tot!=null)?(_tot-_sd):0;
 if(_un>0)rows.push('<div class="ecer" style="opacity:.92"><div class="ecel"><b>Unassigned</b><span class="eps">no centre or agent bucket</span><span class="eps">'+_un+' appointments done, 0 sales</span></div><div class="ecer2"><b class="epd">⏳ -</b><span class="eps">not judged: no centre to compare against</span></div></div>');
 return '<div class="ecet">'+rows.join("")+'</div>'+( _un>0?'<div class="mnote">'+_sd+' + '+_un+' = '+_tot+' appointments: the '+_un+' are appointments whose lead has no centre or agent bucket, so they sit in no centre row. They are counted in the funnel total above.</div>':'')}
function ceAllNormals(){try{var ks=ceNames().map(function(n){return dcKey(n)}).filter(function(x){return x&&DC[x]});var allL=ks.reduce(function(a,x){return a.concat(DC[x].leads||[])},[]),allR=ks.reduce(function(a,x){return a.concat(DC[x].rms||[])},[]);var ak=ks.filter(function(x){var c2=DC[x];return c2&&c2.leads&&c2.leads.some(function(l){return l.ab})});var gA=eGroups(ak.reduce(function(a,x){return a.concat(DC[x].rms||[])},[]),ak.reduce(function(a,x){return a.concat(DC[x].leads||[])},[]),{},true);var lead=eGroups(allR,allL,D.csm||{},false),list=Object.keys(lead).map(function(x){return lead[x]}).filter(function(g){return g.leads>0});return {NL:eChain(CH_L,0,list),NC:eChain(CH_C,0,Object.keys(gA).map(function(x){return gA[x]}))}}catch(e){return null}}
function eCeGap(M,k){
 try{if(typeof st!=="undefined"&&st.ce!=="All"){var _nn=window.__ceNorm||(window.__ceNorm=ceAllNormals());if(_nn){M=Object.assign({},M,{NL:_nn.NL,NC:_nn.NC})}}}catch(e){}
 var c=DC[k];if(!c||!c.leads||!c.leads.length)return null;
 var hasA=(M.apK||[]).indexOf(k)>=0,gs=eGroups(c.rms||[],c.leads||[],{},hasA);
 var g={leads:0,touched:0,pitched:0,inter:0,sales:0,calls:0,conn:0,ab:0,dn:0,hasC:hasA};
 Object.keys(gs).forEach(function(r){var x=gs[r];["leads","touched","pitched","inter","sales","calls","conn","ab","dn"].forEach(function(f){g[f]+=x[f]})});
 g.stL=eStages(CH_L,"L",g,M.NL);g.stC=hasA?eStages(CH_C,"C",g,M.NC):[];
 var all=g.stL.concat(g.stC).filter(function(st2){return st2.behind>0}).sort(function(a,b){return b.behind-a.behind});
 g.top=all[0]||null;return g}
function eCeCard(M,o,X){
 var c=DC[o.ce]||{},leads=(c.leads||[]).length,rms=(c.rms||[]).length,dc=o.dc,sl=o.sl;
 if(o.dated&&M.rowsAll){var _d2=0,_s2=0;M.rowsAll.forEach(function(r){if(r.ce===o.ce){_d2+=(r.month&&r.month.dcn)||0;_s2+=(r.month&&r.month.act)||0}});if(_d2>0){dc=_d2;sl=_s2}}
 var _j=eJudge(o),pc=_j.pc,cls=_j.cls,vt={g:"✅ ON TRACK",y:"⚠️ SLIGHTLY BEHIND",r:"🔴 BEHIND",d:"⏳ TOO EARLY TO JUDGE"}[cls];if(_j.lab)vt={g:"✅ ",y:"⚠️ ",r:"🔴 ",d:"⏳ "}[cls]+_j.lab;
 var big=pc==null?'<b class="epd">-</b>':'<b class="epv '+cls+'">'+pc+'%</b>';
 var small=_j.small+(_j.sec?' \u00b7 '+_j.sec:'');
 var h='<div class="mcec"><div class="mceh"><b>'+esc(o.ce)+'</b><span class="mcv mcv'+cls.toUpperCase()+'">'+vt+'</span></div>'
  +'<div class="mcep">'+big+'<span class="eps">'+esc(small)+'</span></div>'
  +'<div class="mcen">'+fn0(leads)+' leads \u00b7 '+dc+' appointments \u00b7 '+sl+' sales'+(dc?' \u00b7 '+Math.round(100*sl/dc)+' in 100 paid':'')+'</div>'
  +'<div class="mces">Appointments from two sources: '+(o.dcn||0)+' in this month\u2019s report files, '+o.dc+' in the DC sheet. Sales: '+(o.rf?o.rf.got:sl)+' from the report files, '+o.sl+' from the Sales Report sheet.</div>'
  +'<div class="mces">'+esc(o.src)+'</div>';
 var g=eCeGap(M,o.ce);
 if(g&&g.top){h+='<div class="mceg"><b>Biggest stage gap:</b> '+esc(PLN[g.top.k])+'. '+Math.round(100*g.top.own)+' in 100 move on, your team normal is '+Math.round(100*g.top.norm)+' (about '+eF1(g.top.behind)+' sales short).</div>'
   +'<div class="mceg"><b>Do today:</b> '+esc(ACT[g.top.k])+'</div>'}
 else h+='<div class="mceg">No stage in this centre is clearly below your own normal with the data loaded.</div>';
  if(false)h+='';
 if(o.rf)h+='<div class="mces">Report files (calls-based, more precise): '+o.rf.got+' of '+eF1(o.rf.exp)+' sales = '+Math.round(100*o.rf.got/o.rf.exp)+'%.</div>';
 if(rms)h+='<div class="mces">'+rms+' counsellors on the roster.</div>';
 h+='<button class="mbtn mceb" data-ce="'+esc(o.ce)+'">Open '+esc(o.ce)+' in detail</button></div>';
 return h}
function eCeCards(M,X){
 var nums=eCeNums(M,X);
 var h='<!--ET2--><div class="esec"><i>🏢</i> Centre by centre <small>every centre, its own numbers</small></div><div class="esub">The overview first, then one card per centre: its own percent, its own verdict and its biggest gap. Tap a card to open that centre on its own.</div>';
 h+='<div class="mbx"><div class="gh">📍 All centres this month <small>(percent = sales got as a share of what should have come)</small></div>';
 if(LED.data||LED.dc)h+=eCePct(M,X);else h+='<div class="mnote">The DC sheet and the Sales Report sheet are still loading.</div>';
 h+='<div class="mnote"><div class="mnote">One method for all centres: appointments are the DC done column of the DC sheet for this month, the rate of paying comes from your own Sep-Nov history (Sales Report sales \u00f7 DC sheet appointments for those three months), and sales come from the Sales Report as paid. Expected = appointments \u00d7 rate. Where a centre has fewer than 60 appointments this month, the percent is a direction, not a verdict. The Unassigned row keeps the 13 appointments that have no centre or agent bucket visible.</div></div>';
 h+='</div>';nums.forEach(function(o){h+=eCeCard(M,o,X)});
 return h}
function eNameOf(n){return n==="Unassinged"?"Unassigned (no counsellor)":n}
var PLN={L0:"Leads are not being called",L1:"Reached customers are not being pitched",L2:"Pitches are not creating interest",L3:"Interested customers are not paying",C0:"Calls are not getting picked up",C1:"Picked-up calls are not turning into appointments",C2:"Booked appointments are not happening",C3:"Appointments are done but customers do not pay"};
var WHY={"Prospect quality":["Weak lead","The customer said no or cannot be reached. Check the source before booking an appointment."],"Pitch":["Pitch not done","The appointment happened but no pitch is logged. Pitch on the next call."],"Follow-up":["Not followed up","Little or no calling after the appointment. Call again and ask for the payment."],"Timing":["Still warm","Interested and recently touched. Ask for a payment date and call on it."],"Other":["Reason not in the data","Open the lead and read the notes."]};
function eGlCss(){if(EST.gcss)return;EST.gcss=1;var x=document.createElement("style");x.textContent=
 '#mcc .gv{padding:20px 22px;border-radius:18px;border:1px solid var(--line);border-left:10px solid var(--c);background:linear-gradient(90deg,color-mix(in srgb,var(--c) 12%,var(--card)),var(--card));margin:0 0 14px}#mcc .gv .gst{display:inline-block;padding:4px 12px;border-radius:99px;background:var(--c);color:#fff;font-weight:800;font-size:.78rem;letter-spacing:.06em}#mcc .gv h2{margin:10px 0 6px;font-size:1.55rem;line-height:1.25;color:var(--ink)}#mcc .gv p{margin:6px 0;font-size:1rem;line-height:1.5;color:var(--ink)}#mcc .gv p b{color:var(--ink)}#mcc .gv small{display:block;margin-top:8px;color:var(--mute);font-size:.76rem}'
 +'#mcc .g3{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin-bottom:14px}#mcc .gc{padding:14px 16px;border-radius:16px;border:1px solid var(--line);background:var(--card);cursor:pointer;min-width:0}#mcc .gc:hover{border-color:var(--p1)}#mcc .gc .egt{font-size:.78rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--mute)}#mcc .gb{position:relative;height:22px;border-radius:99px;background:color-mix(in srgb,var(--mute) 20%,transparent);margin:12px 0 10px}#mcc .gf{display:block;height:100%;border-radius:99px;background:var(--c)}#mcc .gm{position:absolute;top:-5px;bottom:-5px;width:4px;border-radius:3px;background:var(--ink)}#mcc .gn{font-size:.9rem;color:var(--mute)}#mcc .gn b{font-size:1.9rem;color:var(--ink);margin-right:4px}#mcc .gs{margin-top:4px;font-weight:800;font-size:.9rem;color:var(--c)}'
 +'#mcc .gh{font-size:1.05rem;font-weight:800;margin:4px 0 10px;color:var(--ink)}#mcc .gh small{font-weight:500;color:var(--mute);font-size:.78rem}'
 +'#mcc .gfn{display:flex;align-items:center;gap:10px;margin:7px 0;cursor:pointer}#mcc .gfn .l{width:210px;flex:none;font-size:.84rem;font-weight:700;color:var(--ink)}#mcc .gfn .bar{flex:1;height:26px;border-radius:8px;background:color-mix(in srgb,var(--mute) 15%,transparent);overflow:hidden}#mcc .gfn .bar i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,var(--p2),var(--p7))}#mcc .gfn.leak .bar i{background:var(--p6)}#mcc .gfn .n{width:150px;flex:none;text-align:right;font-size:.8rem;color:var(--mute)}#mcc .gfn .n b{font-size:1.1rem;color:var(--ink)}'
 +'#mcc .gcall{margin-top:10px;padding:10px 14px;border-radius:12px;border-left:5px solid var(--p6);background:color-mix(in srgb,var(--p6) 10%,transparent);font-size:.9rem;color:var(--ink)}'
 +'#mcc .gp{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;margin-bottom:8px;border:1px solid var(--line);background:var(--card);cursor:pointer}#mcc .gp:hover{border-color:var(--p1)}#mcc .gp .no{width:26px;height:26px;border-radius:50%;background:var(--c);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;font-size:.8rem}#mcc .gp b{color:var(--ink)}#mcc .gp span{display:block;font-size:.78rem;color:var(--mute)}'
 +'#mcc .gt4{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}#mcc .gw{padding:14px;border-radius:16px;border:1px solid var(--line);border-top:5px solid var(--c);background:var(--card);cursor:pointer}#mcc .gw:hover{border-color:var(--p1)}#mcc .gw .big{font-size:2.1rem;font-weight:800;color:var(--ink);line-height:1.1}#mcc .gw .t{font-weight:800;margin-top:2px;color:var(--ink)}#mcc .gw .a{font-size:.78rem;color:var(--mute);margin-top:6px;line-height:1.4}'
 +'#mcc .gwk{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)}#mcc .gwk .nm{width:170px;flex:none;font-weight:700;font-size:.84rem;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mcc .gwk .cells{display:flex;gap:4px;flex:1}#mcc .gwk .cell{flex:1;max-width:60px;height:32px;border-radius:7px;background:color-mix(in srgb,var(--mute) 14%,transparent);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.78rem;color:var(--ink)}#mcc .gwk .cell.on{background:var(--p4);color:#fff;cursor:pointer}#mcc .gwk .bd{width:120px;flex:none;text-align:right;font-size:.78rem;font-weight:800;color:var(--p4)}#mcc .gwk.hd .cell{background:none;height:auto;font-size:.7rem;color:var(--mute);font-weight:700}'
 +'#mcc details.edet{margin-top:14px}#mcc details.edet>summary{cursor:pointer;list-style:none;padding:14px 18px;border-radius:14px;border:1px solid var(--line);background:var(--card);font-weight:800;color:var(--ink);font-size:1rem}#mcc details.edet>summary::-webkit-details-marker{display:none}#mcc details.edet[open]>summary{margin-bottom:14px;border-color:var(--p1)}#mcc details.edet>summary small{font-weight:500;color:var(--mute);margin-left:8px;font-size:.78rem}';
 x.textContent+='@media(max-width:560px){#mcc .esec{flex-wrap:wrap;gap:6px;font-size:.72rem;letter-spacing:.05em}#mcc .esec small{margin-left:0;flex:1 0 100%;font-size:.7rem}}@media(max-width:560px){#mcc .gfn{flex-wrap:wrap;gap:4px 8px}#mcc .gfn .l{width:100%;font-size:.82rem}#mcc .gfn .bar{flex:1 1 55%;height:22px}#mcc .gfn .n{width:auto;flex:0 0 auto;text-align:left;font-size:.74rem}}#mcc .ecet{display:flex;flex-direction:column;gap:2px}#mcc .ecer{display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--line);cursor:pointer;min-width:0}#mcc .ecer:last-child{border-bottom:0}#mcc .ecel{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}#mcc .ecel b{font-size:.9rem;color:var(--ink)}#mcc .ecer2{flex:0 0 auto;text-align:right;max-width:52%}@media(max-width:560px){#mcc .ecer{gap:8px}#mcc .ecel b{font-size:.86rem}#mcc .ecer2{max-width:50%}}#mcc .mcec{margin:0 0 12px;padding:14px 16px;border-radius:16px;border:1px solid var(--line);background:var(--card)}#mcc .mceh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}#mcc .mceh b{font-size:1.05rem;color:var(--ink)}#mcc .mcv{display:inline-block;flex:0 0 auto;white-space:nowrap;font-size:.62rem;font-weight:800;letter-spacing:.07em;padding:3px 9px;border-radius:99px;color:#fff}#mcc .mcvG{background:var(--p4)}#mcc .mcvY{background:var(--p3)}#mcc .mcvR{background:var(--p6)}#mcc .mcvD{background:var(--mute)}#mcc .mcep{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:2px 0 6px}#mcc .mcep .epv,#mcc .mcep .epd{font-size:1.7rem}#mcc .mcep .eps{font-size:.74rem}#mcc .mcen{font-size:.8rem;font-weight:700;color:var(--ink);line-height:1.45}#mcc .mces{font-size:.68rem;color:var(--mute);margin-top:2px}#mcc .mceg{font-size:.8rem;color:var(--ink);line-height:1.45;margin-top:6px}#mcc .mceg b{font-weight:800}#mcc .mceb{margin-top:10px;font-size:.78rem;padding:7px 14px}@media(max-width:560px){#mcc .mcep .epv,#mcc .mcep .epd{font-size:1.5rem}#mcc .mcec{padding:12px 13px}}#mcc table.ept{table-layout:auto}#mcc .epc{text-align:center;padding:8px 8px;vertical-align:middle}#mcc .epv{display:block;font-size:1.3rem;font-weight:800;line-height:1.15}#mcc .epv.g{color:var(--p4)}#mcc .epv.y{color:var(--p3)}#mcc .epv.r{color:var(--p6)}#mcc .epd{display:block;font-size:1.2rem;font-weight:800;color:var(--mute);line-height:1.15}#mcc .eps{display:block;font-size:.66rem;color:var(--mute);margin-top:3px;line-height:1.3}@media(max-width:560px){#mcc .epv{font-size:1.15rem}#mcc .eps{font-size:.62rem}}';
 x.textContent+='#mcc .gtstrip{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}#mcc .tb{position:relative;width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.74rem;color:var(--ink);background:color-mix(in srgb,var(--mute) 14%,transparent);cursor:pointer}#mcc .tb i{position:absolute;top:-6px;right:-4px;font-style:normal;font-size:.62rem;background:var(--p4);color:#fff;border-radius:99px;padding:0 4px;min-width:12px;text-align:center}#mcc .tb.g{background:color-mix(in srgb,var(--p4) 70%,transparent)}#mcc .tb.a{background:color-mix(in srgb,var(--p3) 70%,transparent)}#mcc .tb.w{background:color-mix(in srgb,var(--p6) 62%,transparent)}#mcc .tb.x{color:var(--mute)}'
 +'#mcc .gday{overflow:auto;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:6px}#mcc .gday table{border-collapse:separate;border-spacing:3px;width:100%}#mcc .gday th{font-size:.62rem;line-height:1.15;color:var(--mute);font-weight:700;padding:2px;text-align:center}#mcc .gday th.nm{text-align:left;font-size:.74rem;position:sticky;left:0;background:var(--card);z-index:2;min-width:130px}#mcc .gday td.nm{position:sticky;left:0;background:var(--card);text-align:left;font-weight:700;font-size:.78rem;color:var(--ink);padding:2px 8px;z-index:2;white-space:nowrap;max-width:170px;overflow:hidden;text-overflow:ellipsis}#mcc .gday td.tot{text-align:center;font-weight:800;color:var(--ink);font-size:.82rem}#mcc .gday .cl{display:block;width:22px;height:22px;border-radius:6px;text-align:center;line-height:22px;font-size:.66rem;font-weight:800;color:var(--ink);background:color-mix(in srgb,var(--mute) 12%,transparent);cursor:pointer;margin:0 auto}#mcc .gday .cl.g{background:color-mix(in srgb,var(--p4) 78%,transparent)}#mcc .gday .cl.a{background:color-mix(in srgb,var(--p3) 70%,transparent)}#mcc .gday .cl.w{background:color-mix(in srgb,var(--p6) 62%,transparent)}#mcc .gday .cl.x{color:var(--mute);background:color-mix(in srgb,var(--mute) 8%,transparent)}'
 +'#mcc .gtxt{font-size:.82rem;line-height:1.5}#mcc .gline{padding:5px 0;border-bottom:1px dashed var(--line);color:var(--ink)}#mcc .gline .ok{color:var(--p4)}#mcc .gline .bad{color:var(--p6)}#mcc .gline .mut{color:var(--mute)}'
 +'#mcc .gday td{padding:0}#mcc .gday td.nm{padding:1px 8px;font-size:.74rem}#mcc .gday .cl{width:20px;height:20px;line-height:20px;font-size:.62rem}';
 document.head.appendChild(x)}
function eNum(x){return Math.abs(x-Math.round(x))<0.05?String(Math.round(x)):eF1(x)}
function ePlain(g){var s=g.top;if(!s)return "";var pct=Math.round(100*s.own),nm2=Math.round(100*s.norm);
 if(s.k==="C3")return "only "+pct+" of every 100 appointments turn into a payment (team normal: "+nm2+")";
 if(s.k==="C2")return "only "+pct+" of every 100 booked appointments actually happen (team normal: "+nm2+")";
 return PLN[s.k]+" ("+pct+" in 100 move on, team normal "+nm2+")"}
function eGlance(M,X,T){eGlCss();var h="",b=M.best,mo=M.win.month,dated=M.dated.length>0;
 var cls="n",lab="NOT ENOUGH DAY-BY-DAY DATA",col="var(--mute)",head="";
 if(dated){var gap=mo.gap,mrg=mo.act-mo.exp,tight=(Math.abs(mrg)<1.5);if(gap>=-0.05){cls="g";lab=tight?"JUST ABOUT ON TRACK":"ON TRACK";col=tight?"var(--p3)":"var(--p4)"}else if(gap>-1||(mo.exp>0&&-gap/mo.exp<=0.25)){cls="y";lab="SLIGHTLY BEHIND";col="var(--p3)"}else{cls="r";lab="BEHIND";col="var(--p6)"}
  lab=(cls==="g"?"✅ ":cls==="y"?"⚠️ ":cls==="r"?"🔴 ":"⏳ ")+lab;
  head=cls==="g"?(tight?("This month you are just about on track - "+eNum(mo.act)+" sales against an expected "+eNum(mo.exp)+". One sale either way moves this verdict."):("This month you are on track - "+eNum(mo.act)+" sales against an expected "+eNum(mo.exp)+".")):("This month you are behind by "+eF1(-gap)+" sale"+(Math.abs(gap)>=1.05?"s":"")+".")}
 else head="Day-by-day sales are not loaded for this view yet.";
 var l1=dated?'<p>So far this month you got <b>'+mo.act+' sale'+(mo.act===1?"":"s")+'</b> paid. Your own numbers say you should have got about <b>'+eNum(mo.exp)+'</b> from the appointments done'+(cls==="g"?"":", so you are <b>short by "+eF1(-mo.gap)+"</b>")+'.</p>':'<p>The owner needs to drop the latest report files once so we can compare what you should have got with what you actually got.</p>';
 var lFloor=dated?'<p style="margin:6px 0 0;font-size:.86rem;color:var(--mute)">Appointments are counted from your report files, not the DC sheet, because the DC sheet is filled light this month. The rate is your own Sep-Nov history, so it does not use this month\u2019s result to predict itself.</p>':'';
 var l2=b&&b.top?'<p><b>Biggest problem:</b> '+esc(eNameOf(b.rm))+' \u2014 '+esc(ePlain(b))+'. About '+eF1(b.top.behind)+' sales short.</p><p><b>Do this today:</b> '+esc(ACT[b.top.k])+'</p>':'<p><b>Biggest problem:</b> nothing is clearly worse than your own normal.</p>';
var whatIf="";
 if(dated&&mo.cn>0){
  var rateC=mo.act/mo.cn,ap2=(X.st&&X.st.length>2)?X.st[2].c:0,dCalls=0.10*mo.cn*rateC,dConv=0.01*ap2,both=mo.act+dCalls+dConv;
  whatIf='<div class="mbx"><h3>\u2728 What if the team does one thing more</h3><div class="ewi">'
   +'<div class="ewc"><div class="ewl">+10% picked-up calls</div><div class="ewn">+'+eF1(dCalls)+'</div><div class="ewd">at your own rate of '+eF1(rateC*100)+' sales per 100 picked-up calls, this month</div></div>'
   +'<div class="ewc"><div class="ewl">1 more appointment in every 100 ends in a payment</div><div class="ewn">+'+eF1(dConv)+'</div><div class="ewd">from '+fn0(ap2)+' appointments this month</div></div>'
   +'<div class="ewc ewcg"><div class="ewl">Both together</div><div class="ewn">'+eF1(both)+'</div><div class="ewd">sales instead of '+mo.act+' - your own rate on more volume, not a target</div></div>'
   +'</div><div class="mnote">Nothing here is a promise: it is what your own numbers would give if the extra calls and the extra conversion actually happen.</div></div>';
 }
h+='<style>#mcc .esec{display:flex;align-items:center;gap:10px;margin:24px 0 12px;padding:0 0 8px;border-bottom:2px solid var(--line);font-size:.79rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute)}#mcc .esec i{display:inline-flex;align-items:center;justify-content:center;width:auto;height:auto;background:none;color:inherit;font-style:normal;font-size:1.02rem;line-height:1;letter-spacing:0;filter:saturate(1.15)}#mcc .esec small{margin-left:auto;font-weight:600;letter-spacing:0;text-transform:none;font-size:.78rem;color:var(--mute)}#mcc .esrc{margin:0 0 12px;padding:10px 12px;border-left:3px solid var(--p2);background:var(--zb);border-radius:0 8px 8px 0;font-size:.8rem;line-height:1.5;color:var(--ink)}#mcc .esrc b{font-weight:800}#mcc .ehero{margin:0 0 12px;padding:14px 16px;border-radius:12px;border:1px solid var(--line);border-left:5px solid var(--p2)}#mcc .ehk{font-size:.7rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);margin:0 0 6px;min-height:0;height:auto;background:none;padding:0}#mcc .eht{font-size:1.04rem;line-height:1.55;color:var(--ink);margin:0}#mcc .eht b{font-weight:800}#mcc .ehs{margin:6px 0 0;font-size:.78rem;line-height:1.45;color:var(--mute)}#mcc .etb{margin:18px 0 16px;padding:14px 16px;border-radius:12px;border:1px solid var(--line);border-left:5px solid var(--p3)}#mcc .eliner{margin:0 0 16px;padding:10px 14px;border-radius:10px;border:1px solid var(--line);font-size:.88rem;line-height:1.5;color:var(--ink)}#mcc .eliner b{font-weight:800}#mcc .etb ol{margin:0;padding:0;list-style:none;counter-reset:etb}#mcc .etb li{counter-increment:etb;position:relative;padding:0 0 0 34px;margin:0 0 8px;font-size:.88rem;line-height:1.45;min-height:24px}#mcc .etb li:last-child{margin-bottom:0}#mcc .etb li:before{content:counter(etb);position:absolute;left:0;top:1px;width:24px;height:24px;border-radius:50%;background:var(--p1);color:#fff;font-weight:800;font-size:.78rem;display:flex;align-items:center;justify-content:center}#mcc .etb li b{font-weight:800}#mcc .esub{margin:-2px 0 10px;font-size:.84rem;line-height:1.5;color:var(--mute)}</style><div class=\"esec\"><i>📊</i> What the numbers say <small>from your Sales Report sheet and DC sheet, this month</small></div><div class=\"esub\">What should have happened, what did, and where it broke. Expected sales = this month’s appointments (from your report files) × your own Sep-Nov rate of paying. Sales are the ones paid in the Sales Report.</div>'; var _evh; if(dated){var _mx=Math.max(mo.act,mo.exp,1)*1.35;_evh='<div class="evh" style="--c:'+col+'">'+'<div class="evt"><span class="gst">'+lab+'</span><span class="evlab">Sales paid \u00b7 '+esc(eMonName(EST.mon))+' \u00b7 '+esc(ceLabel())+'</span></div>'+'<div class="evrow"><div class="evnum">'+eNum(mo.act)+'<small>sales paid</small></div>'+'<div class="evside"><div class="evlab">Expected from your own rate</div><div class="evnum2">'+eNum(mo.exp)+'</div>'+'<div class="evnote">'+eNum(mo.dc!=null?mo.dc:0)+' appointments in your report files \u00d7 your own Sep-Nov rate of paying</div></div></div>'+'<div class="evm"><i style="--w:'+Math.min(100,100*mo.act/_mx).toFixed(1)+'%"></i><u style="left:'+Math.min(100,100*mo.exp/_mx).toFixed(1)+'%"></u></div>'+'<div class="evmlab"><span>0</span><span><b>'+eNum(mo.act)+'</b> got \u00b7 <b>'+eNum(mo.exp)+'</b> expected</span></div>'+'<div class="evmean">'+esc(head)+'</div><div class="evsup">'+l1+lFloor+l2+'</div>'+((mo.act<30)?'<div class="evsup">\u26a0\ufe0f Only '+mo.act+' sales in '+esc(eMonName(EST.mon))+' so far, so treat this as direction, not a promise.</div>':'')+'</div>'} else{_evh='<div class="gv" style="--c:'+col+'"><span class="gst">'+lab+'</span><h2>'+esc(head)+'</h2>'+l1+lFloor+l2+'</div>'} h+=_evh;
h+=eAI(M,X,T);
 /* gauges */
 h+='<!--B:g-->';if(dated){h+='<div class="gh">⚖️ Should have vs actually got <small>(bar = what you got, black line = what your own history says you should have got)</small></div><div class="g3">';
  [["today","🕐 Today ("+M.td+") <small style=\"font-weight:600\">report files</small>"],["week","📆 This week <small style=\"font-weight:600\">report files</small>"],["month","📅 This month so far <small style=\"font-weight:600\">Sales Report</small>"]].forEach(function(w){var x=M.win[w[0]],mx=Math.max(x.exp,x.act,1)*1.15,c=x.gap>=-0.05?"var(--p4)":(x.gap>-1?"var(--p3)":"var(--p6)");
   h+='<div class="gc" style="--c:'+c+'" data-pop="est:win:'+w[0]+'"><div class="egt">'+w[1]+'</div><div class="gb"><i class="gf" style="width:'+(100*x.act/mx)+'%"></i><u class="gm" style="left:'+(100*x.exp/mx)+'%"></u></div><div class="gn"><b>'+x.act+'</b> got \u00b7 should have '+eF1(x.exp)+'</div><div class="gs">'+(Math.abs(x.gap)<0.5?"About right":x.gap>0?eNum(x.gap)+" ahead":eNum(-x.gap)+" short")+'</div></div>'});
  h+='</div><div class="g3"><div class="gc" style="--c:var(--p3)" data-pop="est:proj"><div class="egt">📈 If this pace continues</div><div class="gn" style="margin-top:8px"><b>'+(M.proj==null?"-":eF1(M.proj))+'</b> sales by month end</div></div><div class="gc" style="--c:var(--p8)" data-pop="est:pend"><div class="egt">Open prospects could still add</div><div class="gn" style="margin-top:8px"><b>'+eF1(X.proj)+'</b> sales <span>('+fn0(X.pU+X.pC+X.pD)+' people not closed)</span></div></div></div>'}
 /* funnel */
 if(M.apK.length){var nm4=["Leads received","Reached (call picked up)","Appointment done","Paid (sales)"];
  h+='<div class="mbx"><div class="gh">💧 Where customers are lost <small>(report files - what your team logged, not the money total; click a step to see the people)</small></div><div class="esub">Every step from a new lead to a paid sale in your report files. The red step is where most people drop out.</div><div class="mins" style="margin:0 0 10px"><small><b><b>Two separate counts, both correct.</b> The card above counts people whose appointment happened but who have no payment recorded yet. The steps below count the leads in your report files. These are different sets of people, so do not subtract one from the other.</small></div>';
  X.st.forEach(function(f,i){var lk=X.leak&&X.leak.n===f.n;h+='<div class="gfn'+(lk?" leak":"")+'" data-pop="est:fun:'+i+'"><span class="l">'+nm4[i]+'</span><span class="bar"><i style="width:'+Math.max(1.5,100*f.c/X.n)+'%"></i></span><span class="n"><b>'+fn0(f.c)+'</b>'+(f.conv==null?"":" \u00b7 "+Math.round(100*f.conv)+" in 100 go on")+'</span></div>'});
  if(X.leak){var li=X.st.indexOf(X.leak);h+='<div class="gcall"><b>Biggest leak:</b> of every 100 people at \u201c'+nm4[li-1]+'\u201d, only '+Math.round(100*X.leak.conv)+' reach \u201c'+nm4[li]+'\u201d. This is about the leads in your report files only.</div>'}
  h+='</div>'}
 /* who needs help / doing well */
 var help=M.list.filter(function(g){return g.top&&g.rm!=="Unassinged"}).sort(function(a,c){return c.behindTot-a.behindTot}).slice(0,3);
 var well=[];if(dated){var by={};M.rowsAll.forEach(function(r){var o=by[r.rm]=by[r.rm]||{rm:r.rm,e:0,a:0};o.e+=r.month.exp;o.a+=r.month.act});well=Object.keys(by).map(function(k){return by[k]}).filter(function(o){return o.a>=1&&o.a>o.e}).sort(function(a,c){return (c.a-c.e)-(a.a-a.e)}).slice(0,3)}
 h+=whatIf;h+=eCeCards(M,X);h+='<!--ET3--><div class=\"esec\"><i>💸</i> Where the money leaks <small>appointment sheet and report files, this month</small></div><div class=\"esub\">Who is behind, why people are not paying, and which team needs a push.</div>';h+='<div class="mgrid2"><div class="mbx"><div class="gh">\ud83d\udd34 Who needs help <small>(click a name)</small></div><div class="esub">Agents whose numbers are behind their own normal this month, worst first. Click a name to see the detail.</div>'+(help.length?help.map(function(g,i){return '<div class="gp" style="--c:var(--p6)" data-pop="est:rm:'+encodeURIComponent(g.rm)+'"><span class="no">'+(i+1)+'</span><div><b>'+esc(g.rm)+'</b><span>'+esc(PLN[g.top.k])+'. About '+eF1(g.top.behind)+' sales short.</span></div></div>'}).join(""):'<div class="mnote">Nobody is clearly below your own normal.</div>')+'</div>'
  +'<div class="mbx"><div class="gh">\ud83d\udfe2 Who is doing well <small>(click a name)</small></div><div class="esub">Agents beating their own normal this month. See what they do differently and copy it.</div>'+(well.length?well.map(function(o,i){return '<div class="gp" style="--c:var(--p4)" data-pop="est:rm:'+encodeURIComponent(o.rm)+'"><span class="no">'+(i+1)+'</span><div><b>'+esc(o.rm)+'</b><span>Got '+o.a+' sale'+(o.a===1?"":"s")+' this month, should have got '+eF1(o.e)+'.</span></div></div>'}).join(""):'<div class="mnote">'+(dated?"Nobody is clearly ahead yet.":"Needs day-by-day data.")+'</div>')+'</div></div>';
 /* DC no sale tiles */
 if(M.apK.length){h+='<div class="mbx"><div class="gh">Appointment done but no payment: '+fn0(X.dcNoSale.length)+' people in the DC sheet. Why? <small>(click a box for the people)</small></div><div class="esub">Why the people counted in the card above have not paid yet. Each box is one reason, and says what to do about it.</div><div class="gt4">';
  Object.keys(WHY).forEach(function(k){var n=X.RC[k]||0;if(!n)return;var c={"Prospect quality":"var(--p6)","Pitch":"var(--p3)","Follow-up":"var(--p8)","Timing":"var(--p7)","Other":"var(--mute)"}[k];h+='<div class="gw" style="--c:'+c+'" data-pop="est:why:'+encodeURIComponent(k)+'"><div class="big">'+n+'</div><div class="t">'+WHY[k][0]+'</div><div class="a"><b>Do:</b> '+esc(WHY[k][1])+'</div></div>'});
  h+='</div></div>'}
 h+=eMore(M,X,T);
 h+=eDays(M,X,T);
 /* weekday strip */
 if(dated&&M.pat.length){var order=[1,2,3,4,5,6,0],tp=M.pat.filter(function(p){return p.tot>=2}).slice(0,8),dd=[0,0,0,0,0,0,0];M.pat.forEach(function(p){p.n.forEach(function(v,i){dd[i]+=v})});var bestD=order.slice().sort(function(a,c){return dd[c]-dd[a]})[0];
  h+='<div class="mbx"><div class="gh">Who sells on which day <small>(green = sales paid on that weekday; click a green box)</small></div>'+(dd[bestD]?'<div class="mnote" style="margin:0 0 8px;font-size:.84rem;color:var(--ink)">Most sales so far were paid on <b>'+DNF[bestD]+'</b> ('+dd[bestD]+' of '+M.patTot+').</div>':'')
   +'<div class="gwk hd"><span class="nm"></span><span class="cells">'+order.map(function(d){return '<span class="cell">'+DN[d]+'</span>'}).join("")+'</span><span class="bd"></span></div>'
   +(tp.length?tp.map(function(p){var mx=Math.max.apply(null,p.n),bd=order.filter(function(d){return p.n[d]===mx}).map(function(d){return DN[d]}).join(", ");return '<div class="gwk"><span class="nm">'+esc(p.rm)+'</span><span class="cells">'+order.map(function(d){var v=p.n[d];return v?'<span class="cell on" data-pop="est:cell:'+encodeURIComponent(p.rm)+':'+d+'">'+v+'</span>':'<span class="cell"></span>'}).join("")+'</span><span class="bd">Best: '+esc(bd)+'</span></div>'}).join(""):'<div class="mnote">Nobody has 2 or more dated sales yet.</div>')
   +'<div class="mnote">Only '+M.patTot+' sales over '+M.activeDays+' working days, so each weekday has been seen only '+Math.min.apply(null,Object.keys(M.dcount).map(function(d){return M.dcount[d]}))+'\u2013'+Math.max.apply(null,Object.keys(M.dcount).map(function(d){return M.dcount[d]}))+' times. It gets reliable with more weeks of data.</div></div>'}
 /* all-time weekday split from the whole Sales Report, beside 2026 */
 var _ar=ledRows(),_wd=[1,2,3,4,5,6,0];
 if(_ar.length){
  var _A=[0,0,0,0,0,0,0],_Y=[0,0,0,0,0,0,0],_ta=0,_ty=0;
  _ar.forEach(function(r){var w=eDow(r.d);_A[w]++;_ta++;if(r.d.slice(0,4)==="2026"){_Y[w]++;_ty++}});
  var _weak=_wd.slice().sort(function(a,b){return _A[a]-_A[b]})[0];
  var _bar=function(v,mx){var w=mx?Math.round(100*v/mx):0;return '<div style="height:7px;border-radius:4px;background:var(--line);overflow:hidden"><div style="height:7px;width:'+w+'%;background:var(--p4)"></div></div>'};
  var _mx=Math.max.apply(null,_A)||1,_my=Math.max.apply(null,_Y)||1;
  h+='<div class="mbx"><div class="gh">Which weekday your sales land on <small>all-time history, not just this month</small></div>'
   +'<div class="mnote" style="margin:0 0 8px;font-size:.84rem;color:var(--ink)">Weekday of the payment date. The first pair of columns is every sale in the Sales Report; the second pair is 2026 only, so you can see if this year behaves differently. Both are history.</div>'
   +'<table data-nogt style="width:100%;border-collapse:collapse;font-size:.88rem"><thead><tr><th style="padding:4px 10px 4px 0;text-align:left">Weekday</th><th style="padding:4px 10px 4px 0;text-align:right">All-time ('+fn0(_ta)+')</th><th style="padding:4px 10px 4px 0;text-align:right">Share</th><th style="padding:4px 14px 4px 0;width:26%"></th><th style="padding:4px 10px 4px 0;text-align:right">2026 ('+fn0(_ty)+')</th><th style="padding:4px 10px 4px 0;text-align:right">Share</th><th style="padding:4px 0;width:26%"></th></tr></thead><tbody>'
   +_wd.map(function(w){var a=_A[w],y=_Y[w],sa=(_ta?Math.round(100*a/_ta):0),sy=(_ty?Math.round(100*y/_ty):0);return '<tr><td style="padding:3px 10px 3px 0;border-bottom:1px solid var(--line);text-align:left;font-weight:600">'+DN[w]+'</td><td style="padding:3px 10px 3px 0;text-align:right;font-weight:700;border-bottom:1px solid var(--line)">'+fn0(a)+'</td><td style="padding:3px 10px 3px 0;text-align:right;color:var(--mute);border-bottom:1px solid var(--line)">'+sa+'%</td><td style="padding:3px 14px 3px 0;border-bottom:1px solid var(--line)">'+_bar(a,_mx)+'</td><td style="padding:3px 10px 3px 0;text-align:right;font-weight:700;border-bottom:1px solid var(--line)">'+fn0(y)+'</td><td style="padding:3px 10px 3px 0;text-align:right;color:var(--mute);border-bottom:1px solid var(--line)">'+sy+'%</td><td style="padding:3px 0;border-bottom:1px solid var(--line)">'+_bar(y,_my)+'</td></tr>'}).join('')
   +'</tbody></table><div class="mnote" style="margin:6px 0 0">'+DN[_weak]+' is the weakest weekday in the all-time column. That is a pattern from history, not a target - the month filter does not change these two columns.</div></div>';
 }
 return h}

/* ===== every agent, every day ===== */
function eDayData(M){
 var P={},dates={};
 M.keys.forEach(function(k){var c=DC[k];if(!c)return;
  (c.rms||[]).forEach(function(r){var p=P[r.rm]=P[r.rm]||{rm:r.rm,ce:k,cap:r.cap||"-",calls:{},conn:{},dc:{},sale:{},sl:[],dcl:[],hasC:false};
   (r.dy||[]).forEach(function(y){var d=y[0];if(d.slice(0,7)!==EST.mon||(M.td&&d>M.td))return;p.calls[d]=(p.calls[d]||0)+(y[1]||0);p.conn[d]=(p.conn[d]||0)+(y[2]||0);if(y[1])p.hasC=true;if(y[1]||y[2])dates[d]=1})});
  AL(c).forEach(function(l){var p=P[l.rm]=P[l.rm]||{rm:l.rm,ce:k,cap:"-",calls:{},conn:{},dc:{},sale:{},sl:[],dcl:[],hasC:false};
   if(l.dd&&l.dd.slice(0,7)===EST.mon&&(!M.td||l.dd<=M.td)){p.dc[l.dd]=(p.dc[l.dd]||0)+1;p.dcl.push(l);dates[l.dd]=1}
   if(l.pd&&l.pd.slice(0,7)===EST.mon&&(!M.td||l.pd<=M.td)){p.sale[l.pd]=(p.sale[l.pd]||0)+(l.conv||1);p.sl.push(l);dates[l.pd]=1}})});
 var ds=Object.keys(dates).sort(),ppl=[];
 Object.keys(P).forEach(function(k){var p=P[k],act=ds.filter(function(d){return (p.calls[d]||0)+(p.conn[d]||0)+(p.dc[d]||0)+(p.sale[d]||0)>0});
  p.sales=ds.reduce(function(a,d){return a+(p.sale[d]||0)},0);p.connT=ds.reduce(function(a,d){return a+(p.conn[d]||0)},0);p.callsT=ds.reduce(function(a,d){return a+(p.calls[d]||0)},0);p.dcT=ds.reduce(function(a,d){return a+(p.dc[d]||0)},0);
  p.act=act;p.avg=act.length?p.connT/act.length:0;p.mk={};
  ds.forEach(function(d){var s=p.sale[d]||0,dc=p.dc[d]||0,cn=p.conn[d]||0,ca=p.calls[d]||0;
   if(!(s||dc||cn||ca))p.mk[d]="x";else if(s>0)p.mk[d]="g";else if(dc>0)p.mk[d]="a";else if(p.avg&&cn>=p.avg*1.2)p.mk[d]="g";else if(p.avg&&cn<=p.avg*0.75)p.mk[d]="w";else p.mk[d]="a";
   p.mk[d+".pts"]=s*1000+dc*100+cn});
  if(act.length){var s0=act[0],s1=act[act.length-1];p.gap=ds.filter(function(d){return d>=s0&&d<=s1&&p.mk[d]==="x"}).length}else p.gap=0;
  ppl.push(p)});
 ppl=ppl.filter(function(p){return p.act.length||p.gap});
 ppl.sort(function(a,b){return (b.sales-a.sales)||(b.connT-a.connT)});
 var tot=function(f){return ds.reduce(function(a,d){var t=0;ppl.forEach(function(p){t+=f(p,d)});return a+t},0)};
 return {dates:ds,people:ppl,tcalls:tot(function(p,d){return p.calls[d]||0}),tconn:tot(function(p,d){return p.conn[d]||0}),tdc:tot(function(p,d){return p.dc[d]||0}),tsale:tot(function(p,d){return p.sale[d]||0})}}
function eDayWord(p,d){var m=p.mk[d];if(m==="x")return "no activity";if(m==="g")return (p.sale[d]||0)>0?"good day - "+(p.sale[d])+" sale":"good day";
 var ca=p.calls[d]||0,cn=p.conn[d]||0,dc=p.dc[d]||0;return (m==="w"?"weak day":"normal day")+" - "+ca+" dialled, "+cn+" picked up"+(dc?", "+dc+" appointment"+(dc>1?"s":"")+" done":"")}
function eDays(M,X,T){
 var D2=eDayData(M);if(!D2.dates.length)return "";
 var ds=D2.dates,ppl=D2.people,avgT=ds.length?D2.tconn/ds.length:0,h="";
 h+='<div class="mbx"><div class="gh">\ud83d\uddd3\ufe0f Every agent, every day <small>(each box is compared with that person\'s own normal day; click any box)</small></div>';
 h+='<div class="gtstrip">'+ds.map(function(d){var s=0,c=0,a=0;ppl.forEach(function(p){s+=p.sale[d]||0;c+=p.conn[d]||0;a+=p.calls[d]||0});
  var m=s>0?"g":(!c&&!a&&!s?"x":(avgT&&c>=avgT*1.2?"g":(avgT&&c<=avgT*0.75?"w":"a")));
  return '<span class="tb '+m+'" title="'+d+': '+a+' dialled, '+c+' picked up, '+s+' sales" data-pop="est:tday:'+d+'">'+d.slice(8)+'<i>'+(s||"")+'</i></span>'}).join("")+'</div>';
 h+='<div class="mnote" style="margin:2px 0 10px;font-size:.8rem">The small number is sales paid that day. Green = good day, amber = normal day, red = weak day, grey = no activity. Nothing here is compared with any outside target - only with that person\'s own normal.</div>';
 h+='<div class="gday"><table data-nogt><thead><tr><th class="nm">Agent</th>'+ds.map(function(d){return '<th>'+DN[eDow(d)]+'<br>'+d.slice(8)+'</th>'}).join("")+'<th>Sales</th></tr></thead><tbody>';
 ppl.forEach(function(p){h+='<tr><td class="nm">'+esc(p.rm)+(p.hasC?"":' <small style="color:var(--mute)">(no call data)</small>')+'</td>'+ds.map(function(d){var m=p.mk[d],s=p.sale[d]||0;return '<td><span class="cl '+m+'" data-pop="est:day:'+encodeURIComponent(p.rm)+'|'+d+'" title="'+esc(p.rm)+" "+d+": "+esc(eDayWord(p,d))+'">'+(s||"")+'</span></td>'}).join("")+'<td class="tot">'+p.sales+'</td></tr>'});
 h+='</tbody></table></div>';
 h+='<div class="gh" style="margin-top:14px">Best and worst days, in plain words</div><div class="esub">Which weekdays the team actually closes sales on, in one sentence.</div><div class="gtxt">';
 var L1="",L2="",N2=0;
 ppl.forEach(function(p){if(!p.act.length)return;var b=p.act.slice().sort(function(x,y){return p.mk[y+".pts"]-p.mk[x+".pts"]}).slice(0,3);
  var rest=p.act.filter(function(d){return b.indexOf(d)<0}),w=rest.slice().sort(function(x,y){return p.mk[x+".pts"]-p.mk[y+".pts"]}).slice(0,3);
  if(!w.length)w=p.act.slice().sort(function(x,y){return p.mk[x+".pts"]-p.mk[y+".pts"]}).slice(0,3);
  var f=function(d){var s2=p.sale[d]||0,dc=p.dc[d]||0,cn=p.conn[d]||0;return DN[eDow(d)]+" "+d.slice(8)+" ("+(s2?s2+" sale"+(s2>1?"s":"")+(dc?", "+dc+" appt":""):dc?dc+" appt done":cn+" picked up")+")"};
  var wk=p.act.length>1?'<span class="bad">Weakest: '+w.map(f).join(", ")+'</span>.':'<span class="mut">Only one working day, so there is no weak day to compare.</span>';
  var line='<div class="gline"><b>'+esc(p.rm)+'</b> - <span class="ok">Best: '+b.map(f).join(", ")+'</span>. '+wk+(p.gap?' <span class="mut">No activity on '+p.gap+' working day'+(p.gap>1?"s":"")+'.</span>':'')+(p.act.length>1&&p.act.length<5?' <span class="mut">Only '+p.act.length+' working days of data.</span>':'')+'</div>';
  if(p.sales>0||p.dcT>0)L1+=line;else{L2+=line;N2++}});
 h+=L1;
 if(L2)h+='<details class="edet" style="margin-top:8px"><summary>Show the other '+N2+' agents with no appointment or sale yet</summary>'+L2+'</details>';
 h+='</div></div>';
 return h}

/* ===== AI view (rule based, in browser) ===== */
function eAiCss(){if(EST.aicss)return;EST.aicss=1;var x=document.createElement("style");
 x.textContent='#mcc .gai{padding:8px 2px;border-bottom:1px dashed var(--line);font-size:.92rem;line-height:1.5;color:var(--ink)}#mcc .gai:last-child{border-bottom:0}#mcc .gai .lk{margin-left:8px;border:1px solid var(--line);background:var(--card);color:var(--p1);border-radius:99px;padding:1px 9px;font-size:.7rem;font-weight:800;cursor:pointer;white-space:nowrap}#mcc .gai .lk:hover{border-color:var(--p1)}#mcc .gai b{color:var(--ink)}';
 document.head.appendChild(x)}
function eAI(M,X,T){
 eAiCss();var L=[],mo=M.win.month,b=M.best,dated=M.dated.length>0;
 function add(t,d){L.push({t:t,d:d})}
 if(!dated){add("Day-by-day sales are not loaded for this view yet, so there is nothing to compare.","No dated rows in the current data.");}
 else{
  var mg=mo.gap;
  var mline=Math.abs(mg)<0.5?("You are <b>right on your own normal</b> for "+esc(eMonName(EST.mon))+" so far.")
   :(mg>0?("You are <b>"+eNum(mg)+" sale"+(mg>=1.05?"s":"")+" ahead</b> of your own normal for "+esc(eMonName(EST.mon))+" so far.")
        :("You are <b>"+eNum(-mg)+" sale"+(-mg>=1.05?"s":"")+" short</b> for "+esc(eMonName(EST.mon))+" so far."));
  add(mline,
   "Sales paid in "+esc(eMonName(EST.mon))+": <b>"+mo.act+"</b>. Your own numbers say <b>"+eF1(mo.exp)+"</b>, from the <b>"+fn0(mo.cn)+"</b> calls that were picked up this month. Difference: <b>"+eSg(mg)+"</b>.<br><small>Expected = picked-up calls x your own sales per picked-up call, taken from your own report files.</small>");
  if(X.leak){var li=X.st.indexOf(X.leak),nm4=["leads received","picked-up calls","appointments done","payments"];
   add("The biggest break is between <b>"+nm4[li-1]+"</b> and <b>"+nm4[li]+"</b>: only <b>"+Math.round(100*X.leak.conv)+" of every 100</b> go on.",
    "At that step: <b>"+fn0(X.leak.den)+"</b> people, and <b>"+fn0(X.leak.num)+"</b> reach "+nm4[li]+". The other "+fn0(X.leak.den-X.leak.num)+" stop there.")}
  if(b&&b.top){add("<b>"+esc(b.rm)+"</b> is the biggest single gap: about <b>"+eF1(b.top.behind)+" sales</b> short, because "+esc(PLN[b.top.k].charAt(0).toLowerCase()+PLN[b.top.k].slice(1))+".",
    "Step: "+esc(b.top.from)+" -> "+esc(b.top.to)+". This person: <b>"+fn0(b.top.den)+"</b> at that step, <b>"+fn0(b.top.num)+"</b> go on. Your team normally: <b>"+Math.round(100*b.top.norm)+" in 100</b>. Worth about <b>"+eF1(b.top.behind)+" sales</b>.")}
  var rk=Object.keys(X.RC).sort(function(x,y){return X.RC[y]-X.RC[x]})[0];
  if(rk&&X.RC[rk])add("<b>"+fn0(X.dcNoSale.length)+"</b> customers finished an appointment and have not paid (DC sheet). Most common reason: <b>"+esc(WHY[rk][0])+" - "+fn0(X.RC[rk])+"</b>.",
    "Reasons logged on the "+fn0(X.dcNoSale.length)+" appointments with no payment: "+Object.keys(WHY).filter(function(k){return X.RC[k]}).map(function(k){return esc(WHY[k][0])+" <b>"+X.RC[k]+"</b>"}).join(", ")+".");
  var dd=[0,0,0,0,0,0,0];M.pat.forEach(function(p){p.n.forEach(function(v,i){dd[i]+=v})});
  var bd=0;dd.forEach(function(v,i){if(v>dd[bd])bd=i});
  if(dd[bd])add("Most payments so far landed on <b>"+DNF[bd]+"</b>.","Payments by weekday this month: "+[1,2,3,4,5,6,0].map(function(d){return DN[d]+" <b>"+dd[d]+"</b>"}).join(", ")+". Only "+M.patTot+" payments so far, so this can still change.");
 }
 var h='<div class="mbx"><div class="gh">\ud83e\udde0 What the numbers add up to <small>plain words, written by fixed rules from your own numbers - no outside service, nothing leaves this page, nothing paid</small></div>';
 if(!L.length)h+='<div class="mnote">Not enough data to write anything yet.</div>';
 L.forEach(function(o,i){h+='<div class="gai">'+o.t+' <button class="lk" data-pop="est:ai:'+i+'">the numbers</button></div>'});
 h+='</div>';
 EST.ai=L;return h}

/* ===== TL wise, New vs Repeat, Prospect sheet ===== */
function eCapMap(){var C={};Object.keys(DC).forEach(function(k){var c=DC[k];if(!c)return;(c.rms||[]).forEach(function(r){if(r.rm&&r.cap)C[r.rm]=r.cap})});return C}
function eMore(M,X,T){
 if(!window.__estPrs)window.__estPrs=function(){try{loadPrs()}catch(e){}var n=0,iv=setInterval(function(){n++;if(typeof prs!=="undefined"&&prs.data){clearInterval(iv);renderEst()}else if(n>20)clearInterval(iv)},700)};
 var h="",CAP=eCapMap(),mo=M.win.month,rate=(mo.cn>0?mo.act/mo.cn:0);
 /* ---- TL wise ---- */
 var by={};
 M.apK.forEach(function(k){var c=DC[k];if(!c)return;
  (c.rms||[]).forEach(function(r){var t=r.cap||"-";var o=by[t]=by[t]||{tl:t,rm:{},leads:0,dc:0,sales:0,conn:0};o.rm[r.rm]=1;o.conn+=(r.conn||0)});
  AL(c).forEach(function(l){var t=CAP[l.rm]||"-";var o=by[t]=by[t]||{tl:t,rm:{},leads:0,dc:0,sales:0,conn:0};o.rm[l.rm]=1;o.leads++;
   if(l.dn&&(!EST.mon||(l.dd||"").slice(0,7)===EST.mon))o.dc++;
   if(l.conv&&(!EST.mon||(l.pd||"").slice(0,7)===EST.mon))o.sales++})});
 var TL=Object.keys(by).map(function(t){var o=by[t];o.n=Object.keys(o.rm).length;o.exp=o.conn*rate;o.gap=o.sales-o.exp;return o}).filter(function(o){return o.n>1||o.leads>0}).sort(function(a,b){return b.gap-a.gap});
 if(TL.length){h+='<div class="mbx"><div class="gh">\ud83d\udc65 Team leader wise <small>(captain from your counsellor sheet; should have = picked-up calls x your own sales per picked-up call)</small></div>';
  h+='<div class="mtw"><table data-nogt><thead><tr><th class="l">Team leader</th><th>Agents</th><th>Leads</th><th>Picked up</th><th>Appointments done</th><th>Sales</th><th>Should have</th><th>Ahead / short</th></tr></thead><tbody>';
  TL.forEach(function(o){h+='<tr><td class="l"><b>'+esc(o.tl)+'</b></td><td>'+o.n+'</td><td>'+fn0(o.leads)+'</td><td>'+fn0(o.conn)+'</td><td>'+fn0(o.dc)+'</td><td><b>'+o.sales+'</b></td><td>'+eF1(o.exp)+'</td><td style="color:'+(o.gap>=-0.05?"var(--p4)":"var(--p6)")+';font-weight:800">'+eSg(o.gap)+'</td></tr>'});
  h+='</tbody></table></div><div class="mnote">Only centres that have appointment data are counted here (Malad today), so these numbers match the funnel above. Agents with no captain in the sheet sit under "-".</div></div>'}
 /* ---- New vs Repeat ---- */
 var kd={};
 M.apK.forEach(function(k){var c=DC[k];if(!c)return;AL(c).forEach(function(l){
  var t=(l.kind==="Repeat"?"Repeat":"New"),o=kd[t]=kd[t]||{k:t,leads:0,dc:0,sales:0,conv:0};
  o.leads++;if(l.dn&&(!EST.mon||(l.dd||"").slice(0,7)===EST.mon))o.dc++;if(l.conv&&(!EST.mon||(l.pd||"").slice(0,7)===EST.mon))o.sales++})});
 var KK=["New","Repeat"].filter(function(k){return kd[k]&&kd[k].leads}).map(function(k){return kd[k]});
 if(KK.length){h+='<div class="mbx"><div class="gh">\ud83d\udd01 New vs Repeat leads <small>(lead type from your lead status file)</small></div><div class="esub">Whether the sales come from brand new leads or from repeat customers.</div><div class="gt4">';
  KK.forEach(function(o){var pc=o.dc?Math.round(100*o.sales/o.dc):0;h+='<div class="gw" style="--c:'+(o.k==="New"?"var(--p2)":"var(--p5)")+'"><div class="big">'+o.leads+'</div><div class="t">'+o.k+' leads</div><div class="a">'+o.dc+' appointments done, '+o.sales+' paid'+(o.dc?' ('+pc+' in 100 appointments pay)':'')+'</div></div>'});
  h+='</div></div>'}
 /* ---- Prospect sheet ---- */
 h+='<!--ET4--><div class=\"esec\"><i>📅</i> Long view: ledger, DC and every day <small>from the Sales Report sheet and the DC sheet, all centres</small></div><div class=\"esub\">Every month in your sheet, and who sells on which day.</div>';var _prsOk=(typeof prs!=="undefined"&&prs&&prs.data);if(!_prsOk)h+='<div class="mnote" style="margin:-6px 2px 12px">The Prospect sheet block appears here once the sheet is opened once. Nothing is missing from the numbers above.</div>';if(_prsOk)h+='<div class="mbx"><div class="gh">\ud83d\udccb Prospect sheet <small>(the separate Prospect sheet, not the lead status file)</small></div>';
 if(!_prsOk){}
 else{
  var P=(typeof prosRows==="function")?prosRows():null;
  if(!P||!P.pl.length){h+='<div class="mnote">No Prospect sheet rows for this centre and month.</div>'}
  else{
   var pl=P.pl,td=M.td,over=0,due7=0,noepd=0,bySt={},byTl={},byProd={};
   pl.forEach(function(r){if(!r.epd)noepd++;else if(r.epd<td)over++;else if(dayDiff(r.epd,td)<=7)due7++;
    bySt[r.st]=(bySt[r.st]||0)+1;byTl[r.tl]=(byTl[r.tl]||0)+1;byProd[r.prod]=(byProd[r.prod]||0)+1});
   h+='<div class="gt4"><div class="gw" style="--c:var(--p2)"><div class="big">'+pl.length+'</div><div class="t">Prospects in the sheet</div><div class="a">'+esc(P.src.month||"")+'</div></div>'
    +'<div class="gw" style="--c:var(--p8)"><div class="big">'+over+'</div><div class="t">Payment date passed</div><div class="a">Expected date is before '+esc(td||"today")+'</div></div>'
    +'<div class="gw" style="--c:var(--p3)"><div class="big">'+due7+'</div><div class="t">Due in 7 days</div><div class="a">Call these next</div></div>'
    +'<div class="gw" style="--c:var(--p1)"><div class="big">'+noepd+'</div><div class="t">No payment date</div><div class="a">Set a date on the next call</div></div></div>';
   var rowsT=function(obj,label){return Object.keys(obj).sort(function(a,b){return obj[b]-obj[a]}).map(function(k){return '<tr><td class="l">'+esc(k||"-")+'</td><td>'+obj[k]+'</td></tr>'}).join("")};
   h+='<div class="mgrid2" style="margin-top:10px"><div><div class="gh">By stage</div><div class="mtw"><table data-nogt><tbody>'+rowsT(bySt)+'</tbody></table></div></div>'
    +'<div><div class="gh">By product</div><div class="mtw"><table data-nogt><tbody>'+rowsT(byProd)+'</tbody></table></div></div></div>';
   h+='<div class="mnote">The Prospect sheet has no lead id or phone, so a prospect cannot be matched row-by-row to an appointment. Counts are shown side by side: '+pl.length+' prospects in the sheet vs '+fn0(M.win.month.dc)+' appointments done this month. That is not a conversion rate.</div>';
  }}
 if(_prsOk)h+='</div>';
 return h}

/* ===== sales ledger + DC vs sales ===== */
/* ===== sales ledger (self-contained) + DC vs sales, both driven by EST.mon ===== */
var LED={busy:false,data:null,err:"",dc:null,dcErr:""};
window.__dpLed=function(){return (LED&&LED.data&&LED.data.length)?LED.data:null};
window.__dpLoad=function(){try{if(!LED.data&&!LED.busy)ledLoad()}catch(e){}};
var MSH=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var MONI={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
var EJ=["Where customers are lost","\ud83d\udd34 Who needs help","\ud83d\udc65 Team leader wise","\ud83d\udccb Prospect sheet","\ud83d\udcc8 Sales ledger","\ud83d\udcc5 DC vs sales","\ud83d\uddd3\ufe0f Every agent, every day"];
function estJumpIdx(i){estJump(EJ[i])}
function estJump(t){if(!t)return;var els=Array.prototype.slice.call(document.querySelectorAll("#mcc .gh, #mcc h3"));
 for(var i=0;i<els.length;i++){if(els[i].textContent.replace(/\s+/g," ").trim().indexOf(t)===0){els[i].scrollIntoView({block:"start"});window.scrollBy(0,-80);return}}}
function mkey(s){
 s=String(s||"").trim();if(!s)return"";
 var m=s.match(/^(\d{4})-(\d{1,2})/);if(m)return m[1]+"-"+("0"+m[2]).slice(-2);
 var t=s.replace(/[.,]/g," ").trim().split(/[\s\-\/]+/),i,j;
 for(i=0;i<t.length;i++){var mm=MONI[String(t[i]).slice(0,3).toLowerCase()];if(mm){var y=0;
  for(j=0;j<t.length;j++){var v=parseInt(t[j],10);if(v>=1990&&v<=2099){y=v;break}}
  if(!y)for(j=0;j<t.length;j++){var w=parseInt(t[j],10);if(j!==i&&String(t[j]).length<=2&&w>=0&&w<=99){y=2000+w;break}}
  if(y)return y+"-"+("0"+mm).slice(-2)}}
 return""}
function mkName(k){var a=String(k||"").split("-");if(a.length<2)return String(k||"");
 return ["January","February","March","April","May","June","July","August","September","October","November","December"][+a[1]-1]+" "+a[0]}
function isoOf(s){s=String(s||"").trim();
 var m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return m[1]+"-"+("0"+m[2]).slice(-2)+"-"+("0"+m[3]).slice(-2);
 var p=s.split(/[-\/\. ]+/);if(p.length<3)return"";
 var d=+p[0],mo=MONI[String(p[1]).slice(0,3).toLowerCase()],y=+p[2];
 if(!mo||!d||!y)return"";if(y<100)y+=2000;
 return y+"-"+("0"+mo).slice(-2)+"-"+("0"+d).slice(-2)}
function ceNorm(s){s=String(s||"").trim();/* build 295b (31 Dec): the DC sheet has "Navi mumbai" next to "Navi Mumbai" and stray "#N/A" rows; they became extra centres and a "#N/A ()" row. */if(!s||s.charAt(0)==="#")return"";s=s.replace(/\s+/g," ");var _k=s.toLowerCase();if(_k==="airoli"||_k==="navi mumbai")return"Navi Mumbai";return s}
function cap1(s){s=String(s||"");return s.charAt(0).toUpperCase()+s.slice(1)}
function eSafe(f,a){try{return f(a)}catch(e){return '<div class="mbx"><div class="mnote">This block could not be drawn: '+esc(String((e&&e.message)||e))+'</div></div>'}}
if(!window.__estLed)window.__estLed=function(){LED.data=null;LED.err="";LED.dc=null;LED.dcErr="";ledLoad()};
function estMoOpts(){
 var rep=EST.repMonths||[],all=EST.months||[],cur=EST.mon,a=[],b=[];
 all.slice().reverse().forEach(function(m){
  var lab=mkName(m)+(rep.indexOf(m)>=0?" (reports + ledger)":" (ledger + DC only)");
  var o='<option value="'+m+'"'+(m===cur?" selected":"")+'>'+esc(lab)+'</option>';
  if(rep.indexOf(m)>=0)a.push(o);else b.push(o)});
 return (a.length?'<optgroup label="Months with report files">'+a.join("")+'</optgroup>':"")+(b.length?'<optgroup label="Months with ledger and DC only">'+b.join("")+'</optgroup>':"")}
function ledUnzip(p){
 var b=atob(p.z),u=new Uint8Array(b.length),i;
 for(i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
 return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(function(t){return JSON.parse(t)})}
function ledDecode(p){
 var n=p.n,v=new Array(n+1),cs=Object.keys(p.c),k;
 v[0]=[];for(k=0;k<n;k++)v[k+1]=[];
 cs.forEach(function(c){var d=p.c[c].d,ix=p.c[c].i,ci=+c;for(var j=0;j<n;j++){var q=ix[j];v[j+1][ci]=q>=0?d[q]:""}});
 return v}
function ledLoad(){
 if(LED.busy)return;LED.busy=true;
 var done=function(){LED.busy=false;if(st.on&&st.mode==="est")renderEst()};
 try{
  GSR().withSuccessHandler(function(p){
    try{ ledUnzip(p).then(function(pp){try{LED.data=ledDecode(pp)}catch(e){LED.err=String((e&&e.message)||e)}done()})
      .catch(function(e){LED.err=String((e&&e.message)||e||"unzip failed");done()}) }
    catch(e){LED.err=String((e&&e.message)||e);done()}
  }).withFailureHandler(function(e){LED.err=String((e&&e.message)||e||"read failed");done()}).getSalesLedger();
 }catch(e){LED.busy=false;LED.err=String((e&&e.message)||e)}
 if(!LED.dc&&!LED.dcErr){try{GSR().withSuccessHandler(function(x){LED.dc=x;if(st.on&&st.mode==="est")renderEst()}).withFailureHandler(function(e){LED.dcErr=String((e&&e.message)||e)}).getAttDcData()}catch(e){LED.dcErr=String(e)}}
}
function ledRows(){
 var v=LED.data;if(!v||!v.length)return [];
 var out=[],ce=st.ce&&st.ce!=="All"?ceNorm(st.ce):"";
 for(var i=1;i<v.length;i++){var x=v[i];if(!x||!x[0])continue;var iso=isoOf(x[0]);if(!iso)continue;
  var ag=String(x[3]||"").trim();if(!ag)continue;
  var c=ceNorm(x[18]);
  if(ce&&c!==ce)continue;
  out.push({d:iso,m:mkey(x[1])||iso.slice(0,7),ag:ag,ce:c})}
 return out}
function ledMonths(rows){var m={};rows.forEach(function(r){if(r.m)m[r.m]=1});return Object.keys(m).sort()}
function eSheetOnly(M){
 var mon=EST.mon,ce=(st.ce&&st.ce!=="All")?ceNorm(st.ce):"",h="";
 if(!LED.data&&!LED.dc)return '<div class="mbx"><h3>\ud83d\udcc4 Your sheets are still loading</h3><div class="mnote">The Sales Report sheet and the DC sheet are being read. These numbers fill in when they arrive.</div></div>';
 var rows=LED.data?ledRows():[],sl=0,ags={};
 rows.forEach(function(r){if(r.m!==mon)return;sl++;ags[r.ag]=1});
 var N=dcNorm(),dcm=N.raw[mon]||{},dc=0;
 if(ce)dc=dcm[ce]||0;else Object.keys(dcm).forEach(function(c){dc+=dcm[c]});
 var rate=(dc&&LED.data)?Math.round(100*sl/dc):null;
 h+='<div class="esec"><i>📋</i> What your sheets say <small>Sales Report sheet + DC sheet</small></div><div class="esub">The report files for this centre are not in the new format yet, so these are the two sheets you already keep current.</div>';
 h+='<div class="mbx"><div class="gt4">'
  +'<div class="gw" style="--c:var(--p8)"><div class="big">'+dc+'</div><div class="t">DC done</div><div class="a">from the DC sheet</div></div>'
  +'<div class="gw" style="--c:var(--p4)"><div class="big">'+(LED.data?sl:"-")+'</div><div class="t">Sales paid</div><div class="a">from the Sales Report sheet</div></div>'
  +'<div class="gw" style="--c:var(--p6)"><div class="big">'+(LED.data&&dc?((dc-sl)>0?"+"+(dc-sl):String(dc-sl)):"-")+'</div><div class="t">DC without a sale</div><div class="a">'+(rate!=null?rate+' in 100 DCs became a sale':"")+'</div></div>'
  +'<div class="gw" style="--c:var(--p2)"><div class="big">'+(LED.data?Object.keys(ags).length:"-")+'</div><div class="t">Agents with a sale</div><div class="a">in '+esc(eMonName(mon))+'</div></div>'
  +'</div>'
  +'<div class="mnote">The appointment, funnel and per-agent day blocks need this centre\'s report files (the xlsx you mail). The 360 data saved for this centre was imported before today\'s upgrade, so it has leads but no appointment or payment dates - those blocks stay hidden instead of showing zeros. Re-drop this centre\'s files once on the 360 Report page and they fill in by themselves.</div></div>';
 h+='<div class="esec"><i>📅</i> Long view: ledger, DC and every day <small>from the Sales Report sheet and the DC sheet, all centres</small></div><div class="esub">Every month in your sheet, and who sells on which day.</div>';
 return h}
function eLedger(M){
 var mon=EST.mon,h="",all=ledRows();
 h+='<div class="mbx"><div class="gh">\ud83d\udcc8 Sales ledger: who sells on which day <small>'+esc(mkName(mon))+' only, from the sales ledger (not the report files)</small></div>';
 var repAct=(M&&M.win&&M.win.month)?M.win.month.act:null,noRepC=!(M&&((M.dated&&M.dated.length)||(M.apK&&M.apK.length))),nLed=all.filter(function(r){return r.m===mon}).length;
 h+='<div class="esrc">'+((repAct===null||noRepC)?'<b>One sales number on this page.</b> This block counts <b>'+nLed+'</b> sales for '+esc(mkName(mon))+' from the <b>Sales Report sheet</b> - every centre, counted on the date payment came in. There are no report files '+(st.ce&&st.ce!=="All"?('for '+esc(ceLabel())):'for these centres')+' in the new format for '+esc(mkName(mon))+', so the estimate, funnel and team blocks above are hidden rather than showing zeros.':'<b>Two sales numbers on this page.</b> This block counts <b>'+nLed+'</b> sales for '+esc(mkName(mon))+' from the <b>Sales Report sheet</b> - every centre, counted on the date payment came in. The estimate, funnel and team blocks above count <b>'+repAct+'</b> sales for the same month from <b>your Malad report files only</b>. Same month, two sources: the report files cover Malad, the ledger covers all centres.')+'</div>';;
 if(!LED.data){
  h+='<div class="mnote">'+(LED.err?'Sales ledger read failed: '+esc(LED.err):"Sales ledger is loading.")+' <button class="mbtn" onclick="window.__estLed()">Load sales ledger</button></div></div>';
  return h}
 var rows=all.filter(function(r){return r.m===mon});
 if(!rows.length){h+='<div class="mnote">No sales in the ledger for '+esc(mkName(mon))+' in this centre.</div></div>';return h}
 var nAll=rows.length,nBad=0;
 rows=rows.map(function(r){var o={};for(var k in r)o[k]=r[k];var dd=eIso(r.d);if(!dd)nBad++;o.d=dd||"0000-00-00";return o});
 var wd=[0,0,0,0,0,0,0],byCe={},byAg={},days={};
 rows.forEach(function(r){
  wd[eDow(r.d)]++;days[r.d]=(days[r.d]||0)+1;
  var c=byCe[r.ce]=byCe[r.ce]||{ce:r.ce,n:0,wd:[0,0,0,0,0,0,0]};c.n++;c.wd[eDow(r.d)]++;
  var a=byAg[r.ag]=byAg[r.ag]||{ag:r.ag,ce:r.ce,n:0,days:{},wd:[0,0,0,0,0,0,0]};a.n++;a.days[r.d]=(a.days[r.d]||0)+1;a.wd[eDow(r.d)]++});
 var best=0;wd.forEach(function(v,k){if(v>wd[best])best=k});
 var dk=Object.keys(days).sort();
 h+='<div class="gt4"><div class="gw" style="--c:var(--p4)"><div class="big">'+rows.length+'</div><div class="t">Sales in '+esc(mkName(mon))+'</div><div class="a">on '+dk.length+' day'+(dk.length===1?"":"s")+'</div></div>'
  +'<div class="gw" style="--c:var(--p2)"><div class="big">'+Object.keys(byAg).length+'</div><div class="t">Agents with a sale</div><div class="a">'+Object.keys(byCe).length+' centres</div></div>'
  +'<div class="gw" style="--c:var(--p3)"><div class="big">'+DNF[best]+'</div><div class="t">Best weekday</div><div class="a">'+wd[best]+' sales on that weekday</div></div>'
  +'<div class="gw" style="--c:var(--p1)"><div class="big">'+dk.length+'</div><div class="t">Days with a sale</div><div class="a">first '+esc(dk[0].slice(8))+' '+MSH[+dk[0].slice(5,7)-1]+', last '+esc(dk[dk.length-1].slice(8))+' '+MSH[+dk[dk.length-1].slice(5,7)-1]+'</div></div></div>';
 h+='<div class="gtstrip" style="margin:10px 0 4px">'+[1,2,3,4,5,6,0].map(function(d){return '<span class="tb '+(wd[d]?'g':'x')+'" title="'+DNF[d]+": "+wd[d]+' sales">'+DN[d]+'<i>'+(wd[d]||"")+'</i></span>'}).join("")+'</div>';
 h+='<div class="mnote" style="margin:0 0 10px">Sales on each weekday in '+esc(mkName(mon))+'. The small number is the count; the seven boxes add up to '+wd.reduce(function(a,b){return a+b},0)+' of '+rows.length+' sales.'+(nBad?' '+nBad+' row'+(nBad===1?"":"s")+' had no usable date and are left out of the day view.':"")+'</div>';
 h+='<div class="gh">By centre</div><div class="mtw"><table data-nogt><thead><tr><th class="l">Centre</th><th>Sales</th><th>Best weekday</th></tr></thead><tbody>';
 Object.keys(byCe).sort(function(a,b){return byCe[b].n-byCe[a].n}).forEach(function(k){var c=byCe[k],b2=0;c.wd.forEach(function(v,j){if(v>c.wd[b2])b2=j});
  h+='<tr><td class="l"><b>'+esc(c.ce||"-")+'</b></td><td>'+c.n+'</td><td>'+DNF[b2]+' ('+c.wd[b2]+')</td></tr>'});
 h+='</tbody></table></div>';
 var AG=Object.keys(byAg).map(function(k){return byAg[k]}).sort(function(a,b){return b.n-a.n});
 h+='<div class="gh" style="margin-top:14px">By agent <small>(sales, best weekday and best dates in '+esc(mkName(mon))+')</small></div>';
 h+='<div class="gday"><table data-nogt><thead><tr><th class="nm">Agent</th><th>Centre</th><th>Sales</th><th>Best weekday</th><th>Best dates</th><th>Last sale</th></tr></thead><tbody>';
 AG.slice(0,25).forEach(function(a){
  var b2=0;a.wd.forEach(function(v,j){if(v>a.wd[b2])b2=j});
  var ds=Object.keys(a.days).sort(function(x,y){return a.days[y]-a.days[x]||(x<y?1:-1)}).slice(0,3);
  var last=Object.keys(a.days).sort().pop();
  h+='<tr><td class="nm">'+esc(a.ag)+'</td><td style="text-align:left;font-size:.72rem;color:var(--mute)">'+esc(a.ce)+'</td><td class="tot">'+a.n+'</td><td style="text-align:left;font-size:.76rem">'+DNF[b2]+' ('+a.wd[b2]+')</td>'
   +'<td style="text-align:left;font-size:.72rem;color:var(--mute)">'+ds.map(function(d){return DN[eDow(d)]+" "+d.slice(8)+" "+MSH[+d.slice(5,7)-1]+" ("+a.days[d]+")"}).join(", ")+'</td><td style="font-size:.72rem;color:var(--mute)">'+esc(last||"-")+'</td></tr>'});
 h+='</tbody></table></div>'+(AG.length>25?'<div class="mnote">Showing the top 25 of '+AG.length+' agents with a sale in '+esc(mkName(mon))+'.</div>':"");
 if(rows.length<10)h+='<div class="mnote">Only '+rows.length+' sales in '+esc(mkName(mon))+', so the weekday pattern is direction, not a rule.</div>';
 h+='</div>';
 return h}
function dcNorm(){
 var o={},raw={};if(!LED.dc)return {by:o,raw:raw};
 (LED.dc.agents||[]).forEach(function(a){
  var k=mkey(a[0]);if(!k)return;var ce=ceNorm(a[2]);
  var key=k+"|"+String(a[1]||"").trim()+"|"+ce;o[key]=(o[key]||0)+(a[3]||0)});
 var d=LED.dc.dc||{};
 Object.keys(d).forEach(function(m){var k=mkey(m);if(!k)return;raw[k]=raw[k]||{};
  Object.keys(d[m]||{}).forEach(function(c){var ce=ceNorm(c);raw[k][ce]=(raw[k][ce]||0)+(d[m][c]||0)})});
 return {by:o,raw:raw}}
function eDcBlock(){
 var mon=EST.mon;
 var h='<div class="mbx"><div class="gh">\ud83d\udcc5 DC vs sales in '+esc(mkName(mon))+' <small>(DC from the Hub\u2019s own DC sheet, sales from the sales ledger, same month)</small></div>';
 if(!LED.dc){
  /* build 295b: the block used to sit on "loading" until someone pressed Load. Ask for it once, by itself. */
  if(!LED.dcErr&&!window.__estAutoLed){window.__estAutoLed=1;setTimeout(function(){try{ledLoad()}catch(e){}},400)}
  h+='<div class="mnote">'+(LED.dcErr?'DC read failed: '+esc(LED.dcErr):"DC sheet is loading.")+' <button class="mbtn" onclick="window.__estLed()">Load</button></div></div>';
  return h}
 var N=dcNorm(),dcm=N.raw,byk=N.by,ce=st.ce&&st.ce!=="All"?ceNorm(st.ce):"";
 var dmon=dcm[mon]||{},hasDc=false;
 Object.keys(dmon).forEach(function(c){if(!ce||c===ce)hasDc=true});
 if(!hasDc){h+='<div class="mnote">The DC sheet has no rows for '+esc(mkName(mon))+(ce?' in '+esc(ce):'')+'.</div></div>';return h}
 var rows=ledRows(),aggs={},slCe={},slTot=0,dcTot=0,dcCe={};
 rows.forEach(function(r){if(r.m!==mon)return;var o=aggs[r.ag]=aggs[r.ag]||{ag:r.ag,ce:r.ce,dc:0,sl:0};o.sl++;slTot++;slCe[r.ce]=(slCe[r.ce]||0)+1});
 Object.keys(byk).forEach(function(k){
  var p=k.split("|"),m=p[0];if(m!==mon)return;
  if(ce&&p[2]!==ce)return;
  var o=aggs[p[1]]=aggs[p[1]]||{ag:p[1],ce:p[2],dc:0,sl:0};o.dc+=byk[k];dcTot+=byk[k];dcCe[p[2]]=(dcCe[p[2]]||0)+byk[k]});
 h+='<div class="gt4"><div class="gw" style="--c:var(--p8)"><div class="big">'+dcTot+'</div><div class="t">DC done</div><div class="a">from the DC sheet</div></div>'
  +'<div class="gw" style="--c:var(--p4)"><div class="big">'+(LED.data?slTot:"-")+'</div><div class="t">Sales paid</div><div class="a">'+(LED.data?"from the sales ledger":"sales ledger not loaded")+'</div></div>'
  +'<div class="gw" style="--c:var(--p1)"><div class="big">'+(LED.data?(dcTot-slTot>0?"+"+(dcTot-slTot):dcTot-slTot):"-")+'</div><div class="t">DC without a sale</div><div class="a">'+(LED.data&&dcTot?Math.round(100*slTot/dcTot)+" in 100 DC became a sale":"-")+'</div></div>'
  +'<div class="gw" style="--c:var(--p3)"><div class="big">'+Object.keys(aggs).filter(function(a){return aggs[a].dc>0}).length+'</div><div class="t">Agents with a DC</div><div class="a">'+Object.keys(dcCe).length+' centres</div></div></div>';
 var ces={};Object.keys(dcCe).forEach(function(c){ces[c]=1});Object.keys(slCe).forEach(function(c){if(!ce||c===ce)ces[c]=1});
 h+='<div class="gh" style="margin-top:14px">By centre in '+esc(mkName(mon))+'</div><div class="mtw"><table data-nogt><thead><tr><th class="l">Centre</th><th>DC done</th><th>Sales paid</th><th>In 100 DC, sales</th></tr></thead><tbody>';
 Object.keys(ces).sort().forEach(function(c){var d=dcCe[c]||0,s=slCe[c]||0;
  h+='<tr><td class="l"><b>'+esc(c)+'</b></td><td>'+d+'</td><td>'+(LED.data?s:"-")+'</td><td>'+(LED.data&&d?Math.round(100*s/d):"-")+'</td></tr>'});
 h+='<tr><td class="l"><b>Total</b></td><td><b>'+dcTot+'</b></td><td><b>'+(LED.data?slTot:"-")+'</b></td><td><b>'+(LED.data&&dcTot?Math.round(100*slTot/dcTot):"-")+'</b></td></tr></tbody></table></div>';
 if(!LED.data){h+='<div class="mnote">Sales side needs the sales ledger. <button class="mbtn" onclick="window.__estLed()">Load sales ledger</button></div></div>';return h}
 var A=Object.keys(aggs).map(function(k){return aggs[k]}).sort(function(a,b){return (b.dc-b.sl)-(a.dc-a.sl)});
 h+='<div class="gh" style="margin-top:14px">Agent gap in '+esc(mkName(mon))+' <small>(DC done vs sales paid: the ones at the top finished appointments and no money came)</small></div>';
 h+='<div class="mtw"><table data-nogt><thead><tr><th class="l">Agent</th><th>Centre</th><th>DC done</th><th>Sales paid</th><th>Gap</th><th>In 100 DC, sales</th></tr></thead><tbody>';
 A.slice(0,15).forEach(function(o){var g=o.dc-o.sl;
  h+='<tr><td class="l"><b>'+esc(o.ag)+'</b></td><td>'+esc(o.ce||"-")+'</td><td>'+o.dc+'</td><td>'+o.sl+'</td><td'+(g>0?' style="color:var(--bad);font-weight:800"':'')+'>'+(g>0?"+"+g:g)+'</td><td>'+(o.dc?Math.round(100*o.sl/o.dc):"-")+'</td></tr>'});
 h+='</tbody></table></div>'+(A.length>15?'<div class="mnote">Showing the top 15 of '+A.length+' agents by gap.</div>':"");
 h+='<div class="mnote">DC comes from the DC sheet (one row per DC: month, name, centre). Sales come from the sales ledger on the payment date. If the DC sheet is filled late for this month, its DC count reads low.</div>';
 h+='</div>';
 return h}
function prsMonth(m){
 if(typeof prs==="undefined"||!m)return;
 prs.busy=true;prs.err="";
 try{GSR().withSuccessHandler(function(d){prs.busy=false;prs.data=d;if(st.on&&st.mode==="est")renderEst()})
  .withFailureHandler(function(e){prs.busy=false;prs.err=String((e&&e.message)||e);if(st.on&&st.mode==="est")renderEst()})
  .getProspectData({month:m})}catch(e){prs.busy=false;prs.err=String((e&&e.message)||e)}
}

function renderEstIn(){
 /* build 335 (2 Jan): while the first server load is in flight the page shows only the grey
    skeleton - any render before then used to paint the "files abhi upload nahi hue" text. */
 if(document.body.classList.contains("mccCold")){try{root.innerHTML='<div class="mccsk"><div class="sk w40"></div><div class="skrow"><div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div></div><div class="sk tall"></div></div>'}catch(e){}return}
 eGlCss(); /* b177: tile CSS (.gt4/.gw/.big/.t/.a) is injected by eGlCss, which only eGlance called; the no-report-file paths return before eGlance, so the tiles rendered unstyled. */
 if(!EST.css){EST.css=1;var sx=document.createElement('style');sx.textContent='#mcc.mEst .mins{display:block}#mcc.mEst .mins b,#mcc.mEst .mins small{display:block}#mcc.mEst .mins small{margin-top:3px}#mcc.mEst .mins.act b{display:inline}#mccmodal .mk span,#mccmodal .mk small{display:block}#mccmodal .mk span{margin-top:3px;font-size:.76rem;font-weight:700;color:var(--mute)}#mccmodal .mk small{font-size:.7rem;color:var(--mute)}#mcc.mEst .etp{display:none}#mcc.mEst .ewi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:4px 0 10px}@media(max-width:1100px){#mcc.mEst .ewi{grid-template-columns:1fr}}#mcc.mEst .ewc{border:1px solid var(--line);border-radius:14px;padding:14px 16px;background:color-mix(in srgb,var(--p3) 6%,var(--card));min-width:0}#mcc.mEst .ewc.ewcg{background:color-mix(in srgb,var(--p4) 8%,var(--card))}#mcc.mEst .ewl{font-size:.7rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);line-height:1.35}#mcc.mEst .ewn{font-size:1.9rem;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin:6px 0 2px}#mcc.mEst .ewd{font-size:.78rem;line-height:1.45;color:var(--mute)}#mcc.mEst .etp.on{display:block;animation:etIn .28s cubic-bezier(.2,.7,.3,1)}@keyframes etIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}#mcc.mEst #estTabs{margin:2px 0 18px}#mcc.mEst .evh{position:relative;margin:0 0 16px;padding:26px 30px 22px;border-radius:20px;border:1px solid var(--line);overflow:hidden;background:radial-gradient(120% 150% at 100% 0%,color-mix(in srgb,var(--c,var(--p1)) 16%,transparent),transparent 62%),linear-gradient(180deg,var(--card),color-mix(in srgb,var(--c,var(--p1)) 5%,var(--card)));box-shadow:0 22px 45px -32px rgba(17,24,39,.5),inset 0 1px 0 rgba(255,255,255,.6)}#mcc.mEst .evh:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:linear-gradient(180deg,var(--c,var(--p1)),transparent 88%)}#mcc.mEst .evt{display:flex;align-items:center;gap:14px;flex-wrap:wrap}#mcc.mEst .evlab{font-size:.66rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--mute)}#mcc.mEst .evrow{display:flex;align-items:flex-end;gap:28px;flex-wrap:wrap;margin:12px 0 4px}#mcc.mEst .evhs .evnum{font-size:2.7rem}#mcc.mEst .evhs .evside{flex:1 1 320px;min-width:0}#mcc.mEst .evhs .evnote{max-width:none}#mcc.mEst .evhs{padding:20px 24px 18px}#mcc.mEst .evnum{font-size:4.5rem;line-height:.9;font-weight:800;letter-spacing:-.045em;font-variant-numeric:tabular-nums;color:var(--ink);animation:evSettle .55s cubic-bezier(.2,.7,.3,1)}#mcc.mEst .evnum small{display:block;font-size:.7rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);margin-top:8px}#mcc.mEst .evside{padding:0 0 8px 26px;border-left:1px solid var(--line)}#mcc.mEst .evnum2{font-size:1.85rem;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.1}#mcc.mEst .evnote{font-size:.76rem;color:var(--mute);margin-top:4px;max-width:34ch;line-height:1.45}@keyframes evSettle{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}#mcc.mEst .evm{position:relative;height:10px;border-radius:99px;background:color-mix(in srgb,var(--ink) 9%,transparent);margin:16px 0 6px}#mcc.mEst .evm i{display:block;position:absolute;left:0;top:0;bottom:0;border-radius:99px;width:0;background:linear-gradient(90deg,color-mix(in srgb,var(--c,var(--p1)) 40%,transparent),var(--c,var(--p1)));animation:evFill .9s cubic-bezier(.2,.7,.3,1) forwards}#mcc.mEst .evm u{position:absolute;top:-5px;bottom:-5px;width:2px;background:var(--ink);opacity:.5;border-radius:2px}@keyframes evFill{to{width:var(--w)}}#mcc.mEst .evmlab{display:flex;justify-content:space-between;font-size:.7rem;font-weight:700;color:var(--mute);letter-spacing:.03em}#mcc.mEst .evmean{margin:16px 0 0;font-size:1.06rem;line-height:1.5;font-weight:800;color:var(--ink);letter-spacing:-.01em}#mcc.mEst .evsup{font-size:.84rem;line-height:1.6;color:var(--mute)}#mcc.mEst .evsup p{margin:6px 0 0}#mcc.mEst .evsup b{color:var(--ink);font-weight:700}#mcc.mEst .mbx,#mcc.mEst .mrec,#mcc.mEst .etb,#mcc.mEst .mk{border-radius:16px;border:1px solid var(--line);box-shadow:0 16px 34px -30px rgba(17,24,39,.45),inset 0 1px 0 rgba(255,255,255,.5)}#mcc.mEst .mk b{font-size:1.5rem;letter-spacing:-.03em;font-variant-numeric:tabular-nums}#mcc.mEst .esec{margin-top:22px}';document.head.appendChild(sx)}
 root.classList.add('mEst');
 var M=EST.m=eModel();M=eFixExp(M);EST.m=M;var X=EST.x=eExtra(M),T=eTargets();
 window.__estSave=function(){
  var btn=document.getElementById("estSaveBtn"),msg=document.getElementById("estUpMsg");
  function say(t,bad,busy){if(msg){msg.style.display="inline";msg.style.color=bad?"var(--p6)":"var(--p4)";msg.textContent=t}else if(!busy)alert(t)}
  if(window.__estSaving){say("Saving\u2026 wait for the last save to finish.",1);return}
  var rows=[];
  try{
   var _s=ceStats(M,X),CL=_s.CL,by=_s.by;
   var all=CL.map(function(o){return o.ce});(M.keys||[]).forEach(function(k){if(all.indexOf(k)<0)all.push(k)});
   all.sort(function(a,b){return String(a).localeCompare(String(b))});
   var LR=window.__LR||null;
   var ledAll=(typeof LED==="object"&&LED&&LED.data)?ledRows().filter(function(r){return r.m===EST.mon}):[];
   var monLab=eMonName(EST.mon),hasRep=!!(D.leads&&D.leads.length);
   rows.push(["Infinity Hub \u00b7 Estimate & Gaps"]);
   rows.push(["Saved at",new Date().toISOString(),"Month",monLab,"View",ceLabel(),"Data period",(hasRep?(D.period||"-"):"no report files"),"Latest data day",(M.td&&M.td!=="0000"?M.td:"-"),"Source","report files + Sales Report sheet"]);
   rows.push([]);
   rows.push(["Centre","Sales in report files","Expected","Gap","Judged","Sales in Sales Report ("+monLab+")","Leads came in","Reached","Never touched","Worst step","Sales short of normal"]);
   var TT={act:0,exp:0,led:0,leads:0,touch:0,never:0};
   all.forEach(function(ce){
    var b=by[ce]||null,l=(LR&&LR.by)?LR.by[ce]:null,g=null;try{g=eCeGap(M,ce)}catch(e){g=null}
    var act=b?b.act:0,exp=b?b.exp:0,led=ledAll.filter(function(r){return r.ce===ce}).length;
    TT.act+=act;TT.exp+=exp;TT.led+=led;
    if(l){TT.leads+=(+l.leads||0);TT.touch+=(+l.touched||0);TT.never+=(+l.never||0)}
    rows.push([ce,act,eF1(exp),eF1(act-exp),((b&&exp>=3)?"yes":"no"),led,l?l.leads:"",l?l.touched:"",l?l.never:"",(g&&g.top)?(g.top.from+" \u2192 "+g.top.to):"",(g&&g.top)?eF1(g.top.behind):""]);
   });
   rows.push(["All centres",TT.act,eF1(TT.exp),eF1(TT.act-TT.exp),"",TT.led,TT.leads,TT.touch,TT.never,"",""]);
  }catch(e){say("Could not build the rows: "+e,1);return}
  if(rows.length<5){say("Nothing to save yet - this month's numbers have not loaded.",1);return}
  window.__estSaving=1;if(btn)btn.disabled=true;say("Saving "+fn0(rows.length)+" rows\u2026",0,1);
  var t=sessionStorage.getItem("ap.tok");
  fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"saveEstimate",args:[t,{rows:rows}]})})
   .then(function(r){return r.json()})
   .then(function(j){
    window.__estSaving=0;if(btn)btn.disabled=false;
    if(!j||!j.ok){say("Save failed: "+((j&&j.error)||"no reply from the server"),1);return}
    var v=j.v||{};say("Saved to \u201c"+(v.tab||"Estimate & Gaps")+"\u201d - "+fn0(v.rows||rows.length)+" rows at "+new Date().toLocaleTimeString()+".",0);
   })
   .catch(function(e){window.__estSaving=0;if(btn)btn.disabled=false;say("Save failed: "+e,1)});
 };
 if(!ROSTER.length&&baseTries<3){baseTries++;ensureBase(function(){if(fun.base&&fun.base.centres&&fun.base.centres.length){setRoster(fun.base.centres.slice());if(st.on&&st.mode==="est")renderEst()}})}
 if(!T&&!EST.tg){EST.tg=1;try{loadFun();var tries=0,iv=setInterval(function(){tries++;if(!st.on||st.mode!=="est"||tries>25){clearInterval(iv);return}if(funReady()){clearInterval(iv);renderEst()}},1200);
  /* build 313i: on a warm open the funnel is already in memory, but the page still waited
     for the first 1.2 s interval tick - that was most of the 607 ms. Render at once when ready. */
  try{if(funReady()){clearInterval(iv);renderEst()}}catch(e){}
 }catch(e){}}
 var h='<div class="mhd"><h2>\ud83d\udd2e Estimate &amp; Gaps \u00b7 '+esc(ceLabel())+' <button class="mbtn" onclick="window.__estSave()" id="estSaveBtn" style="vertical-align:middle;margin-left:8px;font-size:.72rem;padding:4px 10px;font-weight:600">\ud83d\udcbe Save to Sheet</button><span id="estUpMsg" style="display:none;font-size:.75rem;margin-left:8px"></span><button class="mbtn" data-pop="est:help" style="vertical-align:middle;margin-left:8px;font-size:.72rem;padding:4px 10px;font-weight:600">How to read this page</button><small>What your own numbers say should happen, what really happened, and where it breaks. The numbers come from your own sheets: the report files you mail, the Sales Report sheet and the DC sheet.</small></h2></div>'
 +'<!--EHERO-->'+'<div class="mfbar" style="grid-template-columns:repeat(5,minmax(0,1fr))"><div class="mfttl">Report filters</div><div class="mff"><label for="estCe">\ud83c\udfe2 Centre</label><select id="estCe">'+ceOpts()+'</select></div>'
 +'<div class="mff"><label for="estMo">\ud83d\uddd3\ufe0f Month</label><select id="estMo">'+estMoOpts()+'</select></div>'
  +'<div class="mff"><label>\ud83d\udcc5 Latest data day</label><div class="mfro">'+esc(M.td&&M.td!=="0000"?M.td:"-")+'</div></div>'
 +'<div class="mff"><label>\ud83d\udcc2 Data period</label><div class="mfro">'+(D.leads.length?esc(D.period||"-"):"no files yet")+'</div></div></div>';
 if(!D.leads.length&&!Object.keys(DC).length){
  /* build 312q: loading ke waqt filter row chhupi rehti thi par usme "All centres - 0 leads" aur
     ek month ka naam dikh raha tha. Ab wahan grey shimmer hai - koi adhoora number nahi, koi
     "reading..." text nahi. */
  root.innerHTML=h.split('<!--EHERO-->')[0]
   +'<div class="mfbar" style="grid-template-columns:repeat(5,minmax(0,1fr))"><div class="mfttl">Report filters</div>'
   +'<div class="mff"><label>\ud83c\udfe2 Centre</label><div class="mfro"><span class="hubsk"></span></div></div>'
   +'<div class="mff"><label>\ud83d\uddd3\ufe0f Month</label><div class="mfro"><span class="hubsk"></span></div></div>'
   +'<div class="mff"><label>\ud83d\udcc5 Latest data day</label><div class="mfro"><span class="hubsk"></span></div></div>'
   +'<div class="mff"><label>\ud83d\udcc2 Data period</label><div class="mfro"><span class="hubsk"></span></div></div></div>'
   +'<div style="padding:6px 2px 14px"><div class="hubsk tall" style="width:46%;margin-bottom:10px"></div><div class="hubsk" style="width:88%;margin-bottom:8px"></div><div class="hubsk" style="width:72%;margin-bottom:8px"></div><div class="hubsk" style="width:80%"></div></div>';wireEst();
  try{if(!window.__estRetry){window.__estRetry=1;setTimeout(function(){window.__estRetry=0;try{if(!Object.keys(DC).length&&typeof mccServerLoad==="function"){mccServerLoad(function(){try{renderEst()}catch(e){}})}}catch(e){}},3000)}}catch(e){}
  return}
 if(!D.leads.length){var _repMs=(EST.repMonths||[]),_noRep=_repMs.indexOf(EST.mon)<0;
  var _mo='<div class="mnote" style="margin:-4px 2px 12px">The Month filter holds '+((EST.months||[]).length)+' months, from '+esc(eMonName(EST.months[EST.months.length-1]||EST.mon))+' back to '+esc(eMonName(EST.months[0]||EST.mon))+'. Months marked "reports + ledger" have your report files; the rest have sales ledger and DC data only.</div>';
  /* build 313n (Vikas, 1 Jan): the banner Vikas saw renders from THIS branch - the page with no report-file rows at all. 313m only touched the full-report branch below, so the old contradictory line kept showing. Same approved text, now in the branch that actually renders. */
  var _note=_noRep?('<div class="mins"><b>No report files for '+esc(eMonName(EST.mon))+'</b><small>Your report files cover '+esc(_repMs.map(eMonName).join(", ")||"no month")+'. For '+esc(eMonName(EST.mon))+' only the sales ledger and the DC sheet have data, so the estimate, funnel and team blocks are hidden instead of showing numbers from another month.</small></div>'):((st.ce==="All")?('<div class="mins"><b>'+esc(eMonName(EST.mon))+' ke report files abhi upload nahi hue</b><small>Neeche ke blocks Sales Report, DC sheet aur Prospect sheet se estimate kiye gaye hain (har block par likha hai).</small></div>'):('<div class="mbx"><h3>\ud83d\udcc2 No files for '+esc(ceLabel())+' yet</h3><div class="mnote" style="margin:0">This page uses the same report files as the 360 Report. Drop them there first.</div></div>'));
  root.innerHTML=h+_mo+_note+eSafe(eLedger,M)+eSafe(eDcBlock);wireEst();return}
 /* ---- 0. WHAT THIS PAGE SAYS (plain words) ---- */
 var apN=(M.snTot&&M.snTot.dc)?M.snTot.dc:((X.st&&X.st.length>2)?X.st[2].c:null),unp=X.dcNoSale.length,slN=(M.snTot?M.snTot.act:(M.dated.length?M.win.month.act:M.totSales));
 var apN=(M.snTot&&M.snTot.dc)?M.snTot.dc:((X.st&&X.st.length>2)?X.st[2].c:null),unp=X.dcNoSale.length,slN=(M.snTot?M.snTot.act:(M.dated.length?M.win.month.act:M.totSales)),noSale=(apN!=null?Math.max(0,apN-slN):null);
 var hasRep=!!((M.dated&&M.dated.length)||(M.apK&&M.apK.length));
 var hero=!hasRep?('<div class="eliner"><b>📌 '+esc(eMonName(EST.mon))+', '+esc(ceLabel())+':</b> no report files for this centre in the new format yet - so the sales and DC numbers below come from your Sales Report sheet and the DC sheet. <span style="color:var(--mute)">Nothing is hidden; the appointment and funnel blocks need this centre\'s report files.</span></div>'):('<div class="eliner"><b>📌 '+esc(eMonName(EST.mon))+', '+esc(eRepLabel(M))+':</b> '+(apN!=null?(fn0(apN)+' appointments in your report files. '+fn0(slN)+' sales paid in the Sales Report.'):(fn0(slN)+' sales so far.'))+' <span style="color:var(--mute)">The DC sheet shows '+fn0(unp)+' appointments still unpaid; biggest reason Pitch not done.</span></div>');
 var three='<div class="etb"><div class="ehk">In short - 3 things to tell the boss</div><ol>';
 three+='<li><b>'+fn0(slN)+' sales from '+fn0(apN!=null?apN:0)+' appointments.</b>'+(noSale!=null?(' '+fn0(noSale)+' of those appointments have not turned into a sale yet - about '+Math.round(100*noSale/(apN||1))+' in every 100 appointments.'):'')+' <span style="color:var(--mute);font-size:.86rem">(both from your report files)</span></li>';
 var bkt=Object.keys(WHY).map(function(k){return {k:k,n:X.RC[k]||0}}).filter(function(o){return o.n}).sort(function(a,b){return b.n-a.n}).map(function(o){return esc(WHY[o.k][0])+' '+o.n}).join(', ');
 var topK=null,topN=0;Object.keys(WHY).forEach(function(k){var n=X.RC[k]||0;if(n>topN){topN=n;topK=k}});
 if(topK)three+='<li><b>The DC sheet lists '+fn0(unp)+' appointments with no payment yet.</b> <span style="color:var(--mute);font-size:.86rem">(a different sheet from the report files, so this is not the '+fn0(noSale)+' above)</span> Reasons: '+bkt+'. Biggest: <b>'+esc(WHY[topK][0])+' - '+topN+'</b>. Do this: '+esc(WHY[topK][1])+'</li>';
 if(M.best&&M.best.top){var bt=M.best.top;var ownP=Math.round(100*bt.own),norP=Math.round(100*bt.norm);three+='<li><b>Talk to '+esc(eNameOf(M.best.rm))+' first.</b> '+(ownP===0?'None of the people at \u201c'+esc(bt.from)+'\u201d have reached \u201c'+esc(bt.to)+'\u201d yet':'Only '+ownP+' in 100 move from \u201c'+esc(bt.from)+'\u201d to \u201c'+esc(bt.to)+'\u201d')+', against your normal '+norP+' in 100 - about '+eF1(bt.behind)+' sales behind. Do: '+esc(ACT[bt.k])+'</li>'}
 else if(X.leak)three+='<li><b>Fix the step into '+esc(X.leak.n)+'.</b> Only '+Math.round(100*X.leak.conv)+' in 100 get there.</li>';
 if(!hasRep)three='';three+='</ol></div>';
 var _sr=(LED.data?ledRows():[]).filter(function(r){return r.m===EST.mon&&(st.ce==="All"||r.ce===st.ce)}).length;
 var apRep=(typeof D!=="undefined"&&D&&D.apS)?D.apS.d:null;
 var _rfSl=0;M.rowsAll.forEach(function(r){_rfSl+=(r.month&&r.month.act)||0});
 var _rfDc=(X.st&&X.st.length>2)?X.st[2].c:0;
 var apPaid=(typeof D!=="undefined"&&D&&D.apS&&D.apS.c!=null)?D.apS.c:null;
 var apTail=(apPaid!=null)?(", "+fn0(apPaid)+" of them paid so far"):"";
 var recRows=[[fn0(_sr),"Sales paid this month in the Sales Report (any lead, even one that came in months ago)","360 KPI: Sales Report"],[fn0(M.totSales),"Leads in your report files marked sold","360 KPI: Sales (period leads)"],[fn0(_rfSl),"Of those, payment date falls in "+eMonName(EST.mon),"report files: funnel block"],[fn0(_rfDc),"Appointments done for the leads in these report files","report files: funnel block"],[fn0(apRep!=null?apRep:"-"),"Attended this month in the appointment report"+apTail,"360 KPI: Appointments"]];
 var rec="<div class=\"mbx mrec\" style=\"padding:10px 12px\"><div class=\"gh\" style=\"margin:0 0 4px\">Same sales, counted different ways <small>- all of these are right</small></div><table data-nogt style=\"width:100%;border-collapse:collapse;font-size:.86rem\">"+recRows.map(function(r){return "<tr><td style=\"padding:3px 12px 3px 0;text-align:right;font-weight:800;white-space:nowrap;border-bottom:1px solid var(--line)\">"+r[0]+"</td><td style=\"padding:3px 12px 3px 0;border-bottom:1px solid var(--line);text-align:left\">"+esc(r[1])+"</td><td style=\"padding:3px 0;color:var(--mute);border-bottom:1px solid var(--line)\">"+esc(r[2])+"</td></tr>"}).join("")+"</table><div class=\"mnote\" style=\"margin:6px 0 0\">The estimate and the verdict use "+fn0(slN)+" sales paid (Sales Report) against "+fn0(apN!=null?apN:0)+" appointments (report files), at your own Sep-Nov rate. The funnel block below is the report files\u2019 own count ("+fn0(_rfDc)+" appointments, "+fn0(_rfSl)+" sales marked) - a narrower view, not the money total.</div></div>";
 hero=hero+rec;var heroFull=hero;
 h=h.replace('<!--EHERO-->','');
 /* ---- 1. SUMMARY ---- */
 var b=M.best,ban;
 if(b&&b.top){var s=b.top;ban='<div class="mins r" data-pop="est:rm:'+encodeURIComponent(b.rm)+'" style="cursor:pointer"><b>\ud83c\udfaf Biggest gap right now: '+esc(eNameOf(b.rm))+' at '+esc(s.from)+' \u2192 '+esc(s.to)+'</b><small>'+Math.round(100*s.own)+'% of '+fn0(s.den)+' moved on, against your own team normal of '+Math.round(100*s.norm)+'%. About '+eF1(s.behind)+' sales behind normal. <b>What to do:</b> '+esc(ACT[s.k])+'</small></div>'}
 else ban='<div class="mins g"><b>\ud83c\udfaf No stage is clearly behind your own normal right now</b><small>Either everyone is close to the team normal, or stages have fewer than '+MINN+' leads or calls to judge.</small></div>';
 var thin=(M.totSales<30?'<div class="mins"><b>\u26a0\ufe0f Thin sample: only '+M.totSales+' sales in this data ('+M.activeDays+' working days)</b><small>Your normal rates can move a lot from one sale. Read estimates as direction, not as a promise. Stages with fewer than '+MINN+' leads or calls are not judged.</small></div>':"");
 var kp="";
 if(M.dated.length){["today","week","month"].forEach(function(w){var x=M.win[w],col=x.gap<-0.05?"var(--p6)":x.gap>0.05?"var(--p4)":"var(--p7)";
  kp+='<div class="mk" style="--c:'+col+';cursor:pointer" data-pop="est:win:'+w+'"><div class="mce">'+(w==="today"?"\ud83d\udcc6":w==="week"?"\ud83d\udcc5":"\ud83d\uddd3\ufe0f")+'</div><b>'+x.act+' <span style="display:inline;font-size:.8rem;color:var(--mute)">actual</span></b><span>'+eWinName(w)+' \u00b7 expected '+eF1(x.exp)+'</span><small>Gap '+eSg(x.gap)+(x.pct!=null?' ('+(x.pct>=0?"+":"\u2212")+Math.abs(Math.round(x.pct))+'%)':'')+(x.expD!=null?' \u00b7 from DCs: '+eF1(x.expD):'')+'</small></div>'});
  kp+='<div class="mk" style="--c:var(--p3);cursor:pointer" data-pop="est:proj"><div class="mce">\ud83d\udd2d</div><b>'+(M.proj==null?"-":eF1(M.proj))+'</b><span>Projected month end</span><small>If the pace so far continues</small></div>';
  kp+='<div class="mk" style="--c:var(--p8);cursor:pointer" data-pop="est:pend"><div class="mce">\u23f3</div><b>'+eF1(X.proj)+'</b><span>More sales from pending prospects</span><small>'+fn0(X.pU+X.pC+X.pD)+' open prospects</small></div>';
  kp='<div class="mkp">'+kp+'</div>'}
 else kp='<div class="mins"><b>\ud83d\udcc5 Expected vs actual by day needs a fresh drop</b><small>The saved data for this centre has no day-by-day calls or payment dates yet. The owner drops the report files once on the 360 Report page and this fills in. Stage and prospect sections below already work.</small></div>';
 var sumBox='<div class="mbx"><h3>\ud83e\uddfe Summary</h3><div class="mnote" style="margin:0;font-size:.84rem;color:var(--ink)">'+esc(ceLabel())+' has '+fn0(M.totLeads)+' leads, '+fn0(M.totSales)+' sales ('+pc(M.totSales,M.totLeads)+'). '+(M.dated.length?'This month so far: '+M.win.month.act+' sales against '+eF1(M.win.month.exp)+' expected from the calls made'+((M.dated.length<M.keys.length)?' in your report files ('+esc(M.dated.join(", "))+')':'')+' ('+(M.win.month.gap>=0?"on or above":"below")+' your own normal). ':'')+(X.leak?'The biggest leak in the funnel is the step into <b>'+esc(X.leak.n)+'</b> ('+Math.round(100*X.leak.drop)+'% lost on the way). ':'')+fn0(X.dcNoSale.length)+' DCs have not turned into a sale yet and '+fn0(X.never.length)+' prospects were never touched.</div></div>';
 /* ---- 2. EXPECTED vs ACTUAL ---- */
 var evBox="";
 if(M.dated.length){
  var capOf={};M.list.forEach(function(g){capOf[g.rm]=g.cap});
  var tgtNote='';
  if(T&&T.any){var tp=M.list.filter(function(g){return T.tgt[nm(g.rm)]}).map(function(g){var t=T.tgt[nm(g.rm)];return '<tr class="ck" data-pop="est:rm:'+encodeURIComponent(g.rm)+'"><td class="l"><b>'+esc(g.rm)+'</b></td><td>'+t+'</td><td><b>'+g.sales+'</b></td><td>'+Math.round(100*g.sales/t)+'%</td></tr>'});var tt=0,ts=0;M.list.forEach(function(g){var t=T.tgt[nm(g.rm)];if(t){tt+=t;ts+=g.sales}});EST.tp=tp;tgtNote='<h3 style="margin:14px 0 8px;font-size:.95rem">Against the Prospect-sheet target <small>(only where a target exists)</small></h3><div class="mnote" style="margin:0 0 8px">Targets found for '+tp.length+' counsellors: <b>'+tt+'</b> in total against <b>'+ts+'</b> sales so far ('+Math.round(100*ts/(tt||1))+'%). Top 10 shown, click \u201cSee all\u201d for the rest.</div>'+(tp.length?eTbl(["Counsellor","Target","Sales so far","Achieved"],tp.slice(0,10)):'')+'<div style="margin-top:8px"><button class="mbtn" data-pop="est:tgt">See all '+tp.length+'</button></div>'}
  else tgtNote='<div class="mnote">Targets: '+(T?'no target figures were found in the Prospect sheets for these centres':'Prospect-sheet targets are still loading')+'. The \u201cExpected\u201d above is based on your own history (connected calls \u00d7 your own sales per connected call), not on a target.</div>';
  var evBox='<div class="mbx"><h3>\ud83d\udcca Should have vs actually got <small>(percent = the sales you got as a share of what should have come)</small></h3>'
  +'<div class="mnote" style="margin:0 0 10px;font-size:.84rem;color:var(--ink)">Below 100% means fewer sales than your own numbers say should have come. Where nothing was expected yet, the cell shows a dash instead of 0%.</div>'
  +'<h3 style="margin:6px 0 8px;font-size:.95rem">Overall <small>('+esc(eRepLabel(M))+')</small></h3>'+eWinGroup(M,function(){return eRepLabel(M)},"Overall")
  +(M.keys.length>1?'<h3 style="margin:16px 0 8px;font-size:.95rem">By centre <small>(all '+M.keys.length+' centres, tap a row for detail)</small></h3>'+eCePct(M,X):"")
  +'<h3 style="margin:16px 0 8px;font-size:.95rem">By TL (Captain Counsellor)'+((M.dated.length<M.keys.length)?' <small>(report files: '+esc(M.dated.join(", "))+')</small>':'')+'</h3>'+eWinGroup(M,function(r){return r.cap&&r.cap!=="-"?r.cap:"No TL listed"},"TL")
  +'<h3 style="margin:16px 0 8px;font-size:.95rem">By person <small>(click a row)'+((M.dated.length<M.keys.length)?' \u00b7 report files: '+esc(M.dated.join(", ")):'')+'</small></h3>'+eWinGroup(M,function(r){return r.rm},"Counsellor",1).replace(/<tr><td class="l"><b>([^<]*)<\/b>/g,function(m,n){return '<tr class="ck" data-pop="est:rm:'+encodeURIComponent(n.replace(/&amp;/g,"&"))+'"><td class="l"><b>'+n+'</b>'})
  +'<div class="mnote">Expected = connected calls in the window \u00d7 the centre\u2019s own sales per connected call over all its data. \u201cToday\u201d is the latest data day, '+esc(M.td)+', not the calendar day. Week = Monday to the latest data day.'+(M.undated.length?' Not included (saved before day-level data existed): '+esc(M.undated.join(", "))+' - that is why their rows show a dash instead of a percent.':(M.dated.length<M.keys.length?' Only '+esc(M.dated.join(", "))+' has report files for this month, so only that centre has a should-have. The other centres have no call or payment dates in the saved 360 data yet, so a percent would be made up - their DC and sales numbers are in the By centre table and in section 3.':''))+'</div>'+tgtNote+'</div>'}
 /* ---- 3. FUNNEL ---- */
 var fx=X.st.map(function(f,i){var w=X.n?Math.max(3,100*f.c/X.n):0;var isLeak=X.leak&&X.leak.n===f.n;return '<div class="mfnr" style="cursor:pointer" data-pop="est:fun:'+i+'"><span class="mfl" style="width:190px">'+esc(f.n)+'</span><span class="mfb" style="width:'+w+'%;max-width:55%;background:'+(isLeak?"var(--p6)":"var(--p2)")+'"></span><b>'+fn0(f.c)+'</b><span class="mmu" style="width:150px;text-align:right">'+(f.conv==null?"":Math.round(100*f.conv)+"% moved on \u00b7 "+(isLeak?"\ud83d\udd34 ":"")+Math.round(100*f.drop)+"% lost")+'</span></div>'}).join("");
 var funBox='<div class="mbx"><h3>\ud83d\udd3b Funnel: Prospects \u2192 Call \u2192 DC \u2192 Sales <small>(click a step)</small></h3>'+(M.apK.length?fx+'<div class="mnote">Prospects = leads in the report files'+(M.apK.length<M.keys.length?' for centres that have an appointment file ('+esc(M.apK.join(", "))+')':'')+'. Called = at least one connected call. DC done = appointment completed (appointment file). The red step is where the biggest share is lost.</div>'
  +'<div class="mkp" style="margin-top:8px"><div class="mk" style="--c:var(--p3)"><b>'+eF1(X.proj)+'</b><span>Projected sales from pending prospects</span><small>'+fn0(X.pU)+' untouched \u00b7 '+fn0(X.pC)+' called, no DC \u00b7 '+fn0(X.pD)+' DC done, open</small></div></div>':'<div class="mempty">No appointment file found, so the DC step is missing. Drop the appointment report.</div>')+'</div>';
 /* ---- 4. PROSPECT QUALITY ---- */
 var qpill=function(q){return q==="good"?'<span class="mpl g">good</span>':q==="weak"?'<span class="mpl r">weak</span>':q==="thin"?'<span class="mpl b">too few</span>':'<span class="mpl y">normal</span>'};
 var srows=X.src.map(function(o){return '<tr class="ck" data-pop="est:src:'+encodeURIComponent(o.src)+'"><td class="l"><b>'+esc(o.src)+'</b></td><td>'+fn0(o.n)+'</td><td>'+o.dc+'</td><td>'+Math.round(100*o.r)+'%</td><td>'+o.sales+'</td><td>'+qpill(o.q)+'</td></tr>'});
 var prow=X.ppl.map(function(o){return '<tr class="ck" data-pop="est:leads:'+encodeURIComponent(o.rm)+'"><td class="l"><b>'+esc(o.rm)+'</b></td><td>'+fn0(o.n)+'</td><td>'+o.dc+'</td><td>'+Math.round(100*o.r)+'%</td><td>'+o.sales+'</td><td>'+o.nt+'</td><td>'+qpill(o.q)+'</td></tr>'});
 var lk=function(t,a,c,col){return '<div class="mk" style="--c:'+col+';cursor:pointer" data-pop="est:list:'+a+'"><b>'+fn0(c)+'</b><span>'+t+'</span></div>'};
 var qBox='<div class="mbx"><h3>\ud83e\uddf2 Prospect quality <small>(good = more of its leads reach a DC than your own average of '+Math.round(100*X.pr)+'%)</small></h3><div class="mkp">'+lk("Never touched","never",X.never.length,"var(--p1)")+lk("Called, no DC","nodc",X.noDC.length,"var(--p8)")+lk("DC done, no sale","dcns",X.dcNoSale.length,"var(--p6)")+'</div>'
  +'<div class="mgrid2"><div><h3 style="margin:0 0 8px;font-size:.95rem">By source</h3>'+eTbl(["Source","Leads","DC","Lead\u2192DC","Sales","Quality"],srows)+'</div><div><h3 style="margin:0 0 8px;font-size:.95rem">By person <small>(quality of the leads they were given)</small></h3>'+eTbl(["Person","Leads","DC","Lead\u2192DC","Sales","Never touched","Quality"],prow)+'</div></div>'
  +'<div class="mnote">Both tables scroll - the full list is inside, nothing is cut off. Good/weak uses your own average with a normal swing allowance, so small groups stay \u201cnormal\u201d. Groups under '+MINN+' leads are not judged. Area/pincode is not in the report files, so quality by area is not possible yet.</div></div>';
 /* ---- 5. PERSON PATTERN ---- */
 var pbox;
 if(!M.dated.length)pbox='<div class="mbx"><h3>\ud83d\udcc6 Person-wise pattern</h3><div class="mempty">Needs payment dates. Drop a fresh set of report files and this fills in.</div></div>';
 else{var order=[1,2,3,4,5,6,0];var hd=["Person"].concat(order.map(function(d){return DN[d]+' <span class="mmu">('+(M.dcount[d]||0)+'d)</span>'})).concat(["Best day","Weak day","Trend","Total"]);
  var prw=M.pat.map(function(p){var mx=Math.max.apply(null,p.n),act=order.filter(function(d){return M.dcount[d]}),mn=Math.min.apply(null,act.map(function(d){return p.n[d]})),bd=order.filter(function(d){return p.n[d]===mx&&mx>0}).map(function(d){return DN[d]}).join(", "),wd=act.filter(function(d){return p.n[d]===mn}).map(function(d){return DN[d]}).join(", "),t=X.trend[p.rm]||[0,0];
   return '<tr><td class="l"><b>'+esc(p.rm)+'</b></td>'+order.map(function(d){var v=p.n[d];return '<td'+(v?' class="ck" data-pop="est:cell:'+encodeURIComponent(p.rm)+':'+d+'" style="cursor:pointer;background:color-mix(in srgb,var(--p4) '+Math.min(60,15+v*15)+'%,transparent);font-weight:800"':' class="mmu"')+'>'+(v||"\u00b7")+'</td>'}).join("")+'<td class="l">'+(p.tot>=2?esc(bd):'<span class="mmu">too few</span>')+'</td><td class="l">'+(p.tot>=2&&wd&&wd!==bd?esc(wd):'<span class="mmu">-</span>')+'</td><td>'+(p.tot>=2?(t[1]>t[0]?'<span class="mgd">\u25b2</span>':t[1]<t[0]?'<span class="mbd">\u25bc</span>':'\u25ac')+' '+t[0]+'\u2192'+t[1]:'<span class="mmu">-</span>')+'</td><td><b>'+p.tot+'</b></td></tr>'});
  pbox='<div class="mbx"><h3>\ud83d\udcc6 Person-wise pattern <small>(sales by weekday, click a number to see the leads)</small></h3>'+(M.patTot<30?'<div class="mins"><b>\u26a0\ufe0f Thin sample: '+M.patTot+' sales over '+M.activeDays+' working days</b><small>Each weekday has been seen only '+Math.min.apply(null,Object.keys(M.dcount).map(function(d){return M.dcount[d]}))+'\u2013'+Math.max.apply(null,Object.keys(M.dcount).map(function(d){return M.dcount[d]}))+' times, so this shows what happened, not a rule. It firms up as more weeks are dropped in.</small></div>':'')+(prw.length?eTbl(hd,prw):'<div class="mempty">No dated sales in this data.</div>')+'<div class="mnote">(Nd) = days of that weekday in the data. Trend = sales in the first half of the period \u2192 the second half (split at '+esc(X.mid||"-")+'). Weak day = a working weekday with the fewest sales. Sales sit on the payment date, credited to the lead\u2019s counsellor.'+(M.undSales?" "+M.undSales+" sale(s) have no payment date and are not placed on a day.":"")+'</div></div>'}
 /* ---- 6. GAP CASES ---- */
 var rcs=Object.keys(X.RC).map(function(k){return '<span class="mchip">'+esc(k)+' '+X.RC[k]+'</span>'}).join(" ");
 var crow=X.cases.slice().sort(function(a,c){return (a.why>c.why?1:-1)}).slice(0,200).map(function(c){var l=c.l;return '<tr class="ck" data-pop="lead:'+l.id+'"><td class="l">'+l.id+'</td><td class="l">'+esc(l.rm)+'</td><td class="l">'+esc(l.src)+'</td><td class="l">'+esc(l.st)+'</td><td class="l"><span class="mpl '+(c.why==="Prospect quality"?"r":c.why==="Other"?"b":"y")+'">'+esc(c.why)+'</span></td><td class="l">'+esc(c.act)+'</td></tr>'});
 var gBox='<div class="mbx"><h3>\ud83d\udeab DC done, no sale: why <small>('+X.cases.length+' cases, click a row to open the lead)</small></h3><div style="margin-bottom:8px">'+rcs+'</div>'+(crow.length?eTbl(["Lead","Person","Source","Status","Reason","Suggested action"],crow):'<div class="mempty">No DC-without-sale cases in this data.</div>')+'<div class="mnote">Reason is read from the lead\u2019s status, sub-status, calls and idle days in your files: Prospect quality (not interested, invalid, DND), Pitch (marked not pitched), Follow-up (interested but untouched 2+ days, or 0\u20131 calls), Timing (still warm). \u201cOther\u201d means the data does not say. Showing up to 200.</div></div>';
 /* ---- 7. MANAGEMENT VIEW ---- */
 var where=[];
 if(M.dated.length){var wc=eWinGroup;var gc=function(keyf){var G={};M.rowsAll.forEach(function(r){var k=keyf(r);G[k]=(G[k]||0)+r.month.act-r.month.exp});var ks=Object.keys(G).sort(function(a,b){return G[a]-G[b]});return ks.length&&G[ks[0]]<-0.05?ks[0]+" ("+eSg(G[ks[0]])+")":null};
  var c1=M.keys.length>1?gc(function(r){return r.ce}):null,c2=gc(function(r){return r.cap&&r.cap!=="-"?r.cap:"No TL listed"}),c3=gc(function(r){return r.rm});
  if(c1)where.push("Centre: "+c1);if(c2)where.push("TL: "+c2);if(c3)where.push("Person: "+c3)}
 if(X.leak)where.push("Stage: "+X.leak.n+" ("+Math.round(100*X.leak.drop)+"% lost)");
 var bestDay="";if(M.dated.length){var dd2=[0,0,0,0,0,0,0];M.pat.forEach(function(p){p.n.forEach(function(v,i){dd2[i]+=v})});var act2=[1,2,3,4,5,6,0].filter(function(d){return M.dcount[d]});if(act2.length){var lo=act2.slice().sort(function(a,c){return dd2[a]-dd2[c]})[0];where.push("Day: "+DNF[lo]+" is the weakest working day ("+dd2[lo]+" sales)")}}
 var mBox='<div class="mbx"><h3>\ud83e\udded Management view</h3><div class="mnote" style="margin:0 0 10px;font-size:.84rem;color:var(--ink)"><b>Where the gap is (month so far):</b> '+(where.length?where.map(esc).join(" \u00b7 "):"nothing is clearly below your own normal.")+'</div>'
  +'<div class="mins g"><b>How to read this page</b><small>Start at the red/green line at the top. Expected vs Actual tells you how many sales your own history says the work should have given and what really came. The funnel shows which step loses the most. Prospect quality tells you if the leads were weak or the follow-up was. The weekday table shows who sells when. The DC-no-sale list is the daily to-do.</small></div>'
  +'<div class="mins"><b>Which report feeds what</b><small>New leads and Repeat leads files: prospects, source, status, payment date. Lead Status file: last activity and calls per lead. Activity file: every call with date, hour and connected or not. Appointment file: DC booked and done dates. Counsellor Summary file: Captain (TL) per counsellor. Call Summary file: talktime per counsellor. Prospect sheet: targets, where they exist.</small></div>'
  +'<div class="mins" style="border-style:dashed"><b>\u2795 Space for new reports</b><small>New reports plug in here later. Before one is added, we agree its columns, period and level (centre, TL or person).</small></div></div>';
 /* ---- 8. ACTIONS ---- */
 var A=[];
 if(b&&b.top)A.push("<b>Fix the biggest gap:</b> "+esc(eNameOf(b.rm))+" at "+esc(b.top.from)+" \u2192 "+esc(b.top.to)+". "+esc(ACT[b.top.k]));
 var rk=Object.keys(X.RC).sort(function(a,c){return X.RC[c]-X.RC[a]})[0];if(rk&&X.dcNoSale.length)A.push("<b>Work the DC-no-sale list:</b> "+X.RC[rk]+" of "+X.cases.length+" cases are \u201c"+esc(rk)+"\u201d. "+esc(eReason({st:rk==="Prospect quality"?"NOT INTERESTED":"",sub:rk==="Pitch"?"NOT PITCHED":"",calls:rk==="Follow-up"?0:5,conv:0})[1]));
 if(X.never.length)A.push("<b>Touch the untouched:</b> "+fn0(X.never.length)+" prospects have never been called. Share them out today, freshest first.");
 var wk=X.src.filter(function(o){return o.q==="weak"})[0];if(wk)A.push("<b>Review the weakest source:</b> "+esc(wk.src)+" ("+fn0(wk.n)+" leads, "+Math.round(100*wk.r)+"% reach a DC against your "+Math.round(100*X.pr)+"% average).");
 var aBox='<div class="mbx"><h3>\u2705 Action points</h3>'+(A.length?A.slice(0,4).map(function(t,i){return '<div class="mins g act"><small style="margin-top:0"><b>'+(i+1)+'.</b> '+t+'</small></div>'}).join(""):'<div class="mempty">Nothing stands out against your own normal.</div>')+'</div>';
 var onlyM='<div class="mnote" style="margin:-4px 2px 12px">The Month filter holds '+((EST.months||[]).length)+' months, from '+esc(eMonName(EST.months[EST.months.length-1]||EST.mon))+' back to '+esc(eMonName(EST.months[0]||EST.mon))+'. Months marked "reports + ledger" have your report files; the rest have sales ledger and DC data only, and every block on them is an estimate from those sheets.</div>';
 var noM=(EST.noData&&EST.noData.length)?'<div class="mins"><b>No '+esc(eMonName(EST.mon))+' data for: '+esc(EST.noData.join(", "))+'</b><small>These centres have nothing in this month, so they are left out of every block below.</small></div>':'';
 var repMs=(EST.repMonths||[]);var noRep=repMs.indexOf(EST.mon)<0;var hasRep=!!((M.dated&&M.dated.length)||(M.apK&&M.apK.length));
 var repNote=noRep?'<div class="mins"><b>No report files for '+esc(eMonName(EST.mon))+'</b><small>Your report files cover '+esc(repMs.map(eMonName).join(", ")||"no month")+'. For '+esc(eMonName(EST.mon))+' only the sales ledger and the DC sheet have data, so the estimate, funnel and team blocks are hidden instead of showing numbers from another month.</small></div>':'';
 var _estNote='';
 if(noRep||!hasRep){/* build 313m (Vikas, 1 Jan): jab us mahine ke report files upload hi nahi hue (par month repMonths me hai) to purana text khud se ulta pad raha tha ("No report files for December 2026" aur usi saans me "your report files cover December 2026"). Ab sirf text badla hai - koi number nahi. */
  _estNote=noRep
   ?'<div class="mins"><b>No report files for '+esc(eMonName(EST.mon))+'</b><small>Your report files cover '+esc(repMs.map(eMonName).join(", ")||"no month")+'. For '+esc(eMonName(EST.mon))+' the blocks below are estimated from the Sales Report, the DC sheet and the prospect sheet, and say so on each block.</small></div>'
   :'<div class="mins"><b>'+esc(eMonName(EST.mon))+' ke report files abhi upload nahi hue</b><small>Neeche ke blocks Sales Report, DC sheet aur Prospect sheet se estimate kiye gaye hain (har block par likha hai).</small></div>';} var _S='<!--B:s-->'+eSirSum(M,X,hasRep)+'<!--B:v-->'+heroFull+eGlance(M,X,T)+'<!--B:v-->'+three+'<!--B:l-->'+qBox+'<!--B:v--><details class="edet"><summary>\ud83d\udcc2 The arithmetic in full <small>(biggest gap, thin-sample notes, day gauges, summary)</small></summary>'+ban+thin+kp+sumBox+'</details>'+'<!--B:l--><details class="edet"><summary>\ud83d\udcc2 Full detail <small>(funnel numbers, gap cases)</small></summary>'+funBox+gBox+'</details>'+'<!--B:g-->'+pbox+'<details class="edet"><summary>\ud83d\udcc2 Full detail <small>(ratios by TL and person, ledger, DC sheet)</small></summary>'+evBox+mBox+aBox+eSafe(eLedger,M)+eSafe(eDcBlock)+'</details>'; var _w=document.createElement('div');_w.innerHTML=_S; var _bk={s:[],v:[],c:[],l:[],g:[]},_cur='s'; Array.prototype.slice.call(_w.childNodes).forEach(function(nd){  if(nd.nodeType===8){var d=String(nd.nodeValue||'').trim();if(d==='ET2'){_cur='c';return}if(d==='ET3'){_cur='l';return}if(d==='ET4'){_cur='g';return}   var mm=/^B:([vcgls])/.exec(d);if(mm){_cur=mm[1]}return}  if(nd.nodeType===1){_bk[_cur].push(nd);return}  if(nd.nodeType===3&&String(nd.nodeValue||'').trim()){_bk[_cur].push(nd)}}); var _fun=null,_ghs=_w.querySelectorAll('.gh');for(var _i=0;_i<_ghs.length;_i++){if(_ghs[_i].textContent.indexOf('Where customers are lost')>=0){_fun=_ghs[_i].closest('.mbx');break}}if(_fun){var _fi=_bk.g.indexOf(_fun);if(_fi>=0)_bk.g.splice(_fi,1);var _li=_bk.l.indexOf(_fun);if(_li>=0)_bk.l.splice(_li,1);var _hp=document.createElement('div');_hp.className='evh evhs';_hp.style.setProperty('--c','var(--p6)');_hp.innerHTML='<div class="evt"><span class="evlab">Appointment sheet, as of '+esc(M.td||"-")+'</span></div><div class="evrow"><div class="evnum">'+fn0(X.dcNoSale.length)+'<small>appointments, no payment yet</small></div><div class="evside"><div class="evlab">What this counts</div><div class="evnote">People who said yes and whose appointment happened, but who have no payment recorded against them yet. The steps below count a different set of people - the leads in your report files - so do not add or subtract the two.</div></div></div>';_bk.l.unshift(_fun);_bk.l.unshift(_hp);var _mg=null,_mgs=_w.querySelectorAll('.mgrid2');for(var _j=0;_j<_mgs.length;_j++){if(_mgs[_j].textContent.indexOf('Who needs help')>=0){_mg=_mgs[_j];break}}if(_mg){var _mi=_bk.l.indexOf(_mg);if(_mi>=0)_bk.l.splice(_mi,1);var _qi=-1;for(var _k2=0;_k2<_bk.l.length;_k2++){if(_bk.l[_k2].textContent&&_bk.l[_k2].textContent.indexOf('Prospect quality')>=0){_qi=_k2;break}}_bk.l.splice(_qi>=0?_qi:_bk.l.length,0,_mg)}}var _es=null,_ess=null;for(var _e1=0;_e1<_bk.l.length;_e1++){var _el=_bk.l[_e1];if(_el.className==='esec'&&!_es)_es=_el;if(_el.className==='esub'&&!_ess)_ess=_el}if(_es){_bk.l.splice(_bk.l.indexOf(_es),1);_bk.l.unshift(_es)}if(_ess){_bk.l.splice(_bk.l.indexOf(_ess),1);_bk.l.splice(1,0,_ess)}var _mv=[];for(var _m1=_bk.l.length-1;_m1>=0;_m1--){var _tx=_bk.l[_m1].textContent||'';if(_tx.indexOf('Team leader wise')>=0||_tx.indexOf('New vs Repeat')>=0){_mv.unshift(_bk.l[_m1]);_bk.l.splice(_m1,1)}}if(_mv.length){var _pq=-1;for(var _p1=0;_p1<_bk.l.length;_p1++){if((_bk.l[_p1].textContent||'').indexOf('Prospect quality')>=0){_pq=_p1;break}}_bk.l.splice.apply(_bk.l,[_pq>=0?_pq:_bk.l.length,0].concat(_mv))}var _pi=-1,_wi=-1,_ei=-1;for(var _g1=0;_g1<_bk.g.length;_g1++){var _gt=_bk.g[_g1].textContent||'';if(_ei<0&&_bk.g[_g1].className==='esec')_ei=_g1;if(_wi<0&&_gt.indexOf('Person-wise pattern')>=0)_wi=_g1}if(_ei>=0)_pi=_ei+2;if(_pi>=0&&_wi>_pi){var _dt=document.createElement('details');_dt.className='edet';_dt.innerHTML='<summary>\ud83d\udcc2 Ledger and DC detail <small>(every agent every day, who sells on which day)</small></summary>';var _mv2=_bk.g.splice(_pi,_wi-_pi);_mv2.forEach(function(n){_dt.appendChild(n)});_bk.g.splice(_pi,0,_dt)}
 var _tabs='<div class="mmtabs" id="estTabs"><button data-et="s">\ud83e\uddfe Sir Summary</button><button data-et="v">\u2705 Verdict</button><button data-et="c">\ud83c\udfe2 Centre by centre</button><button data-et="l">\ud83d\udcb8 Where the money leaks</button><button data-et="g">\ud83d\udcc5 Long view</button><button data-et="r">\ud83d\udcdd Review Questions</button><button data-et="d">\ud83d\udcca Day Pattern</button></div>'; root.innerHTML=h+_estNote+onlyM+noM+_tabs; var _leakTile=function(ce){try{var n=0;(AL(DC[ce])||[]).forEach(function(l){if(l.dn&&!l.conv)n++});return n?{v:fn0(n),lab:'appointments done, no payment yet'}:null}catch(e){return null}};
 ['s','v','c','l','g','r','d'].forEach(function(k){var pn=document.createElement('div');pn.className='etp';pn.setAttribute('data-etp',k);
  if(k==='d'){var _dpb=document.createElement('div');_dpb.className='mbx';_dpb.id='dpx';pn.appendChild(_dpb)}
  if(k==='r'){var _rb=document.createElement('div');_rb.innerHTML=ceReviewAll(M);while(_rb.firstChild)pn.appendChild(_rb.firstChild)}
  if(k==='v'||k==='l'||k==='g'){var _cb=document.createElement('div');_cb.innerHTML=eCeBox(M,X,null,null,null,null,k==='l'?_leakTile:null);while(_cb.firstChild)pn.appendChild(_cb.firstChild)}
  (_bk[k]||[]).forEach(function(n){pn.appendChild(n)});root.appendChild(pn)});wireEst();
 try{if(window.__dpRender)window.__dpRender(document.getElementById("dpx"),(st.ce||"All"))}catch(e){} }


function eSirSum(M,X,dated){
 var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; var NAMES=["Leads received","Reached (call picked up)","Appointment done","Paid (sales)"];
 function dnice(d){if(!d)return '';var p=String(d).slice(0,10).split('-');if(p.length<3)return String(d);return (+p[2])+' '+MON[(+p[1])-1]+' '+p[0]}
 function row(icon,txt){return '<div style="display:flex;gap:12px;align-items:flex-start;padding:15px 2px;border-bottom:1px dashed var(--line)"><span style="flex:none;width:24px;font-size:1.05rem;line-height:1.35">'+icon+'</span><span style="font-size:1.02rem;line-height:1.5">'+txt+'</span></div>'}
 var head='<div class="mbx" style="padding:0"><div style="padding:20px 22px 6px"><h3 style="margin:0;font-size:1.15rem">\ud83e\uddfe Sir Summary</h3><div class="esub" style="margin:6px 0 0;font-size:.86rem">What happened, where the gap is, and what to do about it - in plain words.</div></div>';
 if(!dated||!M||!M.win||!M.win.month){
  var _sl=0,_ags={},_ledReady=false;try{_ledReady=!!LED.data;ledRows().forEach(function(r){if(r.m===EST.mon){_sl++;if(r.ag)_ags[r.ag]=1}})}catch(e){}
  var _dcReady=false,_dc=0;try{_dcReady=!!LED.dc;var _N=dcNorm(),_dcm=_N.raw[EST.mon]||{};Object.keys(_dcm).forEach(function(c){_dc+=_dcm[c]||0})}catch(e){}
  if(!_dcReady||!_ledReady){
    /* build 308: ask for the DC sheet here and keep re-rendering until it lands. One retry was not
       enough - the block sat on the shimmer until the DC tab was opened by hand. */
    try{if(!window.__estAutoLed){window.__estAutoLed=1;setTimeout(function(){try{ledLoad()}catch(e){}},200)}}catch(e){}
    try{window.__smTries=window.__smTries||0;if(window.__smTries<8&&!window.__smR){window.__smTries++;window.__smR=setTimeout(function(){window.__smR=0;try{renderEst()}catch(e){}},1600)}}catch(e){}
  } else { window.__smTries=0; }
  var _est='<div style="padding:8px 22px 22px"><div style="font-size:1rem;line-height:1.5">Estimated from your Sales Report and DC sheet - the report files for '+esc(eMonName(EST.mon))+' are not here yet.</div>'
   +'<div class="gt4" style="margin-top:12px">'
   +'<div class="gw" style="--c:var(--p4)"><div class="big">'+(_ledReady?fn0(_sl):'<span class="hubsk tall"></span>')+'</div><div class="t">Sales paid</div><div class="a">Sales Report sheet</div></div>'
   +'<div class="gw" style="--c:var(--p8)"><div class="big">'+(_dcReady?fn0(_dc):'<span class="hubsk tall"></span>')+'</div><div class="t">DC done</div><div class="a">DC sheet</div></div>'
   +'<div class="gw" style="--c:var(--p6)"><div class="big">'+(_dcReady?fn0(_dc-_sl):'<span class="hubsk tall"></span>')+'</div><div class="t">DC without a sale</div><div class="a">DC sheet minus Sales Report</div></div>'
   +'<div class="gw" style="--c:var(--p2)"><div class="big">'+(_ledReady?fn0(Object.keys(_ags).length):'<span class="hubsk tall"></span>')+'</div><div class="t">Agents with a sale</div><div class="a">Sales Report sheet</div></div>'
   +'</div><div class="mnote">Estimated - not from the report files. Drop this month\'s report files once on the 360 Report page and this block switches to the exact funnel.</div></div>'
  return head+_est+'</div>'}
 var mo=M.win.month, act=Math.round(mo.act), exp=mo.exp, gap=mo.gap, ahead=gap>=-0.5;
 var apN=(M.snTot&&M.snTot.dc)?M.snTot.dc:((X.st&&X.st.length>2)?X.st[2].c:null);
 var slN=(M.snTot?M.snTot.act:act);
 var per=(apN&&apN>0)?Math.round(100*slN/apN):null;
 var h='';
 /* centre sales position, folded into line 1 */
 var by={};M.rowsAll.forEach(function(r){var o=by[r.ce]=by[r.ce]||{ce:r.ce,exp:0,act:0};o.exp+=r.month.exp;o.act+=r.month.act});
 var cs=Object.keys(by).map(function(k){return by[k]}).filter(function(o){return o.exp>=3});
 cs.sort(function(a,b){return (a.act-a.exp)-(b.act-b.exp)});
 var worstS=cs[0]||null,top1=cs[cs.length-1]||null,ceTxt='';
 if(worstS&&(worstS.act-worstS.exp)<-0.5){ceTxt=' <b>'+esc(worstS.ce)+'</b> is behind its own normal: '+Math.round(worstS.act)+' sales against '+eNum(worstS.exp)+' expected - <b>'+eF1(worstS.exp-worstS.act)+' short</b>.'}
 else if(top1){ceTxt=' <b>No centre is behind its own normal</b>'+(top1.act-top1.exp>=0.5?('; the best is '+esc(top1.ce)+' at <b>'+Math.round(top1.act)+' sales</b> against '+eNum(top1.exp)+' expected'):'')+'.'}
 var ledReady=(typeof LED!=='undefined'&&LED&&LED.data)?true:false;
 if(!ledReady){h+=row('\u23f3','<b>The Sales Report number is still loading.</b> Every line below this one is ready and does not depend on it.')}else{
 h+=row(ahead?'\u2705':'\ud83d\udd34',(ahead?'<b>We are ahead of our own plan.</b> ':'<b>We are behind our own plan.</b> ')+'<b>'+act+' sale'+(act===1?'':'s')+'</b> are recorded in the sales report this month, against <b>'+eNum(exp)+'</b> our own past rate said we should have by now - that is <b>'+eF1(Math.abs(gap))+' '+(ahead?'more':'short')+'</b>.'+ceTxt)}
 /* lead stage: reached vs not reached, split by attempt, per centre */
 var T={n:0,reach:0,att:0,noatt:0,unt:0,ovl:0},CL=[];
 M.apK.forEach(function(k){var o={ce:k,n:0,reach:0,att:0,noatt:0,ovl:0};(AL(DC[k])||[]).forEach(function(l){o.n++;if(l.cn>0){o.reach++}else{if((l.calls||0)>0)o.att++;else o.noatt++;if(!l.touched)T.unt++}if(l.dn&&!l.conv&&!(l.cn>0)){o.ovl++;T.ovl++}});['n','reach','att','noatt'].forEach(function(f){T[f]+=o[f]});CL.push(o)});
 var _lrt=null;try{if(window.__LR){var _o=(typeof st!=="undefined"&&st.ce&&st.ce!=="All")?window.__LR.by[st.ce]:window.__LR.tot;_lrt=_o||null}}catch(e){}
 if(_lrt){T.n=_lrt.leads;T.reach=_lrt.touched;T.att=null;T.noatt=null;
  CL=Object.keys(window.__LR.by).map(function(k2){var o2=window.__LR.by[k2];return {ce:k2,n:o2.leads,reach:o2.touched,att:null,noatt:null,rate:o2.leads?o2.touched/o2.leads:0}}).filter(function(o2){return o2.n>0});}
 var rNow=T.n?T.reach/T.n:null;
 var payPerReach=(X&&X.st&&X.st[1]&&X.st[1].c)?X.st[3].c/X.st[1].c:null;
 var payPerAppt=(X&&X.st&&X.st[2]&&X.st[2].c)?X.st[3].c/X.st[2].c:null;
 var wL=null,bL=null;
 if(T.n&&T.reach<T.n){var never=T.n-T.reach;
  h+=row('\ud83d\udcde','<b>At the lead step (Lead Report): '+fn0(T.n)+' leads came in and '+fn0(T.reach)+' were touched</b> - that is <b>'+Math.round(100*rNow)+' touched in every 100</b>, so <b>'+fn0(never)+' were never touched</b>.'+(T.att==null?' The Lead Report does not split those into called-but-no-pickup and no-attempt; the report files keep that split on their own count, which is not mixed in here.':' Of those, <b>'+fn0(T.att)+'</b> were called but nobody picked up, and <b>'+fn0(T.noatt)+'</b> have had no call attempt at all.'));
  CL.forEach(function(o){if(o.n>=30){o.rate=o.reach/o.n;if(!wL||o.rate<wL.rate)wL=o;if(!bL||o.rate>bL.rate)bL=o}});
  if(wL&&bL&&wL.ce!==bL.ce&&wL.n-wL.reach>0){
   h+=row('\ud83c\udfe2','<b>Worst at this step: '+esc(wL.ce)+'.</b> It touched <b>'+Math.round(100*wL.rate)+' in every 100</b> leads this month; '+esc(bL.ce)+' touched '+Math.round(100*bL.rate)+' in every 100. <b>'+fn0(wL.n-wL.reach)+' of its leads were never touched</b>'+(wL.att==null?' (Lead Report).':' ('+fn0(wL.att)+' were called with no pickup, '+fn0(wL.noatt)+' have had no call at all).'));
   var lv1=(payPerReach&&payPerReach>0)?Math.round((wL.n-wL.reach)*payPerReach):null;
   h+=row('\ud83d\udc49','<b>Do this now:</b> '+esc(wL.ce)+' should call those '+fn0(wL.n-wL.reach)+' leads first, oldest first.'+(lv1&&lv1>0?(' This is a scenario, not a forecast: if every one of them is reached and pays at this month\'s rate - 1 payment for every '+Math.round(1/payPerReach)+' reached leads - that is about <b>'+lv1+' more payment'+(lv1===1?'':'s')+'</b>.'):''));
  }else{
   h+=row('\ud83d\udc49','<b>Do this now:</b> every centre should call the leads that nobody has reached, oldest first.');
  }
 }
 /* the step where people stop, and what that is worth */
 var stuckPay=null,li=-1;
 if(X&&X.st&&X.leak){li=X.st.indexOf(X.leak);
  if(li>0){stuckPay=(X.st[li-1]&&X.st[li])?(X.st[li-1].c-X.st[li].c):null;
   h+=row('\ud83d\udea7','<b>Most people stop between \u201c'+esc(NAMES[li-1]||('step '+li))+'\u201d and \u201c'+esc(NAMES[li]||('step '+(li+1)))+'\u201d.</b> Only <b>'+Math.round(100*X.leak.conv)+' in every 100</b> go on to the next step.'+(stuckPay?(' <b>'+fn0(stuckPay)+' people are stuck there right now.</b>'):''))}
 }
 var actKey=null,LK={1:"L0",2:"C1",3:"C3"};
 if(typeof ACT==="object"){if(li>0&&LK[li]&&ACT[LK[li]])actKey=LK[li];if(!actKey&&X&&X.leak&&X.leak.k&&ACT[X.leak.k])actKey=X.leak.k;if(!actKey&&M.best&&M.best.top&&ACT[M.best.top.k])actKey=M.best.top.k}
 var payN=(stuckPay&&payPerAppt&&payPerAppt>0)?Math.round(stuckPay*payPerAppt):null;
 h+=row('\ud83d\udc49','<b>Do this now:</b> '+esc(actKey?ACT[actKey]:'Ask for the payment during the appointment and send a payment link the same day.')+(payN&&payN>0?(' This is a scenario, not a forecast: if all '+fn0(stuckPay)+' pay at this month\'s rate - '+Math.round(100*payPerAppt)+' payments for every 100 appointments done - that is about <b>'+payN+' more payments</b>.'):'')+((wL&&wL.ovl)?(' <b>'+fn0(wL.ovl)+' of those '+fn0(wL.n-wL.reach)+' '+esc(wL.ce)+' leads are also in this stuck group</b>, so the two gains must not be added.'):' These are a different group of people from the leads above, so the two gains do not overlap.'));
 h+=row('\ud83d\udccc','<b>Numbers as of '+esc(dnice(M.td||D.today))+'</b>, taken from your own report files and the sales report. The counts are measured from your files; the two gains are estimates, and each line says what it assumes.');
 try{var _sm=[];M.apK.forEach(function(k){(AL(DC[k])||[]).forEach(function(l){if(_sm.length<3&&l.dn&&!l.conv&&!(l.cn>0))_sm.push({ce:k,id:l.id,rm:l.rm,calls:l.calls,cn:l.cn,dn:l.dn,dc:l.dc,st:l.st,sub:l.sub,touched:l.touched})})});window.__ssDbg={T:T,CL:CL,wL:wL,payPerReach:payPerReach,payPerAppt:payPerAppt,stuckPay:stuckPay,ledReady:ledReady,sm:_sm}}catch(e){}
 var _rd=ceSheetRead();
 var srcLine='<div class="cxs" style="margin:0 22px 16px">Lead figures in the centre boxes come from the <b>Lead Report</b> (the lead sheet); the funnel rows below use the report files\' own lead count, so the two differ - both are shown and never added. Sales Report number: the Sales Report sheet'+( _rd?(' (last read '+esc(_rd)+')'):'')+'. Appointments, stuck people and expected: this month\'s report files'+(M.td?(' to '+esc(M.td)):'')+'.'+'</div>';
 return eCeBox(M,X,CL,by,payPerReach,payPerAppt)+head+h+srcLine+'</div>';
}

/* ---------- Lead Report (lead sheet) - the source for every lead figure ---------- */
function lrPrep(d){
 try{
  var C=(d.dict&&d.dict.c)||[],by={},tot={leads:0,touched:0,never:0,conv:0,w:0,nw:0,np:0};
  (d.nw||[]).concat(d.rp||[]).forEach(function(r){var f=r[5]||0,ce=C[r[0]];if(!ce)return;
   var o=by[ce]=by[ce]||{ce:ce,leads:0,touched:0,never:0,conv:0,w:0,nw:0,np:0};
   o.leads++;if(f&1)o.touched++;if(f&2)o.w++;if(f&4)o.nw++;if(f&8)o.np++;if(f&16)o.conv++;});
  try{var _keep={};ceNames().forEach(function(n2){_keep[n2]=1});Object.keys(by).forEach(function(k3){if(!_keep[k3])delete by[k3]})}catch(e){}
  Object.keys(by).forEach(function(k){by[k].never=by[k].leads-by[k].touched;tot.leads+=by[k].leads;tot.touched+=by[k].touched;tot.never+=by[k].never;tot.conv+=by[k].conv;by[k].cv=by[k].conv;tot.w+=by[k].w;tot.nw+=by[k].nw;tot.np+=by[k].np;tot.cv=tot.conv});
  return {by:by,tot:tot,readAt:d.readAt||d.srcAt||"",month:d.month||""};
 }catch(e){return null}
}
function lrLoad(){
 if(window.__LR||window.__LRbusy)return;
 var tok="";try{tok=sessionStorage.getItem("ap.tok")||""}catch(e){}
 if(!tok)return;
 window.__LRbusy=true;
 try{
  fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"getLeadData",args:[tok]})})
   .then(function(r){return r.json()})
   .then(function(j){try{if(j&&j.ok)window.__LR=lrPrep(j.v);else window.hubRpcFailure("getLeadData",j,false)}catch(e){}window.__LRbusy=false;try{if(document.body.classList.contains("mccOn")&&window.EST&&EST.months&&EST.months.length)renderEst()}catch(e){}})
   .catch(function(){window.__LRbusy=false});
 }catch(e){window.__LRbusy=false}
}
/* ---------- summary card: ledger MTD + today + prospect + projection, per centre ---------- */
/* ---------- Review Questions (est sub-tab): per centre, per TL ---------- */
function ceReviewAll(M){
 var cen=(M.keys||[]).slice();
 var one=(typeof st!=="undefined"&&st.ce&&st.ce!=="All")?st.ce:null;
 if(one)cen=[one];
 var h='<div class="mbx" style="padding:18px 20px"><h3 style="margin:0 0 4px">\ud83d\udcdd Review Questions</h3><div class="esub" style="margin:0 0 14px;font-size:.86rem">Per centre, per TL: that TL\u2019s own numbers and the exact question the centre head should ask. Same data as the centre boxes.</div>';
 cen.forEach(function(ce){
  var _capSet={};(M.rowsAll||[]).forEach(function(r){if(r.ce===ce&&r.cap&&r.cap!=="-")_capSet[r.cap]=1});
  var rowsCe=(M.rowsAll||[]).filter(function(r){return r.ce===ce&&!(r.rm&&_capSet[r.rm])});
  var byCap={};rowsCe.forEach(function(r){var cp=r.cap||"-";var o=byCap[cp]=byCap[cp]||{n:0,cn:0,act:0,exp:0,zero:0};o.n++;var mw=r.month||{};o.cn+=(mw.cn||0);o.act+=(mw.act||0);o.exp+=(mw.exp||0);if(!(mw.act>0))o.zero++});
  var _excl=[],caps=Object.keys(byCap).filter(function(c){return c!=="-"&&c}).filter(function(c){var o=byCap[c],nm=String(c);var bad=/quality|\bqa\b|trainer|\bmis\b|\bhr\b|admin|recruit/i.test(nm);if(bad||(o.cn===0&&o.act===0&&o.n<=1)){_excl.push(c);return false}return true}).sort(function(a,b){return byCap[b].act-byCap[a].act||String(a).localeCompare(String(b))});
  h+='<div style="border:1px solid var(--line);border-radius:13px;padding:13px 15px;margin:0 0 13px;background:var(--card)"><div style="font-weight:800;font-size:1.02rem;margin:0 0 8px">'+esc(ce)+'</div>';
  if(!caps.length)h+='<div style="font-size:.86rem;color:var(--mute)">No sales TL with agents in the report files for this centre.</div>';
  caps.forEach(function(cp){
   var o=byCap[cp],gap=o.act-o.exp;
   h+='<div style="display:grid;grid-template-columns:auto 1fr;gap:3px 10px;padding:7px 0;border-bottom:1px dashed var(--line)"><span style="font-weight:800">'+esc(cp)+'</span><span style="font-size:.86rem">'+o.zero+' of '+o.n+' agents at zero sales \u00b7 '+o.act+' vs '+eNum(o.exp)+' sales against its own normal ('+(Math.abs(gap)<0.5?'about right':(gap>0?eF1(gap)+' ahead':eF1(-gap)+' short'))+') on '+fn0(o.cn)+' connected calls</span><span style="grid-column:1/-1;font-size:.83rem;color:var(--mute)"><b style="color:var(--ink)">Ask '+esc(cp)+':</b> '+(o.zero>0?esc('name each zero agent and the date they get a lead, and tell me who calls them.'):(gap<-0.5?esc('which step is short, who owns it, and what changes this week?'):esc('what exactly are you doing that the other TLs should copy?')))+'</span></div>';
  });
  var worst=caps.slice().sort(function(a,b){return (byCap[a].act-byCap[a].exp)-(byCap[b].act-byCap[b].exp)})[0];
  var wg=worst?(byCap[worst].act-byCap[worst].exp):0;
  var stepTxt='the lead step';try{var g=eCeGap(M,ce);if(g&&g.top)stepTxt=esc(g.top.from)+' \u2192 '+esc(g.top.to)}catch(e){}
  h+='<div style="border-left:4px solid var(--ink);background:var(--inp);border-radius:10px;padding:9px 11px;font-size:.85rem;line-height:1.45;margin-top:10px"><b>Centre head:</b> '+(worst?(wg<-0.5?('the gap sits with <b>'+esc(worst)+'</b> ('+eF1(-wg)+' sales behind its own normal). Ask them for the name of each zero-sale agent and the date it changes, then check the '+stepTxt+' step across the centre.'):('no TL is behind its own normal this month - ask each TL for the name and date behind their one weakest number, and check the '+stepTxt+' step.')):'no TL lines for this centre.')+'</div>';
  if(_excl.length)h+='<div style="font-size:.72rem;color:var(--mute);margin-top:7px">Not shown as sales TLs: '+esc(_excl.join(", "))+' (non-sales or no working team).</div>';
  h+='</div>';
 });
 h+='<div class="mnote" style="font-size:.76rem">Numbers are the same ones the centre boxes use: report files for agents, sales, expected and connected calls; TL names from the report files\u2019 Captain column. Nothing is recalculated here.</div></div>';
 return h;
}
function ceSumLoad(){
 if(window.__sum||window.__sumBusy)return;
 var tok="";try{tok=sessionStorage.getItem("ap.tok")||""}catch(e){}
 if(!tok)return;
 window.__sumBusy=true;
 fetch("/api/rpc",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fn:"getProspectData",args:[tok,{month:""}]})})
  .then(function(r){return r.json()})
  .then(function(j){try{if(j&&j.ok)window.__sum=ceSumPrep(j.v);else window.hubRpcFailure("getProspectData",j,false)}catch(e){}window.__sumBusy=false;try{if(document.body.classList.contains("mccOn"))renderEst()}catch(e){}})
  .catch(function(){window.__sumBusy=false});
}
function ceSumPrep(v){
 var by={},today=(new Date(Date.now()+19800000)).toISOString().slice(0,10);
 function slot(c){return by[c]=by[c]||{paid:0,open:0,notint:0,today:0}}
 (v.sources||[]).forEach(function(src){
  var ce=String(src.title||"").replace(/\s*[-–].*$/,"").replace(/\s*Prospect sheet.*$/i,"").trim();
  if(/^Navi$/i.test(ce))ce="Navi Mumbai";
  (src.prospects||[]).forEach(function(r){
   var stt=String(r[3]||"").trim(),d=String(r[4]||"").slice(0,10);
   var o=slot(ce);
   if(stt==="Paid"){o.paid+=1;if(d===today)o.today++}
   else if(stt==="Interested"||stt==="Same Month Follow Up")o.open++;
   else if(stt==="Not Interested")o.notint++;
  });
 });
 return {by:by,today:today,readAt:v.readAt||v.srcAt||""};
}
function ceSumCard(M){
 try{
  ceSumLoad();
  var mk="";try{var p=String(EST.mon||"").split("-");mk=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+p[1]-1]+"-"+p[0]}catch(e){}
  var today=(new Date(Date.now()+19800000)).toISOString().slice(0,10);
  var cut=+today.slice(8)-1,dim=new Date(+today.slice(0,4),+today.slice(5,7),0).getDate(),left=dim-cut;
  var LAd=null;try{LAd=window.__laDays?window.__laDays():null}catch(e){}
  var LAk=mk;
  if(LAd&&!LAd[LAk]){try{var _mo=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],_p=String(mk).split("-"),_alt=_mo[(+_p[1])-1]+"-"+_p[0];if(LAd[_alt])LAk=_alt}catch(e){}}
  var sc=(typeof st!=="undefined"&&st.ce&&st.ce!=="All")?st.ce:"";
  var mtd=0;
  if(LAd&&LAd[LAk]){LAd[LAk].forEach(function(r){if(sc&&r[1]!==sc)return;if(r[0]>cut)return;mtd+=r[2]})}
  var S=window.__sum||null,paid=0,open=0,notint=0,tod=0;
  if(S){Object.keys(S.by).forEach(function(c){if(sc&&c!==sc)return;paid+=S.by[c].paid;open+=S.by[c].open;notint+=S.by[c].notint;tod+=S.by[c].today})}
  var ready=!!(LAd&&LAd[LAk])&&!!S;
  if(!ready){try{if(!window.__smR){window.__smR=setTimeout(function(){window.__smR=0;try{renderEst()}catch(e){}},1500)}}catch(e){}}
  var proj=(paid>0&&cut>0)?Math.round(paid+paid/cut*left):null;
  var lo=(paid>0&&cut>0)?Math.round(paid+open*0.20):null;
  var hi=(paid>0&&cut>0)?Math.round(paid+open*0.60):null;
  var tile=function(v,lab,sub){return '<div class="smt"><b>'+v+'</b><span>'+lab+'</span>'+(sub?'<small>'+sub+'</small>':'')+'</div>'};
  var h='<style>#mcc .smc{border:1px solid var(--line);border-radius:14px;background:var(--card);padding:14px 16px;margin:0 0 16px}#mcc .smh{font-size:.78rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);margin:0 0 10px}#mcc .smg{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}#mcc .smt{border:1px solid var(--line);border-radius:11px;padding:10px 12px;min-width:0}#mcc .smt b{display:block;font-size:1.45rem;line-height:1.1;color:var(--ink)}#mcc .smt span{display:block;font-size:.73rem;color:var(--mute);margin-top:3px;line-height:1.3}#mcc .smt small{display:block;font-size:.67rem;color:var(--mute);margin-top:3px}#mcc .sms{font-size:.7rem;color:var(--mute);line-height:1.4;margin-top:9px;border-top:1px dashed var(--line);padding-top:7px}@media(max-width:1100px){#mcc .smg{grid-template-columns:repeat(2,minmax(0,1fr))}}</style>';
  h+='<div class="smc"><div class="smh">Sales · '+(sc?esc(sc):'all centres')+' · '+esc(mk)+' · day '+cut+' of '+dim+'</div><div class="smg">';
  h+=tile(ready?fn0(mtd):'-','sales this month so far','Sales Report ledger, up to yesterday');
  h+=tile(ready?fn0(tod):'-',"today's sales",'Prospect sheet, Paid today ('+esc(today)+')');
  h+=tile(ready?fn0(mtd+tod):'-','total so far','ledger + today, nothing else added');
  h+=tile(ready?fn0(paid):'-','prospect paid so far (sales)','Prospect sheets, not the Sales Report · open '+fn0(open)+' rows · not interested '+fn0(notint)+' rows');
  h+=tile((lo==null?'-':(fn0(lo)+' - '+fn0(hi))),'month-end range','if 20% to 60% of the '+fn0(open)+' open prospects also pay, on top of the '+fn0(paid)+' paid so far; '+fn0(proj)+' if today\'s pace simply continues');
  h+='</div><div class="sms">Sources: month sales from the Sales Report ledger up to yesterday; today\'s sales and the prospect counts from the Prospect sheets (paid / interested + same-month follow-up / not interested); report-files sales are the separate number in the boxes below and are never added here. Projection = paid so far + (paid so far / '+cut+' days) x '+left+' days left, low-high from converting the open prospects at 20% and 60%. Prospect last read '+esc(S&&S.readAt?new Date(S.readAt).toLocaleString("en-IN"):"-")+'.</div></div>';
  return h;
 }catch(e){return ''}
}
function ceStats(M,X){
 var CL=[];
 (M.apK||[]).forEach(function(k){var o={ce:k,n:0,reach:0,att:0,noatt:0};(AL(DC[k])||[]).forEach(function(l){o.n++;if(l.cn>0){o.reach++}else{if((l.calls||0)>0)o.att++;else o.noatt++}});CL.push(o)});
 var payPerReach=(X&&X.st&&X.st[1]&&X.st[1].c)?X.st[3].c/X.st[1].c:null;
 var payPerAppt=(X&&X.st&&X.st[2]&&X.st[2].c)?X.st[3].c/X.st[2].c:null;
 var by={};(M.rowsAll||[]).forEach(function(r){var o=by[r.ce]=by[r.ce]||{ce:r.ce,exp:0,act:0};o.exp+=r.month.exp;o.act+=r.month.act});
 return {CL:CL,by:by,payPerReach:payPerReach,payPerAppt:payPerAppt};
}
function ceSheetRead(){var rd="";try{var f=document.getElementById("fresh");if(f&&f.textContent){rd=String(f.textContent).replace(/^Sheet last read:\s*/,"").split("\u00b7")[0].replace(/\s+$/,"")}}catch(e){}return rd}
function hubScrollTop(){try{var el=document.getElementById("mcc")||document.getElementById("sl")||document.body,p=el;while(p&&p.scrollHeight<=p.clientHeight+4){p=p.parentElement}if(p)p.scrollTop=0}catch(e){}}
function hubGoCe(ce){
 try{var s=document.getElementById("fc");if(s){var hit=[].slice.call(s.options).filter(function(o){return o.value===ce})[0];if(hit)s.value=ce;else if(ce==="All")s.value=""}}catch(e){}
 try{setCentre(ce)}catch(e){}
 try{if(document.body.classList.contains("mccOn")){renderEst()}else{render()}}catch(e){}
 hubScrollTop();return false}
try{window.hubGoCe=hubGoCe;window.hubCeStats=ceStats;window.ceSheetRead=ceSheetRead;window.hubAllCe=function(){return hubGoCe("All")}}catch(e){}
function eCeBox(M,X,CL,by,payPerReach,payPerAppt,extra){
 try{lrLoad()}catch(e){}
 var LR=window.__LR||null;
 if(!CL||!by){var _s=ceStats(M,X);CL=_s.CL;by=_s.by;payPerReach=_s.payPerReach;payPerAppt=_s.payPerAppt}
 var apk=M.apK||[];
 var all=CL.map(function(o){return o.ce});(M.keys||[]).forEach(function(k){if(all.indexOf(k)<0)all.push(k)});
 all.sort(function(a,b){return String(a).localeCompare(String(b))});
 var one=(typeof st!=="undefined"&&st&&st.ce&&st.ce!=="All")?st.ce:null;
 var cen=one?all.filter(function(c){return c===one}):all;
 var tls={};(M.rowsAll||[]).forEach(function(r){if(r.ce&&r.cap&&r.cap!=="-"){var o=tls[r.ce]=tls[r.ce]||{};o[r.cap]=(o[r.cap]||0)+1}});
 var css='<style>#mcc .cxw{margin:20px 0 0}#mcc .cxh{display:flex;align-items:baseline;gap:10px;margin:0 0 12px;padding:0 0 8px;border-bottom:2px solid var(--line);font-size:.79rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute);flex-wrap:wrap}#mcc .cxh i{font-style:normal;font-size:1.02rem}#mcc .cxh small{margin-left:auto;font-weight:600;letter-spacing:0;text-transform:none;font-size:.78rem;color:var(--mute)}#mcc .cxg{display:grid;grid-template-columns:repeat(auto-fit,minmax(460px,1fr));gap:14px;align-items:stretch}#mcc .cxg.cxg1{grid-template-columns:1fr}#mcc .cxg.cxg1 .cxr{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:1000px){#mcc .cxg.cxg1 .cxr{grid-template-columns:repeat(2,minmax(0,1fr))}}#mcc .cxc{border:1px solid var(--line);border-top:5px solid var(--c);border-radius:16px;background:var(--card);padding:16px 18px;min-width:0;display:flex;flex-direction:column;gap:10px;cursor:pointer;transition:border-color .15s,box-shadow .15s}#mcc .cxc:hover{border-color:var(--c);box-shadow:0 4px 16px color-mix(in srgb,var(--c) 18%,transparent)}#mcc .cxch{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}#mcc .cxch b{font-size:1.15rem;color:var(--ink)}#mcc .cxo{margin-left:auto;font-size:.74rem;font-weight:800;color:var(--c);white-space:nowrap}#mcc .cxtl{font-size:.78rem;font-weight:700;color:var(--ink);background:color-mix(in srgb,var(--c) 14%,transparent);border-radius:99px;padding:3px 10px;line-height:1.3}#mcc .cxr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#mcc .cxk{border:1px solid var(--line);border-radius:12px;padding:8px 10px;min-width:0}#mcc .cxk b{display:block;font-size:1.22rem;line-height:1.15;color:var(--ink)}#mcc .cxk span{display:block;font-size:.74rem;line-height:1.3;color:var(--mute);margin-top:2px}#mcc .cxl{font-size:.86rem;line-height:1.45;color:var(--ink)}#mcc .cxq{border-left:4px solid var(--c);background:color-mix(in srgb,var(--c) 8%,transparent);border-radius:10px;padding:10px 12px;font-size:.86rem;line-height:1.45;color:var(--ink);margin-top:auto}#mcc .cxqh{font-size:.71rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);margin-bottom:6px}#mcc .cxq ol{margin:0;padding-left:18px}#mcc .cxq li{margin:0 0 5px}#mcc .cxq li:last-child{margin:0}#mcc .cxt{border-left:4px solid var(--c);background:color-mix(in srgb,var(--c) 7%,transparent);border-radius:10px;padding:9px 11px;font-size:.82rem;line-height:1.4;margin-top:auto}#mcc .cxr2{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;padding:5px 0;border-bottom:1px dashed color-mix(in srgb,var(--c) 25%,transparent)}#mcc .cxr2:last-child{border-bottom:0}#mcc .cxtn{font-weight:800;color:var(--ink)}#mcc .cxti{color:var(--ink)}#mcc .cxtq{grid-column:1/-1;color:var(--mute);font-size:.79rem}#mcc .cxtq b{color:var(--ink)}#mcc .cxch2{border-left:4px solid var(--ink);background:var(--inp);border-radius:10px;padding:9px 11px;font-size:.82rem;line-height:1.45;color:var(--ink)}#mcc .cxs{font-size:.72rem;line-height:1.4;color:var(--mute);border-top:1px dashed var(--line);padding-top:7px}#mcc .cxn{font-size:.79rem;line-height:1.45;color:var(--mute);margin-top:12px}#mcc .cxb{font:inherit;font-size:.74rem;font-weight:800;letter-spacing:0;text-transform:none;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:4px 12px;cursor:pointer;margin-left:auto}#mcc .cxb:hover{border-color:var(--p1)}@media(max-width:700px){#mcc .cxg{grid-template-columns:1fr}}</style>';
 var h=css+ceSumCard(M)+'<div class="mbx cxw"><div class="cxh"><i>\ud83c\udfe2</i> '+(one?('Centre: '+esc(one)):'Centre by centre')+'<small>'+(one?'the same box, opened on this one centre - every tab on this page is now filtered to it':'one box per centre: its own numbers and its TL - click a box to open that centre; the questions live in the Review Questions tab')+'</small>'+(one?'<button class="cxb" onclick="hubGoCe(\'All\')">\u2190 All centres</button>':'')+'</div><div class="cxg'+(one?' cxg1':'')+'">';
 cen.forEach(function(ce){
  var o=CL.filter(function(x){return x.ce===ce})[0]||null;
  var b=by[ce]||null;
  var hasAp=apk.indexOf(ce)>=0&&o&&o.n>0;
  var tl=tls[ce]?Object.keys(tls[ce]).sort(function(a,b2){return tls[ce][b2]-tls[ce][a]||String(a).localeCompare(String(b2))}):[];
  var g=null;try{g=eCeGap(M,ce)}catch(e){g=null}
  var exp=b?b.exp:0,act=b?b.act:0,gap=act-exp;
  var judged=!!(b&&exp>=3);
  var col=judged?(gap<-0.5?"var(--p6)":gap>0.5?"var(--p4)":"var(--p3)"):"var(--mute)";
  var never=hasAp?(o.n-o.reach):0;
  var tile=function(v,lab,wide){return '<div class="cxk"'+(wide?' style="grid-column:1/-1"':'')+'><b>'+v+'</b><span>'+lab+'</span></div>'};
  h+='<div class="cxc" id="cxc-'+encodeURIComponent(ce)+'" data-ce="'+esc(ce)+'" style="--c:'+col+'" onclick="ceCardOpen(\'mcc\',decodeURIComponent(\''+encodeURIComponent(ce)+'\'))">';
  var _capSet0={};(M.rowsAll||[]).forEach(function(r){if(r.ce===ce&&r.cap&&r.cap!=="-")_capSet0[r.cap]=1});
  var _rc=(M.rowsAll||[]).filter(function(r){return r.ce===ce&&!(r.rm&&_capSet0[r.rm])}),_bc={};
  _rc.forEach(function(r){var cp2=r.cap||"-";var o3=_bc[cp2]=_bc[cp2]||{n:0,cn:0,act:0};o3.n++;var mw3=r.month||{};o3.cn+=(mw3.cn||0);o3.act+=(mw3.act||0)});
  var _tlOK=tl.filter(function(cp2){var o3=_bc[cp2];if(!o3)return true;var roleBad2=/quality|\bqa\b|trainer|\bmis\b|\bhr\b|admin|recruit/i.test(cp2);return !(roleBad2||(o3.cn===0&&o3.act===0&&o3.n<=1))});
  var _tlShow=_tlOK.filter(function(c){var o4=_bc[c];return o4&&o4.n>0});
  h+='<div class="cxch"><b>'+esc(ce)+'</b><span class="cxtl">'+(_tlShow.length?(_tlShow.length<=2?('TL: '+esc(_tlShow.join(" and "))):('TLs: '+_tlShow.length+' in this centre \u00b7 top: '+esc(_tlShow.slice(0,2).join(", ")))):'TL: no sales TL named in the report files')+'</span>'+(one?'':'<span class="cxo">Open \u2192</span>')+'</div>';
  h+='<div class="cxr" style="grid-template-columns:repeat(3,minmax(0,1fr))">';
  var l=LR&&LR.by[ce]?LR.by[ce]:null;
  var _aps=null;try{var _dk=(typeof dcKey==="function")?dcKey(ce):null;var _dc=_dk?((typeof DC!=="undefined"&&DC)?DC[_dk]:null):null;_aps=_dc&&_dc.apS?_dc.apS:null}catch(e){_aps=null}
  var _sec=function(t){return '<div style="grid-column:1/-1;font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);margin:5px 0 0">'+t+'</div>'};
  var _pc=function(a,b2){return b2?(' \u00b7 '+Math.round(100*a/b2)+' in 100'):''};
  h+=_sec('Lead Report \u00b7 this month');
  h+=tile(l?fn0(l.leads):'-','leads came in');
  h+=tile(l?(fn0(l.touched)+_pc(l.touched,l.leads)):'-','touched at least once');
  h+=tile(l?(fn0(l.w)+_pc(l.w,l.leads)):'-','workable');
  h+=tile(l?fn0(l.nw):'-','non-workable');
  h+=tile(l?(fn0(l.np)+_pc(l.np,l.leads)):'-','not pitched');
  h+=tile(l?fn0(l.conv!=null?l.conv:l.cv):'-','converted');
  h+=tile(l?fn0(l.never):'-','never touched');
  h+=_sec('Appointments \u00b7 appointment report');
  h+=tile(_aps?fn0(_aps.b):'-','booked');
  h+=tile(_aps?fn0(_aps.d):'-','attended (done)');
  h+=tile(_aps?fn0(_aps.c):'-','paid');
  h+=_sec('Sales \u00b7 report files');
  h+=tile(b?(judged?(act+' vs '+eNum(exp)):(act+' paid')):'-',judged?('sales in the report files vs expected \u00b7 '+(Math.abs(gap)<0.5?'about right':(gap>0?eF1(gap)+' ahead':eF1(-gap)+' short'))):(b?'sales in the report files (too little history to judge)':'no sales row for this centre'),true);
  if(extra){var ex=null;try{ex=extra(ce)}catch(e){ex=null}if(ex)h+=tile(ex.v,ex.lab,true)}
  h+='</div>';
  if(g&&g.top){var t=g.top;
   h+='<div class="cxl"><b>Worst step:</b> '+esc(t.from)+' \u2192 '+esc(t.to)+' - only <b>'+Math.round(100*t.own)+' in 100</b> move on, against the team normal of '+Math.round(100*t.norm)+'. That is about <b>'+eF1(t.behind)+' sales short</b> of its own normal.</div>';
  }else h+='<div class="cxl"><b>Worst step:</b> no step in this centre is clearly below the team normal with the data loaded.</div>';
  var lv=(l&&l.never>0&&l.touched>0&&act>0)?Math.round(l.never*act/l.touched):null;
  if(l&&l.never>0){
   h+='<div class="cxl"><b>Money leak:</b> the Lead Report shows '+fn0(l.never)+' of its '+fn0(l.leads)+' leads were never touched, and '+fn0(l.touched)+' were touched at least once.'+(lv&&lv>0?(' If every one of the '+fn0(l.never)+' is touched and pays at this month\'s rate - 1 payment for every '+Math.round(l.touched/act)+' touched leads - that is about <b>'+lv+' more payment'+(lv===1?'':'s')+'</b>. This is a scenario, not a forecast.'):'')+'</div>';
  }else if(!l){
   h+='<div class="cxl"><b>Money leak:</b> the Lead Report has not loaded for this centre yet, so the untouched-lead count is not shown rather than guessed.</div>';
  }else if(g&&g.top){
   h+='<div class="cxl"><b>Money leak:</b> about <b>'+eF1(g.top.behind)+' sales</b> short at the step above, against its own normal. No leads are stuck at the first step in this centre.</div>';
  }else h+='<div class="cxl"><b>Money leak:</b> nothing is leaking against its own normal right now.</div>';
  var qs=[];
  if(!hasAp)qs.push('No appointment file for '+esc(ce)+' this month - which file is missing, and who drops it?');
  else{
   if(l&&l.never>0)qs.push('Who calls the '+fn0(l.never)+' '+esc(ce)+' leads that no one has touched yet, oldest first, and by when?');
   if(g&&g.top)qs.push('Why do only '+Math.round(100*g.top.own)+' in 100 go from '+esc(g.top.from)+' to '+esc(g.top.to)+' here, when the team normal is '+Math.round(100*g.top.norm)+'? Who owns that this week?');
   if(judged&&gap<-0.5)qs.push('Which TL sits with '+esc(ce)+' on the '+eF1(-gap)+' sales it is short of its own normal, and on which day?');
   else if(judged&&gap>0.5)qs.push('What is '+esc(ce)+' doing that the other centres should copy?');
   else qs.push('Is the plan for the rest of the month written down for '+esc(ce)+', with the leads each person owns?');
  }
  var rd=ceSheetRead();
  var lrAt=(LR&&LR.readAt)?new Date(LR.readAt).toLocaleString("en-IN"):"";
  h+='<div class="cxs">Source: leads, touched, workable, non-workable, not pitched, converted and never touched come from the <b>Lead Report</b> (the lead sheet)'+(lrAt?(' - last read '+esc(lrAt)):'')+'. Booked, attended and paid appointments are that centre\'s own appointment report row. Sales and the team normal come from this month\'s report files'+(M.td?(' to '+esc(M.td)):'')+'.'+' TL names come from the report files'+(rd?(' \u00b7 Sales Report sheet last read '+esc(rd)):'')+'. Two sources, shown separately, never added together.</div>';
  h+='</div>';
 });
 h+='</div><div class="cxn">Numbers on this page, by source: leads, touched and never touched come from the Lead Report (lead sheet); sales, appointments and the team normal come from this month\'s report files; the Sales Report sheet is shown separately and never added. Nothing is recalculated for these boxes.</div></div>';
 return h;
}

function wireEst(){var _tb=$("estTabs");if(_tb){var _cur=EST.etab||"s";[].forEach.call(_tb.querySelectorAll("button[data-et]"),function(b){b.classList.toggle("on",b.getAttribute("data-et")===_cur);b.onclick=function(e){e.stopPropagation();var k=this.getAttribute("data-et");EST.etab=k;[].forEach.call(_tb.querySelectorAll("button[data-et]"),function(x){x.classList.toggle("on",x.getAttribute("data-et")===k)});[].forEach.call(root.querySelectorAll(".etp"),function(pp){pp.classList.toggle("on",pp.getAttribute("data-etp")===k)});try{window.scrollTo({top:0,behavior:"smooth"})}catch(e){window.scrollTo(0,0)}}});[].forEach.call(root.querySelectorAll(".etp"),function(pp){pp.classList.toggle("on",pp.getAttribute("data-etp")===_cur)})}var mo=$("estMo");[].forEach.call(root.querySelectorAll("button[data-ce]"),function(b){b.onclick=function(e){e.stopPropagation();setCentre(this.getAttribute("data-ce"));renderEst()}});[].forEach.call(root.querySelectorAll("tr[data-ce]"),function(r){r.onclick=function(e){e.stopPropagation();setCentre(this.getAttribute("data-ce"));renderEst()}});if(mo)mo.onchange=function(){EST.mon=this.value;renderEst()};if(typeof LED==="object"&&LED&&!LED.data&&!LED.busy)ledLoad();var c=$("estCe");if(c)c.onchange=function(){setCentre(this.value);renderEst()};
 [].forEach.call(root.querySelectorAll("button[data-ew]"),function(b){b.onclick=function(e){e.stopPropagation();EST.win=b.getAttribute("data-ew");renderEst()}})}
function stTbl(arr){return eTbl(["Stage","Of","Moved on","Rate","Team normal","Status"],arr.map(function(s){var d=s.own==null||s.norm==null?null:100*(s.own-s.norm);return '<tr><td class="l"><b>'+esc(s.from)+' \u2192 '+esc(s.to)+'</b></td><td>'+fn0(s.den)+'</td><td>'+fn0(s.num)+'</td><td>'+(s.own==null?"-":eF1(100*s.own)+"%")+'</td><td>'+(s.norm==null?"-":eF1(100*s.norm)+"%")+'</td><td class="l">'+(s.thin?'<span class="mpl b">too few ('+s.den+')</span>':s.behind>0?'<span class="mpl r">'+eF1(s.behind)+' sales behind</span>':'<span class="mpl g">at or above normal</span>')+'</td></tr>'}))}
function estPop(a){var M=EST.m||eModel(),i=a.indexOf(":"),k=i<0?a:a.slice(0,i),v=i<0?"":a.slice(i+1);
 if(k==="ai"){var ix=+v,A=EST.ai&&EST.ai[ix];if(!A)return;return openPanel("\ud83d\udd0e Where this line comes from",'<div class="mnote">'+A.d+'</div>')}
 if(k==="day"){var pr=v.split("|"),rm0=decodeURIComponent(pr[0]),d0=pr[1],DD=eDayData(M),p0=DD.people.filter(function(x){return x.rm===rm0})[0];
  if(!p0)return openPanel("\ud83d\udcc5 "+esc(rm0),"No data for this person.");
  var ca=p0.calls[d0]||0,cn=p0.conn[d0]||0,dc=p0.dc[d0]||0,sl=p0.sale[d0]||0;
  var body='<div class="mnote">'+esc(eDayWord(p0,d0))+'</div><div class="gt4">'
   +'<div class="gw" style="--c:var(--p7)"><div class="big">'+ca+'</div><div class="t">Calls dialled</div></div>'
   +'<div class="gw" style="--c:var(--p2)"><div class="big">'+cn+'</div><div class="t">Calls picked up</div><div class="a">Own normal: '+eF1(p0.avg)+' a day</div></div>'
   +'<div class="gw" style="--c:var(--p8)"><div class="big">'+dc+'</div><div class="t">Appointments done</div></div>'
   +'<div class="gw" style="--c:var(--p4)"><div class="big">'+sl+'</div><div class="t">Sales paid</div></div></div>';
  var nm=[];p0.sl.forEach(function(l){if(l.pd===d0)nm.push("<b>"+esc(l.nm||l.id||"Lead")+"</b> - sale")});p0.dcl.forEach(function(l){if(l.dd===d0&&!l.conv)nm.push(esc(l.nm||l.id||"Lead")+" - appointment done, not paid")});
  if(nm.length)body+='<div class="mbx"><div class="gh">People that day</div><div class="gtxt">'+nm.join("<br>")+'</div></div>';
  if(!ca&&!cn&&!dc&&!sl)body+='<div class="mnote">Nothing was logged for this person on this day. That is not a weak day - it is no activity.</div>';
  return openPanel("\ud83d\udcc5 "+esc(rm0)+" - "+DN[eDow(d0)]+" "+d0,body)}
 if(k==="tday"){var d1=v,DD2=eDayData(M),ca2=0,cn2=0,dc2=0,sl2=0,ls=[];
  DD2.people.forEach(function(p){ca2+=p.calls[d1]||0;cn2+=p.conn[d1]||0;dc2+=p.dc[d1]||0;sl2+=p.sale[d1]||0;if(p.act.length)ls.push(esc(p.rm)+": "+(p.calls[d1]||0)+" dialled, "+(p.conn[d1]||0)+" picked up, "+(p.dc[d1]||0)+" appt, "+(p.sale[d1]||0)+" sales")});
  return openPanel("\ud83d\udcc5 "+DN[eDow(d1)]+" "+d1,'<div class="gt4"><div class="gw" style="--c:var(--p7)"><div class="big">'+ca2+'</div><div class="t">Calls dialled</div></div><div class="gw" style="--c:var(--p2)"><div class="big">'+cn2+'</div><div class="t">Calls picked up</div></div><div class="gw" style="--c:var(--p8)"><div class="big">'+dc2+'</div><div class="t">Appointments done</div></div><div class="gw" style="--c:var(--p4)"><div class="big">'+sl2+'</div><div class="t">Sales paid</div></div></div><div class="gtxt">'+ls.join("<br>")+'</div>')}
 if(k==="why"){var wk=decodeURIComponent(v);return openLeads("\ud83d\udeab "+esc(WHY[wk]?WHY[wk][0]:wk),EST.x.cases.filter(function(c){return c.why===wk}).map(function(c){return c.l}),WHY[wk]?esc(WHY[wk][1]):"")}
 if(k==="tgt")return openPanel("\ud83c\udfaf Targets from the Prospect sheet",eTbl(["Counsellor","Target","Sales so far","Achieved"],(EST.tp||[]).map(function(r){return r.replace(/ class="ck" data-pop="[^"]*"/,"")})));
 if(k==="fun"||k==="list"||k==="src"||k==="pend")return estPop2(k,v);
 if(k==="help")return openPanel("\u2139\ufe0f How to read Estimate &amp; Gaps",'<div class="mnote" style="margin:0 0 10px">Everything here is computed from your own report files. Nothing is a target we made up, and no outside benchmark is used. Where the data is thin the page says so.</div>'
  +'<div class="mins g"><b>1. The top line</b><small>The single place where the most sales are being lost against your own normal: one counsellor at one stage, with the action to take. Click it to open that counsellor.</small></div>'
  +'<div class="mins g"><b>2. Expected vs actual (today, this week, this month)</b><small>Expected = the connected calls that happened in that window \u00d7 your centre\u2019s sales per connected call over all the data. Actual = sales whose payment date falls in that window. A negative gap means fewer sales than your own normal gives for the same calling.</small></div>'
  +'<div class="mins g"><b>3. Where does it break</b><small>Two chains are followed. Leads \u2192 Touched \u2192 Pitched \u2192 Interested \u2192 Sale, and Dialled \u2192 Connected \u2192 Detailed conversation (DC) \u2192 Sale. For each counsellor we compare every step with the team\u2019s own rate for that step and count the gap in sales. The biggest gap is the break point.</small></div>'
  +'<div class="mins g"><b>4. Who sells on which day</b><small>Sales placed on their payment weekday, per counsellor. With only a few weeks of data each weekday has few examples, so read it as a hint.</small></div>'
  +'<div class="mins"><b>Assumptions</b><small>A stage needs at least '+MINN+' leads or calls before it is judged (a rule to avoid guessing from tiny numbers). DC is Detailed Conversation from the Call Summary report. The month projection assumes the pace so far continues on every weekday that has had calls. Sales belong to the counsellor who owns the lead.</small></div>');
 if(k==="win"){var x=M.win[v],r=M.rows;return openPanel("\ud83d\udcca "+eWinName(v)+" \u00b7 how the estimate is made",'<div class="mkp"><div class="mk" style="--c:var(--p7)"><b>'+fn0(x.cn)+'</b><span>Connected calls</span><small>'+M.W[v][0]+(M.W[v][0]!==M.W[v][1]?" to "+M.W[v][1]:"")+'</small></div><div class="mk" style="--c:var(--p3)"><b>'+eF1(x.exp)+'</b><span>Expected sales</span><small>at your own rate</small></div><div class="mk" style="--c:var(--p4)"><b>'+x.act+'</b><span>Actual sales</span><small>by payment date</small></div><div class="mk" style="--c:'+(x.gap<0?"var(--p6)":"var(--p4)")+'"><b>'+eSg(x.gap)+'</b><span>Gap</span><small>'+(x.pct!=null?Math.round(x.pct)+"%":"too small for a %")+'</small></div></div>'
  +'<div class="mnote" style="margin:0 0 10px">Each centre\u2019s own rate (sales per connected call over all its data): '+r.map(function(c){return esc(c.ce)+" "+(c.rate==null?"-":eF1(100*c.rate)+"% ("+c.sl+" sales / "+fn0(c.cn)+" connected calls)")}).join("; ")+'. '+(x.exp<1?"Expected is under 1 sale, so the gap is a small-number result and can swing on a single payment.":"")+'</div>'
  +eTbl(["Counsellor","Connected","Should have","Got","Gap"],M.rowsAll.filter(function(q){return q[v].cn>0||q[v].act>0}).map(function(q){var y=q[v];return '<tr><td class="l">'+esc(q.rm)+'</td><td>'+fn0(y.cn)+'</td><td>'+eF1(y.exp)+'</td><td><b>'+y.act+'</b></td><td>'+eGapCell(y.act-y.exp,y.exp)+'</td></tr>'})))}
 if(k==="proj")return openPanel("\ud83d\udd2d Projected month end",'<div class="mnote" style="margin:0 0 10px">Sales so far this month: <b>'+M.win.month.act+'</b> over <b>'+M.activeDays+'</b> working days (days with calls, from '+esc(M.firstDay||"-")+'). That is '+(M.activeDays?eF1(M.win.month.act/M.activeDays):"-")+' sales a working day. Remaining working days this month: <b>'+M.remDays+'</b> (days of the month after '+esc(M.td)+' that fall on a weekday where you have called before). Projection = '+M.win.month.act+' + '+(M.activeDays?eF1(M.win.month.act/M.activeDays):"-")+' \u00d7 '+M.remDays+' = <b>'+(M.proj==null?"-":eF1(M.proj))+'</b>.</div><div class="mins"><b>Assumption, not a promise</b><small>It assumes the pace so far holds. '+(M.activeDays<10?"Only "+M.activeDays+" working days of data so far, so this can move a lot.":"")+' Leave days, holidays and lead-flow changes are not known to this page.</small></div>');
 if(k==="rm"){var nme=decodeURIComponent(v),g=M.list.filter(function(q){return q.rm===nme})[0];if(!g)return;
  var rr=D.rms.filter(function(q){return q.rm===nme})[0]||{hrs:[]},ow=M.rowsAll.filter(function(q){return q.rm===nme});
  var hr=(rr.hrs||[]).map(function(x){return '<tr><td class="l">'+x[0]+':00</td><td>'+x[1]+'</td><td>'+(x[1]?Math.round(100*x[2]/x[1])+"%":"-")+'</td></tr>'});
  return openPanel("\ud83e\ude7a "+esc(nme),'<div class="mkp"><div class="mk" style="--c:var(--p2)"><b>'+fn0(g.leads)+'</b><span>Leads</span></div><div class="mk" style="--c:var(--p7)"><b>'+(g.hasC?fn0(g.dn):"-")+'</b><span>DCs</span></div><div class="mk" style="--c:var(--p4)"><b>'+g.sales+'</b><span>Sales</span></div><div class="mk" style="--c:var(--p6)"><b>'+eF1(g.behindTot)+'</b><span>Sales behind normal</span></div></div>'
  +(g.top?'<div class="mins r"><b>Break point: '+esc(g.top.from)+' \u2192 '+esc(g.top.to)+'</b><small>'+esc(ACT[g.top.k])+'</small></div>':'<div class="mins g"><b>No stage is clearly behind normal</b><small>'+(g.leads<MINN?"Fewer than "+MINN+" leads, so nothing is judged.":"All judged stages are at or above the team\u2019s own rate.")+'</small></div>')
  +'<h3 style="margin:6px 0 8px;font-size:.95rem">Lead stages</h3>'+stTbl(g.stL)+(g.stC.length?'<h3 style="margin:12px 0 8px;font-size:.95rem">Call stages</h3>'+stTbl(g.stC):'<div class="mnote">No Call Summary row for this counsellor, so call stages are not shown.</div>')
  +(ow.length?'<h3 style="margin:12px 0 8px;font-size:.95rem">Expected vs actual</h3>'+eTbl(["Window","Connected","Should have","Got","Gap"],["today","week","month"].map(function(w){var y=ow.reduce(function(s,q){return {cn:s.cn+q[w].cn,e:s.e+q[w].exp,a:s.a+q[w].act}},{cn:0,e:0,a:0});return '<tr><td class="l">'+eWinName(w)+'</td><td>'+fn0(y.cn)+'</td><td>'+eF1(y.e)+'</td><td><b>'+y.a+'</b></td><td>'+eGapCell(y.a-y.e,y.e)+'</td></tr>'})):'')
  +(hr.length?'<h3 style="margin:12px 0 8px;font-size:.95rem">Calls by hour</h3>'+eTbl(["Hour","Calls","Connected"],hr):'')
  +'<div style="margin-top:12px"><button class="mbtn" data-pop="est:leads:'+encodeURIComponent(nme)+'">Open all '+g.leads+' leads of '+esc(nme)+'</button></div>')}
 if(k==="leads"){var n2=decodeURIComponent(v);return openLeads("\ud83d\udc64 "+esc(n2),D.leads.filter(function(l){return l.rm===n2}))}
 if(k==="ce"){var cn2=decodeURIComponent(v),g2=M.ceDiag.filter(function(q){return q.rm===cn2})[0];if(!g2)return;return openPanel("\ud83c\udfe2 "+esc(cn2)+" against the all-centre normal",'<h3 style="margin:0 0 8px;font-size:.95rem">Lead stages</h3>'+stTbl(g2.stL)+(g2.stC.length?'<h3 style="margin:12px 0 8px;font-size:.95rem">Call stages</h3>'+stTbl(g2.stC):""))}
 if(k==="hr"){return popHour(+v)}
 if(k==="cell"){var j=v.lastIndexOf(":"),n3=decodeURIComponent(v.slice(0,j)),dw=+v.slice(j+1),p=M.pat.filter(function(q){return q.rm===n3})[0];if(!p)return;var ids={};p.ids[dw].forEach(function(x){ids[x]=1});return openLeads("\ud83d\udcb0 "+esc(n3)+" \u00b7 sales paid on a "+DNF[dw],D.leads.filter(function(l){return l.rm===n3&&ids[l.id]&&l.conv}),"Sales placed on "+DNF[dw]+"s by payment date.")}}

function estPop2(k,v){var M=EST.m,X=EST.x;
 if(k==="fun"){var f=X.st[+v];var lst=[X.L,X.L.filter(function(l){return l.cn>0}),X.L.filter(function(l){return l.dn}),X.L.filter(function(l){return l.conv})][+v];return openLeads("\ud83d\udd3b "+esc(f.n),lst,f.conv==null?"":Math.round(100*f.conv)+"% moved on from the step before, "+Math.round(100*f.drop)+"% lost.")}
 if(k==="list"){var m={never:["\ud83e\uddca Never touched",X.never],nodc:["\ud83d\udcde Called, no DC",X.noDC],dcns:["\ud83d\udeab DC done, no sale",X.dcNoSale]}[v];return openLeads(m[0],m[1])}
 if(k==="src"){var s2=decodeURIComponent(v);return openLeads("\ud83c\udf10 "+esc(s2),X.L.filter(function(l){return l.src===s2}))}
 if(k==="pend")return openPanel("\u23f3 Projected sales from pending prospects",'<div class="mnote" style="margin:0 0 10px">Open prospects (not sold, not Not Interested, not Invalid/DND) are counted by how far they got, and each group is multiplied by your own sales rate for that step: <b>'+fn0(X.pU)+'</b> untouched \u00d7 '+(100*X.rates.rL).toFixed(2)+'% (sales per lead) + <b>'+fn0(X.pC)+'</b> called with no DC \u00d7 '+(100*X.rates.rC).toFixed(2)+'% (sales per called lead) + <b>'+fn0(X.pD)+'</b> DC done \u00d7 '+(100*X.rates.rD).toFixed(1)+'% (sales per DC) = <b>'+eF1(X.proj)+'</b> sales.</div><div class="mins"><b>Assumption, not a promise</b><small>Steps overlap, so this is a rough direction. It does not say when the sales will come. Rates are your own from this data'+(M.totSales<30?', and the sample is thin ('+M.totSales+' sales)':'')+'.</small></div>')}

function eMonName(m){if(!m){try{m=window.__hubMonth||""}catch(e){}}if(!m)return "-";var a=String(m).split("-");return ["January","February","March","April","May","June","July","August","September","October","November","December"][+a[1]-1]+" "+a[0]}
function eMonthsOf(keys){var m={};keys.forEach(function(k){var c=DC[k];if(!c)return;(c.leads||[]).forEach(function(l){if(l.d)m[l.d.slice(0,7)]=1;if(l.pd)m[l.pd.slice(0,7)]=1});(c.dailyc||[]).forEach(function(x){if(x.d)m[x.d.slice(0,7)]=1})});return Object.keys(m).sort()}
function eClone(c,mon){var o=Object.assign({},c);o.allLeads=c.leads||[];o.leads=o.allLeads.filter(function(l){return l.d&&l.d.slice(0,7)===mon});
 o.rms=(c.rms||[]).map(function(r){var q=Object.assign({},r);if(r.dy&&r.dy.length){var y=r.dy.filter(function(z){return z[0].slice(0,7)===mon});q.dy=y;q.calls=y.reduce(function(a,z){return a+z[1]},0);q.conn=y.reduce(function(a,z){return a+z[2]},0)}return q});
 o.dailyc=(c.dailyc||[]).filter(function(x){return x.d.slice(0,7)===mon});var last=o.dailyc.length?o.dailyc[o.dailyc.length-1].d:null;if(last)o.today=last;else if(String(c.today||"").slice(0,7)>mon)o.today=mon+"-28";
 var ds=o.dailyc.map(function(x){return x.d});if(ds.length)o.period=ds[0]+" to "+ds[ds.length-1];return o}
function renderEst(){
 var oD=D,oDC=DC;try{var keys=eKeys().length?eKeys():ceNames();EST.months=eMonthsOf(keys);EST.repMonths=EST.months.slice();var _lm=(typeof LED==="object"&&LED&&LED.data)?ledMonths(ledRows()):[];_lm.forEach(function(m){if(EST.months.indexOf(m)<0)EST.months.push(m)});EST.months.sort();if(!EST.months.length){EST.months=[(D.today&&D.today!=="0000"?D.today:"2026-01").slice(0,7)];EST.fall=1}/* build 312f (1 Jan): the month list used to wait for the ledger read, so the first E&G render offered
   one month and the note said "1 months". The window now runs from January 2021 to the latest month with
   data straight away; months that only have ledger/DC data say so on their own blocks. */if(EST.months.length<12){var _eEnd=EST.months[EST.months.length-1]||((D.today&&D.today!=="0000"?D.today:"2026-12").slice(0,7));var _gen=[],_gy=2021,_gm=1;while(_gy<2100){var _gk=_gy+"-"+("0"+_gm).slice(-2);_gen.push(_gk);if(_gk>=_eEnd)break;_gm++;if(_gm>12){_gm=1;_gy++}}EST.months=_gen}
  else if(!EST.mon||EST.fall||EST.months.indexOf(EST.mon)<0){EST.fall=0;EST.mon=(EST.repMonths&&EST.repMonths.length?EST.repMonths[EST.repMonths.length-1]:EST.months[EST.months.length-1])}
  var mon=EST.mon,F={};Object.keys(DC).forEach(function(k){F[k]=eClone(DC[k],mon)});EST.noData=eKeys().filter(function(k){return DC[k]&&DC[k].leads&&DC[k].leads.length&&!F[k].leads.length&&!F[k].dailyc.length}).map(function(k){return k});
  DC=F;D=st.ce==="All"?mergeD(ceNames().map(function(k){return F[k]})):(F[dcKey(st.ce)]||emptyD());
  renderEstIn()}finally{D=oD;DC=oDC}}
/* ---------- silent refresh: no re-render while a popup is open, no re-render when nothing changed, keep scroll ---------- */
(function(){
 var _re=renderEst;
 renderEst=function(){
  try{var d=document.getElementById("czPop");if(d&&d.open){window.__rePend=1;return}}catch(e){}
  var sig="";try{sig=[EST.mon,EST.etab,EST.win,(typeof st!=="undefined"&&st?st.ce:""),(typeof DC!=="undefined"&&DC?Object.keys(DC).length:0),(typeof D!=="undefined"&&D&&D.today?D.today:""),(typeof ROSTER!=="undefined"&&ROSTER?ROSTER.length:0),(typeof LED==="object"&&LED&&LED.at)||"",(window.LA?Object.keys(LA.days||{}).length:0),(window.__LR&&window.__LR.readAt)||"",(typeof prs!=="undefined"&&prs&&prs.data&&prs.data.readAt)||""].join("|")}catch(e){}
  if(sig&&sig===window.__reSig&&!window.__reForce)return;
  var el=document.getElementById("mcc"),q=el,top=0;
  try{while(q&&q.scrollHeight<=q.clientHeight+4)q=q.parentElement;if(q)top=q.scrollTop}catch(e){}
  try{_re.apply(this,arguments)}catch(e){}
  window.__reSig=sig;
  try{if(q)q.scrollTop=top}catch(e){}
 };
 window.__reFlush=function(){if(window.__rePend){window.__rePend=0;window.__reForce=1;try{renderEst()}catch(e){}window.__reForce=0}};
})();

function estPopW(a){var oD=D,oDC=DC;try{var F={};Object.keys(DC).forEach(function(k){F[k]=eClone(DC[k],EST.mon)});DC=F;D=st.ce==="All"?mergeD(ceNames().map(function(k){return F[k]})):(F[dcKey(st.ce)]||emptyD());return estPop(a)}finally{D=oD;DC=oDC}}

function openList(kind){var L=leads(),n=L.length,td=D.today;
 var nw=L.filter(function(l){return l.st==="NEW LEAD"}),oldN=nw.filter(function(l){return age(l)>=2}).length;
 if(kind==="all")return openLeads("🧲 All leads",L,"Every RETAIL lead in the dropped files for "+esc(D.period)+". A lead counts as a sale when its status shows a conversion. This is the base every other number on the page is built from.");
 if(kind==="touched")return openLeads("✅ Touched leads",L.filter(function(l){return l.touched}),"At least one call is logged on these leads. Everything after this step in the funnel is decided here: the leads that were never touched are the ones that cannot convert.");
 if(kind==="sales")return openLeads("💰 Converted leads (sales)",L.filter(function(l){return l.conv}),"Only the leads that actually converted. Conv % on the page is this count divided by all leads ("+pc(sum(L,function(l){return l.conv}),n)+"). Everything else on the page exists to explain why this number is not higher.");
 if(kind==="int")return openLeads("⭐ Interested leads",L.filter(function(l){return l.st==="INTERESTED"}),"Leads that said yes to the pitch but have not paid yet. They close far faster than a new lead - if any of these has gone quiet for 2+ days it is on the Rescue List.");
 if(kind==="onb")return openLeads("📝 Onboarding leads",L.filter(function(l){return l.st==="ONBOARDING"}),"Payment or KYC is in progress. These are not sales yet - a stalled onboarding is the most expensive kind of lead to lose, so check the ones with no recent touch first.");
 if(kind==="newl")return openLeads("🧊 Untouched leads (NEW LEAD)",nw,"Still on NEW LEAD, which means no call has been logged yet. "+oldN+" of these are already 2+ days old. A fresh lead loses value every day, so these are the first calls of the day.");
 if(kind==="np")return openLeads("📭 Contacted but not pitched",L.filter(function(l){return l.sub==="NOT PITCHED"}),"Calls happened but the sub-status is still NOT PITCHED - the 60-second pitch was never made. Fixing this is the cheapest extra sale available, because the lead is already answering the phone.");
 if(kind==="pit")return openLeads("🎯 Pitched leads",L.filter(function(l){return l.sub==="PITCHED"}),"The pitch was made and the lead has not paid yet. These need a payment link or an appointment, not another introduction call.");
 if(kind==="hot")return openLeads("🔥 Interested + Onboarding + Sales",L.filter(function(l){return l.st==="INTERESTED"||l.st==="ONBOARDING"||l.conv}),"Everything that has moved past the pitch: interested, onboarding, and already converted. This is the real pipeline on top of the raw lead count.")}
mdl.onclick=function(mce){if(mce.target===mdl||(mce.target.classList&&mce.target.classList.contains("mmx"))){mdl.hidden=true;return}
 var pp2=mce.target.closest&&mce.target.closest("[data-pop^=\"est:\"]");if(pp2){popOpen(pp2.getAttribute("data-pop"));return}
 var lr=mce.target.closest&&mce.target.closest("tbody tr");if(lr){var lid2=rowLeadId(lr);if(lid2){openLead(lid2);return}}
 var th=mce.target.closest&&mce.target.closest("th[data-tb]");if(th){var id=th.getAttribute("data-tb"),mk=th.getAttribute("data-k");var so=st.sort[id]||{mk:mk,d:1};if(so.mk===mk)so.d*=-1;else so={mk:mk,d:1};st.sort[id]=so;
  var html=mdl.querySelector(".mmc");if(html){var ttl=mdl.__ttl,list=mdl.__list;if(mdl.__drill){openDrill(mdl.__drill)}else if(list){openLeads(ttl,list);mdl.__ttl=ttl;mdl.__list=list}}return}};
var _ol=openLeads;openLeads=function(t,l){mdl.__ttl=t;mdl.__list=l;mdl.__drill=null;_ol(t,l)};
var _od=openDrill;openDrill=function(r){mdl.__drill=r;_od(r)};
/* ---------- file parsing (daily mdrop) ---------- */
function dstr(v){if(v==null||v==="")return null;if(v instanceof Date)return new Date(v.getTime()+12*36e5).toISOString().slice(0,10);return String(v).slice(0,10)}
function prep(F){var rd=function(n){return F[n]||[]};var nl=rd("new"),rp=rd("rep"),ls=rd("ls"),ac=rd("act"),cs=rd("cs");
 var cap={};cs.forEach(function(r){cap[r["Counsellor"]]=r["Captain Counsellor"]});
 var lsx={};ls.forEach(function(r){lsx[r.lead_id]=r});
 var calls=ac.filter(function(r){return r.activity_type==="CALL"}).map(function(r){var du=r.call_duration;return {cid:String(r.contact_id),by:r.activity_created_by||"?",dt:String(r.activity_created_at||""),conn:du!==""&&du!=null&&!isNaN(+du),dur:du!==""&&du!=null&&!isNaN(+du)?+du:0}});
 var today="0000";calls.forEach(function(c){var d=c.dt.slice(0,10);if(d>today)today=d});
 if(today==="0000"){nl.concat(rp).forEach(function(r){var d=dstr(r.lead_created_date||r.repeat_lead_created_date);if(d&&d>today)today=d})}
 var mk=function(r,kind){var n=kind==="New";var o=lsx[r.lead_id];var lc=0;try{lc=(JSON.parse(String(o&&o.activity_summary||"{}").replace(/'/g,'"')).CALL)||0}catch(mce){}
  var src=((n?r.lead_utm_source:r.repeat_lead_utm_source)||"Unknown").replace("Whatsapp","WhatsApp").replace(/^Email$/,"EMAIL");
  return {id:+r.contact_id,rm:r.counsellor_name||"Unassinged",src:src,kind:kind,d:dstr(n?r.lead_created_date:r.repeat_lead_created_date),st:r.lead_status,sub:r.lead_sub_status,last:o?dstr(o.last_activity_date):null,calls:lc,conv:+r.converted||0,pd:(+r.converted&&nz(r.payment_date))?dstr(r.payment_date):null,touched:+r.touched||0,ch:[],dc:0,cn:0,mbd:0}};
 var leads=nl.map(function(r){return mk(r,"New")}).concat(rp.map(function(r){return mk(r,"Repeat")}));
 var byid={};leads.forEach(function(l){byid[String(l.id)]=l});
 calls.forEach(function(c){var l=byid[c.cid];if(!l)return;l.dc++;if(c.conn){l.cn++;var h=+c.dt.slice(11,13);if(h>=0&&l.ch.indexOf(h)<0)l.ch.push(h);l.mbd=Math.max(l.mbd,Math.round(c.dur))}});
 leads.forEach(function(l){l.ch.sort()});
 var apS=null,apFut=[];
 if(F.ap&&F.ap.length){apS={b:0,d:0,c:0,fut:0};F.ap.forEach(function(r){var id=r.contact_id;if(id===""||id==null)return;var l=byid[String(id)];var done=String(r.is_appointment_completed)==="1"||r.is_appointment_completed===true;var paid=nz(r.payment_date)||nz(r.subscription_start_date);
  if(l){l.ab=1;if(done){l.dn=1;l.dd=dstr(r.appointment_completed_date)}}
  apS.b++;if(done)apS.d++;if(paid)apS.c++;var bd=dstr(r.appointment_booked_date),bt=String(r.appointment_booked_time||"").slice(0,5);
  if(!done&&bd&&bd>=today){apS.fut++;apFut.push({id:+id,rm:l?l.rm:String(r.lead_rm_name||"?"),d:bd,t:bt})}});
  apFut.sort(function(a,b){return (a.d+a.t)<(b.d+b.t)?-1:1});apFut=apFut.slice(0,25)}
 var csm={};(F.csm||[]).forEach(function(r){var n=String(r["Counsellor"]||"").trim();if(!n||/^(grand total|total)$/i.test(n))return;
  var get=function(p){var k=Object.keys(r).filter(function(x){return x.indexOf(p)===0})[0];return k?r[k]:null};
  var tt=String(get("Talktime")||"00:00:00").split(":").filter(function(x){return x.trim()!==""}),secs=0;try{secs=(+tt[0])*3600+(+tt[1])*60+Math.floor(+tt[2]);if(isNaN(secs))secs=0}catch(mce){}
  var gi=function(x){var v=Math.floor(+x||0);return isNaN(v)?0:v};
  csm[n]={cal:gi(get("Called")),pc:gi(get("Had a Phone Conver")),dc2:gi(get("Detailed Conversat")),talk:secs,tot:gi(get("Total Calls"))}});
 var by={};leads.forEach(function(l){(by[l.rm]=by[l.rm]||[]).push(l)});
 var cc={},gh={},dayc={};
 calls.forEach(function(c){var x=cc[c.by]=cc[c.by]||{n:0,c:0,dur:0,tn:0,tc:0,hrs:{}};x.n++;x.dur+=Math.round(c.dur);
  var h=+c.dt.slice(11,13),d=c.dt.slice(0,10);
  if(h>=10&&h<=19){var hh2=x.hrs[h]=x.hrs[h]||[0,0];hh2[0]++;var g=gh[h]=gh[h]||[0,0];g[0]++;if(c.conn){hh2[1]++;g[1]++}}
  if(c.conn)x.c++;
  var yy=(x.dy=x.dy||{})[d]=(x.dy||{})[d]||[0,0];yy[0]++;if(c.conn)yy[1]++;
  if(d===today){x.tn++;if(c.conn)x.tc++}
  var dc2=dayc[d]=dayc[d]||[0,0];dc2[0]++;if(c.conn)dc2[1]++});
 var rms=Object.keys(by).map(function(rm){var g=by[rm],c=cc[rm]||{n:0,c:0,dur:0,tn:0,tc:0,hrs:{}};
  return {rm:rm,cap:cap[rm]||"-",leads:g.length,touched:g.reduce(function(a,l){return a+l.touched},0),notp:g.filter(function(l){return l.sub==="NOT PITCHED"}).length,pitched:g.filter(function(l){return l.sub==="PITCHED"}).length,interested:g.filter(function(l){return l.st==="INTERESTED"}).length,newl:g.filter(function(l){return l.st==="NEW LEAD"}).length,sales:g.reduce(function(a,l){return a+l.conv},0),calls:c.n,conn:c.c,dur:c.dur,tcalls:c.tn,tconn:c.tc,hrs:Object.keys(c.hrs).map(function(h){return [+h,c.hrs[h][0],c.hrs[h][1]]}).sort(function(a,b){return a[0]-b[0]}),dy:Object.keys(c.dy||{}).sort().map(function(d){return [d,c.dy[d][0],c.dy[d][1]]})}});
 var cnt=function(a,mk){var m={};a.forEach(function(l){if(l.d)m[l.d]=(m[l.d]||0)+1});return Object.keys(m).sort().map(function(d){return {d:d,n:m[d]}})};
 var ds=leads.map(function(l){return l.d}).filter(Boolean).sort();
 rms.forEach(function(r){if(csm[r.rm])r.cs=csm[r.rm]});
 return {apS:apS,apFut:apFut,csm:csm,leads:leads,rms:rms,hours:Object.keys(gh).map(function(h){return {h:+h,n:gh[h][0],conn:gh[h][1]}}).sort(function(a,b){return a.h-b.h}),dailyc:Object.keys(dayc).sort().map(function(d){return {d:d,n:dayc[d][0],conn:dayc[d][1]}}),days:cnt(leads.filter(function(l){return l.kind==="New"})),rdays:cnt(leads.filter(function(l){return l.kind==="Repeat"})),caps:Object.keys(rms.reduce(function(m,r){if(r.cap!=="-")m[r.cap]=1;return m},{})).sort(),period:(ds[0]||"?")+" to "+today,today:today}}
function ensureBase(cb){if(fun.base)return cb();var gsr=(typeof GSR==='function'?GSR():null);if(!gsr)return cb();
 gsr.withSuccessHandler(function(b){fun.base=b;cb()}).withFailureHandler(function(){cb()}).getAgentFunnel({month:"",from:"",to:"",part:"base",centre:""})}
function canonC(c){var bc=(fun.base&&fun.base.centres)||[];if(!bc.length)return {n:c,ok:null};var k=nm(c),k2=k.replace(/\s+/g,"");
 var m=bc.filter(function(x){return nm(x)===k})[0]||bc.filter(function(x){return nm(x).replace(/\s+/g,"")===k2})[0]||bc.filter(function(x){var y=nm(x).replace(/\s+/g,"");return y.length>=4&&k2.length>=4&&(y.indexOf(k2)>=0||k2.indexOf(y)>=0)})[0];
 return m?{n:m,ok:true}:{n:c,ok:false}}
function walkEntries(ents){var out=[];
 var rdAll=function(dr){return new Promise(function(res,rej){var all=[],rdr=dr.createReader();(function go(){rdr.readEntries(function(b){if(!b.length)return res(all);all=all.concat([].slice.call(b));go()},rej)})()})};
 var walk=function(e){if(e.isFile)return new Promise(function(res){e.file(function(f){out.push(f);res()},function(){res()})});
  if(e.isDirectory)return rdAll(e).then(function(ch){return ch.reduce(function(p,c){return p.then(function(){return walk(c)})},Promise.resolve())});return Promise.resolve()};
 return ents.reduce(function(p,e){return p.then(function(){return walk(e)})},Promise.resolve()).then(function(){return out})}
function nz(v){return v!=null&&v!==""&&String(v)!=="None"}
function cleanC(v){return String(v==null?"":v).replace(/\s+/g," ").trim()}
function loadFiles(files){if(!(window.ME&&window.ME.owner))throw new Error("Only the owner can load report files.");if(typeof XLSX==="undefined"){$("mccUp").innerHTML='<b class="mbd">Excel reader not loaded - check internet and reload.</b>';return}
 var sheets=files.filter(function(f){return /\.(xlsx|xls|csv)$/i.test(f.name)&&f.name.indexOf("~$")!==0});
 if(!sheets.length){$("mccUp").innerHTML='<b class="mbd">No Excel/CSV files found in what you dropped.</b>';return}
 var F={},FL={},used=0,ignored=0,i=0;
 var next=function(){if(i>=sheets.length)return fin();var f=sheets[i++];$("mccUp").innerHTML='⏳ Reading '+i+' of '+sheets.length+': '+esc(f.name);
  var rd=new FileReader();rd.onload=function(){try{var wb=XLSX.read(rd.result,{type:"array",cellDates:true});var rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});var mk=null;if(rows.length){var h=Object.keys(rows[0]);
   mk=h.indexOf("Captain Counsellor")>=0?"cs":h.indexOf("Talktime")>=0&&h.indexOf("Counsellor")>=0?"csm":h.indexOf("repeat_lead_created_date")>=0&&h.indexOf("lead_id")>=0&&h.indexOf("counsellor_name")>=0?"rep":h.indexOf("lead_utm_source")>=0?"new":h.indexOf("current_rm_name")>=0?"ls":h.indexOf("activity_type")>=0?"act":h.indexOf("appointment_created_date")>=0?"ap":null}
   if(mk){F[mk]=(F[mk]||[]).concat(rows);(FL[mk]=FL[mk]||[]).push(rows);used++}else ignored++}catch(mce){ignored++}
   setTimeout(next,0)};rd.onerror=function(){ignored++;setTimeout(next,0)};rd.readAsArrayBuffer(f)};
 next();
 function fin(){ensureBase(fin2)}
 function fin2(){var need=["new","rep","ls","act","cs"],miss=need.filter(function(n){return !F[n]});
  if(miss.length){$("mccUp").innerHTML='<b class="mbd">Missing report files: '+miss.join(", ")+' (new leads, repeat leads, lead status, activity, counsellor summary). Drop them together.</b>';return}
  try{
   var KEY={new:["lead_id"],rep:["lead_id"],ls:["lead_id"],cs:["Counsellor"],csm:["Counsellor"],act:["contact_id","activity_created_at","activity_created_by","activity_type"],ap:["contact_id","appointment_created_date","appointment_created_time"]};
   var KEY2=KEY;var seenK={};
   var names={};var norm=function(c){c=cleanC(c);if(!c)return "";var key=nm(c);names[key]=names[key]||c;return names[key]};
   var capC={};
   var SPEC={new:[["lead_location"],"counsellor_name"],rep:[["counsellor_location","pool_lead_location"],"counsellor_name"],ls:[["location"],"current_rm_name"],cs:[["Counsellor Location"],"Counsellor"],csm:[["Location"],"Counsellor"],ap:[["lead_rm_location"],"lead_rm_name"],act:[["location"],"activity_created_by"]};
   var G={};var put=function(k,c,r){if(!c)return;var key=k+"|"+c+"|"+KEY2[k].map(function(x){return String(r[x])}).join("|");if(seenK[key])return;seenK[key]=1;(G[c]=G[c]||{})[k]=(G[c][k]||[]);G[c][k].push(r)};
   /* a file whose rows are 90%+ one centre is that centre's report (stray rows follow it); a mixed file is split row by row */
   var place=function(k,rows){var sp=SPEC[k],own=rows.map(function(r){var c="";sp[0].forEach(function(col){if(!c)c=norm(r[col])});return c});
    if(k==="act")own=rows.map(function(r,ix){return capC[r.activity_created_by]||own[ix]});
    if(k==="cs"||k==="csm"||k==="new"||k==="rep"||k==="ls"||k==="ap")own=own.map(function(c,ix){return c||capC[rows[ix][sp[1]]]||""});
    var cnt={},tot=0;own.forEach(function(c){if(c){cnt[c]=(cnt[c]||0)+1;tot++}});var dom="",dn=0;Object.keys(cnt).forEach(function(c){if(cnt[c]>dn){dn=cnt[c];dom=c}});
    var single=tot&&dn/tot>=0.9;rows.forEach(function(r,ix){var c=single?dom:own[ix];put(k,c,r);if(k==="cs"&&c)capC[r["Counsellor"]]=c})};
   ["cs","new","rep","ls","ap","csm","act"].forEach(function(k){(FL[k]||[]).forEach(function(rows){place(k,rows)})});    RAWK=G;
   var cs2=Object.keys(G).filter(function(c){return (G[c].new||[]).length+(G[c].rep||[]).length>0});
   if(!cs2.length)throw new Error("no centre found in the location columns");
   var notes=[],unk=[];cs2.forEach(function(c){var d=prep(Object.assign({new:[],rep:[],ls:[],act:[],cs:[]},G[c]));var cn=canonC(c);if(cn.ok===false)unk.push(c);DC[cn.n]=d;notes.push(cn.n+" "+d.leads.length)});
   var keepSt=st.ce;try{localStorage.setItem("mccDC",JSON.stringify(DC));localStorage.removeItem("mccD")}catch(mce){}
   try{var snap=DC;window.GSR().withSuccessHandler(function(r){try{var t2=((r&&r.centres)||[]).map(function(x){return x.c+" "+Math.round(x.n/1024)+"KB"}).join(", ");if($("mccUp"))$("mccUp").insertAdjacentHTML("beforeend","<br><small class=\"note\">Published for granted users: "+esc(t2)+"</small>")}catch(e){}}).withFailureHandler(function(e){try{if($("mccUp"))$("mccUp").insertAdjacentHTML("beforeend","<br><small class=\"mbd\">Server publish failed: "+esc(e&&e.message||e)+"</small>")}catch(x){}}).saveMccData({dc:snap})}catch(e){}
   setCentre(ceNames().length===1?ceNames()[0]:(cs2.length===1&&keepSt&&DC[keepSt]?keepSt:"All"));
   st.cap="";st.queueRm="";st.msnRm="";fun.pros={};prs.data=null;render();
   $("mccUp").innerHTML='<b class="mgd">Updated ✔ '+used+' report files'+(ignored?(', '+ignored+' other files ignored'):'')+'. Centres: '+esc(notes.join(", "))+(F.ap?'':' · appointment file not found')+(F.csm?'':' · call summary file not found')+(unk.length?' · <span class="mbd">centre not found in the roster: '+esc(unk.join(", "))+'</span>':'')+'</b>';    try{ if(window.ME&&window.ME.owner){ setTimeout(function(){ try{ window.__mccSaveUpload(); }catch(e){} }, 600); } }catch(e){}
  }catch(mce){$("mccUp").innerHTML='<b class="mbd">Could not update: '+esc(mce.message||mce)+'</b>'}}}
window.__mccLoadFiles=loadFiles;
})();

window.__mccRetryFun=function(){fun.err="";fun.base=null;fun.lead=null;fun.pros={};loadFun()};

window.__mccRetryPrs=function(){prs.err="";prs.data=null;loadPrs()};
/* Overview: Today's sales card at top */

/* ===== build 133: phone-first top, no self-refresh loops, one daily reload ===== */
(function(){
  function label(){
    try{
      var c=document.getElementById('fc');
      var ct=c&&c.options&&c.selectedIndex>=0&&c.options[c.selectedIndex]?c.options[c.selectedIndex].text:'';
      if(/^all$/i.test(String(ct||'').trim()))ct='All centres';
      var mo=document.getElementById('month'),mt='';
      if(mo){
        var sel=[].slice.call(mo.selectedOptions||[]);
        if(!sel.length&&mo.selectedIndex>=0&&mo.options[mo.selectedIndex])sel=[mo.options[mo.selectedIndex]];
        if(sel.length){mt=String(sel[sel.length-1].text||'').trim();if(sel.length>1)mt+=' +'+(sel.length-1)}
      }
      if(!mt){var ms=document.getElementById('msum');if(ms){var t=(ms.textContent||'').match(/[A-Z][a-z]{2}-\d{4}/);if(t)mt=t[0]}}
      return (mt?mt+' \u00b7 ':'')+(ct||'All centres')+' \u25be';
    }catch(e){return 'Filters \u25be'}
  }
  function inject(){
    if(document.getElementById('b133css'))return;
    var st=document.createElement('style');st.id='b133css';
    st.textContent='@media (max-width:640px){'
      +'.side{padding:4px 6px!important}'
      +'.side img,.side svg,.side picture{max-height:72px!important;height:auto!important;width:auto!important}'
      +'body.hubFl #fl{display:none!important}'
      +'#flToggle{width:100%;margin:0 0 10px;text-align:left;font-weight:600}'
      +'}';
    document.head.appendChild(st);
  }
  function compact(){
    try{
      inject();
      if(window.innerWidth>640)return;
      var t=document.getElementById('themeChoice');
      if(t&&t.parentElement&&!t.parentElement.__hubHidden){t.parentElement.style.display='none';t.parentElement.__hubHidden=1}
      var fl=document.getElementById('fl');
      if(fl&&!document.getElementById('flToggle')){
        var b=document.createElement('button');
        b.type='button';b.id='flToggle';b.className='b';
        b.textContent=label();
        b.onclick=function(){var closed=document.body.classList.toggle('hubFl');b.textContent=closed?label():'Filters \u25b4'};
        fl.parentNode.insertBefore(b,fl);
        document.body.classList.add('hubFl');
        b.textContent=label();
      }
      var tb=document.getElementById('flToggle');
      if(tb)tb.textContent=label();
    }catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',compact);else compact();
  setTimeout(compact,1200);setTimeout(compact,3000);setTimeout(compact,6000);
  function msTo1130(){var ist=(Date.now()+330*60000)%86400000;var target=(11*3600+30*60)*1000;var d=target-ist;if(d<=0)d+=86400000;return d}
  setTimeout(function(){try{location.reload()}catch(e){}},msTo1130()+20000);
})();

/* ===== build 139 =====
   (a) SALES tile shows the same number as the "incl. today" card: once prospect data exists,
       bump the ledger tile by today's Prospect Paid. Bounded, adjusts once.
   (b) stale-session guard: a tab holding an older build id reloads once.
   (c) 15 s skeleton watchdog with a Reload button. */
(function(){
  /* build 144: one sales number for every card - ledger (recorded) + today's Prospect Paid */
try{window.__salesAsOf=function(centre){
 try{
  var base=null;
  if(centre){var o=window.__lgCentre&&window.__lgCentre();if(o)base=(o[centre]==null?0:o[centre]);}
  else{base=window.__lgSales?window.__lgSales():null;}
  if(base==null)return null;
  var td="";try{td=String((window.__prosData&&window.__prosData.nowIst)||"").slice(0,10)}catch(e){}
  /* build 320: a login with its own centres must not add every centre's Prospect Paid */
  var c=null;
  if(window.__tscCount&&window.__prosData){
   if(centre)c=window.__tscCount(window.__prosData,td,centre);
   else{
    var _sc1=null;try{var _m1=window.ME;if(_m1&&!_m1.owner&&_m1.centres&&_m1.centres!=="all"){_sc1=typeof _m1.centres==="string"?[_m1.centres]:_m1.centres}}catch(e1){}
    if(_sc1&&_sc1.length){var _t1=0,_h1=false;for(var _i1=0;_i1<_sc1.length;_i1++){var _q1=window.__tscCount(window.__prosData,td,_sc1[_i1]);if(_q1){_t1+=_q1.n;_h1=true}}c=_h1?{n:_t1}:null}
    else c=window.__tscCount(window.__prosData,td,"");
   }
  }
  return base+((c&&c.n)||0);
 }catch(e){return null}
};}catch(e){}
var BUILD="139";
  function banner(msg){
    try{
      var d=document.getElementById("hubBuildMsg");
      if(!d){
        if(!document.body)return;
        d=document.createElement("div");d.id="hubBuildMsg";
        d.style.cssText="position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483000;background:#14213d;color:#fff;padding:10px 12px;border-radius:12px;font:600 13px/1.35 system-ui,sans-serif;display:flex;gap:10px;align-items:center";
        var t=document.createElement("span");t.id="hubBuildMsgT";t.style.flex="1";d.appendChild(t);
        var b=document.createElement("button");b.textContent="Reload";
        b.style.cssText="background:#2563eb;color:#fff;border:0;border-radius:8px;padding:8px 12px;font-weight:700";
        b.onclick=function(){try{sessionStorage.removeItem("hubBuild")}catch(e){}location.reload()};
        d.appendChild(b);document.body.appendChild(d);
      }
      document.getElementById("hubBuildMsgT").textContent=msg;
    }catch(e){}
  }
  try{
    var prev=null;try{prev=sessionStorage.getItem("hubBuild")}catch(e){}
    if(prev&&prev!==BUILD){
      var once="hubReload_"+BUILD,done=false;
      try{done=!!sessionStorage.getItem(once)}catch(e){}
      if(!done){try{sessionStorage.setItem(once,"1");sessionStorage.setItem("hubBuild",BUILD)}catch(e){}location.reload();return}
      banner("Naya version aa gaya ("+BUILD+"). Page reload karo.");
    }else{try{sessionStorage.setItem("hubBuild",BUILD)}catch(e){}}
  }catch(e){}
  setTimeout(function(){
    try{
      var t=document.getElementById("wlT");
      if(t&&/Loading your data/i.test(t.textContent||"")&&t.offsetParent!==null)banner("Data nahi aaya. Reload karke dekho.");
    }catch(e){}
  },15000);
  setInterval(function(){
    try{
      var p=window.__prosData;
      /* build 146: the "Sales by centre" strip gets today's Prospect Paid added, same helper as the tile */
      try{
       if(window.__salesAsOf){
        var _cds=document.querySelectorAll(".cd");
        for(var _i=0;_i<_cds.length;_i++){
         var _h=_cds[_i].querySelector("h2");
         if(!_h||_h.textContent.indexOf("Sales by centre")<0)continue;
         var _rows=_cds[_i].querySelectorAll(".brow"),_vals=[],_names=[],_tot=0;
         for(var _r=0;_r<_rows.length;_r++){
          var _nm=_rows[_r].querySelector(".bh span");
          var _name=_nm?String(_nm.textContent||"").trim():"";
          var _v=_name?window.__salesAsOf(_name):null;
          _names.push(_name);_vals.push(_v);if(_v!=null)_tot+=_v;
         }
         if(!_tot)continue;
         for(var _r2=0;_r2<_rows.length;_r2++){
          var _v2=_vals[_r2];if(_v2==null)continue;
          var _bv=_rows[_r2].querySelector(".bv");if(!_bv)continue;
          var _tn=_bv.firstChild;if(!_tn||_tn.nodeType!==3)continue;
          var _s2=Number(_v2).toLocaleString("en-IN");
          if(_tn.nodeValue!==_s2)_tn.nodeValue=_s2;
          var _sm=_bv.querySelector("small");
          if(_sm){var _pc=Math.round(_v2/_tot*100)+"%";if(_sm.textContent!==_pc)_sm.textContent=_pc}
         }
        }
       }
      }catch(e2){}
      var e=document.querySelector("#ovk0 b");
      if(!p||!p.sources||!p.sources.length||!e)return;
      var fcel=document.getElementById("fc");
      var fc=(fcel&&fcel.value&&fcel.value!=="All")?fcel.value:"";
      var key=fc||"ALL";
      if(e.getAttribute("data-b139k")===key)return;
      var td=String(p.nowIst||"").slice(0,10);
      var c=window.__tscCount?window.__tscCount(p,td,fc):null;
      var txt=String(e.textContent||"").replace(/[^0-9]/g,"");
      if(window.__salesAsOf){var sv=window.__salesAsOf(fc);if(sv!=null){e.textContent=Number(sv).toLocaleString("en-IN");e.setAttribute("data-b139k",key);return}}
      if(!c||!c.n||!txt)return;
      var base=parseInt(txt,10);
      if(!isFinite(base))return;
      e.textContent=(base+c.n).toLocaleString("en-IN");
      e.setAttribute("data-b139k",key);
    }catch(err){}
  },800);
})();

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
 /* build 313d: the expensive part of this page is the ledger aggregation, not the DOM
    (measured: 731 ms long task, all before any row exists). The finished table is cached
    against a signature of the inputs, so coming back to the page is instant; a refreshed
    ledger changes the signature and the cache rebuilds itself. */
 var AGWC={sig:'',html:''};
 function agwSig(){
  var TW=window.__agwTW||{},LED=window.__agwLED||[];
  var mid=LED.length?((LED[Math.floor(LED.length/2)]||[])[1]||''):'';
  return [(TW.rows||[]).length,(TW.roster||[]).length,LED.length,(LED[0]&&LED[0][1])||'',mid,(LED.length&&LED[LED.length-1]&&LED[LED.length-1][1])||''].join('|');
 }
 function agwBindQ(){
  var q=document.getElementById('agwq');
  if(q)q.oninput=function(){var v=String(this.value||'').toLowerCase();document.querySelectorAll('#agwm tbody tr').forEach(function(tr){tr.style.display=(tr.getAttribute('data-ag')||'').indexOf(v)>=0?'':'none'})};
 }
 function build(host){
  var sig0=agwSig();
  if(AGWC.sig&&AGWC.sig===sig0&&AGWC.pre!=null){
   var old0=document.getElementById('agwm');if(old0)old0.remove();
   agwEmit(host,AGWC.pre,AGWC.RH,AGWC.tail,AGWC.unRow);
   return;
  }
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
  /* build 313c: the table was one innerHTML with every row - a single ~730 ms long task on
     a phone. Same markup, same order, but the first 40 rows paint at once and the rest are
     appended in chunks, so the page is usable immediately and the numbers are identical. */
  var RH=[],unRow='';
  rows.forEach(function(r){
   var tg=r.tl?'TL':(r.tag||'');
   RH.push('<tr data-ag="'+esc(r.k)+'"><td style="position:sticky;left:0;background:var(--card)">'+esc(r.name)
    +(tg?' <span style="background:#e0e7ff;color:#3730a3;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:700">'+tg+'</span>':'')+'</td>'
    +cells(r)+'<td><b>'+r.tot+'</b></td><td>'+r.l3.toFixed(2)+'</td><td>'+r.l6.toFixed(2)+'</td><td>'+r.since.toFixed(2)+'</td></tr>');
  });
  if(un.n){
   var ur={o:un.o,tot:un.tot};finish(ur);
   unRow='<tr data-ag="unmapped"><td style="position:sticky;left:0;background:var(--card);color:#b45309;font-weight:600">Unmapped (naam kisi list me nahi) · '+un.n+'</td>'
    +cells(ur,'background:#fffbeb;color:#b45309;font-weight:600')+'<td><b>'+ur.tot+'</b></td><td>'+ur.l3.toFixed(2)+'</td><td>'+ur.l6.toFixed(2)+'</td><td>'+ur.since.toFixed(2)+'</td></tr>';
  }
  var tail='</tbody></table></div><p class="note">Source: Sales Report ledger. Cell = us agent ki us month ki sale; tenure tab ki row na ho to roster naam-match se lagti hai. N/A = us month koi data nahi; 0 = row hai par sale zero (laal). AVG SINCE DOJ = pehle data wale month se Dec-2026 tak ka average (roster me joining date nahi hai). TL tag wale naam team leaders hain - unki sale totals me hai par headcount me nahi; QA tag Neha Pillay (ab QA, pehle agent) ki purani agent sale hai.</p></div>';
  var FIRST=40,CHUNK=150,CLOSE='</tbody></table></div>';
  agwEmit(host,h,RH,tail,unRow);
  AGWC.sig=sig0;AGWC.pre=h;AGWC.RH=RH;AGWC.tail=tail;AGWC.unRow=unRow;
 }
 /* one insertion path for both cases: the first 40 rows paint now, the rest follow in chunks */
 function agwEmit(host,h,RH,tail,unRow){
  var FIRST=40,CHUNK=150,CLOSE='</tbody></table></div>';
  var cut=tail.indexOf(CLOSE);
  var note=cut>=0?tail.slice(cut+CLOSE.length):'';
  host.insertAdjacentHTML('afterbegin',h+RH.slice(0,FIRST).join('')+CLOSE+note);
  var tb=document.querySelector('#agwm tbody');
  if(tb){
   if(RH.length>FIRST){
    var _i=FIRST;
    var _more=function(){
     if(_i>=RH.length){if(unRow)tb.insertAdjacentHTML('beforeend',unRow);return}
     var part=RH.slice(_i,_i+CHUNK).join('');_i+=CHUNK;
     tb.insertAdjacentHTML('beforeend',part);
     if(window.requestIdleCallback)requestIdleCallback(_more,{timeout:400});else setTimeout(_more,0);
    };
    if(window.requestIdleCallback)requestIdleCallback(_more,{timeout:400});else setTimeout(_more,0);
   }else if(unRow){tb.insertAdjacentHTML('beforeend',unRow)}
  }
  agwBindQ();
 }
 document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('button'):null;if(!b)return;
  if(b.textContent.trim()!=='Agent Wise')return;
  /* build 313h: the first attempt waited 400 ms before doing anything - that delay was most
     of the 'cache hit' time. Try immediately, keep the later retries for a cold data load. */
  setTimeout(ensure,0);setTimeout(ensure,1600);setTimeout(ensure,4000);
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

/* build 319 (2 Jan): a login that carries its own centre(s) sees only those centres.
   The report filters are built from the data with an "All" option, so a centre-restricted
   login could pick "All centres" and read company totals on the Overview tile, Sales,
   Day-wise and the TL / Agent pages. The centre filter is pinned to the login's centres:
   the "All" option is removed and, when there is exactly one centre, the value is forced.
   Owner and logins without a centre list are untouched. */
(function(){
  function allowedCentres(){
    try{
      var m=window.ME; if(!m||m.owner) return null;
      var c=m.centres;
      if(!c||c==='all') return null;
      if(typeof c==='string') c=[c];
      if(!c.length) return null;
      return c.slice();
    }catch(e){ return null; }
  }
  var busy=false;
  function pin(){
    var a=allowedCentres(); if(!a||!a.length) return;
    var s=document.getElementById("fc"); if(!s) return;
    /* before the roster loads the select holds nothing or just "All" - never strip it then */
    if(s.options.length<2) return;
    var changed=false;
    /* build 321b: only a SINGLE-centre login loses the "All" entry. A login with several
       centres keeps it - "All" now means all of ITS centres, because lgScope scopes an empty
       filter to the login's own centre list. Before this, a 4-centre login (qa-owner-test) lost
       All and was stuck on whichever centre was selected, showing that centre's number. */
    var single=a.length===1;
    [].slice.call(s.options).forEach(function(o){
      if(o.value!=="" && a.indexOf(o.value)<0){ o.parentNode.removeChild(o); changed=true; return; }
      if(o.value==="" && single){ o.parentNode.removeChild(o); changed=true; }
    });
    if(single && s.value!==a[0]){ s.value=a[0]; changed=true; }
    if(changed && !busy){ busy=true; try{ if(typeof render==="function") render(); }catch(e){} busy=false; }
  }
  setInterval(pin,800);
  setTimeout(pin,1200);
})();


/* build 319 (2 Jan): a login only sees the pages it was given. The tabs were never filtered
   by the login's page list - the server refused the data but the tab still showed, so a
   restricted login could open a page it has no access to and see an empty/denied screen. */
(function(){
  var MAP={"Overview":"overview","Sales Report":"sales_report","Day-wise Report":"day_wise","Center Wise":"center_wise","TL Wise":"tl_wise","Agent Report":"agent_report","Agent Wise":"agent_wise","Zero This Month":"zero_month","Tenure Wise":"tenure_wise","Prospect":"prospect","Lead Report":"lead_report","Agent Growth Tracker":"agent_funnel","360 Report":"malad_cc","Estimate & Gaps":"estimate"};
  function apply(){
    try{
      var m=window.ME; if(!m||m.owner) return;
      var p=m.pages||[];
      /* ME can exist before its page list is filled - hide nothing until it is there */
      if(!p.length) return;
      var tabs=[].slice.call(document.querySelectorAll("#tabs button"));
      tabs.forEach(function(b){
        var id=MAP[(b.textContent||"").trim()];
        if(id && p.indexOf(id)<0) b.style.display="none";
      });
      /* a page restored from last-tab may not be allowed at all - go back to Overview */
      var cur=tabs.filter(function(b){return /(^|\s)(on|active)(\s|$)/.test(b.className)||b.getAttribute("aria-selected")==="true";})[0];
      if(cur){
        var cid=MAP[(cur.textContent||"").trim()];
        if(cid && p.indexOf(cid)<0){
          var ov=tabs.filter(function(b){return (b.textContent||"").trim()==="Overview";})[0];
          if(ov){ try{ ov.click(); }catch(e){} }
        }
      }
    }catch(e){}
  }
  setInterval(apply,900);
  setTimeout(apply,1500);
})();
