// Accueil : bloc « Group trips » affiché ou non depuis l'admin, rempli par les pages voyage publiées.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voyagesAccueil } from '../netlify/functions/lib/site/voyages-accueil.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';
import { rendre, schema } from '../netlify/functions/lib/site/modeles/accueil.mjs';

const CTX = { base: 'https://makenaevents.com', marque: { nom_long: 'Makena Entertainment' } };
const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const v = (id, o) => ({ _id: id, _chemin: '/' + id, _modele: 'voyage', titre: 'Trip ' + id, accroche: 'Accroche ' + id, lieu: 'Lieu ' + id,
  debut: '2027-04-21', fin: '2027-04-27', statut: 'interet', photo: '/p.webp', ...o });

test('schéma : interrupteur « Afficher le bloc Group trips » avant le titre des voyages', () => {
  const i = schema.findIndex(c => c.cle === 'voyages_afficher');
  assert.ok(i >= 0);
  assert.equal(schema[i].type, 'booleen');
  assert.equal(schema[i + 1].cle, 'voyages_titre');
});

test('éteint : la liste reste telle quelle', () => {
  const c = { voyages_afficher: false, voyages: [] };
  assert.deepEqual(voyagesAccueil(c, { a: v('a') }, '2027-01-01').voyages, []);
});

test('allumé : chaque voyage publié à venir donne sa carte, les voyages finis sont exclus', () => {
  const pages = { jamaica: v('jamaica'), vieux: v('vieux', { debut: '2026-02-01', fin: '2026-02-05' }) };
  const r = voyagesAccueil({ voyages_afficher: true, voyages: [] }, pages, '2027-01-01').voyages;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].titre, r[0].lieu, r[0].debut, r[0].fin, r[0].accroche, r[0].photo, r[0].bouton.href, r[0].statut],
    ['Trip jamaica', 'Lieu jamaica', '2027-04-21', '2027-04-27', 'Accroche jamaica', '/p.webp', '/jamaica', 'interet']);
});

test('allumé : une ligne saisie liée à une page garde ses textes et complète les vides, sans doublon', () => {
  const ligne = { titre: 'Mon titre', lieu: '', debut: '2020-01-01', fin: '', accroche: '', photo: '', badge: 'Hot', bouton: { texte: 'Go', href: 'https://makenaevents.com/jamaica' } };
  const r = voyagesAccueil({ voyages_afficher: true, voyages: [ligne] }, { jamaica: v('jamaica') }, '2027-01-01').voyages;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].titre, r[0].lieu, r[0].debut, r[0].accroche, r[0].badge, r[0].bouton.texte],
    ['Mon titre', 'Lieu jamaica', '2027-04-21', 'Accroche jamaica', 'Hot', 'Go']);
});

test('rendu : le bloc n’apparaît que si l’interrupteur est allumé ; bouton tiré du statut', async () => {
  const lire = async () => null;
  const off = (await chargerPage({ chemin: '/', lireReglage: lire, contenuForce: { ...ACCUEIL, voyages_afficher: false } })).contenu;
  assert.doesNotMatch(rendre(off, CTX).corps, /id="trips"/);
  const on = (await chargerPage({ chemin: '/', lireReglage: lire, contenuForce: { ...ACCUEIL, voyages_afficher: true } })).contenu;
  assert.ok(on.voyages.length > 0, 'cartes reprises des pages voyage');
  const html = rendre(on, CTX).corps;
  assert.match(html, /id="trips"/);
  assert.match(html, /<b>(Join the list|Book now|See the trip|Trip recap|[^<]+)<\/b>/);
  assert.doesNotMatch(html, /<b><\/b>/, 'jamais de bouton vide');
});
