/* Fond animé : BYBLOS TEAM et TEAM CAP 3000 défilent sur les côtés. Écran large (PC) seulement, jamais à l'impression. */
(function(){
var c=document.createElement("canvas");c.id="pluie";c.setAttribute("aria-hidden","true");
c.style.cssText="position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:none";
var st=document.createElement("style");st.textContent="body.pluie .mots{display:none}@media print{#pluie{display:none!important}}";
/* CongésTeam n'a pas le carbone d'origine : on le pose sur ses contours (le planning l'a déjà). */
var sombre=!!document.querySelector('meta[name="pluie-sombre"]');
if(!sombre)st.textContent+=':root{--carbon:linear-gradient(27deg,#151515 5px,transparent 5px) 0 5px,linear-gradient(207deg,#151515 5px,transparent 5px) 10px 0,linear-gradient(27deg,#262626 5px,transparent 5px) 0 10px,linear-gradient(207deg,#262626 5px,transparent 5px) 10px 5px,linear-gradient(90deg,#1d1d1d 10px,transparent 10px),linear-gradient(#202020 25%,#1b1b1b 25%,#1b1b1b 50%,transparent 50%,transparent 75%,#282828 75%,#282828)}@media (min-width:1100px){html{background:var(--carbon);background-color:#141414;background-size:20px 20px}body{background:transparent;min-height:100vh}.wrap{background:var(--bg);margin:18px auto;border-radius:14px;box-shadow:0 0 0 1px rgba(255,255,255,.10),0 8px 30px rgba(0,0,0,.55);padding-bottom:18px}}@media print{html{background:none}body{background:#fff}.wrap{box-shadow:none}}';
document.head.appendChild(st);document.body.appendChild(c);
var x=c.getContext("2d"),T=18,M="BYBLOS TEAM   TEAM CAP 3000   ",cols=[],actif=false;
function regle(){c.width=innerWidth;c.height=innerHeight;cols=[];for(var i=0;i*T<c.width;i++)cols.push({y:-Math.random()*40|0,k:Math.random()*M.length|0})}
addEventListener("resize",regle);
setInterval(function(){
  var on=innerWidth>=1100&&!document.hidden;
  if(on!==actif){actif=on;c.style.display=on?"block":"none";document.body.classList.toggle("pluie",on);if(on)regle()}
  if(!on)return;
  x.globalCompositeOperation="destination-out";x.fillStyle="rgba(0,0,0,.07)";x.fillRect(0,0,c.width,c.height);
  x.globalCompositeOperation="source-over";x.font="700 15px monospace";
  x.fillStyle="rgba(60,220,110,.75)";
  cols.forEach(function(o,i){x.fillText(M.charAt(((o.y+o.k)%M.length+M.length)%M.length),i*T,o.y*T);
    o.y=(o.y*T>c.height&&Math.random()>.97)?0:o.y+1});
},90)})();
