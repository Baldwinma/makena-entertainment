// Soirée renommée dans l'admin : son adresse suit le nouveau nom, l'ancienne redirige (301).
// Adresse aussi modifiable à la main depuis la fiche de la page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import page from '../netlify/functions/page.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const JETON = createAdminToken('lea');
const appel = (base, corps, query = '') => traiter(new Request('https://x/a' + query, {
  method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + JETON }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true });
const lire = async r => ({ statut: r.status, corps: await r.json() });
const servir = (base, chemin) => page(new Request('https://makenaevents.com' + chemin), {}, async k => (await base.lire(k))?.value ?? null);
const entree = (base, id) => JSON.parse(base.m.get('site:index').value).find(p => p.id === id);

async function publier(base, id, modif) {
  const p = await lire(await appel(base, null, `?action=page&id=${id}`));
  return lire(await appel(base, { action: 'publier', id, contenu: { ...p.corps.contenu, ...modif }, version: p.corps.versions?.publie ?? null }));
}

test('soirée renommée : nouvelle adresse tirée du nom, l’ancienne redirige vers elle', async () => {
  const base = baseMemoire();
  const r = await publier(base, 'dc-welcome-party', { nom: 'Sunset Welcome' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const e = entree(base, 'dc-welcome-party');
  assert.equal(e.chemin, '/events/dc-sunset-welcome');
  assert.ok(e.anciens.includes('/events/dc-welcome-party'));
  assert.ok(e.anciens.includes('/dc-welcome-party'), 'les anciennes adresses restent');
  assert.equal(r.corps.chemin, '/events/dc-sunset-welcome', 'l’admin reçoit la nouvelle adresse');
  const vieille = await servir(base, '/events/dc-welcome-party');
  assert.equal(vieille.status, 301);
  assert.equal(new URL(vieille.headers.get('location'), 'https://makenaevents.com').pathname, '/events/dc-sunset-welcome');
});

test('soirée publiée sans changer de nom : adresse inchangée', async () => {
  const base = baseMemoire();
  await publier(base, 'dc-welcome-party', { resume: 'Autre résumé' });
  const e = entree(base, 'dc-welcome-party');
  assert.equal(e.chemin, '/events/dc-welcome-party');
  assert.deepEqual(e.anciens, ['/dc-welcome-party']);
});

test('nouveau nom dont l’adresse est prise : suffixe -2, rien n’est écrasé', async () => {
  const base = baseMemoire();
  await publier(base, 'dc-welcome-party', { nom: 'RnB Day Party' });
  assert.equal(entree(base, 'dc-welcome-party').chemin, '/events/dc-rnb-day-party-2');
  assert.equal(entree(base, 'dc-rnb-day-party').chemin, '/events/dc-rnb-day-party');
});

test('retour à l’ancien nom : l’adresse d’origine revient et ne redirige plus vers elle-même', async () => {
  const base = baseMemoire();
  await publier(base, 'dc-welcome-party', { nom: 'Sunset Welcome' });
  await publier(base, 'dc-welcome-party', { nom: 'Welcome Party' });
  const e = entree(base, 'dc-welcome-party');
  assert.equal(e.chemin, '/events/dc-welcome-party');
  assert.ok(!e.anciens.includes('/events/dc-welcome-party'));
  assert.ok(e.anciens.includes('/events/dc-sunset-welcome'));
});

test('adresse changée à la main depuis la fiche : ancienne gardée en redirection ; adresse prise refusée', async () => {
  const base = baseMemoire();
  const v = (await lire(await appel(base, null, '?action=liste'))).corps.versionIndex ?? null;
  const ok = await lire(await appel(base, { action: 'adresse', id: 'dc-welcome-party', chemin: '/events/dc-opening-night', versionIndex: v }));
  assert.equal(ok.statut, 200, JSON.stringify(ok.corps));
  const e = entree(base, 'dc-welcome-party');
  assert.equal(e.chemin, '/events/dc-opening-night');
  assert.ok(e.anciens.includes('/events/dc-welcome-party'));
  const pris = await lire(await appel(base, { action: 'adresse', id: 'dc-welcome-party', chemin: '/events/dc-rnb-day-party', versionIndex: ok.corps.versionIndex }));
  assert.equal(pris.statut, 400);
  assert.equal(pris.corps.raison, 'pris');
});
