// Page Ventes : calculs purs (testables sous node) du tunnel d'achat, de la courbe par mesure et d'« À savoir ».
import { creneau } from './ventes-dash-calc.js';

const jourDe = d => String(d || '').slice(0, 10);

/**
 * Tunnel : etapes = [[cle, nombre]…] dans l'ordre. Pour chaque étape : partis et taux (%) vers la suivante, largeur 0–1
 * adoucie (racine carrée : sans elle, les achats seraient invisibles). fuite = étape où le plus de gens partent.
 */
export function tunnel(etapes) {
  const max = Math.max(0, ...etapes.map(([, n]) => n));
  const lignes = etapes.map(([cle, n], i) => {
    const suivante = etapes[i + 1]?.[1];
    const fin = suivante === undefined;
    return { cle, n, large: max ? Math.sqrt(n / max) : 0, partis: fin ? null : Math.max(0, n - suivante), taux: fin || !n ? null : Math.min(100, Math.round(suivante / n * 1000) / 10) };
  });
  const pire = lignes.reduce((a, l) => ((l.partis || 0) > (a?.partis || 0) ? l : a), null);
  const debut = etapes[0]?.[1] || 0;
  return { etapes: lignes, fuite: pire?.cle || '', total: debut ? Math.round(etapes.at(-1)[1] / debut * 1000) / 10 : null };
}

/** Valeurs d'une mesure dans les cases de temps données (premier jour de chaque case, dans l'ordre). */
export function serieMesure(mesure, cases, commandes, visites = []) {
  const somme = new Array(cases.length).fill(0), nb = new Array(cases.length).fill(0);
  const rang = j => { let i = cases.length - 1; while (i >= 0 && cases[i] > j) i -= 1; return i; };
  const ranger = (j, v) => { const i = rang(j); if (j && i >= 0) { somme[i] += v; nb[i] += 1; } };
  if (mesure === 'visites') visites.forEach(v => ranger(v.jour, Number(v.n) || 0));
  else commandes.forEach(c => ranger(jourDe(c.date), mesure === 'commandes' ? 1 : Number(mesure === 'billets' ? c.quantite : c.montant) || 0));
  return cases.map((jour, i) => ({ jour, valeur: mesure === 'panier' ? (nb[i] ? Math.round(somme[i] / nb[i]) : 0) : somme[i] }));
}

const PRESQUE = 0.6;   // phase remplie à 60 % ou plus : bientôt finie
const TRANCHE = 3;     // heures
const COMMANDES_MIN = 5; // en dessous, une « heure forte » ne veut rien dire

/** Phrases d'« À savoir » (données seulement, le texte est dans l'écran). */
export function savoir({ lignes, parcours, commandes, fuseau }) {
  const l = [];
  const proche = lignes.map(e => ({ e, r: e.releases.find(r => r.etat === 'en_vente') }))
    .filter(x => x.r?.capacite && x.r.vendus / x.r.capacite >= PRESQUE)
    .sort((a, b) => b.r.vendus / b.r.capacite - a.r.vendus / a.r.capacite)[0];
  if (proche) l.push({ cle: 'phase', id: proche.e.id, nom: proche.e.nom, phase: proche.r.nom, reste: proche.r.capacite - proche.r.vendus, jours: proche.e.enCours?.joursRestants ?? null });
  const abandon = parcours ? parcours.paiement - parcours.achat : 0;
  if (abandon > 0) l.push({ cle: 'abandon', n: abandon });
  const datees = commandes.filter(c => c.date && !Number.isNaN(new Date(c.date).getTime()));
  if (datees.length >= COMMANDES_MIN) {
    const tranches = new Array(24 / TRANCHE).fill(0);
    datees.forEach(c => { tranches[Math.floor(creneau(c.date, fuseau)[1] / TRANCHE)] += 1; });
    const i = tranches.indexOf(Math.max(...tranches));
    l.push({ cle: 'heure', de: i * TRANCHE, a: (i + 1) * TRANCHE, part: Math.round(tranches[i] / datees.length * 100) });
  }
  return l;
}
