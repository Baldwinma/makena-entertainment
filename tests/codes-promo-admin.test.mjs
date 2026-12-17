// Codes promo dans l'admin : propriétaire seulement ; règles de remise et de portée vérifiées par le serveur ;
// nombre d'utilisations renvoyé avec la liste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const comptes = require('../netlify/functions/lib/comptes.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const appel = (base, jeton, { methode = 'GET', query = '', corps } = {}) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
  method: methode, headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true }).then(async r => ({ statut: r.status, corps: await r.json() }));
const proprio = () => createAdminToken('patron');
const code = (o = {}) => ({ code: 'SUMMER', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', pass: false, destinations: [], billets: [], fin: null, max: null, note: '', ...o });
const enregistrer = (b, codes, version = null) => appel(b, proprio(), { methode: 'POST', corps: { action: 'reglage', nom: 'codes_promo', contenu: { codes }, version } });

test('le propriétaire enregistre des codes ; la liste revient avec les utilisations', async () => {
  const b = baseMemoire();
  const r = await enregistrer(b, [code(), code({ code: 'PT-VIP', type: 'montant', valeur: 15, portee: 'destinations', destinations: [{ id: 'portimao' }], max: 20, fin: '2027-06-30' })]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  b.m.set('site:promo-usage:SUMMER:cs_1', { value: '{}' }); b.m.set('site:promo-usage:SUMMER:cs_2', { value: '{}' });
  const l = await appel(b, proprio(), { query: '?action=reglage&nom=codes_promo' });
  assert.equal(l.statut, 200);
  assert.deepEqual(l.corps.contenu.codes.map(c => c.code), ['SUMMER', 'PT-VIP']);
  assert.deepEqual(l.corps.usages, { SUMMER: 2 });
});

test('refus : remise hors bornes, portée sans choix, code mal formé ou en double, max non entier', async () => {
  const b = baseMemoire();
  for (const c of [[code({ valeur: 101 })], [code({ type: 'montant', valeur: 0 })], [code({ portee: 'destinations' })], [code({ portee: 'billets' })],
    [code({ code: 'a b' })], [code(), code()], [code({ max: 1.5 })]]) {
    const r = await enregistrer(b, c);
    assert.equal(r.statut, 400, JSON.stringify(c));
  }
  assert.equal(b.m.has('site:codes_promo'), false);
});

test('éditeur et accueil : ni lecture ni écriture des codes', async () => {
  comptes.viderCache();
  const b = baseMemoire();
  b.m.set(comptes.CLE, { value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }, { nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]), updated_at: '2026-12-01T00:00:00+00:00' });
  for (const [nom, role] of [['ama', 'editeur'], ['kofi', 'accueil']]) {
    const j = createAdminToken(nom, { role, src: 'compte' });
    assert.equal((await appel(b, j, { query: '?action=reglage&nom=codes_promo' })).statut, 403);
    assert.equal((await appel(b, j, { methode: 'POST', corps: { action: 'reglage', nom: 'codes_promo', contenu: { codes: [code()] }, version: null } })).statut, 403);
  }
});
