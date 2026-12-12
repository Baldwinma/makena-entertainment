// Médiathèque unique (Commun → Médiathèque) : chaque photo ou vidéo y est décrite une fois, avec des étiquettes.
// Une galerie de page (accueil, festival, trip) qui porte une étiquette reçoit, après ses propres photos,
// celles de la médiathèque qui ont cette étiquette. Le contenu d'origine n'est jamais modifié.
const norme = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const etiquettes = m => String(m.etiquettes || '').split(',').map(norme).filter(Boolean);

export function etendreGaleries(contenu, mediatheque = []) {
  const cible = norme(contenu && contenu.galerie_etiquette);
  if (!cible || !Array.isArray(contenu.galerie)) return contenu;
  /* un média = sa photo et sa vidéo : deux clips peuvent partager la même vignette, un doublon n'entre qu'une fois */
  const cle = m => m.photo + '|' + (m.video || '');
  const deja = new Set(contenu.galerie.map(cle));
  const neuf = m => { if (deja.has(cle(m))) return false; deja.add(cle(m)); return true; };
  const ajout = (mediatheque || []).filter(m => m.photo && etiquettes(m).includes(cible) && neuf(m))
    .map(m => ({ photo: m.photo, alt: m.alt || '', video: m.video || '' }));
  return ajout.length ? { ...contenu, galerie: [...contenu.galerie, ...ajout] } : contenu;
}
