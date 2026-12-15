// Service worker de l'admin installée : rien n'est mis en cache (données toujours en direct, jamais gardées sur le téléphone).
// Il ne sert qu'à rendre l'appli installable et à montrer un message clair quand le réseau manque.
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
