// Centre des photos choisi dans l'admin : champ voisin « <cle>_centre » = "x y" (pourcentages entiers 0–100).
// Une seule feuille de style par page place chaque photo là où elle est affichée (fond ou <img>), sans toucher aux modèles.
import { reduite, largeur } from './reduite.mjs';

const CENTRE = /^(\d{1,3}) (\d{1,3})$/;
const PROFONDEUR_MAX = 12;

/** Position CSS « x% y% » d'un centre valide, sinon null. */
export function position(v) {
  const m = typeof v === 'string' && v.match(CENTRE);
  if (!m) return null;
  const [x, y] = [Number(m[1]), Number(m[2])];
  return x <= 100 && y <= 100 ? `${x}% ${y}%` : null;
}

/** Adresse de photo → position, relevée dans tout le contenu (groupes et listes compris). */
export function centres(...contenus) {
  const r = new Map();
  const visiter = (o, n) => {
    if (!o || typeof o !== 'object' || n > PROFONDEUR_MAX) return;
    if (Array.isArray(o)) { for (const x of o) visiter(x, n + 1); return; }
    for (const [k, v] of Object.entries(o)) {
      if (k.endsWith('_centre')) {
        const url = o[k.slice(0, -'_centre'.length)], p = position(v);
        if (typeof url === 'string' && url && p) r.set(url, p);
      } else if (v && typeof v === 'object') visiter(v, n + 1);
    }
  };
  for (const c of contenus) visiter(c, 0);
  return r;
}

/* chaîne CSS entre guillemets : guillemet, barre oblique, chevrons et fins de ligne échappés */
const chaine = s => '"' + String(s).replace(/["\\<>\n\r]/g, c => `\\${c.charCodeAt(0).toString(16)} `) + '"';

/** Feuille de style des centres ; « html » sert à retrouver la photo du haut de l'accueil posée en variable. */
export function styleCentres(carte, html = '') {
  const regles = [];
  for (const [url, p] of carte) {
    const urls = [...new Set([url, reduite(url)])].map(chaine);
    /* photo de l'admin en fond : reconnue à toutes les largeurs (800, 1200, 1600) */
    const fonds = /^https:\/\//.test(url) ? [chaine(url), chaine(largeur(url, ''))] : urls;
    regles.push(`${fonds.flatMap(u => [`[style*=${u}]`, `[data-bg*=${u}]`, `[data-bgi*=${u}]`]).join(',')}{background-position:${p} !important;--pos:${p}}`);
    regles.push(`${urls.flatMap(u => [`img[src=${u}]`, `img[data-src=${u}]`]).join(',')}{object-position:${p} !important}`);
  }
  /* photo du haut de l'accueil : variable --p-hero, une par format d'écran */
  for (const m of html.matchAll(/(@media \(([^)]*)\)\{)?\.ac\{--p-hero:url\(([^)]+)\)\}/g)) {
    const p = carte.get(m[3].startsWith('/.netlify/images?') ? new URLSearchParams(m[3].split('?')[1]).get('url') : m[3]);
    if (!p) continue;
    const r = `.ac [style*="var(--p-hero)"]{background-position:${p} !important}`;
    regles.push(m[2] ? `@media (${m[2]}){${r}}` : r);
  }
  return regles.join('\n');
}
