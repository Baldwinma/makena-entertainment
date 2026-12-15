// Session et comptes : une panne passagère de la base ne déconnecte personne ; mot de passe rogné comme à la connexion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const comptes = require('../netlify/functions/lib/comptes.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const appel = (base, jeton, { methode = 'GET', query = '?action=liste', corps } = {}) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
  method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true });

test('base des comptes en panne : 503 « base », pas 401 (la session reste ouverte)', async () => {
  comptes.viderCache();
  const base = baseMemoire();
  const lire = base.lire;
  base.lire = async k => { if (k === comptes.CLE) throw new Error('délai dépassé'); return lire(k); };
  const r = await appel(base, createAdminToken('ama', { role: 'editeur', src: 'compte' }));
  assert.equal(r.status, 503);
  assert.equal((await r.json()).erreur, 'base');
});

test('panne après une lecture réussie : la dernière liste connue sert encore', async () => {
  comptes.viderCache();
  const l = [{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }];
  const p = { username: 'ama', role: 'editeur', src: 'compte', iat: Math.floor(Date.now() / 1000) };
  assert.equal(await comptes.jetonToujoursValable(p, async () => JSON.stringify(l)), true);
  const vieux = Date.now; Date.now = () => vieux() + 10 * 60_000;
  try { assert.equal(await comptes.jetonToujoursValable(p, async () => { throw new Error('panne'); }), true); } finally { Date.now = vieux; }
  /* compte réellement retiré : toujours refusé */
  comptes.viderCache();
  assert.equal(await comptes.jetonToujoursValable(p, async () => '[]'), false);
});

test('mot de passe avec espaces autour : enregistré rogné, la connexion fonctionne', async () => {
  comptes.viderCache();
  const base = baseMemoire();
  const r = await appel(base, createAdminToken('lea'), { methode: 'POST', query: '', corps: { action: 'compte', nouveau: true, nom: 'kofi', role: 'editeur', mdp: '  mot-de-passe-kofi  ' } });
  assert.equal(r.status, 200);
  const lire = async k => (await base.lire(k))?.value ?? null;
  assert.deepEqual(await comptes.authentifier('kofi', '  mot-de-passe-kofi  ', { env: {}, lire }), { username: 'kofi', role: 'editeur', src: 'compte' });
});
