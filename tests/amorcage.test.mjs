import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sqlAmorcage, lignes } from '../outils/site/amorcage.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';

test('amorçage : une ligne par page du code, plus l\'index', () => {
  const cles = lignes().map(([k]) => k);
  assert.equal(cles[0], 'site:index');
  for (const id of Object.keys(DEFAUTS)) assert.ok(cles.includes(`site:page:en:${id}`), id);
  assert.equal(cles.length, Object.keys(DEFAUTS).length + 1);
  assert.deepEqual(lignes()[0][1], INDEX);
});

test('amorçage : n\'écrase jamais une ligne existante et ne touche aucune table', () => {
  const horsValeurs = sqlAmorcage().replace(/\$amorce\$[\s\S]*?\$amorce\$/g, "''").replace(/^--.*$/gm, '');
  assert.match(horsValeurs, /on conflict \(key\) do nothing/);
  assert.doesNotMatch(horsValeurs, /\b(update|delete|drop|alter|create|truncate)\b/i);
});

test('amorçage : chaque valeur est le JSON exact du contenu du code', () => {
  const sql = sqlAmorcage();
  const valeurs = [...sql.matchAll(/\(\$amorce\$([^$]+)\$amorce\$, \$amorce\$([\s\S]*?)\$amorce\$, now\(\), 'amorcage'\)/g)];
  assert.equal(valeurs.length, lignes().length);
  for (const [, k, v] of valeurs) {
    const attendu = k === 'site:index' ? INDEX : DEFAUTS[k.replace('site:page:en:', '')];
    assert.deepEqual(JSON.parse(v), attendu, k);
  }
});
