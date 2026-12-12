// Répertoire (Commun → lieux, artistes) : un event qui y renvoie reprend le nom et l'adresse du lieu, et ses artistes.
// Un identifiant inconnu (lieu ou artiste supprimé) est ignoré : le site affiche alors « TBA ».
export function resoudre(ev, rep = {}) {
  const lieu = ev.lieu_ref && (rep.lieux || []).find(x => x.id === ev.lieu_ref);
  const artistes = (ev.lineup || []).map(x => (rep.artistes || []).find(a => a.id === x.artiste)).filter(Boolean);
  return { ...ev, ...(lieu ? { lieu: lieu.nom, adresse: lieu.adresse || '' } : {}), _artistes: artistes };
}
