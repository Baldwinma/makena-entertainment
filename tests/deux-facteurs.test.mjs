// AU8a : double vérification (code à 6 chiffres d'une appli d'authentification, TOTP RFC 6238) par compte admin.
// Chaque compte l'active ou la coupe lui-même ; un propriétaire peut la réinitialiser pour un autre (téléphone perdu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', ADMIN_USERNAME: 'lea', ADMIN_PASSWORD: 'mot-de-passe-long', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const df = require('../netlify/functions/lib/deux-facteurs.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const login = require('../netlify/functions/admin-login.js');
const api = require('../netlify/functions/admin-2fa.js');
const corps = r => JSON.parse(r.body);
globalThis.fetch = async () => new Response('[]', { status: 200 }); /* comptes enregistrés : lus, aucun (une panne répondrait 503) */
let ip = 0;
const connexion = b => login.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.0.0.' + (++ip) }, body: JSON.stringify(b) });
const appel = (jeton, methode, b) => api.handler({ httpMethod: methode, headers: { authorization: 'Bearer ' + jeton }, body: b ? JSON.stringify(b) : '' });
const lea = () => createAdminToken('lea');

test('TOTP : vecteurs de la RFC 6238 (6 chiffres, pas de 30 s)', () => {
  const s = df.base32(Buffer.from('12345678901234567890'));
  assert.equal(s, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(df.totp(s, 59), '287082');
  assert.equal(df.totp(s, 1111111109), '081804');
  assert.equal(df.totp(s, 2000000000), '279037');
});

test('vérification : pas d’avant et d’après tolérés, le reste refusé, un code déjà servi refusé', () => {
  const s = df.base32(Buffer.from('12345678901234567890'));
  const t = 1111111109;
  assert.ok(df.verifier(s, df.totp(s, t - 30), { maintenant: t }).ok);
  assert.ok(df.verifier(s, df.totp(s, t + 30), { maintenant: t }).ok);
  assert.equal(df.verifier(s, df.totp(s, t - 90), { maintenant: t }).ok, false);
  assert.equal(df.verifier(s, 'abc', { maintenant: t }).ok, false);
  const v = df.verifier(s, df.totp(s, t), { maintenant: t });
  assert.equal(df.verifier(s, df.totp(s, t), { maintenant: t, dernier: v.pas }).ok, false, 'rejeu refusé');
});

test('secret chiffré au repos (illisible sans ADMIN_SESSION_SECRET)', () => {
  const c = df.chiffrer('JBSWY3DPEHPK3PXP');
  assert.ok(!c.includes('JBSWY3DPEHPK3PXP'));
  assert.equal(df.dechiffrer(c), 'JBSWY3DPEHPK3PXP');
  const avant = process.env.ADMIN_SESSION_SECRET; process.env.ADMIN_SESSION_SECRET = 'un-autre-secret-tres-long';
  assert.equal(df.dechiffrer(c), null);
  process.env.ADMIN_SESSION_SECRET = avant;
});

test('activer depuis son compte : préparer (QR + clé), confirmer avec un code, puis la connexion le demande', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base);
  assert.equal(corps(await appel(lea(), 'GET')).actif, false);
  const p = corps(await appel(lea(), 'POST', { action: 'preparer' }));
  assert.match(p.secret, /^[A-Z2-7]{32}$/);
  assert.match(p.qr, /^data:image\/png;base64,/);
  assert.match(p.uri, /^otpauth:\/\/totp\/Makena%20Admin:lea\?secret=/);
  assert.equal((await appel(lea(), 'POST', { action: 'activer', attente: p.attente, code: '000000' })).statusCode, 400, 'mauvais code');
  assert.equal((await appel(lea(), 'POST', { action: 'activer', attente: p.attente, code: df.totp(p.secret) })).statusCode, 200);
  assert.equal(corps(await appel(lea(), 'GET')).actif, true);
  const stocke = base.tables.app_settings.find(l => l.key === 'site:2fa:lea');
  assert.ok(stocke && !stocke.value.includes(p.secret), 'secret jamais stocké en clair');

  const sans = await connexion({ username: 'lea', password: 'mot-de-passe-long' });
  assert.equal(sans.statusCode, 401); assert.equal(corps(sans).deuxFacteurs, true); assert.equal(corps(sans).token, undefined);
  const faux = await connexion({ username: 'lea', password: 'mot-de-passe-long', code: '123456' });
  assert.equal(faux.statusCode, 401); assert.equal(corps(faux).token, undefined);
  const bon = await connexion({ username: 'lea', password: 'mot-de-passe-long', code: df.totp(p.secret, Math.floor(Date.now() / 1000) + 30) });
  assert.equal(bon.statusCode, 200); assert.ok(corps(bon).token);
  const mdpFaux = await connexion({ username: 'lea', password: 'faux-mot-de-passe', code: df.totp(p.secret) });
  assert.equal(mdpFaux.statusCode, 401); assert.equal(corps(mdpFaux).deuxFacteurs, undefined, 'mauvais mot de passe : rien ne dit que la 2FA existe');

  const rejeu = await connexion({ username: 'lea', password: 'mot-de-passe-long', code: df.totp(p.secret, Math.floor(Date.now() / 1000) + 30) });
  assert.equal(rejeu.statusCode, 401, 'un code déjà servi ne resservira pas');
  await df.ecrire('lea', p.secret, -1); /* le temps passe : un nouveau code arrive */
  assert.equal((await appel(lea(), 'POST', { action: 'desactiver', code: '000000' })).statusCode, 400, 'couper demande un code valable');
  assert.equal((await appel(lea(), 'POST', { action: 'desactiver', code: df.totp(p.secret) })).statusCode, 200);
  assert.equal(corps(await appel(lea(), 'GET')).actif, false);
  assert.equal((await connexion({ username: 'lea', password: 'mot-de-passe-long' })).statusCode, 200);
});

test('réinitialiser la 2FA d’un autre compte : propriétaire seulement', async () => {
  const base = fausseBase({ app_settings: [{ key: 'site:2fa:ama', value: JSON.stringify({ s: df.chiffrer('JBSWY3DPEHPK3PXP') }) }] }, { reel: true }); utiliserBase(base);
  const editeur = createAdminToken('kofi', { role: 'editeur', src: 'env' });
  assert.equal((await appel(editeur, 'POST', { action: 'reinitialiser', nom: 'ama' })).statusCode, 403);
  assert.equal((await appel(lea(), 'POST', { action: 'reinitialiser', nom: 'ama' })).statusCode, 200);
  assert.equal(base.tables.app_settings.some(l => l.key === 'site:2fa:ama'), false);
});

test('sans jeton : 401', async () => {
  assert.equal((await api.handler({ httpMethod: 'GET', headers: {}, body: '' })).statusCode, 401);
});

test('codes de secours : 8 donnés une seule fois à l’activation, stockés en empreinte, chacun sert une fois à la connexion', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base);
  const p = corps(await appel(lea(), 'POST', { action: 'preparer' }));
  const a = corps(await appel(lea(), 'POST', { action: 'activer', attente: p.attente, code: df.totp(p.secret) }));
  assert.equal(a.secours.length, 8);
  for (const c of a.secours) assert.match(c, /^[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.equal(new Set(a.secours).size, 8);
  const stocke = base.tables.app_settings.find(l => l.key === 'site:2fa:lea').value;
  for (const c of a.secours) assert.ok(!stocke.includes(c), 'jamais en clair');
  assert.equal(corps(await appel(lea(), 'GET')).secours, 8);

  /* téléphone perdu : un code de secours ouvre la session (tirets, espaces et majuscules tolérés) */
  const ok = await connexion({ username: 'lea', password: 'mot-de-passe-long', code: ' ' + a.secours[0].toUpperCase().replace('-', ' ') });
  assert.equal(ok.statusCode, 200); assert.ok(corps(ok).token);
  const rejeu = await connexion({ username: 'lea', password: 'mot-de-passe-long', code: a.secours[0] });
  assert.equal(rejeu.statusCode, 401, 'un code de secours ne sert qu’une fois');
  assert.equal(corps(await appel(lea(), 'GET')).secours, 7);
  assert.equal((await connexion({ username: 'lea', password: 'mot-de-passe-long', code: 'abcd-efgh' })).statusCode, 401);

  /* un code TOTP servi ne consomme pas les codes de secours */
  assert.equal((await connexion({ username: 'lea', password: 'mot-de-passe-long', code: df.totp(p.secret, Math.floor(Date.now() / 1000) + 30) })).statusCode, 200);
  assert.equal(corps(await appel(lea(), 'GET')).secours, 7);

  /* nouveaux codes : demandent un code de l’appli, remplacent les anciens */
  await df.ecrire('lea', p.secret, -1, (await df.lire('lea')).secours);
  assert.equal((await appel(lea(), 'POST', { action: 'secours', code: '000000' })).statusCode, 400);
  const n = corps(await appel(lea(), 'POST', { action: 'secours', code: df.totp(p.secret) }));
  assert.equal(n.secours.length, 8);
  assert.equal((await connexion({ username: 'lea', password: 'mot-de-passe-long', code: a.secours[1] })).statusCode, 401, 'anciens codes annulés');
  assert.equal((await connexion({ username: 'lea', password: 'mot-de-passe-long', code: n.secours[0] })).statusCode, 200);
});
