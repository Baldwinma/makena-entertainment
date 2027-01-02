// Date d'ouverture des billets : saisie une fois sur la page du groupe (festival), héritée par chaque event du
// programme et par la carte de l'accueil, surchargeable event par event. Date passée : la page passe en vente seule.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';
import { venteLiee } from '../netlify/functions/lib/site/contenu.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));
const F = MODELES.festival;
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/portimao', page: { chemin: '/portimao' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' } };
const rendre = d => F.rendre(completer(F.schema, d), ctx).corps;

test('admin : date d’ouverture sur la page du groupe et, facultative, sur chaque event', () => {
  assert.equal(F.schema.find(c => c.cle === 'ouverture')?.type, 'date');
  assert.equal(F.schema.find(c => c.cle === 'evenements').champs.find(c => c.cle === 'ouverture')?.type, 'date');
});

test('annoncé + date passée : la page passe en vente toute seule (pass, bouton « Get a pass »)', () => {
  const h = rendre({ ...P, statut: 'annonce', ouverture: '2001-01-01' });
  assert.match(h, /id="passes"/);
  assert.match(h, /href="#passes"/);
});

test('annoncé + date future : pas encore en vente, « Tickets on sale » avec la date', () => {
  const h = rendre({ ...P, statut: 'annonce', ouverture: '2999-03-01' });
  assert.doesNotMatch(h, /<dialog/, 'pass en aperçu seulement, sans choix ni achat');
  assert.match(h, /class="fs-ouv[^"]*">Tickets on sale Mar 1, 2999/);
});

test('event du programme : hérite de la date du groupe, ou garde la sienne', () => {
  const evs = P.evenements.map((ev, i) => (i === 0 ? { ...ev, ouverture: '2999-05-02' } : ev));
  const h = rendre({ ...P, statut: 'en_vente', ouverture: '2001-01-01', evenements: evs });
  const carte = (html, id) => html.split(`data-id="${id}"`)[1].split('</article>')[0];
  assert.match(carte(h, evs[0].id), /On sale May 2/);
  assert.doesNotMatch(carte(h, evs[1].id), /On sale [A-Z][a-z]{2} \d/);
  const h2 = rendre({ ...P, statut: 'en_vente', ouverture: '2999-04-10' });
  assert.match(carte(h2, P.evenements[1].id), /On sale Apr 10/);
});

test('accueil : la carte liée reprend la date d’ouverture du groupe, sauf si elle a la sienne', () => {
  const auj = '2027-01-15';
  assert.deepEqual(venteLiee({}, { statut: 'annonce', ouverture: '2027-02-01' }, auj), { statut_lie: 'annonce', ouverture: '2027-02-01' });
  assert.deepEqual(venteLiee({}, { statut: 'annonce', ouverture: '2027-01-10' }, auj), { statut_lie: 'en_vente', ouverture: '2027-01-10' });
  assert.deepEqual(venteLiee({ ouverture: '2027-03-01' }, { statut: 'annonce', ouverture: '2027-02-01' }, auj), { statut_lie: 'annonce' });
  assert.deepEqual(venteLiee({}, { statut: 'en_vente' }, auj), { statut_lie: 'en_vente' });
});

test('cache CDN plafonné jusqu’à la prochaine ouverture : la vente s’ouvre à l’heure sans publier', async () => {
  const { cacheCdn } = await import('../netlify/functions/page.mjs');
  const now = Date.parse('2027-01-15T12:00:00Z');
  assert.match(cacheCdn({ titre: 'x' }, now), /s-maxage=31536000/);
  const c = cacheCdn({ ouverture: '2027-02-01', evenements: [{ ouverture: '2027-01-16' }, { ouverture: '2026-01-01' }] }, now);
  assert.match(c, /s-maxage=43200\b/, c);
  assert.doesNotMatch(c, /stale-while-revalidate=86400/);
});
