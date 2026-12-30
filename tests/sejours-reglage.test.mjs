// Séjours modifiables dans l'admin (app_settings « site:sejours ») : prix, chambres, acompte, noms Stripe, textes des e-mails.
// Les valeurs du code restent la base : base en panne ou réglage absent → rien ne change.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const trips = require('../netlify/functions/lib/trips.js');

const sessions = [];
let stripeEnPanne = false;
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: { create: async s => { if (stripeEnPanne) throw new Error('stripe down'); sessions.push(s); return { id: 'cs_1', client_secret: 'sec', url: 'https://pay.test/cs_1' }; } } } };
});

const avecDefauts = modif => trips.DEFAUTS_SEJOURS.map(s => (s.code === modif.code ? { ...s, ...modif } : s));
const NOUVEAU = {
  code: 'LA2027', nom: 'Los Angeles 2027', produit: 'Makena LA 2027', destination: 'Los Angeles', hebergement: 'Villa', dates: 'May 1–5, 2027',
  acompte: 300, page_retour: 'los-angeles-2027', colocation: false, nombre_choisi: false, personnes_max: 4,
  chambres: [{ id: 'villa', libelle: 'Villa Room (2 guests)', libelle_colocation: '', personnes: 2, prix: 1500 }],
  solde_produit: 'LA 2027 — {room} (Balance)', solde_page: 'los-angeles-2027',
};

function env() { process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; process.env.STRIPE_SECRET_KEY = 'sk'; process.env.STRIPE_PUBLISHABLE_KEY = 'pk'; }
function nettoyer() { for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY']) delete process.env[k]; trips.oublierSejours(); }
function reglage(valeur) {
  const vrai = globalThis.fetch;
  globalThis.fetch = async u => new Response(JSON.stringify(String(u).includes('site%3Asejours') && valeur ? [{ value: JSON.stringify(valeur) }] : []), { status: 200 });
  return () => { globalThis.fetch = vrai; };
}

test('valeurs du code par défaut : rien ne change sans réglage', () => {
  trips.oublierSejours();
  assert.equal(trips.TRIP_CONFIGS.PC2026.rooms.double.pricePerPerson, 79900);
  assert.equal(trips.TRIP_CONFIGS.AS2027.depositPerPerson, 20000);
  assert.equal(trips.configEmail('AS2027').tripName, 'Stay & Slay 2027 · Afriskii x Makena');
});

test('réglage appliqué : prix modifié, séjour ajouté, entrée invalide ignorée, séjours du code gardés', () => {
  trips.appliquerSejours({ sejours: [{ ...avecDefauts({ code: 'PC2026' })[0], chambres: [{ id: 'double', libelle: 'Double', personnes: 2, prix: 850 }] }, NOUVEAU, { code: 'x' }] });
  assert.equal(trips.TRIP_CONFIGS.PC2026.rooms.double.pricePerPerson, 85000);
  assert.equal(trips.TRIP_CONFIGS.PC2026.rooms.triple, undefined);
  assert.equal(trips.TRIP_CONFIGS.LA2027.depositPerPerson, 30000);
  assert.equal(trips.TRIP_CONFIGS.LA2027.rooms.villa.guestCount, 2);
  assert.ok(trips.TRIP_CONFIGS.AS2027, 'séjour du code absent du réglage : gardé');
  assert.equal(trips.configEmail('LA2027').roomLabels.villa(false), 'Villa Room (2 guests)');
  trips.oublierSejours();
  assert.equal(trips.TRIP_CONFIGS.LA2027, undefined);
});

let derniereBase;
async function reserver(corps, valeur, le = '2026-09-01T12:00:00Z') {
  env(); sessions.length = 0;
  derniereBase = fausseBase({ trip_bookings: [], trip_booking_guests: [] }); utiliserBase(derniereBase);
  const remettre = reglage(valeur);
  mock.timers.enable({ apis: ['Date'], now: Date.parse(le) });
  const err = console.error; console.error = () => {};
  try {
    const { handler } = require('../netlify/functions/trip-booking-checkout.js');
    return await handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com' }, body: JSON.stringify(corps) });
  } finally { console.error = err; mock.timers.reset(); remettre(); nettoyer(); }
}
const invite = { firstName: 'Ada', email: 'ada@example.com', phone: '123456', country: 'US' };

test('paiement : prix et nom du produit lus dans le réglage', async () => {
  const r = await reserver({ tripId: 'LA2027', roomType: 'villa', guests: [invite, { firstName: 'Bo', email: 'bo@example.com' }], currency: 'USD' }, { sejours: [NOUVEAU] });
  assert.equal(r.statusCode, 200, r.body);
  const ligne = sessions[0].line_items[0];
  assert.equal(ligne.price_data.unit_amount, 30000);
  assert.equal(ligne.price_data.product_data.name, 'Makena LA 2027 — Villa Room (2 guests)');
  assert.match(sessions[0].return_url, /^https:\/\/makenaevents\.com\/los-angeles-2027\?booking=success/);
});

test('paiement : séjour inconnu refusé (400), sans séjour : Punta Cana comme avant', async () => {
  const r = await reserver({ tripId: 'ZZ9', roomType: 'villa', guests: [invite] });
  assert.equal(r.statusCode, 400, r.body);
  const r2 = await reserver({ roomType: 'single', guests: [invite], currency: 'USD' });
  assert.equal(r2.statusCode, 200, r2.body);
  assert.equal(sessions[0].line_items[0].price_data.unit_amount, 25000);
});

test('demande de solde : nom du produit et page de retour lus dans le réglage', async () => {
  env(); sessions.length = 0;
  utiliserBase(fausseBase({ trip_bookings: [{ id: 'b1', booking_ref: 'LA2027-AB', trip_id: 'LA2027', room_type: 'villa', payment_status: 'paid', price_per_person: 150000, guest_count: 2, deposit_total: 60000, primary_email: 'ada@example.com', primary_first_name: 'Ada' }] }));
  const remettre = reglage({ sejours: [NOUVEAU] });
  try {
    const { handler } = require('../netlify/functions/admin-trip-balance-request.js');
    const r = await handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com', authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ bookingRef: 'la2027-ab' }) });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(sessions[0].line_items[0].price_data.product_data.name, 'LA 2027 — Villa Room (2 guests) (Balance)');
    assert.match(sessions[0].success_url, /\/los-angeles-2027\?balance=success/);
  } finally { remettre(); nettoyer(); }
});

test('page de réservation : prix du réglage affiché (même source que le paiement), séjour ajouté accepté', async () => {
  const { default: page } = await import('../netlify/functions/page.mjs');
  const AS = trips.DEFAUTS_SEJOURS.find(s => s.code === 'AS2027');
  const reg = { sejours: [{ ...AS, chambres: AS.chambres.map(c => (c.id === 'shared' ? { ...c, prix: 999 } : c)) }] };
  const lire = async k => (k === 'site:sejours' ? JSON.stringify(reg) : null);
  try {
    const h = await (await page(new Request('https://makenaevents.com/afriskii-snow-escape'), {}, lire)).text();
    assert.match(h, /\$999/);
    assert.match(h, /"prix":99900/, 'données du script de réservation');
  } finally { trips.oublierSejours(); }
  const { schema } = await import('../netlify/functions/lib/site/modeles/reservation.mjs');
  const { valider } = await import('../netlify/functions/lib/site/champs.mjs');
  const c = schema.find(x => x.cle === 'sejour');
  assert.equal(valider([c], { sejour: 'LA2027' }).ok, true, 'un code de séjour ajouté dans l’admin est accepté');
});

test('paiement : séjours illisibles au démarrage → 503 (jamais un prix différent de la page) ; chambre « constructor » refusée', async () => {
  env(); trips.oublierSejours(); sessions.length = 0;
  utiliserBase(fausseBase({ trip_bookings: [], trip_booking_guests: [] }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => new Response('panne', { status: 500 });
  try {
    const { handler } = require('../netlify/functions/trip-booking-checkout.js');
    const r = await handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com' }, body: JSON.stringify({ tripId: 'PC2026', roomType: 'single', guests: [invite] }) });
    assert.equal(r.statusCode, 503, r.body);
    assert.equal(sessions.length, 0);
  } finally { globalThis.fetch = vrai; nettoyer(); }
  const r2 = await reserver({ tripId: 'PC2026', roomType: 'constructor', guests: [invite] });
  assert.equal(r2.statusCode, 400, r2.body);
});

test('séjour terminé : plus réservable (Punta Cana 2026 après le 15 novembre), aucune réservation ni session créée', async () => {
  const r = await reserver({ tripId: 'PC2026', roomType: 'single', guests: [invite], currency: 'USD' }, null, '2026-12-11T12:00:00Z');
  assert.equal(r.statusCode, 410, r.body);
  assert.match(JSON.parse(r.body).error, /ended|over/i);
  assert.equal(sessions.length, 0);
  assert.equal(derniereBase.tables.trip_bookings.length, 0);
  const sansCode = await reserver({ roomType: 'single', guests: [invite], currency: 'USD' }, null, '2026-12-11T12:00:00Z');
  assert.equal(sansCode.statusCode, 410, 'ancienne page sans code de séjour : même refus');
  const dernierJour = await reserver({ tripId: 'PC2026', roomType: 'single', guests: [invite], currency: 'USD' }, null, '2026-11-15T12:00:00Z');
  assert.equal(dernierJour.statusCode, 200, dernierJour.body);
});

test('séjour ajouté dans l’admin avec une date de fin : refusé après, accepté avant ; sans date : toujours réservable', async () => {
  const corps = { tripId: 'LA2027', roomType: 'villa', guests: [invite, { firstName: 'Bo', email: 'bo@example.com' }], currency: 'USD' };
  const avec = { sejours: [{ ...NOUVEAU, fin: '2027-05-05' }] };
  assert.equal((await reserver(corps, avec, '2027-05-01T12:00:00Z')).statusCode, 200);
  assert.equal((await reserver(corps, avec, '2027-05-07T12:00:00Z')).statusCode, 410);
  assert.equal((await reserver(corps, { sejours: [NOUVEAU] }, '2030-01-01T12:00:00Z')).statusCode, 200);
});

test('Stripe en panne au moment de payer : la réservation en attente et ses invités sont retirés (pas de réservation orpheline)', async () => {
  stripeEnPanne = true;
  try {
    const r = await reserver({ tripId: 'LA2027', roomType: 'villa', guests: [invite, { firstName: 'Bo', email: 'bo@example.com' }], currency: 'USD' }, { sejours: [NOUVEAU] });
    assert.equal(r.statusCode, 500, r.body);
    assert.equal(derniereBase.tables.trip_bookings.length, 0);
    assert.equal(derniereBase.tables.trip_booking_guests.length, 0);
  } finally { stripeEnPanne = false; }
});

test('séjour masqué dans l’admin : plus réservable, ses e-mails et son solde restent lisibles', async () => {
  const r = await reserver({ tripId: 'LA2027', roomType: 'villa', guests: [{ firstName: 'A', email: 'a@x.co', phone: '1', country: 'US' }, { firstName: 'B', email: 'b@x.co' }] }, { sejours: [{ ...NOUVEAU, masque: true }] });
  assert.equal(r.statusCode ?? r.statut ?? r.r?.statusCode, 410);
  assert.equal(sessions.length, 0);
  trips.appliquerSejours({ sejours: [{ ...NOUVEAU, masque: true }] });
  assert.equal(trips.configEmail('LA2027').tripName, 'Los Angeles 2027');
  trips.oublierSejours();
});
