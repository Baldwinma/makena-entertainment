// Ventes › Clients › Listes et groupes : calculs sans DOM (personnes sans doublon, recherche, jours, état et ordre des groupes).

const instant = s => { const n = new Date(s || NaN).getTime(); return Number.isNaN(n) ? null : n; };
const plusRecent = (a, b) => (instant(b.t) ?? -1) - (instant(a.t) ?? -1);
const simple = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Une personne par e-mail, avec toutes ses listes ; dernière inscription en premier. Le nom le plus récent l'emporte, un champ vide n'efface rien. */
export function personnes(listes) {
  const par = new Map();
  for (const l of listes) for (const i of l.inscrits) {
    const email = String(i.email || '').trim().toLowerCase();
    if (!par.has(email)) par.set(email, []);
    par.get(email).push({ ...i, liste: l.liste, type: l.type });
  }
  return [...par].map(([email, brut]) => {
    const l = brut.sort(plusRecent), premier = k => l.find(x => x[k])?.[k] || '';
    return { email, t: l[0].t, prenom: premier('prenom'), nom: premier('nom'), tel: premier('tel'), choix: [...new Set(l.flatMap(x => x.choix || []))],
      listes: l.filter((x, i) => l.findIndex(y => y.liste === x.liste) === i).map(x => ({ liste: x.liste, type: x.type, t: x.t, alerte: x.alerte || '' })) };
  }).sort((a, b) => plusRecent(a, b) || a.email.localeCompare(b.email));
}

/** Ajoute à chacun ses achats payés ; `achats` null (lecture ratée) : personne n'est dit acheteur ni non-acheteur. */
export const avecAchats = (liste, achats) => liste.map(p => ({ ...p, achats: achats ? (Object.hasOwn(achats, p.email) ? achats[p.email] : []) : null }));

/** Nom, e-mail, envies ; un téléphone se cherche sans ses espaces. */
export function chercher(liste, texte) {
  const q = simple(texte).trim(), chiffres = q.replace(/[\s().+-]/g, '');
  if (!q) return liste;
  const tel = /^\d{3,}$/.test(chiffres);
  return liste.filter(p => simple([p.prenom, p.nom, p.email, ...p.choix].join(' ')).includes(q) || (tel && p.tel.replace(/\D/g, '').includes(chiffres)));
}

/** Tranche de temps, à l'heure de l'appareil : « auj », « hier », « semaine » (7 jours), « AAAA-MM » ou « inconnue ». */
export function quand(t, maintenant = new Date()) {
  const n = instant(t);
  if (n == null) return 'inconnue';
  const d = new Date(n), jours = Math.round((new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (jours <= 0) return 'auj';
  if (jours === 1) return 'hier';
  return jours < 7 ? 'semaine' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Nom lisible d'une liste : celui de la destination quand il est connu, sinon l'adresse de la page mise au propre. */
export function nomListe(l, destinations = []) {
  if (l.type !== 'notif') return l.nom;
  const n = destinations.find(d => d.id === l.id)?.nom || String(l.nom || '').replace(/[-_]+/g, ' ').trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** Le groupe sans ses amis retirés : ils ne comptent plus. Chaque part garde son numéro `k`, celui que le serveur attend. */
export const sansRetires = g => ({ ...g, parts: g.parts.map((p, k) => ({ ...p, k })).filter(p => !p.retire) });

/** « annule », « complet » (tout payé), « cours » (une part encore attendue) ou « fini ». */
export function etatGroupe(g) {
  if (g.annule) return 'annule';
  const actives = g.parts.filter(p => !p.retire);
  if (actives.length && actives.every(p => p.statut === 'paye')) return 'complet';
  return !g.clos && g.parts.some(p => p.statut === 'attente') ? 'cours' : 'fini';
}

/** En cours d'abord, délai le plus proche en tête ; puis les autres, du plus récent au plus ancien. */
export function rangerGroupes(groupes) {
  const cours = g => etatGroupe(g) === 'cours';
  return [...groupes.filter(cours).sort((a, b) => (instant(a.expire) ?? Infinity) - (instant(b.expire) ?? Infinity)), ...groupes.filter(g => !cours(g)).sort((a, b) => (instant(b.cree) ?? 0) - (instant(a.cree) ?? 0))];
}

/** Parts encore attendues des groupes en cours, en centimes par devise. */
export function resteEncaisser(groupes) {
  const s = {};
  for (const g of groupes) if (etatGroupe(g) === 'cours') { const d = String(g.devise || 'eur').toLowerCase(); s[d] = (s[d] || 0) + (Number(g.montant) || 0) * g.parts.filter(p => p.statut === 'attente').length; }
  return s;
}

/** Temps avant le délai ; null s'il est passé ou illisible. */
export function tempsRestant(expire, maintenant = new Date()) {
  const n = instant(expire), minutes = n == null ? 0 : Math.floor((n - maintenant.getTime()) / 60000);
  return minutes > 0 ? { j: Math.floor(minutes / 1440), h: Math.floor(minutes % 1440 / 60), m: minutes % 60, minutes } : null;
}

/** Groupes en cours dont le délai finit dans moins de 24 h : la pastille de l'onglet Groupes. */
export const groupesPresses = (groupes, maintenant = new Date()) => groupes.filter(g => { const r = etatGroupe(g) === 'cours' && tempsRestant(g.expire, maintenant); return r && r.minutes < 1440; }).length;

/** Ce que chaque liste rapporte : inscrits, et ceux qui ont acheté APRÈS leur inscription ; la plus grande d'abord. null si les achats sont illisibles. */
export function rendement(listes, achats) {
  if (!achats) return null;
  return listes.map(l => {
    const p = personnes([l]), apres = x => (Object.hasOwn(achats, x.email) ? achats[x.email] : []).some(a => { const d = instant(x.t), v = instant(a.t); return d == null || v == null || v >= d; });
    return { liste: l.liste, type: l.type, total: p.length, acheteurs: p.filter(apres).length };
  }).filter(l => l.total).sort((a, b) => b.total - a.total);
}
