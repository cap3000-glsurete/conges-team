/* Version commune CongésTeam + planning. La page en cours porte son numéro (meta app-version) :
   si version.json en ligne est différent, l'appli se recharge toute seule quand rien n'est en cours, sinon bandeau.
   À CHAQUE VERSION : changer version.json ET le numéro dans index.html et planning/index.html (meta + version.js?v=). */
(function(){
  var base=document.currentScript.src.replace(/version\.js.*$/,""),m=document.querySelector('meta[name="app-version"]'),mine=m?m.content:null,dirty=false;
  function fmt(d){var p=String(d||"").split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:d}
  function get(){return fetch(base+"version.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}
  function show(v){window.APP_VERSION=v;var t="Version "+v.version+" du "+fmt(v.date);
    document.querySelectorAll("[data-version]").forEach(function(el){el.textContent=t});
    try{document.dispatchEvent(new CustomEvent("appversion",{detail:v}))}catch(e){}}
  /* recharge en redemandant vraiment la page au serveur (sinon le téléphone peut resservir l'ancienne) */
  function reload(){Promise.resolve(fetch(location.href,{cache:"reload"})).catch(function(){}).then(function(){location.reload()})}
  function banner(){if(document.getElementById("newver"))return;var b=document.createElement("button");b.id="newver";b.type="button";
    b.textContent="Nouvelle version disponible : touche ici pour l'avoir";
    b.style.cssText="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:#1d7a4c;color:#fff;border:0;border-radius:10px;padding:12px 16px;font:600 15px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;max-width:92vw";
    b.onclick=reload;document.body.appendChild(b)}
  /* rien en cours = aucune fenêtre ouverte, pas en train d'écrire, rien de saisi */
  function busy(){var l=document.getElementById("layer"),s=document.getElementById("sheet"),a=document.activeElement;
    return !!(dirty||(l&&l.firstChild)||(s&&s.classList.contains("open"))||(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))}
  function once(k){try{if(sessionStorage.getItem("maj")===k)return false;sessionStorage.setItem("maj",k)}catch(e){return false}return true}
  function check(auto){get().then(function(v){if(!v){if(mine&&!window.APP_VERSION)document.querySelectorAll("[data-version]").forEach(function(el){el.textContent="Version "+mine});return}
    if(!mine)mine=v.version;
    /* le numéro affiché est celui de la page en cours, pas celui du serveur */
    show(v.version===mine?v:{version:mine,date:v.date,nouveautes:[]});
    if(v.version===mine)return;
    if(auto&&!busy()&&once(v.version))reload();else banner()})}
  window.appVersionCheck=function(){dirty=false;check(true)};
  document.addEventListener("input",function(){dirty=true},true);
  check(true);
  setInterval(function(){if(!document.hidden)check(false)},60*1000);
  document.addEventListener("visibilitychange",function(){if(!document.hidden)check(true)});
  window.addEventListener("pageshow",function(e){if(e.persisted)check(true)});
})();
