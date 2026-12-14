// Carte « prochain événement » (inscription, contact, ambassadeur, page introuvable, guides) : quand une destination
// est choisie, son titre, ses dates, son accroche, sa photo et son adresse viennent de sa page (une seule saisie).
// Le lieu, le bouton et la description de la photo saisis restent ; vides, ils prennent la ville et le titre.

const plein = v => v != null && v !== '';

/** Cible complétée par la page destination `dest` (contenu avec _chemin), ou la cible saisie telle quelle. */
export function cibleAuto(cible, dest) {
  if (!cible || !dest || !dest._chemin || !/^\d{4}-\d{2}-\d{2}$/.test(dest.debut || '')) return cible;
  return {
    ...cible,
    titre: dest.titre || dest.ville || cible.titre, debut: dest.debut, fin: dest.fin || '', lien: dest._chemin,
    ...(plein(dest.accroche) ? { texte: dest.accroche } : {}),
    ...(plein(dest.photo_haut) ? { photo: dest.photo_haut } : {}),
    lieu: plein(cible.lieu) ? cible.lieu : dest.ville || '',
    photo_alt: plein(cible.photo_alt) ? cible.photo_alt : dest.titre || dest.ville || '',
  };
}

/** Suggestion de la fenêtre de sortie tirée d'une destination. */
export const suggestionDe = (dest, info) => ({ texte: dest.ville || dest.titre, info, href: dest._chemin, image: dest.photo_haut || '' });
