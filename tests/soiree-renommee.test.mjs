// Soirée renommée dans l'Admin après des ventes : les billets vendus sous l'ancien nom comptent toujours
// (stock, e-mail aux acheteurs, liste des remboursements). Listes d'e-mails : jamais coupées à 1000 personnes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
fauxModule('stripe', function Stripe() { return { paymentIntents: { retrieve: async () => ({ latest_charge: { amount_refunded: 0 } }) } }; });
const cat = require('../netlify/functions/lib/ticket-catalog.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const ID = 'pt27_welcome_party', def = cat.getTicketDefinition(ID), ANCIEN = 'Ancien nom';
const vendu = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ status: 'valid', ticket_id: ID, event_name: ANCIEN, event_date: def.date, ticket_tier_id: 'tier_1', ticket_code: 'A' + i, holder_email: `a${i}@x.io`, ...o }));

test('stock : ventes sous l’ancien nom comptées, billet par billet et en groupe', async () => {
  const t = () => ({ event_tickets: [...vendu(7), ...vendu(2, { event_name: def.name })], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] });
  const vu = a => a.tiers.find(x => x.id === 'tier_1').sold;
  assert.equal(vu(await dispo.getAvailabilityForTicket(fausseBase(t()), ID)), 9);
  assert.equal(vu((await dispo.listAvailability(fausseBase(t()))).find(a => a && a.ticketId === ID)), 9);
});

const deps = base => { const partis = []; return { partis, env: { RESEND_API_KEY: 'k', TICKET_FROM_EMAIL: 'f@x.io', UNSUBSCRIBE_SECRET: 'u'.repeat(32) }, charger: async () => {}, requireRole: async () => ({}), getSupabase: () => base,
  envoyer: async m => { partis.push(...m.map(x => x.to)); return m.map(x => ({ email: x.to, ok: true })); }, lireDesinscrits: async () => new Set(), lireSejours: async () => new Map(), lirePages: async () => [] }; };

test('e-mail aux acheteurs : ceux d’avant le changement de nom le reçoivent aussi, une seule fois', async () => {
  const d = deps(fausseBase({ event_tickets: [...vendu(2), ...vendu(1, { event_name: def.name, ticket_code: 'B', holder_email: 'A0@x.io ' })], eventbrite_imports: [] }));
  const r = await require('../netlify/functions/admin-event-blast.js').traiter({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ eventId: ID, subject: 's', body: 'b' }) }, d);
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(d.partis.map(x => x.trim().toLowerCase()).sort(), ['a0@x.io', 'a1@x.io']);
});

test('annonce d’un séjour : toute la liste, au-delà de 1000 ; une fiche sans e-mail ne bloque rien', async () => {
  const trip_interests = [{ id: 'x', email: null, submitted_at: '2026-01-01' }, ...Array.from({ length: 1200 }, (_, i) => ({ id: 'i' + i, email: `p${i}@x.io`, submitted_at: '2026-01-01' }))];
  const d = deps(fausseBase({ trip_interests, app_settings: [] }, { plafond: 1000 })), h = require('../netlify/functions/admin-trip-blast.js').traiter;
  require('../netlify/functions/lib/emails-site.js').appliquerEmails({ annonce: { sujet: 'Custom subject' } });
  const g = await h({ httpMethod: 'GET', headers: {} }, d);
  assert.equal(JSON.parse(g.body).contacts.length, 1201);
  const r = await h({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ emails: ['p1150@x.io', 'P1150@x.io'] }) }, d);
  assert.equal(r.statusCode, 200, r.body); assert.deepEqual(d.partis, ['p1150@x.io']);
});

test('remboursements : commande simple et panier passés sous l’ancien nom présents, pass jamais rendu en entier', async () => {
  const o = (id, event_name, amount_total) => ({ id, event_name, amount_total, quantity: 1, payment_status: 'paid', currency: 'eur', stripe_payment_intent_id: 'pi_' + id, purchased_at: '2026-12-01' });
  const b = (order_id, x = {}) => ({ order_id, ticket_code: 'T' + order_id, ticket_id: ID, event_name: ANCIEN, event_date: def.date, ticket_tier_name: 'R', ticket_tier_amount: 1500, status: 'valid', ...x });
  const autre = { id: 'pt27_closing_night', name: cat.getTicketDefinition('pt27_closing_night').name };
  utiliserBase(fausseBase({ app_settings: [], event_orders: [o('1', ANCIEN, 1600), o('2', `${ANCIEN}, ${autre.name}`, 3000), o('3', 'Pass inconnu', 9000)],
    event_tickets: [b('1'), b('2'), b('2', { ticket_code: 'U', ticket_id: autre.id, event_name: autre.name }), b('3', { ticket_tier_amount: 9000 })] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  let r;
  try { r = await require('../netlify/functions/admin-event-orders.js').handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken({ username: 'a', role: 'proprietaire' }) }, queryStringParameters: { eventId: ID } }); }
  finally { globalThis.fetch = vrai; }
  assert.equal(r.statusCode, 200, r.body);
  const j = JSON.parse(r.body);
  assert.deepEqual(j.fullRefundOrders.map(x => [x.id, x.refundAmount]), [['1', 1600]]);
  assert.deepEqual(j.partialRefundOrders.map(x => [x.id, x.refundAmount]), [['2', 1500]]);
});
