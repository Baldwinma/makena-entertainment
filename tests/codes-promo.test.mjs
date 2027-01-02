// Codes promo créés dans l'admin : remise calculée côté serveur sur les seules lignes concernées.
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { appliquerCode, trouverCode, analyserCodes, cleUsage, usagesParCode } = createRequire(import.meta.url)('../netlify/functions/lib/codes-promo.js');

const destDe = { pt27_welcome: 'portimao', pt27_boat: 'portimao', pt27_pass_3: 'portimao', dc_day1: 'dc' };
const lignes = [
  { id: 'pt27_welcome', montant: 8000, pass: false },
  { id: 'dc_day1', montant: 5000, pass: false },
  { id: 'pt27_pass_3', montant: 20000, pass: true },
];
const base = { code: 'SUMMER', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', destinations: [], billets: [], pass: false, fin: '', max: null };
const ctx = { auj: '2027-01-10', destDe, usages: 0 };

test('tous les billets : remise sur les soirées, pas sur les pass par défaut', () => {
  assert.deepEqual(appliquerCode(base, lignes, ctx), { remise: 1300, eligible: 13000 });
});

test('tous les billets avec pass inclus', () => {
  assert.equal(appliquerCode({ ...base, pass: true }, lignes, ctx).remise, 3300);
});

test('destinations choisies : seulement les billets de Portimão', () => {
  const r = appliquerCode({ ...base, portee: 'destinations', destinations: [{ id: 'portimao' }] }, lignes, ctx);
  assert.deepEqual(r, { remise: 800, eligible: 8000 });
});

test('billets choisis : seulement ceux-là, pass compris s’il est choisi', () => {
  const r = appliquerCode({ ...base, portee: 'billets', billets: [{ id: 'dc_day1' }, { id: 'pt27_pass_3' }] }, lignes, ctx);
  assert.deepEqual(r, { remise: 2500, eligible: 25000 });
});

test('montant fixe : en centimes, jamais plus que les lignes concernées', () => {
  assert.equal(appliquerCode({ ...base, type: 'montant', valeur: 15 }, lignes, ctx).remise, 1500);
  assert.equal(appliquerCode({ ...base, type: 'montant', valeur: 500 }, lignes, ctx).remise, 13000);
});

test('refus : désactivé, expiré, épuisé, aucun billet concerné', () => {
  assert.deepEqual(appliquerCode({ ...base, actif: false }, lignes, ctx), { erreur: 'inactif' });
  assert.deepEqual(appliquerCode({ ...base, fin: '2027-01-09' }, lignes, ctx), { erreur: 'expire' });
  assert.equal(appliquerCode({ ...base, fin: '2027-01-10' }, lignes, ctx).remise, 1300, 'valable jusqu’au jour de fin inclus');
  assert.deepEqual(appliquerCode({ ...base, max: 3 }, lignes, { ...ctx, usages: 3 }), { erreur: 'epuise' });
  assert.deepEqual(appliquerCode({ ...base, portee: 'billets', billets: [{ id: 'autre' }] }, lignes, ctx), { erreur: 'hors_portee' });
});

test('pourcentage jusqu’à 100 % (gratuit), borné à 100 %, valeurs illisibles refusées', () => {
  assert.equal(appliquerCode({ ...base, valeur: 90 }, lignes, ctx).remise, 11700);
  assert.equal(appliquerCode({ ...base, valeur: 100 }, lignes, ctx).remise, 13000, '100 % : les billets concernés deviennent gratuits');
  assert.equal(appliquerCode({ ...base, valeur: 150 }, lignes, ctx).remise, 13000);
  assert.equal(appliquerCode({ ...base, valeur: 100, portee: 'destinations', destinations: [{ id: 'dc' }] }, lignes, ctx).remise, 5000, '100 % sur une destination : le reste reste payant');
  assert.deepEqual(appliquerCode({ ...base, valeur: 0 }, lignes, ctx), { erreur: 'inactif' });
});

test('recherche du code sans casse, document illisible = aucun code', () => {
  const codes = analyserCodes(JSON.stringify({ codes: [base] }));
  assert.equal(trouverCode(codes, ' summer ').code, 'SUMMER');
  assert.equal(trouverCode(codes, 'WINTER'), null);
  assert.deepEqual(analyserCodes('{oups'), []);
});

test('usages : une clé par paiement, comptés par code', () => {
  assert.equal(cleUsage('SUMMER', 'cs_test_1'), 'site:promo-usage:SUMMER:cs_test_1');
  assert.deepEqual(usagesParCode(['site:promo-usage:SUMMER:a', 'site:promo-usage:SUMMER:b', 'site:promo-usage:VIP-1:c', 'site:autre']), { SUMMER: 2, 'VIP-1': 1 });
});

test('webhook : un paiement avec code de l’admin laisse une clé d’usage, une seule même rejouée', async () => {
  const { fausseBase } = await import('./aide-fonctions.mjs');
  const { recordAmbassadorSale } = createRequire(import.meta.url)('../netlify/functions/lib/process-checkout-session.js');
  const base = fausseBase({ app_settings: [], ambassador_applications: [], ambassador_sales: [] }, { reel: true });
  const { utiliserBase } = await import('./aide-fonctions.mjs');
  utiliserBase(base);
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const session = { id: 'cs_9', currency: 'usd', amount_total: 900, metadata: { promo_code: 'SUMMER', promo_remise: '100' }, total_details: { breakdown: { discounts: [{ amount: 100, discount: { coupon: { id: 'co_1' } } }] } } };
  await recordAmbassadorSale({}, session, {});
  await recordAmbassadorSale({}, session, {});
  const cles = base.tables.app_settings.map(l => l.key);
  assert.deepEqual(cles, ['site:promo-usage:SUMMER:cs_9']);
  assert.equal(JSON.parse(base.tables.app_settings[0].value).remise, 100);
});
