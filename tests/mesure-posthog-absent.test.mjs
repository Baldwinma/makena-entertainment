// Sans clé PostHog valide (variable Netlify POSTHOG_KEY absente ou douteuse), aucune mesure PostHog n'est chargée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('sans clé : pas de script de mesure', async () => {
  delete process.env.POSTHOG_KEY;
  assert.doesNotMatch(await rendu('/'), /mesure\.js/);
});

test('clé douteuse (balise injectée) : ignorée, jamais recopiée dans la page', async () => {
  process.env.POSTHOG_KEY = 'phc_x"><script>alert(1)</script>';
  const h = await rendu('/afronation');
  assert.doesNotMatch(h, /mesure\.js/);
  assert.doesNotMatch(h, /alert\(1\)/);
});
