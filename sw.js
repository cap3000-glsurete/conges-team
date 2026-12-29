/* CongésTeam : affiche les rappels envoyés par le serveur, et garde la page de l'appli pour l'ouvrir sans internet.
   Internet d'abord, toujours : la page gardée ne sert que si le réseau ne répond pas. Aucune donnée ici (juste la page). */
var SHELL = "ct-page", HOME = self.registration.scope;
function fileOf(u) { return u.origin === self.location.origin && u.href.indexOf(HOME) === 0 ? u.pathname.slice(new URL(HOME).pathname.length) : null; }
function warm() {
  return caches.open(SHELL).then(function (c) {
    return fetch(HOME, { cache: "reload" }).then(function (r) {
      if (!r.ok) return;
      var k = r.clone();
      return r.text().then(function (t) {
        var v = (t.match(/version\.js\?v=[\w.]+/) || [])[0];
        return c.put(HOME, k).then(function () { return c.addAll((v ? [v] : []).concat(["manifest.webmanifest", "icon-192.png", "apple-touch-icon.png"])); });
      });
    });
  }).catch(function () {});
}
self.addEventListener("install", function (e) { self.skipWaiting(); e.waitUntil(warm()); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var u = new URL(e.request.url), f = fileOf(u);
  if (f === null) return;
  if (e.request.mode === "navigate" && (f === "" || f === "index.html")) {
    var net = fetch(e.request).then(function (r) {
      if (r.ok && r.type === "basic" && !r.redirected) { var k = r.clone(); e.waitUntil(caches.open(SHELL).then(function (c) { return c.put(HOME, k); }).catch(function () {})); }
      return r;
    });
    e.respondWith(new Promise(function (ok, ko) {
      var t = setTimeout(function () { caches.match(HOME).then(function (m) { if (m) ok(m); }); }, 4000);
      net.then(function (r) { clearTimeout(t); ok(r); }, function (x) { clearTimeout(t); caches.match(HOME).then(function (m) { m ? ok(m) : ko(x); }, ko); });
    }));
    return;
  }
  /* version.js porte son numéro dans l'adresse : une même adresse ne change jamais */
  if (f === "version.js" && u.search) {
    e.respondWith(caches.open(SHELL).then(function (c) {
      return c.match(e.request).then(function (m) {
        return m || fetch(e.request).then(function (r) {
          if (r.ok) { var k = r.clone(); e.waitUntil(c.keys().then(function (l) { return Promise.all(l.filter(function (q) { return /version\.js\?/.test(q.url); }).map(function (q) { return c.delete(q); })); }).then(function () { return c.put(e.request, k); }).catch(function () {})); }
          return r;
        });
      });
    }));
    return;
  }
  if (f === "manifest.webmanifest" || f === "icon-192.png" || f === "apple-touch-icon.png")
    e.respondWith(fetch(e.request).catch(function (x) { return caches.match(e.request).then(function (m) { if (m) return m; throw x; }); }));
});

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "CongésTeam", {
    body: d.body || "",
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: d.tag || "ct-rappel",
    data: { url: d.url || "./" }
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  if (url.indexOf(self.registration.scope) !== 0) url = self.registration.scope; // jamais vers un autre site
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      // le dossier planning/ est une autre appli : un rappel CongésTeam ne doit pas l'ouvrir
      if (list[i].url.indexOf(self.registration.scope) === 0 && list[i].url.indexOf("/planning/") < 0 && "focus" in list[i]) return list[i].focus();
    }
    return self.clients.openWindow(url);
  }));
});
