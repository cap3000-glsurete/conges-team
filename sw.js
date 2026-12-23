/* CongésTeam : affiche les rappels envoyés par le serveur. Pas de cache : l'appli se met toujours à jour normalement. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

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
