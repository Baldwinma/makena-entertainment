// Get notified : un seul rappel aux inscrits prévenus qui n'ont pas acheté ; délai et textes réglables, jamais à un acheteur ni à un désinscrit.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test' });
const { traiterRappels } = require('../netlify/functions/rappel-ouverture.js');
const { cle } = require('../netlify/functions/lib/desinscription.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const listeCourte = require('../netlify/functions/liste-courte.js');

const env = { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' };
const MIDI = new Date('2027-02-10T12:00:00Z');
const ilYa = j => new Date(MIDI - j * 864e5).toISOString();
const PARIS = { genre: 'festival', chemin: '/paris', ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', billets: ['b1'] };
const FETE = { genre: 'evenement', chemin: '/events/fete', ville: 'Boat Party', debut: '2027-06-19', fin: '2027-06-19', billets: ['b1'], parent: '/paris' };
const JAM = { genre: 'voyage', chemin: '/jamaica', ville: 'Jamaica', debut: '2027-04-21', fin: '2027-04-27', billets: [], libre: true };
const ligne = (slug, email, alerte, extra = {}) => ({ key: `site:liste:notif:${slug}:${email.slice(0, 3)}`, value: JSON.stringify({ email, liste: 'notif:' + slug, t: '2027-01-02T10:00:00.000Z', ...(alerte ? { alerte } : {}), ...extra }) });
const faire = (lignes, plus = {}) => fausseBase({ app_settings: lignes, event_orders: [], trip_bookings: [], ...plus }, { reel: true, ...(plus.options || {}) });
const valeur = (b, fin) => JSON.parse(b.tables.app_settings.find(l => l.key.endsWith(fin)).value);
function deps(plus = {}) {
  const envois = [], pages = new Map([['fete', FETE], ['paris', PARIS], ['jamaica', JAM]]);
  return { envois, d: { env, charger: async () => {}, maintenant: MIDI, lireDesinscrits: async () => new Set(), ouvertes: async s => new Map([...pages].filter(([k]) => s.has(k))),
    dispo: async () => ({ soldOut: false, activeTier: { id: 't' } }), fermee: () => false,
    envoyer: async (m, o) => { envois.push(...m.map(x => ({ ...x, id: o.idempotence }))); return m.map(x => ({ email: x.to, ok: true })); }, ...plus } };
}
beforeEach(() => emails.appliquerEmails(null));

test('trois jours après l’ouverture : un rappel, une seule fois, avec désinscription', async () => {
  const b = faire([ligne('paris', 'ana@x.co', ilYa(3.2), { prenom: 'Ana' }), ligne('paris', 'bob@x.co', ilYa(2)), ligne('paris', 'cat@x.co'), ligne('paris', 'old@x.co', ilYa(40)), ligne('jamaica', 'kim@x.co', ilYa(4))]);
  const { envois, d } = deps();
  const r = await traiterRappels(b, d);
  assert.deepEqual(envois.map(m => m.to).sort(), ['ana@x.co', 'kim@x.co']);
  const ana = envois.find(m => m.to === 'ana@x.co');
  assert.match(ana.html, /Hey Ana/); assert.match(ana.html, /makenaevents\.com\/paris\?utm_source=get_notified&amp;utm_medium=email&amp;utm_campaign=paris-rappel/);
  assert.match(ana.html, /functions\/desinscription\?e=/); assert.ok(ana.headers['List-Unsubscribe']);
  assert.doesNotMatch(ana.html + ana.subject, /\{\w+\}/);
  assert.equal(r.envoyes, 2); assert.equal(valeur(b, 'paris:ana').rappel, MIDI.toISOString()); assert.equal(valeur(b, 'paris:ana').prenom, 'Ana');
  await traiterRappels(b, d);
  assert.equal(envois.length, 2, 'jamais deux fois');
});

test('déjà acheteur (billet ou séjour) depuis son inscription : aucun rappel ; achat d’avant l’inscription : rappel', async () => {
  const b = faire(['ana', 'bob', 'cat', 'dan'].map(n => ligne('paris', n + '@x.co', ilYa(4))), {
    event_orders: [{ id: 1, customer_email: 'ANA@x.co ', purchased_at: '2027-02-08T10:00:00+00:00' }, { id: 2, customer_email: 'cat@x.co', purchased_at: '2026-06-01T10:00:00+00:00' }],
    trip_bookings: [{ id: 1, primary_email: 'bob@x.co', payment_status: 'paid', paid_at: '2027-02-09T10:00:00Z' }, { id: 2, primary_email: 'dan@x.co', payment_status: 'pending', paid_at: null }] });
  const { envois, d } = deps();
  const r = await traiterRappels(b, d);
  assert.deepEqual(envois.map(m => m.to), ['cat@x.co', 'dan@x.co']); assert.equal(r.acheteurs, 2);
  assert.equal(valeur(b, 'paris:ana').rappel, undefined);
});

test('inscrit à plusieurs pages : un seul e-mail par passage, tout est marqué', async () => {
  const b = faire([ligne('paris', 'ana@x.co', ilYa(4)), ligne('fete', 'ana@x.co', ilYa(4)), ligne('jamaica', 'ana@x.co', ilYa(4))]);
  const { envois, d } = deps();
  await traiterRappels(b, d);
  assert.equal(envois.length, 1); assert.match(envois[0].subject, /Paris/);
  assert.ok(b.tables.app_settings.every(l => JSON.parse(l.value).rappel));
});

test('aucun envoi : coupé, trop tôt, plus rien à acheter, page fermée, désinscrit', async () => {
  const lignes = () => [ligne('paris', 'ana@x.co', ilYa(4))];
  for (const plus of [{ maintenant: new Date('2027-02-10T06:30:00Z') }, { ouvertes: async () => new Map() }, { dispo: async () => ({ soldOut: true }) }, { lireDesinscrits: async () => new Set([cle('ana@x.co')]) }]) {
    const { envois, d } = deps(plus); await traiterRappels(faire(lignes()), d); assert.equal(envois.length, 0, Object.keys(plus)[0]);
  }
  emails.appliquerEmails({ ouverture_rappel: { actif: false } });
  const { envois, d } = deps(); await traiterRappels(faire(lignes()), d); assert.equal(envois.length, 0);
});

test('lecture impossible (commandes, séjours, désinscrits, réglages) : rien ne part', async () => {
  const l = () => [ligne('paris', 'ana@x.co', ilYa(4))];
  for (const [b, plus] of [[faire(l(), { options: { erreurs: { 'event_orders:select': { message: 'panne' } } } }), {}], [faire(l(), { options: { erreurs: { 'trip_bookings:select': { message: 'panne' } } } }), {}],
    [faire(l()), { lireDesinscrits: async () => { throw new Error('panne'); } }], [faire(l()), { charger: async () => { throw new Error('panne'); } }], [faire(l()), { env: { ...env, UNSUBSCRIBE_SECRET: '' } }]]) {
    const x = deps(plus); await assert.rejects(traiterRappels(b, x.d)); assert.equal(x.envois.length, 0);
  }
});

test('délai réglable dans l’admin ; envoi refusé : réessayé au passage suivant', async () => {
  emails.appliquerEmails({ ouverture_rappel: { jours: 1 } });
  const b = faire([ligne('paris', 'bob@x.co', ilYa(1.5))]), x = deps({ envoyer: async m => m.map(e => ({ email: e.to, ok: false })) });
  assert.equal((await traiterRappels(b, x.d)).erreurs, 1); assert.equal(valeur(b, 'paris:bob').rappel, undefined);
  const { envois, d } = deps(); await traiterRappels(b, d); assert.equal(envois.length, 1);
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  const g = REGLAGES.emails.schema.find(c => c.cle === 'ouverture_rappel');
  assert.deepEqual(g.champs.map(c => c.cle).sort(), Object.keys(emails.DEFAUTS_EMAILS.ouverture_rappel).sort());
  assert.match(readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'), /\[functions\."rappel-ouverture"\]\s+schedule = "\d+ \* \* \* \*"/);
});

test('réinscrit pour une prochaine ouverture : l’ancien rappel est oublié', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  const envoi = n => listeCourte.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.8.0.' + n }, body: JSON.stringify({ email: 'ana@x.co', liste: 'notif:paris' }) });
  await envoi(1);
  const poser = j => { const l = b.tables.app_settings[0], t = new Date(Date.now() - j * 864e5).toISOString(); l.value = JSON.stringify({ ...JSON.parse(l.value), alerte: t, rappel: t }); };
  poser(1); await envoi(2); assert.ok(JSON.parse(b.tables.app_settings[0].value).rappel, 'récent : gardé');
  poser(60); await envoi(3); assert.equal(JSON.parse(b.tables.app_settings[0].value).rappel, undefined);
});
