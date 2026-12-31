/* b228: page kabhi Overview par nahi girega. Tab click par page naam save; har 1.5s par
   check - agar saved page active nahi hai (app-core late init / reload / refresh ke baad),
   to usko wapas on kar do. User ke apne click ko 3s tak chhod dete hain. */
(function(){
 var KEY='hubLastTab',lastClick=0;
 function save(n){try{localStorage.setItem(KEY,n)}catch(e){}try{sessionStorage.setItem('rnPage',n)}catch(e){}}
 function onTab(b){return /(^|\s)(on|active)(\s|$)/.test(b.className)||b.getAttribute('aria-selected')==='true'}
 document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('.tabs button'):null;
  if(!b)return;lastClick=Date.now();var t=b.textContent.trim();if(t)save(t);
 },true);
 function restore(){
  if(Date.now()-lastClick<3000)return;
  /* build 312: this loop reads THIS tab's own page (sessionStorage), not the shared localStorage.
     With two hub tabs open, each tab used to click the other tab's page - Vikas ka "page apne
     aap Overview par chala jata hai". A fresh tab still opens the last page from localStorage. */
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
 setInterval(restore,1500);
 window.__lastTabOK=4;
})();
