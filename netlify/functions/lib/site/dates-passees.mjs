// Une fois la date passée, une page se ferme toute seule : personne n'a à changer son statut dans l'admin.
// Le lendemain du dernier jour reste ouvert (la dernière soirée finit dans la nuit, et les dates sont lues en UTC).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const aujourdhui = () => new Date().toISOString().slice(0, 10);
const veille = auj => new Date(Date.parse(auj) - 864e5).toISOString().slice(0, 10);

/** Dernier jour d'une page ou d'une carte, ou '' (date absente ou illisible). */
export const dernierJour = d => [d?.fin, d?.debut, d?.date].find(x => DATE.test(x || '')) || '';
/** La page est finie : son dernier jour date d'avant-hier au plus tard. */
export const estFinie = (d, auj = aujourdhui()) => { const f = dernierJour(d); return !!f && f < veille(auj); };

/** Destination, voyage ou page de soirée finis : statut « passe ». */
export function statutDuJour(modele, d, auj = aujourdhui()) {
  const suivi = modele === 'festival' || modele === 'voyage' || modele === 'evenement';
  return suivi && d.statut !== 'passe' && estFinie(d, auj) ? { ...d, statut: 'passe' } : d;
}

/** Destination voulue si elle n'est pas finie, sinon la prochaine publiée, sinon null. */
export function destinationAVenir(voulue, destinations, auj = aujourdhui()) {
  if (voulue && voulue.statut !== 'passe' && !estFinie(voulue, auj)) return voulue;
  return Object.values(destinations || {}).filter(d => d && DATE.test(d.debut || '') && d.statut !== 'passe' && dernierJour(d) >= auj)
    .sort((a, b) => a.debut.localeCompare(b.debut))[0] || null;
}
