// Haut de la page destination : le 2e bouton mène aux billets à l'unité du programme (2026-12-13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('haut de page : « Get single tickets » mène au programme ; le guide garde « See the programme »', async () => {
  const h = await rendu('/afronation');
  const bt = h.split('<div class="fs-bt">')[1].split('</div>')[0];
  assert.match(bt, /<a class="mk-btn mk-btn--line" href="#programme">Get single tickets<\/a>/);
  assert.doesNotMatch(bt, /See the programme/);
  assert.match(await rendu('/pool-parties-portimao'), /See the programme →/);
});
