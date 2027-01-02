// Argent des séjours : payé en entier, remboursé, lien de solde, réservation supprimée, relances, colocation, e-mail perdu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', PAUSE_LOTS_MS: '0' });
let sessions = {}, creees = [], fermees = [], fermer = async () => {};
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    paymentIntents: { retrieve: async id => ({ id, metadata: {} }), list: async () => ({ data: [] }), search: async () => ({ data: [] }) },
    checkout: { sessions: {
      create: async c => { creees.push(c); return { id: 'cs_neuf', url: 'https://checkout.stripe.com/neuf' }; },
      retrieve: async id => { if (!sessions[id]) throw Object.assign(new Error('No such session'), { statusCode: 404 }); return sessions[id]; },
      expire: async id => { await fermer(); fermees.push(id); return {}; },
    } },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { normaliser } = require('../netlify/functions/lib/ventes-tableau.js');
const { du } = require('../netlify/functions/lib/solde-sejour.js');
const trips = require('../netlify/functions/lib/trips.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const { comptes } = await import('../assets/admin/voyages.js');
const { tableau } = await import('../assets/admin/ventes-calc.js');

const ENV = { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'trips@makenaevents.com' };
const RESA = (o = {}) => ({ id: 'b1', booking_ref: 'AS2027-AB', trip_id: 'AS2027', room_type: 'shared', primary_email: 'ana@x.co', primary_first_name: 'Ana', payment_type: 'deposit', payment_status: 'paid', price_per_person: 85000, guest_count: 1, deposit_per_person: 20000, deposit_total: 20000, balance_paid_total: 0, balance_payment_status: 'unpaid', stripe_payment_intent_id: 'pi_dep', created_at: '2026-12-01T00:00:00Z', reminder_sent_at: null, ...o });
const TOTAL = (o = {}) => RESA({ payment_type: 'full', stripe_payment_intent_id: 'pi_full', balance_payment_status: 'paid', balance_paid_total: 65000, ...o });

/** Base, réseau et Stripe simulés ; `resend` : réponse de Resend. */
async function monde(tables, f, { resend = () => new Response('{"id":"e"}') } = {}) {
  Object.assign(process.env, ENV); sessions = {}; creees = []; fermees = []; fermer = async () => {};
  const base = fausseBase({ app_settings: [], event_orders: [], event_tickets: [], trip_booking_guests: [{ booking_id: 'b1', guest_number: 1, first_name: 'Ana', email: 'ana@x.co' }], ...tables }, { reel: true }); utiliserBase(base);
  const vrai = globalThis.fetch, envois = [], [log, err] = [console.log, console.error]; console.log = console.error = () => {};
  globalThis.fetch = async (u, o) => { if (String(u).includes('api.resend.com')) { envois.push(JSON.parse(o.body)); return resend(); } return new Response('[]'); };
  try { return await f({ base, envois, t: base.tables }); } finally { globalThis.fetch = vrai; Object.assign(console, { log, error: err }); emails.oublierEmails(); trips.oublierSejours(); for (const k of Object.keys(ENV)) delete process.env[k]; }
}
const webhook = (type, object) => require('../netlify/functions/stripe-webhook.js').handler({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type, data: { object } }) });
const admin = (nom, httpMethod, corps) => require(`../netlify/functions/${nom}.js`).handler({ httpMethod, headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : '' });
const rendre = (pi, montant, rendu, o = {}) => webhook('charge.refunded', { id: 'ch_' + pi, payment_intent: pi, amount: montant, amount_refunded: rendu, refunded: rendu === montant, currency: 'usd', metadata: {}, ...o });
const ligne = (b, rendus) => normaliser({ definitions: [], pages: [], sejours: {}, reservations: [b], rendusSejours: rendus }).voyages[0];

test('séjour payé en une fois : tout est payé, rien ne reste (Voyages et Ventes)', () => {
  const b = TOTAL(), c = comptes(b), v = ligne(b);
  assert.deepEqual([c.paye, c.reste], [85000, 0]);
  assert.deepEqual([v.paye, v.reste], [85000, 0]);
});

test('séjour remboursé en entier : plus actif, plus de solde demandé, plus compté dans les ventes', async () => {
  await monde({ trip_bookings: [RESA()] }, async ({ base, t }) => {
    assert.equal((await rendre('pi_dep', 20628, 20628)).statusCode, 200);
    const b = t.trip_bookings[0];
    assert.equal(b.payment_status, 'refunded');
    assert.equal(du(b), false);
    const rendus = await require('../netlify/functions/lib/rendus-sejour.js').lire(base), v = ligne(b, rendus);
    assert.deepEqual([v.paye, v.reste, v.statut], [0, 0, 'rendu']);
    const c = comptes({ ...b, rendu: rendus.get('b1') }); assert.deepEqual([c.paye, c.reste], [0, 0]);
    /* Stripe renvoie l'ancien événement du paiement : la réservation ne redevient pas payée */
    sessions.cs_1 = { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_dep', amount_total: 20628, currency: 'usd', line_items: { data: [] }, metadata: { booking_type: 'trip', booking_id: 'b1', booking_ref: 'AS2027-AB', payment_type: 'deposit' } };
    assert.equal((await webhook('checkout.session.completed', sessions.cs_1)).statusCode, 200);
    assert.equal(t.trip_bookings[0].payment_status, 'refunded');
  });
});

test('remboursement partiel d’un séjour : la réservation reste active, la somme rendue sort des ventes, le même événement ne compte qu’une fois', async () => {
  await monde({ trip_bookings: [TOTAL()] }, async ({ base, t }) => {
    await rendre('pi_full', 87500, 10000); await rendre('pi_full', 87500, 10000);
    assert.equal(t.trip_bookings[0].payment_status, 'paid');
    const rendus = await require('../netlify/functions/lib/rendus-sejour.js').lire(base), v = ligne(t.trip_bookings[0], rendus);
    assert.deepEqual([v.paye, v.reste], [75000, 0], 'un geste commercial n’est pas une somme à payer de nouveau');
  });
});

test('solde remboursé : retrouvé par son paiement parmi plusieurs, acompte gardé, aucun nouveau rappel de solde', async () => {
  await monde({ trip_bookings: [RESA({ balance_paid_total: 65000, balance_payment_status: 'paid', balance_stripe_payment_intent_id: 'pi_a,pi_b' })] }, async ({ base, t }) => {
    await rendre('pi_b', 50000, 50000);
    const b = t.trip_bookings[0], rendus = await require('../netlify/functions/lib/rendus-sejour.js').lire(base);
    assert.deepEqual([b.payment_status, du(b), rendus.get('b1')], ['paid', false, 50000]);
    assert.equal(ligne(b, rendus).paye, 35000);
  });
});

test('réservation jamais payée : rien « à encaisser » dans les ventes', () => {
  const donnees = { destinations: [], evenements: [], commandes: [], codes: [], voyages: [ligne(RESA()), ligne(RESA({ id: 'b2', payment_status: 'pending' }))] };
  const s = tableau(donnees, {}).arbre.find(a => a.id === 'voyages').enfants[0];
  assert.deepEqual([s.commandes, s.reste], [1, 65000]);
});

test('lien de solde de l’Admin : le lien ouvert est repris ou fermé, jamais deux paiements ouverts', async () => {
  const demander = (montant, session, o = {}) => monde({ trip_bookings: [RESA({ balance_stripe_session_id: 'cs_1' })] }, async () => {
    sessions.cs_1 = { id: 'cs_1', ...session }; if (o.fermer) fermer = o.fermer;
    const r = await admin('admin-trip-balance-request', 'POST', { bookingRef: 'AS2027-AB', customAmount: montant });
    return { r, corps: JSON.parse(r.body), creees: creees.length, fermees: [...fermees] };
  });
  const memes = await demander(650, { status: 'open', amount_total: 65000, url: 'https://checkout.stripe.com/un' });
  assert.deepEqual([memes.corps.checkoutUrl, memes.creees], ['https://checkout.stripe.com/un', 0]);
  const autre = await demander(100, { status: 'open', amount_total: 65000, url: 'https://checkout.stripe.com/un' });
  assert.deepEqual([autre.corps.checkoutUrl, autre.fermees, autre.creees], ['https://checkout.stripe.com/neuf', ['cs_1'], 1]);
  const paye = await demander(650, { status: 'complete', payment_status: 'paid', payment_intent: 'pi_z' });
  assert.deepEqual([paye.r.statusCode, paye.creees], [409, 0]);
  const refuse = await demander(100, { status: 'open', amount_total: 65000, url: 'x' }, { fermer: async () => { throw new Error('just paid'); } });
  assert.deepEqual([refuse.r.statusCode >= 400, refuse.creees], [true, 0]);
});

test('supprimer une réservation : sa page de paiement est fermée d’abord ; payée à l’instant ou Stripe muet, on ne supprime rien', async () => {
  const supprimer = (session, o = {}) => monde({ trip_bookings: [RESA({ payment_status: o.statut || 'pending', stripe_session_id: 'cs_1' })] }, async ({ t }) => {
    if (session) sessions.cs_1 = { id: 'cs_1', ...session }; if (o.fermer) fermer = o.fermer;
    const r = await admin('admin-delete-trip-booking', 'DELETE', { bookingId: 'b1' });
    return [r.statusCode, t.trip_bookings.length, [...fermees]];
  });
  assert.deepEqual(await supprimer({ status: 'open', payment_status: 'unpaid' }), [200, 0, ['cs_1']]);
  assert.deepEqual(await supprimer({ status: 'expired', payment_status: 'unpaid' }), [200, 0, []]);
  assert.deepEqual(await supprimer(null), [200, 0, []], 'session inconnue de Stripe');
  assert.deepEqual(await supprimer({ status: 'complete', payment_status: 'paid' }), [409, 1, []]);
  assert.deepEqual(await supprimer({ status: 'open', payment_status: 'unpaid' }, { fermer: async () => { throw new Error('just paid'); } }), [503, 1, []]);
  assert.deepEqual(await supprimer({ status: 'complete', payment_status: 'paid' }, { statut: 'refunded' }), [400, 1, []], 'remboursée : l’historique reste');
});

test('relances à tous : ni celui qui a payé une autre réservation, ni un séjour fini ou masqué, une seule par personne', async () => {
  const p = (id, email, o = {}) => RESA({ id, booking_ref: id, primary_email: email, payment_status: 'pending', created_at: '2026-12-01T00:00:0' + id.at(-1) + 'Z', ...o });
  const lignes = [p('r1', 'paye@x.co'), RESA({ id: 'r2', primary_email: 'Paye@x.co' }), p('r3', 'fini@x.co', { trip_id: 'PC2026', room_type: 'single' }), p('r4', 'deux@x.co'), p('r5', 'deux@x.co'), p('r6', 'ok@x.co')];
  await monde({ trip_bookings: lignes }, async ({ envois, t }) => {
    /* le séjour AS2027 reste à venir quelle que soit la date du jour */
    trips.TRIP_CONFIGS.AS2027.endsOn = '2999-01-01';
    const liste = JSON.parse((await admin('admin-send-reminder', 'GET')).body).bookings;
    assert.deepEqual(liste.filter(b => b.relance).map(b => b.id).sort(), ['r5', 'r6']);
    const r = JSON.parse((await admin('admin-send-reminder', 'POST', {})).body);
    assert.equal(r.total, 2);
    assert.deepEqual(envois.flat().map(m => m.to).sort(), ['deux@x.co', 'ok@x.co']);
    assert.ok(t.trip_bookings.find(b => b.id === 'r5').reminder_sent_at);
  }, { resend: () => new Response('{"data":[]}') });
});

test('seul dans une chambre partagée : la recherche de colocataire est notée par le serveur', async () => {
  const reserver = (roomType, n) => monde({ trip_bookings: [] }, async ({ t }) => {
    trips.TRIP_CONFIGS.AS2027.endsOn = '2999-01-01';
    const guests = Array.from({ length: n }, (_, i) => ({ firstName: 'A' + i, email: `a${i}@x.co`, phone: '1', country: 'US' }));
    const r = await require('../netlify/functions/trip-booking-checkout.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ tripId: 'AS2027', roomType, guestCount: n, guests, paymentType: 'deposit', needsRoommate: false }) });
    assert.equal(r.statusCode, 200, r.body);
    return t.trip_bookings[0].needs_roommate;
  });
  assert.equal(await reserver('shared', 1), true);
  assert.equal(await reserver('shared', 2), false);
  assert.equal(await reserver('private', 1), false);
});

test('confirmation de séjour pas partie : le paiement est gardé et le propriétaire est prévenu (référence, jamais l’adresse)', async () => {
  await monde({ trip_bookings: [RESA({ payment_status: 'pending', stripe_payment_intent_id: null })] }, async ({ t }) => {
    sessions.cs_1 = { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_dep', amount_total: 20628, currency: 'usd', line_items: { data: [] }, metadata: { booking_type: 'trip', booking_id: 'b1', booking_ref: 'AS2027-AB', payment_type: 'deposit' } };
    assert.equal((await webhook('checkout.session.completed', sessions.cs_1)).statusCode, 200);
    assert.equal(t.trip_bookings[0].payment_status, 'paid');
    const note = t.app_settings.find(l => l.key === 'site:incident:sejour');
    assert.match(note?.value || '', /AS2027-AB/); assert.doesNotMatch(note.value, /@/);
  }, { resend: () => new Response('non', { status: 500 }) });
});

test('solde : réglages des séjours illisibles, aucun paiement ouvert', async () => {
  const { traiter } = require('../netlify/functions/solde-payer.js'), { lienSolde } = require('../netlify/functions/lib/solde-sejour.js');
  const env = { UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123', STRIPE_SECRET_KEY: 'sk', SITE_URL: 'https://makenaevents.com' }, q = Object.fromEntries(new URL(lienSolde('AS2027-AB', 'https://makenaevents.com', env)).searchParams);
  await monde({ trip_bookings: [RESA()] }, async ({ base }) => {
    const r = await traiter({ httpMethod: 'POST', headers: {}, queryStringParameters: q }, { env, getSupabase: () => base, charger: async () => false });
    assert.deepEqual([r.statusCode, creees.length], [503, 0]);
  });
});
