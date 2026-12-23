#!/usr/bin/env node
// Memoire du projet, identique dans tous les depots du proprietaire (test : memoire.test.mjs).
// node docs/memoire/qui.mjs [sujet] : fiche, code, tests et commits d'un sujet ; sans sujet, les travaux en cours.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const sa = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const racine = git('rev-parse', '--show-toplevel');
if (!racine) { console.log('Pas dans un depot git.'); process.exit(1); }
process.chdir(racine);
const brut = process.argv.slice(2).join(' ').trim(), mot = sa(brut);
if (mot && mot.length < 3) { console.log('Usage : qui.mjs <mot de 3 lettres ou plus, ou fichier>'); process.exit(1); }
const court = () => git('rev-parse', '--is-shallow-repository') === 'true';
try { execFileSync('git', ['-c', 'gc.auto=0', 'fetch', '-q', '--prune', ...(court() ? ['--unshallow'] : []), 'origin', '+refs/heads/*:refs/remotes/origin/*'], { stdio: 'ignore', timeout: 60000 }); }
catch { console.log('! GitHub injoignable : etat peut-etre ancien'); }
if (court()) console.log('! historique incomplet : resultats partiels');
const lire = f => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const estTest = f => /(^|\/)(tests?|__tests__|spec)\/.*\.(m?[jt]sx?|py)$|\.(test|spec)\./.test(f);
const estCode = f => /\.(m?[jt]sx?|cjs|css|html|json|py|sql|swift|kt|java|toml|sh)$/.test(f) && !estTest(f) && !/(^|\/)(\.\w+|node_modules|vendor|dist|docs|maquettes|audit)\/|\.gen\.|\.min\.|(^|\/)package(-lock)?\.json$/.test(f);
const vivants = git('ls-files').split('\n');
const commits = git('-c', 'core.quotepath=off', 'log', '--no-merges', '--name-only', '--format=@@%h %as %s').split('@@').slice(1).map(b => { const [t, ...f] = b.split('\n'); return { t, f: f.filter(Boolean) }; });
const total = {}; for (const c of commits) for (const f of c.f) total[f] = (total[f] || 0) + 1;
const score = {}, plus = (f, n) => { score[f] = (score[f] || 0) + n; };
if (mot) for (const f of vivants) if ((estCode(f) || estTest(f)) && sa(f).includes(mot)) plus(f, 100);
if (mot && !Object.keys(score).some(estCode)) for (const l of git('grep', '-Iic', '-F', '-e', brut).split('\n')) { const i = l.lastIndexOf(':'), f = l.slice(0, i); if (i > 0 && estCode(f)) plus(f, 10 + Math.min(+l.slice(i + 1), 40)); }
const noyau = Object.keys(score).filter(estCode).sort((a, b) => score[b] - score[a]).slice(0, 10);
const lies = !mot ? [] : commits.filter(c => sa(c.t).includes(mot) || c.f.some(f => score[f] >= 100));
for (const c of lies) if (c.f.length <= 25) for (const f of c.f) if (existsSync(f) && (estCode(f) || estTest(f))) plus(f, 1 / Math.sqrt(total[f]));
for (const n of noyau) for (const f of git('grep', '-lF', '-e', n.split('/').pop()).split('\n')) if (estTest(f)) plus(f, 2);
for (const f in score) if (/\.json$/.test(f)) score[f] /= 100;
const haut = (p, n) => Object.entries(score).filter(([f]) => p(f)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([f]) => '  ' + f);
const bloc = (t, l) => { if (l.length) console.log(t + '\n' + l.join('\n')); };
const nonPousses = git('rev-list', '--count', 'HEAD', '--not', '--remotes'), modifies = git('status', '--porcelain').split('\n').filter(Boolean).length;
if (+nonPousses || modifies) console.log(`! ici : ${nonPousses} commit(s) non pousse(s), ${modifies} fichier(s) non committe(s)`);
// Une fiche par sujet ; on montre la version la plus recente, toutes branches confondues.
const DOSSIER = 'docs/memoire', fiches = {};
const voir = (f, t, d, c, ou) => { if (/\.md$/.test(f)) (fiches[f] ||= []).push({ t, d, c, ou }); };
const branches = git('for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/remotes/origin').split('\n').filter(r => /^origin\/(?!HEAD$)/.test(r));
const vues = new Set();
for (const r of branches) for (const l of git('-c', 'core.quotepath=off', 'ls-tree', '-r', r, DOSSIER).split('\n')) {
  const [infos, f] = l.split('\t'); if (!f || vues.has(l) || !vues.add(l)) continue;
  const [c, d] = git('log', '-1', '--format=%h %ct', r, '--', f).split(' '); voir(f, git('cat-file', 'blob', infos.split(' ')[2]), +d, c, r);
}
for (const f of git('-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard', DOSSIER).split('\n')) if (f) { const [c, d] = git('log', '-1', '--format=%h %ct', '--', f).split(' '); voir(f, lire(f), git('status', '--porcelain', '--', f) ? Infinity : +d, c, 'ici'); }
const trouvees = Object.entries(fiches).map(([f, v]) => [f, v.sort((x, y) => y.d - x.d || (y.ou === 'ici') - (x.ou === 'ici'))]).filter(([f, v]) => mot ? sa(f + v[0].t).includes(mot) : /^en cours *: *(?!rien)\S/im.test(v[0].t)).sort((x, y) => sa(y[0]).includes(mot || ' ') - sa(x[0]).includes(mot || ' ') || y[1][0].d - x[1][0].d);
for (const [f, [v, ...autres]] of trouvees.slice(0, mot ? 2 : 10)) {
  bloc('FICHE ' + f + (v.ou === 'ici' ? '' : ' [' + v.ou + ']'), [mot ? v.t.trim().slice(0, 2500) : v.t.match(/^en cours.*/im)[0].slice(0, 700)]);
  if (v.ou !== 'ici' && /^[\w./-]+$/.test(v.ou) && v.ou !== 'origin/' + git('branch', '--show-current')) console.log('Pour continuer : git switch ' + v.ou.slice(7) + ' 2>/dev/null || git switch -c ' + v.ou.slice(7) + ' ' + v.ou);
  const div = [...new Set(autres.filter(a => a.d > Date.now() / 1000 - 7 * 86400 && a.t !== v.t && a.c && v.c && git('merge-base', a.c, v.c) !== git('rev-parse', a.c)).map(a => a.ou))];
  if (div.length) console.log('! autre version non fusionnee : ' + div.slice(0, 3).join(', '));
}
if (trouvees.length > 2 && mot) console.log('Autres fiches : ' + trouvees.slice(2, 8).map(([f]) => f.split('/').pop()).join(', '));
if (!mot) { bloc('DERNIERS COMMITS', commits.slice(0, 5).map(c => '  ' + c.t.slice(0, 110))); process.exit(0); }
const titres = git('-c', 'core.quotepath=off', 'grep', '-nE', '^#{1,4} ', '--', '*.md').split('\n').filter(l => { const [f, , ...t] = l.split(':'); return !/(^|\/)(\.agents|skills|rules|node_modules|design-refs)\//.test(f) && !f.startsWith(DOSSIER) && sa(t.join(':')).includes(mot); });
const date = l => { const m = l.match(/(\d{4})-(\d\d)-(\d\d)/) || (l.match(/(\d\d)\/(\d\d)\/(\d{4})/) || []).slice().reverse(); return m[3] ? (m[0].length > 4 && /^\d{4}-/.test(m[0]) ? m[0] : m.slice(0, 3).join('-')) : ''; };
bloc('NOTES (lire seulement ces lignes)', titres.sort((a, b) => date(b).localeCompare(date(a))).slice(0, 5).map(l => '  ' + l.slice(0, 130)));
const motRe = brut.normalize('NFD').replace(/[\u0300-\u036f]/g, '.?').replace(/[^\w.? ]/g, '.').replace(/ /g, '.?');
const lignes = !mot ? [] : git('grep', '-nIiE', '-e', '(function|const|let|class|def|table|replace) +[A-Za-z_$.]*' + motRe + '|^[ \t]*[A-Za-z_$]*' + motRe + '[A-Za-z_]* *[:(=]').split('\n').filter(l => { const f = l.split(':')[0]; return estCode(f) && !/\.(json|html)$/.test(f); });
const rang = l => -(score[l.split(':')[0]] || 0) - (/function|class |def /.test(l) ? 1000 : 0);
bloc('CODE', haut(estCode, 8)); bloc('DEFINITIONS', lignes.sort((a, b) => rang(a) - rang(b)).slice(0, 8).map(l => '  ' + l.replace(/\s+/g, ' ').slice(0, 130)));
bloc('TESTS', haut(estTest, 8)); bloc('COMMITS', lies.slice(0, 5).map(c => '  ' + c.t.slice(0, 110)));
if (!Object.keys(score).length && !lies.length && !titres.length) console.log('Rien trouve pour « ' + brut + ' ».');
