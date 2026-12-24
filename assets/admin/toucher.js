// Toucher un texte ou une photo dans l'aperçu : retrouver le champ qui le porte, l'ouvrir et le montrer.
// Sert à l'éditeur de page (contenu de la page) et à Réglages › Textes (mots de l'interface).
import { immobile } from './pages-pieces.js';

const net = s => String(s || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_#]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const LONGUEUR_MIN = 4; /* en dessous, un mot contenu dans un autre ne veut rien dire */
const PART_MIN = .5; /* le champ doit couvrir au moins la moitié du texte touché */

/** Valeur d'un champ → motif : {city}, {n}… acceptent n'importe quel mot (le site les remplace à l'affichage). */
function motif(valeur) {
  const morceaux = net(valeur).split(/\{[a-z]+\}/);
  return { fixe: morceaux.join('').trim().length, source: morceaux.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.{1,80}?)') };
}

/** Une image touchée (adresses src et srcset) contient-elle cette adresse de champ ? */
const memeImage = (adresses, valeur) => { const v = String(valeur || '').trim().replace(/^\//, ''); return v.length > 4 && adresses.some(a => a.includes(v)); };

/**
 * champs : [{ input, valeur }] ; touche : { textes (du plus précis au plus large), images }.
 * Rend les champs trouvés : tous ceux qui portent exactement ce texte, sinon le plus proche, sinon l'image.
 */
export function champsTouches(champs, { textes = [], images = [], photo = false }) {
  const adresses = images.map(a => { try { return decodeURIComponent(a); } catch { return a; } });
  const parImage = () => champs.filter(c => /\.(webp|jpe?g|png|avif|gif|svg|mp4|webm)(\?|$)/i.test(c.valeur) && memeImage(adresses, c.valeur));
  if (photo) { const l = parImage(); if (l.length) return l; }
  const ecrits = champs.filter(c => net(c.valeur)).flatMap(c => String(c.valeur).split('\n').filter(x => net(x)).map(x => ({ ...c, ...motif(x) })));
  const touches = textes.map(net).filter(Boolean);
  for (const x of touches) {
    const l = ecrits.filter(c => c.fixe > 0 && new RegExp(`^${c.source}$`).test(x));
    if (l.length) return [...new Set(l.sort((a, b) => b.fixe - a.fixe).filter(c => c.fixe === l[0].fixe).map(c => c.input))].map(input => champs.find(c => c.input === input));
  }
  for (const x of touches.slice(0, 2)) {
    const l = ecrits.filter(c => (c.fixe >= LONGUEUR_MIN && c.fixe >= x.length * PART_MIN && new RegExp(c.source).test(x)) || (x.length >= LONGUEUR_MIN && net(c.valeur).includes(x)))
      .sort((a, b) => Math.abs(a.fixe - x.length) - Math.abs(b.fixe - x.length));
    if (l.length) return [champs.find(c => c.input === l[0].input)];
  }
  return parImage();
}

/** Champ amené au milieu de l'écran, et repéré un instant. */
export function montrerChamp(input) {
  const boite = input.closest('.mka-champ') || input;
  boite.scrollIntoView({ block: 'center', behavior: 'auto' });
  if (!immobile()) boite.animate?.([{ backgroundColor: 'color-mix(in srgb,var(--vz-tq) 34%,transparent)' }, { backgroundColor: 'transparent' }], { duration: 1100, easing: 'ease-out' });
}
