// Photos envoyées depuis l'admin : jamais le fichier d'origine en fond de page ni en préchargement ; une seule version par écran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rendu } from './aide.mjs';
import { prechargerFond } from '../netlify/functions/lib/site/reduite.mjs';
import { prechargerImage, tailles } from '../netlify/functions/lib/site/tailles.mjs';
import { styleCentres } from '../netlify/functions/lib/site/centres.mjs';

const BASE = 'https://projet-test.supabase.co', U = BASE + '/storage/v1/object/public/site/envois/haut.webp', M = BASE + '/storage/v1/object/public/site/envois/mobile.webp';
const lire = f => JSON.parse(readFileSync(new URL('../donnees/pages/' + f + '.json', import.meta.url), 'utf8'));
/* soirées archivées (302) : rendues pour ce test */
process.env.MK_SOIREES_OUVERTES = '1';
let avant;
before(() => { avant = process.env.SUPABASE_URL; process.env.SUPABASE_URL = BASE; });
after(() => { if (avant === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant; });
const page = (chemin, id, change) => rendu(chemin, async k => (k === 'site:page:en:' + id ? JSON.stringify({ ...lire(id), ...change(lire(id)) }) : null));
/** Adresses d'origine restées dans un fond, un préchargement ou une affiche de vidéo. */
const brutes = h => [...h.matchAll(/<link rel="preload"[^>]* href="(https:[^"]*)"|url\((https:[^)]*)\)|poster="(https:[^"]*)"/g)].map(m => m[1] || m[2] || m[3]).filter(x => x.startsWith(BASE));

test('accueil : photo du téléphone et photos qui défilent servies à la taille de l’écran', async () => {
  const h = await page('/', 'accueil', d => ({ hero: { ...d.hero, photo: U, photo_mobile: M, photos: [{ photo: U, format: 'ordinateur' }, { photo: M, format: 'mobile' }] } }));
  assert.deepEqual(brutes(h), []);
  const q = encodeURIComponent(M);
  assert.ok(h.includes(`href="/.netlify/images?url=${q}&amp;w=1200" media="(max-width: 767.98px)"`));
  assert.ok(h.includes(`--p-hero:url(/.netlify/images?url=${q}&w=1200)`));
  assert.match(h, /@media \(max-width:767\.98px\)\{\.ac\{--p-haut:url\([^)]*w=1200\);--p-mobile:url\([^)]*w=1200\)\}\}/);
});

test('destination : photo du haut réduite, une version par écran', async () => {
  const h = await page('/portimao', 'portimao', () => ({ photo_haut: U }));
  assert.deepEqual(brutes(h), []);
  assert.match(h, /class="fs-ph" style="background-image:url\(\/\.netlify\/images\?[^)]*w=1600\)"/);
  assert.match(h, /@media \(max-width: 800px\)\{\.fs-ph\{background-image:url\([^)]*w=1200\)!important\}\}/);
});

test('soirée : la photo préchargée est celle de l’image, pas une seconde', async () => {
  const h = await page('/events/portimao-2027-welcome-party', 'portimao-2027-welcome-party', () => ({ photo: U }));
  assert.deepEqual(brutes(h), []);
  const p = h.match(/<link rel="preload" as="image" imagesrcset="([^"]*)" imagesizes="([^"]*)" fetchpriority="high">/);
  assert.ok(p && h.includes(`srcset="${p[1]}" sizes="${p[2]}"`));
});

test('photo du dépôt : rien ne change', () => {
  assert.equal(prechargerFond('/images/inconnue.webp'), '<link rel="preload" as="image" href="/images/inconnue.webp" fetchpriority="high">');
  assert.equal(prechargerImage('/images/a.svg', '10vw'), '<link rel="preload" as="image" href="/images/a.svg" fetchpriority="high">');
  assert.ok(prechargerImage('/images/a.webp', '10vw').includes(tailles('/images/a.webp', '10vw').match(/srcset="[^"]*"/)[0]));
});

test('centre choisi dans l’admin : gardé à toutes les largeurs', () => {
  const css = styleCentres(new Map([[U, '25% 75%']]));
  assert.ok(css.includes(`[style*="/.netlify/images?url=${encodeURIComponent(U)}&w="]`));
});
