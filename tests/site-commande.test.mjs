import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, RACINE } from './aide.mjs';

for (const c of ['/checkout-success', '/ticket']) test(`${c} : nouveau gabarit, jamais indexé, même adresse`, async () => {
  const h = await rendu(c);
  assert.ok(h, 'rendue');
  assert.ok(!existsSync(join(RACINE, c.slice(1) + '.html')), 'ancien fichier supprimé');
  assert.match(h, /<meta name="robots" content="noindex">/);
  assert.match(h, /src="\/assets\/site\/commande\.js\?v=\w+"/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
async function ouvrir(chemin, routes = {}) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  for (const [motif, f] of Object.entries(routes)) await p.route(motif, f);
  await p.addInitScript(() => localStorage.setItem('makena_cart', '[{"ticketId":"x","qty":1}]'));
  await p.goto(srv.url + chemin);
  return p;
}
const HOSTILE = '<img src=x onerror="window.__xss=1">';

test('paiement réussi : billets, QR, panier vidé, textes jamais interprétés', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_test_1', {
    '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ order: { itemsPurchasedSummary: 'Après Ski All Access', itemsPurchased: [{ ticketId: 'x' }], customerName: HOSTILE, customerEmail: 'k@mail.com', amountPaid: '$285.00', quantity: 1, emailDelivery: { sent: true } }, tickets: [{ eventName: 'Afriskii', tierName: 'Tier 2', holderName: 'Keisha B', qrCode: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', code: 'MK-123', ticketPageUrl: '/ticket?ticket=MK-123', status: 'valid' }] }) }),
  });
  await p.waitForSelector('[data-cmd-ticket]');
  await p.click('[data-cmd-qr]');
  await p.waitForSelector('[data-cmd-billets]:not([hidden])');
  assert.match(await p.textContent('h1'), /Thank you/i);
  assert.match(await p.textContent('[data-cmd-billets]'), /MK-123/);
  assert.equal(await p.getAttribute('[data-cmd-billets] img', 'alt'), 'QR code for MK-123');
  assert.match(await p.textContent('[data-cmd-sous]'), /Also sent to k@mail\.com/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').length), 0);
  assert.equal(await p.evaluate(() => window.__xss), undefined);
  assert.deepEqual(p.errs, []);
});

test('paiement : sans numéro de commande → message clair', async () => {
  const p = await ouvrir('/checkout-success');
  await p.waitForFunction(() => /No order found/i.test(document.querySelector('h1').textContent));
  assert.match(await p.textContent('[data-cmd-message]'), /check your email/i);
});

test('paiement : erreur du serveur → les billets arrivent par e-mail', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_x', { '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Session not found."}' }) });
  await p.waitForFunction(() => /Something went wrong/i.test(document.querySelector('h1').textContent));
  assert.match(await p.textContent('[data-cmd-message]'), /Session not found\..*arrive by email/);
});

test('billet : QR, code et détails ; sans code, formulaire Find my tickets', async () => {
  const p = await ouvrir('/ticket?ticket=MK-123', { '**/.netlify/functions/public-ticket*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ticket: { eventName: 'Afriskii', holderName: HOSTILE, tierName: 'Tier 2', eventDate: 'Feb 4, 2027', eventTime: '10 PM', eventLocation: 'Camelback', qrImageUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', code: 'MK-123', status: 'valid' } }) }) });
  await p.waitForSelector('[data-cmd-billets] .cmd-b');
  const t = await p.textContent('[data-cmd-billets]');
  assert.match(t, /MK-123/); assert.match(t, /Camelback/); assert.match(t, /Tier 2/);
  assert.equal(await p.evaluate(() => window.__xss), undefined);
  const q = await ouvrir('/ticket');
  await q.waitForSelector('[data-cmd-retrouver]:not([hidden])');
  assert.equal(await q.textContent('[data-cmd-titre]'), 'Find my tickets');
  assert.deepEqual([...p.errs, ...q.errs], []);
});

test('panne de passerelle (réponse HTML ou texte) : message clair, jamais d’erreur d’analyse JSON', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_x', { '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ status: 502, contentType: 'text/html', body: '<!DOCTYPE html><p>Bad gateway</p>' }) });
  await p.waitForFunction(() => /Something went wrong/i.test(document.querySelector('h1').textContent));
  const m1 = await p.textContent('[data-cmd-message]');
  assert.doesNotMatch(m1, /Unexpected token|JSON/); assert.match(m1, /Unable to load tickets/);
  const q = await ouvrir('/ticket?ticket=MK-1', { '**/.netlify/functions/public-ticket*': r => r.fulfill({ status: 504, contentType: 'text/plain', body: 'upstream timeout' }) });
  await q.waitForFunction(() => document.querySelector('[data-cmd-message]').textContent.trim().length > 0);
  const m2 = await q.textContent('[data-cmd-message]');
  assert.doesNotMatch(m2, /Unexpected token|JSON/); assert.match(m2, /Unable to load ticket/);
});

test('paiement et billet : le nom de la soirée sur chaque billet est visible (largeur non nulle)', async () => {
  const billet = { eventName: 'Elite Pass', tierName: 'Release 1', holderName: 'Ama M', qrCode: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', qrImageUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', code: 'MK-1', status: 'valid' };
  const p = await ouvrir('/checkout-success?session_id=cs_test_2', { '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ order: { quantity: 1 }, tickets: [billet] }) }) });
  await p.waitForSelector('[data-cmd-billets] .cmd-b h2', { state: 'attached' });
  await p.click('[data-cmd-qr]');
  const q = await ouvrir('/ticket?ticket=MK-1', { '**/.netlify/functions/public-ticket*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ticket: billet }) }) });
  await q.waitForSelector('[data-cmd-billets] .cmd-b h2', { state: 'attached' });
  for (const page of [p, q]) {
    const w = await page.evaluate(() => document.querySelector('.cmd-b h2').getBoundingClientRect().width);
    assert.ok(w > 60, `titre du billet large de ${w} px`);
  }
});
