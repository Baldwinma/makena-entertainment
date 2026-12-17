#!/usr/bin/env node
// Anciens textes des pages : chaque texte d'une version passée de donnees/pages/<id>.json, avec le texte actuel
// au même endroit. L'action « reprise » de l'admin s'en sert pour mettre à jour une page publiée avec un ancien texte.
// Usage : node outils/site/anciens.mjs (après tout changement de texte dans donnees/pages, une fois le commit fait).
// Écrit netlify/functions/lib/site/anciens.gen.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const CIBLE = join(RACINE, 'netlify/functions/lib/site/anciens.gen.mjs');
const git = (...a) => execFileSync('git', a, { cwd: RACINE, maxBuffer: 1 << 28 }).toString();

/** Texte repris : une phrase (espace et 8 caractères au moins) ou une adresse ; jamais une valeur de réglage. */
export const texteRepris = s => (/\s/.test(s) && s.length >= 8) || s.startsWith('/');

/** Paires [ancien, actuel] trouvées en parcourant les deux contenus aux mêmes endroits. */
export function paires(ancien, actuel, m = new Map()) {
  if (typeof ancien === 'string' && typeof actuel === 'string') {
    if (ancien !== actuel && texteRepris(ancien) && !m.has(ancien)) m.set(ancien, actuel);
  } else if (ancien && actuel && typeof ancien === 'object' && typeof actuel === 'object') {
    for (const k of Object.keys(actuel)) if (k in ancien) paires(ancien[k], actuel[k], m);
  }
  return m;
}

function generer() {
  const sortie = {};
  const ids = readdirSync(join(RACINE, 'donnees/pages')).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => f.slice(0, -5)).sort();
  for (const id of ids) {
    const f = `donnees/pages/${id}.json`;
    const actuel = JSON.parse(readFileSync(join(RACINE, f), 'utf8'));
    const m = new Map();
    for (const c of git('log', '--format=%H', '--', f).trim().split('\n').filter(Boolean)) {
      let ancien;
      try { ancien = JSON.parse(git('show', `${c}:${f}`)); } catch { continue; }
      paires(ancien, actuel, m);
    }
    /* un ancien texte devenu le texte actuel ailleurs dans la page n'est pas repris */
    const actuels = new Set(); (function tous(v) { if (typeof v === 'string') actuels.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(tous); })(actuel);
    const l = [...m].filter(([a]) => !actuels.has(a));
    if (l.length) sortie[id] = l;
  }
  return '// Fichier généré par outils/site/anciens.mjs : relancer l\'outil après un changement de texte dans donnees/pages.\n'
    + `export const ANCIENS = ${JSON.stringify(sortie, null, 1)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(CIBLE, generer());
  console.log('anciens.gen.mjs écrit');
}
