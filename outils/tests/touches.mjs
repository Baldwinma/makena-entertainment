// AM5 : liste des tests à lancer pour des fichiers changés (test changé, ou test qui cite le chemin du fichier).
// La suite complète (npm test) reste obligatoire avant un commit.
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const sansExt = p => p.replace(/\.(m?js|css|html|json)$/, '');

/** fichiers : chemins relatifs à la racine ; tests : [{ nom, contenu }] → noms des tests concernés, triés. */
export function testsTouches(fichiers, tests) {
  const voulus = new Set();
  for (const f of fichiers) {
    for (const t of tests) {
      if (t.nom === f || t.contenu.includes(f) || (!f.endsWith('.css') && t.contenu.includes(sansExt(f) + "'"))) voulus.add(t.nom);
    }
  }
  return [...voulus].sort();
}

function lancer() {
  const changes = execSync('git status --porcelain', { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => l.slice(3).split(' -> ').pop());
  const tests = readdirSync('tests').filter(n => n.endsWith('.test.mjs')).map(n => ({ nom: 'tests/' + n, contenu: readFileSync('tests/' + n, 'utf8') }));
  const liste = testsTouches(changes, tests);
  if (!liste.length) { console.log('Aucun test concerné par les fichiers changés.'); return; }
  console.log(`${liste.length} fichier(s) de test :\n` + liste.join('\n'));
  execSync(`node --test --test-concurrency=4 ${liste.join(' ')}`, { stdio: 'inherit' });
}

if (import.meta.url === `file://${process.argv[1]}`) lancer();
