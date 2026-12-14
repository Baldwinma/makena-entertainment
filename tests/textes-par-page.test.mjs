// Chaque page n'envoie que les textes des scripts qu'elle charge (plus commun et panier, chargé à la demande partout).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu, voyagesEnVente } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1'; /* page d'une soirée archivée : rendue pour vérifier ses textes */

const groupes = html => new Set(Object.keys(JSON.parse(html.match(/<script type="application\/json" id="mk-textes">([\s\S]*?)<\/script>/)[1])).map(k => k.split('.')[0]));

test('page contact : seulement commun, panier et formulaires', async () => {
  assert.deepEqual([...groupes(await rendu('/contact'))].sort(), ['commun', 'formulaires', 'panier']);
});

test('chaque script chargé trouve ses textes', async () => {
  const attendu = { '/afronation': ['passes', 'commun', 'panier'], '/afriskii': ['reservation', 'voyage', 'formulaires'], '/': ['accueil', 'commun'],
    '/events/portimao-2027-all-white-night': ['evenement'] };
  for (const [chemin, gs] of Object.entries(attendu)) {
    const g = groupes(await rendu(chemin, voyagesEnVente('afriskii'))); /* Afriskii en vente : sa page charge le script de réservation */
    for (const x of gs) assert.ok(g.has(x), `${chemin} : ${x}`);
  }
  assert.ok(!groupes(await rendu('/afronation')).has('reservation'), 'pas de textes de réservation sur la page festival');
});

test('tout script qui lit les textes est déclaré dans GROUPES_SCRIPTS (sinon ses textes modifiés dans l’admin seraient perdus)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const src = readFileSync(new URL('../netlify/functions/lib/site/textes.mjs', import.meta.url), 'utf8');
  for (const d of ['site', 'festival', 'accueil']) for (const f of readdirSync(new URL(`../assets/${d}/`, import.meta.url)).filter(x => x.endsWith('.js'))) {
    if (`${d}/${f}` === 'site/panier.js') continue;
    if (readFileSync(new URL(`../assets/${d}/${f}`, import.meta.url), 'utf8').includes('mk-textes')) assert.ok(src.includes(`'/assets/${d}/${f}'`), `${d}/${f}`);
  }
});
