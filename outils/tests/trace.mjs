// Chargé avant chaque fichier de test par outils/tests/suite.mjs : note tout ce que le test lit dans le dépôt
// (fichiers, dossiers, modules, même absents), pour savoir plus tard s'il faut le relancer.
import fs from 'node:fs';
import enfants from 'node:child_process';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { SUITE_TRACE: DOSSIER, SUITE_RACINE: RACINE } = process.env;
const fichier = process.argv[1] && resolve(process.argv[1]);
if (DOSSIER && RACINE && fichier?.endsWith('.test.mjs')) {
  const lus = new Set([fichier.slice(RACINE.length)]);
  let commande = false;
  const noter = p => {
    try {
      const f = p instanceof URL || (typeof p === 'string' && p.startsWith('file:')) ? fileURLToPath(p) : typeof p === 'string' || Buffer.isBuffer(p) ? resolve(String(p)) : '';
      if (!(f + sep).startsWith(RACINE)) return;
      const r = f.slice(RACINE.length);
      if (!/^(node_modules|\.git)(\/|$)/.test(r)) lus.add(r);
    } catch { /* argument invalide : l'appel d'origine lèvera l'erreur */ }
  };
  const suivre = (o, noms) => { for (const n of noms) { const f = o[n]; if (typeof f === 'function') o[n] = Object.assign(function (p, ...a) { noter(p); return f.call(this, p, ...a); }, f); } };
  const LECTURES = ['readFile', 'readdir', 'stat', 'lstat', 'access', 'open', 'opendir', 'realpath', 'copyFile', 'cp'];
  suivre(fs, [...LECTURES, ...LECTURES.map(n => n + 'Sync'), 'exists', 'existsSync', 'createReadStream', 'openAsBlob']);
  suivre(fs.promises, LECTURES);
  /* Un autre programme que le navigateur lit ce qu'il veut sans qu'on le voie : ce test sera toujours relancé. */
  for (const n of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
    const f = enfants[n]; enfants[n] = function (c, ...a) { if (!/(chrom|headless_shell|ffmpeg)[^/]*$/.test(String(c))) commande = true; return f.call(this, c, ...a); };
  }
  syncBuiltinESMExports();
  registerHooks({ load(url, ctx, suite) { if (url.startsWith('file:')) noter(url.split(/[?#]/)[0]); return suite(url, ctx); } });
  const ecrire = fs.writeFileSync;
  process.on('exit', () => ecrire(join(DOSSIER, process.pid + '.json'), JSON.stringify({ fichier: fichier.slice(RACINE.length), lus: [...lus].sort(), commande })));
}
