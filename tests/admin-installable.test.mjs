// Admin installable sur téléphone : appli à part du site (manifeste et service worker limités à /admin/).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveur, rendu, RACINE } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const lire = f => readFile(RACINE + f);
/** Largeur et hauteur d'un PNG (en-tête IHDR). */
const taillePng = b => [b.readUInt32BE(16), b.readUInt32BE(20)];

let b, srv;
before(async () => { b = await chromium.launch(); srv = await serveur(); });
after(async () => { await b?.close(); srv?.close(); });

test('manifeste : appli Makena Admin séparée du site, limitée à /admin/', async () => {
  const html = String(await lire('admin/index.html'));
  assert.match(html, /<link rel="manifest" href="\/admin\/manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/admin\/icones\/icone-180\.png">/);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="Makena Admin">/);
  const m = JSON.parse(await lire('admin/manifest.webmanifest'));
  assert.equal(m.id, '/admin/'); assert.equal(m.start_url, '/admin/'); assert.equal(m.scope, '/admin/');
  assert.equal(m.display, 'standalone');
  assert.equal(m.name, 'Makena Admin'); assert.ok(m.short_name.length <= 12);
  assert.equal(m.background_color, '#0E0C0A'); assert.equal(m.theme_color, '#0E0C0A');
  for (const t of [192, 512]) {
    const i = m.icons.find(x => x.sizes === `${t}x${t}` && x.purpose === 'any');
    assert.ok(i, `icône ${t} any`);
    assert.deepEqual(taillePng(await lire(i.src.slice(1))), [t, t]);
  }
  const masque = m.icons.find(x => x.purpose === 'maskable');
  assert.deepEqual(taillePng(await lire(masque.src.slice(1))), [512, 512]);
  assert.deepEqual(taillePng(await lire('admin/icones/icone-180.png')), [180, 180]);
  /* le site public ne devient pas installable */
  assert.doesNotMatch(await rendu('/'), /rel="manifest"/);
});

test('service worker enregistré sur /admin/ ; les fonctions ne passent jamais par un cache', async () => {
  const sw = String(await lire('admin/sw.js'));
  assert.doesNotMatch(sw, /caches\.open|cache\.put/);
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.waitForSelector('.mka-tete:not([hidden])');
  assert.equal(await p.evaluate(() => location.pathname), '/admin/');
  const portee = await p.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  assert.equal(portee, srv.url + '/admin/');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Android : « Installer l’appli » apparaît avec l’invite du navigateur et l’ouvre', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.waitForSelector('[data-ad-plus]');
  await p.click('[data-ad-plus]');
  await p.waitForSelector('#mka-feuille:not([hidden])');
  assert.equal(await p.isVisible('#mka-feuille [data-ad-installer]'), false, 'caché sans invite');
  await p.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__invite = (window.__invite || 0) + 1; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
  const bt = '#mka-feuille [data-ad-installer] button';
  await p.waitForSelector(bt, { state: 'visible' });
  assert.equal((await p.textContent(bt)).trim(), 'Installer l’appli');
  const h = await p.$eval(bt, x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, `cible ${h}px`);
  await p.click(bt);
  await p.waitForFunction(() => window.__invite === 1);
  await p.waitForSelector('#mka-feuille [data-ad-installer]', { state: 'hidden' });
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('iPhone : le bouton explique l’ajout à l’écran d’accueil ; rien une fois installée', async () => {
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const p = await ouvrirAdmin(b, srv, { largeur: 375, contexte: { userAgent: UA } });
  await p.click('[data-ad-plus]');
  const bt = '#mka-feuille [data-ad-installer] button';
  await p.waitForSelector(bt, { state: 'visible' });
  assert.equal(await p.getAttribute(bt, 'aria-expanded'), 'false');
  await p.click(bt);
  assert.equal(await p.getAttribute(bt, 'aria-expanded'), 'true');
  assert.match(await p.textContent('#mka-feuille [data-ad-installer-aide]'), /Partager.*Sur l’écran d’accueil/);
  await p.context().close();

  const q = await ouvrirAdmin(b, srv, { largeur: 375, contexte: { userAgent: UA }, avant: () => { Object.defineProperty(navigator, 'standalone', { value: true }); } });
  await q.click('[data-ad-plus]');
  await q.waitForSelector('#mka-feuille:not([hidden])');
  assert.equal(await q.isVisible('#mka-feuille [data-ad-installer]'), false);
  await q.context().close();
});

test('pas de boucle si l’hébergeur renvoie /admin/ vers /admin', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: { '**/admin/': r => r.fulfill({ status: 301, headers: { location: '/admin' } }) } });
  await p.waitForSelector('.mka-tete:not([hidden])', { timeout: 8000 });
  assert.equal(await p.evaluate(() => location.pathname), '/admin');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
