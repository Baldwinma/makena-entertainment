// Serveur : billet remboursé jamais montré valable sur la page de confirmation ; billet fermé signalé au panier ;
// cadeau d'invitation dont l'e-mail a échoué : renvoyé au passage suivant ; bilan des liens complet au-delà de 1000 lignes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
const SESSION = { id: 'cs_r', created: 1780000000, payment_status: 'paid', amount_total: 4000, currency: 'usd', metadata: { ticketId: 'dc_welcome_party', tierId: 'tier_1', quantity: '2' },
  customer_details: { email: 'a@x.io', name: 'Ana' }, line_items: { data: [{ quantity: 2, description: 'Welcome', amount_total: 4000, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } }] } };
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { retrieve: async () => SESSION } } }; });
const silence = async f => { const e = console.error, v = globalThis.fetch; console.error = () => {}; globalThis.fetch = async () => new Response('{}', { status: 500 }); try { return await f(); } finally { console.error = e; globalThis.fetch = v; } };
const billet = (n, status) => ({ id: n, order_id: 'o1', ticket_code: 'MKN-R' + n, ticket_id: 'dc_welcome_party', event_name: 'W', holder_name: 'Ana', holder_email: 'a@x.io', status, checked_in: false });
const lire = async statuts => { utiliserBase(fausseBase({ event_orders: [{ id: 'o1', stripe_session_id: 'cs_r', customer_email: 'a@x.io', ticket_email_sent_at: '2026-01-01' }], event_tickets: statuts.map((s, i) => billet(i + 1, s)), event_ticket_reservations: [], app_settings: [] }, { reel: true }));
  const r = await silence(() => require('../netlify/functions/get-checkout-session.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { session_id: 'cs_r' } }));
  assert.equal(r.statusCode, 200, r.body); return JSON.parse(r.body); };

test('confirmation : un billet remboursé sur deux n’a plus de QR ; tout remboursé : la commande le dit', async () => {
  const un = await lire(['refunded', 'valid']);
  assert.deepEqual(un.tickets.map(t => t.code), ['MKN-R2']); assert.equal(un.order.quantity, 1); assert.ok(!un.order.rembourse);
  const tout = await lire(['refunded', 'refunded']);
  assert.deepEqual(tout.tickets, []); assert.equal(tout.order.rembourse, true);
});

test('disponibilité : un billet dont la page est fermée porte « ferme »', async () => {
  const cat = require('../netlify/functions/lib/ticket-catalog.js');
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] }));
  cat.setVentePages([{ statut: 'en_vente', archive: true, billets: [{ id: 'pt27_welcome_party' }] }]);
  try {
    const r = await silence(() => require('../netlify/functions/ticket-availability.js').handler({ httpMethod: 'GET', headers: {} }));
    const evs = JSON.parse(r.body).events;
    assert.equal(evs.find(e => e.ticketId === 'pt27_welcome_party').ferme, true);
    assert.equal(evs.find(e => e.ticketId === 'pt27_closing_night').ferme, undefined);
  } finally { cat.setVentePages(null); }
});

test('cadeau gagné, e-mail refusé : renvoyé à la vente suivante, puis plus jamais', async () => {
  const inv = require('../netlify/functions/lib/invitations.js');
  const code = inv.codeDe('lea@x.io'), t = { app_settings: [{ key: inv.CLE, value: '{"actif":true,"seuil":2,"progres":false}' }, { key: inv.PREFIXE + code, value: '{"email":"lea@x.io","nom":"Lea"}' }] };
  const base = fausseBase(t, { reel: true }), vente = (id, envoyer) => silence(() => inv.apresPaiement(base, { id, metadata: { invit: code }, customer_details: { email: id + '@x.io' } }, id === 'cs1' ? 2 : 1, { envoyer, base: 'https://x.co' }));
  const partis = [], ok = async m => { partis.push(m.to + ' ' + m.cle); };
  await vente('cs1', async () => { throw new Error('panne'); });
  await vente('cs2', ok);
  assert.deepEqual(partis, ['lea@x.io invit-cadeau-' + inv.cadeauDe(code, 1)]);
  await vente('cs2', ok);
  assert.equal(partis.length, 1);
});

test('bilan des liens : toutes les ventes comptées au-delà de 1000 lignes', async () => {
  const inv = require('../netlify/functions/lib/invitations.js');
  const app_settings = Array.from({ length: 1200 }, (_, i) => ({ key: `${inv.PREFIXE_VENTE}abcd2345:cs_${i}`, value: '{"n":1}' }));
  const [f] = await inv.bilan(fausseBase({ app_settings }, { plafond: 1000 }));
  assert.equal(f.ventes, 1200);
});
