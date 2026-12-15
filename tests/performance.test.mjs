// Performance : une lecture par clé et par requête, fichiers du site versionnés (cache d'un an), polices sans requête bloquante.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import page from '../netlify/functions/page.mjs';
import { chromium, serveur, RACINE, rendu, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const lire = f => readFileSync(join(RACINE, f), 'utf8');
const empreinte = f => createHash('sha256').update(readFileSync(join(RACINE, f))).digest('hex').slice(0, 10);
const PAGES = ['/', '/afronation', '/trips', '/contact', '/events/portimao-2027-welcome-party', '/punta-cana', '/afronation-portimao-faq'];
const FICHIER = /(?:href|src|data-[a-z]+)="(\/assets\/(?:socle|accueil|festival|site)\/[^"?]+\.(?:css|js))(\?v=[0-9a-f]+)?"/g;

test('base : chaque réglage n’est lu qu’une fois par page rendue', async () => {
  for (const c of PAGES) {
    const vus = {};
    const r = await page(new Request('https://makenaevents.com' + c), {}, async k => { vus[k] = (vus[k] || 0) + 1; return null; });
    await r.text();
    assert.deepEqual(Object.entries(vus).filter(([, n]) => n > 1), [], c);
  }
});

test('fichiers du site : chaque adresse porte l’empreinte du fichier', async () => {
  for (const c of PAGES) {
    const refs = [...(await rendu(c)).matchAll(FICHIER)];
    assert.ok(refs.length >= 2, c);
    for (const [, f, v] of refs) assert.equal(v, '?v=' + empreinte(f.slice(1)), `${c} : ${f}`);
  }
});

test('fichiers du site : le panier chargé à la demande porte aussi son empreinte', async () => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const vus = [];
  p.on('request', r => { const u = new URL(r.url()); if (/\/assets\/site\/(panier\.js|achat\.css)$/.test(u.pathname)) vus.push(u.pathname + u.search); });
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  await p.click('.mk-cart');
  await p.waitForFunction(() => window.MakenaCart);
  assert.deepEqual(vus.sort(), ['/assets/site/achat.css?v=' + empreinte('assets/site/achat.css'), '/assets/site/panier.js?v=' + empreinte('assets/site/panier.js')]);
  await ctx.close();
});

test('cache : un an et immuable pour les fichiers versionnés et les polices', () => {
  const h = lire('_headers');
  for (const d of ['socle', 'accueil', 'festival', 'site']) assert.match(h, new RegExp(`^/assets/${d}/\\*\\n  Cache-Control: public, max-age=31536000, immutable$`, 'm'), d);
});

test('cache d’un an : aucune page fixe ni feuille de style ne cite ces fichiers sans empreinte', () => {
  for (const f of ['404.html']) for (const [, a, v] of lire(f).matchAll(FICHIER)) assert.ok(v, `${f} : ${a}`);
  for (const f of ['assets/socle/socle.css', 'assets/accueil/accueil.css', 'assets/festival/festival.css', 'assets/site/achat.css']) assert.ok(!/@import|url\(\s*['"]?\/assets\/(?:socle|accueil|festival|site)\/[^)]+\.(?:css|js)/.test(lire(f)), f);
});

test('polices : déclarées dans la page, plus de feuille de style à attendre', async () => {
  const h = await rendu('/');
  assert.ok(!/polices\.css/.test(h), 'plus de lien vers polices.css');
  const style = (h.match(/<style id="mk-polices">([\s\S]*?)<\/style>/) || [])[1] || '';
  assert.equal((style.match(/@font-face/g) || []).length, (lire('assets/socle/polices.css').match(/@font-face/g) || []).length);
  assert.ok(!/<\//.test(style));
});
