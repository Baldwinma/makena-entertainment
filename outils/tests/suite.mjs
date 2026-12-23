// Suite complète avec reprise. Un fichier de test vert n'est pas relancé si rien de ce qu'il a lu n'a changé depuis
// (contenu du dépôt, dépendances, version de Node, jour). Au moindre doute, il est relancé.
//   npm run suite            tout ce qui n'est pas déjà prouvé vert
//   npm run suite -- --tout  tout, sans exception
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const VERSIONS = 'netlify/functions/lib/site/versions.gen.mjs';
const PARALLELE = 4; /* 4 cœurs déjà pleins : au-delà, faux échecs sans vrai gain */
const COMMUNS = ['package.json', 'package-lock.json', 'outils/tests/trace.mjs', 'outils/tests/suite.mjs'];

/** lire(chemin) → Buffer (fichier), texte (liste d'un dossier) ou null (absent). */
const lecteur = racine => { const vus = new Map(); return c => { if (!vus.has(c)) { let v = null; try { v = statSync(racine + c).isDirectory() ? 'dossier:' + readdirSync(racine + c).sort() : readFileSync(racine + c); } catch { /* absent */ } vus.set(c, v); } return vus.get(c); }; };

/** Empreinte de tout ce qu'un test a lu. Du fichier des versions, seules comptent celles des fichiers lus par ce test. */
export function empreinte(lus, lire) {
  const h = createHash('sha256'), vus = new Set(lus);
  for (const c of lus) {
    let v = lire(c);
    if (c === VERSIONS && v) v = String(v).replace(/"\/([^"]+)":\s*"[^"]*",?/g, (l, f) => (vus.has(f) ? l : `"/${f}"`));
    h.update(c + '\0').update(v ?? 'absent').update('\0');
  }
  return h.digest('hex');
}

const lireCache = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return {}; } };
const modifie = (racine, c) => { try { return statSync(racine + c).mtimeMs; } catch { return 0; } };

export async function lancerSuite({ racine = RACINE, cache = join(RACINE, 'node_modules/.cache/suite.json'), jour = new Date().toISOString().slice(0, 10), complet = false, muet = false } = {}) {
  const memo = lireCache(cache), lire = lecteur(racine), contexte = empreinte(COMMUNS, lire) + process.version + jour;
  const tous = readdirSync(racine + 'tests').filter(n => n.endsWith('.test.mjs')).sort().map(n => 'tests/' + n);
  const valable = f => { const m = memo[f]; return !!m?.lus && m.contexte === contexte && m.empreinte === empreinte(m.lus, lire); };
  /* les plus longs d'abord : aucun gros fichier ne reste seul à la fin */
  const lances = (complet ? tous : tous.filter(f => !valable(f))).sort((a, b) => (memo[b]?.duree ?? 1e9) - (memo[a]?.duree ?? 1e9));
  const r = { lances, repris: tous.length - lances.length, echecs: [], verts: 0 };
  if (!lances.length) return r;

  const dossier = mkdtempSync(join(tmpdir(), 'trace-')), debut = Date.now(), avant = { ...process.env };
  const resultat = new Map(), rates = new Set();
  Object.assign(process.env, { SUITE_TRACE: dossier, SUITE_RACINE: racine, NODE_OPTIONS: `${avant.NODE_OPTIONS || ''} --import ${pathToFileURL(fileURLToPath(new URL('./trace.mjs', import.meta.url)))}`.trim() });
  delete process.env.NODE_TEST_CONTEXT; /* sinon une suite lancée depuis un test ne s'exécute pas */
  try {
    await new Promise((ok, ko) => {
      const flux = run({ files: lances.map(f => racine + f), concurrency: PARALLELE });
      flux.on('test:summary', s => { if (s.file) resultat.set(s.file.slice(racine.length), s); else r.verts = s.counts.passed; });
      flux.on('test:fail', e => { if (e.file) rates.add(e.file.slice(racine.length)); });
      flux.on('end', ok).on('error', ko);
      if (muet) flux.resume(); else flux.compose(spec).pipe(process.stdout);
    });
  } finally {
    for (const k of ['SUITE_TRACE', 'SUITE_RACINE', 'NODE_OPTIONS', 'NODE_TEST_CONTEXT']) { if (avant[k] === undefined) delete process.env[k]; else process.env[k] = avant[k]; }
  }

  const traces = new Map(readdirSync(dossier).map(n => { const t = JSON.parse(readFileSync(join(dossier, n), 'utf8')); return [t.fichier, t]; }));
  rmSync(dossier, { recursive: true, force: true });
  const relire = lecteur(racine), suivant = Object.fromEntries(Object.entries(memo).filter(([f]) => tous.includes(f)));
  for (const f of lances) {
    const s = resultat.get(f), t = traces.get(f), vert = !!s?.success && !rates.has(f);
    if (!vert) r.echecs.push(f);
    const duree = s?.duration_ms ?? memo[f]?.duree;
    /* gardé seulement si vert, entièrement suivi, et si rien n'a bougé pendant la suite */
    const sur = vert && t && !t.commande && t.lus.every(c => modifie(racine, c) < debut);
    suivant[f] = sur ? { duree, contexte, lus: t.lus, empreinte: empreinte(t.lus, relire) } : { duree };
  }
  mkdirSync(dirname(cache), { recursive: true });
  writeFileSync(cache, JSON.stringify(suivant));
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const debut = Date.now(), complet = process.argv.includes('--tout');
  if (!existsSync(RACINE + 'node_modules')) throw new Error('Dépendances absentes : lancer « npm install ».');
  const r = await lancerSuite({ complet });
  console.log(`\nSuite : ${r.lances.length} fichier(s) lancé(s), ${r.repris} déjà vert(s) et inchangé(s), ${r.verts} tests verts, ${Math.round((Date.now() - debut) / 1000)} s.`);
  if (r.echecs.length) { console.log('ÉCHECS :\n' + r.echecs.sort().join('\n')); process.exitCode = 1; }
}
