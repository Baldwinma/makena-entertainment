// Admin Ventes : suivi des paiements en plusieurs fois (payé, reste, prochaine date, carte refusée), vrai montant
// encaissé des commandes, et trace par plan dans app_settings (site:fois-suivi:<paiement>), sans e-mail ni nom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
process.env.STRIPE_SECRET_KEY = 'cle-stripe-de-test';
let pis = [], panne = null; const demandes = [];
fauxModule('stripe', function Stripe() { this.paymentIntents = { search: async q => { demandes.push(q); if (panne) throw panne; return { data: pis, has_more: false }; }, update: async (id, p) => ({ id, ...p }), create: async () => ({ id: 'pi_x', status: 'succeeded' }) }; });
const fp = require('../netlify/functions/lib/paiement-fois.js');
const suivi = require('../netlify/functions/lib/suivi-fois.js');
const ech = require('../netlify/functions/lib/echeances.js');
const { normaliser } = require('../netlify/functions/lib/ventes-tableau.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { handler } = require('../netlify/functions/admin-paiements-fois.js');

const E = (date, etat = 'a_payer', x = {}) => ({ date, montant: 10000, etat, essais: 0, ...x });
const PI = (id, etat, echeances, meta = {}) => ({ id, status: 'succeeded', currency: 'eur', created: 1796000000, metadata: { fp_etat: etat, fp_plan: fp.versMeta({ acompte: 5000, relances: 2, emails: {}, echeances }), fp_email: id + '@x.co', fp_nom: 'VIP Infinite', fp_prenom: 'Lea', ...meta } });
const appel = h => handler({ httpMethod: 'GET', headers: h || { authorization: 'Bearer ' + createAdminToken('lea') } });
const commande = (pi, x = {}) => ({ id: 'o_' + pi, stripe_payment_intent_id: pi, customer_name: 'Lea Roy', customer_email: pi + '@x.co', event_name: 'VIP Infinite', ...x });

test('resumer : payé, reste, prochaine date et état de chaque plan', () => {
  const r = (etat, l) => { const x = suivi.resumer(PI('pi_1', etat, l)); return [x.etat, x.paye, x.reste, x.payes, x.fois, x.prochaine?.date ?? null]; };
  assert.deepEqual(r('actif', [E('2027-01-05', 'paye'), E('2027-02-05')]), ['cours', 15000, 10000, 2, 3, '2027-02-05']);
  assert.deepEqual(r('actif', [E('2027-01-05', 'refuse', { essais: 1, prochain: '2027-01-07' }), E('2027-02-05')]), ['refuse', 5000, 20000, 1, 3, '2027-01-07']);
  assert.deepEqual(r('solde', [E('2027-01-05', 'paye')]), ['solde', 15000, 0, 2, 2, null]);
  assert.deepEqual(r('annule', [E('2027-01-05', 'refuse', { essais: 3 }), E('2027-02-05')]), ['echoue', 5000, 0, 1, 3, null]);
  assert.deepEqual(r('annule', [E('2027-01-05')]), ['annule', 5000, 0, 1, 2, null]);
  assert.equal(suivi.resumer({ id: 'pi_2', metadata: { fp_etat: 'actif', fp_plan: 'cassé' } }), null);
});

test('liste admin : nom et billet de la commande, achats de test retirés, trace gardée sans donnée personnelle', async () => {
  pis = [PI('pi_a', 'actif', [E('2027-01-05', 'paye'), E('2027-02-05')]), PI('pi_b', 'actif', [E('2027-03-05')]), PI('pi_test', 'actif', [E('2027-03-05')]), PI('pi_c', 'actif', [], { fp_plan: '{' })];
  const base = fausseBase({ app_settings: [], event_orders: [commande('pi_a', { event_name: 'Renommée' }), commande('pi_test')] }, { reel: true });
  utiliserBase(base); process.env.SALES_TEST_EMAILS = 'pi_test@x.co';
  try {
    const r = await appel(); assert.equal(r.statusCode, 200); assert.equal(r.headers['Cache-Control'], 'no-store');
    const { plans, illisibles } = JSON.parse(r.body);
    assert.deepEqual(plans.map(p => [p.id, p.nom, p.email, p.billet, p.commande]), [['pi_a', 'Lea Roy', 'pi_a@x.co', 'Renommée', 'o_pi_a'], ['pi_b', 'Lea', 'pi_b@x.co', 'VIP Infinite', null]]);
    assert.equal(illisibles, 1, 'un plan illisible est compté, jamais caché');
    assert.deepEqual(plans[0].echeances.map(e => e.etat), ['paye', 'paye', 'a_payer']);
    for (const e of ['actif', 'solde', 'annule']) assert.match(demandes.at(-1).query, new RegExp(`'${e}'`));
    const traces = base.tables.app_settings.filter(l => l.key.startsWith('site:fois-suivi:'));
    assert.deepEqual(traces.map(l => l.key).sort(), ['site:fois-suivi:pi_a', 'site:fois-suivi:pi_b', 'site:fois-suivi:pi_test']);
    assert.ok(!/@|Lea|VIP/.test(traces.map(l => l.value).join()), 'ni e-mail ni nom');
  } finally { delete process.env.SALES_TEST_EMAILS; }
});

test('liste admin : sans connexion 401, autre méthode 405, Stripe en panne 502 sans détail', async () => {
  utiliserBase(fausseBase({ app_settings: [], event_orders: [] }));
  assert.equal((await appel({})).statusCode, 401);
  assert.equal((await handler({ httpMethod: 'POST', headers: {} })).statusCode, 405);
  panne = new Error('sk_secret invalide');
  try { const r = await appel(); assert.equal(r.statusCode, 502); assert.ok(!r.body.includes('sk_secret')); } finally { panne = null; }
});

test('trace en panne : la liste s’affiche quand même', async () => {
  pis = [PI('pi_a', 'actif', [E('2027-02-05')])];
  utiliserBase(fausseBase({ event_orders: [] }, { erreurs: { 'app_settings:upsert': { message: 'plein' }, 'event_orders:select': { message: 'x' } } }));
  const r = await appel(); assert.equal(r.statusCode, 200); assert.equal(JSON.parse(r.body).plans.length, 1);
});

test('une trace plus avancée ne recule pas (recherche Stripe en retard d’une minute)', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true });
  await suivi.noter(base, [suivi.resumer(PI('pi_a', 'solde', [E('2027-01-05', 'paye')]))]);
  await suivi.noter(base, [suivi.resumer(PI('pi_a', 'actif', [E('2027-01-05')]))]);
  assert.deepEqual((await suivi.lire(base)).get('pi_a'), { etat: 'solde', suite: 10000, reste: 0, payes: 2, fois: 2 });
});

test('prélèvement du jour : la trace suit tout de suite', async () => {
  const pi = { ...PI('pi_a', 'actif', [E('2027-01-05'), E('2027-02-05')]), customer: 'cus', payment_method: 'pm' };
  const stripe = { paymentIntents: { search: async () => ({ data: [pi], has_more: false }), create: async () => ({ status: 'succeeded' }), list: async () => ({ data: [] }), update: async () => ({}) } };
  const base = fausseBase({ app_settings: [] }, { reel: true });
  await ech.traiterEcheances({ stripe, supabase: base, aujourdhui: '2027-01-05', envoyer: async () => {} });
  assert.deepEqual((await suivi.lire(base)).get('pi_a'), { etat: 'cours', suite: 10000, reste: 10000, payes: 2, fois: 3 });
});

test('commandes : les paiements suivants s’ajoutent au montant ; billets annulés faute de paiement : rien de « remboursé »', () => {
  const lignes = suivi.avecSuites([{ id: 1, stripe_payment_intent_id: 'pi_a', amount_total: 5000 }, { id: 2, stripe_payment_intent_id: 'pi_z', amount_total: 700 }, { id: 3, stripe_payment_intent_id: 'pi_e', amount_total: 5000 }],
    new Map([['pi_a', { etat: 'cours', suite: 10000, reste: 10000, payes: 2, fois: 3 }], ['pi_e', { etat: 'echoue', suite: 0, reste: 0, payes: 1, fois: 3 }]]));
  assert.deepEqual(lignes.map(l => l.amount_total), [15000, 700, 5000]);
  const { commandes } = normaliser({ commandes: lignes, billets: [{ order_id: 3, ticket_id: 'x', status: 'refunded', ticket_tier_amount: 30000 }] });
  assert.deepEqual(commandes.map(c => [c.montant, c.reste || 0, c.fois || null]), [[15000, 10000, { etat: 'cours', payes: 2, fois: 3 }], [700, 0, null], [5000, 0, { etat: 'echoue', payes: 1, fois: 3 }]]);
  assert.equal(commandes[2].rembourse, 0);
});

test('premier paiement jamais encaissé (carte refusée, 3-D Secure abandonné) : ni listé, ni prélevé ensuite', async () => {
  const rate = { ...PI('pi_rate', 'actif', [E('2027-01-05')]), status: 'requires_payment_method', customer: 'cus', payment_method: 'pm' }, crees = [];
  const stripe = { paymentIntents: { search: async () => ({ data: [rate, PI('pi_a', 'actif', [E('2027-03-05')])], has_more: false }), create: async p => { crees.push(p); return { status: 'succeeded' }; }, update: async () => ({}) } };
  assert.deepEqual((await suivi.lister(stripe)).map(p => p.id), ['pi_a']);
  await ech.traiterEcheances({ stripe, supabase: fausseBase({ app_settings: [] }), aujourdhui: '2027-01-05', envoyer: async () => {} });
  assert.deepEqual(crees, []);
});

test('un plan arrêté ou une carte refusée ne redevient pas « en cours » par une recherche en retard', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }), etat = async () => (await suivi.lire(base)).get('pi_a').etat;
  const noter = (e, l) => suivi.noter(base, [suivi.resumer(PI('pi_a', e, l))]);
  const refus = [E('2027-01-05', 'refuse', { essais: 1, prochain: '2027-01-07' })];
  await noter('actif', [E('2027-01-05')]); await noter('actif', refus); assert.equal(await etat(), 'refuse');
  await noter('actif', [E('2027-01-05')]); assert.equal(await etat(), 'refuse');
  await noter('annule', [E('2027-01-05')]); assert.equal(await etat(), 'annule');
  await noter('actif', [E('2027-01-05')]); assert.equal(await etat(), 'annule');
});

test('écran Ventes : une commande en plusieurs fois sans trace est retrouvée chez Stripe, relu toutes les 10 minutes', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }), t0 = Date.parse('2027-01-01T10:00:00Z'), MIN = 60000;
  let lectures = 0, rate = false;
  const creer = () => ({ paymentIntents: { search: async () => { lectures++; if (rate) throw new Error('panne'); return { data: [PI('pi_vieux', 'actif', [E('2027-02-05'), E('2027-03-05')])], has_more: false }; } } });
  const etat = async t => (await suivi.aJour(base, creer, t)).get('pi_vieux');
  assert.deepEqual(await etat(t0), { etat: 'cours', suite: 0, reste: 20000, payes: 1, fois: 3 });
  assert.equal((await etat(t0 + 9 * MIN)).etat, 'cours'); assert.equal(lectures, 1, 'pas de nouvel appel avant 10 minutes');
  rate = true; assert.equal((await etat(t0 + 11 * MIN)).etat, 'cours', 'Stripe en panne : la trace connue'); assert.equal(lectures, 2);
  const vide = fausseBase({ app_settings: [] }, { reel: true });
  const muet = () => ({ paymentIntents: { search: () => new Promise(() => {}) } });
  assert.equal((await suivi.aJour(vide, muet, t0, 20)).size, 0, 'Stripe muet : les ventes s’affichent');
  assert.equal(vide.tables.app_settings.length, 0, 'relu à la prochaine ouverture');
});

test('base qui ne répond pas : la trace est abandonnée, le prélèvement continue', async () => {
  const muet = { from: () => { const c = new Proxy({}, { get: (_, k) => (k === 'then' ? () => {} : () => c) }); return c; } };
  const t0 = Date.now(); await suivi.noter(muet, [suivi.resumer(PI('pi_a', 'actif', [E('2027-01-05')]))], 50);
  assert.ok(Date.now() - t0 < 2000);
});

test('commande remboursée : ses billets « refunded » comptent comme remboursés', () => {
  const { commandes: [c] } = normaliser({ commandes: [{ id: 1, amount_total: 3000, quantity: 1 }], billets: [{ order_id: 1, ticket_id: 'x', status: 'refunded', ticket_tier_amount: 3000 }] });
  assert.deepEqual([c.annules, c.rembourse], [1, 3000]);
});
