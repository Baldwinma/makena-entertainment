#!/usr/bin/env node
// Prépare ce que la fonction de rendu emporte : les contenus par défaut (donnees/pages), vérifiés.
// Usage : node outils/site/genere.mjs [--verifier]
// Écrit netlify/functions/lib/site/defauts.gen.mjs. --verifier : n'écrit rien, échoue si le fichier n'est pas à jour.
// Vérifie aussi chaque contenu avec le schéma de son modèle et l'existence des images du dépôt.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELES } from '../../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../../netlify/functions/lib/site/champs.mjs';
import { imageSure } from '../../netlify/functions/lib/site/echappe.mjs';
import { rendrePage, definirFichiers } from '../../netlify/functions/lib/site/rendu.mjs';
import { chargerCommun } from '../../netlify/functions/lib/site/contenu.mjs';
import { pageAdmin } from './admin-versions.mjs';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const CIBLE = join(RACINE, 'netlify/functions/lib/site/defauts.gen.mjs');
const CIBLE_IMAGES = join(RACINE, 'assets/admin/images-site.json');
const CIBLE_ADMIN = join(RACINE, 'admin/index.html');
const CIBLE_404 = join(RACINE, '404.html');
const CIBLE_VERSIONS = join(RACINE, 'netlify/functions/lib/site/versions.gen.mjs');
const DOSSIERS_VERSIONNES = ['socle', 'accueil', 'festival', 'site'];

/** Empreinte de chaque fichier du site (le moteur l'ajoute à son adresse) et polices à écrire dans la page. */
export function fichiersDuSite() {
  const versions = {};
  for (const d of DOSSIERS_VERSIONNES) {
    for (const x of readdirSync(join(RACINE, 'assets', d), { recursive: true, withFileTypes: true })) {
      if (!x.isFile() || /\.txt$/i.test(x.name)) continue;
      const f = join(x.parentPath || x.path, x.name);
      versions['/' + f.slice(RACINE.length).split('\\').join('/').replace(/^\//, '')] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10);
    }
  }
  const tries = Object.fromEntries(Object.entries(versions).sort(([a], [b]) => (a < b ? -1 : 1)));
  const polices = readFileSync(join(RACINE, 'assets/socle/polices.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/ ?([{};:,]) ?/g, '$1').trim();
  return { versions: tries, polices };
}
/** Images du dépôt qui ont une version de 800 px (même nom suivi de -800) : cartes et petits écrans la reçoivent. */
export function imagesReduites() {
  return readdirSync(join(RACINE, 'images'), { recursive: true }).map(x => 'images/' + String(x).split('\\').join('/'))
    .filter(x => /-800\.webp$/i.test(x)).map(x => '/' + x.replace(/-800\.webp$/i, '.webp'))
    .filter(x => existsSync(join(RACINE, x.slice(1)))).sort();
}
export function texteVersions({ versions, polices, reduites = imagesReduites() } = fichiersDuSite()) {
  return '// Fichier généré par outils/site/genere.mjs : relancer l\'outil après toute modification de assets/{socle,accueil,festival,site}.\n'
    + `export const VERSIONS = ${JSON.stringify(versions, null, 1)};\n`
    + `export const POLICES = ${JSON.stringify(polices)};\n`
    + `export const REDUITES = ${JSON.stringify(reduites)};\n`;
}

/** Images du dépôt proposées dans l'admin (images/…, WebP, JPEG, PNG), triées. */
export function imagesDuSite() {
  const l = readdirSync(join(RACINE, 'images'), { recursive: true }).map(x => 'images/' + String(x).split('\\').join('/'))
    .filter(x => /\.(webp|jpe?g|png)$/i.test(x) && imageSure(x, ''))
    /* version 800 px d'une image : servie automatiquement, l'admin choisit l'original */
    .filter(x => !(/-800\.webp$/i.test(x) && existsSync(join(RACINE, x.replace(/-800\.webp$/i, '.webp'))))).sort();
  return JSON.stringify(l, null, 0) + '\n';
}
/** Images du dépôt écrites dans le code du site (modèles, styles, scripts), hors contenus et Admin : l'écran Médias les dit utilisées. */
export function imagesDuCode() {
  const textes = ['netlify/functions', 'assets'].flatMap(d => readdirSync(join(RACINE, d), { recursive: true }).map(x => d + '/' + String(x).split('\\').join('/')))
    .filter(x => /\.(mjs|js|css)$/.test(x) && !/\.gen\.mjs$|^assets\/admin\//.test(x)).concat('admin/index.html').map(lire);
  const cites = new Set(textes.flatMap(x => x.match(/images\/[\w./-]+\.(?:webp|jpe?g|png)/gi) || []).map(x => x.replace(/-800\.webp$/i, '.webp')));
  return JSON.parse(imagesDuSite()).filter(x => cites.has(x));
}
const lire = p => readFileSync(join(RACINE, p), 'utf8');

function images(schema, v, chemin, err) {
  for (const c of schema) {
    const x = v?.[c.cle];
    if (x == null || x === '') continue;
    if (c.type === 'image' && !/^https?:/.test(x) && !existsSync(join(RACINE, x.replace(/^\//, '')))) err.push(`${chemin}${c.cle} : fichier ${x} absent`);
    if (c.type === 'groupe') images(c.champs, x, `${chemin}${c.cle}.`, err);
    if (c.type === 'liste') x.forEach((it, i) => images(c.champs, it, `${chemin}${c.cle}[${i}].`, err));
  }
}

/** Adresses servies par un fichier .html du dépôt : une page créée dans l'admin ne peut pas les prendre. */
const HORS_SITE = /^(node_modules|tests|maquettes|docs|outils|\.claude|\.superpowers|\.git|assets|netlify|donnees)\//;
export function adressesStatiques() {
  return readdirSync(RACINE, { recursive: true }).map(x => String(x).split('\\').join('/'))
    .filter(x => x.endsWith('.html') && !HORS_SITE.test(x))
    .map(x => '/' + x.replace(/\.html$/, '').replace(/(^|\/)index$/, '')).map(x => (x.length > 1 ? x.replace(/\/$/, '') : x)).sort();
}

/** 404.html : la page 404 par défaut, pour les adresses que Netlify sert sans le moteur (/assets, /admin…).
 *  Fichier figé jusqu'à la prochaine génération : rien de daté (ni prochain événement ni suggestions), il ne peut pas se périmer. */
export async function page404() {
  const f = fichiersDuSite(); definirFichiers(f.versions, f.polices);
  const page = JSON.parse(lire('donnees/pages/index.json')).find(p => p.id === '404');
  /* commun lu comme le moteur (menu « Destinations » rempli depuis les pages du dépôt) */
  const fichier = k => (k === 'site:index' ? 'donnees/pages/index.json' : (k.match(/^site:page:en:([\w-]+)$/) || [])[1] && `donnees/pages/${k.slice(13)}.json`);
  const commun = await chargerCommun(async k => { const f = fichier(k); return f && existsSync(join(RACINE, f)) ? lire(f) : null; }, 'en', { maintenant: new Date('2000-01-01') });
  return rendrePage(page, { ...JSON.parse(lire('donnees/pages/404.json')), cible: null }, { commun: { ...commun, sortie: { ...commun.sortie, actif: false } } });
}

export function construire() {
  const index = JSON.parse(lire('donnees/pages/index.json'));
  const defauts = {}, err = [];
  const vus = new Set();
  for (const p of index) {
    if (vus.has(p.chemin)) err.push(`index : chemin ${p.chemin} en double`);
    vus.add(p.chemin);
    const m = MODELES[p.modele];
    if (!m) { err.push(`${p.id} : modèle « ${p.modele} » inconnu`); continue; }
    const c = JSON.parse(lire(`donnees/pages/${p.id}.json`));
    for (const x of valider(m.schema, c).erreurs) err.push(`${p.id} : ${x.champ} : ${x.message.fr}`);
    images(m.schema, c, '', err);
    defauts[p.id] = c;
  }
  const commun = JSON.parse(lire('donnees/pages/commun.json'));
  for (const x of valider(MODELES.commun.schema, commun).erreurs) err.push(`commun : ${x.champ} : ${x.message.fr}`);
  images(MODELES.commun.schema, commun, '', err);
  defauts.commun = commun;
  const texte = '// Fichier généré par outils/site/genere.mjs : modifier donnees/pages, puis relancer l\'outil.\n'
    + `export const INDEX = ${JSON.stringify(index, null, 1)};\n`
    + `export const DEFAUTS = ${JSON.stringify(defauts)};\n`
    + `export const IMAGES_CODE = ${JSON.stringify(imagesDuCode())};\n`
    + `export const STATIQUES = ${JSON.stringify(adressesStatiques())};\n`;
  return { texte, err };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { texte, err } = construire();
  if (err.length) { for (const x of err) console.error(x); process.exit(1); }
  const actuel = existsSync(CIBLE) ? readFileSync(CIBLE, 'utf8') : null;
  const images = imagesDuSite();
  const imagesActuelles = existsSync(CIBLE_IMAGES) ? readFileSync(CIBLE_IMAGES, 'utf8') : null;
  const p404 = await page404(), p404Actuelle = existsSync(CIBLE_404) ? readFileSync(CIBLE_404, 'utf8') : null;
  const versions = texteVersions(), versionsActuelles = existsSync(CIBLE_VERSIONS) ? readFileSync(CIBLE_VERSIONS, 'utf8') : null;
  if (process.argv.includes('--verifier')) {
    const admin = readFileSync(CIBLE_ADMIN, 'utf8');
    if (admin !== pageAdmin(admin) || actuel !== texte || imagesActuelles !== images || p404Actuelle !== p404 || versionsActuelles !== versions) { console.error('fichiers générés pas à jour : lancer node outils/site/genere.mjs'); process.exit(1); }
  } else {
    if (actuel !== texte) writeFileSync(CIBLE, texte);
    if (imagesActuelles !== images) writeFileSync(CIBLE_IMAGES, images);
    if (p404Actuelle !== p404) writeFileSync(CIBLE_404, p404);
    if (versionsActuelles !== versions) writeFileSync(CIBLE_VERSIONS, versions);
    /* en dernier : l'empreinte couvre images-site.json, écrit juste au-dessus */
    const admin = readFileSync(CIBLE_ADMIN, 'utf8'), adminNeuf = pageAdmin(admin);
    if (admin !== adminNeuf) writeFileSync(CIBLE_ADMIN, adminNeuf);
  }
  console.log('ok');
}
