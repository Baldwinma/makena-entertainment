// Ventes, onglet Dashboard : calculs purs des visuels (testés sous node, sans DOM).
// Les commandes sont celles de ventes-calc.js tableau() : une seule devise, filtres déjà appliqués,
// chacune avec releases [{ nom, n }], scannes, annules, rembourse (lib/ventes-tableau.js).

import { parSoiree } from './ventes-calc.js';

const JOUR = 86400000;
const jourDe = d => String(d || '').slice(0, 10);
const temps = j => new Date(`${j}T00:00:00Z`).getTime();
const isoDe = t => new Date(t).toISOString().slice(0, 10);
const ecartJours = (a, b) => Math.round((temps(a) - temps(b)) / JOUR);
const POINTS_MAX = 60;

/** Billets émis d'une commande : somme des releases, sinon quantité réelle, sinon quantité. */
const emis = c => (c.releases || []).reduce((a, r) => a + (Number(r.n) || 0), 0) || Number(c.reelle) || Number(c.quantite) || 0;

/** Période de même durée juste avant [du, au] ; null sans dates. */
export function periodePrecedente(du, au) {
  if (!du || !au) return null;
  const n = ecartJours(au, du) + 1;
  const fin = temps(du) - JOUR;
  return { du: isoDe(fin - (n - 1) * JOUR), au: isoDe(fin) };
}

/** Valeurs par jour de du à au (somme de valeur(x)), regroupées pour tenir en 60 points au plus. */
export function serieJour(liste, du, au, valeur) {
  if (!du || !au || du > au) return [];
  const n = ecartJours(au, du) + 1;
  const jours = new Array(n).fill(0);
  for (const x of liste) {
    const i = ecartJours(jourDe(x.date), du);
    if (i >= 0 && i < n) jours[i] += Number(valeur(x)) || 0;
  }
  if (n <= POINTS_MAX) return jours;
  const pas = Math.ceil(n / POINTS_MAX), out = [];
  for (let i = 0; i < n; i += pas) out.push(jours.slice(i, i + pas).reduce((a, b) => a + b, 0));
  return out;
}

/** Première vente de chaque release (repères de la courbe), par date. */
export function ouvertures(commandes) {
  const premiere = new Map();
  for (const c of commandes) {
    const j = jourDe(c.date);
    for (const r of c.releases || []) if (j && (!premiere.has(r.nom) || j < premiere.get(r.nom))) premiere.set(r.nom, j);
  }
  return [...premiere].map(([nom, jour]) => ({ jour, nom })).sort((a, b) => a.jour.localeCompare(b.jour));
}

/**
 * Remplissage de chaque event : vendus par release (quantité répartie sur les releases de la commande),
 * état Épuisée / En vente / À venir, rempli (0–1), rythme de la release en vente sur 7 jours.
 * Gardés : events avec des ventes, ou pas encore passés. Ordre : date croissante.
 */
export function remplissage(evenements, commandes, { auj }) {
  commandes = parSoiree(commandes);
  const debut7 = isoDe(temps(auj) - 6 * JOUR);
  const lignes = [];
  for (const e of evenements) {
    const ventes = commandes.filter(c => c.evenement === e.id);
    if (!ventes.length && !(e.date && e.date >= auj)) continue;
    const parRelease = new Map(), recents = new Map();
    let sans = 0;
    for (const c of ventes) {
      const q = Number(c.quantite) || 0, total = (c.releases || []).reduce((a, r) => a + (Number(r.n) || 0), 0);
      if (!total) { sans += q * (1 - Math.min(1, (Number(c.annules) || 0) / (Number(c.reelle) || q || 1))); continue; }
      for (const r of c.releases) {
        const part = q * ((Number(r.n) || 0) - (Number(r.rendus) || 0)) / total; /* billet remboursé : sa place est remise en vente */
        parRelease.set(r.nom, (parRelease.get(r.nom) || 0) + part);
        if (jourDe(c.date) >= debut7 && jourDe(c.date) <= auj) recents.set(r.nom, (recents.get(r.nom) || 0) + part);
      }
    }
    let enVenteVu = false;
    const releases = (e.prix || []).map(p => {
      const vendus = Math.round(parRelease.get(p.nom) || 0);
      const capacite = Number.isFinite(p.capacite) ? p.capacite : null;
      let etat;
      if (capacite != null && vendus >= capacite) etat = 'epuisee';
      else if (!enVenteVu) { etat = 'en_vente'; enVenteVu = true; } else etat = 'a_venir';
      return { nom: p.nom, prix: Number(p.montant) || 0, vendus, capacite, etat };
    });
    const connus = new Set(releases.map(r => r.nom));
    const horsCatalogue = [...parRelease].filter(([nom]) => !connus.has(nom)).reduce((a, [, v]) => a + v, 0);
    const vendus = releases.reduce((a, r) => a + r.vendus, 0) + Math.round(horsCatalogue + sans);
    const capacite = releases.length && releases.every(r => r.capacite != null) ? releases.reduce((a, r) => a + r.capacite, 0) : null;
    const courante = releases.find(r => r.etat === 'en_vente');
    let enCours = null;
    if (courante) {
      const parJour = Math.round((recents.get(courante.nom) || 0) / 7 * 10) / 10;
      const reste = courante.capacite == null ? null : Math.max(0, courante.capacite - courante.vendus);
      enCours = { nom: courante.nom, parJour, joursRestants: reste != null && parJour > 0 ? Math.ceil(reste / parJour) : null };
    }
    lignes.push({
      id: e.id, nom: e.nom, date: e.date || '', type: e.type, destination: e.destination, releases, vendus, capacite,
      rempli: capacite ? Math.round(vendus / capacite * 100) / 100 : null,
      encaisse: ventes.reduce((a, c) => a + (Number(c.montant) || 0), 0), enCours,
    });
  }
  return lignes.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
}

/** Encaissé en anneaux : total > destination > type > billet (voyages sous « Group trips »), valeurs décroissantes. */
export function anneaux(commandes, evenements, destinations) {
  const evs = new Map(evenements.map(e => [e.id, e]));
  const noms = new Map(destinations.map(d => [d.id, d.nom]));
  const racine = { id: 'total', nom: 'Total', valeur: 0, enfants: new Map() };
  const branche = (parent, id, nom) => {
    if (!parent.enfants.has(id)) parent.enfants.set(id, { id, nom, valeur: 0, enfants: new Map() });
    return parent.enfants.get(id);
  };
  for (const c of parSoiree(commandes)) {
    const m = Number(c.montant) || 0;
    const voyage = c.type === 'voyage';
    const e = evs.get(c.evenement);
    const did = voyage ? 'voyages' : e?.destination || 'autres';
    const d = branche(racine, did, voyage ? 'Group trips' : noms.get(did) || 'Autres');
    const type = voyage ? 'voyage' : e?.type || c.type || 'soiree';
    const t = branche(d, type, type);
    const bid = voyage ? c.soiree || '?' : c.evenement || c.soiree || '?';
    const b = branche(t, bid, voyage ? c.soiree || '?' : e?.nom || c.soiree || bid);
    for (const x of [racine, d, t, b]) x.valeur += m;
  }
  const trier = n => ({ id: n.id, nom: n.nom, valeur: n.valeur, enfants: [...n.enfants.values()].sort((a, b) => b.valeur - a.valeur).map(trier) });
  return trier(racine);
}

/** Édition à comparer : la destination filtrée, sinon celle qui a vendu le plus de billets l'année la plus récente. */
export function choisirEdition(evenements, commandes, { destination } = {}) {
  const evs = new Map(evenements.map(e => [e.id, e]));
  const ventes = parSoiree(commandes).map(c => ({ c, e: evs.get(c.evenement) })).filter(x => x.e && x.e.annee && (!destination || x.e.destination === destination));
  if (!ventes.length) return null;
  const annee = ventes.map(x => x.e.annee).sort().at(-1);
  if (destination) return { destination, annee };
  const parDest = new Map();
  for (const { c, e } of ventes) if (e.annee === annee) parDest.set(e.destination, (parDest.get(e.destination) || 0) + (Number(c.quantite) || 0));
  return { destination: [...parDest].sort((a, b) => b[1] - a[1])[0][0], annee };
}

function courbe(evenements, commandes, destination, annee, jusqua) {
  const ids = new Set(evenements.filter(e => e.destination === destination && e.annee === annee).map(e => e.id));
  const dates = evenements.filter(e => ids.has(e.id) && e.date).map(e => e.date).sort();
  if (!ids.size || !dates.length) return null;
  const reference = dates[0];
  const parJ = new Map();
  let jMax = 0;
  for (const c of parSoiree(commandes)) {
    if (!ids.has(c.evenement) || !jourDe(c.date)) continue;
    const j = Math.max(0, ecartJours(reference, jourDe(c.date)));
    parJ.set(j, (parJ.get(j) || 0) + (Number(c.quantite) || 0));
    jMax = Math.max(jMax, j);
  }
  if (!parJ.size) return null;
  const fin = Math.min(jMax, Math.max(0, jusqua ?? 0));
  const points = [];
  let cumul = 0;
  for (let j = jMax; j >= fin; j--) { cumul += parJ.get(j) || 0; points.push({ j, cumul }); }
  const evsEdition = evenements.filter(e => ids.has(e.id));
  const capacite = evsEdition.every(e => (e.prix || []).length && e.prix.every(p => Number.isFinite(p.capacite)))
    ? evsEdition.reduce((a, e) => a + e.prix.reduce((s, p) => s + p.capacite, 0), 0) : null;
  return { annee, reference, points, capacite };
}

/**
 * Billets cumulés par J-x (jours avant le 1er jour de l'édition) pour l'édition choisie et celle de l'année d'avant,
 * écart (%) au même J, prévision au 1er jour au rythme des 14 derniers jours (plafonnée à la capacité connue).
 */
export function rythme(evenements, commandes, { destination, annee, auj }) {
  const actuelle = courbe(evenements, commandes, destination, annee, null);
  if (!actuelle) return null;
  const jAujourdhui = Math.max(0, ecartJours(actuelle.reference, auj));
  actuelle.points = actuelle.points.filter(p => p.j >= jAujourdhui);
  const precedente = courbe(evenements, commandes, destination, String(Number(annee) - 1), 0);
  const cumulAu = (pts, j) => { let v = 0; for (const p of pts) if (p.j >= j) v = p.cumul; return v; };
  const maintenant = actuelle.points.at(-1)?.cumul || 0;
  const precedenteAuJour = precedente ? cumulAu(precedente.points, jAujourdhui) : null;
  /* billets vendus sur les 14 derniers jours = cumul maintenant − cumul à J+14 */
  const vendus14 = maintenant - cumulAu(actuelle.points, jAujourdhui + 14);
  let prevision = maintenant + Math.round(vendus14 / 14 * jAujourdhui);
  if (actuelle.capacite != null) prevision = Math.min(prevision, actuelle.capacite);
  return {
    destination, reference: actuelle.reference, jAujourdhui, actuelle, precedente, capacite: actuelle.capacite,
    vendus: maintenant, precedenteAuJour, precedenteFinale: precedente ? precedente.points.at(-1).cumul : null,
    ecart: precedenteAuJour ? Math.round((maintenant - precedenteAuJour) / precedenteAuJour * 100) : null,
    prevision,
  };
}

const JOURS_SEMAINE = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** [jour 0 = lundi, heure 0–23] d'une date dans un fuseau. */
export function creneau(date, fuseau) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: fuseau, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(date));
  return [JOURS_SEMAINE.indexOf(p.find(x => x.type === 'weekday').value), Number(p.find(x => x.type === 'hour').value) % 24];
}

/** Commandes par jour de la semaine (lundi d'abord) × heure, dans le fuseau donné. */
export function chaleur(commandes, { fuseau = 'Europe/Lisbon' } = {}) {
  const grille = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const c of commandes) {
    if (!c.date || Number.isNaN(new Date(c.date).getTime())) continue;
    const [j, h] = creneau(c.date, fuseau);
    if (j >= 0) grille[j][h] += 1;
  }
  return { grille, max: Math.max(0, ...grille.flat()) };
}

/** État d'un code de l'admin : inactif, expiré, épuisé (plafond atteint) ou actif ; null pour un code ambassadeur. */
function etatCode(def, usages, auj) {
  if (def.source !== 'admin') return null;
  if (def.actif === false) return 'inactif';
  if (def.fin && auj > def.fin) return 'expire';
  if (def.max && usages >= def.max) return 'epuise';
  return 'actif';
}

/** Codes promo et ambassadeurs : classement par encaissé, part pass / soirées, remise, état. */
export function codesPromo(commandes, codes, { auj }) {
  const defs = new Map(codes.map(c => [String(c.code).toUpperCase(), c]));
  const lignes = new Map();
  const ligne = code => {
    if (!lignes.has(code)) {
      const d = defs.get(code) || { code, source: '' };
      lignes.set(code, { code, ambassadeur: d.ambassadeur || '', source: d.source || '', type: d.type || '', valeur: d.valeur || 0, max: d.max ?? null, fin: d.fin || '', commandes: 0, billets: 0, encaisse: 0, remise: 0, parType: { pass: 0, soiree: 0 } });
    }
    return lignes.get(code);
  };
  codes.filter(c => c.source === 'admin').forEach(c => ligne(String(c.code).toUpperCase()));
  const parType = { pass: 0, soiree: 0 };
  for (const c of commandes) {
    if (!c.code) continue;
    const l = ligne(String(c.code).toUpperCase());
    const m = Number(c.montant) || 0, type = c.type === 'pass' ? 'pass' : 'soiree';
    l.commandes += 1; l.billets += Number(c.quantite) || 0; l.encaisse += m; l.remise += Number(c.remise) || 0;
    l.parType[type] += m; parType[type] += m;
  }
  const liste = [...lignes.values()].map(l => ({ ...l, etat: etatCode(defs.get(l.code) || {}, l.commandes, auj) }))
    .sort((a, b) => b.encaisse - a.encaisse || b.commandes - a.commandes || a.code.localeCompare(b.code));
  return { lignes: liste, parType, total: parType.pass + parType.soiree };
}

/** Ce qu'il reste à rendre pour cette soirée : ce qui a été rendu pour une autre soirée de la même commande ne compte pas.
 *  Rendu sans savoir pour quoi (fait dans Stripe) : déduit, pour ne jamais rembourser deux fois. */
export function resteSoiree(o, soiree) {
  const total = o.amount_total || 0, rendu = o.amountRefunded || 0;
  const ailleurs = o.refundType === 'partial' ? (o.remboursements || []).filter(r => r.soiree && r.soiree !== soiree).reduce((a, r) => a + (Number(r.montant) || 0), 0) : 0;
  return Math.max(0, Math.min(total - rendu, (o.refundAmount ?? total) - Math.max(0, rendu - ailleurs)));
}

/** Statut d'une commande : payée, remboursée en partie, remboursée ; voyage : acompte tant qu'il reste à payer ;
 *  en plusieurs fois : « fois » en cours, « refus » carte refusée, « echec » arrêtée faute de paiement. */
export function statutDe(c) {
  if (c.type === 'voyage') return Number(c.reste) > 0 ? 'acompte' : 'paye';
  if (c.fois?.etat === 'echoue') return 'echec';
  const a = Number(c.annules) || 0;
  /* plan arrêté : billets annulés, mais une partie seulement de l'argent rendue */
  if (a && a >= emis(c)) return c.fois?.etat === 'annule' && (Number(c.rembourse) || 0) < (Number(c.montant) || 0) ? 'partiel' : 'rembourse';
  /* des paiements restent dus : cela se voit avant un remboursement partiel (qui a sa propre ligne) */
  return { cours: 'fois', refuse: 'refus' }[c.fois?.etat] || (a ? 'partiel' : 'paye');
}
/** Paiements encore dus d'une commande en plusieurs fois. */
export const paiementsRestants = c => (['cours', 'refuse'].includes(c.fois?.etat) ? Math.max(0, (Number(c.fois.fois) || 0) - (Number(c.fois.payes) || 0)) : 0);

/** Scan d'une commande : billets scannés sur billets émis. */
export function scanDe(c) {
  const total = c.type === 'voyage' ? 0 : emis(c), faits = Number(c.scannes) || 0;
  return { faits, total, etat: !total ? null : !faits ? 'aucun' : faits >= total ? 'tous' : 'partiel' };
}

const TRIS = {
  date: c => String(c.date || ''), montant: c => Number(c.montant) || 0,
  nom: c => String(c.nom || c.email || '').toLocaleLowerCase(), numero: c => String(c.ref || c.id || ''),
};
/** Onglet Commandes : filtres release / code (« sans » = sans code) / statut / scan, puis tri (date décroissante par défaut). */
export function filtrerCommandes(liste, { release = '', code = '', statut = '', scan = '', tri = 'date', sens = 'desc' } = {}) {
  const cle = TRIS[tri] || TRIS.date;
  const signe = sens === 'asc' ? 1 : -1;
  return liste.filter(c => (!release || (c.releases || []).some(r => r.nom === release))
      && (!code || (code === 'sans' ? !c.code : String(c.code || '').toUpperCase() === code.toUpperCase()))
      && (!statut || statutDe(c) === statut)
      && (!scan || scanDe(c).etat === scan))
    .sort((a, b) => {
      const x = cle(a), y = cle(b);
      return signe * (typeof x === 'number' ? x - y : x.localeCompare(y, 'fr'));
    });
}
