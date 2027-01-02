// Un panier de plusieurs soirées : chaque soirée a ses billets et sa part d'argent dans Ventes, et la commande sort
// dans la liste à rembourser de chacune. Un remboursement retire aussi la commission et la soirée offerte à un parrain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { tableau } from '../assets/admin/ventes-calc.js';
import * as calc from '../assets/admin/ventes-dash-calc.js';
const { remplissage, anneaux, resteSoiree } = calc;


const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', STRIPE_SECRET_KEY: 'sk_test' });
fauxModule('stripe', function Stripe() { return { paymentIntents: { retrieve: async () => ({ latest_charge: { amount_refunded: 0 } }) } }; });
globalThis.fetch = async () => new Response('[]', { status: 200 });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { listTicketDefinitions } = require('../netlify/functions/lib/ticket-catalog.js');
const { normaliser } = require('../netlify/functions/lib/ventes-tableau.js');
const defs = listTicketDefinitions(), def = id => defs.find(d => d.id === id);
const W = def('pt27_welcome_party'), R = def('pt27_red_flag_party'), P3 = defs.find(d => d.name === '3X Access Pass · Portimao 2027');
const billets = (d, n, plus = {}) => Array.from({ length: n }, (_, i) => ({ order_id: 'o1', ticket_code: `${d.id}-${i}`, ticket_id: d.id, event_name: d.name, event_date: d.date, ticket_tier_name: d.tiers[0].name, ticket_tier_id: d.tiers[0].id, ticket_tier_amount: 1500, status: 'valid', ...plus }));
const commande = (noms, montant, quantity, plus = {}) => ({ id: 'o1', stripe_session_id: 'cs_1', stripe_payment_intent_id: 'pi_1', payment_status: 'paid', amount_total: montant, currency: 'eur', quantity, event_name: noms, purchased_at: '2027-01-02T00:00:00Z', customer_email: 'a@x.co', ...plus });
const entete = { authorization: 'Bearer ' + createAdminToken('lea') };
const lireCommandes = async (eventId, tables) => {
  utiliserBase(fausseBase(tables));
  const r = await require('../netlify/functions/admin-event-orders.js').handler({ httpMethod: 'GET', headers: entete, queryStringParameters: { eventId } });
  assert.equal(r.statusCode, 200, r.body); return JSON.parse(r.body);
};

test('Ventes : 1 place Welcome et 3 places Red Flag payées ensemble vont chacune à leur soirée', () => {
  const d = normaliser({ definitions: defs, commandes: [commande(`${W.name}, ${R.name}`, 6001, 4)], billets: [...billets(W, 1), ...billets(R, 3, {})] });
  const vu = id => remplissage(d.evenements, d.commandes, { auj: '2027-01-02' }).find(x => x.id === id);
  assert.deepEqual([vu(W.id).vendus, vu(R.id).vendus], [1, 3]);
  assert.equal(vu(W.id).encaisse + vu(R.id).encaisse, 6001, 'aucun centime perdu');
  const t = tableau(d), s = id => t.soirees.find(x => x.id === id);
  assert.deepEqual([s(W.id).billets, s(R.id).billets, t.totaux.commandes, t.totaux.encaisse.eur], [1, 3, 1, 6001]);
  const feuilles = anneaux(t.commandes, d.evenements, d.destinations).enfants.flatMap(x => x.enfants).flatMap(x => x.enfants).map(x => x.id).sort();
  assert.deepEqual(feuilles, [R.id, W.id].sort());
  const f = tableau(d, { evenement: R.id });
  assert.equal(f.totaux.commandes, 1, 'filtre sur la 2e soirée : la commande est trouvée');
  assert.equal(f.totaux.billets, 3); assert.equal(f.totaux.encaisse.eur, s(R.id).encaisse.eur);
  assert.equal(f.commandes[0].entiere.montant, 6001, 'la fiche montre la commande entière');
});

test('Ventes : pass et billet simple dans le même panier, chacun à sa part', () => {
  const choix = [W, R, def('pt27_sunday_funday')], palier = P3.tiers[0];
  const duPass = choix.flatMap(d => billets(d, 1, { ticket_tier_id: palier.id, ticket_tier_name: palier.name, ticket_tier_amount: palier.amount, ticket_code: 'x' + d.id }));
  const d = normaliser({ definitions: defs, commandes: [commande(`${P3.name}, ${R.name}`, palier.amount + R.tiers[0].amount, 2)], billets: [...duPass, ...billets(R, 1, { ticket_tier_amount: R.tiers[0].amount })] });
  const s = id => tableau(d).soirees.find(x => x.id === id);
  assert.deepEqual([s(P3.id).billets, s(P3.id).encaisse.eur, s(R.id).billets, s(R.id).encaisse.eur], [1, palier.amount, 1, R.tiers[0].amount]);
});

test('Remboursé en dollars : converti comme le reste', () => {
  const d = { destinations: [], evenements: [], codes: [], voyages: [], taux: { usd: 1, eur: 0.5 }, commandes: [{ id: 'a', date: '2027-01-01', montant: 1000, rembourse: 1000, remise: 0, devise: 'usd', quantite: 1, evenement: 'x' }] };
  assert.equal(tableau(d, { devise: 'eur' }).commandes[0].rembourse, 500);
});

test('Soirée annulée : le panier de plusieurs soirées est dans la liste, pour sa part seulement', async () => {
  const tables = () => ({ event_orders: [commande(`${W.name}, ${R.name}`, 6000, 4), { ...commande(`${W.name}, ${W.name}`, 3000, 2), id: 'o2', stripe_payment_intent_id: 'pi_2' }], event_tickets: [...billets(W, 1), ...billets(R, 3), ...billets(W, 2).map(b => ({ ...b, order_id: 'o2' }))] });
  const r = await lireCommandes(R.id, tables());
  assert.deepEqual(r.partialRefundOrders.map(o => [o.id, o.refundAmount]), [['o1', 4500]]);
  const w = await lireCommandes(W.id, tables());
  assert.deepEqual(w.partialRefundOrders.map(o => [o.id, o.refundAmount]), [['o1', 1500]]);
  assert.deepEqual(w.fullRefundOrders.map(o => o.id), ['o2'], 'deux prix de la même soirée : toute la commande');
});

test('Une autre soirée du panier déjà remboursée ne réduit pas ce qui est dû pour celle-ci', () => {
  const o = { amount_total: 6000, amountRefunded: 1500, refundAmount: 4500, refundType: 'partial', remboursements: [{ montant: 1500, soiree: W.id }] };
  assert.equal(resteSoiree(o, R.id), 4500);
  assert.equal(resteSoiree(o, W.id), 3000);
  assert.equal(resteSoiree({ ...o, remboursements: [] }, R.id), 3000, 'remboursé sans savoir pour quoi : déduit, par prudence');
});

test('Annuler un pass pris avec un autre billet : seuls les billets du pass tombent', async () => {
  const palier = P3.tiers[0], duPass = [W, R].flatMap(d => billets(d, 1, { ticket_tier_id: palier.id, ticket_tier_name: palier.name, ticket_tier_amount: palier.amount, ticket_code: 'p-' + d.id }));
  const base = fausseBase({ event_orders: [commande(`${P3.name}, ${R.name}`, 9000, 2)], event_tickets: [...duPass, ...billets(R, 1, { ticket_tier_amount: R.tiers[0].amount })], event_ticket_reservations: [], app_settings: [] });
  const n = await require('../netlify/functions/lib/remboursement.js').annulerBilletsRembourses(base, { paymentIntentId: 'pi_1', ticketId: P3.id });
  assert.equal(n, 2); assert.equal(base.tables.event_tickets.find(b => b.ticket_code === `${R.id}-0`).status, 'valid');
});

test('Ambassadeur : une vente remboursée ne donne plus ni billet ni commission', async () => {
  const vente = (session, montant, n) => ({ id: session, ambassador_id: 'a1', discount_code: 'KOFI10', stripe_session_id: session, tickets_count: n, amount_paid_cents: montant, purchased_at: '2027-01-01' });
  utiliserBase(fausseBase({ ambassador_applications: [{ id: 'a1', status: 'approved' }], ambassador_sales: [vente('cs_1', 3000, 2), vente('cs_2', 6000, 2), vente('manual_1', 1000, 1)],
    event_orders: [commande(W.name, 3000, 2), { ...commande(W.name, 6000, 2), id: 'o2', stripe_session_id: 'cs_2' }],
    event_tickets: [...billets(W, 2, { status: 'refunded' }), ...billets(W, 1).map(b => ({ ...b, order_id: 'o2' })), ...billets(W, 1, { status: 'refunded' }).map(b => ({ ...b, order_id: 'o2' }))] }));
  const r = await require('../netlify/functions/admin-ambassadors.js').handler({ httpMethod: 'GET', headers: entete });
  const a = JSON.parse(r.body).ambassadors[0];
  assert.deepEqual([a.tickets_sold, a.total_revenue_cents, a.commission_earned_cents], [2, 4000, 200]);
  assert.equal(a.sales.find(s => s.stripe_session_id === 'cs_1').refunded_cents, 3000);
});

test('Invitation : les amis remboursés ne comptent plus, le code offert ne marche plus', async () => {
  const inv = require('../netlify/functions/lib/invitations.js');
  const ligne = (key, v) => ({ key, value: JSON.stringify(v) });
  const base = fausseBase({ event_orders: [commande(W.name, 6000, 4)], event_tickets: billets(W, 4), event_ticket_reservations: [],
    app_settings: [ligne('site:invitations', { actif: true, seuil: 4 }), ligne('site:invit-vente:abcdefgh:cs_1', { n: 4, email: 'a@x.co' }), ligne('site:invit-cadeau:FREE-AAAAAA', { parrain: 'abcdefgh', email: 'p@x.co', k: 1, offertes: 1 })] }, { reel: true });
  assert.ok(await inv.trouverCadeau(base, 'FREE-AAAAAA'));
  await require('../netlify/functions/lib/remboursement.js').annulerBilletsRembourses(base, { paymentIntentId: 'pi_1' });
  assert.equal(JSON.parse(base.tables.app_settings.find(l => l.key.includes('cs_1')).value).n, 0);
  assert.equal(await inv.trouverCadeau(base, 'FREE-AAAAAA'), null);
  base.tables.app_settings.push(ligne('site:invit-vente:abcdefgh:cs_9', { n: 4 }));
  assert.ok(await inv.trouverCadeau(base, 'FREE-AAAAAA'), 'de nouveaux amis : il marche de nouveau');
});

test('Plus de 1000 commandes pour une soirée : aucune ne manque à rembourser', async () => {
  const id = 'dc_all_white_boat_party', event_name = def(id).name;
  utiliserBase(fausseBase({ event_orders: Array.from({ length: 1003 }, (_, i) => ({ id: 'o' + i, event_name, payment_status: 'paid', amount_total: 8000 })) }, { plafond: 1000 }));
  const r = await require('../netlify/functions/admin-event-orders.js').handler({ httpMethod: 'GET', headers: entete, queryStringParameters: { eventId: id } });
  assert.equal(JSON.parse(r.body).fullRefundOrders.length, 1003);
});
