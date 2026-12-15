// Données de test de tout l'admin : réponses simulées des fonctions Netlify et base remplie (comptes, codes promo),
// pour voir chaque écran plein (Ventes, Commandes, Billets, Voyages, Ambassadeurs, Codes, Comptes, Scan).
import { createRequire } from 'node:module';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const comptes = require('../netlify/functions/lib/comptes.js');
const promo = require('../netlify/functions/lib/codes-promo.js');

const json = corps => ({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) });
const ilYa = j => new Date(Date.now() - j * 86400000).toISOString();
const VIEUX = '2026-01-01T10:00:00Z';

const palier = (id, name, prix, cap, v, active = false) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false, vendues: v, active, epuisee: v >= cap });
export const BILLETS = [
  { id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', catalogue: true, retirees: [], tiers: [palier('tier_1', 'Community Release', 1500, 20, 20), palier('tier_2', 'Early Bird', 2000, 100, 37, true), palier('tier_3', 'First Release', 2500, 100, 0)] },
  { id: 'pt27_boat_party', name: 'Boat Party', date: 'June 6, 2027', currency: 'eur', catalogue: true, retirees: [], tiers: [palier('tier_1', 'Early Bird', 3500, 50, 12, true), palier('tier_2', 'Second Release', 4500, 80, 0)] },
  { id: 'dc_welcome_party', name: 'DC Welcome Party', date: 'September 4, 2027', currency: 'usd', catalogue: true, retirees: [], tiers: [palier('tier_1', 'General Admission', 5000, 200, 64, true)] },
];

const EVENEMENTS = [
  { id: 'pt27_welcome_party', nom: 'Welcome Party', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Community Release', montant: 1500, capacite: 20 }, { nom: 'Early Bird', montant: 2000, capacite: 100 }] },
  { id: 'pt27_boat_party', nom: 'Boat Party', date: '2027-06-06', annee: '2027', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early Bird', montant: 3500, capacite: 50 }] },
  { id: 'pt27_vip', nom: 'VIP Infinite', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
  { id: 'dc_welcome_party', nom: 'DC Welcome Party', date: '2027-09-04', annee: '2027', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'General Admission', montant: 5000, capacite: 200 }] },
];
const NOMS = ['Ana Lima', 'Bo Kwame', 'Cy Mensah', 'Di Owusu', 'Efua Boateng', 'Kofi Asante', 'Yaw Darko', 'Abena Osei', 'Kojo Appiah', 'Ama Serwaa', 'Nana Yeboah', 'Esi Badu'];
const COMMANDES = NOMS.map((nom, i) => {
  const ev = EVENEMENTS[i % EVENEMENTS.length]; const q = 1 + (i % 3); const pu = ev.prix[0].montant;
  return { id: 'c' + i, date: ilYa(i * 3), nom, email: nom.split(' ')[0].toLowerCase() + '@x.io', montant: pu * q, devise: ev.devise, quantite: q, reelle: q, evenement: ev.id, soiree: ev.nom,
    code: i % 4 === 0 ? 'ANA10' : '', remise: i % 4 === 0 ? Math.round(pu * q / 10) : 0, releases: [{ nom: ev.prix[0].nom, n: q }], scannes: i % 2, annules: 0, rembourse: 0, paiement: 'pi_' + i };
});
const TABLEAU = { destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }], evenements: EVENEMENTS, commandes: COMMANDES, voyages: [],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }], taux: { usd: 1, eur: 0.8 } };
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'eur' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };

const RESAS = [
  { id: 'b1', booking_ref: 'MK-PC-0001', trip_id: 'PC2026', room_type: 'double', guest_count: 2, price_per_person: 150000, payment_status: 'paid', deposit_total: 50000, balance_payment_status: null,
    primary_first_name: 'Ama', primary_last_name: 'Owusu', primary_email: 'ama@x.com', primary_phone: '+1 555', primary_country: 'US', needs_roommate: true, created_at: VIEUX, paid_at: VIEUX,
    guests: [{ guest_number: 1, first_name: 'Ama', last_name: 'Owusu', email: 'ama@x.com' }, { guest_number: 2, first_name: 'Kofi', last_name: 'Mensah', email: 'kofi@x.com' }] },
  { id: 'b2', booking_ref: 'MK-PC-0002', trip_id: 'PC2026', room_type: 'single', guest_count: 1, price_per_person: 200000, payment_status: 'pending', primary_first_name: 'Kojo', primary_last_name: 'Badu', primary_email: 'kojo@x.com', created_at: VIEUX, guests: [] },
  { id: 'b3', booking_ref: 'MK-PC-0003', trip_id: 'PC2026', room_type: 'triple', guest_count: 3, price_per_person: 100000, payment_status: 'paid', deposit_total: 100000, balance_payment_status: 'paid', balance_paid_total: 200000,
    primary_first_name: 'Efua', primary_last_name: 'Kyei', primary_email: 'efua@x.com', created_at: VIEUX, guests: [] },
];

const AMB = [
  { id: 'a1', first_name: 'Ama', last_name: 'Owusu', email: 'ama@x.com', instagram_handle: 'ama', city: 'DC', why: 'Love it', how_heard: 'IG', status: 'pending', tier: 'scout', tickets_sold: 0, commission_earned_cents: 0, total_revenue_cents: 0, created_at: VIEUX, sales: [] },
  { id: 'a2', first_name: 'Kofi', last_name: 'Mensah', email: 'kofi@x.com', status: 'approved', discount_code: 'KOFI10', tier: 'scout', tickets_sold: 4, commission_earned_cents: 1600, total_revenue_cents: 32000, notes: 'Top', created_at: VIEUX,
    sales: [{ id: 's1', event_names: 'DC - Boat Party', tickets_count: 4, amount_paid_cents: 32000, customer_name: 'Yaw', purchased_at: '2026-02-01T10:00:00Z' }] },
  { id: 'a3', first_name: 'Esi', last_name: 'Badu', email: 'esi@x.com', status: 'approved', discount_code: 'ESI15', tier: 'pro', tickets_sold: 21, commission_earned_cents: 9800, total_revenue_cents: 140000, created_at: VIEUX, sales: [] },
];

const SCAN = { events: [{ id: 'e1', name: 'Welcome Party', date: 'June 5, 2027', totalTickets: 80, checkedInTickets: 20 }],
  attendees: [{ ticketCode: 'MKN-AAA-01', eventName: 'Welcome Party', holderName: 'Ama Owusu', holderEmail: 'ama@x.com', checkedIn: false, source: 'makena' }],
  recentScans: ['Kojo Mensah', 'Efua Kyei', 'Yaw Darko'].map((n, i) => ({ ticket_code: 'MKN-' + i, event_name: 'Welcome Party', holder_name: n, checked_in_at: new Date(Date.now() - (i + 1) * 7 * 60000).toISOString() })) };

/** Réponses simulées de toutes les fonctions appelées par l'admin. */
export const ROUTES = {
  '**/.netlify/functions/admin-ticket-config*': r => r.fulfill(json({ tickets: BILLETS })),
  '**/.netlify/functions/admin-settings*': r => r.fulfill(json({ settings: [] })),
  '**/.netlify/functions/admin-event-content*': r => r.fulfill(json({ events: EVENEMENTS.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary*': r => r.fulfill(json(RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json({ eventName: 'Welcome Party', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json({ buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings*': r => r.fulfill(json({ bookings: RESAS })),
  '**/.netlify/functions/admin-send-reminder*': r => r.fulfill(json({ bookings: [RESAS[1]] })),
  '**/.netlify/functions/admin-trip-blast*': r => r.fulfill(json({ contacts: [{ first_name: 'Yaw', email: 'yaw@x.com' }] })),
  '**/.netlify/functions/admin-ambassadors*': r => r.fulfill(json({ ambassadors: AMB })),
  '**/.netlify/functions/admin-events*': r => r.fulfill(json(SCAN)),
};

/** Base en mémoire avec deux comptes et trois codes promo. */
export function baseRemplie() {
  const base = baseMemoire();
  const t = '2026-12-01T00:00:00+00:00';
  base.m.set(comptes.CLE, { value: JSON.stringify([
    { nom: 'ama.k', role: 'proprietaire', hash: comptes.hacher('mot-de-passe-ama-123'), actif: true },
    { nom: 'kofi.m', role: 'editeur', hash: comptes.hacher('mot-de-passe-kofi-123'), actif: true },
  ]), updated_at: t, updated_by: 'x' });
  const code = (c, valeur, portee, extra = {}) => ({ code: c, actif: true, type: 'pourcentage', valeur, portee, destinations: [], billets: [], pass: false, fin: '', max: null, ...extra });
  base.m.set(promo.CLE, { value: JSON.stringify({ codes: [code('SUMMER10', 10, 'tout'), code('PORTIMAO15', 15, 'destinations', { destinations: [{ id: 'portimao' }] }), code('BOAT20', 20, 'billets', { billets: [{ id: 'pt27_boat_party' }], max: 50 })] }), updated_at: t, updated_by: 'x' });
  return base;
}
