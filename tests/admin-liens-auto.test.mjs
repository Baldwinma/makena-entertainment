// Admin › Pages › Links : l'action GET liens-auto renvoie toutes les lignes (masquées, absentes) et les soirées à ★.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const appel = (base, jeton) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site?action=liens-auto',
  { headers: jeton ? { authorization: 'Bearer ' + jeton } : {} }), { base, purger: async () => true });

test('liens-auto : 401 sans session, 403 sans le droit pages', async () => {
  const base = baseMemoire();
  assert.equal((await appel(base)).status, 401);
  assert.equal((await appel(base, createAdminToken('kim', { role: 'accueil' }))).status, 403);
});

test('liens-auto : toutes les lignes, avec les soirées proposées pour les ★', async () => {
  const base = baseMemoire();
  const r = await appel(base, createAdminToken('lea'));
  assert.equal(r.status, 200);
  const { destinations, externes, reseaux } = await r.json();
  const portimao = destinations.find(d => d.ref === 'portimao');
  assert.ok(portimao.possibles.length >= 3);
  assert.ok(destinations.some(d => d.ref === 'annonce-0'));
  assert.ok(externes.length >= 2 && reseaux.length >= 4);
  /* une ligne réglée mais dont la page n'existe plus reste visible dans l'Admin */
  const contenu = JSON.parse(JSON.stringify((await import('../netlify/functions/lib/site/defauts.gen.mjs')).DEFAUTS.liens));
  contenu.destinations.push({ ref: 'disparue', visible: true, valide: true });
  base.m.set('site:page:en:liens', { value: JSON.stringify(contenu), updated_at: '2026-12-22T10:00:00+00:00', updated_by: 'lea' });
  const r2 = await (await appel(base, createAdminToken('lea'))).json();
  assert.equal(r2.destinations.find(d => d.ref === 'disparue').absente, true);
});
