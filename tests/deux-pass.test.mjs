// Une commande avec deux pass (mêmes noms de release, prix différents) : chaque billet est rendu à son pass.
// Rembourser l'un n'annule jamais l'autre, et sa place retourne en vente. Paiement rouvert : les places de l'ancien sont rendues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test', SITE_URL: 'https://makenaevents.com' });
const sessions = new Map(); let n = 0;
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: {
    create: async s => { const id = 'cs_' + ++n; sessions.set(id, { id, status: 'open', ...s }); return { id, client_secret: id + '_secret_x' }; },
    retrieve: async id => { const s = sessions.get(id); if (!s) throw new Error('No such session'); return s; },
    expire: async id => { const s = sessions.get(id); if (!s || s.status !== 'open') throw new Error('not open'); s.status = 'expired'; return s; } } },
    coupons: { create: async () => ({ id: 'co' }) }, promotionCodes: { list: async () => ({ data: [] }) },
    paymentIntents: { retrieve: async id => ({ id, latest_charge: { amount_refunded: 0 } }) } };
});
fauxModule('qrcode', {});
globalThis.fetch = async () => new Response('[]');
const cat = require('../netlify/functions/lib/ticket-catalog.js');
const { decouper } = require('../netlify/functions/lib/commande-multiple.js');
const { annulerBilletsRembourses } = require('../netlify/functions/lib/remboursement.js');
const { getAvailabilityForTicket } = require('../netlify/functions/lib/tier-availability.js');
const pcs = require('../netlify/functions/lib/process-checkout-session.js');
const muet = async f => { const e = console.error, l = console.log; console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };

const CHOIX = { pt27_pass_3: ['pt27_welcome_party', 'pt27_red_flag_party', 'pt27_closing_night'] };
const palier1 = id => cat.getTicketTiers(cat.getTicketDefinition(id))[0];
/* achat payé de plusieurs billets, émis par le vrai code */
async function acheter(ids) {
  const choix = Object.fromEntries(ids.filter(id => cat.choixDuPass(id)).map(id => [id, cat.choixDuPass(id).soirees.slice(0, cat.choixDuPass(id).nombre)]));
  const base = fausseBase({ event_orders: [], event_tickets: [], app_settings: [], ticket_config_overrides: [],
    event_ticket_reservations: ids.map((t, i) => ({ id: i + 1, stripe_session_id: 'cs_b', ticket_id: t, tier_id: palier1(t).id, quantity: 1, status: 'pending', expires_at: '2999-01-01' })) }, { reel: true });
  utiliserBase(base);
  const total = ids.reduce((s, t) => s + palier1(t).amount, 0);
  const lignes = ids.map(t => { const p = palier1(t); return { description: cat.getTicketDefinition(t).name, quantity: 1, amount_subtotal: p.amount, price: { product: { metadata: { ticket_id: t, tier_id: p.id, tier_name: p.name, tier_amount: String(p.amount) } } } }; });
  await muet(() => pcs.saveTicketsToSupabase({ id: 'cs_b', payment_intent: 'pi_b', created: 1, amount_total: total, currency: 'eur', payment_status: 'paid', customer_details: { name: 'Ada', email: 'ada@x.co' },
    metadata: Object.fromEntries(Object.entries(choix).map(([id, l]) => ['pkg_events_' + id, JSON.stringify(l)])) }, lignes));
  for (const r of base.tables.event_ticket_reservations) r.status = 'paid';
  return { base, total };
}
const valides = b => b.tables.event_tickets.filter(t => t.status === 'valid');

for (const [a, autre] of [['pt27_pass_all', 'pt27_pass_3'], ['pt27_pass_5', 'pt27_pass_3'], ['pt27_pass_all', 'pt27_pass_5']]) {
  test(`${a} + ${autre} : chaque billet revient à son pass, même après un changement de prix`, async () => {
    const { base, total } = await acheter([a, autre]);
    const nb = id => base.tables.event_tickets.filter(t => ({ pt27_pass_all: /-V\d+$/, pt27_pass_5: /-E\d+$/, pt27_pass_3: /-X\d+$/ })[id].test(t.ticket_code)).length;
    assert.ok(nb(a) && nb(autre));
    for (const definitions of [cat.listTicketDefinitions(), cat.listTicketDefinitions().map(d => ({ ...d, tiers: (d.tiers || []).map(t => ({ ...t, amount: t.amount + 777 })) }))]) {
      const parts = decouper(base.tables.event_orders[0], base.tables.event_tickets, definitions);
      assert.deepEqual(Object.fromEntries(parts.map(p => [p.evenement, [p.billets.length, p.quantite]])), { [a]: [nb(a), 1], [autre]: [nb(autre), 1] });
      assert.equal(parts.reduce((s, p) => s + p.montant, 0), total);
    }
    const annules = await annulerBilletsRembourses(base, { paymentIntentId: 'pi_b', ticketId: a });
    assert.equal(annules, nb(a));
    assert.equal(valides(base).length, nb(autre), 'l’autre pass entre toujours');
  });
}

test('pass remboursé dans un panier mixte : sa place retourne en vente, celle du reste non', async () => {
  const { base } = await acheter(['pt27_pass_all', 'pt27_welcome_party']);
  const reste = async () => (await getAvailabilityForTicket(base, 'pt27_pass_all')).tiers[0].remaining, avant = await reste();
  await annulerBilletsRembourses(base, { paymentIntentId: 'pi_b', ticketId: 'pt27_pass_all' });
  assert.equal(await reste(), avant + 1);
  assert.deepEqual(base.tables.event_ticket_reservations.map(r => [r.ticket_id, r.status]), [['pt27_pass_all', 'refunded'], ['pt27_welcome_party', 'paid']]);
  assert.equal(valides(base).length, 1);
});

test('une seule soirée annulée dans un pass : la place du pass reste prise', async () => {
  const { base } = await acheter(['pt27_pass_3', 'pt27_welcome_party']);
  await annulerBilletsRembourses(base, { paymentIntentId: 'pi_b', ticketId: 'pt27_closing_night' });
  assert.ok(base.tables.event_ticket_reservations.every(r => r.status === 'paid'));
});

/* ---------- paiement rouvert ---------- */
const { handler } = require('../netlify/functions/create-checkout-session.js');
const payer = corps => muet(() => handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items: [{ ticketId: 'dc_welcome_party', quantity: 2 }], ...corps }) }));
const { mock } = await import('node:test');

test('paiement quitté puis rouvert : ses places sont rendues, le prix ne monte pas et la soirée n’est pas « sold out »', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  try {
    const def = cat.getTicketDefinition('dc_welcome_party'), [p1, ...suivants] = cat.getTicketTiers(def);
    const base = fausseBase({ event_tickets: [], event_ticket_reservations: [], app_settings: [], ticket_config_overrides: [{ ticket_id: 'dc_welcome_party', tier_id: p1.id, price_cents: p1.amount, capacity: 2 }] }, { reel: true });
    utiliserBase(base);
    assert.equal((await payer({})).statusCode, 200);
    const ancien = 'cs_' + n, prix = sessions.get(ancien).line_items[0].price_data.unit_amount;
    const r = await payer({ precedente: ancien });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(sessions.get('cs_' + n).line_items[0].price_data.unit_amount, prix, 'même release, même prix');
    assert.equal(sessions.get(ancien).status, 'expired');
    /* déjà payé, groupe, séjour ou inconnu : on n'y touche pas */
    for (const [id, o] of [['cs_paye', { status: 'complete' }], ['cs_grp', { status: 'open', metadata: { groupe_resa: 'grp_x_0' } }], ['cs_sej', { status: 'open', metadata: { booking_type: 'trip' } }]]) {
      sessions.set(id, { id, ...o });
      base.tables.event_ticket_reservations.push({ stripe_session_id: id, ticket_id: 'zz', tier_id: 'z', quantity: 1, status: 'pending', expires_at: '2999-01-01' });
      await payer({ precedente: id, items: [{ ticketId: 'dc_welcome_party', quantity: 1 }] });
      assert.equal(sessions.get(id).status, o.status, id);
      assert.equal(base.tables.event_ticket_reservations.find(x => x.stripe_session_id === id).expires_at, '2999-01-01', id);
    }
    assert.equal((await payer({ precedente: 'cs_inconnu', items: [{ ticketId: 'dc_welcome_party', quantity: 1 }] })).statusCode, 200);
    assert.ok(suivants.length);
  } finally { mock.timers.reset(); }
});

/* ---------- commande en plusieurs fois ---------- */
test('soirée annulée d’un pass payé en plusieurs fois : la part vient du prix entier, pas du premier paiement', async () => {
  const { base } = await acheter(['pt27_pass_5']);
  const o = base.tables.event_orders[0], plein = o.amount_total;
  Object.assign(o, { amount_total: Math.round(plein / 3), purchased_at: '2027-01-01T00:00:00Z', payment_status: 'paid' });
  base.tables.app_settings.push({ key: 'site:fois-suivi:pi_b', value: JSON.stringify({ etat: 'cours', suite: 0, reste: plein - o.amount_total, payes: 1, fois: 3 }) });
  const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
  const lire = require('../netlify/functions/admin-event-orders.js').handler;
  const soiree = base.tables.event_tickets[0].ticket_id;
  const r = JSON.parse((await muet(() => lire({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: soiree } }))).body);
  assert.equal(r.partialRefundOrders.length, 1, JSON.stringify(r));
  assert.ok(Math.abs(r.partialRefundOrders[0].refundAmount - plein / 5) <= 2, 'part du prix entier, au centime près');
  assert.equal(r.partialRefundOrders[0].foisSuite, 0);
  /* part plus grande que le premier paiement : il n'est jamais rendu en entier (tout le pass serait annulé), le reste est dit */
  o.amount_total = Math.round(plein / 10);
  base.tables.app_settings.at(-1).value = JSON.stringify({ etat: 'cours', suite: 0, reste: plein - o.amount_total, payes: 1, fois: 3 });
  const r2 = JSON.parse((await muet(() => lire({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: soiree } }))).body).partialRefundOrders[0];
  assert.equal(r2.refundAmount, o.amount_total - 1);
  assert.ok(Math.abs(r2.foisSuite + r2.refundAmount - plein / 5) <= 10);
  /* une autre soirée du pass déjà rendue sur ce paiement : il n'y reste rien à rendre, toute la part est dite « dans Stripe » */
  const autre = base.tables.event_tickets.find(x => x.ticket_id !== soiree).ticket_id;
  await require('../netlify/functions/lib/journal.js').noterRemboursement(base, { paymentIntentId: o.stripe_payment_intent_id, refundId: 're_1', par: 'lea', montant: o.amount_total - 1, soiree: autre });
  const r3 = JSON.parse((await muet(() => lire({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: soiree } }))).body).partialRefundOrders[0];
  assert.equal(r3.refundAmount, 0); assert.ok(Math.abs(r3.foisSuite - plein / 5) <= 10);
});

test('pass renommé depuis l’achat : toujours reconnu par la lettre de son code', async () => {
  const { base } = await acheter(['pt27_pass_3', 'pt27_welcome_party']);
  const definitions = cat.listTicketDefinitions().map(d => (d.id === 'pt27_pass_3' ? { ...d, name: 'Triple Access' } : d));
  const parts = decouper(base.tables.event_orders[0], base.tables.event_tickets, definitions);
  assert.deepEqual(parts.map(p => [p.evenement, p.billets.length]).sort(), [['pt27_pass_3', 3], ['pt27_welcome_party', 1]]);
});

test('pass au choix payé sans toutes ses soirées : refusé avant Stripe, rien n’est réservé', () => {
  const { choixManquant } = require('../netlify/functions/lib/places-pass.js'), id = 'pt27_pass_3', items = [{ ticketId: id, quantity: 1 }];
  const ss = CHOIX[id];
  assert.deepEqual([undefined, {}, { packageEvents: { [id]: ss.slice(0, 2) } }, { packageEvents: { [id]: [...ss.slice(0, 2), 'inconnue'] } }].map(p => choixManquant(items, p)?.nombre), [3, 3, 3, 3]);
  assert.equal(choixManquant(items, { packageEvents: { [id]: ss } }), null);
  assert.equal(choixManquant(items, { packageEvents: { [id]: [ss[0], ss[0], ss[1]] } }), null, 'venir à deux à la même soirée reste permis');
  assert.equal(choixManquant(items, { packageMeta: { [id]: { group_mode: true, group_event_id: ss[0], group_count: 3 } } }), null);
  assert.equal(choixManquant([{ ticketId: 'pt27_pass_all' }, { ticketId: 'pt27_welcome_party' }], {}), null);
});
