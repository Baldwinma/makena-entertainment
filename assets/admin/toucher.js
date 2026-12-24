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

/** Contenu d'une page → champs cherchables, sans dessiner son formulaire. */
const champsDe = o => (typeof o === 'string' ? [{ input: Symbol('champ'), valeur: o }] : o && typeof o === 'object' ? Object.values(o).flatMap(champsDe) : []);

/** Pages d'où peut venir un texte vu sur la page `id` : elle-même, la partie commune, puis sa destination, ses soirées, et pour l'accueil ce qu'il annonce. */
function voisines(pages, id) {
  const ici = pages.find(p => p.id === id), enLigne = p => p.id !== id && p.id !== 'commun' && p.statut === 'publie';
  return [[id], ['commun'], pages.filter(p => enLigne(p) && (p.parent === id || p.id === ici?.parent || (ici?.chemin === '/' && /^(festival|voyage)$/.test(p.modele)))).map(p => p.id)];
}

/** Où se change un texte absent du formulaire ouvert ? Rend { id, titre } d'une page, { textes: true }, ou null. */
export async function trouverAilleurs({ api, pages, id, touche, sauf = [], textes = false }) {
  const porte = async x => { try { const d = await api('?action=page&id=' + encodeURIComponent(x)); return champsTouches(champsDe(d.contenu), touche).length > 0; } catch { return false; /* page illisible : on cherche dans les autres */ } };
  for (const groupe of voisines(pages, id)) {
    const l = groupe.filter(x => !sauf.includes(x)), oui = await Promise.all(l.map(porte)), i = oui.indexOf(true);
    if (i >= 0) return pages.find(p => p.id === l[i]) || { id: l[i] };
  }
  if (!textes) return null;
  try {
    const d = await api('?action=reglage&nom=textes');
    const champs = d.schema.flatMap(g => g.champs.map(c => ({ input: Symbol('champ'), valeur: d.contenu?.[g.cle]?.[c.cle] || c.libelle?.en || '' })));
    return champsTouches(champs, { textes: touche.textes }).length ? { textes: true } : null;
  } catch { return null; /* compte sans accès aux Réglages */ }
}

/* le texte touché voyage avec le changement d'écran : l'écran d'arrivée ouvre son champ */
const DELAI = 20_000;
let attente = null;
export function allerAuTexte(hash, touche, page = null) { attente = { hash, touche, page, le: Date.now() }; location.hash = hash; }
/** Texte à ouvrir en arrivant sur cet écran (une seule fois), ou null. */
export function texteAttendu() { const a = attente; attente = null; return a && a.hash === location.hash && Date.now() - a.le < DELAI ? a : null; }
