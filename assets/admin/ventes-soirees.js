// Page Ventes : tout ce qui parle d'une soirée. Ligne avec jauge par phase, panneau d'une soirée (résumé, phases, rythme,
// commandes et remboursements, e-mail aux acheteurs) et vue Soirées (par destination, rythme de l'édition, récap, voyages).
import { t, etendre, pct } from './i18n.js';
import { el } from './dom.js';
import { choisirEdition, rythme } from './ventes-dash-calc.js';
import { lignesRythme } from './ventes-graphes.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { argent, argentRond, nombre, jour, section, rang, barre, jauge, vide, deux } from './ventes-pieces.js';
import { recapSoirees } from './ventes-recap.js';

etendre({
  vs_reste: ['{r}, reste {n}', '{r}, {n} left'], vs_phase_prix: ['{r} à {p}', '{r} at {p}'], vs_complet: ['Complet', 'Sold out'],
  vs_vendus: ['{n} vendus', '{n} sold'], vs_vendus_1: ['1 vendu', '1 sold'], vs_rempli: ['rempli', 'full'], vs_encaisses: ['encaissés', 'collected'], vs_billets: ['billets', 'tickets'], vs_billets_1: ['billet', 'ticket'],
  vs_phases: ['Phases de prix', 'Price phases'], vs_epuisee: ['Épuisée', 'Sold out'], vs_en_vente: ['En vente', 'On sale'], vs_a_venir: ['À venir', 'Upcoming'],
  vs_rythme: ['Rythme', 'Pace'], vs_7j: ['Billets par jour, sur 7 jours', 'Tickets a day, over 7 days'], vs_fin: ['« {r} » finie dans', '“{r}” ends in'], vs_jours: ['{j} jours', '{j} days'], vs_jours_1: ['1 jour', '1 day'],
  vs_commandes: ['Commandes et remboursements', 'Orders and refunds'], vs_ecrire: ['Écrire aux acheteurs', 'Email the buyers'],
  vs_filtrer: ['Voir seulement ses ventes', 'See only its sales'],
  vs_vide: ['Aucune soirée pour ces filtres. Effacez un filtre pour les revoir.', 'No event for these filters. Clear a filter to see them again.'],
  vs_choix: ['Ouvrir une soirée ou un pass', 'Open an event or pass'], vs_choisir: ['Choisir dans la liste', 'Pick from the list'],
  vs_passees: ['Soirées passées', 'Past events'], vs_autres: ['Autres', 'Others'],
  vs_edition: ['{d} {a}, le rythme', '{d} {a}, the pace'], vs_edition_vide: ['Le rythme se dessine dès la première vente d’une édition datée.', 'The pace appears with the first sale of a dated edition.'],
  vs_ecart: ['À {j} jours du début : {n} billets, contre {m} l’an dernier ({e}).', '{j} days before the start: {n} tickets, versus {m} last year ({e}).'],
  vs_sans_prec: ['À {j} jours du début : {n} billets. Pas d’édition {a} à comparer.', '{j} days before the start: {n} tickets. No {a} edition to compare.'],
  vs_prevision: ['Au rythme des 14 derniers jours : environ {n} billets au premier jour.', 'At the pace of the last 14 days: about {n} tickets by day one.'],
  vs_capacite: ['Capacité : {n} billets.', 'Capacity: {n} tickets.'], vs_final: ['L’an dernier, {n} billets au total.', 'Last year, {n} tickets in total.'], vs_commencee: ['Édition commencée : {n} billets vendus.', 'Edition started: {n} tickets sold.'], vs_commencee_1: ['Édition commencée : 1 billet vendu.', 'Edition started: 1 ticket sold.'],
  vs_l_prev: ['Prévision', 'Forecast'], vs_l_cap: ['Capacité', 'Capacity'],
  vs_voyages: ['Voyages', 'Trips'], vs_resas: ['{n} réservations, {p} pers.', '{n} bookings, {p} ppl'], vs_resas_1: ['1 réservation, {p} pers.', '1 booking, {p} ppl'], vs_a_encaisser: ['reste {m}', '{m} left to pay'],
  vs_resas_t: ['Réservations des voyages', 'Trip bookings'], vs_afriskii: ['Ventes Afriskii', 'Afriskii sales'],
});

const signe = p => (p > 0 ? '+' : p < 0 ? '−' : '') + pct(Math.abs(p));
const lieuDate = (ctx, x) => [ctx.nomDest(x.destination), x.date ? jour(x.date) : ''].filter(Boolean).join(', ');

/** Bloc qui se déplie ; `charger(zone)` est appelé une seule fois, à la première ouverture. */
export function pli(cle, titre, charger, { ouvert = false, attrs = {} } = {}) {
  const zone = el('div', { class: 'vz-pli-corps' });
  const d = el('details', { class: 'vz-pli', 'data-vz-pli': cle, ...attrs }, el('summary', {}, el('span', { texte: titre })), zone);
  let lu = false;
  const lire = () => { if (d.open && !lu) { lu = true; charger(zone); } };
  d.addEventListener('toggle', lire);
  if (ouvert) { d.open = true; lire(); }
  return d;
}

export function ligneSoiree(ctx, x) {
  const enVente = x.releases.find(r => r.etat === 'en_vente'), devise = ctx.r.devise;
  const phase = !enVente ? (x.releases.length ? t('vs_complet') : '') : enVente.capacite ? t('vs_reste', { r: enVente.nom, n: nombre(enVente.capacite - enVente.vendus) }) : t('vs_phase_prix', { r: enVente.nom, p: argent(enVente.prix, devise) });
  return rang({ nom: x.nom, valeur: x.rempli == null ? t('vs_vendus', { n: nombre(x.vendus) }) : pct(Math.round(x.rempli * 100)), sous: lieuDate(ctx, x), sousDroite: phase,
    bas: jauge(x, ctx.couleur(x.destination)), faire: () => ctx.ouvrirSoiree(x.id), attrs: { 'data-vz-soiree': x.id } });
}

/** Panneau d'une soirée ; `email` : ouvre ses commandes, cherchées sur ce client (pour rembourser). */
export function panneauSoiree(ctx, id, { email = '' } = {}) {
  const x = ctx.toutesLignes().find(l => l.id === id), e = ctx.evenements.find(y => y.id === id), cat = ctx.catalogue.find(y => y.id === id), devise = ctx.r.devise;
  if (!x && !e && !cat) return;
  const s = x || { id, nom: e?.nom || cat.name, date: e?.date, destination: e?.destination, releases: [], vendus: 0, encaisse: 0, rempli: null, enCours: null };
  const trio = [[argentRond(s.encaisse, devise), 'vs_encaisses'], [nombre(s.vendus), 'vs_billets'], s.rempli == null ? null : [pct(Math.round(s.rempli * 100)), 'vs_rempli']].filter(Boolean);
  const couleur = ctx.couleur(s.destination);
  ouvrirPanneau({ titre: s.nom, sous: lieuDate(ctx, s) || cat?.date, cle: 'soiree:' + id },
    el('dl', { class: 'vz-trio' }, ...trio.map(([v, k]) => el('div', {}, el('dt', { texte: t(k, { n: v }) }), el('dd', { texte: v })))),
    s.releases.length ? el('section', {}, el('h3', { texte: t('vs_phases') }), ...s.releases.map(r => rang({ nom: `${r.nom}, ${argent(r.prix, devise)}`, valeur: r.capacite == null ? nombre(r.vendus) : `${nombre(r.vendus)} / ${nombre(r.capacite)}`,
      sous: t('vs_' + r.etat), bas: r.capacite ? barre(r.vendus, r.capacite, couleur) : null, attrs: { 'data-vz-phase': r.nom } }))) : null,
    s.enCours ? el('section', {}, el('h3', { texte: t('vs_rythme') }), rang({ nom: t('vs_7j'), valeur: nombre(s.enCours.parJour) }),
      s.enCours.joursRestants ? rang({ nom: t('vs_fin', { r: s.enCours.nom }), valeur: t('vs_jours', { j: nombre(s.enCours.joursRestants) }) }) : null) : null,
    el('div', {}, pli('commandes', t('vs_commandes'), z => ctx.detail.commandes(z, id, email), { ouvert: !!email }), pli('email', t('vs_ecrire'), z => ctx.detail.email(z, id))),
    !e ? null : el('button', { type: 'button', class: 'vz-bt', 'data-vz-filtrer-soiree': id, texte: t('vs_filtrer'), onclick: () => ctx.voirSoiree(id) }));
}

function blocRythme(ctx) {
  const commandes = ctx.rToutes.commandes.filter(c => c.type !== 'voyage'), dest = ctx.f.destination;
  const edition = choisirEdition(ctx.evenements, commandes, { destination: dest && dest !== 'voyages' ? dest : '' });
  const x = edition ? rythme(ctx.evenements, commandes, { ...edition, auj: ctx.auj }) : null;
  const titre = ctx.nom('bloc.rythme', x ? t('vs_edition', { d: ctx.nomDest(x.destination), a: edition.annee }) : t('vs_rythme'));
  if (!x) return section('rythme', titre, {}, vide(t('vs_edition_vide')));
  const prec = String(Number(edition.annee) - 1), avenir = x.jAujourdhui > 0;
  const lire = [
    !avenir ? t('vs_commencee', { n: nombre(x.vendus) }) : x.precedente ? t('vs_ecart', { j: x.jAujourdhui, n: nombre(x.vendus), m: nombre(x.precedenteAuJour), e: x.ecart == null ? '—' : signe(x.ecart) }) : t('vs_sans_prec', { j: x.jAujourdhui, n: nombre(x.vendus), a: prec }),
    avenir ? t('vs_prevision', { n: nombre(x.prevision) }) : null,
    x.capacite ? t('vs_capacite', { n: nombre(x.capacite) }) : null,
    x.precedenteFinale != null ? t('vs_final', { n: nombre(x.precedenteFinale) }) : null].filter(Boolean);
  const cle = (classe, texte) => el('li', {}, el('span', { class: classe, 'aria-hidden': 'true' }), el('span', { texte }));
  return section('rythme', titre, {}, el('div', { class: 'vz-rythme' },
    el('div', {}, el('ul', { class: 'mka-vd-legende', role: 'list' }, cle('mka-vd-pastille mka-vd-c1', edition.annee), x.precedente ? cle('mka-vd-pastille mka-vd-c2', prec) : null, avenir ? cle('mka-vd-tiret', t('vs_l_prev')) : null, x.capacite ? cle('mka-vd-tiret mka-vd-tiret--cap', t('vs_l_cap')) : null),
      lignesRythme([{ points: x.actuelle.points, classe: 'mka-vd-c1' }, ...(x.precedente ? [{ points: x.precedente.points, classe: 'mka-vd-c2' }] : [])], { capacite: x.capacite, prevision: avenir ? x.prevision : null, jAujourdhui: x.jAujourdhui, format: nombre, resume: lire.join(' ') })),
    el('ul', { class: 'vz-savoir', role: 'list', 'data-vz-lire': true }, ...lire.map(l => el('li', { texte: l })))));
}

/* tout le catalogue, y compris une soirée sans vente directe : ses acheteurs peuvent venir d'un pass */
function choixSoiree(ctx) {
  if (!ctx.catalogue.length) return null;
  const s = el('select', { id: 've-soiree' }, el('option', { value: '', texte: t('vs_choisir') }), ...ctx.catalogue.map(e => el('option', { value: e.id, texte: [e.name, e.date].filter(Boolean).join(', ') })));
  s.addEventListener('change', () => { const id = s.value; s.value = ''; if (id) ctx.ouvrirSoiree(id); });
  return el('div', { class: 'mka-champ vz-choix-s' }, el('label', { for: 've-soiree', texte: t('vs_choix') }), s);
}

function blocVoyages(ctx) {
  const n = ctx.r.arbre.find(a => a.id === 'voyages');
  return section('voyages', ctx.nom('bloc.voyages', t('vs_voyages')), { point: ctx.couleur('voyages'), droite: n ? argentRond(n.encaisse[ctx.r.devise] || 0, ctx.r.devise) : '' },
    n ? deux(...n.enfants.map(s => rang({ nom: s.nom, valeur: argent(s.encaisse[ctx.r.devise] || 0, ctx.r.devise), sous: t('vs_resas', { n: nombre(s.commandes), p: nombre(s.personnes) }), sousDroite: s.reste ? t('vs_a_encaisser', { m: argent(s.reste, ctx.r.devise) }) : '' }))) : null,
    ctx.plis.voyages, ctx.plis.afriskii);
}

export function vueSoirees(ctx) {
  const { vu, r, auj } = ctx, lignes = vu('bloc.remplissage') ? ctx.lignes() : [];
  const avenir = lignes.filter(x => !x.date || x.date >= auj), passees = lignes.filter(x => x.date && x.date < auj).reverse();
  const ids = [...(ctx.donnees.destinations || []).map(d => d.id)];
  const groupes = [...ids, ...new Set(avenir.map(x => x.destination).filter(d => !ids.includes(d)))].map(d => [d, avenir.filter(x => x.destination === d)]).filter(([, l]) => l.length);
  const sansSoirees = ctx.f.type === 'voyage' || ctx.f.destination === 'voyages';
  const sansVoyages = ctx.f.evenement || (ctx.f.type && ctx.f.type !== 'voyage') || (ctx.f.destination && ctx.f.destination !== 'voyages');
  return [
    ...groupes.map(([d, l]) => section('dest-' + (d || 'autres'), ctx.nomDest(d) || t('vs_autres'), { point: ctx.couleur(d), droite: argentRond(r.arbre.find(a => a.id === d)?.encaisse[r.devise] || 0, r.devise), attrs: { 'data-vz-groupe': d || 'autres' } }, deux(...l.map(x => ligneSoiree(ctx, x))))),
    vu('bloc.remplissage') && !lignes.length && !sansSoirees ? vide(t('vs_vide')) : null,
    passees.length ? pli('passees', `${t('vs_passees')} (${nombre(passees.length)})`, z => z.append(deux(...passees.map(x => ligneSoiree(ctx, x))))) : null,
    sansSoirees ? null : choixSoiree(ctx),
    vu('bloc.rythme') && !sansSoirees ? blocRythme(ctx) : null,
    vu('bloc.soirees') ? recapSoirees(ctx) : null,
    vu('bloc.voyages') && !sansVoyages ? blocVoyages(ctx) : null,
  ];
}
