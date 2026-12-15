// Réservation de séjour et demande de solde : pas de réservation à moitié enregistrée, pas de montant au-delà du solde.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const trips = require('../netlify/functions/lib/trips.js');

const sessions = [];
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_1', client_secret: 'sec', url: 'https://pay.test/cs_1' }; } } } };
});
function env() { process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; process.env.STRIPE_SECRET_KEY = 'sk'; process.env.STRIPE_PUBLISHABLE_KEY = 'pk'; sessions.length = 0; }
function nettoyer() { for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY']) delete process.env[k]; trips.oublierSejours(); }
// Date fixée avant la fin de Punta Cana 2026 : après, ce séjour n'est plus réservable.
async function sansReglage(f) { const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]'); mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-09-01T12:00:00Z') }); try { return await f(); } finally { mock.timers.reset(); globalThis.fetch = vrai; nettoyer(); } }
const invite = { firstName: 'Ada', email: 'ada@example.com', phone: '123456', country: 'US' };

test('réservation : invités non enregistrés → 500, aucun paiement ouvert, réservation retirée', async () => {
  env();
  const b = fausseBase({ trip_bookings: [], trip_booking_guests: [] }, { erreurs: { 'trip_booking_guests:insert': { message: 'panne' } } });
  utiliserBase(b);
  const r = await sansReglage(() => require('../netlify/functions/trip-booking-checkout.js').handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com' }, body: JSON.stringify({ tripId: 'PC2026', roomType: 'single', guests: [invite], currency: 'USD' }) }));
  assert.equal(r.statusCode, 500, r.body);
  assert.equal(sessions.length, 0);
  assert.equal(b.tables.trip_bookings.length, 0);
});

const RESA = { id: 'b1', booking_ref: 'PC2026-AB', trip_id: 'PC2026', room_type: 'single', payment_status: 'paid', price_per_person: 150000, guest_count: 2, deposit_total: 60000, balance_paid_total: 100000, primary_email: 'ada@example.com', primary_first_name: 'Ada' };
const demander = (corps, b) => { env(); utiliserBase(b); return sansReglage(() => require('../netlify/functions/admin-trip-balance-request.js').handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com', authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) })); };

test('demande de solde : montant par défaut = reste à payer (déjà versé déduit)', async () => {
  const r = await demander({ bookingRef: 'PC2026-AB' }, fausseBase({ trip_bookings: [{ ...RESA }] }));
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(JSON.parse(r.body).balanceTotal, 140000);
});

test('demande de solde : montant au-delà du reste à payer refusé (400), sans lien créé', async () => {
  const r = await demander({ bookingRef: 'PC2026-AB', customAmount: '1500' }, fausseBase({ trip_bookings: [{ ...RESA }] }));
  assert.equal(r.statusCode, 400, r.body);
  assert.equal(sessions.length, 0);
});

test('demande de solde : tout est déjà payé → 400', async () => {
  const r = await demander({ bookingRef: 'PC2026-AB' }, fausseBase({ trip_bookings: [{ ...RESA, balance_paid_total: 240000 }] }));
  assert.equal(r.statusCode, 400, r.body);
});

const reserver = (invites, b) => { env(); utiliserBase(b); return sansReglage(() => require('../netlify/functions/trip-booking-checkout.js').handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com' }, body: JSON.stringify({ tripId: 'PC2026', roomType: 'single', guests: invites, currency: 'USD' }) })); };

test('réservation : champ d’invité démesuré → 400, rien d’enregistré ni de paiement ouvert', async () => {
  for (const [champ, n] of [['firstName', 101], ['lastName', 101], ['email', 255], ['phone', 41], ['country', 101]]) {
    const b = fausseBase({ trip_bookings: [], trip_booking_guests: [] });
    const r = await reserver([{ ...invite, [champ]: (champ === 'email' ? '@x.co' : '') + 'a'.repeat(n) }], b);
    assert.equal(r.statusCode, 400, champ + ' ' + r.body);
    assert.equal(b.tables.trip_bookings.length, 0); assert.equal(sessions.length, 0);
  }
});

test('réservation : deux réservations au même instant ont des références différentes et non devinables', async () => {
  const b = fausseBase({ trip_bookings: [], trip_booking_guests: [] });
  const vrai = Date.now; Date.now = () => 1_800_000_000_000;
  try { await reserver([invite], b); await reserver([invite], b); } finally { Date.now = vrai; }
  const refs = b.tables.trip_bookings.map(x => x.booking_ref);
  assert.equal(refs.length, 2);
  assert.notEqual(refs[0], refs[1]);
  for (const ref of refs) assert.match(ref, /^PC2026-[A-Z0-9]{8}$/);
});
