// Admin : onglet Images (toutes les images, envoi de plusieurs fichiers, suppression) et sélecteur sans description obligatoire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { serveur, chromium, RACINE } from './aide.mjs';
import { ouvrirAdmin, createAdminToken } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const SB = 'https://sb.test/storage/v1/object/public/site/envois/';
const PNG = join(RACINE, 'images/logo-transparent.png');

/** Stockage simulé : liste, envois (POST) et suppressions (DELETE) ; `utilisee` rend une image impossible à supprimer. */
function faux({ images = [{ nom: '2026-12-plage-aaa.webp' }, { nom: '2026-12-bateau-bbb.webp' }], utilisee = '' } = {}) {
  const etat = { images: images.map(i => ({ url: SB + i.nom, nom: i.nom, date: '2026-12-10' })), envois: [], suppr: [] };
  const route = async r => {
    const q = r.request(), u = new URL(q.url());
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ espace: true, images: etat.images }) });
    if (q.method() === 'DELETE') {
      const nom = u.searchParams.get('nom'); etat.suppr.push(nom);
      if (nom === utilisee) return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ erreur: 'utilisee', pages: ['accueil'] }) });
      etat.images = etat.images.filter(i => i.nom !== nom);
      return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
    }
    const nom = `2026-12-${decodeURIComponent(q.headers()['x-nom'])}-${etat.envois.length}.webp`;
    etat.envois.push({ nom: decodeURIComponent(q.headers()['x-nom']), type: q.headers()['content-type'] });
    etat.images.unshift({ url: SB + nom, nom, date: '2026-12-11' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, url: SB + nom }) });
  };
  return { etat, routes: { '**/.netlify/functions/admin-images*': route, 'https://sb.test/**': r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }) } };
}
async function ecran(f, o = {}) {
  const p = await ouvrirAdmin(b, srv, { routes: f.routes, ...o });
  await p.goto(srv.url + '/admin#/images');
  await p.waitForSelector('[data-images-ecran] [data-tuile]');
  return p;
}

test('onglet Images dans le menu (propriétaire et éditeur), pas pour l’accueil', async () => {
  const f = faux();
  const p = await ouvrirAdmin(b, srv, { routes: f.routes });
  await p.waitForSelector('.ad-nav');
  assert.equal(await p.getAttribute('[data-ad-ecran="images"]', 'href'), '#/images');
  const e = await ouvrirAdmin(b, srv, { routes: f.routes, jeton: createAdminToken('ed', { role: 'editeur' }) });
  await e.waitForSelector('.ad-nav');
  assert.equal(await e.$$eval('[data-ad-ecran="images"]', l => l.length), 1);
  const a = await ouvrirAdmin(b, srv, { routes: f.routes, jeton: createAdminToken('acc', { role: 'accueil' }) });
  await a.waitForSelector('.ad-nav');
  assert.equal(await a.$$eval('[data-ad-ecran="images"]', l => l.length), 0);
});

test('écran Images : envoyées puis images du site, en grille, recherche', async () => {
  const p = await ecran(faux());
  assert.equal(await p.$$eval('[data-groupe="envois"] [data-tuile]', l => l.length), 2);
  assert.ok(await p.$$eval('[data-groupe="site"] [data-tuile]', l => l.length) > 20);
  assert.equal(await p.$$eval('[data-groupe="site"] [data-image-supprimer]', l => l.length), 0, 'images du site non supprimables');
  await p.fill('#ad-imgs-cherche', 'bateau');
  assert.equal(await p.$$eval('[data-tuile]', l => l.filter(x => !x.hidden).length), 1);
  const t = await p.$eval('[data-groupe="envois"] [data-tuile] img', i => { const r = i.getBoundingClientRect(); return [r.width, r.height]; });
  assert.ok(Math.abs(t[0] - t[1]) < 2, 'vignettes carrées');
  assert.deepEqual(p.errs, []);
});

test('envoyer plusieurs images en une sélection, sans nom obligatoire', async () => {
  const f = faux({ images: [] });
  const p = await ouvrirAdmin(b, srv, { routes: f.routes });
  await p.goto(srv.url + '/admin#/images');
  await p.waitForSelector('[data-images-ecran] [data-groupe="site"] [data-tuile]');
  assert.equal(await p.getAttribute('#ad-imgs-fichiers', 'multiple'), '');
  const png = (await import('node:fs')).readFileSync(PNG);
  await p.setInputFiles('#ad-imgs-fichiers', [{ name: 'logo-transparent.png', mimeType: 'image/png', buffer: png }, { name: 'Coucher soleil.png', mimeType: 'image/png', buffer: png }]);
  await p.click('[data-images-envoyer]');
  await p.waitForFunction(() => document.querySelectorAll('[data-groupe="envois"] [data-tuile]').length === 2);
  assert.deepEqual(f.etat.envois.map(e => e.nom), ['logo-transparent', 'Coucher soleil']);
  assert.ok(f.etat.envois.every(e => e.type === 'image/webp'));
  assert.match(await p.textContent('[data-images-note]'), /2/);
  assert.deepEqual(p.errs, []);
});

test('supprimer une image : confirmation nommée, tuile retirée ; image utilisée : raison affichée', async () => {
  const f = faux({ utilisee: '2026-12-bateau-bbb.webp' });
  const p = await ecran(f);
  const dialogues = [];
  p.on('dialog', d => { dialogues.push(d.message()); d.accept(); });
  await p.click('[data-image-supprimer="2026-12-plage-aaa.webp"]');
  await p.waitForFunction(() => !document.querySelector('[data-image-supprimer="2026-12-plage-aaa.webp"]'));
  assert.match(dialogues[0], /2026-12-plage-aaa\.webp/);
  assert.deepEqual(f.etat.suppr, ['2026-12-plage-aaa.webp']);
  await p.click('[data-image-supprimer="2026-12-bateau-bbb.webp"]');
  await p.waitForFunction(() => /accueil/.test(document.querySelector('[data-images-note]')?.textContent || ''));
  assert.equal(await p.$$eval('[data-image-supprimer="2026-12-bateau-bbb.webp"]', l => l.length), 1, 'toujours là');
  p.removeAllListeners('dialog');
  p.on('dialog', d => d.dismiss());
  await p.click('[data-image-supprimer="2026-12-bateau-bbb.webp"]');
  assert.equal(f.etat.suppr.length, 2, 'annuler : rien envoyé');
});

for (const largeur of [375, 1280]) test(`écran Images sans débordement à ${largeur}px`, async () => {
  const p = await ecran(faux(), { largeur });
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  const h = await p.$eval('[data-image-supprimer]', x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, 'bouton Supprimer 44 px');
});

test('sélecteur d’une page : plusieurs fichiers, description facultative', async () => {
  const f = faux({ images: [] });
  const p = await ouvrirAdmin(b, srv, { routes: f.routes });
  await p.goto(srv.url + '/admin#/page/dc-welcome-party');
  await p.waitForSelector('[data-chemin="photo"]');
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#ad-images:not([hidden])');
  assert.equal(await p.getAttribute('#ad-img-fichier', 'multiple'), '');
  assert.equal(await p.$$eval('#ad-img-desc[required]', l => l.length), 0);
  await p.setInputFiles('#ad-img-fichier', PNG);
  await p.click('[data-image-envoyer]');
  await p.waitForSelector('#ad-images', { state: 'hidden' });
  assert.match(await p.inputValue('[data-chemin="photo"]'), /logo-transparent/);
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#ad-images:not([hidden]) [data-image]');
  await p.setInputFiles('#ad-img-fichier', [PNG, PNG]);
  await p.click('[data-image-envoyer]');
  await p.waitForFunction(() => document.querySelectorAll('#ad-images [data-image^="https://sb.test"]').length === 3);
  assert.equal(await p.isHidden('#ad-images'), false, 'plusieurs envois : on choisit ensuite');
  assert.deepEqual(p.errs, []);
});
