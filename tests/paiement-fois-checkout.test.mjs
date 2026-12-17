// Paiement en plusieurs fois au checkout : acompte seul encaissé (coupon = reste), carte gardée pour les échéances,
// échéancier écrit dans le PaymentIntent ; refus clair si le panier n'y a pas droit ; codes promo pris en compte.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], coupons = [];
let promoAmb = null;
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => { coupons.push(c); return { id: 'co_' + coupons.length, ...c }; } },
    promotionCodes: { list: async () => ({ data: promoAmb ? [promoAmb] : [] }) },
  };
});
const require = createRequire(import.meta.url);
const fp = require('../netlify/functions/lib/paiement-fois.js');
const REGLE = { billet: 'dc_welcome_party', actif: true, fois: 3, acompte_type: 'montant', acompte: 10, rythme: 'mois', jours_avant: 30, relances: 3, min: 0 };

async function payer(items, { regles = [REGLE], plusieursFois = true, referralCode, extra = [] } = {}) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; coupons.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [{ key: fp.CLE, value: JSON.stringify({ regles }) }, ...extra] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items, plusieursFois, referralCode, codeSaisi: !!referralCode }) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const soiree = [{ ticketId: 'dc_welcome_party', quantity: 2 }];
const brut = s => s.line_items.reduce((t, l) => t + l.price_data.unit_amount * l.quantity, 0);

test('3 fois : acompte encaissé, reste en coupon, carte gardée, échéancier dans le PaymentIntent', async () => {
  const r = await payer(soiree);
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions[0];
  const total = brut(s);
  assert.equal(s.customer_creation, 'always');
  assert.equal(s.payment_intent_data.setup_future_usage, 'off_session');
  const plan = fp.depuisMeta(s.payment_intent_data.metadata.fp_plan);
  assert.equal(plan.acompte, 2000, '10 € par billet × 2');
  assert.equal(plan.echeances.length, 2);
  assert.deepEqual(plan.echeances.map(e => e.date), ['2026-07-01', '2026-08-01']);
  assert.equal(plan.acompte + plan.echeances.reduce((t, e) => t + e.montant, 0), total, 'frais compris dans le total étalé');
  assert.equal(s.payment_intent_data.metadata.fp_etat, 'actif');
  assert.equal(coupons[0].amount_off, total - plan.acompte);
  assert.deepEqual(s.discounts, [{ coupon: 'co_1' }]);
  assert.equal(s.metadata.fp_fois, '3');
});

test('sans règle, règle coupée ou plus assez de temps : refus lisible, aucune session', async () => {
  for (const regles of [[], [{ ...REGLE, actif: false }], [{ ...REGLE, jours_avant: 120 }]]) {
    const r = await payer(soiree, { regles });
    assert.equal(r.statusCode, 400, JSON.stringify(regles));
    assert.match(JSON.parse(r.body).error, /installments/i);
    assert.equal(JSON.parse(r.body).champ, 'fois');
    assert.equal(sessions.length, 0);
  }
});

test('paiement normal inchangé (pas de coupon, pas de carte gardée)', async () => {
  const r = await payer(soiree, { plusieursFois: false });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].payment_intent_data, undefined);
  assert.equal(coupons.length, 0);
  /* consent_collection.promotions est réservé aux comptes Stripe des États-Unis : ailleurs Stripe refuse la session (paiement impossible). */
  assert.equal(sessions[0].consent_collection, undefined);
});

test('code promo admin + plusieurs fois : remise déduite du total étalé, un seul coupon', async () => {
  const codes = { key: 'site:codes_promo', value: JSON.stringify({ codes: [{ code: 'DC10', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', destinations: [], billets: [], pass: false, fin: '', max: null }] }) };
  const r = await payer(soiree, { referralCode: 'DC10', extra: [codes] });
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions[0];
  const plan = fp.depuisMeta(s.payment_intent_data.metadata.fp_plan);
  const total = plan.acompte + plan.echeances.reduce((t, e) => t + e.montant, 0);
  assert.equal(total, brut(s) - 400, '−10 % sur 40 $');
  assert.equal(coupons.length, 1);
  assert.equal(coupons[0].amount_off, brut(s) - plan.acompte);
  assert.equal(s.metadata.promo_code, 'DC10');
});

test('code ambassadeur (pourcentage) + plusieurs fois : remise comptée dans le coupon', async () => {
  promoAmb = { id: 'promo_1', code: 'ANA', coupon: { id: 'amb10', percent_off: 10 } };
  try {
    const r = await payer(soiree, { referralCode: 'ANA' });
    assert.equal(r.statusCode, 200, r.body);
    const s = sessions[0];
    const plan = fp.depuisMeta(s.payment_intent_data.metadata.fp_plan);
    const total = plan.acompte + plan.echeances.reduce((t, e) => t + e.montant, 0);
    assert.equal(total, brut(s) - Math.round(brut(s) / 10));
    assert.deepEqual(s.discounts, [{ coupon: 'co_1' }]);
    assert.equal(s.metadata.referral_code, 'ANA');
  } finally { promoAmb = null; }
});

async function apercu(items, regles = [REGLE]) {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [{ key: fp.CLE, value: JSON.stringify({ regles }) }] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try { return await require('../netlify/functions/paiement-fois-apercu.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items }) }); }
  finally { globalThis.fetch = vrai; mock.timers.reset(); }
}

test('aperçu public : même échéancier que le paiement ; pas proposé sinon', async () => {
  const r = await apercu(soiree);
  assert.equal(r.statusCode, 200, r.body);
  const a = JSON.parse(r.body);
  await payer(soiree);
  const plan = fp.depuisMeta(sessions[0].payment_intent_data.metadata.fp_plan);
  assert.equal(a.offert, true);
  assert.equal(a.fois, 3);
  assert.equal(a.acompte, plan.acompte);
  assert.deepEqual(a.echeances, plan.echeances.map(({ date, montant }) => ({ date, montant })));
  assert.equal(a.devise, 'usd');
  assert.equal(a.total, brut(sessions[0]));
  assert.deepEqual(JSON.parse((await apercu(soiree, [])).body), { offert: false });
  assert.equal((await apercu('x')).statusCode, 400);
});
