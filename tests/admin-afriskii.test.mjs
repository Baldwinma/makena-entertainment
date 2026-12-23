// Ventes Afriskii dans l'Admin (Ventes › Voyages) : la page publique /afriskii-partner n'existe plus.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, RACINE } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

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

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = corps => ({ contentType: 'application/json', body: JSON.stringify(corps) });

async function ouvrir(largeur = 1280) {
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { largeur, contexte: { acceptDownloads: true }, routes: {
    '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json({ bookings: [] })),
    '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json({ bookings: [] })),
    '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json({ contacts: [] })),
    '**/.netlify/functions/admin-afriskii-orders*': r => { envois.push(r.request().headers()); r.fulfill(json(DONNEES)); },
  } });
  p.envois = envois;
  await p.goto(srv.url + '/admin#/voyages');
  return p;
}

test('Admin › Ventes › Voyages : ventes Afriskii avec la session admin, texte sûr, export CSV', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-pa-commandes] tbody tr');
  assert.ok(p.envois.length >= 1);
  assert.ok(p.envois.every(h => !h['x-partner-token'] && /^Bearer /.test(h.authorization || '')), 'session admin, aucun code partenaire');
  assert.match(await p.textContent('[data-pa-stats]'), /150\.00/);
  assert.equal(await p.locator('[data-pa-commandes] tbody tr').count(), 2);
  assert.match(await p.textContent('[data-pa-sejours]'), /SE-1/);
  assert.equal(await p.evaluate(() => window.pirate), undefined);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-pa-csv]')]);
  const csv = readFileSync(await dl.path(), 'utf8');
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.deepEqual(p.errs, []);
});

test('Afriskii au téléphone : pas de débordement de page', async () => {
  const p = await ouvrir(375);
  await p.waitForSelector('[data-pa-commandes] tbody tr');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
});

test('la page publique /afriskii-partner est retirée et redirige vers l’Admin', () => {
  assert.equal(existsSync(join(RACINE, 'afriskii-partner.html')), false);
  const regles = readFileSync(join(RACINE, '_redirects'), 'utf8').split('\n').map(l => l.trim().split(/\s+/));
  for (const c of ['/afriskii-partner', '/afriskii-partner.html']) {
    const r = regles.find(([de]) => de === c);
    assert.ok(r, c);
    assert.equal(r[1], '/admin/');
  }
});
