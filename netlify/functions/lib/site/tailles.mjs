// Tailles d'images adaptées à l'écran : le service d'images de Netlify (/.netlify/images) sert la photo
// à la largeur demandée (et en AVIF/WebP selon le navigateur) ; le navigateur choisit selon « sizes ».
export const LARGEURS = [480, 800, 1200, 1600];

/** Attributs « srcset » et « sizes » (avec l'espace de tête) pour une adresse déjà sûre (sortie d'imageSure), ou ''. */
export function tailles(src, sizes) {
  const s = String(src ?? '');
  if (!/^(\/(images|assets)\/|https:\/\/)/.test(s) || /[\s<>"'`]/.test(s) || /\.(svg|gif)$/i.test(s)) return '';
  const u = encodeURIComponent(s);
  const jeu = LARGEURS.map(w => `/.netlify/images?url=${u}&amp;w=${w} ${w}w`).join(', ');
  return ` srcset="${jeu}" sizes="${String(sizes).replace(/[<>"&]/g, '')}"`;
}
