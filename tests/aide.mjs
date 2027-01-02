// Test helpers: a tiny static server over the repo root and a Playwright browser.
import { ajusterContexte } from './horloge.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
/* Une page ouverte pendant un test est fermée à la fin de ce test. Sans cela elle reste ouverte, ses animations tournent
   toujours, et les pages de tous les tests précédents se disputent le processeur (suite trois fois plus lente, faux échecs).
   Une page ouverte dans un before() est partagée : elle reste ouverte jusqu'à la fin du fichier. */
const { beforeEach, afterEach } = await import('node:test');
let duTest = null;
beforeEach(() => { duTest = new Set(); });
afterEach(async () => { const l = [...(duTest || [])]; duTest = null; await Promise.all(l.map(c => c.close().catch(() => {}))); });
const lancer = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const nav = await lancer(...a);
  for (const ouvrir of ['newContext', 'newPage']) {
    const d_origine = nav[ouvrir].bind(nav);
    nav[ouvrir] = async (...o) => { const x = await d_origine(...o); await ajusterContexte(x); duTest?.add(x); return x; };
  }
  return nav;
};
export const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/* Le dépôt garde Portimão et ses soirées « annoncés » (achat fermé) ; les tests du parcours d'achat les servent en vente.
   Un test qui veut le contenu brut du dépôt passe son propre lecteur. */
const { readdir } = await import('node:fs/promises');
const DOSSIER = new URL('../donnees/pages/', import.meta.url);
const ANNONCES = new Map();
for (const f of (await readdir(DOSSIER)).filter(n => n.endsWith('.json'))) {
  const d = JSON.parse(await readFile(new URL(f, DOSSIER), 'utf8'));
  if (d && !Array.isArray(d) && (d.statut === 'annonce' || d.statut === 'annonce_cache')) ANNONCES.set(`site:page:en:${f.slice(0, -5)}`, JSON.stringify({ ...d, statut: 'en_vente', ouverture: '' }));
}
/* Le solde des voyages du dépôt a une date ; une fois passée, l'acompte n'est plus proposé. Les tests servent une date lointaine. */
for (const f of (await readdir(DOSSIER)).filter(n => n.startsWith('afriskii'))) {
  const cle = `site:page:en:${f.slice(0, -5)}`, brut = ANNONCES.get(cle) || await readFile(new URL(f, DOSSIER), 'utf8');
  ANNONCES.set(cle, JSON.stringify(JSON.parse(brut), (k, v) => (k === 'solde_avant' && v ? 'Jan 1, 2099' : v)));
}
export const enVente = async k => ANNONCES.get(k) ?? null;
/* L'inverse : la page du dépôt servie « annoncée » (ventes pas encore ouvertes), quelle que soit sa vraie date d'ouverture. */
export function enAnnonce(slug, ouverture = '2999-12-18') {
  const d = JSON.parse(readFileSync(new URL(`${slug}.json`, DOSSIER), 'utf8'));
  const page = JSON.stringify({ ...d, statut: 'annonce', ouverture, ...(d.evenements ? { evenements: d.evenements.map(e => ({ ...e, ouverture: '' })) } : {}) });
  return async k => (k === `site:page:en:${slug}` ? page : null);
}
/* De même, un voyage peut rester en liste d'intérêt dans le dépôt (statut « interet ») ; les tests de sa vente le servent « en vente ». */
export function voyagesEnVente(...slugs) {
  const m = new Map(slugs.map(s => [`site:page:en:${s}`, JSON.stringify({ ...JSON.parse(ANNONCES.get(`site:page:en:${s}`) ?? readFileSync(new URL(`${s}.json`, DOSSIER), 'utf8')), statut: 'en_vente' })]));
  return async k => m.get(k) ?? enVente(k);
}
/* Une page gardée sur l'ancien formulaire au lieu du billet Get notified (interrupteur de l'admin). */
export function ancienFormulaire(slug) {
  const page = JSON.stringify({ ...JSON.parse(readFileSync(new URL(`${slug}.json`, DOSSIER), 'utf8')), inscription_formulaire: true });
  return async k => (k === `site:page:en:${slug}` ? page : enVente(k));
}
export function serveur(lire = enVente) {
  const s = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    /* Service d'images de Netlify (/.netlify/images?url=…&w=…) : en local, l'image d'origine (même adresse que src). */
    if (p === '/.netlify/images') { p = new URL(req.url, 'http://x').searchParams.get('url') || ''; if (!p.startsWith('/') || p.startsWith('//')) { res.writeHead(404).end(); return; } }
    if (p === '/.netlify/functions/passages') { res.writeHead(204).end(); return; } /* compteur de visites */
    p = p.replace(/^\/assets\/admin-v\/[^/]+\//, '/assets/admin/'); /* adresse versionnée de l'admin (_redirects) */
    if (p.endsWith('/')) p += 'index.html';
    else if (!extname(p)) p += '.html'; /* adresses propres, comme _redirects sur Netlify */
    let f = normalize(join(RACINE, p));
    if (!f.startsWith(RACINE)) { res.writeHead(403).end(); return; }
    let body;
    /* /admin → admin/index.html quand admin.html n'existe pas (dossier servi comme sur Netlify) */
    try { body = await readFile(f); } catch { if (f.endsWith('.html')) { try { f = f.slice(0, -5) + '/index.html'; body = await readFile(f); } catch { body = null; } } }
    if (!body) {
      /* pas de fichier statique : comme sur Netlify (preferStatic), la fonction de rendu répond */
      const { default: page } = await import('../netlify/functions/page.mjs');
      const r = await page(new Request('http://x' + req.url, { headers: req.headers }), {}, lire);
      res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }).end(body);
  });
  return new Promise(r => s.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() })));
}
export const DEMO = '/maquettes/socle/index.html';
/* Les tests tournent hors ligne : toute requête externe (Plausible, polices, API) est coupée tout de suite,
   sinon l'événement load peut attendre le réseau du bac à sable et dépasser les délais des tests. */
export const horsLigne = ctx => ctx.route(u => u.hostname !== '127.0.0.1', r => r.abort());
/** HTML d'une page tel que la fonction de rendu le sert (contenu du dépôt, base absente). */
export async function rendu(chemin, lire = enVente) {
  const { default: page } = await import('../netlify/functions/page.mjs');
  return (await page(new Request('https://makenaevents.com' + chemin), {}, lire)).text();
}

/** Programme : montre tous les jours (le premier jour est choisi par défaut) ; sans effet sur un lien vers une soirée. */
export const toutVoir = p => p.evaluate(() => { const b = document.querySelector('#programme .fs-seg button[data-j=""]'); if (b && !location.hash && b.getAttribute('aria-pressed') !== 'true') b.click(); });
