// Petites cartes et galeries : version 800 px de l'image quand elle existe ; haut de page voyage : version 800 px sur mobile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

test('accueil : galerie et cartes utilisent les versions 800 px', async () => {
  const h = await rendu('/');
  assert.doesNotMatch(h, /data-src="\/images\/accueil\/hero\.webp/, 'galerie sans la photo de 1500 px');
  assert.doesNotMatch(h, /["(]\/images\/accueil\/ski\.webp/, 'carte ski en 800 px (le JSON-LD garde la grande image, adresse absolue)');
  assert.match(h, /\/images\/accueil\/ski-800\.webp/);
});

test('page Trips : carte ski en 800 px', async () => {
  const h = await rendu('/trips');
  assert.doesNotMatch(h, /["(]\/images\/accueil\/ski\.webp/);
});

test('page voyage : image du haut en 800 px sur mobile, grande sur PC, chacune préchargée pour son écran', async () => {
  const h = await rendu('/afriskii');
  assert.match(h, /<link rel="preload" as="image" href="\/images\/voyages\/afriskii-800\.webp" media="\(max-width: 800px\)" fetchpriority="high">/);
  assert.match(h, /<link rel="preload" as="image" href="\/images\/voyages\/afriskii\.webp" media="\(min-width: 801px\)" fetchpriority="high">/);
  assert.match(h, /@media \(max-width: 800px\)\{\.fs-ph\{background-image:url\(\/images\/voyages\/afriskii-800\.webp\)!important\}\}/);
});
