import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RACINE } from './aide.mjs';

test('photos : une par variable de la maquette, chacune ≤ 150 Ko', () => {
  const maq = readFileSync(join(RACINE, 'maquettes/accueil/index.html'), 'utf8');
  const noms = [...new Set([...maq.matchAll(/--p-([a-z]+):url\("data:/g)].map(m => m[1]))].filter(n => n !== 'logo');
  assert.ok(noms.length >= 10, 'au moins 10 photos dans la maquette');
  for (const n of noms) {
    const f = join(RACINE, 'images/accueil', n + '.webp');
    assert.ok(existsSync(f), 'manque ' + n + '.webp');
    const b = readFileSync(f);
    assert.equal(b.subarray(0, 4).toString(), 'RIFF', n);
    assert.equal(b.subarray(8, 12).toString(), 'WEBP', n);
    assert.ok(statSync(f).size <= 153600, n + ' trop lourd : ' + statSync(f).size);
  }
});
