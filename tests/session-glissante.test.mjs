// Session de l'admin : prolongée tant qu'on s'en sert, coupée par un changement de mot de passe, jamais par un refus isolé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';

const require = createRequire(import.meta.url);
const auth = require('../netlify/functions/lib/admin-auth.js');
const comptes = require('../netlify/functions/lib/comptes.js');
const H = 3600, J = 24 * H;
const lire = j => JSON.parse(Buffer.from(j.split('.')[0], 'base64url').toString('utf8'));
const verifier = j => auth.requireAdmin({ headers: { authorization: 'Bearer ' + j } });
const vraiDate = Date.now;
/** Exécute `f` comme si `s` secondes avaient passé (négatif : dans le passé). */
const decale = async (s, f) => { Date.now = () => vraiDate() + s * 1000; try { return await f(); } finally { Date.now = vraiDate; } };
const moi = async (jeton, base = baseMemoire()) => { const r = await traiter(new Request('https://x.test/.netlify/functions/admin-site?action=moi', { headers: { authorization: 'Bearer ' + jeton } }), { base, purger: async () => true }); return { s: r.status, ...(await r.json()) }; };

let srv, b;
before(async () => {
  process.env.ADMIN_USERNAME = 'lea'; process.env.ADMIN_PASSWORD = 'mot-de-passe-lea';
  srv = await serveur(); b = await chromium.launch();
});
after(async () => { await b.close(); srv.close(); delete process.env.ADMIN_USERNAME; delete process.env.ADMIN_PASSWORD; });

test('« Rester connecté » : 30 jours sans venir ; sinon 12 heures', () => {
  const long = lire(createAdminToken('lea', { rester: true, mdp: 'mot-de-passe-lea' })), court = lire(createAdminToken('lea', { mdp: 'mot-de-passe-lea' }));
  assert.equal(long.exp - long.iat, 30 * J);
  assert.equal(court.exp - court.iat, 12 * H);
  assert.doesNotMatch(JSON.stringify(long), /mot-de-passe/);
});

test('la session est prolongée quand on s’en sert, sans dépasser 90 jours après la connexion', async () => {
  const j = createAdminToken('lea', { rester: true, mdp: 'mot-de-passe-lea' });
  assert.equal((await moi(j)).jeton, undefined, 'toute fraîche : rien à prolonger');
  const neuf = await decale(20 * J, () => moi(j));
  assert.equal(neuf.s, 200);
  assert.equal(lire(neuf.jeton).conn, lire(j).conn);
  await decale(45 * J, () => assert.ok(verifier(neuf.jeton), 'encore ouverte le 45e jour'));
  await decale(31 * J, () => assert.equal(verifier(j), null, 'sans venir pendant 31 jours : fermée'));
  const tard = await decale(49 * J, () => moi(neuf.jeton)), fin = await decale(78 * J, () => moi(tard.jeton));
  assert.equal(lire(fin.jeton).exp, lire(j).conn + 90 * J);
  const court = createAdminToken('lea', { mdp: 'mot-de-passe-lea' });
  const suite = await decale(8 * H, () => moi(court));
  await decale(15 * H, () => assert.ok(verifier(suite.jeton), '12 h glissantes'));
});

test('mot de passe Netlify changé : les sessions de ce compte sont coupées tout de suite', () => {
  const j = createAdminToken('lea', { rester: true, mdp: 'mot-de-passe-lea' });
  assert.ok(verifier(j));
  process.env.ADMIN_PASSWORD = 'un-autre-mot-de-passe';
  try { assert.equal(verifier(j), null); } finally { process.env.ADMIN_PASSWORD = 'mot-de-passe-lea'; }
  assert.equal(verifier(createAdminToken('lea', { rester: true })), null, 'session longue sans marque du mot de passe : refusée');
});

test('compte nommé : une session prolongée ne survit pas à un changement de mot de passe', async () => {
  comptes.viderCache();
  const base = baseMemoire(), t0 = vraiDate();
  const poser = depuis => { comptes.viderCache(); base.m.set(comptes.CLE, { value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b', depuis }]), updated_at: 'x' }); };
  poser(new Date(t0 - J * 1000).toISOString());
  const j = createAdminToken('ama', { role: 'editeur', src: 'compte', rester: true });
  const neuf = await decale(5 * J, () => moi(j, base));
  assert.equal(neuf.s, 200);
  poser(new Date(t0 + 4 * J * 1000).toISOString());
  assert.equal((await decale(5 * J, () => moi(neuf.jeton, base))).s, 401);
});

test('compte tout juste créé ou rouvert : une liste en mémoire un peu ancienne ne refuse pas la session', async () => {
  comptes.viderCache();
  const p = { username: 'ama', role: 'editeur', src: 'compte', iat: Math.floor(vraiDate() / 1000) };
  assert.equal(await comptes.jetonToujoursValable(p, async () => '[]'), false);
  const l = JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }]);
  assert.equal(await comptes.jetonToujoursValable(p, async () => l), true);
  comptes.viderCache();
});

const jetonVieux = () => { Date.now = () => vraiDate() - 3 * J * 1000; try { return createAdminToken('lea', { rester: true, mdp: 'mot-de-passe-lea' }); } finally { Date.now = vraiDate; } };

test('à l’ouverture, l’admin prolonge la session toute seule', async () => {
  const j = jetonVieux(), p = await ouvrirAdmin(b, srv, { largeur: 390, jeton: j });
  await p.waitForSelector('[data-ad-creer]');
  await p.waitForFunction(a => localStorage.getItem('makena_admin_token') !== a, j);
  assert.ok(lire(await p.evaluate(() => localStorage.getItem('makena_admin_token'))).iat > lire(j).iat);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('un refus isolé ne déconnecte pas : la demande est refaite', async () => {
  let refus = 1;
  const p = await ouvrirAdmin(b, srv, { largeur: 390, api: async q => (/action=liste/.test(q.url()) && refus-- > 0 ? { status: 401, contentType: 'application/json', body: '{"erreur":"connexion"}' } : null) });
  await p.waitForSelector('[data-ad-creer]');
  assert.equal(await p.$('#mka-login'), null);
  assert.ok(await p.evaluate(() => localStorage.getItem('makena_admin_token')));
  await p.context().close();
});

test('session prolongée pendant une demande : le refus de l’ancien jeton ne se perd pas, la demande repart', async () => {
  const j = jetonVieux();
  const suite = auth.prolonger(lire(j)); const vus = []; let refuser = false;
  const p = await ouvrirAdmin(b, srv, { largeur: 390, jeton: suite, api: async q => {
    if (!refuser || !/nom=paiement_fois/.test(q.url())) return null;
    vus.push(q.headers().authorization);
    if (vus.length > 1) return null;
    await p.evaluate(x => localStorage.setItem('makena_admin_token', x), j);
    return { status: 401, contentType: 'application/json', body: '{}' };
  } });
  await p.waitForSelector('[data-ad-creer]');
  await p.waitForTimeout(500);
  refuser = true;
  await p.reload(); await p.waitForSelector('[data-ad-creer]');
  await p.evaluate(() => { location.hash = '#/billets'; });
  for (let i = 0; i < 40 && vus.length < 2; i++) await p.waitForTimeout(100);
  assert.deepEqual(vus.slice(0, 2), ['Bearer ' + suite, 'Bearer ' + j]);
  assert.equal(await p.$('#mka-login'), null);
  await p.context().close();
});

test('refus isolé à l’envoi d’une image : un message, pas de déconnexion ni de silence', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280 });
  await p.waitForSelector('[data-ad-creer]');
  await p.evaluate(() => window.dispatchEvent(new Event('ad:session-expiree')));
  await p.waitForFunction(() => document.querySelector('[data-ad-etat].mka-etat--erreur')?.textContent.trim());
  assert.equal(await p.$('#mka-login'), null);
  await p.context().close();
});

test('vérification impossible (panne) : on reste connecté, avec un message', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, api: async q => (/action=liste/.test(q.url()) ? { status: 401, contentType: 'application/json', body: '{}' } : /action=moi/.test(q.url()) ? { status: 503, contentType: 'application/json', body: '{}' } : null) });
  await p.waitForFunction(() => document.querySelector('[data-ad-etat]').textContent.trim() || document.querySelector('.mka-err, [data-ad-vide]'));
  assert.equal(await p.$('#mka-login'), null);
  assert.ok(await p.evaluate(() => localStorage.getItem('makena_admin_token')));
  await p.context().close();
});

test('écran de connexion : « Rester connecté » coché d’avance, choix envoyé au serveur', async () => {
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { largeur: 375, connecte: false, routes: { '**/.netlify/functions/admin-login': r => { envois.push(JSON.parse(r.request().postData())); r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }); } } });
  await p.waitForSelector('#mka-login');
  assert.equal(await p.isChecked('#mka-rester'), true);
  assert.ok((await p.locator('label:has(#mka-rester)').boundingBox()).height >= 44);
  if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/connexion-375.png' });
  await p.fill('#mka-user', 'lea'); await p.fill('#mka-pass', 'x');
  await p.click('#mka-login [type=submit]'); await p.waitForFunction(() => document.querySelector('#mka-login-err').textContent);
  await p.uncheck('#mka-rester');
  await p.click('#mka-login [type=submit]'); await p.waitForFunction(() => !document.querySelector('#mka-login [type=submit]').disabled);
  await p.waitForTimeout(150);
  assert.deepEqual(envois.map(x => x.rester), [true, false]);
  await p.context().close();
});
