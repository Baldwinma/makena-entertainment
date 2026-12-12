// Tableau des ventes du partenaire Afriskii : code d'accès, données de la fonction existante, affichage sûr, export CSV.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

const DONNEES = {
  generatedAt: '2027-01-10T12:00:00Z',
  summary: { totalEventOrders: 2, totalTicketsSold: 3, totalEventRevenueUsd: '150.00', snowEscapeBookings: 1, snowEscapeRevenueUsd: '200.00', combinedRevenueUsd: '350.00' },
  byTicketType: [{ eventName: 'Ski Pass', orderCount: 2, ticketCount: 3, revenueCents: 15000 }],
  eventOrders: [
    { purchased_at: '2027-01-02T10:00:00Z', customer_name: '<img src=x onerror="window.pirate=1">', customer_email: 'a@b.c', event_name: 'Afriskii x Makena — Ski Pass', quantity: 2, amount_total: 10000, payment_status: 'paid' },
    { purchased_at: '2027-01-03T10:00:00Z', customer_name: '=HYPERLINK("x")', customer_email: 'd@e.f', event_name: 'Afriskii x Makena — Ski Pass', quantity: 1, amount_total: 5000, payment_status: 'paid' },
  ],
  snowEscapeBookings: [{ booking_ref: 'SE-1', primary_first_name: 'Ama', primary_last_name: 'K', primary_email: 'ama@x.y', room_type: 'king', guest_count: 2, deposit_total: 20000, balance_total: 30000, payment_status: 'paid' }],
};

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

async function ouvrir(largeur = 1280) {
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 900 }, acceptDownloads: true }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  p.envois = [];
  await p.route('**/.netlify/functions/admin-afriskii-orders*', r => {
    p.envois.push({ url: r.request().url(), code: r.request().headers()['x-partner-token'] });
    if (r.request().headers()['x-partner-token'] !== 'bon-code') return r.fulfill({ status: 401, body: '{}' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(DONNEES) });
  });
  return p;
}

test('partenaire : mauvais code → message ; bon code envoyé en en-tête (jamais dans l’URL) → tableau', async () => {
  const p = await ouvrir();
  await p.goto(srv.url + '/afriskii-partner');
  assert.match(await p.getAttribute('meta[name="robots"]', 'content'), /noindex/);
  await p.fill('#pa-code', 'faux'); await p.click('[data-pa-entrer]');
  await p.waitForSelector('#pa-code-err:not(:empty)');
  await p.fill('#pa-code', 'bon-code'); await p.press('#pa-code', 'Enter');
  await p.waitForSelector('[data-pa-commandes] tbody tr');
  assert.ok(p.envois.every(e => !e.url.includes('token=') && !e.url.includes('bon-code')));
  assert.match(await p.textContent('[data-pa-stats]'), /150\.00/);
  assert.equal(await p.locator('[data-pa-commandes] tbody tr').count(), 2);
  assert.match(await p.textContent('[data-pa-sejours]'), /SE-1/);
  assert.equal(await p.evaluate(() => window.pirate), undefined, 'nom de client affiché en texte');
  assert.match(await p.textContent('[data-pa-commandes]'), /<img src=x/);
  assert.deepEqual(p.errs, []);
});

test('partenaire : lien ?t= accepté puis retiré de la barre d’adresse ; export CSV protégé des formules', async () => {
  const p = await ouvrir(375);
  await p.goto(srv.url + '/afriskii-partner?t=bon-code');
  await p.waitForSelector('[data-pa-commandes] tbody tr');
  assert.ok(!p.url().includes('bon-code'));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-pa-csv]')]);
  const csv = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8');
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.deepEqual(p.errs, []);
});
