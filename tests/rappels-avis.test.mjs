// AU6 : e-mails automatiques la veille, le jour J et le lendemain d'une soirée (un par client et par soirée),
// puis avis laissés depuis l'e-mail du lendemain, publiés tout seuls au-dessus d'un seuil d'étoiles, modérés dans l'admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const { traiterRappels } = require('../netlify/functions/rappels-soirees.js');
const avis = require('../netlify/functions/lib/avis.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const fn = require('../netlify/functions/avis.js');
const adminAvis = require('../netlify/functions/admin-avis.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');

const DEFS = [
  { id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', time: '10 PM – 4 AM', location: 'Kadoc' },
  { id: 'pt27_beach_day', name: 'Beach Day', date: 'June 6, 2027', time: '2 PM – 9 PM' },
  { id: 'pt27_closing', name: 'Closing Night', date: 'June 4, 2027' },
  { id: 'pt27_pass', name: 'Pass', date: 'June 5 - June 13, 2027' },
];
const billet = (code, ticket_id, email, extra = {}) => ({ ticket_code: code, ticket_id, holder_email: email, holder_name: 'Ama Kofi', status: 'valid', ...extra });
const base = () => fausseBase({ app_settings: [], event_tickets: [
  billet('A1', 'pt27_welcome_party', 'ama@x.co'), billet('A2', 'pt27_welcome_party', 'AMA@x.co'), // 2 billets, 1 e-mail
  billet('B1', 'pt27_welcome_party', 'bob@x.co', { status: 'refunded' }),
  billet('C1', 'pt27_beach_day', 'cat@x.co'),
  billet('D1', 'pt27_closing', 'dan@x.co'),
  billet('E1', 'pt27_pass', 'eve@x.co'),
] }, { reel: true });
/** Envoi par lots, e-mail par e-mail dans les tests : `un` lève si l'adresse est refusée. */
const parLots = un => async lot => Promise.all(lot.map(async m => { try { await un(m); return { email: m.to, ok: true }; } catch (e) { return { email: m.to, ok: false, error: e.message }; } }));
const opts = (envois, extra = {}) => ({
  envoyer: parLots(async m => { envois.push(m); }), definitions: () => DEFS, maintenant: new Date('2027-06-05T10:07:00Z'),
  liens: async () => new Map([['pt27_welcome_party', '/portimao#soiree-welcome-party'], ['pt27_beach_day', '/portimao#soiree-beach-day'], ['pt27_closing', '/portimao#soiree-closing']]),
  noms: async () => new Map(), charger: async () => {}, ...extra,
});

test('jour J, veille, lendemain : un e-mail par client et par soirée ; billets non valables et pass (plusieurs jours) ignorés', async () => {
  emails.oublierEmails();
  const b = base(), envois = [];
  const r = await traiterRappels(b, opts(envois));
  const par = Object.fromEntries(envois.map(m => [m.to, m]));
  assert.deepEqual(Object.keys(par).sort(), ['ama@x.co', 'cat@x.co', 'dan@x.co']);
  assert.match(par['ama@x.co'].subject, /^Today: /, 'jour J');
  assert.match(par['cat@x.co'].subject, /tomorrow/i, 'veille');
  assert.match(par['dan@x.co'].subject, /how was/i, 'lendemain');
  assert.match(par['ama@x.co'].html, /Kadoc/);
  assert.match(par['ama@x.co'].html, /10 PM/);
  assert.match(par['dan@x.co'].html, /https:\/\/makenaevents\.com\/portimao\?avis=[^"#&]+&amp;n=5#avis/, 'lien avis 5 étoiles');
  assert.deepEqual(r, { envoyes: 3, erreurs: 0 });
  /* relancé le même jour : rien n'est renvoyé */
  const encore = [];
  await traiterRappels(b, opts(encore));
  assert.equal(encore.length, 0);
});

test('e-mail coupé dans l’admin (Réglages › E-mails) : pas envoyé ; échec d’envoi : retenté au passage suivant', async () => {
  emails.appliquerEmails({ soiree_veille: { actif: false } });
  const b = base(), envois = [];
  await traiterRappels(b, opts(envois));
  assert.equal(envois.some(m => m.to === 'cat@x.co'), false);
  emails.oublierEmails();
  const b2 = base();
  let n = 0;
  const r = await traiterRappels(b2, opts([], { envoyer: parLots(async m => { if (m.to === 'dan@x.co' && !n++) throw new Error('panne'); }) }));
  assert.equal(r.erreurs, 1);
  const apres = [];
  await traiterRappels(b2, opts(apres));
  assert.deepEqual(apres.map(m => m.to), ['dan@x.co']);
});

test('avis : jeton signé (billet + e-mail), jamais falsifiable', () => {
  const j = avis.jeton('pt27_closing', 'Dan@X.co');
  assert.deepEqual(avis.lireJeton(j), { billet: 'pt27_closing', email: 'dan@x.co' });
  // un caractère du milieu vraiment changé : remplacer la fin par « xx » redonnait parfois le vrai jeton
  assert.equal(avis.lireJeton(j.slice(0, -8) + (j.at(-8) === 'A' ? 'B' : 'A') + j.slice(-7)), null);
  assert.equal(avis.lireJeton('n.importe'), null);
});

test('avis : déposé depuis le lien, publié seul à 4 étoiles et plus, sinon en attente ; un seul avis par personne et soirée', async () => {
  emails.oublierEmails();
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  const poster = c => fn.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '1.2.3.' + Math.floor(Math.random() * 200) }, body: JSON.stringify(c) });
  const j = avis.jeton('pt27_closing', 'dan@x.co');
  assert.equal((await poster({ c: j, note: 5, texte: 'Best night of the year', prenom: 'Dan' })).statusCode, 200);
  assert.equal((await poster({ c: j, note: 5, texte: 'Changed my mind: still the best', prenom: 'Dan' })).statusCode, 200);
  assert.equal((await poster({ c: avis.jeton('pt27_closing', 'eve@x.co'), note: 2, texte: 'Too crowded', prenom: 'Eve' })).statusCode, 200);
  assert.equal((await poster({ c: 'faux', note: 5 })).statusCode, 400);
  assert.equal((await poster({ c: j, note: 9 })).statusCode, 400);
  assert.equal(b.tables.app_settings.filter(l => l.key.startsWith(avis.PREFIXE)).length, 2);
  const pub = JSON.parse((await fn.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ids: 'pt27_closing,pt27_beach_day' } })).body);
  assert.equal(pub.nombre, 1);
  assert.deepEqual(pub.avis.map(a => [a.prenom, a.note, a.texte]), [['Dan', 5, 'Changed my mind: still the best']]);
  assert.equal(JSON.stringify(pub).includes('@'), false, 'aucune adresse e-mail publiée');
});

test('modération (propriétaire) : liste, publier, masquer ; autres rôles refusés', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  await avis.enregistrer({ billet: 'pt27_closing', email: 'eve@x.co', note: 2, texte: 'Too crowded', prenom: 'Eve' }, { seuil: 4 });
  const appel = (role, methode, corps) => adminAvis.handler({ httpMethod: methode, headers: { authorization: 'Bearer ' + createAdminToken('lea', { role, src: 'env' }) }, body: corps ? JSON.stringify(corps) : '' });
  assert.equal((await appel('editeur', 'GET')).statusCode, 403);
  const l = JSON.parse((await appel('proprietaire', 'GET')).body).avis;
  assert.equal(l.length, 1); assert.equal(l[0].statut, 'attente'); assert.equal(l[0].email, 'eve@x.co');
  assert.equal((await appel('proprietaire', 'POST', { cle: l[0].cle, statut: 'publie' })).statusCode, 200);
  assert.equal((await avis.publics(['pt27_closing'])).nombre, 1);
  assert.equal((await appel('proprietaire', 'POST', { cle: l[0].cle, statut: 'masque' })).statusCode, 200);
  assert.equal((await avis.publics(['pt27_closing'])).nombre, 0);
  assert.equal((await appel('proprietaire', 'POST', { cle: 'site:autre', statut: 'publie' })).statusCode, 400);
});

test('modération : chaque avis porte le nom affiché de sa soirée (renommée dans l’admin, sinon catalogue, sinon identifiant)', () => {
  const l = avis.nommer([{ billet: 'pt27_welcome_party' }, { billet: 'pt27_beach_day' }, { billet: 'inconnu' }], new Map([['pt27_welcome_party', 'Welcome Party · Kadoc']]), DEFS);
  assert.deepEqual(l.map(a => a.soiree), ['Welcome Party · Kadoc', 'Beach Day', 'inconnu']);
});

/* AM4 : anti-spam des avis — liens ou mots interdits → en attente ; un avis se modifie 7 jours, puis il est figé */
test('anti-spam : un lien ou un mot interdit met l’avis en attente même à 5 étoiles ; mots réglables', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  for (const texte of ['Great night, more at https://spam.example', 'Visit www.spam.biz now', 'cheap tickets at spam.com']) {
    assert.equal(await avis.enregistrer({ billet: 'pt27_closing', email: 'a' + texte.length + '@x.co', note: 5, texte, prenom: 'A' }, { seuil: 4 }), 'attente', texte);
  }
  assert.equal(await avis.enregistrer({ billet: 'pt27_closing', email: 'm@x.co', note: 5, texte: 'Total SCAM night', prenom: 'M' }, { seuil: 4, motsInterdits: ['scam', 'arnaque'] }), 'attente');
  assert.equal(await avis.enregistrer({ billet: 'pt27_closing', email: 'n@x.co', note: 5, texte: 'Scampi was great, 10/10 night', prenom: 'N' }, { seuil: 4, motsInterdits: ['scam'] }), 'publie', 'mot entier seulement');
  assert.equal(await avis.enregistrer({ billet: 'pt27_closing', email: 'p@x.co', note: 5, texte: 'Best night', prenom: 'Visit spam.com' }, { seuil: 4 }), 'attente', 'prénom aussi');
  assert.deepEqual(avis.motsDe('scam, Arnaque ;  fake\nbad'), ['scam', 'arnaque', 'fake', 'bad']);
});

test('anti-spam : modifiable pendant 7 jours, ensuite refusé (409) ; un avis masqué reste masqué', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  const t0 = new Date('2027-08-04T10:00:00Z');
  const ev = { billet: 'pt27_closing', email: 'dan@x.co', note: 5, texte: 'Great', prenom: 'Dan' };
  await avis.enregistrer(ev, { seuil: 4, maintenant: t0 });
  assert.equal(await avis.enregistrer({ ...ev, texte: 'Still great' }, { seuil: 4, maintenant: new Date('2027-08-10T10:00:00Z') }), 'publie');
  await assert.rejects(avis.enregistrer({ ...ev, texte: 'Changed' }, { seuil: 4, maintenant: new Date('2027-08-12T10:00:00Z') }), e => e.code === 409);
  const v = JSON.parse(b.tables.app_settings.find(l => l.key.startsWith(avis.PREFIXE)).value);
  assert.equal(v.texte, 'Still great'); assert.equal(v.premier, t0.toISOString());
});

test('anti-spam (fonction) : avis figé → 409 avec un message clair ; mots interdits lus dans Réglages › E-mails', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  emails.appliquerEmails({ soiree_lendemain: { mots_interdits: 'scam' } });
  const poster = c => fn.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '9.9.9.' + Math.floor(Math.random() * 200) }, body: JSON.stringify(c) });
  const r = await poster({ c: avis.jeton('pt27_closing', 'z@x.co'), note: 5, texte: 'scam party', prenom: 'Z' });
  assert.equal(JSON.parse(r.body).publie, false);
  const vieux = { billet: 'pt27_closing', email: 'old@x.co', note: 4, texte: 'ok', prenom: 'O', statut: 'publie', date: '2020-01-01T00:00:00Z', premier: '2020-01-01T00:00:00Z' };
  b.tables.app_settings.push({ key: avis.PREFIXE + 'pt27_closing:' + avis.empreinte('old@x.co'), value: JSON.stringify(vieux) });
  const r2 = await poster({ c: avis.jeton('pt27_closing', 'old@x.co'), note: 5, texte: 'again', prenom: 'O' });
  assert.equal(r2.statusCode, 409);
  assert.match(JSON.parse(r2.body).error, /already/i);
  emails.appliquerEmails(null);
});
