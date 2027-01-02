import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

// Google coupe au-delà d'environ 60 caractères ; un titre qui finit par « | » a été tronqué à la saisie.
test('titres SEO des pages par défaut : 60 caractères au plus, jamais tronqués', () => {
  const fautifs = Object.entries(DEFAUTS)
    .filter(([, c]) => c && c.seo_titre)
    .filter(([, c]) => c.seo_titre.length > 60 || /[|·\-–]\s*$/.test(c.seo_titre))
    .map(([id, c]) => `${id} (${c.seo_titre.length}) : ${c.seo_titre}`);
  assert.deepEqual(fautifs, []);
});
