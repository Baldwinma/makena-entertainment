// E-mails automatiques et inscriptions : billets ajoutés dans l'Admin, grandes soirées, désinscription des relances, dates écrites en toutes lettres.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 't@makenaevents.com', PAUSE_LOTS_MS: '0' });
const site = require('../netlify/functions/lib/site-tickets.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const { cle } = require('../netlify/functions/lib/desinscription.js');
const soirees = require('../netlify/functions/rappels-soirees.js');
const { traiterOuvertures } = require('../netlify/functions/ouverture-alerte.js');
const rappelOuverture = require('../netlify/functions/rappel-ouverture.js');
const { relancerPanier } = require('../netlify/functions/lib/relance-panier.js');
const blast = require('../netlify/functions/admin-event-blast.js');
const AJOUTE = { id: 'site_sunset', nom: 'Sunset Brunch', date: '2027-06-12', heure: '2 PM', lieu: 'D.C.', actif: true, paliers: [{ id: 'tier_1', nom: 'GA', prix: 30, capacite: 100 }] };
beforeEach(() => emails.appliquerEmails(null));

/** Réseau simulé : réglages du site (billet ajouté) et Resend. */
async function reseau(f) {
  const vrai = globalThis.fetch, envois = [], [log, err] = [console.log, console.error]; console.log = console.error = () => {};
  site.oublierCache();
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) { envois.push(...[].concat(JSON.parse(o.body))); return new Response('{"id":"e","data":[]}'); }
    return new Response(JSON.stringify(String(u).includes('site%3Abillets') ? [{ value: JSON.stringify([AJOUTE]) }] : []));
  };
  try { return await f(envois); } finally { globalThis.fetch = vrai; Object.assign(console, { log, error: err }); site.oublierCache(); emails.oublierEmails(); }
}

test('soirée ajoutée dans l’Admin : rappel de la veille envoyé, même sur une fonction qui vient de démarrer', async () => {
  const b = fausseBase({ app_settings: [], event_tickets: [{ ticket_code: 'S1', ticket_id: 'site_sunset', holder_email: 'ana@x.co', holder_name: 'Ana', status: 'valid' }] }, { reel: true });
  await reseau(async envois => {
    await soirees.traiterRappels(b, { maintenant: new Date('2027-06-11T10:17:00Z'), liens: async () => new Map(), noms: async () => new Map(), fiches: async () => new Map() });
    assert.deepEqual(envois.map(m => m.to), ['ana@x.co']);
    assert.match(envois[0].html, /Sunset Brunch/);
  });
});

test('liste d’attente d’une soirée ajoutée dans l’Admin : inscription acceptée', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  await reseau(async () => {
    const r = await require('../netlify/functions/liste-courte.js').handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.9.9.1' }, body: JSON.stringify({ email: 'ana@x.co', liste: 'attente:site_sunset' }) });
    assert.equal(r.statusCode, 200, r.body);
    assert.ok(b.tables.app_settings.some(l => l.key.startsWith('site:liste:attente:site_sunset:')));
  });
});

test('grande soirée : envoi par 100, marqué après chaque lot ; temps écoulé, le passage suivant finit sans doublon', async () => {
  const DEF = { id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027' }, lots = [];
  const b = fausseBase({ app_settings: [], event_tickets: Array.from({ length: 250 }, (_, i) => ({ ticket_code: 'A' + String(i).padStart(3, '0'), ticket_id: DEF.id, holder_email: `p${i}@x.co`, holder_name: 'P', status: 'valid' })) }, { reel: true });
  const passer = budget => soirees.traiterRappels(b, { definitions: () => [DEF], maintenant: new Date('2027-06-05T10:17:00Z'), liens: async () => new Map(), noms: async () => new Map(), fiches: async () => new Map(), charger: async () => {}, budget, envoyer: async l => { lots.push(l.map(m => m.to)); return l.map(m => ({ email: m.to, ok: true })); } });
  assert.equal((await passer(0)).envoyes, 100);
  assert.equal(b.tables.app_settings.length, 100, 'marqués dès le premier lot');
  assert.equal((await passer(60000)).envoyes, 150);
  assert.deepEqual(lots.map(l => l.length), [100, 100, 50]);
  assert.equal(new Set(lots.flat()).size, 250);
});

test('rappels des soirées : plusieurs passages le matin', () => {
  const s = /\[functions\."rappels-soirees"\]\s+schedule = "([^"]+)"/.exec(readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'))[1].split(' ');
  assert.ok(s[0].split(',').length * (Number(s[1].split('-')[1] || s[1]) - Number(s[1].split('-')[0]) + 1) >= 4, s.join(' '));
});

const ENV = { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 't@x.co', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' }, MIDI = new Date('2027-02-10T12:00:00Z');
const PAGES = new Map([['paris', { genre: 'festival', chemin: '/paris', ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', billets: ['b1'] }], ['fete', { genre: 'evenement', chemin: '/events/fete', ville: 'Boat', debut: '2027-06-19', fin: '2027-06-19', billets: ['b1'], parent: '/paris' }]]);
const inscrit = (slug, n, extra = {}) => ({ key: `site:liste:notif:${slug}:${n}`, value: JSON.stringify({ email: `p${n}@x.co`, liste: 'notif:' + slug, t: '2027-01-02T10:00:00.000Z', ...extra }) });
for (const [nom, traiter, extra] of [['ouverture des ventes', traiterOuvertures, {}], ['rappel après l’ouverture', rappelOuverture.traiterRappels, { alerte: new Date(MIDI - 4 * 864e5).toISOString() }]]) test(`${nom} : longue liste envoyée par 100 et marquée au fur et à mesure ; jamais deux e-mails à la même personne`, async () => {
  const lignes = Array.from({ length: 150 }, (_, i) => inscrit('paris', String(i).padStart(3, '0'), extra)), lots = [];
  const b = fausseBase({ app_settings: [...lignes, inscrit('fete', '001', extra)], event_orders: [], trip_bookings: [] }, { reel: true });
  const passer = budget => traiter(b, { env: ENV, charger: async () => {}, maintenant: MIDI, lireDesinscrits: async () => new Set(), ouvertes: async s => new Map([...PAGES].filter(([k]) => s.has(k))), dispo: async () => ({ soldOut: false, activeTier: { id: 't' } }), fermee: () => false, budget, envoyer: async l => { lots.push(l.map(m => m.to)); return l.map(m => ({ email: m.to, ok: true })); } });
  assert.equal((await passer(0)).envoyes, 100);
  await passer(60000);
  assert.deepEqual(lots.map(l => l.length), [100, 50]);
  assert.equal(new Set(lots.flat()).size, 150, 'inscrit aussi à la soirée : un seul e-mail');
});

const SESSION = (o = {}) => ({ id: 'cs_1', mode: 'payment', created: 1765000000, consent: { promotions: 'opt_in' }, customer_details: { email: 'Ana_L@x.io', name: 'Ana' }, metadata: {}, ...o });
test('panier abandonné : lien et en-tête de désinscription ; jamais à une personne désinscrite', async () => {
  const envois = [], envoyer = async m => { envois.push(m); };
  const b = fausseBase({ event_orders: [], app_settings: [] }, { reel: true });
  await reseau(async () => {
    assert.equal(await relancerPanier(b, SESSION(), envoyer), true);
    assert.match(envois[0].html, /functions\/desinscription\?e=/); assert.ok(envois[0].headers['List-Unsubscribe']);
    const c = fausseBase({ event_orders: [], app_settings: [{ key: cle('ana_l@x.io'), value: '{}' }] }, { reel: true });
    assert.equal(await relancerPanier(c, SESSION(), envoyer), false);
    assert.equal(envois.length, 1);
  });
});

test('panier abandonné : un seul e-mail par semaine et par personne ; un envoi raté ne compte pas ; achat retrouvé malgré la casse', async () => {
  const envois = [], envoyer = async m => { envois.push(m); }, t = Date.now();
  const b = fausseBase({ event_orders: [], app_settings: [] }, { reel: true });
  await reseau(async () => {
    await assert.rejects(relancerPanier(b, SESSION(), async () => { throw new Error('panne'); }));
    assert.equal(await relancerPanier(b, SESSION(), envoyer, t), true);
    assert.equal(await relancerPanier(b, SESSION({ id: 'cs_2' }), envoyer, t + 864e5), false);
    assert.equal(await relancerPanier(b, SESSION({ id: 'cs_3' }), envoyer, t + 8 * 864e5), true);
    assert.ok(!JSON.stringify(b.tables.app_settings).includes('@'), 'aucune adresse en clair');
    const paye = fausseBase({ event_orders: [{ id: 'o1', customer_email: 'Ana_L@x.io', payment_status: 'paid', purchased_at: '2027-01-01T00:00:00Z' }], app_settings: [] }, { reel: true });
    assert.equal(await relancerPanier(paye, SESSION(), envoyer), false);
  });
});

test('Resend reçoit les en-têtes de désinscription d’un e-mail seul', async () => {
  await reseau(async envois => {
    await require('../netlify/functions/lib/echeances.js').envoyerResend({ to: 'a@x.co', subject: 's', html: 'h', headers: { 'List-Unsubscribe': '<x>' } });
    assert.equal(envois[0].headers['List-Unsubscribe'], '<x>');
  });
});

test('relance d’un séjour : lien et en-tête de désinscription', async () => {
  await reseau(async () => {
    const m = await require('../netlify/functions/lib/trip-emails.js').messageRelance({ trip_id: 'AS2027', room_type: 'shared', primary_email: 'ana@x.co', primary_first_name: 'Ana', price_per_person: 85000, booking_ref: 'AS-1' });
    assert.match(m.html, /functions\/desinscription\?e=/); assert.ok(m.headers['List-Unsubscribe']);
  });
});

test('e-mail aux acheteurs d’une soirée : plus de 1000 billets, tout le monde est compté', async () => {
  const b = fausseBase({ event_tickets: Array.from({ length: 1200 }, (_, i) => ({ ticket_code: 'C' + String(i).padStart(4, '0'), event_name: 'Welcome Party', ticket_id: 'pt27_welcome_party', holder_name: 'P', holder_email: `p${i}@x.co`, status: 'valid' })), eventbrite_imports: [], app_settings: [] }, { reel: true, plafond: 1000 });
  let n = 0;
  const r = await blast.traiter({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ eventId: 'pt27_welcome_party', subject: 'Hi', body: 'Hello' }) }, { env: ENV, charger: async () => {}, requireRole: async () => ({ role: 'gestion' }), getSupabase: () => b, lireDesinscrits: async () => new Set(), envoyer: async l => { n += l.length; return l.map(m => ({ email: m.to, ok: true })); } });
  assert.equal(r.statusCode, 200, r.body); assert.equal(n, 1200);
});

test('Find my tickets : dates en toutes lettres, rien de passé, ordre du calendrier, billets à venir avant la limite', async () => {
  const lettres = j => new Date(Date.now() + j * 864e5).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const billet = (code, event_date) => ({ ticket_code: code, ticket_id: 'zz_' + code, event_name: code, event_date, holder_email: 'ana@x.co', status: 'valid' });
  const vieux = Array.from({ length: 60 }, (_, i) => billet('MK-OLD' + i, lettres(-300)));
  utiliserBase(fausseBase({ app_settings: [], event_tickets: [...vieux, billet('MK-LOIN', lettres(200)), billet('MK-PRES', lettres(20)), billet('MK-PASS', `${lettres(-3)} - ${lettres(3)}`), billet('MK-FINI', `${lettres(-30)} - ${lettres(-20)}`), billet('MK-TBA', 'To be announced')] }, { reel: true }));
  await reseau(async envois => {
    const r = await require('../netlify/functions/retrouver-billets.js').handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.9.9.2', host: 'makenaevents.com' }, body: '{"email":"ana@x.co"}' });
    assert.equal(r.statusCode, 200);
    assert.deepEqual(envois[0].attachments.map(a => a.filename), ['MK-PASS.png', 'MK-PRES.png', 'MK-LOIN.png', 'MK-TBA.png']);
  });
});
