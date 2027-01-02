import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const trouver = d => existsSync(join(d, 'docs/memoire/qui.mjs')) ? join(d, 'docs/memoire/qui.mjs') : trouver(dirname(d));
const QUI = trouver(dirname(fileURLToPath(import.meta.url)));

/** Un dépôt « origine » avec un travail laissé sur une branche, et une session neuve qui n'a cloné que main. */
function monter(t) {
  const base = mkdtempSync(join(tmpdir(), 'memoire-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const origine = join(base, 'origine'), neuf = join(base, 'neuf');
  let heure = 1.8e9;
  const git = (d, ...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...env, GIT_AUTHOR_DATE: `${heure} +0000`, GIT_COMMITTER_DATE: `${heure} +0000` } });
  const poser = (f, texte) => { mkdirSync(dirname(join(origine, f)), { recursive: true }); writeFileSync(join(origine, f), texte); };
  const commit = m => { heure += 60; git(origine, 'add', '.'); git(origine, 'commit', '-qm', m); };
  mkdirSync(origine); git(origine, 'init', '-q', '-b', 'main');
  poser('src/panier.js', 'export function viderPanier() {}\n');
  poser('tests/panier.test.js', "import '../src/panier.js';\n");
  poser('docs/memoire/panier.md', '# Panier\nEn cours : rien\n');
  commit('feat: panier');
  git(origine, 'switch', '-qc', 'claude/panier');
  poser('docs/memoire/panier.md', '# Panier\nEn cours : branche claude/panier. Reste : les tests.\n');
  commit('wip');
  git(origine, 'switch', '-q', 'main');
  git(base, 'clone', '-q', '--depth', '1', '--single-branch', '--branch', 'main', 'file://' + origine, neuf);
  const qui = (...a) => execFileSync(process.execPath, [QUI, ...a], { cwd: neuf, encoding: 'utf8', env });
  return { git, poser, commit, origine, neuf, qui };
}

test('une session neuve retrouve le travail laissé sur une autre branche, avec le code et les tests', t => {
  const { qui } = monter(t);
  const s = qui('Pânier');
  assert.match(s, /Reste : les tests/);
  assert.match(s, /git switch -c claude\/panier origin\/claude\/panier/);
  assert.match(s, /src\/panier\.js:1:export function viderPanier/);
  assert.match(s, /TESTS\n {2}tests\/panier\.test\.js/);
});

test('sans sujet : les travaux en cours, puis plus rien quand la fiche de main dit « rien »', t => {
  const { qui, git, poser, commit, origine } = monter(t);
  assert.match(qui(), /En cours : branche claude\/panier/);
  poser('docs/memoire/panier.md', '# Panier\nEn cours : rien\n- 2026-12-23 : fini\n'); commit('fini');
  assert.doesNotMatch(qui(), /En cours/);
  git(origine, 'branch', '-D', 'claude/panier');
  assert.doesNotMatch(qui('panier'), /Reste : les tests/);
});

test('signale le travail non poussé, GitHub injoignable et un sujet inconnu ; rien du sujet n’est exécuté', t => {
  const { qui, git, neuf } = monter(t);
  writeFileSync(join(neuf, 'brouillon.txt'), 'x');
  git(neuf, 'remote', 'set-url', 'origin', join(neuf, 'nulle-part'));
  const s = qui('$(touch pirate)');
  assert.match(s, /GitHub injoignable/);
  assert.match(s, /1 fichier\(s\) non committe/);
  assert.match(s, /Rien trouve/);
  assert.equal(existsSync(join(neuf, 'pirate')), false);
});
