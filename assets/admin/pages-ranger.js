// Écran « Pages » : rangement des pages (Site, Destinations › soirées et guides, Voyages › séjours › réservations,
// Pages et formulaires ; ce qui est passé dans un sous-dossier, en dernier) et compte de ce que contient chaque branche.
import { t, etendre, langue } from './i18n.js';

etendre({
  ar_soirees: ['{n} soirées', '{n} parties'], ar_soiree_1: ['1 soirée', '1 party'], ar_guides: ['{n} guides', '{n} guides'], ar_guide_1: ['1 guide', '1 guide'],
  ar_sejours: ['{n} séjours', '{n} trips'], ar_sejour_1: ['1 séjour', '1 trip'], ar_resas: ['{n} réservations', '{n} bookings'], ar_resa_1: ['1 réservation', '1 booking'],
  ar_sans_destination: ['Soirées sans destination', 'Parties without a destination'],
  ar_passes_ev: ['Événements passés', 'Past events'], ar_passes_vo: ['Voyages passés', 'Past trips'],
});

export const plur = (n, un, plusieurs) => t(n === 1 ? un : plusieurs, { n });
export const dateCourte = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(langue === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Range les pages : { site, destinations, voyages, autres } ; chaque nœud { page, enfants }. */
export function ranger(pages) {
  const parId = new Map(pages.map(p => [p.id, { page: p, enfants: [] }]));
  const parDate = (a, b) => String(a.page.date || '9999').localeCompare(String(b.page.date || '9999')) || a.page.titre.localeCompare(b.page.titre);
  const g = { site: [], destinations: [], voyages: [], autres: [] };
  const orphelines = [];
  for (const n of parId.values()) {
    const p = n.page, parent = p.parent && parId.get(p.parent);
    if (parent && parent !== n) { parent.enfants.push(n); continue; }
    if (p.modele === 'accueil' || p.modele === 'commun') g.site.push(n);
    else if (p.modele === 'festival') g.destinations.push(n);
    else if (p.modele === 'voyages' || p.modele === 'voyage' || p.modele === 'reservation') g.voyages.push(n);
    else if (p.modele === 'evenement' || p.modele === 'guide') orphelines.push(n);
    else g.autres.push(n);
  }
  for (const n of parId.values()) n.enfants.sort((a, b) => (a.page.modele === 'guide') - (b.page.modele === 'guide') || parDate(a, b));
  g.site.sort((a, b) => (b.page.id === 'accueil') - (a.page.id === 'accueil'));
  g.destinations.sort(parDate);
  g.autres.sort((a, b) => a.page.modele.localeCompare(b.page.modele) || a.page.titre.localeCompare(b.page.titre));
  if (orphelines.length) g.destinations.push({ page: { id: 'sans-destination', titre: t('ar_sans_destination'), modele: 'groupe', virtuel: true }, enfants: orphelines.sort(parDate) });
  /* ce qui est passé va dans un sous-dossier replié, en dernier ; rien à ranger sous un parent déjà passé */
  const auj = new Date().toISOString().slice(0, 10);
  const passe = n => !n.page.virtuel && (n.page.fin || n.page.date) && (n.page.fin || n.page.date) < auj;
  const plier = (liste, id, cle) => {
    const vieux = liste.filter(passe);
    if (!vieux.length) return liste;
    return [...liste.filter(n => !passe(n)), { page: { id: 'passes-' + id, titre: t(cle), modele: 'groupe', virtuel: true }, enfants: vieux }];
  };
  for (const n of parId.values()) if (!passe(n) && n.enfants.length) n.enfants = plier(n.enfants, n.page.id, n.page.modele === 'voyages' ? 'ar_passes_vo' : 'ar_passes_ev');
  g.destinations = plier(g.destinations, 'destinations', 'ar_passes_ev');
  g.voyages = plier(g.voyages, 'voyages', 'ar_passes_vo');
  return g;
}

/** Rayons de la vitrine (téléphone) : ce qui vient en premier est au milieu de l'écran, le dernier à sa gauche. */
const INFOS = new Set(['simple', 'commande']);
export function rayons(g) {
  const vrais = l => l.filter(n => !n.page.virtuel && n.page.statut !== 'archive');
  const parFin = (a, b) => String(a.page.fin || '9999').localeCompare(String(b.page.fin || '9999'));
  const tourner = l => (l.length > 2 ? [l.at(-1), ...l.slice(0, -1)] : l);
  const autres = vrais(g.autres);
  return [
    ['destinations', vrais(g.destinations).sort(parFin)],
    ['voyages', vrais(g.voyages).flatMap(n => [n, ...(n.page.modele === 'voyages' ? vrais(n.enfants) : [])])],
    ['pages', [...vrais(g.site), ...autres.filter(n => !INFOS.has(n.page.modele))]],
    ['infos', autres.filter(n => INFOS.has(n.page.modele))],
  ].filter(([, l]) => l.length).map(([cle, l]) => ({ cle, premier: l[0].page.id, noeuds: tourner(l) }));
}

export function compteEnfants(n) {
  const c = m => n.enfants.filter(x => x.page.modele === m).length;
  const parts = [];
  if (c('evenement')) parts.push(plur(c('evenement'), 'ar_soiree_1', 'ar_soirees'));
  if (c('guide')) parts.push(plur(c('guide'), 'ar_guide_1', 'ar_guides'));
  if (c('voyage')) parts.push(plur(c('voyage'), 'ar_sejour_1', 'ar_sejours'));
  if (c('reservation')) parts.push(plur(c('reservation'), 'ar_resa_1', 'ar_resas'));
  /* que du passé : on compte ce que contient son sous-dossier */
  return parts.join(' · ') || (n.enfants[0]?.page.virtuel ? compteEnfants(n.enfants[0]) : String(n.enfants.length));
}
