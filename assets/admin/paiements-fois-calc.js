// Ventes › Clients › Plusieurs fois : calculs sans DOM (ordre, filtres, totaux par devise).
export const ETATS = ['refuse', 'cours', 'solde', 'echoue', 'annule'];

/** Cartes refusées d'abord, puis la prochaine date la plus proche ; les plans finis ensuite, du plus récent au plus ancien. */
export function ranger(plans) {
  const rg = p => Math.min(2, Math.max(0, ETATS.indexOf(p.etat)));
  const ouvert = p => rg(p) < 2;
  return [...plans].sort((a, b) => rg(a) - rg(b) || (ouvert(a) ? String(a.prochaine?.date || '9').localeCompare(String(b.prochaine?.date || '9')) : String(b.cree).localeCompare(String(a.cree))));
}

const simple = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** etat : « tous » ou un état ; billet : nom exact ou vide ; q : nom, e-mail ou billet. */
export function filtrer(plans, { etat = 'tous', billet = '', q = '' } = {}) {
  const mot = simple(q).trim();
  return plans.filter(p => (etat === 'tous' || p.etat === etat) && (!billet || p.billet === billet) && (!mot || simple([p.nom, p.email, p.billet].join(' ')).includes(mot)));
}

/** Somme d'un champ par devise, en centimes : { eur: 1200 }. */
export function totaux(plans, champ) {
  const s = {};
  for (const p of plans) { const d = String(p.devise || 'eur').toLowerCase(); s[d] = (s[d] || 0) + (Number(p[champ]) || 0); }
  return s;
}
