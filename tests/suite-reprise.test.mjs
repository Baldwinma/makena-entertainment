// Suite avec reprise (outils/tests/suite.mjs) : un test vert n'est repris sans le relancer que si rien de ce qu'il a lu n'a changé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { lancerSuite, empreinte } from '../outils/tests/suite.mjs';

const projet = () => {
  const d = mkdtempSync(join(tmpdir(), 'suite-')), e = (n, t) => writeFileSync(join(d, n), t);
  mkdirSync(join(d, 'tests')); mkdirSync(join(d, 'pages'));
  e('a.txt', 'A'); e('b.txt', 'B'); e('m.mjs', 'export const m = 1;\n'); e('pages/un.json', '1');
  const t = (n, corps) => e(`tests/${n}.test.mjs`, `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync, readdirSync } from 'node:fs';\nimport { readFile } from 'node:fs/promises';\nimport { execSync } from 'node:child_process';\nconst R = ${JSON.stringify(d + '/')};\ntest('${n}', async () => { ${corps} });\n`);
  t('a', "assert.equal(readFileSync(R + 'a.txt', 'utf8'), 'A');");
  t('b', "assert.ok(await readFile(R + 'b.txt', 'utf8'));");
  t('module', "assert.ok((await import(R + 'm.mjs')).m);");
  t('absent', "await assert.rejects(readFile(R + 'pas-la.txt'));");
  t('dossier', "assert.ok(readdirSync(R + 'pages').length);");
  t('commande', "execSync('true');");
  return { d, e, fin: () => rmSync(d, { recursive: true, force: true }) };
};
const NOMS = ['a', 'absent', 'b', 'commande', 'dossier', 'module'];
/* un fichier écrit dans la même milliseconde que le départ n'est, par prudence, pas gardé : on laisse passer ce moment */
const lancer = async (p, o = {}) => { await new Promise(ok => setTimeout(ok, 15)); const r = await lancerSuite({ racine: p.d + '/', cache: join(p.d, 'cache.json'), jour: '2026-01-01', muet: true, ...o }); return { ...r, lances: r.lances.map(f => f.replace(/^tests\/|\.test\.mjs$/g, '')).sort() }; };

test('premier passage : tout est lancé ; second passage : seulement ce qu’on ne sait pas suivre (commande externe)', async () => {
  const p = projet();
  try {
    assert.deepEqual((await lancer(p)).lances, NOMS);
    const r = await lancer(p);
    assert.deepEqual(r.lances, ['commande']); assert.equal(r.repris, 5); assert.equal(r.echecs.length, 0);
    assert.deepEqual((await lancer(p, { complet: true })).lances, NOMS, 'complet : tout, toujours');
    assert.deepEqual((await lancer(p, { jour: '2026-01-02' })).lances, NOMS, 'un autre jour : tout (dates et comptes à rebours)');
  } finally { p.fin(); }
});

test('un fichier changé relance ceux qui le lisent : contenu, module, dossier, fichier qui apparaît, test lui-même', async () => {
  const p = projet();
  try {
    await lancer(p);
    const apres = async (n, t) => { p.e(n, t); return (await lancer(p)).lances.filter(x => x !== 'commande'); };
    assert.deepEqual(await apres('b.txt', 'B2'), ['b']);
    assert.deepEqual(await apres('m.mjs', 'export const m = 2;\n'), ['module']);
    assert.deepEqual(await apres('pages/deux.json', '2'), ['dossier']);
    assert.deepEqual(await apres('tests/b.test.mjs', readFileSync(join(p.d, 'tests/b.test.mjs'), 'utf8') + '\n'), ['b']);
    p.e('pas-la.txt', 'x');
    const r = await lancer(p);
    assert.deepEqual([r.lances.filter(x => x !== 'commande'), r.echecs.length], [['absent'], 1]);
  } finally { p.fin(); }
});

test('un échec n’est jamais gardé : relancé jusqu’à ce qu’il soit vert', async () => {
  const p = projet();
  try {
    p.e('a.txt', 'faux');
    assert.deepEqual((await lancer(p)).echecs, ['tests/a.test.mjs']);
    assert.deepEqual((await lancer(p)).echecs, ['tests/a.test.mjs']);
    p.e('a.txt', 'A');
    assert.equal((await lancer(p)).echecs.length, 0);
    assert.deepEqual((await lancer(p)).lances, ['commande']);
  } finally { p.fin(); }
});

test('versions des fichiers : un test ne dépend que des versions des fichiers qu’il a lus', () => {
  const lire = v => c => (c === 'netlify/functions/lib/site/versions.gen.mjs' ? Buffer.from(v) : Buffer.from('x'));
  const v1 = 'export default {"/assets/a.css":"111","/assets/b.css":"222"};', v2 = v1.replace('222', '333');
  const G = 'netlify/functions/lib/site/versions.gen.mjs';
  assert.equal(empreinte([G, 'assets/a.css'], lire(v1)), empreinte([G, 'assets/a.css'], lire(v2)));
  assert.notEqual(empreinte([G, 'assets/b.css'], lire(v1)), empreinte([G, 'assets/b.css'], lire(v2)));
});
