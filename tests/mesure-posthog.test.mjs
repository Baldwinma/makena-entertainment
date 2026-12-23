// Mesure d'audience PostHog : sans cookies, chargée après la page, tunnel visite → ajout au panier → paiement → achat.
process.env.POSTHOG_KEY = 'phc_test123';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne, rendu } from './aide.mjs';

/* Faux PostHog : garde la clé, les options et chaque événement envoyé. */
const FAUX = `window.posthog = { init: (k, o) => { window.__ph = { k, o, ev: [] }; }, capture: (n, p) => window.__ph.ev.push([n, p]) };`;

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
async function ouvrir(chemin, routes = {}, vrai = false) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  if (!vrai) await p.route('**/assets/socle/posthog.js*', r => r.fulfill({ contentType: 'text/javascript', body: FAUX }));
  for (const [motif, f] of Object.entries(routes)) await p.route(motif, f);
  await p.goto(srv.url + chemin);
  return p;
}
const evenements = p => p.waitForFunction(() => window.__ph).then(() => p.evaluate(() => window.__ph.ev));

test('la clé du projet met le script de mesure sur chaque page, sans autre hôte de script', async () => {
  for (const c of ['/', '/portimao', '/checkout-success']) {
    const h = await rendu(c);
    assert.match(h, /<script src="\/assets\/socle\/mesure\.js\?v=\w+" defer data-cle="phc_test123" data-lib="\/assets\/socle\/posthog\.js\?v=\w+" data-page="[^"]+"><\/script>/, c);
  }
});

test('PostHog démarre sans cookies, hébergé en Europe, sans enregistrement des visites ni clics automatiques', async () => {
  const p = await ouvrir('/');
  await p.waitForFunction(() => window.__ph);
  const o = await p.evaluate(() => window.__ph);
  assert.equal(o.k, 'phc_test123');
  assert.equal(o.o.api_host, 'https://eu.i.posthog.com');
  assert.equal(o.o.cookieless_mode, 'always');
  assert.equal(o.o.disable_session_recording, true);
  assert.equal(o.o.autocapture, false);
  assert.equal(o.o.capture_pageview, true);
  assert.deepEqual(p.errs, []);
});

test('ajout au panier depuis le programme : événement add_to_cart avec billet, quantité, prix et devise', async () => {
  const p = await ouvrir('/portimao');
  const c = p.locator('#programme .fs-ev[data-id="welcome-party"]'); await c.scrollIntoViewIfNeeded();
  await c.locator('.fs-add').click();
  await p.waitForFunction(() => window.__ph && window.__ph.ev.some(e => e[0] === 'add_to_cart'));
  const ev = (await evenements(p)).find(e => e[0] === 'add_to_cart')[1];
  assert.equal(ev.ticket, 'pt27_welcome_party');
  assert.equal(ev.quantity, 1);
  assert.ok(ev.value > 0, 'prix en euros');
  assert.equal(ev.currency, 'eur');
});

test('les clics déjà suivis (boutons data-mk-ev) partent aussi vers PostHog', async () => {
  const p = await ouvrir('/portimao');
  await p.waitForFunction(() => window.__ph);
  await p.evaluate(() => { const a = document.createElement('button'); a.dataset.mkEv = 'essai_clic'; document.body.append(a); a.click(); });
  assert.ok((await evenements(p)).some(e => e[0] === 'essai_clic'));
});

const SESSION = r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ order: { id: 'cs_test_ACHAT', quantity: 2, amountTotal: 3335, currency: 'eur', amountPaid: '€33.35' }, tickets: [] }) });
test('paiement réussi : un seul événement purchase (montant, devise, billets), même si la page est rechargée', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_test_ACHAT', { '**/.netlify/functions/get-checkout-session*': SESSION });
  await p.waitForFunction(() => window.__ph && window.__ph.ev.some(e => e[0] === 'purchase'));
  const ev = (await evenements(p)).filter(e => e[0] === 'purchase');
  assert.equal(ev.length, 1);
  assert.deepEqual(ev[0][1], { order: 'cs_test_ACHAT', value: 33.35, currency: 'eur', quantity: 2 });
  await p.reload();
  await p.waitForFunction(() => window.__ph);
  await p.waitForTimeout(800);
  assert.equal((await p.evaluate(() => window.__ph.ev)).filter(e => e[0] === 'purchase').length, 0);
});

test('vraie bibliothèque PostHog : démarre, aucun cookie ni stockage d\'identifiant', async () => {
  const p = await ouvrir('/', {}, true);
  await p.waitForFunction(() => window.posthog && window.posthog.__loaded, null, { timeout: 15000 });
  const r = await p.evaluate(() => ({ cookies: document.cookie, ls: Object.keys(localStorage).filter(k => /^ph_|posthog/i.test(k)) }));
  assert.ok(!/ph_/.test(r.cookies), r.cookies);
  assert.deepEqual(r.ls, []);
});

test('ouverture du paiement Stripe : événement checkout_start (billets, montant) ; refus du serveur = aucun événement', async () => {
  for (const ok of [false, true]) {
    const p = await ouvrir('/portimao', { '**/.netlify/functions/create-checkout-session': r => r.fulfill({ status: ok ? 200 : 400, contentType: 'application/json', body: JSON.stringify(ok ? { clientSecret: 'cs_secret', publishableKey: 'pk_test' } : { error: 'Sold out' }) }) });
    const c = p.locator('#programme .fs-ev[data-id="welcome-party"]'); await c.scrollIntoViewIfNeeded();
    await c.locator('.fs-add').click();
    await p.waitForFunction(() => window.__ph && window.MakenaCart);
    await p.evaluate(() => window.MakenaCart.checkout());
    await p.waitForTimeout(600);
    const ev = (await evenements(p)).filter(e => e[0] === 'checkout_start');
    if (!ok) { assert.equal(ev.length, 0); continue; }
    assert.equal(ev.length, 1);
    assert.equal(ev[0][1].tickets, 1);
    assert.ok(ev[0][1].value > 0);
    assert.equal(ev[0][1].currency, 'eur');
  }
});
