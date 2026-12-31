/* b228/b312g: page kabhi apne aap nahi badlega. Tab click par page naam save; load ke baad
   kuch der check - agar saved page active nahi hai to usko wapas on kar do.
   312g (1 Jan): do bug band kiye -
   1) programmatic click (restore loop / app ka apna auto-click) ko "user ka click" maan kar
      save kar diya jata tha, isliye page apne aap kisi doosre page par chala jata tha.
      Ab sirf asli user click (e.isTrusted) save hota hai.
   2) restore ka interval hamesha chalta tha, isliye 5-10s baad bhi page khud badal sakta tha.
      Ab sirf load ke pehle 12 second tak (8 try), uske baad band. */
(function(){
 var KEY='hubLastTab',lastClick=0,tries=0;
 function save(n){try{localStorage.setItem(KEY,n)}catch(e){}try{sessionStorage.setItem('rnPage',n)}catch(e){}}
 function onTab(b){return /(^|\s)(on|active)(\s|$)/.test(b.className)||b.getAttribute('aria-selected')==='true'}
 document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('.tabs button'):null;
  if(!b)return;
  /* 312g: sirf user ka apna click - app ka programmatic click page yaad nahi rakhega */
  if(e.isTrusted===false)return;
  lastClick=Date.now();var t=b.textContent.trim();if(t)save(t);
 },true);
 function restore(){
  if(Date.now()-lastClick<3000)return;
  var want=null;try{want=sessionStorage.getItem('rnPage')||localStorage.getItem(KEY)}catch(e){}
  if(!want||want==='Overview')return;
  var btns=[].slice.call(document.querySelectorAll('.tabs button'));
  for(var i=0;i<btns.length;i++){
   if(btns[i].textContent.trim()===want){
    if(!onTab(btns[i])){try{lastClick=Date.now();btns[i].click()}catch(e){}}
    return;
   }
  }
 }
 var iv=setInterval(function(){if(++tries>8){clearInterval(iv);return}restore()},1500);
 setTimeout(restore,400);setTimeout(restore,1200);
 window.__lastTabOK=5;
})();
