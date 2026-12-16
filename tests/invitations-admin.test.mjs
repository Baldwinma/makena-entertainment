// Réglages › Invitations : interrupteur et seuil (soirées achetées par les amis pour 1 soirée offerte), modifiables
// par le propriétaire ; seuil hors bornes refusé ; e-mail du cadeau modifiable dans Réglages › E-mails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const inv = require('../netlify/functions/lib/invitations.js');
const appel = (base, { methode = 'GET', query = '', corps } = {}) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
  method: methode, headers: { authorization: 'Bearer ' + createAdminToken('patron'), 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true }).then(async r => ({ statut: r.status, corps: await r.json() }));

test('par défaut : coupé, seuil 4', async () => {
  const r = await appel(baseMemoire(), { query: '?action=reglage&nom=invitations' });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.contenu.actif, false);
  assert.equal(r.corps.contenu.seuil, 4);
});

test('activer avec un seuil de 5 : enregistré et lu par le moteur', async () => {
  const b = baseMemoire();
  const r = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'invitations', contenu: { actif: true, seuil: 5 }, version: null } });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const lu = await appel(b, { query: '?action=reglage&nom=invitations' });
  assert.deepEqual([lu.corps.contenu.actif, lu.corps.contenu.seuil], [true, 5]);
  assert.deepEqual(inv.normaliser(JSON.parse((await b.lire(inv.CLE)).value)), { actif: true, seuil: 5 });
});

test('seuil 1 ou 50 : refusé avec le champ en erreur', async () => {
  for (const seuil of [1, 50]) {
    const r = await appel(baseMemoire(), { methode: 'POST', corps: { action: 'reglage', nom: 'invitations', contenu: { actif: true, seuil }, version: null } });
    assert.equal(r.statut, 400);
    assert.ok(r.corps.erreurs.some(e => e.champ === 'seuil'));
  }
});

test('e-mail du cadeau présent dans Réglages › E-mails', async () => {
  const r = await appel(baseMemoire(), { query: '?action=reglage&nom=emails' });
  assert.ok(r.corps.schema.some(c => c.cle === 'invitation_cadeau'));
  assert.match(r.corps.contenu.invitation_cadeau.sujet, /on us/);
});
