// Version de 800 px d'une image du dépôt quand elle existe (fichier voisin « -800.webp ») : cartes, galeries, petits écrans.
import { REDUITES } from './versions.gen.mjs';

const AVEC_REDUITE = new Set(REDUITES);
/** Photo chargée dans l'admin (Supabase) servie à une largeur donnée par le service d'images de Netlify. */
export const largeur = (src, w) => `/.netlify/images?url=${encodeURIComponent(src)}&w=${w}`;
/** Adresse sûre (celle d'imageSure) → adresse de la version 800 px : fichier voisin du dépôt, ou service d'images pour une photo de l'admin. */
export const reduite = src => (src && AVEC_REDUITE.has(src) ? src.replace(/\.webp$/i, '-800.webp') : src && /^https:\/\//.test(src) && !/\.(svg|gif)$/i.test(src) ? largeur(src, 800) : src);
