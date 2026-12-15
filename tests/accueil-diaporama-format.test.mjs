// Accueil · diaporama du hero : chaque photo suivante choisit son format (ordinateur et mobile, ordinateur seulement, mobile seulement).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, serveur, horsLigne, enVente, RACINE } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const d = JSON.parse(readFileSync(join(RACINE, 'donnees/pages/accueil.json'), 'utf8'));
const avec = { ...d, hero: { ...d.hero, photos: [{ photo: 'images/voyages/afriskii.webp', format: 'ordinateur' }, { photo: 'images/hero-mobile-x.webp', format: 'mobile' }, { photo: 'images/tous-x.webp', format: 'partout' }] } };
const lire = async k => (k === 'site:page:en:accueil' ? JSON.stringify(avec) : enVente(k));

let srv, b;
before(async () => { srv = await serveur(lire); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('schéma : format obligatoire, ordinateur et mobile par défaut, valeur inconnue refusée', () => {
  const photos = MODELES.accueil.schema.find(c => c.cle === 'hero').champs.find(c => c.cle === 'photos');
  const f = photos.champs.find(c => c.cle === 'format');
  assert.deepEqual(f.valeurs, ['partout', 'ordinateur', 'mobile']);
  assert.equal(f.defaut, 'partout');
  const e = valider(MODELES.accueil.schema, { ...avec, hero: { ...avec.hero, photos: [{ photo: 'images/x.webp', format: 'tablette' }] } });
  assert.ok(e.erreurs.some(x => x.champ === 'hero.photos[0].format'));
});

for (const [largeur, visibles] of [[375, ['', 'hero-mobile-x', 'tous-x']], [1280, ['', 'afriskii', 'tous-x']]]) test(`site ${largeur}px : seules les photos de ce format défilent`, async () => {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  const vues = await p.$$eval('#hb .hs', l => l.filter(x => getComputedStyle(x).display !== 'none').map(x => x.dataset.p || ''));
  assert.deepEqual(vues, visibles);
  await ctx.close();
});

test('admin : chaque photo du diaporama a son choix de format', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-chemin="hero.photo"]', { state: 'attached' });
  await p.click('[data-liste="hero.photos"] ~ * button, [data-liste="hero.photos"] + button').catch(() => {});
  const opts = await p.evaluate(() => { const s = document.querySelector('[data-chemin$="hero.photos[0].format"]'); return s ? [...s.options].map(o => o.textContent) : null; });
  assert.deepEqual(opts, ['Ordinateur et mobile', 'Ordinateur seulement', 'Mobile seulement']);
  assert.deepEqual(p.errs, []);
});
