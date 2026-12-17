// Sans clé PostHog valide (variable Netlify POSTHOG_KEY absente ou douteuse), aucune mesure PostHog n'est chargée.
// (mesure.js reste là, sans clé, quand le pixel Meta en a besoin pour relayer le tunnel d'achat.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('sans clé : PostHog jamais chargé', async () => {
  delete process.env.POSTHOG_KEY;
  assert.doesNotMatch(await rendu('/'), /data-cle|posthog\.js/);
});

test('clé douteuse (balise injectée) : ignorée, jamais recopiée dans la page', async () => {
  process.env.POSTHOG_KEY = 'phc_x"><script>alert(1)</script>';
  const h = await rendu('/portimao');
  assert.doesNotMatch(h, /data-cle|posthog\.js/);
  assert.doesNotMatch(h, /alert\(1\)/);
});
