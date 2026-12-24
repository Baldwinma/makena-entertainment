// Version de 800 px d'une image du dépôt quand elle existe (fichier voisin « -800.webp ») : cartes, galeries, petits écrans.
import { REDUITES } from './versions.gen.mjs';

const AVEC_REDUITE = new Set(REDUITES);
/** Photo chargée dans l'admin (Supabase) servie à une largeur donnée par le service d'images de Netlify. */
export const largeur = (src, w) => `/.netlify/images?url=${encodeURIComponent(src)}&w=${w}`;
/** Adresse sûre (celle d'imageSure) → adresse de la version 800 px : fichier voisin du dépôt, ou service d'images pour une photo de l'admin. */
export const reduite = src => (src && AVEC_REDUITE.has(src) ? src.replace(/\.webp$/i, '-800.webp') : src && /^https:\/\//.test(src) && !/\.(svg|gif)$/i.test(src) ? largeur(src, 800) : src);

/* photo de l'admin : jamais le fichier d'origine en fond de page (il peut peser plusieurs Mo) */
const deLAdmin = src => /^https:\/\//.test(src || '') && !/\.(svg|gif)$/i.test(src);
const ORDINATEUR = 1600, TELEPHONE = 1200;
/** Grande photo de fond, pour l'ordinateur : 1600 px. */
export const grande = src => (deLAdmin(src) ? largeur(src, ORDINATEUR) : src);
/** La même pour le téléphone : 1200 px (écran le plus net), ou le fichier -800 du dépôt. */
export const moyenne = src => (deLAdmin(src) ? largeur(src, TELEPHONE) : reduite(src));

const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
/** Photo de fond du haut d'une page (adresse déjà sûre) : préchargée une seule fois, à la taille de l'écran ; `selecteur` la porte. */
export function prechargerFond(src, selecteur = '.fs-ph') {
  const g = grande(src), p = moyenne(src);
  if (p === g) return `<link rel="preload" as="image" href="${attr(g)}" fetchpriority="high">`;
  return `<link rel="preload" as="image" href="${attr(p)}" media="(max-width: 800px)" fetchpriority="high">\n<link rel="preload" as="image" href="${attr(g)}" media="(min-width: 801px)" fetchpriority="high">\n<style>@media (max-width: 800px){${selecteur}{background-image:url(${p})!important}}</style>`;
}
