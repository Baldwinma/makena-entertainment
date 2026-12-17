// Paiement avec un code promo créé dans l'admin : remise calculée par le serveur sur les billets concernés,
// passée à Stripe en coupon à usage unique ; code refusé → message clair si le client l'a tapé, sinon paiement normal.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], coupons = [];
let panneCoupon = false;
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => { if (panneCoupon) throw new Error('réseau'); coupons.push(c); return { id: 'co_' + coupons.length, ...c }; } },
    promotionCodes: { list: async () => ({ data: [] }) },
  };
});
const require = createRequire(import.meta.url);

const code = (o = {}) => ({ code: 'DC10', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', destinations: [], billets: [], pass: false, fin: '', max: null, ...o });
const reglages = (codes, extra = []) => [{ key: 'site:codes_promo', value: JSON.stringify({ codes }) },
  { key: 'site:index', value: JSON.stringify([{ id: 'dc', modele: 'festival', statut: 'publie' }]) },
  { key: 'site:page:en:dc', value: JSON.stringify({ evenements: [{ billet_id: 'dc_welcome_party' }] }) }, ...extra];

async function payer(items, referralCode, app_settings, codeSaisi = true) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; coupons.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items, referralCode, codeSaisi }) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const soiree = [{ ticketId: 'dc_welcome_party', quantity: 2 }];
const prixLigne = s => s.line_items[0].price_data.unit_amount * s.line_items[0].quantity;

test('code « tous les billets » : coupon du montant exact, frais recalculés après remise', async () => {
  const r = await payer(soiree, 'dc10', reglages([code()]));
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions[0], brut = prixLigne(s), remise = Math.round(brut / 10);
  assert.deepEqual(coupons[0], { amount_off: remise, currency: 'usd', duration: 'once', max_redemptions: 1, name: 'DC10' });
  assert.deepEqual(s.discounts, [{ coupon: 'co_1' }]);
  assert.equal(s.allow_promotion_codes, undefined);
  assert.equal(s.metadata.promo_code, 'DC10');
  assert.equal(s.metadata.promo_remise, String(remise));
  const net = brut - remise;
  assert.equal(s.line_items.at(-1).price_data.unit_amount, Math.ceil((net + 30) / (1 - 0.029)) - net);
});

test('code limité à une destination : appliqué aux billets de cette destination', async () => {
  const r = await payer(soiree, 'DC10', reglages([code({ portee: 'destinations', destinations: [{ id: 'dc' }] })]));
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(coupons.length, 1);
});

test('code d’une autre destination tapé par le client : refus lisible, aucune session', async () => {
  const r = await payer(soiree, 'DC10', reglages([code({ portee: 'destinations', destinations: [{ id: 'portimao' }] })]));
  assert.equal(r.statusCode, 400);
  assert.match(JSON.parse(r.body).error, /doesn.t apply/i);
  assert.equal(sessions.length, 0);
});

test('même code venu d’un lien (non tapé) : paiement normal sans remise', async () => {
  const r = await payer(soiree, 'DC10', reglages([code({ portee: 'billets', billets: [{ id: 'autre' }] })]), false);
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(coupons.length, 0);
  assert.equal(sessions[0].discounts, undefined);
});

test('code expiré, désactivé, épuisé : refusés', async () => {
  for (const [def, motif, extra] of [[code({ fin: '2026-05-31' }), /expired/i], [code({ actif: false }), /not valid/i],
    [code({ max: 1 }), /used up/i, [{ key: 'site:promo-usage:DC10:cs_old', value: '{}' }]]]) {
    const r = await payer(soiree, 'DC10', reglages([def], extra));
    assert.equal(r.statusCode, 400, JSON.stringify(def));
    assert.match(JSON.parse(r.body).error, motif);
  }
});

test('code de l’admin plutôt que d’ambassadeur ; Stripe en panne → refus clair si tapé', async () => {
  panneCoupon = true;
  const r = await payer(soiree, 'DC10', reglages([code()]));
  panneCoupon = false;
  assert.equal(r.statusCode, 503);
  assert.equal(sessions.length, 0);
});

test('code à 100 % sur tout le panier : commande gratuite, sans frais de carte ni paiement en plusieurs fois', async () => {
  const r = await payer(soiree, 'DC10', reglages([code({ valeur: 100 })]));
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions[0];
  assert.ok(!s.line_items.some(l => /processing fee/i.test(l.price_data.product_data.name)), 'pas de frais sur une commande à 0');
  assert.equal(coupons[0].amount_off, s.line_items.reduce((t, l) => t + l.price_data.unit_amount * l.quantity, 0), 'coupon = tout le panier');
});
