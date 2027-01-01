// Notifications push de l'Admin : qui reçoit, une seule fois, sans jamais gêner un paiement ni une inscription, sans donnée de client.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
const envois = []; let refus = null;
fauxModule('web-push', { generateVAPIDKeys: () => ({ publicKey: 'PUB' + Math.random(), privateKey: 'PRIVEE' }), sendNotification: async (sub, corps, o) => { if (refus) throw Object.assign(new Error('x'), { statusCode: refus }); envois.push({ sub, m: JSON.parse(corps), o }); } });
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test', ADMIN_USERNAME: 'chef', ADMIN_PASSWORD: 'mot-de-passe' });
const push = require('../netlify/functions/lib/push.js'), dire = require('../netlify/functions/lib/push-messages.js'), { verifierStock } = require('../netlify/functions/lib/push-stock.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js'), { handler } = require('../netlify/functions/admin-push.js');

const ABO = (n = 1, h = 'fcm.googleapis.com') => ({ endpoint: `https://${h}/fcm/send/tel-${n}`, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
const appel = async (corps, { nom = 'chef', role = 'proprietaire', jeton } = {}) => {
  const r = await handler({ httpMethod: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + (jeton ?? createAdminToken(nom, { role })) }, body: corps && JSON.stringify(corps) });
  return { statut: r.statusCode, d: JSON.parse(r.body), brut: r.body };
};
const activer = async (n, choix, o) => { const r = await appel({ action: 'activer', abonnement: ABO(n), appareil: 'Android, Chrome', langue: 'fr' }, o); if (choix && r.statut === 200) await appel({ action: 'choix', id: r.d.telephone.id, choix }, o); return r; };
let base, erreurs;
beforeEach(() => { base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base); push.oublier(); envois.length = 0; refus = null; erreurs = console.error; });
afterEach(() => { console.error = erreurs; });
const muet = () => { const l = []; console.error = (...a) => l.push(a.join(' ')); return l; };
const M = dire.essai();

test('un téléphone activé reçoit tout, puis seulement ses choix ; la clé privée et l’abonnement ne sortent jamais', async () => {
  const r = await activer(1); assert.equal(r.statut, 200); assert.deepEqual(r.d.telephone.choix, push.EVENEMENTS);
  const g = await appel(); assert.match(g.d.cle, /^PUB/); assert.equal(g.d.telephones.length, 1); assert.doesNotMatch(g.brut, /PRIVEE|fcm\.googleapis|BBBB/);
  assert.equal(await push.prevenir('vente', M), 1);
  assert.equal((await appel({ action: 'choix', id: r.d.telephone.id, choix: ['message', 'inconnu'] })).statut, 200);
  assert.equal(await push.prevenir('vente', M), 0); assert.equal(await push.prevenir('message', M), 1);
  assert.deepEqual((await appel()).d.telephones[0].choix, ['message']);
  const cle = (await appel()).d.cle; await activer(2); assert.equal((await appel()).d.cle, cle, 'une seule paire de clés pour tous');
  assert.deepEqual((await activer(1)).d.telephone.choix, ['message'], 'réactivé sans choix : les siens restent');
});

test('sans compte propriétaire : refusé ; adresse hors des services de notification : refusée', async () => {
  assert.equal((await appel(null, { jeton: '' })).statut, 401);
  for (const role of ['editeur', 'accueil']) assert.equal((await activer(1, null, { role })).statut, 403);
  for (const h of ['evil.example', '169.254.169.254', 'fcm.googleapis.com.evil.example', 'localhost']) assert.equal((await appel({ action: 'activer', abonnement: ABO(1, h) })).statut, 400, h);
  assert.equal((await appel({ action: 'activer', abonnement: { ...ABO(), endpoint: 'http://fcm.googleapis.com/x' } })).statut, 400);
  for (const h of ['web.push.apple.com', 'updates.push.services.mozilla.com', 'db5p.notify.windows.com']) assert.ok(push.abonnementValide(ABO(1, h)), h);
  assert.equal((await appel({ action: 'seuil', seuil: 99 })).statut, 400); assert.equal((await appel({ action: 'choix', id: '../x', choix: [] })).statut, 400);
  assert.equal(base.tables.app_settings.length, 0);
});

test('le même événement n’est dit qu’une fois, même demandé deux fois en même temps', async () => {
  await activer(1);
  const r = await Promise.all([push.prevenir('vente', M, { id: 'cs_1' }), push.prevenir('vente', M, { id: 'cs_1' })]);
  assert.equal(r[0] + r[1], 1); assert.equal(await push.prevenir('vente', M, { id: 'cs_2' }), 1);
  const j = () => base.tables.app_settings.filter(l => l.key.startsWith('site:push:journal:')); assert.equal(j().length, 2);
  j()[0].value = j()[0].value.replace(/"le":"\d{4}/, '"le":"2020'); await push.menage(base); assert.equal(j().length, 1, 'plus de 30 jours : effacée');
});

test('téléphone mort (410) : oublié ; panne du service : gardé ; envoi lent ou base en panne : rien ne lève', async () => {
  const l = muet(); await activer(1); refus = 500; assert.equal(await push.prevenir('vente', M), 0); assert.equal((await appel()).d.telephones.length, 1);
  refus = 410; await push.prevenir('vente', M); assert.equal((await appel()).d.telephones.length, 0);
  refus = null; await activer(1); const t = Date.now();
  assert.equal(await push.prevenir('vente', M, { max: 60, envoi: () => new Promise(() => {}) }), 0); assert.ok(Date.now() - t < 1000);
  utiliserBase(fausseBase({}, { erreurs: { 'app_settings:select': { message: 'panne' } } })); push.oublier();
  assert.equal(await push.prevenir('vente', M), 0); assert.ok(l.length >= 3);
});

test('compte supprimé, coupé ou mot de passe changé : plus rien ne part', async () => {
  const a = { nom: 'lea', src: 'compte', conn: 2000, langue: 'fr', choix: ['vente'], sub: ABO() };
  base.tables.app_settings.push({ key: push.ABO + 'a'.repeat(24), value: JSON.stringify(a) });
  const comptes = require('../netlify/functions/lib/comptes.js');
  const avec = async l => { comptes.viderCache(); push.oublier(); return push.prevenir('vente', M, { lireCompte: async () => JSON.stringify(l) }); };
  const lea = { nom: 'lea', role: 'proprietaire', hash: 'x' };
  assert.equal(await avec([lea]), 1); assert.equal(await avec([]), 0); assert.equal(await avec([{ ...lea, actif: false }]), 0); assert.equal(await avec([{ ...lea, role: 'accueil' }]), 0);
  assert.equal(await avec([{ ...lea, depuis: new Date(3000e3).toISOString() }]), 0); comptes.viderCache();
});

test('téléphone retiré : il ne revient pas seul ; abonnement changé par le navigateur : même téléphone, mêmes choix', async () => {
  const { d: { telephone: { id } } } = await activer(1, ['avis']), ren = (n, k = id) => appel({ action: 'renouveler', id: k, abonnement: ABO(n) });
  muet(); refus = 410; await push.prevenir('avis', M); refus = null; assert.equal(await push.prevenir('avis', M), 0, 'mort : plus d’envoi');
  const r = await ren(2); assert.equal(r.statut, 200); assert.deepEqual(r.d.telephone.choix, ['avis']); assert.equal((await appel()).d.telephones.length, 1); assert.equal(await push.prevenir('avis', M), 1);
  await appel({ action: 'retirer', id: r.d.telephone.id }); assert.equal((await ren(2, r.d.telephone.id)).statut, 404); assert.equal((await appel()).d.telephones.length, 0);
});
test('compte de Netlify : mot de passe changé, plus rien ne part', async () => {
  await activer(1, null, { jeton: createAdminToken('chef', { mdp: 'mot-de-passe' }) }); assert.equal(await push.prevenir('vente', M), 1);
  process.env.ADMIN_PASSWORD = 'nouveau'; try { assert.equal(await push.prevenir('vente', M), 0); } finally { process.env.ADMIN_PASSWORD = 'mot-de-passe'; }
});

test('textes : montant et billets, deux langues, jamais le client', async () => {
  const s = { id: 'cs', amount_total: 8550, currency: 'eur', metadata: {}, customer_details: { name: 'Ana Silva', email: 'ana@client.co' } };
  const m = dire.vente(s, [{ description: 'Welcome Party', quantity: 2 }, { description: 'Processing Fee', quantity: 1 }]);
  assert.match(m.fr.titre, /Nouvelle vente : 85,50/); assert.match(m.en.titre, /New sale: €85\.50/); assert.equal(m.fr.texte, 'Welcome Party × 2'); assert.equal(m.url, '/admin/#/ventes');
  assert.doesNotMatch(JSON.stringify(m), /ana/i);
  assert.match(dire.vente({ ...s, metadata: { booking_type: 'trip' } }, []).fr.titre, /séjour/); assert.match(dire.vente({ ...s, amount_total: 0 }, []).fr.titre, /offert/);
  assert.equal(dire.inscrit('notif', ['paris', 'punta-cana']).fr.texte, 'Get notified : Paris, Punta Cana');
});

const LIGNE = (t = 'p1') => [{ quantity: 1, price: { product: { metadata: { ticket_id: 'pt27_welcome_party', tier_id: t } } } }];
const stock = (sold, capacity = 100, o = {}) => async () => ({ name: 'Welcome Party', tiers: [{ id: 'p1', name: 'Early', capacity, sold, active: sold < capacity }, { id: 'p2', name: 'Regular', capacity: 50, sold: 0, active: sold >= capacity }], ...o });
test('release : bientôt épuisée au seuil choisi, puis épuisée, une fois chacune', async () => {
  await activer(1); const noms = async () => new Map(), v = d => verifierStock(LIGNE(), { dispo: d, noms });
  assert.equal(await v(stock(89)), 0); assert.equal(await v(stock(90)), 1); assert.equal(await v(stock(95)), 0, 'déjà dit');
  assert.equal(envois[0].m.titre, 'Early bientôt épuisée'); assert.match(envois[0].m.texte, /Welcome Party : 10 places restantes/);
  assert.equal(await v(stock(100)), 1); assert.match(envois[1].m.texte, /Regular est en vente/); assert.equal(await v(stock(100)), 0);
  assert.equal(await v(stock(190, 200)), 1, 'places ajoutées : nouvelle alerte possible');
  await appel({ action: 'seuil', seuil: 20 }); assert.equal((await appel()).d.seuil, 20); assert.equal(await v(stock(240, 300)), 1);
  assert.equal(await v(stock(99, 99, { fermee: true })), 0); assert.equal(await verifierStock([], { noms }), 0);
});
test('release : personne ne l’a choisie, rien ne sonne mais la cloche le garde, une fois', async () => {
  await activer(1, ['vente']); const o = { dispo: stock(100), noms: async () => new Map() };
  assert.equal(await verifierStock(LIGNE(), o), 0); await verifierStock(LIGNE(), o); assert.equal(envois.length, 0);
  assert.equal(base.tables.app_settings.filter(l => l.key.startsWith('site:push:journal:') && /"type":"epuise"/.test(l.value)).length, 1);
});

test('inscription : une notification, pas une de plus quand la même personne complète ; service muet : l’inscription passe', async () => {
  await activer(1); let ip = 0; const liste = require('../netlify/functions/liste-courte.js').handler;
  const s = c => liste({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.77.0.${++ip}` }, body: JSON.stringify(c) });
  await s({ email: 'ana@x.co', liste: 'notif:paris' }); await s({ email: 'ana@x.co', liste: 'notif:paris', prenom: 'Ana' });
  assert.equal(envois.length, 1); assert.equal(envois[0].m.texte, 'Get notified : Paris'); assert.doesNotMatch(JSON.stringify(envois[0].m), /ana/);
  refus = 500; muet(); assert.equal((await s({ email: 'bob@x.co', liste: 'notif:paris' })).statusCode, 200);
});

test('essai et retrait : seulement son propre téléphone pour l’essai', async () => {
  const { d: { telephone: { id } } } = await activer(1); assert.equal((await appel({ action: 'essai', id })).statut, 200); assert.equal(envois[0].m.titre, 'Essai réussi');
  process.env.ADMIN_USERS = 'autre:mdp'; try { assert.equal((await appel({ action: 'essai', id }, { nom: 'autre' })).statut, 404); } finally { delete process.env.ADMIN_USERS; }
  refus = 410; assert.equal((await appel({ action: 'essai', id })).statut, 502); refus = null; await activer(1);
  await appel({ action: 'retirer', id }); assert.equal((await appel()).d.telephones.length, 0);
});

test('chaque événement proposé est branché quelque part', () => {
  const lire = f => readFileSync(new URL('../netlify/functions/' + f, import.meta.url), 'utf8');
  const code = ['lib/notif-vente.js', 'stripe-webhook.js', 'liste-courte.js', 'trip-interest.js', 'contact-message.js', 'ambassador-apply.js', 'avis.js', 'groupe-creer.js', 'groupes-echeances.js', 'lib/echeances.js', 'surveillance.js'].map(lire).join('\n') + lire('lib/push-stock.js').replace(/'(presque|epuise)' :/g, "prevenir('$1'");
  for (const e of push.EVENEMENTS) assert.match(code, new RegExp(`(prevenir|pousser)\\('${e}'|'${e}'`), e);
  const w = lire('stripe-webhook.js'); assert.equal(w.split('pousserVente(session, lineItems)').length, 4); assert.ok(w.lastIndexOf('pousserVente(') > w.lastIndexOf('await sendTicketsAutomatically('), 'les billets partent d’abord');
  assert.match(w, /verifierStock\(lineItems\)/);
});

test('service worker : notification affichée, adresse toujours dans /admin/', async () => {
  const h = {}, montrees = [], ouvertes = [];
  const self = { location: { origin: 'https://m.co' }, addEventListener: (n, f) => { h[n] = f; }, registration: { showNotification: async (t, o) => { montrees.push({ t, ...o }); } }, clients: { matchAll: async () => self.liste, openWindow: async u => { ouvertes.push(u); } }, liste: [] };
  new Function('self', 'fetch', 'Response', readFileSync(new URL('../admin/sw.js', import.meta.url), 'utf8'))(self, null, null);
  let att; const ev = o => ({ waitUntil: p => { att = p; }, ...o });
  h.push(ev({ data: { json: () => ({ titre: 'Vente', texte: 'x', url: '/admin/#/ventes', tag: 'v' }) } })); await att; assert.equal(montrees[0].t, 'Vente'); assert.equal(montrees[0].tag, 'v');
  h.push(ev({ data: { json: () => { throw new Error('x'); } } })); await att; assert.equal(montrees[1].t, 'Makena Admin');
  const clic = async url => { h.notificationclick(ev({ notification: { close() {}, data: { url } } })); await att; };
  await clic('/admin/#/ventes'); await clic('https://evil.co/admin/'); await clic('/autre'); assert.deepEqual(ouvertes, ['https://m.co/admin/#/ventes', 'https://m.co/admin/', 'https://m.co/admin/']);
  const recus = []; self.liste = [{ url: 'https://m.co/admin/', visibilityState: 'visible', postMessage: m => recus.push(m), focus: async () => recus.push('devant') }];
  await clic('/admin/#/avis'); assert.deepEqual(recus, [{ type: 'ad:ouvrir', hash: '#/avis' }, 'devant']); assert.equal(ouvertes.length, 3);
  h.push(ev({ data: { json: () => ({ titre: 'x', n: 'abc' }) } })); await att; assert.equal(montrees.at(-1).data.n, 'abc'); assert.deepEqual(recus.at(-1), { type: 'ad:notif' });
  self.liste = []; h.notificationclick(ev({ notification: { close() {}, data: { url: '/admin/#/avis', n: 'abc' } } })); await att; assert.equal(ouvertes.at(-1), 'https://m.co/admin/?n=abc#/avis');
});
