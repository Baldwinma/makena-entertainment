// Une clé de texte de l'admin n'a qu'un seul texte : deux écrans qui prennent la même clé s'écrasent (le dernier chargé gagne).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

test('aucune clé de texte de l’admin déclarée avec deux textes différents', () => {
  const dir = new URL('../assets/admin/', import.meta.url), vus = new Map(), doubles = [];
  for (const f of readdirSync(dir).filter(x => x.endsWith('.js'))) {
    const code = readFileSync(new URL(f, dir), 'utf8');
    const blocs = f === 'i18n.js' ? [code] : [...code.matchAll(/etendre\(\{([\s\S]*?)\n\}\)/g)].map(m => m[1]);
    for (const b of blocs) for (const m of b.matchAll(/(?<![\w'])([a-z]\w*): (\[(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"), )/g)) {
      const avant = vus.get(m[1]);
      if (avant && avant.f !== f && avant.texte !== m[2]) doubles.push(`${m[1]} : ${avant.f} / ${f}`);
      else if (!avant) vus.set(m[1], { f, texte: m[2] });
    }
  }
  assert.ok(vus.size > 1000, `${vus.size} clés lues`);
  assert.deepEqual(doubles, []);
});
