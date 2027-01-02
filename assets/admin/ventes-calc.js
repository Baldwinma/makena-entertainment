// Ventes : calcul pur du tableau de bord (testable sous node).
// Entrée : { destinations, evenements, commandes, voyages, codes } normalisés par admin-sales-dashboard.
// tableau(donnees, filtres) → totaux, parJour, arbre (destination > soirées, Group trips > séjours),
// soirees (tableau par destination), codes (codes promo / ambassadeurs), commandes (récentes d'abord).

const JOUR = 86400000;
const jourDe = (d) => String(d || '').slice(0, 10);
const ajouter = (sommes, devise, montant) => {
  const d = String(devise || 'eur').toLowerCase();
  sommes[d] = (sommes[d] || 0) + (Number(montant) || 0);
  return sommes;
};
const total = (sommes) => Object.values(sommes).reduce((a, b) => a + b, 0);
const paye = (v) => v.statut === 'paye' || Number(v.paye) > 0;
/** Ce qu'il reste à payer : une somme rendue n'est pas redemandée (calculé par le serveur). */
const resteDe = (v) => (Number.isFinite(v.reste) ? v.reste : Math.max(0, (Number(v.total) || 0) - (Number(v.paye) || 0)));

/** Période en cours jusqu'à aujourd'hui : semaine (dès lundi), mois, trimestre, année ; « tout » sinon. */
export function periode(code, auj) {
  const [a, m, j] = String(auj).split('-').map(Number);
  const iso = (an, mo, jo) => new Date(Date.UTC(an, mo - 1, jo)).toISOString().slice(0, 10);
  if (code === 'semaine') { const d = new Date(Date.UTC(a, m - 1, j)).getUTCDay(); return { du: iso(a, m, j - ((d + 6) % 7)), au: auj }; }
  if (code === '7j') return { du: iso(a, m, j - 6), au: auj };
  if (code === '30j') return { du: iso(a, m, j - 29), au: auj };
  if (code === 'mois') return { du: iso(a, m, 1), au: auj };
  if (code === 'trimestre') return { du: iso(a, m - ((m - 1) % 3), 1), au: auj };
  if (code === 'annee') return { du: iso(a, 1, 1), au: auj };
  return { du: '', au: '' };
}

function dansPeriode(date, f) {
  const j = jourDe(date);
  return (!f.du || j >= f.du) && (!f.au || j <= f.au);
}

function cherche(q, ...champs) {
  if (!q) return true;
  const net = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), t = net(q); /* « chloe » trouve « Chloé » */
  return champs.some(c => net(c).includes(t));
}

/** Montants d'une devise vers une autre ; taux = unités pour 1 USD (ex. { usd: 1, eur: 0.92 }). Devise inconnue : inchangé. */
export function convertir(montant, de, vers, taux = {}) {
  const a = String(de || 'eur').toLowerCase(), b = String(vers || a).toLowerCase();
  const ta = Number(taux[a]), tb = Number(taux[b]);
  if (a === b || !(ta > 0) || !(tb > 0)) return Number(montant) || 0;
  return Math.round((Number(montant) || 0) / ta * tb);
}

/** Toutes les données ramenées à une seule devise. */
function enDevise(donnees, vers) {
  const taux = donnees.taux || {};
  const c = (m, d) => convertir(m, d, vers, taux);
  return {
    ...donnees,
    evenements: (donnees.evenements || []).map(e => ({ ...e, devise: vers, prix: (e.prix || []).map(p => ({ ...p, montant: c(p.montant, e.devise) })) })),
    commandes: (donnees.commandes || []).map(x => ({ ...x, devise: vers, montant: c(x.montant, x.devise), remise: c(x.remise, x.devise), ...(x.rembourse ? { rembourse: c(x.rembourse, x.devise) } : {}),
      ...(x.parts ? { parts: x.parts.map(p => ({ ...p, montant: c(p.montant, x.devise), remise: c(p.remise, x.devise), rembourse: c(p.rembourse, x.devise) })) } : {}), ...(x.reste ? { reste: c(x.reste, x.devise) } : {}) })),
    voyages: (donnees.voyages || []).map(v => ({ ...v, devise: vers, paye: c(v.paye, v.devise), total: c(v.total, v.devise), reste: c(resteDe(v), v.devise) })),
  };
}

/** Commandes vues par soirée : un panier de plusieurs soirées donne une ligne par soirée, avec sa part ; les autres restent telles quelles. */
export const parSoiree = commandes => commandes.flatMap(c => (c.parts?.length ? c.parts.map(({ ...p }) => ({ ...c, parts: null, type: undefined, ...p })) : [c]));

const SOMMES = ['quantite', 'reelle', 'montant', 'remise', 'rembourse', 'annules', 'scannes'];
/** Panier de plusieurs soirées dont le filtre ne garde qu'une partie : chiffres de ces soirées ; `entiere` = la commande complète. */
function partielle(c, parts) {
  const releases = new Map();
  for (const r of parts.flatMap(p => p.releases || [])) { const x = releases.get(r.nom) || { nom: r.nom, n: 0 }; x.n += r.n; if (r.rendus) x.rendus = (x.rendus || 0) + r.rendus; releases.set(r.nom, x); }
  return { ...c, ...Object.fromEntries(SOMMES.map(k => [k, parts.reduce((a, p) => a + (Number(p[k]) || 0), 0)])), releases: [...releases.values()], evenement: parts[0].evenement, parts, entiere: c };
}

const ORDRE_TYPES = ['pass', 'soiree'];
const vide = () => ({ commandes: 0, billets: 0, reelle: 0, encaisse: {} });
function cumuler(t, l) {
  t.commandes += l.commandes; t.billets += l.billets; t.reelle += l.reelle;
  Object.entries(l.encaisse || {}).forEach(([d, m]) => ajouter(t.encaisse, d, m));
  return t;
}

/** Lignes du tableau des soirées (déjà triées par destination puis date) : année (récente d'abord) > groupe > Pass puis Soirées, avec totaux. */
function grouperSoirees(lignes) {
  const annees = new Map();
  for (const l of lignes) {
    if (!annees.has(l.annee)) annees.set(l.annee, { annee: l.annee, total: vide(), groupes: new Map() });
    const a = annees.get(l.annee);
    if (!a.groupes.has(l.destinationId)) a.groupes.set(l.destinationId, { id: l.destinationId, nom: l.destination, total: vide(), types: new Map() });
    const g = a.groupes.get(l.destinationId);
    if (!g.types.has(l.type)) g.types.set(l.type, { type: l.type, total: vide(), lignes: [] });
    const t = g.types.get(l.type);
    t.lignes.push(l);
    [a.total, g.total, t.total].forEach(x => cumuler(x, l));
  }
  const rangType = (t) => { const i = ORDRE_TYPES.indexOf(t); return i < 0 ? ORDRE_TYPES.length : i; };
  const soireesGroupes = [...annees.values()]
    .sort((a, b) => (b.annee || '0').localeCompare(a.annee || '0'))
    .map(a => ({ ...a, groupes: [...a.groupes.values()].map(g => ({ ...g, types: [...g.types.values()].sort((x, y) => rangType(x.type) - rangType(y.type)) })) }));
  const soireesTotal = lignes.reduce(cumuler, vide());
  return { soireesGroupes, soireesTotal };
}

export function tableau(donnees, filtres = {}) {
  const f = filtres || {};
  /* sans taux connus, on ne mélange pas les devises : on garde l'affichage par devise */
  const sansTaux = !(Number(donnees?.taux?.eur) > 0 && Number(donnees?.taux?.usd) > 0);
  if (f.devise && !sansTaux) donnees = enDevise(donnees, String(f.devise).toLowerCase());
  const destinations = donnees.destinations || [];
  const evs = new Map((donnees.evenements || []).map(e => [e.id, e]));
  const nomDest = new Map(destinations.map(d => [d.id, d.nom]));
  const rang = new Map(destinations.map((d, i) => [d.id, i]));
  const ambassadeurs = new Map((donnees.codes || []).map(c => [String(c.code).toUpperCase(), c.ambassadeur]));

  const infos = (c) => {
    const e = evs.get(c.evenement);
    return { type: e?.type || 'soiree', destination: e?.destination || 'autres' };
  };
  const voyagesVisibles = !f.type || f.type === 'voyage';
  const sansFiltreSoiree = !f.destination && !f.evenement;

  const gardee = c => { const i = infos(c); return (!f.type || i.type === f.type) && (!f.destination || i.destination === f.destination) && (!f.evenement || c.evenement === f.evenement); };
  const commandes = (donnees.commandes || []).filter(c => f.type !== 'voyage' && dansPeriode(c.date, f) && cherche(f.q, c.nom, c.email, c.code, c.soiree))
    .flatMap(c => {
      if (!c.parts?.length) return gardee(c) ? [c] : [];
      const parts = c.parts.filter(gardee);
      return !parts.length ? [] : parts.length === c.parts.length ? [c] : [partielle(c, parts)];
    });
  const lignesSoirees = parSoiree(commandes);
  const reservations = voyagesVisibles && (sansFiltreSoiree || f.destination === 'voyages')
    ? (donnees.voyages || []).filter(v => dansPeriode(v.date, f) && cherche(f.q, v.nom, v.email, v.ref, v.nomSejour))
    : [];
  const reservationsPayees = reservations.filter(paye);

  // Totaux
  const encaisse = {};
  commandes.forEach(c => ajouter(encaisse, c.devise, c.montant));
  reservationsPayees.forEach(v => ajouter(encaisse, v.devise, v.paye));
  const acheteurs = new Set([...commandes, ...reservationsPayees].map(x => String(x.email || '').toLowerCase()).filter(Boolean));
  const billets = commandes.reduce((a, c) => a + (Number(c.quantite) || 0), 0);
  const reelle = commandes.reduce((a, c) => a + (Number(c.reelle) || Number(c.quantite) || 0), 0);
  const devise = f.devise && !sansTaux ? String(f.devise).toLowerCase() : Object.entries(encaisse).sort((a, b) => b[1] - a[1])[0]?.[0] || 'eur';
  const totaux = {
    encaisse, commandes: commandes.length + reservationsPayees.length, billets, reelle,
    acheteurs: acheteurs.size,
    panier: commandes.length + reservationsPayees.length ? Math.round((encaisse[devise] || 0) / Math.max(1, [...commandes, ...reservationsPayees].filter(x => String(x.devise || 'eur').toLowerCase() === devise).length)) : 0,
  };

  // Arbre destination > soirées
  const noeuds = new Map();
  const comptees = new Set(); /* un panier de deux soirées d'une même destination y est une seule commande */
  for (const c of lignesSoirees) {
    const { destination } = infos(c);
    if (!noeuds.has(destination)) noeuds.set(destination, { id: destination, nom: nomDest.get(destination) || 'Autres', commandes: 0, billets: 0, reelle: 0, encaisse: {}, enfants: new Map() });
    const n = noeuds.get(destination);
    const id = c.evenement || c.soiree || '?';
    if (!n.enfants.has(id)) n.enfants.set(id, { id, nom: evs.get(id)?.nom || c.soiree || id, date: evs.get(id)?.date || '', commandes: 0, billets: 0, reelle: 0, encaisse: {} });
    for (const x of [n, n.enfants.get(id)]) {
      const cle = x === n ? `${n.id}|${c.id}` : null;
      if (!cle || !c.id || !comptees.has(cle)) x.commandes += 1;
      if (cle) comptees.add(cle);
      x.billets += Number(c.quantite) || 0;
      x.reelle += Number(c.reelle) || Number(c.quantite) || 0;
      ajouter(x.encaisse, c.devise, c.montant);
    }
  }
  const arbre = [...noeuds.values()]
    .sort((a, b) => (rang.get(a.id) ?? 1e9) - (rang.get(b.id) ?? 1e9))
    .map(n => ({ ...n, enfants: [...n.enfants.values()].sort((a, b) => total(b.encaisse) - total(a.encaisse)) }));
  if (reservations.length) {
    const sejours = new Map();
    for (const v of reservations) {
      if (!sejours.has(v.sejour)) sejours.set(v.sejour, { id: v.sejour, nom: v.nomSejour || v.sejour, commandes: 0, personnes: 0, encaisse: {}, reste: 0 });
      const s = sejours.get(v.sejour);
      if (paye(v)) {
        s.reste += resteDe(v);
        s.commandes += 1;
        s.personnes += Number(v.personnes) || 0;
        ajouter(s.encaisse, v.devise, v.paye);
      }
    }
    const enfants = [...sejours.values()];
    arbre.push({
      id: 'voyages', nom: 'Group trips', enfants,
      commandes: enfants.reduce((a, s) => a + s.commandes, 0),
      personnes: enfants.reduce((a, s) => a + s.personnes, 0),
      encaisse: enfants.reduce((acc, s) => { Object.entries(s.encaisse).forEach(([d, m]) => ajouter(acc, d, m)); return acc; }, {}),
    });
  }

  // Tableau des soirées (catalogue complet, ventes de la période)
  const soirees = (f.type === 'voyage' ? [] : [...evs.values()])
    .filter(e => (!f.type || e.type === f.type) && (!f.destination || e.destination === f.destination) && (!f.evenement || e.id === f.evenement))
    .map((e, i) => {
      const montants = (e.prix || []).map(p => Number(p.montant) || 0);
      const caps = (e.prix || []).map(p => p.capacite);
      const ventes = lignesSoirees.filter(c => c.evenement === e.id);
      return {
        id: e.id, nom: e.nom, date: e.date || '', type: e.type || 'soiree', i,
        annee: String(e.annee || (/\b(20\d\d)\b/.exec(String(e.date || '')) || [])[1] || ''),
        destinationId: e.destination || 'autres', destination: nomDest.get(e.destination) || 'Autres', devise: e.devise || 'eur',
        prixMin: montants.length ? Math.min(...montants) : null,
        prixMax: montants.length ? Math.max(...montants) : null,
        capacite: caps.length && caps.every(c => Number.isFinite(c)) ? caps.reduce((a, b) => a + b, 0) : null,
        commandes: ventes.length,
        billets: ventes.reduce((a, c) => a + (Number(c.quantite) || 0), 0),
        reelle: ventes.reduce((a, c) => a + (Number(c.reelle) || Number(c.quantite) || 0), 0),
        encaisse: ventes.reduce((acc, c) => ajouter(acc, c.devise, c.montant), {}),
      };
    })
    .sort((a, b) => ((rang.get(a.destinationId) ?? 1e9) - (rang.get(b.destinationId) ?? 1e9)) || a.date.localeCompare(b.date) || a.i - b.i)
    .map(({ i, ...s }) => s);

  // Codes promo / ambassadeurs
  const parCode = new Map();
  for (const c of commandes) {
    if (!c.code) continue;
    const code = String(c.code).toUpperCase();
    if (!parCode.has(code)) parCode.set(code, { code, ambassadeur: ambassadeurs.get(code) || '', commandes: 0, billets: 0, reelle: 0, encaisse: {}, remise: {} });
    const x = parCode.get(code);
    x.commandes += 1;
    x.billets += Number(c.quantite) || 0;
    x.reelle += Number(c.reelle) || Number(c.quantite) || 0;
    ajouter(x.encaisse, c.devise, c.montant);
    ajouter(x.remise, c.devise, c.remise);
  }
  const codes = [...parCode.values()].sort((a, b) => b.commandes - a.commandes || a.code.localeCompare(b.code));

  // Commandes (les plus récentes d'abord)
  const liste = [
    ...commandes.map(c => ({ ...c, type: infos(c).type })),
    ...reservationsPayees.map(v => ({ id: v.id, ref: v.ref, date: v.date, nom: v.nom, email: v.email, montant: v.paye, devise: v.devise, quantite: v.personnes, reelle: v.personnes, soiree: v.nomSejour, type: 'voyage', reste: resteDe(v) })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Encaissé dans le temps : par jour jusqu'à 92 jours, par semaine jusqu'à un an, par mois au-delà
  const jours = liste.map(c => jourDe(c.date)).filter(Boolean).sort();
  const du = f.du || jours[0] || '';
  const au = f.au || jours[jours.length - 1] || '';
  const parJour = [];
  let pas = 'jour';
  if (du && au) {
    const debut = new Date(`${du}T00:00:00Z`).getTime(), fin = new Date(`${au}T00:00:00Z`).getTime();
    const n = Math.round((fin - debut) / JOUR) + 1;
    pas = n <= 92 ? 'jour' : n <= 366 ? 'semaine' : 'mois';
    const seau = (j) => {
      if (pas === 'jour') return j;
      if (pas === 'mois') return j.slice(0, 7) + '-01';
      const t = new Date(`${j}T00:00:00Z`);
      return new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * JOUR).toISOString().slice(0, 10);
    };
    const somme = new Map();
    liste.filter(c => String(c.devise || 'eur').toLowerCase() === devise).forEach(c => { const k = seau(jourDe(c.date)); somme.set(k, (somme.get(k) || 0) + (Number(c.montant) || 0)); });
    const vus = new Set();
    for (let t = debut; t <= fin; t += JOUR) {
      const k = seau(new Date(t).toISOString().slice(0, 10));
      if (vus.has(k)) continue;
      vus.add(k);
      parJour.push({ jour: k, valeur: somme.get(k) || 0 });
    }
  }

  const { soireesGroupes, soireesTotal } = grouperSoirees(soirees);
  return { totaux, devise, parJour, pas, arbre, soirees, soireesGroupes, soireesTotal, codes, commandes: liste };
}
