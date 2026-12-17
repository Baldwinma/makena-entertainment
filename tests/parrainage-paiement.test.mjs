// Paiement : le code ambassadeur gardé depuis un lien partagé.
// Billets seuls → le code promo Stripe actif est appliqué d'office ; code inconnu ou panne → saisie libre comme avant.
// Pass → même remise que les billets (règle validée), l'ambassadeur est crédité.
// Code tapé par le client (bouton Apply) mais inconnu → refus lisible, aucune session.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], cherches = [];
let codes = {}, panne = false;
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    promotionCodes: { list: async q => { cherches.push(q); if (panne) throw new Error('réseau'); return { data: codes[q.code] ? [codes[q.code]] : [] }; } }
  };
});
const require = createRequire(import.meta.url);

async function payer(items, referralCode, codeSaisi = false) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; cherches.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items, referralCode, codeSaisi }) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const seul = [{ ticketId: 'dc_welcome_party', quantity: 1 }];

test('billets seuls + code ambassadeur actif : remise appliquée d’office', async () => {
  codes = { AMB10: { id: 'promo_1', code: 'AMB10', active: true } }; panne = false;
  const r = await payer(seul, 'amb10');
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(cherches[0], { code: 'AMB10', active: true, limit: 1 });
  assert.deepEqual(sessions[0].discounts, [{ promotion_code: 'promo_1' }]);
  assert.equal(sessions[0].allow_promotion_codes, undefined, 'Stripe refuse discounts + allow_promotion_codes');
  assert.equal(sessions[0].metadata.referral_code, 'AMB10');
});

test('code inconnu venu d’un lien : rien d’appliqué ; le code se saisit dans le panier, pas chez Stripe', async () => {
  codes = {}; panne = false;
  const r = await payer(seul, 'NOPE');
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].discounts, undefined);
  assert.equal(sessions[0].allow_promotion_codes, undefined);
});

test('code inconnu tapé par le client : refus lisible, aucune session', async () => {
  codes = {}; panne = false;
  const r = await payer(seul, 'NOPE', true);
  assert.equal(r.statusCode, 400);
  assert.equal(JSON.parse(r.body).champ, 'promo');
  assert.equal(sessions.length, 0);
});

test('Stripe en panne pendant la recherche du code : le paiement continue sans remise', async () => {
  codes = {}; panne = true;
  const r = await payer(seul, 'AMB10');
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].discounts, undefined);
  assert.equal(sessions[0].allow_promotion_codes, undefined);
});

test('code mal formé : jamais envoyé à Stripe', async () => {
  codes = {}; panne = false;
  const r = await payer(seul, 'a b<c>');
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(cherches.length, 0);
});

test('pass + code ambassadeur : remise appliquée et ambassadeur noté', async () => {
  codes = { AMB10: { id: 'promo_1', code: 'AMB10', active: true } }; panne = false;
  const r = await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }], 'AMB10', true);
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(sessions[0].discounts, [{ promotion_code: 'promo_1' }]);
  assert.equal(sessions[0].metadata.referral_code, 'AMB10');
});

test('panier mixte (pass + billet) + code ambassadeur : remise appliquée', async () => {
  codes = { AMB10: { id: 'promo_1', code: 'AMB10', active: true } }; panne = false;
  const r = await payer([{ ticketId: 'dc_five_event_pass', quantity: 1 }, ...seul], 'AMB10');
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(sessions[0].discounts, [{ promotion_code: 'promo_1' }]);
});
