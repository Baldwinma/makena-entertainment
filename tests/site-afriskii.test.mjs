import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu as rendre, RACINE, voyagesEnVente } from './aide.mjs';
/* Afriskii peut rester en liste d'intérêt dans le dépôt : ces tests portent sur sa vente, ils le servent en vente. */
const lire = voyagesEnVente('afriskii');
const rendu = chemin => rendre(chemin, lire);

test('/afriskii : page voyage en vente, vrais billets Stripe, réservation des chambres', async () => {
  const h = await rendu('/afriskii');
  assert.ok(h, 'page rendue');
  assert.ok(!existsSync(join(RACINE, 'afriskii.html')), 'ancien fichier supprimé');
  assert.match(h, /data-ticket-id="afriskii_all_access_pass"/);
  assert.match(h, /data-ticket-id="afriskii_ski_pass"/);
  assert.match(h, /class="[^"]*stripe-ticket-button/);
  assert.match(h, /href="\/afriskii-snow-escape\?room=shared"/);
  assert.match(h, /href="\/afriskii-snow-escape\?room=private"/);
  assert.match(h, /21\+/);
  assert.match(h, /Feb 4–8, 2027/);
  assert.match(h, /<script src="\/assets\/site\/panier\.js\?v=\w+" defer><\/script>/);
  assert.doesNotMatch(h, /src="\/script\.js"/, 'plus l’ancien script de 68 Ko');
  assert.doesNotMatch(h, /vo-cart/, 'plus de panier au-dessus des formules : celui de l’en-tête suffit');
});

test('un voyage sans billet en ligne ne charge pas le panier', async () => {
  const h = await rendu('/jamaica');
  assert.doesNotMatch(h, /src="\/script\.js"|<script src="[^"]*panier\.js/);
});

let srv, b;
before(async () => { srv = await serveur(lire); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('achat Afriskii : prix du palier en direct, vraie rareté, ouverture du paiement, aucune erreur', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [{ ticketId: 'afriskii_all_access_pass', soldOut: false, activeTier: { name: 'Tier 2', amount: 28500, currency: 'usd' }, tiers: [{ name: 'Tier 1', amount: 25500, currency: 'usd', soldOut: true, active: false }, { name: 'Tier 2', amount: 28500, currency: 'usd', soldOut: false, lowInventory: true, active: true }] }] }) }));
  const corps = [];
  await p.route('**/.netlify/functions/create-checkout-session', r => { corps.push(r.request().postData()); r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Test: checkout stopped.' }) }); });
  await p.goto(srv.url + '/afriskii');
  const bouton = p.locator('[data-ticket-id="afriskii_all_access_pass"]');
  await p.waitForFunction(() => /285/.test(document.querySelector('[data-ticket-id="afriskii_all_access_pass"]').textContent));
  const resume = await p.textContent('.ticket-tier-summary');
  assert.match(resume, /Almost sold out/); assert.doesNotMatch(resume, /\b7\b/, 'aucune quantité affichée');
  for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(60); }
  await bouton.scrollIntoViewIfNeeded();
  await bouton.click();
  await p.waitForSelector('.checkout-modal--open');
  /* une panne serveur (500) donne le message clair du paiement, jamais le texte technique (C4) */
  await p.waitForFunction(() => /couldn.t start the payment/.test(document.querySelector('#makena-checkout-container').textContent));
  assert.match(corps[0], /afriskii_all_access_pass/);
  assert.ok(await p.locator('.checkout-modal__dialog').isVisible());
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('panier Afriskii : aucun bouton panier au-dessus des formules, celui de l’en-tête reste', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/afriskii', { waitUntil: 'load' }); await p.waitForTimeout(500);
  assert.equal(await p.locator('#prix .cart-nav-btn, #prix .vo-cart').count(), 0);
  assert.ok(await p.locator('header [data-mk-cart], header .mk-cart, header a[href*="cart"], header button[aria-label*="art"]').count() >= 1, 'panier dans l’en-tête');
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('/afriskii : aucune requête vers des services tiers inutiles (images Unsplash, géolocalisation, taux de change)', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const tiers = [];
  p.on('request', r => { if (/unsplash|ipapi|er-api/.test(r.url())) tiers.push(r.url()); });
  await p.goto(srv.url + '/afriskii', { waitUntil: 'load' }); await p.waitForTimeout(500);
  assert.deepEqual(tiers, []);
});

for (const w of [320, 375, 1280]) test(`/afriskii à ${w} px : pas de débordement`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/afriskii');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
});

test('panier Afriskii : « Add to Cart » ajoute une vraie ligne (nom, prix du palier, total)', async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [{ ticketId: 'afriskii_all_access_pass', soldOut: false, activeTier: { name: 'Tier 2', amount: 28500, currency: 'usd' }, tiers: [] }] }) }));
  await p.goto(srv.url + '/afriskii');
  await p.waitForFunction(() => /285/.test(document.querySelector('[data-ticket-id="afriskii_all_access_pass"]').textContent));
  await p.locator('.vo-acts:has([data-ticket-id="afriskii_all_access_pass"]) button:has-text("Add to Cart")').click();
  await p.waitForSelector('.cart-item');
  assert.match(await p.textContent('.cart-item__name'), /Apres Ski All Access/);
  assert.match(await p.textContent('#makena-cart-total'), /\$2\d\d\.\d\d/);
  assert.doesNotMatch(await p.textContent('#makena-cart-total'), /\$0\.00/);
  /* le second pass, sans prix en direct, prend celui du catalogue */
  await p.keyboard.press('Escape');
  await p.locator('.vo-acts:has([data-ticket-id="afriskii_ski_pass"]) button:has-text("Add to Cart")').click();
  await p.waitForFunction(() => document.querySelectorAll('.cart-item').length === 2);
  assert.match(await p.textContent('.cart-item:nth-child(2) .cart-item__name'), /Ski & Snowboard/);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('paiement Afriskii : un double-clic sur « Buy Now » ne referme pas la fenêtre ; une panne HTML donne un message clair', async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.route('**/.netlify/functions/create-checkout-session', r => r.fulfill({ status: 502, contentType: 'text/html', body: '<!DOCTYPE html><html><body>Bad gateway</body></html>' }));
  await p.goto(srv.url + '/afriskii');
  await p.locator('[data-ticket-id="afriskii_all_access_pass"]').dblclick();
  await p.waitForSelector('.checkout-modal__error');
  assert.ok(await p.locator('.checkout-modal--open').count(), 'fenêtre de paiement restée ouverte');
  const msg = await p.textContent('.checkout-modal__error');
  assert.doesNotMatch(msg, /Unexpected token|JSON/);
  assert.match(msg, /couldn.t start the payment/i);
  assert.ok(await p.locator('[data-checkout-reessayer]').isVisible(), 'Try again proposé');
  await ctx.close();
});

test('bouton d’achat : le libellé choisi dans l’admin est gardé, le prix du palier s’y ajoute', async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [{ ticketId: 'afriskii_all_access_pass', soldOut: false, activeTier: { name: 'Tier 2', amount: 28500, currency: 'usd' }, tiers: [] }] }) }));
  await p.goto(srv.url + '/afriskii');
  await p.waitForFunction(() => /285/.test(document.querySelector('[data-ticket-id="afriskii_all_access_pass"]').textContent));
  assert.equal((await p.textContent('[data-ticket-id="afriskii_all_access_pass"]')).trim(), 'Buy now · $285.00');
  await ctx.close();
});

test('panier au clavier : le focus entre dans le panneau, la page derrière est inerte, Échap le rend au bouton', async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/afriskii');
  const ajout = p.locator('.vo-acts:has([data-ticket-id="afriskii_all_access_pass"]) button:has-text("Add to Cart")');
  await ajout.focus(); await p.keyboard.press('Enter');
  await p.waitForSelector('.cart-panel--open');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'makena-cart-close');
  assert.equal(await p.getAttribute('#makena-cart-panel', 'role'), 'dialog');
  assert.equal(await p.getAttribute('#makena-cart-panel', 'aria-modal'), 'true');
  assert.equal(await p.evaluate(() => document.getElementById('mk-page').inert), true);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.textContent.trim()), 'Add to Cart');
  assert.equal(await p.evaluate(() => document.getElementById('mk-page').inert), false);
  await ctx.close();
});

test('Afriskii : plus de note « 21+ / refunds » sous les formules (le 21+ reste en haut de page)', async () => {
  const h = await (await fetch(srv.url + '/afriskii')).text();
  assert.doesNotMatch(h, /class="vo-note"/);
  assert.match(h, /21\+/);
});
