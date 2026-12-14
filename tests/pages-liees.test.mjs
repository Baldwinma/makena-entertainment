// Une info saisie une fois : les pages se citent par leur identifiant (champ « ref » vers une page),
// et le site reprend tout le reste de la page citée (photo, dates, ville, statut…).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { pagesLiees, lier } from '../netlify/functions/lib/site/contenu.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
import { createAdminToken, baseMemoire } from './aide-admin.mjs';

process.env.ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'secret-de-test';

test('admin : les pages sont proposées dans les champs « ref » (destinations, voyages, événements)', async () => {
  const base = baseMemoire();
  const r = await traiter(new Request('https://x/.netlify/functions/admin-site?action=page&id=accueil', { headers: { authorization: 'Bearer ' + createAdminToken('lea') } }), { base, purger: async () => true });
  const { references } = await r.json();
  assert.deepEqual(references.pages_festival.map(x => x.id), ['portimao', 'dc', 'paris']);
  assert.equal(references.pages_festival[0].info, '/afronation');
  assert.ok(references.pages_voyage.some(x => x.id === 'jamaica'));
  assert.ok(references.pages_evenement.some(x => x.id === 'dc-welcome-party'));
});

test('pages liées : contenu publié de chaque page, avec son chemin ; lier() rend la page citée ou null', async () => {
  const pages = await pagesLiees(async () => null, ['festival']);
  assert.deepEqual(Object.keys(pages), ['portimao', 'dc', 'paris']);
  assert.equal(pages.dc.ville, 'Washington D.C.');
  assert.equal(pages.dc._chemin, '/afro-plus-dc');
  assert.equal(lier(pages, 'dc'), pages.dc);
  assert.equal(lier(pages, 'inconnue'), null);
  assert.equal(lier(pages, ''), null);
});

test('ref vers une page : identifiant de page valide accepté', () => {
  const schema = [{ cle: 'destination', type: 'ref', source: 'pages_festival', libelle: { fr: 'D', en: 'D' } }];
  assert.equal(valider(schema, { destination: 'portimao' }).ok, true);
  assert.equal(valider(schema, { destination: 'A B' }).ok, false);
});
