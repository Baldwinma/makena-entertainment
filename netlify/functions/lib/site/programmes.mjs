// Programmes des destinations tels que les pages les montrent (soirées reprises de leur page comprises),
// pour les fonctions de vente : ce qu'une page propose, le paiement, les pass, les dates limites et les codes promo le connaissent aussi.
import { programmeAuto } from './programme-auto.mjs';
import { DEFAUTS } from './defauts.gen.mjs';

/**
 * index : entrées de site:index ; contenus : identifiant → contenu enregistré (absent : page du dépôt, jamais republiée).
 * Rend, pour chaque destination de l'index : { id, contenu (programme complété), brut (programme enregistré), ajoutes (billets venus des seules pages soirée), depot }.
 */
export function programmes(index, contenus) {
  const lire = p => contenus.get(p.id) || DEFAUTS[p.id] || null;
  const soirees = Object.fromEntries(index.filter(p => p.modele === 'evenement' && p.statut === 'publie')
    .map(p => [p.id, lire(p), p]).filter(([, c]) => c && typeof c === 'object')
    .map(([id, c, p]) => [id, { ...c, _id: id, _chemin: p.chemin, _anciens: p.anciens }]));
  return index.filter(p => p.modele === 'festival' && p.statut !== 'archive').map(p => {
    const c = lire(p), brut = Array.isArray(c?.evenements) ? c.evenements.filter(Boolean) : null;
    if (!brut) return null;
    const evenements = programmeAuto({ ...c, evenements: brut }, [p.chemin, ...(p.anciens || [])], soirees);
    const connus = new Set(brut.flatMap(ev => [ev.billet_id, ...(Array.isArray(ev.autres_billets) ? ev.autres_billets.map(b => b && b.billet_id) : [])]));
    return { id: p.id, contenu: { ...c, evenements }, brut, depot: !contenus.get(p.id), publie: p.statut === 'publie',
      ajoutes: new Set(evenements.map(ev => ev.billet_id).filter(b => typeof b === 'string' && b && !connus.has(b))) };
  }).filter(Boolean);
}
