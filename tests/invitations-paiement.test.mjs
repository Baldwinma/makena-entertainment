// Paiement et lien d'invitation : le code de l'ami (?i=) part en métadonnée de la session Stripe ;
// un code cadeau FREE-… offre une soirée (le prix d'une entrée) une seule fois.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], coupons = [];
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => { coupons.push(c); return { id: 'co_' + coupons.length, ...c }; } },
    promotionCodes: { list: async () => ({ data: [] }) },
  };
});
const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const inv = require('../netlify/functions/lib/invitations.js');

async function payer(corps, app_settings = []) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; coupons.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const soiree = [{ ticketId: 'dc_welcome_party', quantity: 2 }];

test('lien d’un ami : son code part en métadonnée « invit » ; code mal formé : ignoré', async () => {
  let r = await payer({ items: soiree, invit: 'abcd2345' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].metadata.invit, 'abcd2345');
  r = await payer({ items: soiree, invit: '<b>x</b>' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].metadata.invit, undefined);
});

test('code cadeau : une entrée offerte (coupon du prix d’une soirée), compté comme code promo', async () => {
  const cadeau = inv.cadeauDe('abcd2345', 1);
  const r = await payer({ items: soiree, referralCode: cadeau.toLowerCase(), codeSaisi: true },
    [{ key: inv.PREFIXE_CADEAU + cadeau, value: JSON.stringify({ parrain: 'abcd2345', email: 'lea@exemple.com', k: 1 }) }]);
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions[0];
  assert.equal(coupons[0].amount_off, s.line_items[0].price_data.unit_amount, 'une entrée, pas les deux');
  assert.equal(s.metadata.promo_code, cadeau);
});

test('code cadeau déjà utilisé : refus lisible', async () => {
  const cadeau = inv.cadeauDe('abcd2345', 1);
  const r = await payer({ items: soiree, referralCode: cadeau, codeSaisi: true }, [
    { key: inv.PREFIXE_CADEAU + cadeau, value: JSON.stringify({ parrain: 'abcd2345', k: 1 }) },
    { key: `site:promo-usage:${cadeau}:cs_old`, value: '{}' }]);
  assert.equal(r.statusCode, 400);
  assert.match(JSON.parse(r.body).error, /used up/i);
});

test('webhook : 2 billets achetés via le lien de Léa → vente de 2 soirées notée ; l’acheteur reçoit son propre lien', async () => {
  fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const lea = inv.codeDe('lea@exemple.com');
  const base = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], app_settings: [
    { key: inv.CLE, value: JSON.stringify({ actif: true, seuil: 4 }) },
    { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }] }, { reel: true });
  utiliserBase(base);
  const { saveTicketsToSupabase } = require('../netlify/functions/lib/process-checkout-session.js');
  const ligne = { description: 'Billet', quantity: 2, amount_subtotal: 5000, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } };
  const s = { id: 'cs_test_ABCDEFGH12345678', created: 1760000000, amount_total: 5000, currency: 'usd', payment_status: 'paid', customer_details: { name: 'Sam', email: 'sam@exemple.com' }, metadata: { invit: lea } };
  const l = console.log; console.log = () => {};
  try { await saveTicketsToSupabase(s, [ligne]); } finally { console.log = l; }
  const vente = base.tables.app_settings.find(x => x.key === `${inv.PREFIXE_VENTE}${lea}:${s.id}`);
  assert.ok(vente, 'vente notée');
  assert.equal(JSON.parse(vente.value).n, 2);
  assert.ok(base.tables.app_settings.some(x => x.key === inv.PREFIXE + inv.codeDe('sam@exemple.com')));
});

test('webhook : base des invitations en panne → billets quand même créés', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const base = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], app_settings: [] }, { reel: true, erreurs: { 'app_settings:select': { message: 'panne' } } });
  utiliserBase(base);
  const { saveTicketsToSupabase } = require('../netlify/functions/lib/process-checkout-session.js');
  const ligne = { description: 'Billet', quantity: 1, amount_subtotal: 2500, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } };
  const s = { id: 'cs_test_ZZZZZZZZ12345678', created: 1760000000, amount_total: 2500, currency: 'usd', payment_status: 'paid', customer_details: { name: 'Sam', email: 'sam@exemple.com' }, metadata: { invit: 'abcd2345' } };
  const l = console.log, e = console.error; console.log = () => {}; console.error = () => {};
  let r; try { r = await saveTicketsToSupabase(s, [ligne]); } finally { console.log = l; console.error = e; }
  assert.equal(r.stored, true);
  assert.equal(base.tables.event_tickets.length, 1);
});
