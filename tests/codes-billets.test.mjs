// AU8b : codes de billets impossibles à deviner (HMAC secret), stables pour une commande
// (webhook et page de succès écrivent les mêmes billets), et anciens codes MKN-<8>-NN toujours reconnus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const require = createRequire(import.meta.url);
const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_cle', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const muet = async f => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const session = id => ({ id, created: 1760000000, amount_total: 5000, currency: 'usd', payment_status: 'paid', customer_details: { name: 'Ama', email: 'ama@example.com' }, metadata: {} });
const lignes = [{ description: 'Billet', quantity: 2, amount_subtotal: 5000, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } }];

test('code : ne se déduit pas de l’identifiant de session Stripe', () => {
  env();
  const { buildTicketCode } = require('../netlify/functions/lib/process-checkout-session.js');
  const id = 'cs_test_ABCDEFGH12345678';
  const c = buildTicketCode(id, 0);
  assert.match(c, /^MKN-[2-9A-HJKMNP-TV-Z]{10}-01$/, c);
  assert.ok(!c.includes('12345678'), 'les 8 derniers caractères de la session ne sont plus dans le code');
  assert.equal(buildTicketCode(id, 0), c, 'stable');
  assert.notEqual(buildTicketCode(id, 1).slice(4, 14), c.slice(4, 14), 'chaque billet a son propre corps');
  assert.notEqual(buildTicketCode('cs_test_ABCDEFGH12345679', 0), c);
});

test('code : dépend du secret serveur', () => {
  const { buildTicketCode } = require('../netlify/functions/lib/process-checkout-session.js');
  process.env.TICKET_CODE_SECRET = 'autre-secret';
  const a = buildTicketCode('cs_x', 0);
  delete process.env.TICKET_CODE_SECRET;
  assert.notEqual(a, buildTicketCode('cs_x', 0));
});

test('commande déjà enregistrée avec l’ancien format : les mêmes billets sont gardés, pas de doublon', async () => {
  env();
  const { legacyTicketCode, saveTicketsToSupabase } = require('../netlify/functions/lib/process-checkout-session.js');
  const s = session('cs_test_ANCIENNE00000001');
  const anciens = [0, 1].map(i => ({ ticket_code: legacyTicketCode(s.id, i), status: 'valid' }));
  const base = fausseBase({ event_orders: [], event_tickets: anciens.map(t => ({ ...t })), event_ticket_reservations: [] }, { reel: true }); utiliserBase(base);
  const r = await muet(() => saveTicketsToSupabase(s, lignes));
  assert.equal(base.tables.event_tickets.length, 2, 'toujours 2 billets');
  assert.deepEqual(base.tables.event_tickets.map(t => t.ticket_code).sort(), anciens.map(t => t.ticket_code).sort());
  assert.deepEqual(r.tickets.map(t => t.ticket_code).sort(), anciens.map(t => t.ticket_code).sort());
});

test('nouvelle commande, enregistrée deux fois (webhook puis page de succès) : 2 billets, nouveaux codes', async () => {
  env();
  const { buildTicketCode, saveTicketsToSupabase } = require('../netlify/functions/lib/process-checkout-session.js');
  const s = session('cs_test_NOUVELLE00000001');
  const base = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [] }, { reel: true }); utiliserBase(base);
  await muet(() => saveTicketsToSupabase(s, lignes));
  await muet(() => saveTicketsToSupabase(s, lignes));
  assert.deepEqual(base.tables.event_tickets.map(t => t.ticket_code).sort(), [buildTicketCode(s.id, 0), buildTicketCode(s.id, 1)].sort());
});
