/* Version commune CongésTeam + planning : affichée en bas de page, et bandeau si une nouvelle version est en ligne. */
(function(){
  var base=document.currentScript.src.replace(/version\.js.*$/,""),cur=null;
  function fmt(d){var p=String(d||"").split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:d}
  function get(){return fetch(base+"version.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}
  function show(v){window.APP_VERSION=v;var t="Version "+v.version+" du "+fmt(v.date);
    document.querySelectorAll("[data-version]").forEach(function(el){el.textContent=t});
    try{document.dispatchEvent(new CustomEvent("appversion",{detail:v}))}catch(e){}}
  function banner(){if(document.getElementById("newver"))return;var b=document.createElement("button");b.id="newver";b.type="button";
    b.textContent="Nouvelle version disponible : touche ici pour l'avoir";
    b.style.cssText="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:#1d7a4c;color:#fff;border:0;border-radius:10px;padding:12px 16px;font:600 15px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;max-width:92vw";
    b.onclick=function(){location.reload()};document.body.appendChild(b)}
  get().then(function(v){if(v){cur=v.version+"|"+v.date;show(v)}});
  setInterval(function(){if(document.hidden||!cur)return;get().then(function(v){if(v&&v.version+"|"+v.date!==cur)banner()})},5*60*1000);
  document.addEventListener("visibilitychange",function(){if(!document.hidden&&cur)get().then(function(v){if(v&&v.version+"|"+v.date!==cur)banner()})});
})();
