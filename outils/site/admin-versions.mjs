// Adresse versionnée de l'admin : /assets/admin-v/<empreinte>/… sert assets/admin (règle dans _redirects), gardée un an.
// Un fichier de l'admin change → l'empreinte change → toute l'admin est relue, d'un seul bloc (jamais un ancien module avec un nouveau).
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIER = fileURLToPath(new URL('../../assets/admin/', import.meta.url));

/** Empreinte de tout le dossier assets/admin (noms et contenus). */
export function versionAdmin() {
  const h = createHash('sha256');
  const fichiers = readdirSync(DOSSIER, { recursive: true, withFileTypes: true }).filter(x => x.isFile())
    .map(x => join(x.parentPath || x.path, x.name).slice(DOSSIER.length).split('\\').join('/')).sort();
  for (const f of fichiers) h.update(f + '\0').update(readFileSync(DOSSIER + f)).update('\0');
  return h.digest('hex').slice(0, 12);
}

/** Modules chargés d'office avec `entree` : lui et ses imports directs, de proche en proche (sans les import() à la demande). */
export function graphe(entree, vus = new Set()) {
  if (vus.has(entree)) return [];
  vus.add(entree);
  const s = readFileSync(DOSSIER + entree, 'utf8');
  for (const m of s.matchAll(/^import\s(?:[^'"]*?from\s)?'\.\/([^']+)'/gm)) graphe(m[1], vus);
  return [...vus];
}

/** admin/index.html avec l'adresse versionnée et l'annonce des modules du départ (chargés ensemble, pas l'un après l'autre). */
export function pageAdmin(html) {
  const depart = new Set(graphe('admin.js')), ecrans = [...new Set([...readFileSync(DOSSIER + 'admin.js', 'utf8').matchAll(/import\('\.\/([^']+)'\)/g)].map(m => m[1]))].sort();
  /* modules de chaque écran : theme.js demande ceux de l'écran ouvert dès la lecture de la page, admin.js ceux des suivants */
  const liste = `  <script type="application/json" id="mka-modules">${JSON.stringify(Object.fromEntries(ecrans.map(e => [e, graphe(e).filter(f => !depart.has(f)).sort()])))}</script>\n`;
  const base = `/assets/admin-v/${versionAdmin()}/`;
  const annonces = graphe('admin.js').filter(f => f !== 'admin.js').sort().map(f => `  <link rel="modulepreload" href="${base}${f}">\n`).join('');
  return html.replace(/ {2}<link rel="modulepreload"[^\n]*\n/g, '').replace(/ {2}<script type="application\/json" id="mka-modules">[^\n]*\n/, '')
    .replace(/\/assets\/admin(?:-v\/[0-9a-f]+)?\/(theme\.js|admin\.css|admin\.js)/g, (_, f) => base + f)
    .replace(/( {2}<script src="[^"]*\/theme\.js")/, liste + '$1').replace(/( {2}<script type="module")/, annonces + '$1');
}
