// Webhook des billets : une adresse e-mail refusée ne fait pas tourner Stripe en boucle, un renvoi ne double aucun e-mail,
// une commission d'ambassadeur ratée est retentée, les prix et délais de l'admin ne sont jamais ignorés, les pass expirent.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
const SESSIONS = {};
fauxModule('stripe', function Stripe() {
  return { webhooks: { constructEvent: raw => JSON.parse(raw) }, checkout: { sessions: { retrieve: async id => SESSIONS[id] } } };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const CLES = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL'];
const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
const nettoyer = () => { for (const k of CLES) delete process.env[k]; };
const evenement = session => { SESSIONS[session.id] = { line_items: { data: [] }, payment_status: 'paid', ...session }; return { httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: session.id, payment_status: 'paid' } } }) }; };
const webhook = ev => require('../netlify/functions/stripe-webhook.js').handler(ev);
const muet = async f => { const e = console.error, l = console.log, w = console.warn; const notes = []; console.error = (...a) => notes.push(a.join(' ')); console.log = console.warn = () => {}; try { return [await f(), notes]; } finally { console.error = e; console.log = l; console.warn = w; } };
const COMMANDE = (id, o = {}) => ({ id, created: 1700000000, amount_total: 6000, metadata: {}, customer_details: { email: 'ada@example.com', name: 'Ada' }, line_items: { data: [{ quantity: 2, description: 'Welcome Party', amount_total: 6000, price: { product: { metadata: {} } } }] }, ...o });
const TABLES = (o = {}) => ({ event_orders: [], event_tickets: [], event_ticket_reservations: [], ambassador_applications: [], ambassador_sales: [], ...o });
/** Faux Resend : `reponses` = statut HTTP de chaque appel, dans l'ordre (200 ensuite). */
async function avecResend(reponses, f) {
  env(); const vrai = globalThis.fetch; const envois = [];
  globalThis.fetch = async (u, o) => {
    if (!String(u).includes('resend')) return new Response('[]', { status: 200 });
    const statut = reponses[envois.length] || 200; envois.push({ cle: o.headers['Idempotency-Key'], statut });
    return new Response(statut === 200 ? '{"id":"e"}' : '{"message":"refused"}', { status: statut });
  };
  try { return await f(envois); } finally { globalThis.fetch = vrai; nettoyer(); }
}

test('adresse e-mail refusée par le service d’envoi (422) : 200, erreur notée, Stripe ne tourne pas en boucle', async () => {
  const base = fausseBase(TABLES(), { reel: true }); utiliserBase(base);
  await avecResend([422], async () => {
    const [r, notes] = await muet(() => webhook(evenement(COMMANDE('cs_422'))));
    assert.equal(r.statusCode, 200);
    assert.equal(base.tables.event_tickets.length, 2, 'les billets existent');
    assert.match(base.tables.event_orders[0].ticket_email_error, /refused/);
    assert.ok(notes.some(n => /ticket email/i.test(n)), 'l’échec reste visible dans les journaux');
  });
});

test('panne passagère de l’envoi (500) : 500 pour que Stripe réessaie ; le renvoi ne double aucun e-mail', async () => {
  const base = fausseBase(TABLES(), { reel: true }); utiliserBase(base);
  await avecResend([200, 500], async envois => {
    const ev = evenement(COMMANDE('cs_500'));
    const [r1] = await muet(() => webhook(ev));
    assert.equal(r1.statusCode, 500);
    const [r2] = await muet(() => webhook(ev));
    assert.equal(r2.statusCode, 200);
    assert.equal(base.tables.event_tickets.length, 2);
    const cles = envois.map(e => e.cle);
    assert.ok(cles.every(Boolean), 'chaque envoi porte une clé anti-doublon');
    assert.equal(new Set(cles).size, 2, `une clé par billet, la même au renvoi (${cles.join(', ')})`);
    assert.equal(cles[0], cles[2], 'le billet déjà parti est renvoyé avec la même clé : le service ne l’envoie pas deux fois');
  });
});

test('commission d’ambassadeur en échec : 500 (Stripe réessaie), les billets ne sont envoyés qu’une fois, la vente finit enregistrée', async () => {
  const erreurs = { 'ambassador_sales:upsert': { message: 'panne' } };
  const base = fausseBase(TABLES({ ambassador_applications: [{ id: 'a1', status: 'approved', discount_code: 'KOFI10' }] }), { erreurs, reel: true }); utiliserBase(base);
  await avecResend([], async envois => {
    const ev = evenement(COMMANDE('cs_amb', { metadata: { referral_code: 'kofi10' } }));
    const [r1] = await muet(() => webhook(ev));
    assert.equal(r1.statusCode, 500);
    assert.equal(envois.length, 2, 'les billets partent quand même');
    delete erreurs['ambassador_sales:upsert'];
    const [r2] = await muet(() => webhook(ev));
    assert.equal(r2.statusCode, 200);
    assert.equal(envois.length, 2, 'aucun e-mail en double');
    assert.equal(base.tables.ambassador_sales.length, 1);
  });
});

test('recherche de l’ambassadeur en échec : erreur, jamais une vente perdue en silence', async () => {
  env();
  const { recordAmbassadorSale } = require('../netlify/functions/lib/process-checkout-session.js');
  utiliserBase(fausseBase(TABLES(), { erreurs: { 'ambassador_applications:select': { message: 'panne' } } }));
  try { await assert.rejects(recordAmbassadorSale({}, { id: 'cs_x', amount_total: 1000, created: 1700000000, metadata: { referral_code: 'kofi10' }, customer_details: {} }, { tickets: [] }), /ambassador/i); }
  finally { nettoyer(); }
});

// ── Prix et délais de l'admin ──
const dispo = require('../netlify/functions/lib/tier-availability.js');
test('prix de l’admin illisibles : erreur, jamais le prix d’origine à la place', async () => {
  const tables = { event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] };
  for (const cle of ['ticket_config_overrides:select', 'app_settings:select']) {
    const base = fausseBase(tables, { erreurs: { [cle]: { message: 'panne' } } });
    await assert.rejects(dispo.getAvailabilityForTicket(base, 'pt27_welcome_party'), e => /panne/.test(e.message), cle);
    await assert.rejects(dispo.listAvailability(base), e => /panne/.test(e.message), cle + ' (liste)');
  }
});

// ── Fin des pass et fuseau horaire ──
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const aLheure = (iso, f) => { mock.timers.enable({ apis: ['Date'], now: Date.parse(iso) }); try { return f(); } finally { mock.timers.reset(); } };
test('pass « June 5 - June 13, 2027 » : en vente pendant la semaine, fermé une fois la semaine finie', () => {
  const pass = catalogue.getTicketDefinition('pt27_pass_3');
  assert.match(pass.date, / - /, 'cas réel : une période');
  assert.equal(aLheure('2027-06-10T12:00:00Z', () => dispo.buildAvailability('pt27_pass_3', pass, [], [], new Map(), 0)).soldOut, false);
  assert.equal(aLheure('2027-06-15T12:00:00Z', () => dispo.buildAvailability('pt27_pass_3', pass, [], [], new Map(), 0)).soldOut, true);
});

test('soirée à Portimão : la fin se compte à l’heure du Portugal, pas de la côte Est', () => {
  const s = catalogue.getTicketDefinition('pt27_welcome_party');
  assert.match(s.location, /Portug|Portim/i); assert.match(s.time, /4 AM$/i, 'cas réel : finit à 4 h le 6 juin, heure de Lisbonne (3 h UTC)');
  assert.equal(aLheure('2027-06-06T02:30:00Z', () => dispo.buildAvailability('pt27_welcome_party', s, [], [], new Map(), 0)).soldOut, false, 'avant la fin');
  assert.equal(aLheure('2027-06-06T03:30:00Z', () => dispo.buildAvailability('pt27_welcome_party', s, [], [], new Map(), 0)).soldOut, true, 'après la fin');
});

test('commande gratuite (code à 100 %, « no_payment_required ») : billets créés et envoyés', async () => {
  const base = fausseBase(TABLES(), { reel: true }); utiliserBase(base);
  await avecResend([], async () => {
    const s = COMMANDE('cs_gratuit', { amount_total: 0, payment_status: 'no_payment_required', payment_intent: null });
    SESSIONS[s.id] = { line_items: { data: [] }, ...s };
    const ev = { httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: s.id, payment_status: 'no_payment_required' } } }) };
    const [r] = await muet(() => webhook(ev));
    assert.equal(r.statusCode, 200);
    assert.equal(base.tables.event_tickets.length, 2, 'les billets gratuits existent');
  });
});

test('séjour sans paiement (« no_payment_required ») : jamais marqué payé', async () => {
  const base = fausseBase(TABLES({ trip_bookings: [{ id: 'b1', payment_status: 'pending', price_per_person: 100, guest_count: 1, deposit_total: 100 }] }), { reel: true }); utiliserBase(base);
  await avecResend([], async () => {
    const s = { id: 'cs_trip0', amount_total: 0, payment_status: 'no_payment_required', payment_intent: null, metadata: { booking_type: 'trip', booking_id: 'b1' }, line_items: { data: [] } };
    SESSIONS[s.id] = s;
    const ev = { httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: s.id, payment_status: 'no_payment_required' } } }) };
    const [r] = await muet(() => webhook(ev));
    assert.equal(r.statusCode, 200);
    assert.equal(base.tables.trip_bookings[0].payment_status, 'pending');
  });
});

test('pixel Meta accepté : l’achat payé part aussi vers Meta par le serveur (même identifiant que le pixel), jamais sans accord', async () => {
  for (const [id, meta, attendu] of [['cs_meta_oui', { mk_meta: '1', mk_ip: '203.0.113.9', mk_ua: 'UA' }, 1], ['cs_meta_non', {}, 0]]) {
    const base = fausseBase(TABLES(), { reel: true }); utiliserBase(base);
    env(); process.env.META_CAPI_TOKEN = 'jeton';
    const vrai = globalThis.fetch, meta_ = [];
    globalThis.fetch = async (u, o) => {
      if (String(u).startsWith('https://graph.facebook.com/')) { meta_.push(JSON.parse(o.body)); return new Response('{}', { status: 200 }); }
      return new Response(String(u).includes('resend') ? '{"id":"e"}' : '[]', { status: 200 });
    };
    try {
      const [r] = await muet(() => webhook(evenement(COMMANDE(id, { metadata: meta }))));
      assert.equal(r.statusCode, 200);
      assert.equal(meta_.length, attendu, id);
      if (attendu) {
        assert.equal(meta_[0].data[0].event_id, id);
        assert.equal(meta_[0].data[0].custom_data.num_items, 2);
        assert.equal(meta_[0].data[0].custom_data.value, 60);
      }
    } finally { globalThis.fetch = vrai; nettoyer(); delete process.env.META_CAPI_TOKEN; }
  }
});
