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
  assert.deepEqual((({ actif, seuil, offertes }) => ({ actif, seuil, offertes }))(inv.normaliser(JSON.parse((await b.lire(inv.CLE)).value))), { actif: true, seuil: 5, offertes: 1 });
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

test('soirées offertes : 2 enregistré ; 0 ou 6 refusé', async () => {
  const b = baseMemoire();
  const ok = await appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'invitations', contenu: { actif: true, seuil: 6, offertes: 2 }, version: null } });
  assert.equal(ok.statut, 200, JSON.stringify(ok.corps));
  assert.equal(inv.normaliser(JSON.parse((await b.lire(inv.CLE)).value)).offertes, 2);
  for (const offertes of [0, 6]) {
    const r = await appel(baseMemoire(), { methode: 'POST', corps: { action: 'reglage', nom: 'invitations', contenu: { actif: true, seuil: 4, offertes }, version: null } });
    assert.equal(r.statut, 400);
    assert.ok(r.corps.erreurs.some(e => e.champ === 'offertes'));
  }
});

test('ancien réglage sans « offertes » : affiché à 1 dans l’admin', async () => {
  const b = baseMemoire();
  await b.ecrire(inv.CLE, JSON.stringify({ actif: true, seuil: 4 }), { version: null, qui: 'test' });
  const r = await appel(b, { query: '?action=reglage&nom=invitations' });
  assert.equal(r.corps.contenu.offertes, 1);
});

const poster = (b, contenu) => appel(b, { methode: 'POST', corps: { action: 'reglage', nom: 'invitations', contenu: { actif: true, seuil: 4, ...contenu }, version: null } });

test('validité : 6 mois enregistrée ; 25 ou -1 refusé ; vide = sans fin', async () => {
  const b = baseMemoire();
  assert.equal((await poster(b, { validite_mois: 6 })).statut, 200);
  assert.equal(inv.normaliser(JSON.parse((await b.lire(inv.CLE)).value)).validite_mois, 6);
  for (const validite_mois of [25, -1, 1.5]) {
    const r = await poster(baseMemoire(), { validite_mois });
    assert.equal(r.statut, 400);
    assert.ok(r.corps.erreurs.some(e => e.champ === 'validite_mois'));
  }
  assert.equal((await poster(baseMemoire(), { validite_mois: null })).statut, 200);
});

test('soirées concernées : schéma avec les 4 choix et cases à cocher ; soirées choisies enregistrées ; aucune choisie refusé', async () => {
  const lu = await appel(baseMemoire(), { query: '?action=reglage&nom=invitations' });
  assert.deepEqual(lu.corps.schema.find(c => c.cle === 'portee').valeurs, ['tout', 'destination_ami', 'destinations', 'billets']);
  assert.equal(lu.corps.contenu.portee, 'tout');
  assert.deepEqual(lu.corps.schema.filter(c => c.type === 'cases').map(c => [c.cle, c.source]), [['destinations', 'destinations'], ['billets', 'soirees']]);
  const b = baseMemoire();
  assert.equal((await poster(b, { portee: 'billets', billets: ['pt_welcome', 'pt_closing'] })).statut, 200);
  assert.deepEqual(inv.normaliser(JSON.parse((await b.lire(inv.CLE)).value)).billets, ['pt_welcome', 'pt_closing']);
  for (const [portee, champ] of [['billets', 'billets'], ['destinations', 'destinations']]) {
    const r = await poster(baseMemoire(), { portee, [champ]: [] });
    assert.equal(r.statut, 400);
    assert.ok(r.corps.erreurs.some(e => e.champ === champ));
  }
  const mal = await poster(baseMemoire(), { portee: 'billets', billets: ['<script>'] });
  assert.equal(mal.statut, 400);
});

test('e-mail du cadeau : ligne de validité modifiable ({until})', async () => {
  const r = await appel(baseMemoire(), { query: '?action=reglage&nom=emails' });
  assert.match(r.corps.contenu.invitation_cadeau.validite, /\{until\}/);
  assert.ok(r.corps.schema.find(c => c.cle === 'invitation_cadeau').champs.some(c => c.cle === 'validite'));
});
