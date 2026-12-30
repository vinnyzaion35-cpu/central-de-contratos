// Guarda só a casca do app (telas e imagens). Dados e planilhas nunca ficam aqui.
const CASCA = "casca-1";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CASCA).then((c) => c.add("/"))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CASCA).map((n) => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/planilha/")) return;
  const guardar = (r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CASCA).then((k) => k.put(e.request, c))); } return r; };
  if (u.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(guardar)));
  else if (u.pathname === "/" || u.pathname.startsWith("/img/") || /\.png$/.test(u.pathname)) e.respondWith(fetch(e.request).then(guardar).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
self.addEventListener("push", (e) => { const d = e.data ? e.data.json() : {}; e.waitUntil(self.registration.showNotification(d.titulo || "Refeições", { body: d.texto || "", icon: "/icone-192.png", tag: "lembrete" })); });
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil(clients.matchAll({ type: "window" }).then((j) => (j[0] ? j[0].focus() : clients.openWindow("/")))); });
