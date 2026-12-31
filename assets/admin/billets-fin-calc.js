// Billetterie : dates limites des releases, calculs purs. contenu : { communs: [{ destination, release, actif, date, billets, paliers }],
// propres: [{ billet, palier, mode: date|aucune, date }] } (réglage fin_releases, mêmes règles que lib/fin-releases.js).
const net = s => String(s ?? '').trim().toLowerCase();

/** Date commune d'une release : par son nom, sinon par ses paliers notés (« billet--palier ») si elle a été renommée depuis. */
export function communeDe(c, dest, release, paliers = []) {
  const ici = c.communs.filter(x => x.destination === dest);
  return ici.find(x => net(x.release) === net(release)) || ici.find(x => paliers.some(p => x.paliers?.includes(p))) || null;
}
const cle = (billet, palier) => `${billet}--${palier}`;
/** Réglage d'une phase : { mode: commun|date|aucune, date }. */
export function reglageDe(c, billet, palier) {
  const p = c.propres.find(x => x.billet === billet && x.palier === palier);
  return p ? { mode: p.mode, date: p.mode === 'date' ? p.date : null } : { mode: 'commun', date: null };
}
export const dateCommune = (c, dest, billet, phase) => { const x = communeDe(c, dest, phase.nom, [cle(billet, phase.id)]); return x?.actif ? x.date : null; };
/** Dernier jour d'une phase, ou null. */
export function finDe(c, dest, billet, phase) {
  const r = reglageDe(c, billet, phase.id);
  return r.mode === 'commun' ? dateCommune(c, dest, billet, phase) : r.date;
}
/** Releases d'une destination qui peuvent finir (une autre les suit), dans l'ordre de vente : [{ nom, n, paliers }]. */
export function releasesDe(billets) {
  const m = new Map();
  for (const b of billets) b.phases.slice(0, -1).forEach((p, rang) => {
    const x = m.get(net(p.nom)) || { nom: p.nom, n: 0, rang, paliers: [] }; x.n++; x.paliers.push(cle(b.id, p.id)); x.rang = Math.min(x.rang, rang); m.set(net(p.nom), x);
  });
  return [...m.values()].sort((a, b) => a.rang - b.rang).map(({ nom, n, paliers }) => ({ nom, n, paliers }));
}
/** Billets de la liste qui ont leur propre réglage. */
export const aPart = (c, billets) => billets.filter(b => c.propres.some(p => p.billet === b.id && b.phases.some(x => x.id === p.palier)));
/** Dates communes d'une destination remplacées ; `tous` : les réglages propres de ses billets disparaissent. */
export function avecCommuns(c, dest, billets, lignes, tous = false) {
  const ids = billets.map(b => b.id);
  return { communs: [...c.communs.filter(x => x.destination !== dest), ...lignes.filter(l => l.actif || l.date).map(l => ({ destination: dest, release: l.release, actif: l.actif, date: l.date || null, billets: ids, paliers: l.paliers }))],
    propres: tous ? c.propres.filter(p => !ids.includes(p.billet)) : c.propres };
}
/** Réglages propres d'un billet mis à jour : liste de { palier, mode, date }. */
export function avecPropres(c, billet, l) {
  const touches = new Set(l.map(x => x.palier));
  return { ...c, propres: [...c.propres.filter(p => p.billet !== billet || !touches.has(p.palier)), ...l.filter(x => x.mode !== 'commun').map(x => ({ billet, palier: x.palier, mode: x.mode, date: x.mode === 'date' ? x.date : null }))] };
}
