// Lien d'invitation : ?i=<code> est gardé 30 jours (le dernier lien vu) et envoyé au paiement ; un code mal formé est ignoré.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });

async function payer(p, ctx) {
  const s0 = OFFRES.soirees[0];
  await p.evaluate(c => localStorage.setItem('makena_cart', JSON.stringify(c)), [{ ticketId: s0.id, quantity: 1, name: s0.nom, price: s0.prix, currency: s0.devise }]);
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor(); await p.waitForTimeout(400);
  await p.locator('#makena-cart-checkout').click();
  await p.locator('.checkout-modal__error').waitFor();
  return ctx.posts.at(-1);
}
const contexte = async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"test"}' }); });
  return ctx;
};

test('?i= gardé puis envoyé au paiement ; visite sans ?i= ne l’efface pas ; code mal formé ignoré', async () => {
  const ctx = await contexte(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/afronation?i=k3v9q2ma', { waitUntil: 'load' });
  await p.goto(srv.url + '/afronation?i=<script>', { waitUntil: 'load' });
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  assert.equal((await payer(p, ctx)).invit, 'k3v9q2ma');
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('lien de plus de 30 jours : pas envoyé', async () => {
  const ctx = await contexte(); const p = await ctx.newPage();
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => localStorage.setItem('mk-invit', JSON.stringify({ c: 'k3v9q2ma', t: Date.now() - 31 * 864e5 })));
  assert.equal((await payer(p, ctx)).invit, undefined);
  await ctx.close();
});
