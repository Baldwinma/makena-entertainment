// Tailles d'images adaptées à l'écran : le navigateur choisit une version réduite servie par le service d'images de Netlify.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tailles, LARGEURS } from '../netlify/functions/lib/site/tailles.mjs';
import { rendu } from './aide.mjs';
/* Pages des soirées archivées (302) : ce test garde leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const SB = 'https://abc.supabase.co/storage/v1/object/public/site/x/a.webp';

test('tailles : une version par largeur, via /.netlify/images, avec sizes', () => {
  const a = tailles(SB, '100vw');
  for (const w of LARGEURS) assert.ok(a.includes(`/.netlify/images?url=${encodeURIComponent(SB)}&amp;w=${w} ${w}w`), `largeur ${w}`);
  assert.match(a, /^ srcset="[^"]+" sizes="100vw"$/);
});

test('tailles : image du dépôt servie aussi en versions réduites', () => {
  assert.ok(tailles('/images/accueil/boat.webp', '50vw').includes('/.netlify/images?url=%2Fimages%2Faccueil%2Fboat.webp&amp;w=800 800w'));
});

test('tailles : rien pour SVG, GIF ou adresse vide', () => {
  assert.equal(tailles('/images/a.svg', '10vw'), '');
  assert.equal(tailles('/images/a.gif', '10vw'), '');
  assert.equal(tailles('', '10vw'), '');
  assert.equal(tailles(null, '10vw'), '');
});

test('page destination : les photos du programme et de la galerie ont des tailles adaptées', async () => {
  const html = await rendu('/afronation');
  assert.match(html, /<img class="fs-th" src="[^"]+" srcset="[^"]*\/\.netlify\/images\?url=[^"]+" sizes="[^"]+"/);
});

test('page événement : la grande photo a des tailles adaptées', async () => {
  const html = await rendu('/events/portimao-2027-welcome-party');
  assert.match(html, /<div class="fs-ph ev-ph"[^>]*><img src="[^"]+" srcset="[^"]*\/\.netlify\/images/);
});
