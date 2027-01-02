// Paiement : un même billet réparti sur plusieurs lignes du panier ne dépasse pas les places restantes,
// et la session Stripe expire avec la réservation des places (plus de paiement après libération des places).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], expirees = [];
let pendant = null;
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { create: async s => { sessions.push(s); if (pendant) pendant(); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => { expirees.push(id); return { id, status: 'expired' }; } } } }; });
const require = createRequire(import.meta.url);

async function payer(items, vendus = 0, { erreurs = {}, concurrent = null, extra = {}, entetes = {} } = {}) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; expirees.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') }); // avant les soirées : billets en vente
  const base = fausseBase({ event_tickets: Array.from({ length: vendus }, () => ({ event_name: 'AfroPlusFest DC - 5-Event Pass', status: 'valid', ticket_tier_id: 'tier_1' })), event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] }, { erreurs }); utiliserBase(base);
  pendant = concurrent ? () => base.tables.event_ticket_reservations.push(concurrent) : null;
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try { return { r: await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: entetes, body: JSON.stringify({ items, ...extra }) }), base }; }
  finally { pendant = null; globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}

test('même billet sur deux lignes (3+3) quand il reste 5 places : refusé, aucune session ni réservation', async () => {
  const l = { ticketId: 'dc_five_event_pass', quantity: 3 };
  const { r, base } = await payer([l, l], 15);
  assert.equal(r.statusCode, 409, r.body);
  assert.equal(sessions.length, 0);
  assert.equal(base.tables.event_ticket_reservations.length, 0);
});

test('session Stripe : expire avec la réservation des places', async () => {
  const avant = Date.parse('2026-06-01T12:00:00Z');
  const { r, base } = await payer([{ ticketId: 'dc_five_event_pass', quantity: 2 }]);
  assert.equal(r.statusCode, 200, r.body);
  const fin = sessions[0].expires_at * 1000;
  assert.ok(fin - avant >= 30 * 60 * 1000 && fin - avant <= 32 * 60 * 1000, 'entre 30 et 32 minutes (minimum Stripe : 30)');
  assert.equal(Date.parse(base.tables.event_ticket_reservations[0].expires_at), fin);
});

test('panier en euros (pass Portimão 2027) : frais de carte dans la même devise que les billets', async () => {
  const { r } = await payer([{ ticketId: 'pt27_pass_5', quantity: 1 }], 0, { extra: { packageEvents: { pt27_pass_5: require('../netlify/functions/lib/ticket-catalog.js').choixDuPass('pt27_pass_5').soirees.slice(0, 5) } } });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual([...new Set(sessions[0].line_items.map(l => l.price_data.currency))], ['eur']);
  assert.equal(sessions[0].line_items[0].price_data.unit_amount, 5900, 'Community Release du Main Character Pass');
});

test('réservation impossible à écrire : la session Stripe est expirée, elle ne reste pas payable', async () => {
  const { r } = await payer([{ ticketId: 'dc_five_event_pass', quantity: 2 }], 0, { erreurs: { 'event_ticket_reservations:insert': { message: 'panne' } } });
  assert.equal(r.statusCode, 500, r.body);
  assert.deepEqual(expirees, ['cs_1']);
});

test('deux acheteurs en même temps pour les dernières places : pas de survente, session expirée et places rendues', async () => {
  const autre = { stripe_session_id: 'cs_autre', ticket_id: 'dc_five_event_pass', tier_id: 'tier_1', quantity: 3, status: 'pending', expires_at: '2026-06-01T12:30:00.000Z' };
  const { r, base } = await payer([{ ticketId: 'dc_five_event_pass', quantity: 3 }], 15, { concurrent: autre });
  assert.equal(r.statusCode, 409, r.body);
  assert.deepEqual(expirees, ['cs_1']);
  const mienne = base.tables.event_ticket_reservations.find(x => x.stripe_session_id === 'cs_1');
  assert.ok(Date.parse(mienne.expires_at) <= Date.parse('2026-06-01T12:00:00Z'), 'la réservation refusée ne bloque plus de places');
});

test('source de la pub envoyée par le site : nettoyée et posée sur la session Stripe', async () => {
  const { r } = await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }], 0, { extra: { source: { source: 'Insta<gram>', medium: 'paid', campagne: 'W 26' } } });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual([sessions[0].metadata.src, sessions[0].metadata.src_medium, sessions[0].metadata.src_campagne], ['instagram', 'paid', 'w-26']);
  const sans = await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }], 0, { extra: { source: 'nope' } });
  assert.equal(sans.r.statusCode, 200);
  assert.equal(sessions[0].metadata.src, undefined);
});

test('pixel Meta accepté : accord, cookies du pixel, IP et navigateur posés sur la session (API Conversions) ; sans accord, rien', async () => {
  await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }], 0, { extra: { meta: { accord: true, fbp: 'fb.1.1700000000000.42', page: 'https://makenaevents.com/portimao' } }, entetes: { 'x-nf-client-connection-ip': '203.0.113.9', 'user-agent': 'Test UA' } });
  const m = sessions[0].metadata;
  assert.deepEqual([m.mk_meta, m.mk_fbp, m.mk_ip, m.mk_ua, m.mk_url], ['1', 'fb.1.1700000000000.42', '203.0.113.9', 'Test UA', 'https://makenaevents.com/portimao']);
  await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }], 0, { extra: { meta: { accord: 'oui', fbp: 'fb.1.1700000000000.42' } }, entetes: { 'user-agent': 'Test UA' } });
  assert.equal(Object.keys(sessions[0].metadata).some(k => k.startsWith('mk_')), false);
});
