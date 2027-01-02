// Ventes : le filtre destination liste les villes / groupes d'events (pages festival), jamais une page de soirée.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

const definitions = [
  { id: 'pt_welcome', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [] },
  { id: 'pt_old', name: 'Old Party', date: 'June 5, 2026', currency: 'eur', tiers: [] },
  { id: 'mia_solo', name: 'Miami Night', date: 'May 1, 2027', currency: 'usd', tiers: [] },
];

test('pages de soirée : rangées sous leur ville, pas de destination par soirée', () => {
  const pages = [
    { _id: 'portimao', _modele: 'festival', ville: 'Portimão', evenements: [{ billet_id: 'pt_welcome' }] },
    { _id: 'portimao-2027-welcome-party', _modele: 'evenement', ville: 'Portimão', billet_id: 'pt_welcome' },
    { _id: 'portimao-old', _modele: 'evenement', ville: 'Portimão', billet_id: 'pt_old' },
    { _id: 'miami-night', _modele: 'evenement', ville: 'Miami', billet_id: 'mia_solo' },
  ];
  const d = normaliser({ definitions, pages });
  assert.deepEqual(d.destinations.map(x => x.nom), ['Portimão', 'Miami']);
  const dest = id => d.evenements.find(e => e.id === id).destination;
  assert.equal(dest('pt_welcome'), 'portimao');
  assert.equal(dest('pt_old'), 'portimao', 'ancienne soirée de Portimão : même ville');
  assert.equal(dest('mia_solo'), d.destinations.find(x => x.nom === 'Miami').id);
});
