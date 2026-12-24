// Admin · coque (BA3a) : thème sombre ; tiroir à gauche sur ordinateur, repliable en rail d'icônes (mémorisé) ;
// onglets en bas sur mobile (4 écrans + « Plus » qui ouvre une feuille avec le reste, la langue et la déconnexion).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255; };

test('ordinateur : tiroir à gauche, 9 écrans avec icône et nom, contenu à droite du tiroir', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.waitForSelector('.mka-nav a');
  const r = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect();
    return { tete: q('.mka-tete'), main: q('#mka-main'), liens: [...document.querySelectorAll('.mka-nav a')].map(a => ({ k: a.dataset.adEcran, ico: !!a.querySelector('svg.mka-ico'), nom: a.querySelector('.mka-nav-t')?.getBoundingClientRect().width || 0, h: a.getBoundingClientRect().height })) }; });
  assert.equal(r.tete.left, 0); assert.equal(r.tete.top, 0);
  assert.ok(r.tete.width >= 220 && r.tete.width <= 280, 'largeur ' + r.tete.width);
  assert.equal(Math.round(r.tete.height), 900);
  assert.deepEqual(r.liens.map(l => l.k), ['pages', 'billets', 'ventes', 'scan', 'images', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes']);
  assert.ok(r.liens.every(l => l.ico && l.nom > 0 && l.h >= 44));
  assert.ok(r.main.left >= r.tete.right - 1, 'contenu à droite du tiroir');
  assert.equal(await p.locator('[data-ad-plus]').isVisible(), false);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('ordinateur : le tiroir se replie en rail d’icônes, le choix est gardé au rechargement', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.waitForSelector('[data-ad-replier]');
  assert.equal(await p.getAttribute('[data-ad-replier]', 'aria-expanded'), 'true');
  await p.click('[data-ad-replier]');
  await p.waitForTimeout(400);
  assert.equal(await p.getAttribute('[data-ad-replier]', 'aria-expanded'), 'false');
  const w = await p.$eval('.mka-tete', t => t.getBoundingClientRect().width);
  assert.ok(w <= 90, 'rail ' + w);
  assert.equal(await p.locator('.mka-nav a .mka-nav-t').first().isVisible(), false);
  assert.ok(await p.getAttribute('.mka-nav a[data-ad-ecran="ventes"]', 'title'), 'nom en infobulle');
  await p.reload(); await p.waitForSelector('[data-ad-replier]'); await p.waitForTimeout(300);
  assert.ok(await p.$eval('.mka-tete', t => t.getBoundingClientRect().width) <= 90, 'rail gardé');
  await p.context().close();
});

test('mobile : onglets en bas (4 + Plus), feuille Plus avec le reste, Échap la ferme et rend le focus', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.waitForSelector('[data-ad-plus]');
  const r = await p.evaluate(() => { const t = document.querySelector('.mka-tete').getBoundingClientRect();
    const vis = [...document.querySelectorAll('.mka-nav a, .mka-nav [data-ad-plus]')].filter(a => a.getBoundingClientRect().width > 0);
    return { haut: t.top, bas: t.bottom, n: vis.length, h: Math.min(...vis.map(a => a.getBoundingClientRect().height)), w: Math.min(...vis.map(a => a.getBoundingClientRect().width)), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  assert.equal(Math.round(r.bas), 900, 'barre collée en bas');
  assert.ok(r.haut > 780);
  assert.equal(r.n, 5);
  assert.ok(r.h >= 44 && r.w >= 44);
  assert.ok(r.sw <= r.cw);
  await p.click('[data-ad-plus]');
  await p.waitForSelector('#mka-feuille:not([hidden])');
  assert.equal(await p.getAttribute('#mka-feuille', 'role'), 'dialog');
  assert.deepEqual(await p.$$eval('#mka-feuille nav a', l => l.map(a => a.getAttribute('href'))), ['#/images', '#/ambassadeurs', '#/codes', '#/avis', '#/reglages', '#/comptes']);
  assert.equal(await p.locator('#mka-feuille [data-ad-langue="en"]').count(), 1);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#mka-feuille', { state: 'hidden' });
  assert.equal(await p.evaluate(() => document.activeElement.matches('[data-ad-plus]')), true);
  await p.click('[data-ad-plus]'); await p.waitForSelector('#mka-feuille:not([hidden])');
  await p.click('#mka-feuille a[href="#/reglages"]');
  await p.waitForSelector('#mka-feuille', { state: 'hidden' });
  await p.waitForSelector('[data-ad-plus].mka-on', { timeout: 3000 }); /* Plus marqué quand l’écran courant y est */
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('thème sombre : fond, surfaces et champs sombres, texte clair, action principale turquoise', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.waitForSelector('[data-chemin], .mka-nav a');
  const v = await p.evaluate(() => { const cs = s => getComputedStyle(document.querySelector(s));
    const champ = document.querySelector('.mka input:not([type=checkbox]), .mka select');
    const bt = document.querySelector('.mka-bt--principal');
    return { fond: cs('body').backgroundColor, texte: cs('body').color, tete: cs('.mka-tete').backgroundColor, champ: champ ? getComputedStyle(champ).backgroundColor : null, bt: bt ? getComputedStyle(bt).backgroundColor : null }; });
  assert.ok(lum(v.fond) < .1, 'fond ' + v.fond);
  assert.ok(lum(v.texte) > .8, 'texte ' + v.texte);
  assert.ok(lum(v.tete) < .1, 'tiroir ' + v.tete);
  if (v.champ) assert.ok(lum(v.champ) < .12, 'champ ' + v.champ);
  if (v.bt) assert.equal(v.bt, 'rgb(47, 198, 192)');
  await p.context().close();
});
