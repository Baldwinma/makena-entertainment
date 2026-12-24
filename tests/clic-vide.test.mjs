// Toucher le vide ferme ce qui est ouvert (bulle, demi-écran, panneau), sur le site et dans l'Admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); await srv.close(); });
const site = async (chemin, largeur = 390) => {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 844 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p;
};
const cache = (p, s) => p.waitForFunction(x => { const n = document.querySelector(x); return !n || n.hidden || (n.tagName === 'DIALOG' && !n.open); }, s, { timeout: 4000 });
/** Appui dans le cadre, relâché dehors (texte sélectionné à la souris) : ne ferme pas. */
const glisser = async (p, de, vers) => { await p.mouse.move(...de); await p.mouse.down(); await p.mouse.move(...vers, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120); };

test('Admin : le choix de photo et le centrage se ferment au clic à côté, pas en sélectionnant du texte', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1400 });
  await p.evaluate(async () => { const m = await import('/assets/admin/images.js'); m.choisirImage().then(r => { window.rep = r; }); });
  await p.waitForSelector('#mka-images:not([hidden])');
  await glisser(p, [700, 40], [100, 300]);
  assert.equal(await p.$eval('#mka-images', x => x.hidden), false, 'glissé depuis le panneau');
  await p.mouse.click(100, 300); await cache(p, '#mka-images');
  assert.equal(await p.evaluate(() => window.rep), null);
  await p.evaluate(async () => { window.rep = 1; const m = await import('/assets/admin/centrer.js'); m.centrerImage({ src: '/images/logo-makena-2026.png', centre: '' }).then(r => { window.rep = r; }); });
  await p.waitForSelector('[data-centre-valider]'); await p.mouse.click(100, 300); await cache(p, '#mka-images');
  assert.equal(await p.evaluate(() => window.rep), null);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('Admin : créer une page se ferme au clic à côté et garde ce qui était tapé', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280 });
  await p.click('[data-ad-creer]'); await p.waitForSelector('#mka-creer:not([hidden])');
  await p.waitForTimeout(100); assert.equal(await p.$eval('#mka-creer', x => x.hidden), false, 'le clic qui ouvre ne referme pas');
  await p.fill('#cr-titre', 'Brunch de test');
  await p.mouse.click(100, 400); await cache(p, '#mka-creer');
  await p.click('[data-ad-creer]'); await p.waitForSelector('#mka-creer:not([hidden])');
  assert.equal(await p.inputValue('#cr-titre'), 'Brunch de test');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('Admin téléphone : la feuille « Plus » se ferme au-dessus, pas dedans', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390 });
  await p.click('[data-ad-plus]'); await p.waitForSelector('#mka-feuille:not([hidden])');
  await p.click('#mka-feuille-t'); assert.equal(await p.$eval('#mka-feuille', x => x.hidden), false);
  await p.mouse.click(190, 30); await cache(p, '#mka-feuille');
  await p.context().close();
});

test('Admin : le vide autour de l’aperçu agrandi le referme ; bulle ★ et question « supprimer » aussi', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280 });
  await p.goto(srv.url + '/admin#/page/liens'); await p.waitForSelector('[data-lk-rang="portimao"]');
  await p.click('[data-direct-agrandir]'); await p.waitForSelector('[data-ad-direct=grand]');
  await p.mouse.click(60, 500); await p.waitForSelector('[data-ad-direct=pose]');
  const vide = () => p.evaluate(() => { for (const t of ['pointerdown', 'click']) document.querySelector('#mka-main').dispatchEvent(new Event(t, { bubbles: true })); });
  await p.click('[data-lk-rang="portimao"] [data-lk-etoiles]'); await p.waitForSelector('.lk-ad-etoiles');
  await p.click('.lk-ad-etoiles [data-lk-etoile]'); assert.ok(await p.$('.lk-ad-etoiles'), 'un choix dedans la garde');
  await vide(); await p.waitForFunction(() => !document.querySelector('.lk-ad-etoiles'));
  assert.equal(await p.getAttribute('[data-lk-rang="portimao"] [data-lk-etoiles]', 'aria-expanded'), 'false');
  await p.click('[data-lk-rang="portimao"] [data-lk-etoiles]'); assert.ok(await p.$('.lk-ad-etoiles'), 'se rouvre');
  await p.click('[data-lk-rang="portimao"] [data-lk-etoiles]'); assert.equal(await p.$('.lk-ad-etoiles'), null, 'son bouton la ferme');
  await p.click('[data-lk-supprimer]'); await p.waitForSelector('[data-lk-conf]');
  await vide(); await p.waitForFunction(() => !document.querySelector('[data-lk-conf]'));
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('site : le détail de la barre d’achat se replie au clic dans le vide, pas en ajoutant un billet', async () => {
  const p = await site('/portimao');
  const dr = await p.$('#programme .fs-dr'); await dr.scrollIntoViewIfNeeded(); await (await dr.$('.fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden])'); await p.click('.fs-cb-tg');
  const ouvert = () => p.getAttribute('.fs-cb-tg', 'aria-expanded');
  await p.waitForTimeout(100); assert.equal(await ouvert(), 'true');
  const jouer = s => p.evaluate(x => { const n = document.querySelector(x); for (const t of ['pointerdown', 'click']) n.dispatchEvent(new Event(t, { bubbles: true })); }, s);
  await jouer('.fs-cb-ls'); assert.equal(await ouvert(), 'true', 'dedans');
  await jouer('#programme .fs-dr .fs-add'); assert.equal(await ouvert(), 'true', 'bouton de la page');
  await jouer('#programme'); assert.equal(await ouvert(), 'false');
  await p.context().close();
});

test('site : toute fenêtre se ferme sur le voile ; un texte sélectionné jusque dehors ne la ferme pas', async () => {
  const p = await site('/', 1280);
  await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<dialog id="essai" class="mk-glisse" style="width:400px;height:300px;padding:0"><input></dialog>'); const d = document.querySelector('#essai'); d.addEventListener('click', e => { if (e.target === d) window.MK.fermer(d); }); d.showModal(); });
  await glisser(p, await p.$eval('#essai input', d => { const x = d.getBoundingClientRect(); return [x.left + 20, x.top + 8]; }), [20, 20]);
  assert.equal(await p.$eval('#essai', d => d.open), true);
  await p.mouse.click(20, 20); await cache(p, '#essai');
  await p.context().close();
});
