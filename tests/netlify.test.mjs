import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { RACINE } from './aide.mjs';

test('netlify.toml : dossiers internes en 404, prévisualisations coupées', () => {
  const r = spawnSync('python3', ['-c', 'import json,sys,tomllib;print(json.dumps(tomllib.load(open(sys.argv[1],"rb"))))', join(RACINE, 'netlify.toml')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout);
  for (const from of ['/maquettes/*', '/docs/*', '/outils/*', '/tests/*', '/.claude/*', '/.superpowers/*', '/CLAUDE.md']) {
    const x = c.redirects.find(x => x.from === from);
    assert.ok(x, `${from} sans règle`);
    assert.equal(x.status, 404); assert.equal(x.force, true);
  }
  assert.equal(c.context['deploy-preview'].ignore, 'exit 0');
  assert.equal(c.context['branch-deploy'].ignore, 'exit 0');
});
