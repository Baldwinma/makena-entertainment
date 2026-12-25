// Bandeau cookies et pixel Meta dans le navigateur : rien vers Meta sans « Accept », puis tunnel d'achat traduit en événements Meta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

/* Faux fbevents.js : garde chaque appel à fbq (le vrai script de Meta n'est jamais chargé hors ligne). */
const FAUX = `window.__fb = []; (function(){ var q = (window.fbq && window.fbq.queue) || []; window.fbq = function(){ window.__fb.push([].slice.call(arguments)); }; q.forEach(function(a){ window.fbq.apply(null, a); }); })();`;

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir(chemin, { choix = null, largeur = 390 } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 844 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  p.meta = [];
  await ctx.route('https://connect.facebook.net/**', r => { p.meta.push(r.request().url()); return r.fulfill({ contentType: 'text/javascript', body: FAUX }); });
  /* choix déjà fait avant la visite (posé une seule fois : un rechargement garde le nouveau choix) */
  if (choix) await ctx.addInitScript(c => { if (!localStorage.getItem('mk-cookies')) localStorage.setItem('mk-cookies', JSON.stringify({ c, t: Date.now() })); }, choix);
  await p.goto(srv.url + chemin);
  return p;
}
const appels = p => p.waitForFunction(() => window.__fb).then(() => p.evaluate(() => window.__fb));

test('premier passage : bandeau visible, rien envoyé à Meta tant que rien n’est choisi', async () => {
  const p = await ouvrir('/');
  await p.locator('#mk-cookies').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  assert.deepEqual(p.meta, []);
  const cookies = await p.context().cookies();
  assert.equal(cookies.filter(c => /^_fb/.test(c.name)).length, 0);
  assert.deepEqual(p.errs, []);
});

test('Decline : bandeau fermé, choix gardé, Meta jamais chargé (même à la visite suivante)', async () => {
  const p = await ouvrir('/');
  await p.locator('[data-mk-ck="non"]').click();
  await p.locator('#mk-cookies').waitFor({ state: 'hidden' });
  assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('mk-cookies'))).c, 'non');
  await p.reload();
  await p.waitForTimeout(500);
  assert.equal(await p.locator('#mk-cookies').isVisible(), false);
  assert.deepEqual(p.meta, []);
});

test('Accept : pixel chargé avec le bon numéro, PageView puis ViewContent sur une page à billets', async () => {
  const p = await ouvrir('/portimao');
  await p.locator('[data-mk-ck="oui"]').click();
  await p.locator('#mk-cookies').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.__fb && window.__fb.some(a => a[1] === 'ViewContent'));
  const a = await appels(p);
  assert.deepEqual(a[0], ['init', '1231363645790523']);
  assert.deepEqual(a[1], ['track', 'PageView']);
  const vue = a.find(x => x[1] === 'ViewContent');
  assert.deepEqual(vue[2].content_ids, ['portimao']);
  assert.equal(vue[2].content_type, 'product');
  assert.match(vue[2].content_name, /Portim/);
  assert.equal(p.meta.length >= 1, true);
});

test('accord déjà donné : le tunnel d’achat devient AddToCart, InitiateCheckout et Purchase (eventID = commande, devise en majuscules)', async () => {
  const p = await ouvrir('/', { choix: 'oui' });
  await p.waitForFunction(() => window.__fb && window.__fb.length >= 2);
  assert.equal(await p.locator('#mk-cookies').isVisible(), false);
  await p.evaluate(() => {
    window.mkMesure('add_to_cart', { ticket: 'welcome-party', quantity: 2, value: 70, currency: 'eur' });
    window.mkMesure('checkout_start', { tickets: 2, value: 70, currency: 'eur', ids: ['welcome-party'] });
    window.mkMesure('purchase', { order: 'cs_test_123', value: 72.1, currency: 'eur', quantity: 2 });
    window.mkMesure('signup_sent', {});
    window.mkMesure('calendar_add', {});
  });
  const a = await appels(p);
  const par = n => a.find(x => x[1] === n);
  assert.deepEqual(par('AddToCart')[2], { content_ids: ['welcome-party'], content_type: 'product', contents: [{ id: 'welcome-party', quantity: 2 }], value: 70, currency: 'EUR' });
  assert.deepEqual(par('InitiateCheckout')[2], { content_ids: ['welcome-party'], content_type: 'product', num_items: 2, value: 70, currency: 'EUR' });
  assert.deepEqual(par('Purchase')[2], { content_type: 'product', num_items: 2, value: 72.1, currency: 'EUR' });
  assert.deepEqual(par('Purchase')[3], { eventID: 'cs_test_123' });
  assert.ok(par('CompleteRegistration'));
  assert.equal(a.filter(x => x[0] === 'track').length, 5, 'PageView + 4 événements, rien pour calendar_add');
});

test('un lien « #mk-cookies » rouvre le bandeau ; Decline après accord efface les cookies Meta', async () => {
  const p = await ouvrir('/', { choix: 'oui' });
  await p.waitForFunction(() => window.__fb && window.__fb.length >= 2);
  await p.evaluate(() => { document.cookie = '_fbp=fb.1.1.1; path=/'; const a = document.createElement('a'); a.href = '#mk-cookies'; a.id = 'rouvrir'; a.textContent = 'x'; document.body.append(a); });
  await p.locator('#rouvrir').click();
  await p.locator('#mk-cookies').waitFor({ state: 'visible' });
  await Promise.all([p.waitForEvent('load'), p.locator('[data-mk-ck="non"]').click()]);
  assert.equal((await p.context().cookies()).some(c => c.name === '_fbp'), false);
  assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('mk-cookies'))).c, 'non');
});

test('bandeau lisible et cliquable sur téléphone et PC : boutons de 44 px au moins, rien qui déborde', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir('/', { largeur });
    await p.locator('#mk-cookies').waitFor({ state: 'visible' });
    for (const bouton of await p.locator('.mk-ck-b').all()) {
      const r = await bouton.boundingBox();
      assert.ok(r.height >= 44 && r.width >= 44, `bouton ${largeur}px : ${r.width}×${r.height}`);
    }
    const r = await p.locator('#mk-cookies').boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= largeur, `bandeau dans l’écran à ${largeur}px`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await p.context().close();
  }
});

test('bande petite (une ligne de boutons) et posée au-dessus de la barre du bas : aucune ne cache l’autre', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir('/portimao', { largeur });
    const bande = p.locator('#mk-cookies');
    await bande.waitFor({ state: 'visible' });
    assert.ok((await bande.boundingBox()).height <= 56, `hauteur à ${largeur}px`);
    await p.evaluate(() => scrollTo(0, 2500));
    await p.locator('.mk-sb.on').waitFor(); await p.waitForTimeout(900);
    const haut = await bande.boundingBox(), barre = await p.locator('.mk-sb.on').boundingBox();
    assert.ok(haut.y + haut.height <= barre.y, `${largeur}px : bande ${haut.y + haut.height}, barre ${barre.y}`);
    await p.context().close();
  }
});
