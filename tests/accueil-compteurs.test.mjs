// Accueil, « Past events » : les compteurs animés partent de 0 ; le vrai total reste lisible (lecteurs d'écran, Google).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('chaque compteur a son vrai total en texte, le chiffre animé est masqué aux lecteurs d’écran', async () => {
  const h = await rendu('/');
  const cnts = [...h.matchAll(/<div class="cnt">([\s\S]*?)<\/div><\/div>/g)].map(m => m[1]);
  assert.ok(cnts.length >= 2, 'des compteurs');
  for (const c of cnts) {
    const nombres = [...c.matchAll(/<b aria-hidden="true" data-v="(\d+)">/g)].map(m => +m[1]);
    assert.equal(nombres.length, 2, c);
    const lu = [...c.matchAll(/<span class="mk-vh">([^<]+)<\/span>/g)].map(m => m[1]);
    assert.deepEqual(lu, [`${nombres[0]} events`, `${nombres[1]} days`]);
  }
});
