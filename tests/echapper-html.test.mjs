// Un seul échappement HTML pour les fonctions (e-mails) : mêmes 5 caractères, 0 affiché, null/undefined vides.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
const require = createRequire(import.meta.url);

test('echapper : caractères HTML, zéro gardé, vide pour null', () => {
  const { echapper } = require('../netlify/functions/lib/html.js');
  assert.equal(echapper(`<a href="x">Tom & 'Jo'</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/a&gt;');
  assert.equal(echapper(0), '0');
  assert.equal(echapper(null), '');
  assert.equal(echapper(undefined), '');
});

test('aucune fonction ne garde sa propre copie de l’échappement HTML', () => {
  const dossiers = ['netlify/functions/', 'netlify/functions/lib/'];
  const copies = dossiers.flatMap(d => readdirSync(d).filter(f => f.endsWith('.js') && f !== 'html.js').filter(f => /'&': '&amp;'/.test(readFileSync(d + f, 'utf8'))).map(f => d + f));
  assert.deepEqual(copies, []);
});
