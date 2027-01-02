// 404.html (servi par Netlify hors du moteur, par ex. sous /assets ou /admin) : même page que la 404 du moteur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RACINE } from './aide.mjs';
import { page404 } from '../outils/site/genere.mjs';

test('404.html est générée depuis le contenu de la page 404', async () => {
  const h = readFileSync(join(RACINE, '404.html'), 'utf8');
  assert.equal(h, await page404());
  assert.match(h, /mk-menu-sub"><a href="\/portimao"/, 'destinations du menu remplies');
  assert.match(h, /<html lang="en" class="mk">/);
  assert.match(h, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(h, /Next event|\d{4}-\d{2}-\d{2}T/, 'rien de daté : ce fichier reste juste après chaque événement');
  assert.doesNotMatch(h, /href="styles\.css"/);
});
