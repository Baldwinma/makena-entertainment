// Pass « au choix » : la liste des soirées choisies va dans les métadonnées Stripe (500 caractères au plus).
// Avant : coupée à 480 caractères → JSON illisible → l'acheteur recevait les billets de toutes les soirées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fauxModule } from './aide-fonctions.mjs';
fauxModule('stripe', function Stripe() { return {}; });

const require = createRequire(import.meta.url);
const { metaPacks } = require('../netlify/functions/create-checkout-session.js');

test('liste courte : JSON complet et relisible', () => {
  const r = metaPacks({ pass_dc: ['dc_welcome_party', 'dc_rnb_day_party'] });
  assert.equal(r.erreur, undefined);
  assert.deepEqual(JSON.parse(r.meta.pkg_events_pass_dc), ['dc_welcome_party', 'dc_rnb_day_party']);
});

test('liste trop longue pour Stripe : refusée clairement au lieu d’être coupée', () => {
  const r = metaPacks({ pass_dc: Array.from({ length: 40 }, (_, i) => 'soiree_numero_' + i) });
  assert.match(r.erreur, /too many/i);
});

test('entrées invalides ignorées (pas de tableau, valeurs non textuelles)', () => {
  const r = metaPacks({ a: 'x', b: [], c: [1, 'ok', { x: 1 }] });
  assert.deepEqual(Object.keys(r.meta), ['pkg_events_c']);
  assert.deepEqual(JSON.parse(r.meta.pkg_events_c), ['ok']);
});
