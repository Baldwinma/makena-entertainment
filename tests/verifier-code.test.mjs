// Bouton Apply du panier : le serveur vérifie le code (admin, FREE, ambassadeur) sans créer de paiement
// et rend la remise et le total avec les frais, calculés comme au paiement.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

let promos = {}, panne = false;
const sessions = [];
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_1', client_secret: 'sec' }; } } },
    promotionCodes: { list: async q => { if (panne) throw new Error('réseau'); return { data: promos[q.code] ? [promos[q.code]] : [] }; } },
    coupons: { retrieve: async id => ({ id, percent_off: 10 }) },
  };
});
const require = createRequire(import.meta.url);
const frais = n => Math.ceil((n + 30) / (1 - 0.029)) - n;

const codeAdmin = (o = {}) => ({ code: 'DC10', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', destinations: [], billets: [], pass: false, fin: '', max: null, ...o });
let ip = 0;
async function verifier(items, code, { codes = [], ambassadeurs = [], adresse, reglages = [] } = {}) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], ambassador_applications: ambassadeurs,
    app_settings: [{ key: 'site:codes_promo', value: JSON.stringify({ codes }) }, ...reglages] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  const err = console.error; console.error = () => {};
  try {
    const r = await require('../netlify/functions/verifier-code.js').handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': adresse || `10.9.0.${++ip}` }, body: JSON.stringify({ items, code }) });
    return { statut: r.statusCode, corps: JSON.parse(r.body) };
  } finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const soiree = [{ ticketId: 'dc_welcome_party', quantity: 2 }];
const pass = [{ ticketId: 'dc_five_event_pass', quantity: 1 }];

test('code de l’admin : remise sur les billets, frais recalculés après remise, aucun paiement créé', async () => {
  const r = await verifier(soiree, 'dc10', { codes: [codeAdmin()] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const { sousTotal, remise, frais: f, total, code } = r.corps;
  assert.equal(code, 'DC10');
  assert.equal(remise, Math.round(sousTotal / 10));
  assert.equal(f, frais(sousTotal - remise));
  assert.equal(total, sousTotal - remise + f);
  assert.equal(sessions.length, 0);
});

test('code ambassadeur sur un pass : remise appliquée (règle : remise aussi sur les pass)', async () => {
  promos = { AMB10: { id: 'promo_1', code: 'AMB10', active: true, coupon: { id: 'c', percent_off: 10, valid: true } } }; panne = false;
  const r = await verifier(pass, 'amb10');
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const { sousTotal, remise, frais: f, total } = r.corps;
  assert.equal(f, frais(sousTotal));
  assert.equal(remise, Math.round((sousTotal + f) / 10), 'Stripe applique le pourcentage à toute la commande');
  assert.equal(total, sousTotal + f - remise);
});

test('code inconnu, désactivé, expiré, hors billets : refus lisible', async () => {
  promos = {}; panne = false;
  for (const [code, codes, motif] of [['NOPE', [], /not valid/i], ['DC10', [codeAdmin({ actif: false })], /not valid/i],
    ['DC10', [codeAdmin({ fin: '2026-05-31' })], /expired/i], ['DC10', [codeAdmin({ portee: 'billets', billets: [{ id: 'autre' }] })], /doesn.t apply/i]]) {
    const r = await verifier(soiree, code, { codes });
    assert.equal(r.statut, 400, code);
    assert.match(r.corps.error, motif);
  }
});

test('code d’un ambassadeur approuvé sans code Stripe : accepté sans remise (ambassadeur crédité)', async () => {
  promos = {}; panne = false;
  const r = await verifier(pass, 'kofi10', { ambassadeurs: [{ id: 7, status: 'approved', discount_code: 'KOFI10' }] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.remise, 0);
  assert.equal(r.corps.total, r.corps.sousTotal + r.corps.frais);
});

test('Stripe en panne : 503 clair, jamais « code faux »', async () => {
  promos = {}; panne = true;
  const r = await verifier(soiree, 'AMB10');
  assert.equal(r.statut, 503);
  panne = false;
});

test('panier invalide ou code vide : 400', async () => {
  assert.equal((await verifier([], 'DC10')).statut, 400);
  assert.equal((await verifier([{ ticketId: 'inconnu', quantity: 1 }], 'DC10')).statut, 400);
  assert.equal((await verifier(soiree, '')).statut, 400);
});

test('trop de codes faux depuis la même adresse : 429', async () => {
  promos = {}; panne = false;
  let dernier;
  for (let i = 0; i < 16; i++) dernier = await verifier(soiree, 'FAUX' + i, { adresse: '10.66.0.1' });
  assert.equal(dernier.statut, 429);
});

test('code cadeau FREE d’une invitation : une entrée offerte, sur un code inconnu refus', async () => {
  const cadeau = { key: 'site:invit-cadeau:FREE-AB12CD', value: JSON.stringify({ offertes: 1 }) };
  const r = await verifier(soiree, 'free-ab12cd', { reglages: [cadeau] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.code, 'FREE-AB12CD');
  assert.equal(r.corps.remise, r.corps.sousTotal / 2, 'le prix d’une entrée sur deux');
  const non = await verifier(soiree, 'FREE-ZZZZZZ', { reglages: [cadeau] });
  assert.equal(non.statut, 400);
});

test('dernier jour du code : encore bon le soir aux États-Unis (minuit UTC déjà passé), refusé le lendemain', async () => {
  const auj = fin => verifier(soiree, 'DC10', { codes: [codeAdmin({ fin })] }); /* horloge : 2026-06-01 12:00 UTC */
  assert.equal((await auj('2026-06-01')).statut, 200);
  assert.equal((await auj('2026-05-30')).statut, 400);
  const { codeAdmin: verif } = require('../netlify/functions/lib/verifier-code.js');
  const base = fausseBase({ app_settings: [{ key: 'site:codes_promo', value: JSON.stringify({ codes: [codeAdmin({ fin: '2026-05-31' })] }) }] });
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T03:00:00Z') }); /* 31 mai, 23 h à New York */
  try { assert.ok((await verif(base, 'DC10', [{ ticketId: 'dc_welcome_party', tier: { amount: 1000 }, quantity: 1 }])).promo); } finally { mock.timers.reset(); }
});
