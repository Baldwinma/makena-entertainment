// Bouton « Actualiser » : présent sur chaque écran de l'admin, relit le serveur, garde l'onglet et les filtres, ne perd ni l'écran ni une saisie.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';
import { creerMemoire } from '../assets/admin/memoire.js';

let b, srv;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const BT = '[data-ad-actualiser]';
const ECRANS = { '': 'pages', billets: 1, ventes: 1, images: 1, ambassadeurs: 1, codes: 1, avis: 1, reglages: 1, comptes: 1 };
const fini = p => p.waitForFunction(() => /\d\d?:\d\d/.test(document.querySelector('[data-ad-etat]').textContent));

test('mémoire : relire va au serveur tout de suite, puis l’écran se redessine sans nouvelle demande', async () => {
  let v = 1, n = 0; const m = creerMemoire({ lire: async () => { n++; return { v }; } });
  await m.ouvrir()('a'); v = 2; await m.relire(['a']);
  assert.deepEqual(await m.ouvrir()('a'), { v: 2 }); assert.equal(n, 2);
  await assert.rejects(creerMemoire({ lire: async () => { throw new Error('panne'); } }).relire(['a']));
});

for (const largeur of [360, 1280]) test(`chaque écran a son bouton, à droite du titre, sans déborder (${largeur})`, async () => {
  const p = await ouvrirAdmin(b, srv, { largeur, base: baseRemplie(), routes: ROUTES });
  for (const e of Object.keys(ECRANS)) {
    await p.goto(srv.url + '/admin#/' + e); await p.waitForSelector(`.vz-tete ${BT}`); await p.waitForTimeout(400);
    const d = await p.$eval(BT, x => { const r = x.getBoundingClientRect(), h = x.closest('.vz-tete').querySelector('h1').getBoundingClientRect(); return { n: document.querySelectorAll('[data-ad-actualiser]').length, l: r.width, h: r.height, dernier: !x.nextElementSibling, droite: r.left >= h.right - 1, nom: x.getAttribute('aria-label'), deb: document.documentElement.scrollWidth - innerWidth }; });
    assert.deepEqual(d, { n: 1, l: 44, h: 44, dernier: true, droite: true, nom: 'Actualiser', deb: 0 }, e || 'pages');
  }
  await p.goto(srv.url + '/admin#/scan'); await p.waitForSelector('[data-sc-actualiser]'); assert.equal(await p.locator(BT).count(), 0, 'scan : un seul bouton, le sien');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('Ventes : nouveaux chiffres, même onglet, même filtre ; serveur en panne : l’écran reste et c’est dit', async () => {
  let mode = 'avant', lectures = 0; const cle = Object.keys(ROUTES).find(k => k.includes('admin-sales-summary'));
  const route = async r => {
    lectures++; if (mode === 'panne') return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    let env; await ROUTES[cle]({ request: () => r.request(), fulfill: x => { env = x; } });
    const d = JSON.parse(env.body); if (mode === 'apres') d.tableau.commandes[0].nom = 'Nouvelle Cliente'; return r.fulfill({ ...env, body: JSON.stringify(d) });
  };
  const p = await ouvrirAdmin(b, srv, { largeur: 390, base: baseRemplie(), routes: { ...ROUTES, [cle]: route } });
  await p.goto(srv.url + '/admin#/ventes'); await p.click('[data-vt-onglet=commandes]');
  await p.click('[data-vz-filtrer]'); await p.selectOption('#vt-type', 'soiree'); await p.click('[data-vz-voir]'); await p.waitForSelector('[data-vz-oter=type]');
  const avant = lectures; mode = 'apres'; await p.click(BT); await fini(p);
  assert.ok(lectures > avant);
  assert.equal(await p.getAttribute('[data-vt-onglet=commandes]', 'aria-selected'), 'true'); assert.equal(await p.locator('[data-vz-oter=type]').count(), 1);
  await p.click('[data-vz-oter=type]'); assert.match(await p.textContent('#vt-panneau'), /Nouvelle Cliente/);
  mode = 'panne'; await p.click(BT); await p.waitForSelector('.mka-etat--erreur:not(:empty)');
  assert.match(await p.textContent('#vt-panneau'), /Nouvelle Cliente/); assert.equal(await p.getAttribute(BT, 'aria-busy'), null);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('Réglages : onglet gardé ; une saisie non enregistrée demande avant d’être perdue', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280, base: baseRemplie(), routes: ROUTES });
  await p.goto(srv.url + '/admin#/billets'); await p.waitForSelector('[data-bp-onglet]'); const o = (await p.$$eval('[data-bp-onglet]', l => l.map(x => x.dataset.bpOnglet))).at(-1);
  await p.click(`[data-bp-onglet="${o}"]`); await p.click(BT); await fini(p);
  await p.waitForFunction(x => document.querySelector(`[data-bp-onglet="${x}"]`)?.getAttribute('aria-selected') === 'true', o);
  await p.goto(srv.url + '/admin#/reglages'); await p.waitForSelector('#rg-zone input'); await p.locator('#rg-zone input:visible').first().fill('7');
  let demande = 0; p.on('dialog', d => { demande++; d.dismiss(); });
  await p.click(BT); assert.equal(demande, 1); assert.equal(await p.locator('#rg-zone input:visible').first().inputValue(), '7');
  assert.deepEqual(p.errs, []); await p.context().close();
});
