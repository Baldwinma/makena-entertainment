// Feuille de choix des soirées : elle monte du bas à l'ouverture et redescend à la fermeture (×, voile, Échap, ajout),
// le « + » envoie des billets vers le nom de la soirée (autant que la quantité), la sélection fonce avec la quantité.
// Même glissement pour les autres fenêtres du site (sortie, réservation de séjour).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async ({ w = 375, h = 812, chemin = '/afronation', ...o } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 503, body: '' }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p;
};
const ouvrir = async p => {
  await p.locator('[data-pass="pt27_pass_3"] .pk-ch').click();
  const d = p.locator('#pk-sheet'); await d.waitFor({ state: 'visible' });
  return d;
};
const premiere = d => d.locator('.pk-o:not([hidden])').first();

test('ouverture : la feuille monte depuis le bas de l’écran', async () => {
  const p = await page();
  await p.locator('[data-pass="pt27_pass_3"] .pk-ch').click();
  const k = await p.evaluate(() => { const a = document.getElementById('pk-sheet').getAnimations()[0]; return a ? a.effect.getKeyframes()[0].transform : ''; });
  assert.match(k, /translateY\(100%\)/);
  await p.context().close();
});

for (const [nom, agir] of [
  ['croix', p => p.locator('#pk-sheet .pk-x').click()],
  ['Échap', p => p.keyboard.press('Escape')],
  ['voile', p => p.mouse.click(5, 5)],
]) {
  test(`fermeture (${nom}) : la feuille redescend puis se ferme, le focus revient au bouton`, async () => {
    const p = await page();
    await ouvrir(p); await p.waitForTimeout(500);
    await agir(p);
    const r = await p.evaluate(() => { const s = document.getElementById('pk-sheet'), a = s.getAnimations()[0]; return { open: s.open, sort: s.classList.contains('mk-sort'), fin: a ? a.effect.getKeyframes().at(-1).transform : '' }; });
    assert.ok(r.open && r.sort, `toujours ouverte pendant la descente ${JSON.stringify(r)}`);
    assert.match(r.fin, /translateY\(100%\)/);
    await p.waitForFunction(() => !document.getElementById('pk-sheet').open, null, { timeout: 2000 });
    assert.equal(await p.evaluate(() => document.activeElement.classList.contains('pk-ch')), true);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  });
}

test('mouvement réduit : ouverture et fermeture sans glissement', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  const d = await ouvrir(p);
  assert.equal(await p.evaluate(() => document.getElementById('pk-sheet').getAnimations().length), 0);
  await d.locator('.pk-x').click();
  assert.equal(await p.evaluate(() => document.getElementById('pk-sheet').open), false, 'fermée tout de suite');
  await p.context().close();
});

test('« + » : des billets volent du bouton jusqu’au nom, un par place, puis disparaissent', async () => {
  const p = await page();
  const d = await ouvrir(p); await p.waitForTimeout(500);
  const o = premiere(d);
  const vol = async () => {
    await o.locator('.pk-pl').click();
    return p.evaluate(() => { const v = [...document.querySelectorAll('#pk-sheet .pk-vol')]; const a = v[0] && v[0].getAnimations()[0]; return { n: v.length, fin: a ? a.effect.getKeyframes().at(-1).transform : '' }; });
  };
  const un = await vol();
  assert.equal(un.n, 1);
  assert.match(un.fin, /translate/);
  await p.waitForTimeout(1200);
  assert.equal(await p.locator('#pk-sheet .pk-vol').count(), 0, 'retirés après le vol');
  const deux = await vol();
  assert.equal(deux.n, 2, 'deuxième place : deux billets');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('sélection : plus la quantité monte, plus la ligne fonce ; icône du type de soirée', async () => {
  const p = await page();
  const d = await ouvrir(p);
  const o = premiere(d);
  assert.equal(await o.locator('.pk-oi svg').count(), 1, 'icône jour / nuit / bateau');
  /* color-mix() se lit « color(srgb r g b) » entre 0 et 1 */
  const fond = async () => { await p.waitForTimeout(350); return o.evaluate(e => { const c = getComputedStyle(e).backgroundColor, m = c.match(/[\d.]+/g).map(Number), k = c.startsWith('color(') ? 255 : 1; return (m[0] * .299 + m[1] * .587 + m[2] * .114) * k; }); };
  await o.locator('.pk-pl').click(); const l1 = await fond();
  await o.locator('.pk-pl').click(); const l2 = await fond();
  assert.equal(await o.getAttribute('data-q'), '2');
  assert.ok(l2 < l1 - 4, `plus foncé : ${l1.toFixed(0)} → ${l2.toFixed(0)}`);
  await p.context().close();
});

test('mouvement réduit : aucun vol de billets', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  const d = await ouvrir(p);
  await premiere(d).locator('.pk-pl').click();
  assert.equal(await p.locator('#pk-sheet .pk-vol').count(), 0);
  await p.context().close();
});

test('autres fenêtres : même glissement (fenêtre de sortie, réservation de séjour)', async () => {
  const h = await rendu('/afronation');
  assert.match(h, /<dialog class="mk-exit mk-glisse"/);
  assert.match(h, /<dialog id="pk-sheet" class="pk-sh mk-glisse"/);
  const p = await page();
  await p.evaluate(() => document.querySelector('.mk-exit').showModal());
  await p.waitForTimeout(500);
  await p.locator('.mk-exit .mk-exit-x').click();
  assert.equal(await p.evaluate(() => document.querySelector('.mk-exit').classList.contains('mk-sort')), true);
  await p.waitForFunction(() => !document.querySelector('.mk-exit').open, null, { timeout: 2000 });
  await p.context().close();
  const s = await rendu('/jamaica');
  if (/sj-dlg/.test(s)) assert.match(s, /class="sj-dlg mk-glisse"/);
});

test('fenêtre de paiement : monte à l’ouverture, redescend à la fermeture', async () => {
  const css = await (await fetch(srv.url + '/assets/site/achat.css')).text();
  assert.match(css, /\.checkout-modal--open \.checkout-modal__dialog\{animation:mk-monte/);
  assert.match(css, /\.checkout-modal--sort \.checkout-modal__dialog\{animation:mk-descend/);
  const js = await (await fetch(srv.url + '/assets/site/panier.js')).text();
  assert.match(js, /checkout-modal--sort/);
});
