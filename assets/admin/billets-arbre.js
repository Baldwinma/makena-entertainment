// Billets rangés sous leur destination (écrans Billetterie, Codes promo et Réglages).
import { t, etendre } from './i18n.js';

etendre({ ba_autres: ['Autres billets', 'Other tickets'] });

/** Début de l'identifiant d'un billet, commun aux billets d'une même destination (pt27, dc…). */
export const cleDe = id => String(id).replace(/^site_/, '').split('_')[0];

/** Range les billets : destination de la page qui les vend, sinon celle des billets au même préfixe, sinon « Autres ». */
export function rangerBillets(tickets, rangement = {}, destinations = []) {
  const titres = new Map(destinations.map(d => [d.id, d.titre]));
  const parPrefixe = new Map();
  for (const tk of tickets) { const d = rangement[tk.id]; if (d) { const k = cleDe(tk.id); parPrefixe.set(k, parPrefixe.get(k) || d); } }
  const groupes = new Map();
  for (const tk of tickets) {
    const d = rangement[tk.id] || parPrefixe.get(cleDe(tk.id)) || '';
    if (!groupes.has(d)) groupes.set(d, { id: d, titre: d ? titres.get(d) || d : t('ba_autres'), tickets: [] });
    groupes.get(d).tickets.push(tk);
  }
  const ordre = destinations.map(d => d.id);
  return [...groupes.values()].sort((a, b) => (!a.id) - (!b.id) || (ordre.indexOf(a.id) + 1 || 99) - (ordre.indexOf(b.id) + 1 || 99));
}
