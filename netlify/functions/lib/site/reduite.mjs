// Version de 800 px d'une image du dépôt quand elle existe (fichier voisin « -800.webp ») : cartes, galeries, petits écrans.
import { REDUITES } from './versions.gen.mjs';

const AVEC_REDUITE = new Set(REDUITES);
/** Adresse sûre (celle d'imageSure) → adresse de la version 800 px, ou l'adresse d'origine. */
export const reduite = src => (src && AVEC_REDUITE.has(src) ? src.replace(/\.webp$/i, '-800.webp') : src);
