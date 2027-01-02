// Envois automatiques (envois-auto) et annonces programmées : rien sans essai, jamais deux fois, jamais deux annonces rapprochées, jamais le stock.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test', RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>' });
const { passer } = require('../netlify/functions/envois-auto.js');
const { traiter: admin } = require('../netlify/functions/admin-envois-auto.js');
const { traiter: campagne } = require('../netlify/functions/admin-campagne.js');
const { cle } = require('../netlify/functions/lib/desinscription.js');
const { cleSuivi } = require('../netlify/functions/lib/suivi.js');
const { depuisParis, texteParis } = require('../netlify/functions/lib/heure-paris.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const trips = require('../netlify/functions/lib/trips.js');

const ENV = { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' };
const T0 = new Date('2027-05-01T10:06:00Z'), plus = (d, h) => new Date(d.getTime() + h * 36e5);
const OUVERTE = { ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', billets: ['p1', 'b1'], libre: false, genre: 'festival', chemin: '/paris' };
const FICHE = { slug: 'paris', genre: 'festival', chemin: '/paris', nom: 'Paris', debut: '2027-06-18', fin: '2027-06-22', dates: 'Jun 18–22, 2027', lieu: 'Paris, France', vend: true, billets: ['p1'], photos: ['images/accueil/paris.webp'], soirees: [], passes: [{ id: 'p1', nom: '3X Pass' }], tarifs: [] };
const TIERS = [{ id: 'a', name: 'Release 1', amount: 3900, currency: 'eur', remaining: 7, capacity: 50 }, { id: 'b', name: 'Release 2', amount: 4900, currency: 'eur', remaining: 50, capacity: 50 }];
const inscrit = (email, x = {}) => ({ key: 'site:liste:notif:paris:' + email, value: JSON.stringify({ email, liste: 'notif:paris', t: '2027-03-01T10:00:00Z', alerte: '2027-04-01T10:00:00Z', ...x }) });
const gens = () => [inscrit('ana@x.co', { prenom: 'Ana' }), inscrit('bob@x.co'), inscrit('cat@x.co'), inscrit('dan@x.co'), inscrit('eve@x.co', { alerte: undefined }), inscrit('fay@x.co')];

function monde({ lignes = gens(), resas = [], o = {} } = {}) {
  const base = fausseBase({ app_settings: lignes, event_orders: [{ id: 1, customer_email: 'cat@x.co', purchased_at: '2027-04-02T10:00:00Z', payment_status: 'paid' }], event_tickets: [], trip_bookings: resas }, { reel: true });
  const m = { base, envois: [], release: 0, maintenant: T0 };
  const deps = () => ({ env: ENV, maintenant: m.maintenant, fin: Date.now() + 5000, charger: async () => {}, lireDesinscrits: async () => new Set([cle('dan@x.co')]), ouvertes: async s => new Map(s.has('paris') ? [['paris', OUVERTE]] : []), fiches: async () => [FICHE], lirePages: async () => [FICHE],
    dispo: async () => ({ soldOut: false, activeTier: TIERS[m.release], tiers: TIERS }), libre: async () => true, messageRelance: async b => ({ to: b.primary_email, subject: 'Finish ' + b.id, html: '<p>x</p>' }),
    envoyer: async (l, x) => { m.envois.push(...l.map(y => ({ ...y, x }))); return l.map(y => ({ email: y.to, ok: true })); }, ...o });
  m.passer = async () => { m.envois.length = 0; return passer(base, deps()); };
  m.post = async corps => { const r = await admin({ httpMethod: corps ? 'POST' : 'GET', headers: {}, body: corps && JSON.stringify(corps) }, { ...deps(), getSupabase: () => base, requireRole: async () => ({ username: 'lea' }) }); return { statut: r.statusCode, ...JSON.parse(r.body) }; };
  m.annonce = async corps => { const r = await campagne({ httpMethod: corps ? 'POST' : 'GET', headers: {}, body: corps && JSON.stringify(corps) }, { ...deps(), getSupabase: () => base, requireRole: async () => ({ username: 'lea' }) }); return { statut: r.statusCode, ...JSON.parse(r.body) }; };
  m.allumer = async k => { assert.equal((await m.post({ action: 'essai', cle: k, test: 'moi@x.co' })).sent, 1); assert.equal((await m.post({ action: 'activer', cle: k })).statut, 200); m.envois.length = 0; };
  m.a = () => m.envois.map(x => x.to).sort();
  return m;
}
beforeEach(() => { emails.appliquerEmails(null); trips.appliquerSejours(null); });

test('heure de Paris : été, hiver, heure qui n’existe pas', () => {
  assert.equal(depuisParis('2027-07-01T18:00').toISOString(), '2027-07-01T16:00:00.000Z'); assert.equal(depuisParis('2027-01-10T18:00').toISOString(), '2027-01-10T17:00:00.000Z');
  assert.equal(depuisParis('2027-03-28T02:30'), null); assert.equal(depuisParis('2027-02-31T10:00'), null); assert.equal(depuisParis('demain'), null);
  assert.equal(texteParis(new Date('2027-07-01T16:00:00Z')), '2027-07-01T18:00');
});

test('coupés au départ ; allumer demande un essai de ce texte ; un texte changé arrête l’envoi jusqu’au prochain essai', async () => {
  const m = monde(), e = await m.post();
  assert.deepEqual(e.envois.map(x => [x.cle, x.actif]), [['auto_release', false], ['auto_derniere', false], ['relance', false], ['auto_solde', false]]);
  assert.equal((await m.post({ action: 'activer', cle: 'auto_release' })).code, 'essai_requis');
  await m.allumer('auto_release'); assert.equal((await m.post()).envois[0].actif, true);
  emails.appliquerEmails({ auto_release: { intro: 'New words' } });
  const x = (await m.post()).envois[0]; assert.deepEqual([x.actif, x.change, x.essaye], [false, true, '']);
  assert.equal((await m.post({ action: 'activer', cle: 'auto_release' })).code, 'essai_requis');
  assert.equal((await m.post({ action: 'activer', cle: 'panier' })).statut, 400);
  assert.equal((await admin({ httpMethod: 'GET', headers: {} }, { requireRole: async () => null })).statusCode, 401);
});

test('nouvelle release : premier passage sans envoi, puis un seul e-mail ; ni acheteur, ni désinscrit, ni inscrit qui attend l’e-mail d’ouverture ; jamais le stock', async () => {
  const m = monde(); await m.allumer('auto_release');
  await m.passer(); assert.deepEqual(m.a(), [], 'on apprend la release en cours, on n’annonce rien');
  m.release = 1; m.maintenant = plus(T0, 1); const r = await m.passer();
  assert.deepEqual(m.a(), ['ana@x.co', 'bob@x.co', 'fay@x.co']); assert.equal(r.auto.auto_release.envoyes, 3);
  const mail = m.envois.find(x => x.to === 'ana@x.co');
  assert.equal(mail.subject, 'Release 2 is open for Paris'); assert.match(mail.html, /Hey Ana/); assert.match(mail.html, /desinscription\?e=/); assert.ok(mail.headers['List-Unsubscribe']); assert.match(mail.html, /utm_campaign=release-paris/);
  assert.doesNotMatch(mail.html + mail.subject, /remaining|spots? left|capacity|\{\w+\}|undefined/i);
  m.maintenant = plus(T0, 2); await m.passer(); assert.deepEqual(m.a(), []);
  m.maintenant = plus(T0, 100); await m.passer(); assert.deepEqual(m.a(), []);
  assert.equal((await m.post()).envois[0].dernier.total, 3);
});

test('releases pas regardées depuis longtemps : rien de vieux n’est annoncé ; la nuit, l’annonce attend le matin', async () => {
  const m = monde(); await m.allumer('auto_release'); await m.passer();
  m.release = 1; m.maintenant = plus(T0, 72); await m.passer(); assert.deepEqual(m.a(), []);
  const n = monde(); await n.allumer('auto_release'); await n.passer(); n.release = 1;
  n.maintenant = new Date('2027-05-02T00:06:00Z'); await n.passer(); assert.deepEqual(n.a(), []);
  n.maintenant = new Date('2027-05-02T08:06:00Z'); await n.passer(); assert.equal(n.a().length, 3);
});

test('dernière chance : dans les jours choisis, une fois ; quelqu’un contacté il y a peu attend', async () => {
  const m = monde({ lignes: [...gens(), { key: cleSuivi('ana@x.co'), value: JSON.stringify({ email: 'ana@x.co', contacte: '2027-06-10T10:00:00Z' }) }] }); await m.allumer('auto_derniere');
  m.maintenant = new Date('2027-06-09T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
  m.maintenant = new Date('2027-06-11T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), ['bob@x.co', 'fay@x.co']);
  m.maintenant = new Date('2027-06-14T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), ['ana@x.co']);
  m.maintenant = new Date('2027-06-18T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
});

const resa = (id, x = {}) => ({ id, booking_ref: 'AS2027-' + id.toUpperCase(), trip_id: 'AS2027', room_type: 'private', primary_first_name: 'Ana', primary_email: id + '@x.co', payment_status: 'pending', created_at: '2027-01-08T10:00:00Z', reminder_sent_at: null, price_per_person: 120000, guest_count: 1, deposit_total: 20000, balance_paid_total: 0, ...x });
test('réservation pas terminée : une fois, après le délai ; ni payée entre-temps, ni trop vieille, ni désinscrite', async () => {
  const m = monde({ resas: [resa('ana'), resa('neuf', { created_at: '2027-01-10T09:00:00Z' }), resa('vieux', { created_at: '2026-12-01T09:00:00Z' }), resa('paye'), resa('ok', { primary_email: 'paye@x.co', payment_status: 'paid' }), resa('dan'), resa('deja', { reminder_sent_at: '2027-01-09T10:00:00Z' })] });
  m.maintenant = new Date('2027-01-10T10:06:00Z'); await m.allumer('relance'); await m.passer();
  assert.deepEqual(m.a(), ['ana@x.co']); assert.ok(m.base.tables.trip_bookings.find(b => b.id === 'ana').reminder_sent_at);
  await m.passer(); assert.deepEqual(m.a(), []);
});

test('solde d’un séjour : deux rappels avant la date limite, lien signé ; soldé ou acompte tout frais : rien ; sans date : ne s’allume pas', async () => {
  const s = trips.DEFAUTS_SEJOURS[1], m = monde({ resas: [resa('ana', { payment_status: 'paid', paid_at: '2026-12-01T10:00:00Z' }), resa('fini', { payment_status: 'paid', balance_payment_status: 'paid', paid_at: '2026-12-01T10:00:00Z' }), resa('frais', { payment_status: 'paid', paid_at: '2027-01-10T08:00:00Z' })] });
  m.maintenant = new Date('2027-01-10T10:06:00Z');
  await m.post({ action: 'essai', cle: 'auto_solde', test: 'moi@x.co' }); assert.equal((await m.post({ action: 'activer', cle: 'auto_solde' })).code, 'sans_date');
  trips.appliquerSejours({ sejours: [{ ...s, solde_limite: '2027-01-20' }] }); await m.allumer('auto_solde');
  await m.passer(); assert.deepEqual(m.a(), ['ana@x.co']);
  assert.match(m.envois[0].subject, /balance is due January 20, 2027/); assert.match(m.envois[0].html, /\$1,000/); assert.match(m.envois[0].html, /solde-payer\?ref=AS2027-ANA&amp;s=/);
  m.maintenant = new Date('2027-01-11T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
  m.maintenant = new Date('2027-01-17T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), ['ana@x.co', 'frais@x.co']);
  m.maintenant = new Date('2027-01-21T10:06:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
});

test('un envoi en panne n’arrête pas les autres ; les achats illisibles bloquent les annonces', async () => {
  const m = monde({ resas: [resa('ana', { created_at: '2027-04-29T10:00:00Z', trip_id: 'ETE27' })], o: { achats: async () => { throw new Error('panne'); } } });
  trips.appliquerSejours({ sejours: [{ ...trips.DEFAUTS_SEJOURS[1], code: 'ETE27', fin: '2027-08-01' }] });
  await m.allumer('auto_release'); await m.allumer('relance'); await m.passer(); m.release = 1; m.base.tables.trip_bookings[0].reminder_sent_at = null; m.maintenant = plus(T0, 1);
  const r = await m.passer(); assert.deepEqual(m.a(), ['ana@x.co']); assert.equal(m.envois[0].subject, 'Finish ana'); assert.equal(r.auto.auto_release.erreur, true);
});

const contenu = x => ({ modele: 'libre', page: '', theme: 'nuit', ...emails.DEFAUTS_EMAILS.camp_libre, ...x }), CIBLE = { liste: 'notif:paris', pas: true };
const programmer = (m, x = {}) => m.annonce({ action: 'programmer', contenu: contenu(), cible: CIBLE, quand: '2027-05-02T18:00', envoi: 'clic-12345678', ...x });
test('annonce programmée : essai exigé, part à l’heure de Paris, une fois, puis rangée dans l’historique', async () => {
  const m = monde();
  assert.equal((await programmer(m)).code, 'essai_requis'); await m.annonce({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
  assert.equal((await programmer(m, { quand: '2027-05-01T12:06' })).code, 'date_passee'); assert.equal((await programmer(m, { quand: '2028-05-01T12:06' })).code, 'date_loin'); assert.equal((await programmer(m, { quand: 'x' })).code, 'date');
  const r = await programmer(m); assert.deepEqual(r.prevues.map(p => [p.quand, p.statut, p.par]), [['2027-05-02T16:00:00.000Z', 'prevue', 'lea']]); assert.doesNotMatch(JSON.stringify(r), /@x\.co/);
  m.maintenant = new Date('2027-05-02T15:56:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
  m.maintenant = new Date('2027-05-02T16:06:00Z'); await m.passer(); assert.deepEqual(m.a(), ['ana@x.co', 'bob@x.co', 'eve@x.co', 'fay@x.co']);
  await m.passer(); assert.deepEqual(m.a(), []);
  const e = await m.annonce(); assert.deepEqual(e.prevues, []); assert.equal(e.historique[0].envoyes, 4);
});

test('annonce programmée : annulée, elle ne part pas ; page disparue ou site en panne trop longtemps : dite et gardée, rien ne part', async () => {
  const m = monde(); await m.annonce({ action: 'essai', contenu: contenu(), test: 'moi@x.co' }); await programmer(m);
  assert.deepEqual((await m.annonce({ action: 'annuler', id: 'clic-12345678' })).prevues, []);
  m.maintenant = new Date('2027-05-02T16:06:00Z'); await m.passer(); assert.deepEqual(m.a(), []);
  const n = monde(), c = contenu({ page: 'paris' }); await n.annonce({ action: 'essai', contenu: c, test: 'moi@x.co' }); await programmer(n, { contenu: c });
  n.maintenant = new Date('2027-05-03T10:06:00Z'); await n.passer(); assert.deepEqual(n.a(), []);
  assert.deepEqual((await n.annonce()).prevues.map(p => [p.statut, p.raison]), [['ratee', 'trop_tard']]);
  assert.ok(n.base.tables.app_settings.some(l => l.key === 'site:incident:annonce'));
});

test('annonce programmée : panne d’envoi, le passage suivant réessaie et personne ne la reçoit deux fois', async () => {
  let panne = true; const recus = [];
  const m = monde({ o: { envoyer: async l => { const essai = l[0].subject.startsWith('[TEST]'); if (!essai && !panne) recus.push(...l.map(x => x.to)); return l.map(x => ({ email: x.to, ok: essai || !panne, ...(essai || !panne ? {} : { lot: true }) })); } } });
  await m.annonce({ action: 'essai', contenu: contenu(), test: 'moi@x.co' }); await programmer(m); m.maintenant = new Date('2027-05-02T16:06:00Z');
  await m.passer(); assert.equal((await m.annonce()).prevues[0].raison, 'panne'); panne = false; await m.passer(); await m.passer();
  assert.deepEqual(recus.sort(), ['ana@x.co', 'bob@x.co', 'eve@x.co', 'fay@x.co']);
});

test('séjour : seule adresse refusée (pas une panne) : notée, pas réessayée chaque heure ; lot en panne : réessayé', async () => {
  for (const [lot, encore] of [[false, 0], [true, 1]]) {
    let n = 0;
    const m = monde({ resas: [resa('ana')], o: { envoyer: async l => { const essai = /TEST/.test(l[0].subject); if (!essai) n++; return l.map(x => ({ email: x.to, ok: essai, ...(lot && !essai ? { lot: true } : {}) })); } } });
    m.maintenant = new Date('2027-01-10T10:06:00Z'); await m.allumer('relance');
    await m.passer(); assert.equal(n, 1); await m.passer(); assert.equal(n, 1 + encore);
  }
});
