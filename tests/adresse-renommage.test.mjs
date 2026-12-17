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

test('nom changé avant que l’adresse suive le nom : rattrapé à la publication suivante, sans nouveau changement', async () => {
  const base = baseMemoire();
  /* publication déjà en ligne avec le nouveau nom, mais l'index garde l'adresse d'origine (ancienne version du site) */
  const p = await lire(await appel(base, null, '?action=page&id=dc-welcome-party'));
  base.m.set('site:page:en:dc-welcome-party', { value: JSON.stringify({ ...p.corps.contenu, nom: 'Sunset Welcome' }), updated_at: '2026-12-01T00:00:00Z', updated_by: 'lea' });
  const r = await publier(base, 'dc-welcome-party', { resume: 'Autre résumé' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const e = entree(base, 'dc-welcome-party');
  assert.equal(e.chemin, '/events/dc-sunset-welcome');
  assert.ok(e.anciens.includes('/events/dc-welcome-party'));
});

test('adresse choisie à la main : une publication ne la remplace pas', async () => {
  const base = baseMemoire();
  const v = (await lire(await appel(base, null, '?action=liste'))).corps.versionIndex ?? null;
  await appel(base, { action: 'adresse', id: 'dc-welcome-party', chemin: '/events/dc-opening-night', versionIndex: v });
  await publier(base, 'dc-welcome-party', { nom: 'Sunset Welcome' });
  assert.equal(entree(base, 'dc-welcome-party').chemin, '/events/dc-opening-night');
});

test('anciennes soirées renommées avant la règle : l’adresse est rattrapée à l’ouverture de la liste des pages, sans republier', async () => {
  const base = baseMemoire();
  const p = await lire(await appel(base, null, '?action=page&id=dc-welcome-party'));
  base.m.set('site:page:en:dc-welcome-party', { value: JSON.stringify({ ...p.corps.contenu, nom: 'Sunset Welcome' }), updated_at: '2026-12-01T00:00:00Z', updated_by: 'lea' });
  const l = await lire(await appel(base, null, '?action=liste'));
  assert.equal(l.statut, 200);
  assert.equal(l.corps.pages.find(x => x.id === 'dc-welcome-party').chemin, '/events/dc-sunset-welcome', 'la liste montre déjà la nouvelle adresse');
  assert.ok(entree(base, 'dc-welcome-party').anciens.includes('/events/dc-welcome-party'));
  const vieille = await servir(base, '/events/dc-welcome-party');
  assert.equal(vieille.status, 301);
  /* une seconde ouverture ne change plus rien */
  const v = base.m.get('site:index').updated_at;
  await appel(base, null, '?action=liste');
  assert.equal(base.m.get('site:index').updated_at, v);
});

test('deux renommages de suite : toutes les anciennes adresses mènent à la dernière (comme /afronation → /portimao)', async () => {
  const base = baseMemoire();
  await publier(base, 'dc-welcome-party', { nom: 'Sunset Welcome' });
  await publier(base, 'dc-welcome-party', { nom: 'Opening Night' });
  assert.equal(entree(base, 'dc-welcome-party').chemin, '/events/dc-opening-night');
  for (const vieux of ['/events/dc-welcome-party', '/events/dc-sunset-welcome', '/dc-welcome-party']) {
    const r = await servir(base, vieux);
    assert.equal(r.status, 301, vieux);
    assert.equal(new URL(r.headers.get('location'), 'https://makenaevents.com').pathname, '/events/dc-opening-night', vieux);
  }
});
