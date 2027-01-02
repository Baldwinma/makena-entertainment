// Approbation d'un ambassadeur : crée le code promo Stripe (remise réglée dans l'admin) puis envoie l'e-mail de bienvenue.
// Stripe en échec : rien n'est approuvé. Seconde approbation du même code : pas de second code promo ni d'e-mail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');

let stripe;
const nouveauStripe = ({ echec = false, coupons = {}, codes = [] } = {}) => {
  stripe = { appels: [], coupons, codes };
  return stripe;
};
fauxModule('stripe', function Stripe() {
  const s = stripe;
  const note = (n, a) => { s.appels.push([n, a]); if (s.echec) { const e = new Error('No such coupon'); e.type = 'StripeInvalidRequestError'; throw e; } };
  return {
    coupons: {
      retrieve: async id => { note('coupons.retrieve', id); if (s.coupons[id]) return s.coupons[id]; const e = new Error('No such coupon'); e.code = 'resource_missing'; throw e; },
      create: async a => { note('coupons.create', a); s.coupons[a.id] = a; return a; },
    },
    promotionCodes: {
      list: async a => { note('promotionCodes.list', a); return { data: s.codes.filter(c => c.code === a.code) }; },
      create: async a => { note('promotionCodes.create', a); const c = { id: 'promo_' + (s.codes.length + 1), ...a, active: true }; s.codes.push(c); return c; },
      update: async (id, a) => { note('promotionCodes.update', [id, a]); const c = s.codes.find(x => x.id === id); Object.assign(c, a); return c; },
    },
  };
});
const nouveauStripeEchec = () => { const s = nouveauStripe(); s.echec = true; return s; };

function contexte(reglages = {}, candidatures) {
  const envois = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const url = String(u);
    if (url.includes('api.resend.com')) { envois.push(JSON.parse(o.body)); return new Response('{"id":"e1"}', { status: 200 }); }
    const cle = Object.keys(reglages).find(k => url.includes(encodeURIComponent(k)));
    return new Response(JSON.stringify(cle ? [{ value: JSON.stringify(reglages[cle]) }] : []), { status: 200 });
  };
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com', STRIPE_SECRET_KEY: 'sk' });
  const base = fausseBase({ ambassador_applications: candidatures, ambassador_sales: [] });
  utiliserBase(base);
  return { envois, base, fin: () => {
    globalThis.fetch = vrai;
    require('../netlify/functions/lib/reglages-site.js').oublierReglages();
    require('../netlify/functions/lib/emails-site.js').oublierEmails();
    for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL', 'STRIPE_SECRET_KEY']) delete process.env[k];
  } };
}
const ADA = () => ({ id: 'a1', first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', status: 'pending', discount_code: null });
const approuver = async corps => {
  const { handler } = require('../netlify/functions/admin-ambassadors.js');
  return handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ id: 'a1', action: 'approve', ...corps }) });
};

test('approbation : coupon du pourcentage réglé créé, code promo créé, statut et code enregistrés, bienvenue envoyée', async () => {
  nouveauStripe();
  const c = contexte({ 'site:ambassadeurs': { pourcentage: 15 } }, [ADA()]);
  try {
    const r = await approuver({ discountCode: 'ada15' });
    assert.equal(r.statusCode, 200, r.body);
  } finally { c.fin(); }
  const coupon = stripe.appels.find(([n]) => n === 'coupons.create')[1];
  assert.equal(coupon.percent_off, 15);
  const promo = stripe.appels.find(([n]) => n === 'promotionCodes.create')[1];
  assert.equal(promo.code, 'ADA15');
  assert.equal(promo.coupon, coupon.id);
  const a = c.base.tables.ambassador_applications[0];
  assert.equal(a.status, 'approved'); assert.equal(a.discount_code, 'ADA15');
  assert.equal(c.envois.length, 1);
  assert.equal(c.envois[0].to, 'ada@example.com');
  assert.match(c.envois[0].html, /ADA15/);
  assert.match(c.envois[0].html, /15% off/);
});

test('coupon Stripe existant choisi dans les réglages : réutilisé, aucun coupon créé ; code vide → code généré', async () => {
  nouveauStripe({ coupons: { AMB20: { id: 'AMB20', percent_off: 20 } } });
  const c = contexte({ 'site:ambassadeurs': { coupon: 'AMB20' } }, [ADA()]);
  try { assert.equal((await approuver({})).statusCode, 200); } finally { c.fin(); }
  assert.ok(!stripe.appels.some(([n]) => n === 'coupons.create'));
  const promo = stripe.appels.find(([n]) => n === 'promotionCodes.create')[1];
  assert.equal(promo.coupon, 'AMB20');
  assert.match(promo.code, /^ADA[A-Z0-9]{2,}$/);
  assert.match(c.envois[0].html, /20% off/);
  assert.equal(c.base.tables.ambassador_applications[0].discount_code, promo.code);
});

test('coupon en montant choisi dans les réglages : l’e-mail dit le montant, pas un pourcentage', async () => {
  nouveauStripe({ coupons: { AMB10E: { id: 'AMB10E', amount_off: 1000, currency: 'eur' } } });
  const c = contexte({ 'site:ambassadeurs': { coupon: 'AMB10E' } }, [ADA()]);
  try { assert.equal((await approuver({})).statusCode, 200); } finally { c.fin(); }
  assert.match(c.envois[0].html, /€10 off/); assert.doesNotMatch(c.envois[0].html, /€10%/);
});

test('Stripe en échec : 502, candidature toujours en attente, aucun e-mail', async () => {
  nouveauStripeEchec();
  const c = contexte({}, [ADA()]);
  let r;
  try { r = await approuver({ discountCode: 'ADA15' }); } finally { c.fin(); }
  assert.equal(r.statusCode, 502, r.body);
  assert.equal(c.base.tables.ambassador_applications[0].status, 'pending');
  assert.equal(c.envois.length, 0);
});

test('déjà approuvé avec ce code : ni nouveau code promo ni second e-mail', async () => {
  nouveauStripe();
  const c = contexte({}, [{ ...ADA(), status: 'approved', discount_code: 'ADA15' }]);
  try { assert.equal((await approuver({ discountCode: 'ADA15' })).statusCode, 200); } finally { c.fin(); }
  assert.ok(!stripe.appels.some(([n]) => n === 'promotionCodes.create'));
  assert.equal(c.envois.length, 0);
});

test('code promo déjà présent chez Stripe : réutilisé', async () => {
  nouveauStripe({ codes: [{ id: 'promo_0', code: 'ADA15', active: true, coupon: { id: 'makena-ambassador-10' }, metadata: { ambassador_id: 'a1' } }] });
  const c = contexte({}, [ADA()]);
  try { assert.equal((await approuver({ discountCode: 'ADA15' })).statusCode, 200); } finally { c.fin(); }
  assert.ok(!stripe.appels.some(([n]) => n === 'promotionCodes.create'));
  assert.equal(c.base.tables.ambassador_applications[0].status, 'approved');
});

test('commissions : taux et seuil Elite lus dans les réglages', async () => {
  nouveauStripe();
  const c = contexte({ 'site:ambassadeurs': { commission_scout: 10, seuil_elite: 2, commission_elite: 20 } }, [{ ...ADA(), status: 'approved', discount_code: 'ADA15' }]);
  c.base.tables.ambassador_sales.push({ ambassador_id: 'a1', tickets_count: 3, amount_paid_cents: 10000 });
  let r;
  try {
    const { handler } = require('../netlify/functions/admin-ambassadors.js');
    r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: {} });
  } finally { c.fin(); }
  const a = JSON.parse(r.body).ambassadors[0];
  assert.equal(a.tier, 'elite');
  assert.equal(a.commission_earned_cents, 2000);
});

test('code promo déjà pris (autre coupon, autre ambassadeur ou inactif) : 409, candidature en attente, aucun e-mail', async () => {
  for (const pris of [
    { id: 'promo_9', code: 'ADA15', active: true, coupon: { id: 'gratuit-100' }, metadata: { ambassador_id: 'a1' } },
    { id: 'promo_9', code: 'ADA15', active: true, coupon: { id: 'makena-ambassador-10' }, metadata: { ambassador_id: 'a2' } },
    { id: 'promo_9', code: 'ADA15', active: false, coupon: { id: 'makena-ambassador-10' }, metadata: { ambassador_id: 'a1' } },
  ]) {
    nouveauStripe({ codes: [pris] });
    const c = contexte({}, [ADA()]);
    try { assert.equal((await approuver({ discountCode: 'ADA15' })).statusCode, 409, JSON.stringify(pris)); } finally { c.fin(); }
    assert.equal(c.base.tables.ambassador_applications[0].status, 'pending');
    assert.equal(c.envois.length, 0);
    assert.ok(!stripe.appels.some(([n]) => n === 'promotionCodes.create'));
  }
});

const rejeter = async () => {
  const { handler } = require('../netlify/functions/admin-ambassadors.js');
  return handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ id: 'a1', action: 'reject' }) });
};

test('nouveau code pour un ambassadeur déjà approuvé : l’ancien code Stripe à lui est désactivé, pas celui d’un autre', async () => {
  nouveauStripe({ coupons: { 'makena-ambassador-10': { id: 'makena-ambassador-10' } }, codes: [
    { id: 'promo_old', code: 'ADA10', coupon: 'makena-ambassador-10', active: true, metadata: { ambassador_id: 'a1' } },
    { id: 'promo_x', code: 'ADA10', coupon: 'makena-ambassador-10', active: true, metadata: { ambassador_id: 'b2' } }] });
  const c = contexte({}, [{ ...ADA(), status: 'approved', discount_code: 'ADA10' }]);
  let corps;
  try { const r = await approuver({ discountCode: 'ADAVIP' }); assert.equal(r.statusCode, 200, r.body); corps = JSON.parse(r.body); } finally { c.fin(); }
  assert.equal(stripe.codes.find(x => x.id === 'promo_old').active, false, JSON.stringify([corps, stripe.appels.map(a => a[0])]));
  assert.equal(stripe.codes.find(x => x.id === 'promo_x').active, true);
  assert.equal(corps.oldCodeDisabled, true);
  assert.equal(c.base.tables.ambassador_applications[0].discount_code, 'ADAVIP');
});

test('rejet d’un ambassadeur approuvé : son code promo Stripe est désactivé', async () => {
  nouveauStripe({ codes: [{ id: 'promo_old', code: 'ADA10', coupon: 'c', active: true, metadata: { ambassador_id: 'a1' } }] });
  const c = contexte({}, [{ ...ADA(), status: 'approved', discount_code: 'ADA10' }]);
  try { const r = await rejeter(); assert.equal(r.statusCode, 200, r.body); } finally { c.fin(); }
  assert.equal(stripe.codes[0].active, false);
  assert.equal(c.base.tables.ambassador_applications[0].status, 'rejected');
});

test('remise au-delà de 50 % : refusée dans l’admin et ignorée par le code (10 % par défaut)', async () => {
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  assert.ok(REGLAGES.ambassadeurs.erreurs({ pourcentage: 80, commission_scout: 5, commission_elite: 8, seuil_elite: 25 }).some(e => e.champ === 'pourcentage'));
  const amb = require('../netlify/functions/lib/ambassadeurs-site.js');
  amb.appliquerAmbassadeurs({ pourcentage: 80 });
  assert.equal(amb.reglageAmbassadeurs().pourcentage, 10);
  amb.oublierAmbassadeurs();
});
