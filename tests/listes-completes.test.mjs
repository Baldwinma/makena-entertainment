// Longues listes : Supabase rend 1000 lignes au plus par lecture. Aucun total, aucune liste de porte, aucun code promo ne doit s'arrêter là.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { listTicketDefinitions } = require('../netlify/functions/lib/ticket-catalog.js');
const suite = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const vrai = globalThis.fetch;
beforeEach(() => { process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; globalThis.fetch = async () => new Response('[]'); });
afterEach(() => { globalThis.fetch = vrai; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; });

async function lire(fonction, tables, o = {}) {
  utiliserBase(fausseBase({ app_settings: [], ...tables }, { plafond: 1000, ...o }));
  const err = console.error; console.error = () => {};
  try {
    const r = await require(`../netlify/functions/${fonction}.js`).handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: {} });
    return { code: r.statusCode, d: JSON.parse(r.body) };
  } finally { console.error = err; }
}
const SEJOUR = { booking_ref: 'AS2027-1', price_per_person: 100000, guest_count: 2, deposit_total: 50000, balance_total: 150000, payment_type: 'deposit', payment_status: 'paid', balance_payment_status: 'pending' };

test('ventes Afriskii : séjours comptés à la somme vraiment reçue (acompte, solde, totalité, rendu)', async () => {
  const { d } = await lire('admin-afriskii-orders', { event_orders: [], event_tickets: [], trip_bookings: [
    { ...SEJOUR, id: 'a' }, /* acompte seul : 500 */
    { ...SEJOUR, id: 'b', balance_paid_total: 150000, balance_payment_status: 'paid' }, /* acompte + solde : 2000 */
    { ...SEJOUR, id: 'c', payment_type: 'full' }, /* totalité : 2000 */
    { ...SEJOUR, id: 'd', payment_type: 'full' }, /* totalité, 300 rendus : 1700 */
    { ...SEJOUR, id: 'e', payment_status: 'pending' }, /* jamais payé */
  ], app_settings: [{ key: 'site:sejour-rendu:d', value: JSON.stringify({ pi_1: 30000 }) }] });
  assert.equal(d.summary.snowEscapeRevenueUsd, '6200.00');
  assert.equal(d.summary.combinedRevenueUsd, '6200.00');
  assert.equal(d.summary.snowEscapeBookings, 4, 'une réservation jamais payée n’est pas une vente');
});

test('ventes Afriskii : 1200 commandes et 1100 billets, tous comptés', async () => {
  const nom = 'Afriskii x Makena — Ski Pass';
  const { d } = await lire('admin-afriskii-orders', { event_orders: suite(1200, i => ({ id: 'o' + i, event_name: nom, payment_status: 'paid', quantity: 1, amount_total: 1000 })),
    event_tickets: suite(1100, i => ({ ticket_code: 'T' + i, event_name: nom })), trip_bookings: [] });
  assert.deepEqual([d.summary.totalEventOrders, d.summary.totalEventRevenueUsd, d.tickets.length], [1200, '12000.00', 1100]);
});

test('ventes Afriskii : séjours illisibles, une erreur et jamais un total incomplet', async () => {
  const { code } = await lire('admin-afriskii-orders', { event_orders: [], event_tickets: [] }, { erreurs: { 'trip_bookings:select': { message: 'panne' } } });
  assert.equal(code, 500);
});

test('réservations de séjours : 1100 réservations, chacune avec ses voyageurs', async () => {
  const { d } = await lire('admin-trip-bookings', { trip_bookings: suite(1100, i => ({ id: 'b' + i, trip_id: 'X' })),
    trip_booking_guests: suite(2200, i => ({ booking_id: 'b' + (i >> 1), guest_number: 1 + (i & 1), first_name: 'P' + i })) });
  assert.equal(d.bookings.length, 1100);
  assert.ok(d.bookings.every(b => b.guests.length === 2));
  assert.deepEqual(d.bookings[1099].guests.map(g => g.guest_number), [1, 2]);
});

test('réservations de séjours : voyageurs illisibles, une erreur à réessayer et jamais une liste sans voyageurs', async () => {
  const { code } = await lire('admin-trip-bookings', { trip_bookings: [{ id: 'b1', trip_id: 'X' }] }, { erreurs: { 'trip_booking_guests:select': { message: 'panne' } } });
  assert.equal(code, 500);
});

test('liste de la porte : 1500 invités importés d’Eventbrite, tous là', async () => {
  const s = listTicketDefinitions().find(t => t.id === 'dc_all_white_boat_party');
  const ligne = i => ({ holder_name: 'I' + i, holder_email: `i${i}@x.co`, event_name: s.name, event_id: s.id, quantity: 1, order_date: '2026-01-01' });
  const { d } = await lire('admin-events', { event_tickets: [], eventbrite_imports: suite(1500, ligne) });
  assert.equal(d.events.find(e => e.id === s.id).eventbriteTickets, 1500);
});

test('code promo limité à 1100 usages : épuisé au 1100e, même au-delà de 1000', async () => {
  const { retenir, PREFIXE_USAGE } = require('../netlify/functions/lib/codes-promo.js');
  const b = fausseBase({ app_settings: suite(1100, i => ({ key: `${PREFIXE_USAGE}ETE:cs_${i}`, value: '{}' })) }, { reel: true, plafond: 1000 });
  assert.equal(await retenir(b, { code: 'ETE', max: 1100, session: 'cs_neuf', expire: Date.now() + 6e5 }, async () => true), false);
});

test('surveillance : gros jour, les numéros de paiement sont cherchés par petits lots', async () => {
  const { surveiller } = require('../netlify/functions/surveillance.js');
  const T0 = new Date('2027-02-10T12:00:00Z'), numero = i => 'cs_live_' + String(i).padStart(58, 'a');
  const b = fausseBase({ app_settings: [], trip_bookings: [], event_orders: suite(450, i => ({ id: i, stripe_session_id: numero(i), purchased_at: T0.toISOString(), ticket_email_sent_at: T0.toISOString() })) }, { reel: true });
  const tailles = [], envois = [], from = b.from;
  b.from = nom => { const c = from(nom), dans = c.in; c.in = (k, v) => { if (k === 'stripe_session_id') tailles.push(v.length); return dans.call(c, k, v); }; return c; };
  await surveiller(b, { env: { SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', STRIPE_SECRET_KEY: 'sk' }, maintenant: T0, charger: async () => true, pause: async () => {}, chemins: async () => ['/'],
    lirePage: async () => ({ status: 200, html: '<!doctype html><html><main></main></html>' }), envoyer: async m => { envois.push(m); },
    sessions: async () => suite(450, i => ({ id: numero(i), created: +T0 / 1000 - 5400, payment_status: 'paid', status: 'complete', return_url: 'https://makenaevents.com/ok', metadata: {} })) });
  assert.equal(envois.length, 0);
  assert.equal(tailles.reduce((a, n) => a + n, 0), 450);
  assert.ok(Math.max(...tailles) <= 100, tailles.join(','));
});

test('liste d’attente longue : arrêt propre quand le temps manque, la suite part au passage suivant, personne deux fois', async () => {
  const { traiterAttente } = require('../netlify/functions/attente-alerte.js');
  const b = fausseBase({ app_settings: suite(5, i => ({ key: `site:liste:attente:pt27_welcome_party:${i}`, value: JSON.stringify({ email: `p${i}@x.co` }) })) }, { reel: true });
  const recus = [], d = { envoyer: async m => { recus.push(m.to); await new Promise(r => setTimeout(r, 20)); }, dispo: async () => ({ soldOut: false, activeTier: { id: 'r1' } }),
    liens: async () => new Map(), noms: async () => new Map(), fiches: async () => [], charger: async () => true, maintenant: new Date('2027-01-02T12:00:00Z') };
  const un = await traiterAttente(b, { ...d, budget: 30 });
  assert.ok(un.envoyes >= 1 && un.envoyes < 5, JSON.stringify(un));
  assert.equal(un.reste, 5 - un.envoyes);
  await traiterAttente(b, d);
  assert.deepEqual([...recus].sort(), suite(5, i => `p${i}@x.co`));
});
