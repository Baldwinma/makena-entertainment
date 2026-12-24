// Sécurité du rendu : tout texte venant de l'admin passe par echappe(), tout lien par lienSur(), toute image par imageSure(), toute vidéo par videoSure().
import { reduite } from './reduite.mjs';

const TABLE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const echappe = v => String(v ?? '').replace(/[&<>"']/g, c => TABLE[c]);

/** Lien sûr ou null : https://, http://, mailto:, tel:, chemin interne « /… » (pas « //… ») ou ancre « #… ». */
export function lienSur(u) {
  const s = String(u ?? '').trim();
  if (!s || /[\s<>"'`\\]/.test(s)) return null;
  if (/^\/(?!\/)/.test(s) || /^#[\w-]*$/.test(s)) return s;
  if (/^(https?:\/\/[^/\s]+|mailto:[^\s]+|tel:\+?[\d\s().-]+)/i.test(s) && /^(https?|mailto|tel):/i.test(s)) return s;
  return null;
}

/** Image sûre ou null : fichier du site (images/, assets/) ou espace public « site » du stockage Supabase. */
/** Adresse absolue d'une image : une adresse complète (Supabase) reste telle quelle, un chemin local reçoit le domaine. */
export const absolue = (base, u) => (/^https?:\/\//.test(u || '') ? u : base + (u || ''));

export function imageSure(u, supabaseUrl = process.env.SUPABASE_URL) {
  const s = String(u ?? '').trim();
  if (!s || /[\s<>"'`\\()]/.test(s) || s.includes('..')) return null; /* ni guillemets ni parenthèses : sûr dans url() */
  const local = s.replace(/^\//, '');
  if (/^(images|assets)\/[\w\-./]+\.(webp|jpe?g|png|svg|gif|avif)$/i.test(local)) return '/' + local;
  if (supabaseUrl && s.startsWith(supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/public/site/') && !/[%?#]/.test(s) && !VIDEO_EXT.test(s)) return s;
  return null;
}

const VIDEO_EXT = /\.(mp4|webm)$/i;
/** Vidéo sûre ou null : MP4/WebM du dépôt (images/, assets/) ou de l'espace public « site » de Supabase. */
export function videoSure(u, supabaseUrl = process.env.SUPABASE_URL) {
  const s = String(u ?? '').trim();
  if (!s || /[\s<>"'`\\()]/.test(s) || s.includes('..') || !VIDEO_EXT.test(s)) return null;
  const local = s.replace(/^\//, '');
  if (/^(images|assets)\/[\w\-./]+$/i.test(local)) return '/' + local;
  if (supabaseUrl && s.startsWith(supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/public/site/') && !/[%?#]/.test(s)) return s;
  return null;
}

/** Vidéo courte et muette d'une galerie : jouée par socle.js seulement à l'écran, jamais en mouvement réduit ; la photo sert d'affiche. */
export function videoMuette(src, affiche, alt, classe = 'mk-vd', differe = false) {
  const v = videoSure(src);
  /* différé : l'affiche attend data-poster → poster (posé en approchant par le script de la page), sinon elle se télécharge à l'ouverture */
  return v ? `<video class="${classe}" data-muet src="${echappe(v)}"${affiche ? ` ${differe ? 'data-poster' : 'poster'}="${echappe(reduite(affiche))}"` : ''} muted loop playsinline preload="none" disablepictureinpicture tabindex="-1" aria-label="${echappe(alt)}"></video>` : '';
}
