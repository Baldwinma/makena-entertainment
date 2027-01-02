// Comptes nommés et rôles : propriétaire (tout), éditeur (pages, images), accueil (scan). Mots de passe hachés,
// jamais renvoyés ; un compte supprimé, désactivé, changé de rôle ou de mot de passe perd ses sessions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { baseMemoire } from './aide-admin.mjs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const comptes = require('../netlify/functions/lib/comptes.js');
const auth = require('../netlify/functions/lib/admin-auth.js');
const { createAdminToken } = auth;

const ev = jeton => ({ headers: { authorization: 'Bearer ' + jeton } });
const stocker = (base, l) => base.m.set(comptes.CLE, { value: JSON.stringify(l), updated_at: '2026-12-01T00:00:00+00:00', updated_by: 'x' });
const appel = (base, jeton, { methode = 'GET', query = '', corps } = {}) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
  method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true }).then(async r => ({ statut: r.status, corps: await r.json() }));

test('mot de passe haché (scrypt, sel aléatoire) et vérifié', () => {
  const h = comptes.hacher('un-long-mot-de-passe');
  assert.match(h, /^scrypt\$/);
  assert.notEqual(h, comptes.hacher('un-long-mot-de-passe'));
  assert.ok(comptes.verifierMdp('un-long-mot-de-passe', h));
  assert.ok(!comptes.verifierMdp('autre', h));
  assert.ok(!comptes.verifierMdp('x', 'nimporte'));
});

test('connexion : compte de l’environnement propriétaire, comptes stockés avec leur rôle, compte désactivé refusé', async () => {
  const env = { ADMIN_USERNAME: 'Patron', ADMIN_PASSWORD: 'motdepasse-env' };
  const l = [{ nom: 'ama', role: 'editeur', hash: comptes.hacher('mot-de-passe-ama') }, { nom: 'kofi', role: 'accueil', hash: comptes.hacher('mot-de-passe-kofi'), actif: false }];
  const lire = async () => JSON.stringify(l);
  assert.deepEqual(await comptes.authentifier('patron', 'motdepasse-env', { env, lire }), { username: 'Patron', role: 'proprietaire', src: 'env' });
  assert.deepEqual(await comptes.authentifier('AMA', 'mot-de-passe-ama', { env, lire }), { username: 'ama', role: 'editeur', src: 'compte' });
  assert.equal(await comptes.authentifier('ama', 'faux', { env, lire }), null);
  assert.equal(await comptes.authentifier('kofi', 'mot-de-passe-kofi', { env, lire }), null);
  /* base en panne : une erreur (admin-login répond 503), pas « mauvais mot de passe » */
  await assert.rejects(comptes.authentifier('ama', 'mot-de-passe-ama', { env, lire: async () => { throw new Error('panne'); } }), /comptes illisibles/);
});

test('droits par rôle ; ancien jeton sans rôle = propriétaire', async () => {
  comptes.viderCache();
  const lire = async () => JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }, { nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]);
  const ed = createAdminToken('ama', { role: 'editeur', src: 'compte' });
  const ac = createAdminToken('kofi', { role: 'accueil', src: 'compte' });
  assert.ok(await auth.requireRole(ev(ed), 'pages', lire));
  assert.ok(await auth.requireRole(ev(ed), 'images', lire));
  assert.equal(await auth.requireRole(ev(ed), 'gestion', lire), null);
  assert.equal(await auth.requireRole(ev(ed), 'scan', lire), null);
  assert.ok(await auth.requireRole(ev(ac), 'scan', lire));
  assert.equal(await auth.requireRole(ev(ac), 'pages', lire), null);
  assert.ok(await auth.requireRole(ev(createAdminToken('lea')), 'comptes', lire));
});

test('session coupée : compte supprimé, rôle changé, mot de passe changé après la connexion', async () => {
  const jeton = createAdminToken('ama', { role: 'editeur', src: 'compte' });
  const essai = async l => { comptes.viderCache(); return auth.requireRole(ev(jeton), 'pages', async () => JSON.stringify(l)); };
  assert.ok(await essai([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }]));
  assert.equal(await essai([]), null);
  assert.equal(await essai([{ nom: 'ama', role: 'accueil', hash: 'scrypt$a$b' }]), null);
  assert.equal(await essai([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b', actif: false }]), null);
  assert.equal(await essai([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b', depuis: new Date(Date.now() + 5000).toISOString() }]), null);
});

test('admin du site : l’éditeur modifie les pages, pas les billets ni les comptes ; l’accueil ne touche à rien', async () => {
  comptes.viderCache();
  const b = baseMemoire();
  stocker(b, [{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }, { nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]);
  const ed = createAdminToken('ama', { role: 'editeur', src: 'compte' });
  const ac = createAdminToken('kofi', { role: 'accueil', src: 'compte' });
  assert.equal((await appel(b, ed, { query: '?action=liste' })).statut, 200);
  assert.equal((await appel(b, ed, { methode: 'POST', corps: { action: 'brouillon', id: 'privacy', contenu: DEFAUTS.privacy, version: null } })).statut, 200);
  const refus = await appel(b, ed, { methode: 'POST', corps: { action: 'billets', billets: [], version: null } });
  assert.deepEqual([refus.statut, refus.corps.erreur], [403, 'droits']);
  assert.equal((await appel(b, ed, { query: '?action=billets' })).statut, 403);
  assert.equal((await appel(b, ed, { query: '?action=comptes' })).statut, 403);
  assert.equal((await appel(b, ac, { query: '?action=liste' })).statut, 403);
  assert.equal((await appel(b, ac, { query: '?action=moi' })).corps.role, 'accueil');
});

test('gestion des comptes par le propriétaire : création hachée, liste sans empreinte, règles', async () => {
  comptes.viderCache();
  process.env.ADMIN_USERNAME = 'patron'; process.env.ADMIN_PASSWORD = 'motdepasse-env';
  const b = baseMemoire();
  const p = createAdminToken('patron');
  const creer = (corps, jeton = p) => appel(b, jeton, { methode: 'POST', corps: { action: 'compte', ...corps } });
  let r = await creer({ nom: 'ama', role: 'editeur', mdp: 'mot-de-passe-ama', version: null });
  assert.equal(r.statut, 200);
  const stocke = JSON.parse(b.m.get(comptes.CLE).value);
  assert.equal(stocke[0].nom, 'ama');
  assert.ok(comptes.verifierMdp('mot-de-passe-ama', stocke[0].hash));
  assert.ok(!b.m.get(comptes.CLE).value.includes('mot-de-passe-ama'));
  r = await appel(b, p, { query: '?action=comptes' });
  assert.equal(r.statut, 200);
  assert.deepEqual(r.corps.comptes.map(c => [c.nom, c.role, c.env || false]), [['patron', 'proprietaire', true], ['ama', 'editeur', false]]);
  assert.ok(!JSON.stringify(r.corps).includes('scrypt'));
  const v = r.corps.version;
  assert.equal((await creer({ nom: 'ama', role: 'accueil', mdp: 'mot-de-passe-2', version: v, nouveau: true })).corps.erreur, 'pris');
  assert.equal((await creer({ nom: 'PATRON', role: 'accueil', mdp: 'mot-de-passe-2', version: v, nouveau: true })).corps.erreur, 'pris');
  assert.equal((await creer({ nom: 'kofi', role: 'accueil', mdp: 'court', version: v, nouveau: true })).corps.erreur, 'mdp');
  assert.equal((await creer({ nom: 'k o', role: 'accueil', mdp: 'mot-de-passe-kofi', version: v, nouveau: true })).corps.erreur, 'nom');
  assert.equal((await creer({ nom: 'kofi', role: 'roi', mdp: 'mot-de-passe-kofi', version: v, nouveau: true })).corps.erreur, 'role');
  assert.equal((await creer({ nom: 'kofi', role: 'accueil', mdp: 'mot-de-passe-kofi', version: 'vieux', nouveau: true })).statut, 409);
  r = await creer({ nom: 'ama', role: 'accueil', version: v });
  assert.equal(r.statut, 200);
  const apres = JSON.parse(b.m.get(comptes.CLE).value)[0];
  assert.equal(apres.role, 'accueil');
  assert.equal(apres.hash, stocke[0].hash, 'mot de passe gardé si non fourni');
  r = await appel(b, p, { methode: 'POST', corps: { action: 'compte-supprimer', nom: 'ama', version: r.corps.version } });
  assert.equal(r.statut, 200);
  assert.deepEqual(JSON.parse(b.m.get(comptes.CLE).value), []);
  const ed = createAdminToken('ama', { role: 'editeur', src: 'compte' });
  assert.equal((await creer({ nom: 'zed', role: 'proprietaire', mdp: 'mot-de-passe-zed', version: null }, ed)).statut, 401);
  delete process.env.ADMIN_USERNAME; delete process.env.ADMIN_PASSWORD;
});

test('connexion (admin-login) avec un compte stocké : rôle dans la réponse et le jeton', async () => {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  const hash = comptes.hacher('mot-de-passe-ama');
  const vrai = globalThis.fetch;
  globalThis.fetch = async u => new Response(JSON.stringify(String(u).includes('site%3Acomptes') ? [{ value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash }]) }] : []), { status: 200 });
  try {
    const { handler } = require('../netlify/functions/admin-login.js');
    const r = await handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ username: 'ama', password: 'mot-de-passe-ama' }) });
    assert.equal(r.statusCode, 200);
    const c = JSON.parse(r.body);
    assert.equal(c.role, 'editeur');
    assert.equal(auth.requireAdmin(ev(c.token)).role, 'editeur');
    const non = await handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ username: 'ama', password: 'faux-mot-de-passe' }) });
    assert.equal(non.statusCode, 401);
  } finally { globalThis.fetch = vrai; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});

test('admin-settings refuse d’écrire une clé « site: » (comptes, pages)', async () => {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  try {
    const { handler } = require('../netlify/functions/admin-settings.js');
    const b = fausseBase({ app_settings: [{ key: 'site:comptes', value: '[]' }, { key: 'checkout_enabled', value: 'true' }] });
    utiliserBase(b);
    const r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ key: 'site:comptes', value: '[]' }) });
    assert.equal(r.statusCode, 400);
    assert.ok(!b.journal.some(q => q.op !== 'select'));
    const g = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
    assert.deepEqual(JSON.parse(g.body).settings.map(x => x.key), ['checkout_enabled']);
    const ed = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('ama', { role: 'editeur', src: 'compte' }) } });
    assert.equal(ed.statusCode, 401);
  } finally { delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});

test('images : l’éditeur envoie, l’accueil est refusé ; aperçu des brouillons réservé aux rôles « pages »', async () => {
  const { traiterImages } = await import('../netlify/functions/lib/site/images.mjs');
  const { default: page } = await import('../netlify/functions/page.mjs');
  comptes.viderCache();
  const l = JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }, { nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]);
  const f = async u => new Response(String(u).includes('app_settings') ? JSON.stringify([{ value: l }]) : '[]', { status: 200 });
  const env = { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
  const req = jeton => new Request('https://makenaevents.com/.netlify/functions/admin-images', { headers: { authorization: 'Bearer ' + jeton } });
  const ac = createAdminToken('kofi', { role: 'accueil', src: 'compte' });
  assert.equal((await traiterImages(req(ac), { env, f })).status, 403);
  assert.notEqual((await traiterImages(req(createAdminToken('ama', { role: 'editeur', src: 'compte' })), { env, f })).status, 403);
  const apercu = await page(new Request('https://makenaevents.com/privacy?apercu=1', { headers: { authorization: 'Bearer ' + ac } }), {}, async k => (k === comptes.CLE ? l : null));
  assert.equal(apercu.status, 401);
});
