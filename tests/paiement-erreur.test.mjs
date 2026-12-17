// Paiement : une panne (erreur serveur, réseau coupé) montre un message clair et « Try again » ; le panier est gardé.
// Un refus (soirée complète…) garde le message du serveur et propose de revenir au panier.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

const MAINTENANT = new Date('2026-12-11T12:00:00Z');
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: MAINTENANT }); });
after(async () => { await b.close(); srv.close(); });

const ligne = id => { const s = OFFRES.soirees.find(o => o.id === id) || OFFRES.passes.find(o => o.id === id);
  return { ticketId: id, quantity: 1, name: s.nom, price: s.prix, currency: s.devise }; };
const page = async ({ w = 375, cart = [], reponse = { status: 500, body: '{"error":"test"}' } } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); return reponse === 'coupe' ? r.abort('failed') : r.fulfill({ status: reponse.status, contentType: 'application/json', body: reponse.body }); });
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor();
  await p.waitForTimeout(500);
  return p;
};


const panne = async (reponse, w) => {
  const cart = [ligne('pt27_welcome_party')];
  const p = await page({ w, cart, reponse });
  await p.locator('#makena-cart-checkout').click();
  await p.locator('.checkout-modal__error').waitFor();
  return { p, cart };
};

for (const [nom, reponse] of [['erreur serveur', { status: 500, body: '{"error":"Stripe is not configured. Add STRIPE_SECRET_KEY to your environment."}' }], ['réseau coupé', 'coupe'], ['page de panne HTML', { status: 502, body: '<html>Bad gateway</html>' }]]) {
  test(`${nom} : message clair sans détail technique, Try again relance, panier gardé`, async () => {
    for (const w of [375, 1280]) {
      const { p, cart } = await panne(reponse, w);
      const texte = await p.locator('.checkout-modal__error').textContent();
      assert.match(texte, /couldn.t start the payment/i);
      assert.match(texte, /cart is saved/i);
      assert.doesNotMatch(texte, /STRIPE|Failed to fetch|environment/i);
      const bouton = p.locator('[data-checkout-reessayer]');
      assert.ok(await bouton.isVisible());
      assert.match(await bouton.textContent(), /Try again/);
      const h = await bouton.evaluate(x => x.getBoundingClientRect().height);
      assert.ok(h >= 43.5, 'cible 44 px : ' + h);
      assert.deepEqual(JSON.parse(await p.evaluate(() => localStorage.getItem('makena_cart'))).map(l => l.ticketId), cart.map(l => l.ticketId));
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await bouton.click();
      await p.waitForFunction(() => document.querySelector('.checkout-modal__error') || document.querySelector('.checkout-modal__loading'));
      await p.waitForTimeout(300);
      assert.equal(p.ctx.posts.length, 2, 'deuxième essai envoyé');
      assert.deepEqual(p.ctx.posts[1].items, p.ctx.posts[0].items, 'même panier renvoyé');
      assert.deepEqual(p.errs, []);
      await p.ctx.close();
    }
  });
}

test('refus (soirée complète) : message du serveur gardé, Back to cart rouvre le panier, pas de Try again', async () => {
  const { p } = await panne({ status: 409, body: JSON.stringify({ error: 'Welcome Party is sold out. Pick another party for your pass.' }) }, 375);
  assert.match(await p.locator('.checkout-modal__error').textContent(), /Welcome Party is sold out/);
  assert.equal(await p.locator('[data-checkout-reessayer]').count(), 0);
  const retour = p.locator('[data-checkout-panier]');
  assert.ok(await retour.isVisible());
  assert.ok((await retour.evaluate(x => x.getBoundingClientRect().height)) >= 44);
  await retour.click();
  await p.locator('.cart-panel--open').waitFor();
  await p.waitForFunction(() => !document.querySelector('#makena-checkout-modal.checkout-modal--open'), null, { timeout: 2000 }); // refermée après sa sortie animée
  assert.deepEqual(p.errs, []);
  await p.ctx.close();
});
