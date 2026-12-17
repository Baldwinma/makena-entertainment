// Source des pubs : le site garde la dernière source (utm_*, ou fbclid/ttclid/gclid) 30 jours et l'envoie au paiement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });

const contexte = async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"test"}' }); });
  return ctx;
};
const lire = p => p.evaluate(() => JSON.parse(localStorage.getItem('mk-src') || 'null'));

test('utm gardée, envoyée au paiement ; une visite sans source ne l\'efface pas', async () => {
  const ctx = await contexte(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/afronation?utm_source=Instagram&utm_medium=Paid%20Social&utm_campaign=Welcome26', { waitUntil: 'load' });
  const s = await lire(p);
  assert.deepEqual([s.source, s.medium, s.campagne], ['instagram', 'paid-social', 'welcome26']);
  assert.ok(s.t > Date.now() - 60000);
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  assert.equal((await lire(p)).source, 'instagram', 'visite directe : source gardée');
  const s0 = OFFRES.soirees[0];
  await p.evaluate(c => localStorage.setItem('makena_cart', JSON.stringify(c)), [{ ticketId: s0.id, quantity: 1, name: s0.nom, price: s0.prix, currency: s0.devise }]);
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor(); await p.waitForTimeout(400);
  await p.locator('#makena-cart-checkout').click();
  await p.locator('.checkout-modal__error').waitFor();
  assert.deepEqual(ctx.posts[0].source, { source: 'instagram', medium: 'paid-social', campagne: 'welcome26' });
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('fbclid sans utm = meta ; source de plus de 30 jours ignorée au paiement', async () => {
  const ctx = await contexte(); const p = await ctx.newPage();
  await p.goto(srv.url + '/afronation?fbclid=abc', { waitUntil: 'load' });
  assert.equal((await lire(p)).source, 'meta');
  await p.goto(srv.url + '/afronation?ttclid=x', { waitUntil: 'load' });
  assert.equal((await lire(p)).source, 'tiktok');
  await p.evaluate(() => localStorage.setItem('mk-src', JSON.stringify({ source: 'google', medium: '', campagne: '', t: Date.now() - 31 * 864e5 })));
  const s0 = OFFRES.soirees[0];
  await p.evaluate(c => localStorage.setItem('makena_cart', JSON.stringify(c)), [{ ticketId: s0.id, quantity: 1, name: s0.nom, price: s0.prix, currency: s0.devise }]);
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor(); await p.waitForTimeout(400);
  await p.locator('#makena-cart-checkout').click();
  await p.locator('.checkout-modal__error').waitFor();
  assert.equal(ctx.posts[0].source, undefined);
  await ctx.close();
});
