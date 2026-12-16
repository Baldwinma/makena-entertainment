import test from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('accueil : chaque image déclare largeur et hauteur (validateur, pas de saut de mise en page)', async () => {
  const html = await rendu('/');
  const sans = (html.match(/<img\b[^>]*>/g) || []).filter(t => !/\swidth="\d+"/.test(t) || !/\sheight="\d+"/.test(t));
  assert.deepEqual(sans.map(t => t.slice(0, 120)), []);
});
