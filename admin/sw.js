// Service worker de l'admin installée : rien n'est mis en cache (données toujours en direct, jamais gardées sur le téléphone).
// Il rend l'appli installable, montre un message clair quand le réseau manque et affiche les notifications push.
const HORS_LIGNE = '<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<title>Makena Admin</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E0C0A;color:#F3EEE8;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px">'
  + '<main><h1 style="font-size:20px;font-weight:600;margin:0 0 8px">Pas de connexion</h1><p style="margin:0 0 16px;color:#B9AFA5">Vérifiez le réseau, puis rouvrez l’appli.</p>'
  + '<a href="/admin/" style="display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:10px;background:#2FC6C0;color:#0E0C0A;font-weight:600;text-decoration:none">Réessayer</a></main></body></html>';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return; /* modules, images et API : le navigateur s'en charge */
  e.respondWith(fetch(e.request).catch(() => new Response(HORS_LIGNE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

/* Notification push : toujours affichée (les navigateurs coupent un abonnement qui reste muet). */
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { /* message illisible : texte par défaut */ }
  e.waitUntil(self.registration.showNotification(m.titre || 'Makena Admin', {
    body: m.texte || '', icon: '/admin/icones/icone-192.png', lang: 'fr', data: { url: m.url || '/admin/', ...(m.n ? { n: m.n } : {}) },
    ...(m.tag ? { tag: m.tag, renotify: true } : {}),
  }).then(async () => { for (const c of (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) || []) c.postMessage({ type: 'ad:notif' }); })); /* la cloche se met à jour */
});
/* Touchée : l'Admin déjà ouverte passe devant, sur le bon écran ; sinon elle s'ouvre. Jamais une autre adresse que /admin/. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { n } = e.notification.data || {}; /* notification touchée = lue dans la cloche */
  let u = new URL((e.notification.data || {}).url || '/admin/', self.location.origin);
  if (u.origin !== self.location.origin || !u.pathname.startsWith('/admin/')) u = new URL('/admin/', self.location.origin);
  e.waitUntil((async () => {
    const ouvertes = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => new URL(c.url).pathname.startsWith('/admin'));
    const c = ouvertes.find(x => x.visibilityState === 'visible') || ouvertes[0];
    if (!c) { if (n) u.searchParams.set('n', n); return self.clients.openWindow(u.href); }
    c.postMessage({ type: 'ad:ouvrir', hash: u.hash, ...(n ? { n } : {}) });
    return c.focus();
  })());
});
