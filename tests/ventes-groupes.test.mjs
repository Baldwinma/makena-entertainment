// Ventes : groupes d'events même pour les pages jamais modifiées et les anciens billets,
// tableau des soirées classé année > groupe > Pass puis soirées, avec sous-totaux et total.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tableau } from '../assets/admin/ventes-calc.js';
const { normaliser, fusionnerPages } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

test('pages du dépôt prises en compte quand la base n’a que l’index (ou rien)', () => {
  const INDEX = [{ id: 'portimao', modele: 'festival', statut: 'publie' }, { id: 'paris', modele: 'festival', statut: 'publie' }, { id: 'brouillon', modele: 'festival', statut: 'brouillon' }];
  const DEFAUTS = { portimao: { ville: 'Portimão', evenements: [] }, paris: { ville: 'Paris', evenements: [] }, brouillon: { ville: 'X' } };
  const sansBase = fusionnerPages({ index: null, contenus: new Map(), INDEX, DEFAUTS });
  assert.deepEqual(sansBase.map(p => [p._id, p.ville]), [['portimao', 'Portimão'], ['paris', 'Paris']]);
  const avecBase = fusionnerPages({ index: INDEX, contenus: new Map([['paris', { ville: 'Paris modifiée' }]]), INDEX, DEFAUTS });
  assert.deepEqual(avecBase.map(p => [p._id, p._modele, p.ville]), [['portimao', 'festival', 'Portimão'], ['paris', 'festival', 'Paris modifiée']]);
});

test('anciens billets sans page : rangés dans le groupe de leur ville (lieu ou description), année tirée de la date', () => {
  const definitions = [
    { id: 'pt27', name: 'Welcome Party', date: 'June 5, 2027', location: 'Portimao, Portugal', tiers: [] },
    { id: 'flex', name: '3X ACCESS PASS | The Flex Trio', date: 'June 30 - July 7, 2026', location: 'Portimao, Portugal', tiers: [] },
    { id: 'wp26', name: 'Welcome Party', date: 'June 30, 2026', description: 'Makena Afronation Portimao ticket', location: 'R. de Areias 4, 8400 Carvoeiro, Portugal', tiers: [] },
    { id: 'ailleurs', name: 'Mystery', date: 'May 1, 2025', location: 'Nowhere', tiers: [] },
  ];
  const pages = [{ _id: 'portimao', _modele: 'festival', ville: 'Portimão', evenements: [{ billet_id: 'pt27' }] }];
  const d = normaliser({ definitions, pages });
  const e = id => d.evenements.find(x => x.id === id);
  assert.deepEqual(['pt27', 'flex', 'wp26'].map(id => e(id).destination), ['portimao', 'portimao', 'portimao']);
  assert.equal(e('ailleurs').destination, 'autres');
  assert.deepEqual(['pt27', 'flex', 'wp26', 'ailleurs'].map(id => e(id).annee), ['2027', '2026', '2026', '2025']);
});

const DONNEES = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'paris', nom: 'Paris' }],
  evenements: [
    { id: 'a', nom: 'Welcome 2026', annee: '2026', date: '2026-06-30', destination: 'portimao', type: 'soiree', devise: 'usd', prix: [] },
    { id: 'b', nom: 'Flex 2026', annee: '2026', date: '', destination: 'portimao', type: 'pass', devise: 'usd', prix: [] },
    { id: 'c', nom: 'Welcome 2027', annee: '2027', date: '2027-06-05', destination: 'portimao', type: 'soiree', devise: 'usd', prix: [] },
    { id: 'd', nom: 'Paris night', annee: '2027', date: '2027-09-01', destination: 'paris', type: 'soiree', devise: 'usd', prix: [] },
  ],
  commandes: [
    { id: '1', date: '2026-05-01T10:00:00Z', montant: 5000, devise: 'usd', quantite: 2, reelle: 2, evenement: 'a' },
    { id: '2', date: '2026-05-02T10:00:00Z', montant: 8000, devise: 'usd', quantite: 1, reelle: 3, evenement: 'b' },
    { id: '3', date: '2026-12-01T10:00:00Z', montant: 3000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'd' },
  ],
};

test('tableau des soirées : année (récente d’abord) > groupe > Pass puis Soirées, sous-totaux et total', () => {
  const r = tableau(DONNEES, {});
  assert.deepEqual(r.soireesGroupes.map(a => a.annee), ['2027', '2026']);
  const a26 = r.soireesGroupes[1];
  assert.deepEqual(a26.groupes.map(g => g.nom), ['Portimão']);
  assert.deepEqual(a26.groupes[0].types.map(t => [t.type, t.lignes.map(l => l.id)]), [['pass', ['b']], ['soiree', ['a']]]);
  assert.deepEqual([a26.total.commandes, a26.total.billets, a26.total.reelle, a26.total.encaisse], [2, 3, 5, { usd: 13000 }]);
  assert.deepEqual(a26.groupes[0].types[0].total.encaisse, { usd: 8000 });
  const a27 = r.soireesGroupes[0];
  assert.deepEqual(a27.groupes.map(g => g.nom), ['Portimão', 'Paris']);
  assert.deepEqual([r.soireesTotal.commandes, r.soireesTotal.billets, r.soireesTotal.reelle, r.soireesTotal.encaisse], [3, 4, 6, { usd: 16000 }]);
});
