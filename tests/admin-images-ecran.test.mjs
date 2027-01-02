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
function faux({ images = [{ nom: '2026-12-plage-aaa.webp' }, { nom: '2026-12-bateau-bbb.webp' }], utilisee = '', usages = {}, lieux = {} } = {}) {
  const etat = { images: images.map(i => ({ url: SB + i.nom, nom: i.nom, date: '2026-12-10' })), envois: [], suppr: [] };
  const route = async r => {
    const q = r.request(), u = new URL(q.url());
    if (u.searchParams.get('action') === 'usages') return usages ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ usages, lieux, titres: { accueil: 'Home' } }) }) : r.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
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
  await p.waitForSelector('.mka-nav');
  assert.equal(await p.getAttribute('[data-ad-ecran="images"]', 'href'), '#/images');
  const e = await ouvrirAdmin(b, srv, { routes: f.routes, jeton: createAdminToken('ed', { role: 'editeur' }) });
  await e.waitForSelector('.mka-nav');
  assert.equal(await e.$$eval('[data-ad-ecran="images"]', l => l.length), 1);
  const a = await ouvrirAdmin(b, srv, { routes: f.routes, jeton: createAdminToken('acc', { role: 'accueil' }) });
  await a.waitForSelector('.mka-nav');
  assert.equal(await a.$$eval('[data-ad-ecran="images"]', l => l.length), 0);
});

test('écran Médias : envoyés puis photos du site, en mur bord à bord ; recherche et type', async () => {
  const p = await ecran(faux());
  assert.equal(await p.$$eval('[data-groupe="envois"] [data-tuile]', l => l.length), 2);
  assert.equal(await p.textContent('[data-images-onglet="envois"]'), 'Envoyés, 2');
  await p.click('[data-images-filtrer]');
  await p.fill('#mka-imgs-cherche', 'bateau');
  assert.equal(await p.locator('[data-tuile]').count(), 1);
  await p.click('[data-ip-voir]');
  assert.match(await p.getAttribute('[data-images-filtrer]', 'aria-label'), /1 actif/);
  await p.click('[data-images-oter="q"]');
  assert.equal(await p.locator('[data-tuile]').count(), 2);
  await p.click('[data-images-filtrer]'); await p.click('[data-ip-type="video"]');
  assert.equal(await p.locator('[data-tuile]').count(), 0);
  await p.click('[data-ip-type="tout"]'); await p.click('[data-ip-voir]');
  await p.click('[data-images-onglet="site"]');
  assert.ok(await p.locator('[data-groupe="site"] [data-tuile]').count() > 20);
  const mur = await p.$eval('.mur', m => { const r = m.getBoundingClientRect(), z = [...m.children].slice(0, 6).map(x => x.getBoundingClientRect()); return { trou: getComputedStyle(m).gap, larg: r.width, pleine: z.every(x => x.width > 40 && x.height > 40) }; });
  assert.equal(mur.trou, '2px'); assert.ok(mur.pleine);
  await p.click('[data-tuile]');
  await p.waitForSelector('.vz-pan [data-ip-copier]');
  assert.equal(await p.locator('[data-image-supprimer]').count(), 0, 'photos du site non supprimables');
  assert.deepEqual(p.errs, []);
});

test('envoyer plusieurs images en une sélection, sans nom obligatoire', async () => {
  const f = faux({ images: [] });
  const p = await ouvrirAdmin(b, srv, { routes: f.routes });
  await p.goto(srv.url + '/admin#/images');
  await p.waitForSelector('[data-groupe="envois"]:not([aria-busy]) .me-vide');
  await p.click('[data-images-ajouter]');
  assert.equal(await p.getAttribute('#mka-imgs-fichiers', 'multiple'), '');
  const png = (await import('node:fs')).readFileSync(PNG);
  await p.setInputFiles('#mka-imgs-fichiers', [{ name: 'logo-transparent.png', mimeType: 'image/png', buffer: png }, { name: 'Coucher soleil.png', mimeType: 'image/png', buffer: png }]);
  /* les deux photos prennent leur place tout de suite, puis perdent leur barre une fois envoyées */
  assert.equal(await p.locator('[data-groupe="envois"] [data-tuile]').count(), 2);
  await p.waitForFunction(() => document.querySelectorAll('[data-tuile]:not([aria-disabled])').length === 2);
  assert.deepEqual(f.etat.envois.map(e => e.nom), ['logo-transparent', 'Coucher soleil']);
  assert.ok(f.etat.envois.every(e => e.type === 'image/webp'));
  await p.waitForFunction(() => /2 fichier/.test(document.querySelector('[data-images-note]').textContent));
  assert.deepEqual(p.errs, []);
});

test('supprimer une image : confirmation nommée, tuile retirée ; image utilisée : raison affichée', async () => {
  const f = faux({ utilisee: '2026-12-bateau-bbb.webp' });
  const p = await ecran(f);
  const dialogues = [];
  p.on('dialog', d => { dialogues.push(d.message()); d.accept(); });
  await p.click('[data-tuile][data-nom="2026-12-plage-aaa.webp"]');
  await p.click('[data-image-supprimer="2026-12-plage-aaa.webp"]');
  await p.waitForFunction(() => !document.querySelector('[data-nom="2026-12-plage-aaa.webp"]'));
  assert.match(dialogues[0], /2026-12-plage-aaa\.webp/);
  assert.deepEqual(f.etat.suppr, ['2026-12-plage-aaa.webp']);
  await p.click('[data-tuile][data-nom="2026-12-bateau-bbb.webp"]');
  await p.click('[data-image-supprimer="2026-12-bateau-bbb.webp"]');
  await p.waitForFunction(() => /Home/.test(document.querySelector('[data-ip-err]')?.textContent || ''));
  assert.equal(await p.textContent('[data-ip-usage], .ip-oui'), 'Home', 'où elle est utilisée');
  assert.equal(await p.$$eval('[data-tuile][data-nom="2026-12-bateau-bbb.webp"]', l => l.length), 1, 'toujours là');
  p.removeAllListeners('dialog');
  p.on('dialog', d => d.dismiss());
  await p.click('[data-image-supprimer="2026-12-bateau-bbb.webp"]');
  assert.equal(f.etat.suppr.length, 2, 'annuler : rien envoyé');
});

for (const largeur of [375, 1280]) test(`écran Images sans débordement à ${largeur}px`, async () => {
  const p = await ecran(faux(), { largeur });
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  await p.click('[data-tuile]');
  const h = await p.$eval('[data-image-supprimer]', x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, 'bouton Supprimer 44 px');
});

test('sélecteur d’une page : plusieurs fichiers, description facultative', async () => {
  const f = faux({ images: [] });
  const p = await ouvrirAdmin(b, srv, { routes: f.routes });
  await p.goto(srv.url + '/admin#/page/dc-welcome-party');
  await p.waitForSelector('[data-chemin="photo"]');
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden])');
  assert.equal(await p.getAttribute('#mka-img-fichier', 'multiple'), '');
  assert.equal(await p.$$eval('#mka-img-desc[required]', l => l.length), 0);
  await p.setInputFiles('#mka-img-fichier', PNG);
  await p.click('[data-image-envoyer]');
  await p.waitForSelector('#mka-images', { state: 'hidden' });
  assert.match(await p.inputValue('[data-chemin="photo"]'), /logo-transparent/);
  await p.click('[data-image-choisir="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-image]');
  await p.setInputFiles('#mka-img-fichier', [PNG, PNG]);
  await p.click('[data-image-envoyer]');
  await p.waitForFunction(() => document.querySelectorAll('#mka-images [data-image^="https://sb.test"]').length === 3);
  assert.equal(await p.isHidden('#mka-images'), false, 'plusieurs envois : on choisit ensuite');
  /* un fichier refusé par le serveur n'arrête pas les autres, et il est nommé */
  let n = 0; await p.route('**/.netlify/functions/admin-images', r => (r.request().method() === 'POST' && ++n === 1 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"panne"}' }) : r.fallback()));
  const octets = (await import('node:fs')).readFileSync(PNG);
  await p.setInputFiles('#mka-img-fichier', ['un.png', 'deux.png', 'trois.png'].map(name => ({ name, mimeType: 'image/png', buffer: octets })));
  await p.click('[data-image-envoyer]');
  await p.waitForFunction(() => document.querySelectorAll('#mka-images [data-image^="https://sb.test"]').length >= 5);
  assert.match(await p.textContent('#mka-images form [role="status"]'), /un\.png/);
  assert.deepEqual(p.errs, []);
});

test('fichier refusé ou envoi raté : la raison est dite, les autres partent et la photo ratée quitte le mur', async () => {
  const f = faux({ images: [] });
  let n = 0;
  const vrai = f.routes['**/.netlify/functions/admin-images*'];
  f.routes['**/.netlify/functions/admin-images*'] = r => (r.request().method() === 'POST' && ++n === 1 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : vrai(r));
  const p = await ouvrirAdmin(b, srv, { routes: f.routes, largeur: 390 });
  await p.goto(srv.url + '/admin#/images');
  await p.waitForSelector('.me-vide button');
  await p.click('.me-vide button');
  const png = (await import('node:fs')).readFileSync(PNG);
  await p.setInputFiles('#mka-imgs-fichiers', [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }, { name: 'un.png', mimeType: 'image/png', buffer: png }, { name: 'deux.png', mimeType: 'image/png', buffer: png }]);
  await p.waitForFunction(() => /1 fichier/.test(document.querySelector('[data-images-note]').textContent));
  assert.match(await p.textContent('[data-images-note]'), /notes\.txt \(format refusé\).*un\.png \(réseau/);
  assert.equal(await p.locator('[data-tuile]').count(), 1);
  assert.equal(await p.textContent('[data-images-onglet="envois"]'), 'Envoyés, 1');
  assert.ok(await p.$eval('[data-tuile] img', async i => { await i.decode(); return i.naturalWidth > 0 && i.src.startsWith('blob:'); }), 'la photo choisie se voit tout de suite');
  await p.context().close();
});

test('mur au téléphone : d’un bord à l’autre de l’écran, vignettes nommées, aucune trop petite', async () => {
  const p = await ecran(faux(), { largeur: 390 });
  await p.click('[data-images-onglet="site"]');
  const r = await p.$eval('.mur', m => ({ g: m.getBoundingClientRect().left, d: m.getBoundingClientRect().right, noms: [...m.children].every(x => /^(Photo|Vidéo) /.test(x.getAttribute('aria-label'))), min: Math.min(...[...m.children].map(x => x.getBoundingClientRect().width)) }));
  assert.ok(Math.abs(r.g) < 1 && Math.abs(r.d - 390) < 1, JSON.stringify(r));
  assert.ok(r.noms && r.min >= 100);
  await p.context().close();
});

const PHOTOS = ['plage-aaa', 'bateau-bbb', 'piscine-ccc', 'soiree-ddd'].map(n => ({ nom: `2026-12-${n}.webp` }));
const presses = p => p.$$eval('[data-tuile][aria-pressed="true"]', l => l.map(x => x.dataset.nom));

test('choisir plusieurs photos : compte, tout choisir, une seule confirmation, les photos utilisées restent et le disent', async () => {
  const f = faux({ images: PHOTOS, utilisee: '2026-12-bateau-bbb.webp' }), dialogues = [];
  const p = await ecran(f, { largeur: 390 });
  assert.equal(await p.isHidden('[data-images-barre]'), true);
  await p.click('[data-images-choisir]');
  assert.equal(await p.isDisabled('[data-images-supprimer]'), true, 'rien de choisi : rien à supprimer');
  await p.click('[data-tuile][data-nom="2026-12-plage-aaa.webp"]');
  await p.click('[data-tuile][data-nom="2026-12-bateau-bbb.webp"]');
  assert.equal(await p.locator('.vz-pan [data-ip-copier]').count(), 0, 'toucher choisit, sans ouvrir la photo');
  assert.deepEqual(await presses(p), ['2026-12-plage-aaa.webp', '2026-12-bateau-bbb.webp']);
  assert.match(await p.textContent('[data-images-compte]'), /^2 /);
  await p.click('[data-images-tout]');
  assert.equal((await presses(p)).length, 4);
  await p.click('[data-tuile][data-nom="2026-12-soiree-ddd.webp"]');
  p.once('dialog', d => { dialogues.push(d.message()); d.dismiss(); });
  await p.click('[data-images-supprimer]');
  assert.equal(f.etat.suppr.length, 0, 'annuler : rien envoyé');
  p.on('dialog', d => { dialogues.push(d.message()); d.accept(); });
  await p.click('[data-images-supprimer]');
  await p.waitForFunction(() => document.querySelectorAll('[data-tuile]').length === 2);
  await p.waitForFunction(() => /Home/.test(document.querySelector('[data-images-note]').textContent));
  assert.equal(dialogues.length, 2); assert.match(dialogues[1], /3/);
  assert.deepEqual([...f.etat.suppr].sort(), ['2026-12-bateau-bbb.webp', '2026-12-piscine-ccc.webp', '2026-12-plage-aaa.webp']);
  assert.match(await p.textContent('[data-images-note]'), /2 .*supprim.*2026-12-bateau-bbb\.webp \(Home\)/);
  assert.equal(await p.textContent('[data-images-onglet="envois"]'), 'Envoyés, 2');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('choisir : une photo cachée par le filtre n’est plus choisie ; photos du site sans choix ; Terminer rend le mur normal', async () => {
  const p = await ecran(faux({ images: PHOTOS }), { largeur: 1280 });
  await p.click('[data-images-choisir]'); await p.click('[data-images-tout]');
  await p.click('[data-images-filtrer]'); await p.fill('#mka-imgs-cherche', 'plage'); await p.click('[data-ip-voir]');
  assert.match(await p.textContent('[data-images-compte]'), /^1 /, 'jamais supprimer une photo qu’on ne voit pas');
  await p.click('[data-images-oter="q"]');
  assert.equal((await presses(p)).length, 1);
  await p.click('[data-images-choisir]');
  assert.equal(await p.isHidden('[data-images-barre]'), true);
  assert.equal(await p.locator('[data-tuile][aria-pressed]').count(), 0);
  await p.click('[data-images-choisir]'); await p.click('[data-images-onglet="site"]');
  assert.equal(await p.isHidden('[data-images-barre]'), true); assert.equal(await p.isHidden('[data-images-choisir]'), true);
  await p.click('[data-images-onglet="envois"]'); await p.waitForTimeout(400);
  await p.click('[data-tuile]'); await p.waitForSelector('.vz-pan [data-image-supprimer]');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('étiquette « Utilisée » : seulement sur les médias qui servent, avec les pages dans le panneau', async () => {
  const f = faux({ usages: { '2026-12-plage-aaa.webp': ['accueil', 'brouillon:accueil', 'emails'], 'images/voyages/afriskii.webp': ['modele'] } });
  const p = await ecran(f, { largeur: 390 }), plage = '[data-nom="2026-12-plage-aaa.webp"]', bateau = '[data-nom="2026-12-bateau-bbb.webp"]';
  await p.waitForSelector(plage + ' [data-usage]');
  assert.equal(await p.textContent(plage + ' [data-usage]'), 'Utilisée');
  assert.match(await p.getAttribute(plage, 'aria-label'), /utilisée sur le site/);
  assert.equal(await p.locator(bateau + ' [data-usage]').count(), 0);
  await p.click(plage);
  assert.equal(await p.textContent('[data-ip-usage]'), 'Home, Home (brouillon), Réglages › E-mails');
  await p.click('[data-vz-fermer]'); await p.waitForTimeout(500);
  await p.click(bateau); assert.equal(await p.textContent('[data-ip-usage]'), 'Nulle part');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.click('[data-images-onglet="site"]');
  await p.waitForSelector('[data-nom="voyages/afriskii.webp"] [data-usage]');
  assert.equal(await p.locator('[data-tuile] [data-usage]').count(), 1);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('photo : chaque endroit où elle sert, avec le champ, et un lien vers l’éditeur', async () => {
  const p = await ecran(faux({ usages: { '2026-12-plage-aaa.webp': ['accueil', 'xyz'] }, lieux: { '2026-12-plage-aaa.webp': [
    { ou: 'accueil', page: 'accueil', etat: '', champ: { fr: 'Photo du haut', en: 'Top photo' }, element: '', section: 3 }, { ou: 'xyz', page: null, etat: 'absente', champ: { fr: 'photo', en: 'photo' }, element: '', section: 1 }] } }), { largeur: 390 });
  await p.waitForSelector('[data-nom="2026-12-plage-aaa.webp"] [data-usage]'); await p.click('[data-nom="2026-12-plage-aaa.webp"]');
  const li = p.locator('[data-ip-lieux] li');
  assert.match(await li.nth(0).textContent(), /Home.*Photo du haut.*Ouvrir/); assert.equal(await li.nth(0).locator('a').getAttribute('href'), '#/page/accueil/3');
  assert.match(await li.nth(1).textContent(), /xyz.*ancienne page, plus sur le site/); assert.equal(await li.nth(1).locator('a').count(), 0);
  await li.nth(0).locator('a').click(); await p.waitForFunction(() => location.hash === '#/page/accueil/3' && !document.querySelector('[data-ip-lieux]'));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('usages illisibles : aucun média n’est dit inutilisé', async () => {
  const p = await ecran(faux({ usages: null }));
  await p.click('[data-tuile]');
  assert.equal(await p.textContent('[data-ip-usage]'), 'Vérifié avant de supprimer');
  assert.equal(await p.locator('[data-usage]').count(), 0);
  await p.context().close();
});
