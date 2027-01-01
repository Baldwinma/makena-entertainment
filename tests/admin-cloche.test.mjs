// La cloche en haut des écrans et son panneau : compter, ouvrir, marquer, corbeille, effacer pour de bon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, createAdminToken } from './aide-admin.mjs';
import { ROUTES } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const ID = n => String(n).repeat(24), ilYa = h => new Date(Date.now() - h * 3600e3).toISOString();
const NOTES = () => [
  { id: ID(1), type: 'vente', le: ilYa(0), titre: 'Nouvelle vente : 45,00 €', texte: 'Welcome Party × 2', url: '/admin/#/ventes', lu: false, corbeille: false },
  { id: ID(2), type: 'presque', le: ilYa(30), titre: 'Early Bird bientôt épuisée', texte: 'RNB Day Party : 8 places restantes', url: '/admin/#/billets', lu: false, corbeille: false },
  { id: ID(3), type: 'avis', le: ilYa(80), titre: 'Nouvel avis : 5 sur 5', texte: 'Welcome Party', url: '/admin/#/avis', lu: true, corbeille: false },
  { id: ID(4), type: 'remboursement', le: ilYa(90), titre: 'Remboursement : 20,00 €', texte: 'Total.', url: '/admin/#/ventes', lu: true, corbeille: true }];
async function ouvrir({ largeur = 375, liste = NOTES(), ecran = 'avis', echec, suite = '', ...o } = {}) {
  const corps = [], etat = { liste };
  const route = async r => {
    const q = r.request(), rep = (d, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(d) }), d = () => ({ liste: etat.liste, nonLus: etat.liste.filter(x => !x.lu && !x.corbeille).length });
    if (q.method() === 'GET') return rep(d());
    const c = JSON.parse(q.postData()); corps.push(c); if (echec) return rep({}, 503);
    for (const x of etat.liste) if (c.ids.includes(x.id)) Object.assign(x, { lire: { lu: true }, nonlu: { lu: false }, effacer: { corbeille: true }, remettre: { corbeille: false } }[c.action]);
    if (c.action === 'supprimer') etat.liste = etat.liste.filter(x => !c.ids.includes(x.id));
    return rep(d());
  };
  const p = await ouvrirAdmin(b, srv, { largeur, routes: { ...ROUTES, '**/.netlify/functions/admin-notifications*': route }, ...o });
  await p.goto(`${srv.url}/admin/${suite}#/${ecran}`);
  return { p, corps, etat };
}
const compte = (p, n) => p.waitForFunction(x => (document.querySelector('.vz-tete [data-cl-n]')?.textContent || '') === x, n);
const ids = p => p.$$eval('[data-no]', l => l.map(x => x.dataset.no[0]).join(''));

test('cloche : nombre de non lues, panneau par jour, tout tient et se touche à 360 et 1280', async () => {
  for (const largeur of [360, 1280]) {
    const { p } = await ouvrir({ largeur }); await compte(p, '2'); assert.match(await p.getAttribute('[data-ad-cloche]', 'aria-label'), /2 non lues/);
    await p.click('[data-ad-cloche]'); await p.waitForSelector('[data-no]'); assert.equal(await ids(p), '123'); assert.match(await p.textContent('.no-j'), /Aujourd’hui/);
    const m = await p.evaluate(() => ({ l: document.querySelector('#vz-pan').scrollWidth - document.querySelector('#vz-pan').clientWidth, page: document.documentElement.scrollWidth - innerWidth, petits: [...document.querySelectorAll('.no button, .no a')].filter(x => x.offsetHeight < 44 || x.offsetWidth < 44).map(x => x.outerHTML), texte: Math.min(...[...document.querySelectorAll('.no *')].map(x => parseFloat(getComputedStyle(x).fontSize))) }));
    assert.ok(m.l <= 0 && m.page <= 0, JSON.stringify(m)); assert.deepEqual(m.petits, []); assert.ok(m.texte >= 12); assert.deepEqual(p.errs, []); await p.context().close();
  }
});
test('les titres et les boutons du haut tiennent avec la cloche, sur chaque écran, à 360', async () => {
  const { p } = await ouvrir({ largeur: 360 });
  for (const e of ['', 'billets', 'ventes', 'scan', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes', 'images']) {
    await p.goto(srv.url + '/admin/#/' + e); await p.waitForSelector('.vz-tete [data-ad-cloche]'); await p.waitForTimeout(150);
    const m = await p.evaluate(() => { const t = document.querySelector('.vz-tete'), h = t.querySelector('h1'), r = [...t.children].filter(x => x.offsetWidth).map(x => x.getBoundingClientRect()); return { page: document.documentElement.scrollWidth - innerWidth, droite: Math.max(...r.map(x => x.right)), titre: h.scrollWidth - h.clientWidth, px: parseFloat(getComputedStyle(h.querySelector('.tt') || h).fontSize), petit: r.slice(1).some(x => x.width < 44 || x.height < 44) }; });
    assert.ok(m.page <= 0 && m.droite <= 361 && m.titre <= 1 && m.px >= 14 && !m.petit, e + JSON.stringify(m));
  }
  await p.context().close();
});
test('lue, non lue, toutes lues ; toucher une notification la lit et ouvre son écran', async () => {
  const { p, corps } = await ouvrir(); await compte(p, '2'); await p.click('[data-ad-cloche]'); await p.waitForSelector('[data-no]');
  await p.click(`[data-no-marquer="${ID(1)}"]`); await compte(p, '1'); await p.click(`[data-no-marquer="${ID(1)}"]`); await compte(p, '2');
  await p.click('[data-no-tout-lu]'); await compte(p, ''); assert.equal(await p.$('[data-no-tout-lu]'), null);
  await p.waitForFunction(() => true); await p.click(`[data-no-marquer="${ID(3)}"]`); await p.click(`[data-no-ouvrir="${ID(1)}"]`);
  await p.waitForFunction(() => location.hash === '#/ventes' && !document.querySelector('#vz-pan').open);
  assert.deepEqual(corps.map(c => c.action), ['lire', 'nonlu', 'lire', 'nonlu']); assert.deepEqual(corps[2].ids, [ID(1), ID(2)]); assert.deepEqual(p.errs, []); await p.context().close();
});
test('corbeille : y mettre, remettre, effacer pour toujours, vider après confirmation', async () => {
  const { p, corps, etat } = await ouvrir(); await compte(p, '2'); await p.click('[data-ad-cloche]'); await p.waitForSelector('[data-no]');
  await p.click(`[data-no-effacer="${ID(1)}"]`); await p.waitForFunction(() => document.querySelectorAll('[data-no]').length === 2); await compte(p, '1');
  assert.match(await p.textContent('[data-no-onglet=corbeille]'), /2/); await p.click('[data-no-onglet=corbeille]'); assert.equal(await ids(p), '14');
  await p.click(`[data-no-remettre="${ID(1)}"]`); await p.waitForFunction(() => document.querySelectorAll('[data-no]').length === 1); await compte(p, '2');
  p.once('dialog', d => d.dismiss()); await p.click('[data-no-vider]'); assert.equal(await ids(p), '4');
  p.once('dialog', d => d.accept()); await p.click('[data-no-vider]'); await p.waitForSelector('[data-no-vide]');
  await p.click('[data-no-onglet=recues]'); await p.click(`[data-no-effacer="${ID(3)}"]`); await p.waitForFunction(() => document.querySelectorAll('[data-no]').length === 2); await p.click('[data-no-onglet=corbeille]');
  await p.click(`[data-no-supprimer="${ID(3)}"]`); await p.waitForSelector('[data-no-vide]'); await p.waitForTimeout(100);
  assert.deepEqual(corps.map(c => c.action), ['effacer', 'remettre', 'supprimer', 'effacer', 'supprimer']); assert.equal(etat.liste.length, 2); assert.deepEqual(p.errs, []); await p.context().close();
});
test('un effacement pendant une relecture ne revient pas ; session expirée : le panneau se ferme', async () => {
  const { p } = await ouvrir(); await compte(p, '2'); await p.click('[data-ad-cloche]'); await p.waitForSelector('[data-no]');
  let lente = true; await p.route('**/admin-notifications?langue*', async r => { const d = { liste: NOTES(), nonLus: 2 }; if (lente) { lente = false; await new Promise(k => setTimeout(k, 500)); } await r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
  await p.evaluate(() => window.dispatchEvent(new Event('ad:notif'))); await p.click(`[data-no-effacer="${ID(1)}"]`); await p.waitForTimeout(800);
  assert.equal(await ids(p), '23'); await compte(p, '1');
  await p.evaluate(() => window.dispatchEvent(new Event('ad:cloche-fin'))); await p.waitForFunction(() => !document.querySelector('#vz-pan').open); await p.context().close();
});
test('échec : la liste redevient celle du serveur ; notification touchée sur le téléphone : lue ; éditeur : pas de cloche', async () => {
  let { p, corps } = await ouvrir({ echec: true }); await compte(p, '2'); await p.click('[data-ad-cloche]'); await p.waitForSelector('[data-no]');
  await p.click(`[data-no-effacer="${ID(1)}"]`); await p.waitForFunction(() => document.querySelectorAll('[data-no]').length === 3 && document.querySelector('[data-ad-etat]').textContent); await compte(p, '2'); await p.context().close();
  ({ p, corps } = await ouvrir({ suite: '?n=' + ID(2) })); await compte(p, '1'); assert.deepEqual(corps[0], { action: 'lire', ids: [ID(2)] }); assert.equal(await p.evaluate(() => location.search), ''); await p.context().close();
  ({ p } = await ouvrir({ ecran: '', jeton: createAdminToken('ed', { role: 'editeur' }) })); await p.waitForSelector('.vz-tete'); assert.equal(await p.$('[data-ad-cloche]'), null); await p.context().close();
});
