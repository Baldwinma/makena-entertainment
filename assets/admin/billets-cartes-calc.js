// Billets et prix : calculs purs des cartes (fin de vente, archives, release en cours). Testable sous node.

const MOIS = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, aou: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const deux = n => String(n).padStart(2, '0');

/** Dernier jour d'une date du catalogue (« June 5, 2027 », « June 30 - July 7, 2026 », ISO) en AAAA-MM-JJ ; '' si illisible. */
export function finDe(date) {
  const s = String(date || '');
  const iso = [...s.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)].pop();
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const an = [...s.matchAll(/\b(20\d\d)\b/g)].pop()?.[1];
  const jours = [...s.normalize('NFD').replace(/[̀-ͯ]/g, '').matchAll(/\b([A-Za-z]{3,})\.?\s+(\d{1,2})\b/g)]
    .map(m => ({ mois: MOIS[m[1].slice(0, m[1].toLowerCase().startsWith('juil') ? 4 : 3).toLowerCase()], jour: Number(m[2]) }))
    .filter(x => x.mois);
  const d = jours.pop();
  if (!an || !d) return '';
  return `${an}-${deux(d.mois)}-${deux(d.jour)}`;
}

/** Soirée passée : son dernier jour est avant aujourd'hui (AAAA-MM-JJ). */
export const estArchive = (ticket, auj) => { const f = finDe(ticket?.date); return !!f && f < auj; };

/**
 * État d'une carte : statut (vente | epuise | archive), release en cours (rang sur total), prix et part vendue (%, null si inconnue).
 * Les ventes viennent d'admin-ticket-config (vendues, active, epuisee par release) ; sans elles, la 1re release non épuisée.
 */
export function etatBillet(ticket, auj) {
  const tiers = ticket.tiers || [];
  const i = Math.max(0, tiers.findIndex(x => x.active) >= 0 ? tiers.findIndex(x => x.active) : tiers.findIndex(x => !x.epuisee));
  const release = tiers[i] || null;
  const toutesEpuisees = tiers.length > 0 && tiers.every(x => x.epuisee);
  const statut = estArchive(ticket, auj) ? 'archive' : (ticket.enVente === false || toutesEpuisees) && !tiers.some(x => x.active) ? 'epuise' : 'vente';
  const cap = release?.effectiveCapacity;
  const pct = release && Number.isFinite(release.vendues) && Number.isInteger(cap) && cap > 0 ? Math.min(100, Math.round(release.vendues / cap * 100)) : null;
  return { statut, release, rang: release ? i + 1 : 0, total: tiers.length, prix: release ? release.effectivePrice : null, pct };
}
