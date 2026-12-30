// Programme d'une destination rempli par ses pages soirée (une seule saisie) : une page soirée dont le lien
// « Destination parente » mène à la destination, datée dans son édition, remplace ou complète la ligne du programme.
import { normaliser } from './contenu.mjs';

const SITE = /^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i;
const chemin = l => (typeof l === 'string' && l.trim() ? normaliser(l.trim().replace(SITE, '')) : '');
const plein = v => v != null && v !== '' && !(Array.isArray(v) && !v.length);

/** Ligne de programme tirée d'une page soirée (champs vides ignorés : la ligne garde les siens). */
function depuisPage(p) {
  const l = { nom: p.nom, date: p.date, debut: p.debut, fin: p.fin, type: p.type, lieu: p.lieu, adresse: p.adresse, lieu_ref: p.lieu_ref,
    lineup: p.lineup, description: p.accroche, tenue: p.tenue, photo: p.photo, page: p._chemin, billets: p.billets,
    billet_id: p.billet_id, billet_nom: p.billet_nom, billet_note: p.billet_texte,
    landing: p.landing === true }; /* page ouverte en landing : le nom y mène dans The Programme */
  /* phrase d'urgence : la date de fin va avec sa phrase, jamais avec celle d'une ancienne ligne */
  return { ...Object.fromEntries(Object.entries(l).filter(([, v]) => plein(v))), ...(plein(p.fomo) ? { fomo: p.fomo, fomo_fin: p.fomo_fin || '' } : {}) };
}

/**
 * festival : contenu de la destination ; chemins : ses adresses (actuelle et anciennes) ;
 * pages : pages soirée publiées (identifiant → contenu avec _id et _chemin). Rend le programme trié par date et heure.
 */
export function programmeAuto(festival, chemins, pages) {
  const miens = new Set(chemins.map(chemin).filter(Boolean));
  const du = festival.debut, au = festival.fin || festival.debut;
  const dansEdition = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && (!du || (d >= du && d <= au));
  const liees = Object.values(pages || {}).filter(p => p && miens.has(chemin(p.festival?.lien)) && dansEdition(p.date));
  if (!liees.length) return festival.evenements || [];
  const lignes = (festival.evenements || []).map(x => ({ ...x }));
  const ids = new Set(lignes.map(x => x.id));
  for (const p of liees) {
    const siennes = new Set([p._chemin, ...(p._anciens || []).map(chemin)].filter(Boolean)); /* adresse actuelle et anciennes */
    const i = lignes.findIndex(x => (x.page && siennes.has(chemin(x.page))) || (p.billet_id && x.billet_id === p.billet_id));
    if (i >= 0) { lignes[i] = { ...lignes[i], ...depuisPage(p) }; continue; }
    let id = String(p._chemin || p._id).split('/').pop() || p._id;
    while (ids.has(id)) id += '-2';
    ids.add(id);
    lignes.push({ id, ...depuisPage(p) });
  }
  return lignes.sort((a, b) => `${a.date || ''}${a.debut || ''}`.localeCompare(`${b.date || ''}${b.debut || ''}`));
}
