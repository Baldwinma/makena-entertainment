// Get notified : quand les ventes d'une destination ouvrent, un seul e-mail par inscrit, jamais avant, jamais sans billet à acheter.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test' });
const { traiterOuvertures } = require('../netlify/functions/ouverture-alerte.js');
const { cle } = require('../netlify/functions/lib/desinscription.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const listeCourte = require('../netlify/functions/liste-courte.js');
const { pagesEnVente } = await import('../netlify/functions/lib/site/contenu.mjs');
const PARIS = JSON.parse(readFileSync(new URL('../donnees/pages/paris.json', import.meta.url), 'utf8'));

const env = { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' };
const MIDI = new Date('2027-02-01T12:00:00Z');
const LIBRE = { soldOut: false, activeTier: { id: 'tier_1' } };
const page = { chemin: '/paris', ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', billets: ['b1', 'b2'] };
const ligne = (slug, email, extra = {}) => ({ key: `site:liste:notif:${slug}:${email.slice(0, 3)}`, value: JSON.stringify({ email, liste: 'notif:' + slug, t: '2026-12-26T10:00:00.000Z', ...extra }) });
const base = () => fausseBase({ app_settings: [
  ligne('paris', 'ana@x.co', { prenom: 'Ana', choix: ['Amapiano'] }), ligne('paris', 'bob@x.co', { alerte: '2027-01-01T10:00:00.000Z' }),
  ligne('paris', 'cat@x.co'), ligne('dc', 'dan@x.co'),
  { key: 'site:liste:attente:b1:eve', value: JSON.stringify({ email: 'eve@x.co', liste: 'attente:b1' }) },
] }, { reel: true });
const valeur = (b, fin) => JSON.parse(b.tables.app_settings.find(l => l.key.endsWith(fin)).value);
function deps(plus = {}) {
  const envois = [];
  return { envois, d: { env, charger: async () => {}, maintenant: MIDI, lireDesinscrits: async () => new Set(), ouvertes: async s => new Map([['paris', page]].filter(([k]) => s.has(k))),
    dispo: async () => LIBRE, fermee: () => false, envoyer: async (m, o) => { envois.push(...m.map(x => ({ ...x, id: o.idempotence }))); return m.map(x => ({ email: x.to, ok: true })); }, ...plus } };
}
beforeEach(() => emails.appliquerEmails(null));

test('ventes ouvertes : un e-mail par inscrit pas encore prévenu, lien de la page, désinscription, puis marqué', async () => {
  const b = base(), { envois, d } = deps();
  const r = await traiterOuvertures(b, d);
  assert.deepEqual(envois.map(m => m.to), ['ana@x.co', 'cat@x.co']);
  assert.match(envois[0].subject, /Paris/);
  assert.match(envois[0].html, /Hey Ana/); assert.match(envois[1].html, /Hey there/); assert.match(envois[0].html, /Jun 18–22, 2027/);
  assert.match(envois[0].html, /https:\/\/makenaevents\.com\/paris\?utm_source=get_notified/);
  assert.match(envois[0].html, /functions\/desinscription\?e=/); assert.ok(envois[0].headers['List-Unsubscribe']);
  assert.doesNotMatch(envois[0].html + envois[0].subject, /\{\w+\}/, 'aucun mot non rempli');
  assert.equal(r.envoyes, 2);
  assert.deepEqual([valeur(b, 'paris:ana').alerte, valeur(b, 'paris:ana').prenom, valeur(b, 'paris:ana').choix], [MIDI.toISOString(), 'Ana', ['Amapiano']]);
  assert.equal(valeur(b, 'dc:dan').alerte, undefined, 'destination pas ouverte');
  await traiterOuvertures(b, d);
  assert.equal(envois.length, 2, 'jamais deux fois');
});

test('aucun envoi : page fermée, aucun billet à acheter, billet pas encore en vente, trop tôt, e-mail coupé', async () => {
  for (const plus of [{ ouvertes: async () => new Map() }, { dispo: async () => ({ soldOut: true, activeTier: null }) }, { dispo: async () => { throw new Error('panne'); } }, { fermee: () => true },
    { maintenant: new Date('2027-02-01T07:30:00Z') }]) {
    const { envois, d } = deps(plus);
    await traiterOuvertures(base(), d);
    assert.equal(envois.length, 0, JSON.stringify(Object.keys(plus)));
  }
  emails.appliquerEmails({ ouverture: { actif: false } });
  const { envois, d } = deps();
  await traiterOuvertures(base(), d);
  assert.equal(envois.length, 0);
});

test('heure réglable ; heure de Paris (été compris)', async () => {
  emails.appliquerEmails({ ouverture: { heure: 7 } });
  const { envois, d } = deps({ maintenant: new Date('2027-05-01T05:10:00Z') });
  await traiterOuvertures(base(), d);
  assert.equal(envois.length, 2);
});

test('désinscrit : jamais écrit ; liste des désinscrits, réglages ou lien de désinscription indisponibles : aucun envoi', async () => {
  const b = base(), a = deps({ lireDesinscrits: async () => new Set([cle('ana@x.co')]) });
  const r = await traiterOuvertures(b, a.d);
  assert.deepEqual(a.envois.map(m => m.to), ['cat@x.co']); assert.equal(r.exclus, 1);
  for (const plus of [{ lireDesinscrits: async () => { throw new Error('panne'); } }, { charger: async () => { throw new Error('panne'); } }, { env: { ...env, UNSUBSCRIBE_SECRET: '' } }]) {
    const x = deps(plus);
    await assert.rejects(traiterOuvertures(base(), x.d));
    assert.equal(x.envois.length, 0);
  }
});

test('envoi refusé pour un inscrit : lui seul repart au passage suivant', async () => {
  const b = base(), x = deps({ envoyer: async m => m.map(e => ({ email: e.to, ok: e.to !== 'cat@x.co' })) });
  const r = await traiterOuvertures(b, x.d);
  assert.deepEqual([r.envoyes, r.erreurs], [1, 1]);
  assert.equal(valeur(b, 'paris:cat').alerte, undefined);
  const y = deps();
  await traiterOuvertures(b, y.d);
  assert.deepEqual(y.envois.map(m => m.to), ['cat@x.co']);
});

test('page Paris réelle : annoncée = fermée ; en vente ou date atteinte = ouverte ; finie ou date future = fermée', async () => {
  const voir = async (plus, jour = new Date().toISOString().slice(0, 10)) => (await pagesEnVente(async k => (k === 'site:page:en:paris' ? JSON.stringify({ ...PARIS, ...plus }) : null), new Set(['paris']), jour)).get('paris');
  assert.equal(await voir({ statut: 'annonce', ouverture: '' }), undefined);
  assert.equal(await voir({ statut: 'annonce', ouverture: '2099-01-01' }), undefined);
  assert.equal((await voir({ statut: 'annonce', ouverture: '2026-01-01' })).chemin, '/paris');
  assert.equal((await voir({ statut: 'en_vente' })).ville, 'Paris');
  assert.equal(await voir({ statut: 'en_vente' }, '2027-06-23'), undefined);
});

test('réinscrit longtemps après l’alerte : attend la prochaine ouverture ; juste après : pas de second e-mail', async () => {
  let ip = 0;
  const envoi = () => listeCourte.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.7.0.${++ip}` }, body: JSON.stringify({ email: 'ana@x.co', liste: 'notif:paris' }) });
  for (const [jours, garde] of [[1, true], [60, false]]) {
    const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
    await envoi();
    const l = b.tables.app_settings[0]; l.value = JSON.stringify({ ...JSON.parse(l.value), prenom: 'Ana', alerte: new Date(Date.now() - jours * 864e5).toISOString() });
    await envoi();
    const v = JSON.parse(b.tables.app_settings[0].value);
    assert.equal(Boolean(v.alerte), garde); assert.equal(v.prenom, 'Ana');
  }
});

test('Admin : e-mail réglable, fonction planifiée chaque heure', async () => {
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  const g = REGLAGES.emails.schema.find(c => c.cle === 'ouverture');
  assert.deepEqual(g.champs.map(c => c.cle).sort(), Object.keys(emails.DEFAUTS_EMAILS.ouverture).sort());
  assert.match(readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'), /\[functions\."ouverture-alerte"\]\s+schedule = "\d+ \* \* \* \*"/);
});

test('soirée et séjour : prévenus aussi ; inscrit à la ville et à sa soirée = un seul e-mail ; le séjour a son texte et son interrupteur', async () => {
  const faire = () => fausseBase({ app_settings: [ligne('paris', 'ana@x.co'), ligne('fete', 'ana@x.co'), ligne('fete', 'zoe@x.co'), ligne('jamaica', 'kim@x.co')] }, { reel: true });
  const pages = new Map([['fete', { genre: 'evenement', chemin: '/events/fete', ville: 'Boat Party', debut: '2027-06-19', fin: '2027-06-19', billets: ['b1'], parent: '/paris' }],
    ['paris', { ...page, genre: 'festival' }], ['jamaica', { genre: 'voyage', chemin: '/jamaica', ville: 'Jamaica', debut: '2027-04-21', fin: '2027-04-27', billets: [], libre: true }]]);
  const b = faire(), { envois, d } = deps({ ouvertes: async () => pages });
  await traiterOuvertures(b, d);
  assert.deepEqual(envois.map(m => [m.to, m.subject]).sort(), [['ana@x.co', 'Paris is open: get your tickets'], ['kim@x.co', 'Jamaica: bookings are open'], ['zoe@x.co', 'Boat Party is open: get your tickets']]);
  assert.match(envois.find(m => m.to === 'zoe@x.co').html, /\*?Jun 19, 2027/);
  assert.ok(b.tables.app_settings.every(l => JSON.parse(l.value).alerte), 'tous marqués');
  emails.appliquerEmails({ ouverture_sejour: { actif: false } });
  const x = deps({ ouvertes: async () => pages });
  await traiterOuvertures(faire(), x.d);
  assert.deepEqual(x.envois.map(m => m.to).sort(), ['ana@x.co', 'zoe@x.co']);
});

test('pages réelles : Jamaica et une soirée ne comptent qu’une fois en vente', async () => {
  const lireP = n => JSON.parse(readFileSync(new URL(`../donnees/pages/${n}.json`, import.meta.url), 'utf8'));
  const J = lireP('jamaica'), W = lireP('dc-welcome-party');
  const voir = (o, s) => pagesEnVente(async k => (Object.hasOwn(o, k) ? JSON.stringify(o[k]) : null), new Set([s]), '2026-12-26').then(m => m.get(s));
  assert.equal(await voir({}, 'jamaica'), undefined);
  const j = await voir({ 'site:page:en:jamaica': { ...J, statut: 'en_vente', reserver: { texte: 'Book', href: '/book' } } }, 'jamaica');
  assert.deepEqual([j.genre, j.chemin, j.ville, j.libre], ['voyage', '/jamaica', 'Jamaica', true]);
  const annonce = { ...W, statut: 'annonce', date: '2027-09-02', landing: true };
  assert.equal(await voir({ 'site:page:en:dc-welcome-party': annonce }, W.slug), undefined);
  assert.deepEqual((await voir({ 'site:page:en:dc-welcome-party': { ...annonce, statut: 'en_vente' } }, W.slug)).billets, [W.billet_id]);
});

test('Admin › Séjours : les inscrits du billet d’un séjour rejoignent la liste d’intérêt, pas ceux d’une ville', async () => {
  const { traiter } = require('../netlify/functions/admin-trip-blast.js');
  const b = fausseBase({ trip_interests: [{ id: 1, first_name: 'Old', email: 'old@x.co', submitted_at: '2026-10-01T00:00:00Z' }], app_settings: [ligne('jamaica', 'kim@x.co', { prenom: 'Kim', tel: '+33612345678' }), ligne('paris', 'ana@x.co')] }, { reel: true });
  const o = { env: { ...env }, requireRole: async () => ({ id: 1 }), getSupabase: () => b, lireDesinscrits: async () => new Set(), lireSejours: async () => new Map([['jamaica', 'Jamaica']]), charger: async () => {} };
  const { contacts } = JSON.parse((await traiter({ httpMethod: 'GET' }, o)).body);
  assert.deepEqual(contacts.map(c => [c.email, c.first_name]), [['kim@x.co', 'Kim'], ['old@x.co', 'Old']]);
});
