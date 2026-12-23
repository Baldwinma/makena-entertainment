// Ventes, onglet Dashboard : chiffres clés animés, encaissé dans le temps (fenêtre glissée = période),
// par destination / type / meilleures ventes, remplissage par release (détail à droite), où se fait l'encaissé
// (anneaux qui filtrent), rythme vs édition précédente (avec lecture à droite), quand les gens achètent,
// codes promo et ambassadeurs (part par type, commandes liées), puis le récapitulatif année > destination > type.
// Calculs purs dans ventes-dash-calc.js ; le cadre (filtres, onglets, personnalisation) est ventes-tableau.js.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { nombre } from './apercu.js';
import { compteur, miniCourbe, courbeEncaisse, anneaux as dessinAnneaux, anneauSimple, lignesRythme } from './ventes-graphes.js';
import { serieJour, ouvertures, remplissage, anneaux, choisirEdition, rythme, chaleur, creneau, codesPromo } from './ventes-dash-calc.js';

etendre({
  vd_t_rembourse: ['Remboursé', 'Refunded'], vd_court_billets: ['Billets', 'Tickets'], vd_court_panier: ['Panier moy.', 'Avg. order'],
  vd_vs: ['{p} vs période précédente', '{p} vs previous period'],
  vd_rembourse_part: ['{p} de l’encaissé', '{p} of collected'],
  vd_courbe_aide: ['Glissez sur la courbe pour choisir une période. Repères : ouverture des releases.', 'Drag across the curve to pick a period. Markers: release openings.'],
  vd_fenetre: ['Période : {du} – {au}', 'Period: {du} – {au}'], vd_fenetre_retirer: ['Retirer la période', 'Clear the period'],
  vd_par_destination: ['Par destination', 'By destination'], vd_par_type: ['Par type', 'By type'], vd_meilleures: ['Top ventes', 'Top sellers'],
  vd_clic_filtre: ['Touchez une destination pour filtrer tout le tableau.', 'Tap a destination to filter the whole board.'],
  vd_total_dest: ['Total : {m} sur {n} destinations', 'Total: {m} across {n} destinations'],
  vd_type_pass: ['Pass', 'Passes'], vd_type_soiree: ['Events', 'Events'], vd_type_voyage: ['Group trips', 'Group trips'],
  vd_remb_periode: ['Remboursements de la période', 'Refunds in this period'],
  vd_remb_detail: ['{n} commandes · {p} de l’encaissé', '{n} orders · {p} of collected'],
  vd_remb_aide: ['D’après les billets annulés après un remboursement.', 'From tickets cancelled after a refund.'],
  vd_c_billet: ['Billet', 'Ticket'], vd_c_vendus: ['Vendus', 'Sold'], vd_c_encaisse: ['Encaissé', 'Collected'],
  vd_remplissage: ['Remplissage', 'Fill'],
  vd_remplissage_aide: ['Billets vendus depuis l’ouverture, release par release, jusqu’à la capacité. Touchez un event pour son détail.', 'Tickets sold since opening, release by release, up to capacity. Tap an event for its detail.'],
  vd_rempli: ['{p} rempli', '{p} full'], vd_sans_cap: ['capacité libre', 'no cap'],
  vd_epuisee: ['Épuisée', 'Sold out'], vd_en_vente: ['En vente', 'On sale'], vd_a_venir: ['À venir', 'Upcoming'],
  vd_detail_vide: ['Choisissez un event à gauche pour voir ses releases.', 'Pick an event on the left to see its releases.'],
  vd_c_release: ['Release', 'Release'], vd_c_prix: ['Prix', 'Price'], vd_c_vendus_cap: ['Vendus / cap.', 'Sold / cap.'], vd_c_etat: ['État', 'Status'],
  vd_rythme_release: ['{r} : {n} billets par jour sur 7 jours', '{r}: {n} tickets a day over 7 days'],
  vd_rythme_epuise: ['À ce rythme, épuisée dans {j} jours.', 'At this pace, sold out in {j} days.'],
  vd_ouvrir_commandes: ['Voir les commandes et rembourser', 'See orders and refund'],
  vd_remplissage_vide: ['Aucun event avec des ventes ou à venir pour ces filtres.', 'No event with sales or upcoming for these filters.'],
  vd_anneaux: ['Répartition', 'Breakdown'],
  vd_anneaux_aide: ['Anneau intérieur : destinations ; puis types ; puis billets. Touchez un arc pour filtrer.', 'Inner ring: destinations; then types; then tickets. Tap an arc to filter.'],
  vd_tout: ['Tout', 'All'], vd_anneaux_vide: ['Aucun encaissement pour ces filtres.', 'Nothing collected for these filters.'],
  vd_rythme: ['Rythme', 'Pace'], vd_rythme_vs: ['Rythme vs {a}', 'Pace vs {a}'],
  vd_rythme_titre: ['{d} {a} : billets cumulés avant le 1er jour', '{d} {a}: cumulative tickets before day one'],
  vd_lire: ['En bref', 'In short'],
  vd_lire_ecart: ['À J-{j}, {n} billets vendus contre {m} l’an dernier ({e}).', 'At D-{j}, {n} tickets sold versus {m} last year ({e}).'],
  vd_lire_sans_prec: ['À J-{j}, {n} billets vendus. Pas d’édition {a} à comparer.', 'At D-{j}, {n} tickets sold. No {a} edition to compare.'],
  vd_lire_prev: ['Au rythme des 14 derniers jours : environ {n} billets au 1er jour.', 'At the last 14 days’ pace: about {n} tickets by day one.'],
  vd_lire_cap: ['Capacité de l’édition : {n} billets.', 'Edition capacity: {n} tickets.'],
  vd_lire_final: ['L’an dernier, {n} billets au total.', 'Last year, {n} tickets in total.'],
  vd_lire_passe: ['Édition commencée : {n} billets vendus.', 'Edition started: {n} tickets sold.'],
  vd_rythme_vide: ['Pas d’édition datée à suivre pour ces filtres.', 'No dated edition to follow for these filters.'],
  vd_prevision: ['Prévision', 'Forecast'], vd_capacite: ['Capacité', 'Capacity'],
  vd_chaleur: ['Heures d’achat', 'Buying hours'],
  vd_chaleur_aide: ['Commandes par jour et par heure (heure de cet appareil). Touchez une case pour ses commandes.', 'Orders by day and hour (this device’s time). Tap a cell for its orders.'],
  vd_creneau: ['{j}, {h} h : {n} commandes', '{j}, {h} h: {n} orders'],
  vd_moins: ['moins', 'fewer'], vd_plus: ['plus', 'more'],
  vd_codes: ['Ambassadeurs et codes', 'Ambassadors and codes'],
  vd_sources: ['Par source', 'By source'], vd_sources_aide: ['Encaissé selon la pub ou le lien qui a amené l\'acheteur (utm_source). Direct : aucune source connue.', 'Revenue by the ad or link that brought the buyer (utm_source). Direct: no known source.'],
  vd_invits: ['Liens d’invitation', 'Invite links'], vd_invits_aide: ['Soirées achetées par les amis avec le lien de chaque acheteur, et codes de soirée offerte gagnés (Réglages › Invitations). Toutes périodes.', 'Nights bought by friends with each buyer’s link, and free-night codes earned (Settings › Invites). All time.'],
  vd_invit_ligne: ['{n} soirées · {c} codes', '{n} nights · {c} codes'], vd_invits_vide: ['Aucune soirée achetée avec un lien d’invitation.', 'No night bought with an invite link yet.'],
  vd_source_direct: ['Direct', 'Direct'], vd_sources_vide: ['Aucune commande sur cette période.', 'No orders in this period.'],
  vd_codes_aide: ['Classés par encaissé. Touchez une ligne pour ses commandes et sa part par type.', 'Ranked by collected. Tap a row for its orders and split by type.'],
  vd_c_rang: ['#', '#'], vd_c_code: ['Code', 'Code'], vd_c_qui: ['Ambassadeur', 'Ambassador'], vd_c_utilises: ['Utilisés', 'Used'], vd_c_remise: ['Remise', 'Discount'],
  vd_code_promo: ['Code promo', 'Promo code'],
  vd_etat_actif: ['Actif', 'Active'], vd_etat_expire: ['Expiré', 'Expired'], vd_etat_epuise: ['Plafond atteint', 'Cap reached'], vd_etat_inactif: ['Désactivé', 'Off'],
  vd_codes_vide: ['Aucun code utilisé pour ces filtres.', 'No code used for these filters.'],
  vd_part_type: ['Part par type', 'Split by type'], vd_part_de: ['Code {c}', 'Code {c}'], vd_tous_codes: ['Tous les codes', 'All codes'],
  vd_liees: ['Commandes liées', 'Linked orders'], vd_liees_vide: ['Aucune commande.', 'No orders.'],
  vd_tout_voir: ['Toutes les commandes du code', 'All orders for this code'],
  vd_vues: ['Vues du tableau de bord', 'Dashboard views'], vd_vue_apercu: ['Vue d’ensemble', 'Overview'], vd_vue_remplissage: ['Remplissage et rythme', 'Fill and pace'],
  vd_vue_visiteurs: ['Visiteurs', 'Visitors'],
  vd_vue_ou: ['Où et quand', 'Where and when'], vd_vue_codes: ['Codes promo', 'Promo codes'], vd_vue_recap: ['Récap par année', 'Yearly recap'],
  vd_voir_chiffres: ['Voir les chiffres', 'See the figures'], vd_c_jour: ['Période', 'Period'],
});

const DEST_MAX = 5;
const TYPES = ['pass', 'soiree', 'voyage'];
const couleurType = type => 'ad-vd-c' + (TYPES.indexOf(type) + 1 || 0);
const pourcent = (x, total) => (total ? Math.round(x / total * 100) : 0) + ' %';
const signe = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + ' %';

/**
 * ctx : { donnees, r, rToutes, rPrec, f, poser(changements), vu(cle), nom(cle, defaut), argent(c, devise), court(c), jourCourt(iso),
 *         ouvrir(idSoiree), voirCommandes(changements), recap(r), auj, etat (gardé d'un rendu à l'autre), evenements (prix convertis) }
 */
export function dashboard(ctx) {
  const { r, vu, etat } = ctx;
  const vues = [
    ['apercu', () => [tuilesKpi(ctx), vu('bloc.courbe') ? blocCourbe(ctx) : null, grille3(ctx)]],
    ['visiteurs', () => [ctx.visiteurs ? ctx.visiteurs() : null]],
    ['remplissage', () => [vu('bloc.remplissage') ? blocRemplissage(ctx) : null, vu('bloc.rythme') ? blocRythme(ctx) : null]],
    ['ou', () => [vu('bloc.anneaux') ? blocAnneaux(ctx) : null, vu('bloc.chaleur') ? blocChaleur(ctx) : null]],
    ['codes', () => [vu('bloc.codes') ? blocCodes(ctx) : null, vu('bloc.sources') ? blocSources(ctx) : null, vu('bloc.invits') ? blocInvits(ctx) : null]],
    ['recap', () => [vu('bloc.soirees') ? ctx.recap(r) : null]],
  ].map(([cle, f]) => [cle, f().filter(Boolean)]).filter(([, blocs]) => blocs.length);
  numeroter(vues.flatMap(([, blocs]) => blocs));
  if (!vues.some(([cle]) => cle === etat.vue)) etat.vue = vues[0]?.[0] || 'apercu';
  const bulle = el('span', { class: 'ad-vd-vues-bulle', 'aria-hidden': 'true' });
  const placer = () => {
    const b = nav.querySelector('[aria-pressed=true]');
    if (!b) return;
    bulle.style.width = b.offsetWidth + 'px';
    bulle.style.transform = `translateX(${b.offsetLeft}px)`;
    if (b.scrollIntoView && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, b.offsetLeft - 16);
  };
  const corps = el('div', { class: 'ad-vd-vue', id: 'vd-vue', 'aria-live': 'off' });
  /* bloc lu à la demande (Visiteurs) */
  const chargerVue = cle => vues.find(([k]) => k === cle)?.[1].forEach(b => b.charger?.());
  const montrer = cle => {
    etat.vue = cle;
    nav.querySelectorAll('[data-vd-vue]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vdVue === cle)));
    corps.replaceChildren(...vues.find(([k]) => k === cle)[1]);
    corps.dataset.vdMontre = cle;
    chargerVue(cle);
    placer();
  };
  const nav = el('div', { class: 'ad-vd-vues', role: 'group', 'aria-label': t('vd_vues') }, bulle,
    ...vues.map(([cle]) => el('button', { type: 'button', class: 'ad-vd-vues-bt', 'data-vd-vue': cle, 'aria-pressed': String(cle === etat.vue), 'aria-controls': 'vd-vue', texte: t('vd_vue_' + cle), onclick: () => montrer(cle) })));
  corps.replaceChildren(...vues.find(([k]) => k === etat.vue)?.[1] || []);
  corps.dataset.vdMontre = etat.vue;
  chargerVue(etat.vue);
  requestAnimationFrame(placer);
  if (!placer.ecoute) { placer.ecoute = true; addEventListener('resize', () => document.querySelector('.ad-vd-vues') && placer()); }
  return el('div', { class: 'ad-vd', 'data-vd': true }, vues.length > 1 ? nav : null, corps);
}

/* titres numérotés 01, 02… dans l'ordre des vues (la numérotation continue d'une vue à l'autre) */
function numeroter(blocs) {
  let n = 0;
  for (const b of blocs) for (const h of [b, ...b.querySelectorAll('*')].filter(x => x.matches('.ad-vd-bloc, .ad-vt-bloc')).map(x => x.querySelector('h3'))) {
    if (!h || h.querySelector('.ad-vd-num')) continue;
    h.prepend(el('span', { class: 'ad-vd-num', 'aria-hidden': 'true', texte: String(++n).padStart(2, '0') }));
  }
}

const carte = (cle, titre, aide, ...corps) => el('section', { class: 'ad-carte ad-vd-bloc', ['data-vd-' + cle]: true, 'aria-labelledby': 'vd-' + cle + '-t' },
  el('div', { class: 'ad-vd-tete' }, el('h3', { id: 'vd-' + cle + '-t', texte: titre }), aide ? el('p', { class: 'ad-aide', texte: aide }) : null), ...corps);

/* titres des tuiles sur une seule ligne au téléphone (4 par ligne) : libellés courts, libellé complet au survol */
const COURT = { billets: 'vd_court_billets', panier: 'vd_court_panier' };
function tuilesKpi(ctx) {
  const { r, rPrec, vu, nom } = ctx;
  const d = r.devise;
  /* sur téléphone, 4 tuiles par ligne : montants abrégés (11,7 k €), montant exact au survol / lecteur d'écran */
  const tel = matchMedia('(max-width: 599.98px)').matches;
  const argent = tel ? (v, dv) => (Math.abs(v) >= 100000 ? ctx.court : ctx.argent)(v, dv) : ctx.argent;
  const enc = r.totaux.encaisse[d] || 0;
  const rembourse = r.commandes.reduce((a, c) => a + (Number(c.rembourse) || 0), 0);
  const jours = r.parJour.length ? [r.parJour[0].jour, ctx.f.au || r.parJour.at(-1).jour] : ['', ''];
  const serie = fn => serieJour(r.commandes.filter(c => String(c.devise || d).toLowerCase() === d), jours[0], jours[1], fn);
  const prec = rPrec ? { encaisse: rPrec.totaux.encaisse[d] || 0, billets: rPrec.totaux.billets, commandes: rPrec.totaux.commandes, panier: rPrec.totaux.panier } : null;
  const evol = cle => {
    if (!prec || !prec[cle]) return null;
    const v = { encaisse: enc, billets: r.totaux.billets, commandes: r.totaux.commandes, panier: r.totaux.panier }[cle];
    return t('vd_vs', { p: signe(Math.round((v - prec[cle]) / prec[cle] * 100)) });
  };
  const liste = [
    { cle: 'encaisse', l: 've_t_encaisse', v: enc, f: v => argent(v, d), s: evol('encaisse'), serie: serie(c => c.montant) },
    { cle: 'billets', l: 've_t_billets', v: r.totaux.billets, f: nombre, s: evol('billets'), serie: serie(c => c.quantite) },
    { cle: 'commandes', l: 've_t_commandes', v: r.totaux.commandes, f: nombre, s: evol('commandes'), serie: serie(() => 1) },
    { cle: 'panier', l: 've_t_panier', v: r.totaux.panier, f: v => argent(v, d), s: evol('panier'), serie: null },
    { cle: 'rembourse', l: 'vd_t_rembourse', v: rembourse, f: v => argent(v, d), s: enc ? t('vd_rembourse_part', { p: (Math.round(rembourse / enc * 1000) / 10).toLocaleString() + ' %' }) : null, serie: serie(c => c.rembourse) },
  ].filter(x => vu('tuile.' + x.cle));
  if (!liste.length) return null;
  return el('div', { class: 'ad-vd-kpis', 'data-vd-kpis': true }, ...liste.map(x => el('div', { class: 'ad-vd-kpi', 'data-tuile': x.cle },
    el('p', { class: 'ad-stat-l', title: tel ? nom('tuile.' + x.cle, t(x.l)) : null, texte: nom('tuile.' + x.cle, t(tel && COURT[x.cle] ? COURT[x.cle] : x.l)) }),
    compteur(el('p', { class: 'ad-vd-kpi-v', title: tel && x.f !== nombre ? ctx.argent(x.v, d) : null }), x.v, x.f),
    x.s ? el('p', { class: 'ad-vd-kpi-s', texte: x.s }) : null,
    x.serie ? miniCourbe(x.serie) : null)));
}

function blocCourbe(ctx) {
  const { r, f, poser, argent, court, jourCourt, nom } = ctx;
  const titre = nom('bloc.courbe', t('vt_h_' + r.pas));
  const debut = r.parJour[0]?.jour || '', fin = r.parJour.at(-1)?.jour || '';
  const reps = r.pas === 'jour' ? ouvertures(r.commandes).filter(o => o.jour >= debut && o.jour <= fin) : [];
  const total = r.parJour.reduce((a, j) => a + j.valeur, 0);
  const { graphe, info } = courbeEncaisse(r.parJour, {
    format: (v, axe) => (axe ? court(v, r.devise) : argent(v, r.devise)), jourCourt, reperes: reps,
    resume: `${titre} : ${argent(total, r.devise)}`,
    fenetre: f.periode === 'perso' && f.du ? { du: f.du, au: f.au } : null,
    surFenetre: (du, au) => poser({ periode: 'perso', du, au }),
  });
  const puce = f.periode === 'perso' && f.du ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-vd-puce', 'data-vd-fenetre': true, 'aria-label': t('vd_fenetre_retirer'),
    texte: t('vd_fenetre', { du: jourCourt(f.du), au: jourCourt(f.au) }) + ' ×', onclick: () => poser({ periode: 'tout', du: '', au: '' }) }) : null;
  const table = el('details', { class: 'ad-details ad-vd-table-vue' }, el('summary', { texte: t('vd_voir_chiffres') }),
    el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--donnees' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col', texte: t('vd_c_jour') }), el('th', { scope: 'col', texte: t('vd_c_encaisse') }))),
      el('tbody', {}, ...r.parJour.filter(j => j.valeur).reverse().map(j => el('tr', {}, el('td', { texte: jourCourt(j.jour) }), el('td', { texte: argent(j.valeur, r.devise) })))))));
  return el('section', { class: 'ad-carte ad-vd-bloc', 'data-vd-courbe': true, 'aria-labelledby': 'vd-courbe-t' },
    el('div', { class: 'ad-vd-tete ad-vd-tete--ligne' }, el('h3', { id: 'vd-courbe-t', texte: titre }), info, puce),
    el('p', { class: 'ad-aide', texte: t('vd_courbe_aide') }), graphe, table);
}

function grille3(ctx) {
  const { r, vu, nom, argent, f, poser } = ctx;
  const racine = anneaux(r.commandes, ctx.evenements, ctx.donnees.destinations || []);
  const ordre = [...(ctx.donnees.destinations || []).map(d => d.id), 'voyages'];
  const couleurDest = id => { const i = ordre.indexOf(id); return i >= 0 && i < DEST_MAX ? 'ad-vd-c' + (i + 1) : 'ad-vd-c0'; };
  const blocs = [];
  if (vu('bloc.destinations')) {
    const max = Math.max(1, ...racine.enfants.map(d => d.valeur));
    blocs.push(carte('destinations', nom('bloc.destinations', t('vd_par_destination')), t('vd_clic_filtre'),
      racine.enfants.length ? el('ul', { class: 'ad-vd-barres', role: 'list' }, ...racine.enfants.map(d => el('li', {},
        el('button', { type: 'button', class: 'ad-vd-barre-bt', 'data-vd-dest': d.id, 'aria-pressed': String(f.destination === d.id),
          onclick: () => poser({ destination: f.destination === d.id ? '' : d.id, evenement: '' }) },
          el('span', { class: 'ad-vd-barre-n' }, el('span', { texte: d.nom }), el('span', { class: 'ad-num', texte: argent(d.valeur, r.devise) })),
          el('span', { class: 'ad-vd-barre-fond', 'aria-hidden': 'true' }, el('span', { class: 'ad-vd-barre ' + couleurDest(d.id), style: `width:${Math.max(2, d.valeur / max * 100)}%` }))))))
        : el('p', { class: 'ad-vide', texte: t('vd_anneaux_vide') }),
      racine.enfants.length ? el('p', { class: 'ad-vd-pied', texte: t('vd_total_dest', { m: argent(racine.valeur, r.devise), n: racine.enfants.length }) }) : null));
  }
  if (vu('bloc.types')) {
    const parType = Object.fromEntries(TYPES.map(ty => [ty, 0]));
    racine.enfants.forEach(d => d.enfants.forEach(ty => { parType[ty.id] = (parType[ty.id] || 0) + ty.valeur; }));
    const total = racine.valeur;
    const remb = r.commandes.filter(c => Number(c.rembourse) > 0);
    const montantRemb = remb.reduce((a, c) => a + c.rembourse, 0);
    blocs.push(carte('types', nom('bloc.types', t('vd_par_type')), null,
      el('div', { class: 'ad-vd-pile', role: 'img', 'aria-label': TYPES.map(ty => `${t('vd_type_' + ty)} ${pourcent(parType[ty], total)}`).join(', ') },
        ...TYPES.filter(ty => parType[ty]).map(ty => el('span', { class: 'ad-vd-pile-s ' + couleurType(ty), style: `flex-grow:${parType[ty]}` }))),
      el('ul', { class: 'ad-vd-legende', role: 'list' }, ...TYPES.filter(ty => parType[ty] || ty !== 'voyage').map(ty => el('li', {},
        el('span', { class: 'ad-vd-pastille ' + couleurType(ty), 'aria-hidden': 'true' }),
        el('span', { texte: `${t('vd_type_' + ty)} · ${argent(parType[ty], r.devise)} · ${pourcent(parType[ty], total)}` })))),
      el('div', { class: 'ad-vd-remb', 'data-vd-remb': true },
        el('p', { class: 'ad-stat-l', texte: t('vd_remb_periode') }),
        el('p', { class: 'ad-vd-kpi-v', texte: argent(montantRemb, r.devise) }),
        el('p', { class: 'ad-vd-kpi-s', texte: t('vd_remb_detail', { n: nombre(remb.length), p: total ? (Math.round(montantRemb / total * 1000) / 10).toLocaleString() + ' %' : '0 %' }) }),
        el('p', { class: 'ad-aide', texte: t('vd_remb_aide') }))));
  }
  if (vu('bloc.meilleures')) {
    const parBillet = new Map();
    for (const c of r.commandes) {
      const id = c.type === 'voyage' ? 'v:' + c.soiree : c.evenement || c.soiree;
      const e = ctx.evenements.find(x => x.id === c.evenement);
      const x = parBillet.get(id) || { id, nom: e?.nom || c.soiree || '—', dest: c.type === 'voyage' ? t('vd_type_voyage') : (ctx.donnees.destinations || []).find(d => d.id === e?.destination)?.nom || '', vendus: 0, encaisse: 0, evenement: c.type === 'voyage' ? '' : c.evenement };
      x.vendus += Number(c.quantite) || 0; x.encaisse += Number(c.montant) || 0;
      parBillet.set(id, x);
    }
    const top = [...parBillet.values()].sort((a, b) => b.encaisse - a.encaisse).slice(0, 5);
    blocs.push(carte('meilleures', nom('bloc.meilleures', t('vd_meilleures')), null,
      top.length ? el('div', { class: 'ad-vd-table' }, el('table', { class: 'ad-table ad-vd-t' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', texte: t('vd_c_billet') }), el('th', { scope: 'col', class: 'ad-num', texte: t('vd_c_vendus') }), el('th', { scope: 'col', class: 'ad-num', texte: t('vd_c_encaisse') }))),
        el('tbody', {}, ...top.map(x => el('tr', { 'data-vd-top': x.id },
          el('th', { scope: 'row' }, x.evenement ? el('button', { type: 'button', class: 'ad-vd-lien', onclick: () => poser({ evenement: x.evenement }), texte: x.nom }) : el('span', { texte: x.nom }), x.dest ? el('span', { class: 'ad-vd-sous', texte: '' + x.dest }) : null),
          el('td', { class: 'ad-num', texte: nombre(x.vendus) }), el('td', { class: 'ad-num', texte: argent(x.encaisse, r.devise) }))))))
        : el('p', { class: 'ad-vide', texte: t('vd_anneaux_vide') })));
  }
  return blocs.length ? el('div', { class: 'ad-vd-trio' }, ...blocs) : null;
}

function blocRemplissage(ctx) {
  const { rToutes, argent, jourCourt, etat, nom, auj } = ctx;
  const lignes = remplissage(ctx.evenementsFiltres, rToutes.commandes.filter(c => c.type !== 'voyage'), { auj });
  if (!lignes.some(l => l.id === etat.event)) etat.event = '';
  const nomDest = id => (ctx.donnees.destinations || []).find(d => d.id === id)?.nom || '';
  const detail = el('aside', { class: 'ad-vd-detail', 'data-vd-detail': true, 'aria-live': 'polite', tabindex: '-1' });
  const dessinerDetail = () => {
    const x = lignes.find(l => l.id === etat.event);
    if (!x) { detail.replaceChildren(el('p', { class: 'ad-vide', texte: t('vd_detail_vide') })); return; }
    detail.replaceChildren(
      el('h4', { texte: x.nom }), el('p', { class: 'ad-vd-sous', texte: [nomDest(x.destination), x.date ? jourCourt(x.date) : ''].filter(Boolean).join(' · ') }),
      el('div', { class: 'ad-vd-mini' },
        el('div', {}, el('p', { class: 'ad-stat-l', texte: t('vd_c_vendus') }), el('p', { class: 'ad-vd-kpi-v', texte: x.capacite ? `${nombre(x.vendus)} / ${nombre(x.capacite)}` : nombre(x.vendus) })),
        el('div', {}, el('p', { class: 'ad-stat-l', texte: t('vd_c_encaisse') }), el('p', { class: 'ad-vd-kpi-v', texte: argent(x.encaisse, ctx.r.devise) }))),
      x.releases.length ? el('div', { class: 'ad-vd-table' }, el('table', { class: 'ad-table ad-vd-t' },
        el('thead', {}, el('tr', {}, ...['vd_c_release', 'vd_c_prix', 'vd_c_vendus_cap', 'vd_c_etat'].map((k, i) => el('th', { scope: 'col', class: i === 1 ? 'ad-num ad-vd-hors-tel' : i === 2 ? 'ad-num' : null, texte: t(k) })))),
        el('tbody', {}, ...x.releases.map(rl => el('tr', { 'data-vd-release': rl.nom },
          el('th', { scope: 'row', texte: rl.nom }), el('td', { class: 'ad-num ad-vd-hors-tel', texte: argent(rl.prix, ctx.r.devise) }),
          el('td', { class: 'ad-num', texte: rl.capacite == null ? nombre(rl.vendus) : `${nombre(rl.vendus)} / ${nombre(rl.capacite)}` }),
          el('td', {}, el('span', { class: 'ad-vd-etat ad-vd-etat--' + rl.etat, texte: t('vd_' + rl.etat) }))))))) : null,
      x.enCours ? el('p', { class: 'ad-vd-rythme-l', texte: t('vd_rythme_release', { r: x.enCours.nom, n: x.enCours.parJour.toLocaleString() }) + (x.enCours.joursRestants ? ' ' + t('vd_rythme_epuise', { j: nombre(x.enCours.joursRestants) }) : '') }) : null,
      ctx.ouvrir ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vd-ouvrir': x.id, texte: t('vd_ouvrir_commandes'), onclick: () => ctx.ouvrir(x.id) }) : null);
  };
  const choisir = (id, bouton) => {
    etat.event = id;
    liste.querySelectorAll('[data-vd-event]').forEach(b => b.setAttribute('aria-pressed', String(b === bouton)));
    dessinerDetail();
    if (matchMedia('(max-width: 1099.98px)').matches) detail.scrollIntoView({ behavior: ctx.mouvementReduit() ? 'auto' : 'smooth', block: 'nearest' });
  };
  const barre = x => {
    const total = x.capacite || Math.max(1, x.vendus);
    return el('span', { class: 'ad-vd-jauge', 'aria-hidden': 'true' }, ...x.releases.filter(rl => rl.vendus).map(rl => el('span', { class: 'ad-vd-jauge-s ad-vd-jauge-s--' + rl.etat, style: `width:${rl.vendus / total * 100}%` })));
  };
  const liste = el('ul', { class: 'ad-vd-remplis', role: 'list' }, ...lignes.map(x => {
    const b = el('button', { type: 'button', class: 'ad-vd-rempli', 'data-vd-event': x.id, 'aria-pressed': String(etat.event === x.id) },
      el('span', { class: 'ad-vd-rempli-n' }, el('span', { class: 'ad-vd-rempli-nom', texte: x.nom }), el('span', { class: 'ad-vd-sous', texte: [nomDest(x.destination), x.date ? jourCourt(x.date) : ''].filter(Boolean).join(' · ') })),
      barre(x),
      el('span', { class: 'ad-vd-rempli-v' }, el('span', { class: 'ad-num', texte: x.capacite ? `${nombre(x.vendus)} / ${nombre(x.capacite)}` : nombre(x.vendus) }),
        el('span', { class: 'ad-vd-sous', texte: x.rempli != null ? t('vd_rempli', { p: Math.round(x.rempli * 100) + ' %' }) : t('vd_sans_cap') })));
    b.addEventListener('click', () => choisir(x.id, b));
    return el('li', {}, b);
  }));
  dessinerDetail();
  const legende = el('ul', { class: 'ad-vd-legende', role: 'list' }, ...['epuisee', 'en_vente', 'a_venir'].map(k => el('li', {}, el('span', { class: 'ad-vd-pastille ad-vd-jauge-s--' + k, 'aria-hidden': 'true' }), el('span', { texte: t('vd_' + k) }))));
  return carte('remplissage', nom('bloc.remplissage', t('vd_remplissage')), t('vd_remplissage_aide'), legende,
    lignes.length ? el('div', { class: 'ad-vd-split' }, el('div', { class: 'ad-vd-defile', tabindex: '0', 'aria-label': t('vd_remplissage') }, liste), detail)
      : el('p', { class: 'ad-vide', texte: t('vd_remplissage_vide') }));
}

function blocAnneaux(ctx) {
  const { r, f, poser, argent, nom } = ctx;
  const racine = anneaux(r.commandes, ctx.evenements, ctx.donnees.destinations || []);
  const ordre = [...(ctx.donnees.destinations || []).map(d => d.id), 'voyages'];
  const nomType = id => t('vd_type_' + id) || id;
  const libelle = route => `${route.map((n, i) => (i === 1 ? nomType(n.id) : n.nom)).join(' › ')} : ${argent(route.at(-1).valeur, r.devise)} (${pourcent(route.at(-1).valeur, racine.valeur)})`;
  const couleur = route => { const i = ordre.indexOf(route[0].id); return i >= 0 && i < DEST_MAX ? 'ad-vd-c' + (i + 1) : 'ad-vd-c0'; };
  const surClic = route => {
    const [d, ty, b] = route;
    const ch = { destination: d.id === 'voyages' ? 'voyages' : d.id, evenement: '' };
    if (ty) ch.type = ty.id;
    if (b && d.id !== 'voyages') ch.evenement = b.id;
    poser(ch);
  };
  const fil = [el('button', { type: 'button', class: 'ad-vd-lien', 'data-vd-fil': 'tout', onclick: () => poser({ destination: '', type: '', evenement: '' }), texte: t('vd_tout') })];
  if (f.destination) fil.push(el('span', { 'aria-hidden': 'true', texte: '›' }), el('button', { type: 'button', class: 'ad-vd-lien', onclick: () => poser({ type: '', evenement: '' }), texte: f.destination === 'voyages' ? t('vd_type_voyage') : (ctx.donnees.destinations || []).find(d => d.id === f.destination)?.nom || f.destination }));
  if (f.type) fil.push(el('span', { 'aria-hidden': 'true', texte: '›' }), el('button', { type: 'button', class: 'ad-vd-lien', onclick: () => poser({ evenement: '' }), texte: nomType(f.type) }));
  if (f.evenement) fil.push(el('span', { 'aria-hidden': 'true', texte: '›' }), el('span', { texte: ctx.evenements.find(e => e.id === f.evenement)?.nom || '' }));
  const niveau = racine.enfants.length === 1 ? racine.enfants[0] : racine;
  const parts = (niveau === racine ? racine.enfants : niveau.enfants).slice(0, 8);
  return carte('anneaux', nom('bloc.anneaux', t('vd_anneaux')), t('vd_anneaux_aide'),
    el('nav', { class: 'ad-vd-fil', 'aria-label': t('vd_anneaux') }, ...fil),
    racine.valeur ? el('div', { class: 'ad-vd-anneaux' },
      dessinAnneaux(racine, { couleur, libelle, surClic, centre: { libelle: t('vt_total'), valeur: ctx.court(racine.valeur, r.devise) } }),
      el('ul', { class: 'ad-vd-legende ad-vd-legende--col', role: 'list' }, ...parts.map(p => el('li', {},
        el('span', { class: 'ad-vd-pastille ' + (niveau === racine ? couleur([p]) : couleur([niveau])), 'aria-hidden': 'true' }),
        el('span', { texte: `${niveau === racine ? p.nom : nomType(p.id)} · ${argent(p.valeur, r.devise)} · ${pourcent(p.valeur, racine.valeur)}` })))))
      : el('p', { class: 'ad-vide', texte: t('vd_anneaux_vide') }));
}

function blocRythme(ctx) {
  const { rToutes, f, nom, auj } = ctx;
  const commandes = rToutes.commandes.filter(c => c.type !== 'voyage');
  const edition = choisirEdition(ctx.evenements, commandes, { destination: f.destination && f.destination !== 'voyages' ? f.destination : '' });
  const x = edition ? rythme(ctx.evenements, commandes, { ...edition, auj }) : null;
  if (!x) return carte('rythme', nom('bloc.rythme', t('vd_rythme')), null, el('p', { class: 'ad-vide', texte: t('vd_rythme_vide') }));
  const nomDest = (ctx.donnees.destinations || []).find(d => d.id === x.destination)?.nom || '';
  const prec = String(Number(edition.annee) - 1);
  const titre = nom('bloc.rythme', x.precedente ? t('vd_rythme_vs', { a: prec }) : t('vd_rythme'));
  const series = [{ points: x.actuelle.points, classe: 'ad-vd-c1' }, ...(x.precedente ? [{ points: x.precedente.points, classe: 'ad-vd-c2' }] : [])];
  const lire = [];
  if (x.jAujourdhui > 0) {
    lire.push(x.precedente ? t('vd_lire_ecart', { j: x.jAujourdhui, n: nombre(x.vendus), m: nombre(x.precedenteAuJour), e: x.ecart == null ? '—' : signe(x.ecart) }) : t('vd_lire_sans_prec', { j: x.jAujourdhui, n: nombre(x.vendus), a: prec }));
    lire.push(t('vd_lire_prev', { n: nombre(x.prevision) }));
  } else lire.push(t('vd_lire_passe', { n: nombre(x.vendus) }));
  if (x.capacite) lire.push(t('vd_lire_cap', { n: nombre(x.capacite) }));
  if (x.precedenteFinale != null) lire.push(t('vd_lire_final', { n: nombre(x.precedenteFinale) }));
  const legende = el('ul', { class: 'ad-vd-legende', role: 'list' },
    el('li', {}, el('span', { class: 'ad-vd-pastille ad-vd-c1', 'aria-hidden': 'true' }), el('span', { texte: edition.annee })),
    x.precedente ? el('li', {}, el('span', { class: 'ad-vd-pastille ad-vd-c2', 'aria-hidden': 'true' }), el('span', { texte: prec })) : null,
    x.jAujourdhui > 0 ? el('li', {}, el('span', { class: 'ad-vd-tiret', 'aria-hidden': 'true' }), el('span', { texte: t('vd_prevision') })) : null,
    x.capacite ? el('li', {}, el('span', { class: 'ad-vd-tiret ad-vd-tiret--cap', 'aria-hidden': 'true' }), el('span', { texte: t('vd_capacite') })) : null);
  return carte('rythme', titre, t('vd_rythme_titre', { d: nomDest, a: edition.annee }),
    el('div', { class: 'ad-vd-split ad-vd-split--lire' },
      el('div', {}, legende, lignesRythme(series, { capacite: x.capacite, prevision: x.jAujourdhui > 0 ? x.prevision : null, jAujourdhui: x.jAujourdhui, format: nombre, resume: lire.join(' ') })),
      el('aside', { class: 'ad-vd-lire', 'data-vd-lire': true }, el('h4', { texte: t('vd_lire') }), el('ul', { role: 'list' }, ...lire.map(l => el('li', { texte: l }))))));
}

/* créneaux de deux heures (7 × 12 cases d'au moins 44 px de haut) ; sur téléphone, de quatre heures
   (7 × 6 cases d'au moins 24 px) pour tenir à côté de la répartition */
function blocChaleur(ctx) {
  const CRENEAU_H = matchMedia('(max-width: 599.98px)').matches ? 4 : 2;
  const { r, etat, nom, argent, jourCourt } = ctx;
  const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const liste = r.commandes.filter(c => c.date);
  const fin = chaleur(liste, { fuseau }).grille;
  const grille = fin.map(l => Array.from({ length: 24 / CRENEAU_H }, (_, k) => l.slice(k * CRENEAU_H, (k + 1) * CRENEAU_H).reduce((a, b) => a + b, 0)));
  const max = Math.max(0, ...grille.flat());
  const jours = document.documentElement.lang === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  const heures = k => `${k * CRENEAU_H}–${(k + 1) * CRENEAU_H}`;
  const jourVu = j => (CRENEAU_H === 4 ? jours[j].slice(0, 1).toUpperCase() + jours[j].slice(1, 2) : jours[j]);
  const resultat = el('div', { class: 'ad-vd-creneau', 'aria-live': 'polite', 'data-vd-creneau': true });
  const montrer = (j, k) => {
    etat.creneau = [j, k];
    const l = liste.filter(c => { const [a, h] = creneau(c.date, fuseau); return a === j && Math.floor(h / CRENEAU_H) === k; });
    resultat.replaceChildren(el('p', { class: 'ad-vd-sous', texte: t('vd_creneau', { j: jours[j], h: heures(k), n: nombre(l.length) }) }),
      el('ul', { class: 'ad-recentes', role: 'list' }, ...l.slice(0, 12).map(c => el('li', { 'data-vd-creneau-cmd': c.id }, el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' },
        el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: c.nom || c.email || '—' }), el('span', { class: 'ad-recentes-d', texte: [c.soiree, jourCourt(c.date)].filter(Boolean).join(' · ') })),
        el('span', { class: 'ad-recentes-v', texte: argent(c.montant, c.devise) }))))));
    cases.querySelectorAll('[data-vd-case]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vdCase === `${j}-${k}`)));
  };
  const niveau = n => (!n || !max ? 0 : Math.min(4, Math.ceil(n / max * 4)));
  const cases = el('div', { class: 'ad-vd-chaleur', role: 'group', 'aria-label': nom('bloc.chaleur', t('vd_chaleur')) },
    el('span'), ...grille[0].map((_, k) => el('span', { class: 'ad-vd-h', 'aria-hidden': 'true', texte: String(k * CRENEAU_H) })),
    ...grille.flatMap((ligne, j) => [el('span', { class: 'ad-vd-j', title: jours[j], texte: jourVu(j) }), ...ligne.map((n, k) => (n
      ? el('button', { type: 'button', class: 'ad-vd-case ad-vd-case--' + niveau(n), 'data-vd-case': `${j}-${k}`, 'aria-pressed': 'false', 'aria-label': t('vd_creneau', { j: jours[j], h: heures(k), n }), title: t('vd_creneau', { j: jours[j], h: heures(k), n }), onclick: () => montrer(j, k) })
      : el('span', { class: 'ad-vd-case ad-vd-case--0', 'aria-hidden': 'true' })))]));
  const echelle = el('p', { class: 'ad-vd-echelle', 'aria-hidden': 'true' }, el('span', { texte: t('vd_moins') }), ...[0, 1, 2, 3, 4].map(i => el('span', { class: 'ad-vd-case ad-vd-case--' + i })), el('span', { texte: t('vd_plus') }));
  if (etat.creneau && grille[etat.creneau[0]]?.[etat.creneau[1]]) queueMicrotask(() => montrer(...etat.creneau));
  return carte('chaleur', nom('bloc.chaleur', t('vd_chaleur')), t('vd_chaleur_aide'), el('div', { class: 'ad-vd-chaleur-cadre', tabindex: '0', role: 'region', 'aria-label': t('vd_chaleur') }, cases), echelle, resultat);
}

/* Encaissé par source de pub (utm_source gardée sur la commande) ; « Direct » toujours en dernier. */
function blocSources(ctx) {
  const { r, nom, argent } = ctx;
  const parSource = new Map();
  for (const c of r.commandes) {
    const id = c.source || 'direct';
    const x = parSource.get(id) || { id, encaisse: 0, commandes: 0, campagnes: new Set() };
    x.encaisse += Number(c.montant) || 0; x.commandes += 1;
    if (c.campagne) x.campagnes.add(c.campagne);
    parSource.set(id, x);
  }
  const lignes = [...parSource.values()].sort((a, b) => (a.id === 'direct') - (b.id === 'direct') || b.encaisse - a.encaisse);
  const max = Math.max(1, ...lignes.map(l => l.encaisse));
  return carte('sources', nom('bloc.sources', t('vd_sources')), t('vd_sources_aide'),
    lignes.length ? el('ul', { class: 'ad-vd-barres', role: 'list', 'data-vd-sources': true }, ...lignes.map(l => el('li', { 'data-vd-source': l.id },
      el('span', { class: 'ad-vd-barre-n' }, el('span', { texte: l.id === 'direct' ? t('vd_source_direct') : l.id }), el('span', { class: 'ad-num', texte: `${argent(l.encaisse, r.devise)} · ${nombre(l.commandes)}` })),
      l.campagnes.size ? el('span', { class: 'ad-vd-sous', texte: [...l.campagnes].slice(0, 3).join(' · ') }) : null,
      el('span', { class: 'ad-vd-barre-fond', 'aria-hidden': 'true' }, el('span', { class: 'ad-vd-barre ' + (l.id === 'direct' ? 'ad-vd-c0' : 'ad-vd-c1'), style: `width:${Math.max(2, l.encaisse / max * 100)}%` })))))
      : el('p', { class: 'ad-vide', texte: t('vd_sources_vide') }));
}

/* Liens d'invitation : du plus actif au moins actif (10 premiers), soirées achetées par les amis et codes gagnés. */
function blocInvits(ctx) {
  const { donnees, nom } = ctx;
  const liste = (Array.isArray(donnees?.invitations) ? donnees.invitations : []).slice(0, 10);
  const max = Math.max(1, ...liste.map(l => Number(l.soirees) || 0));
  return carte('invits', nom('bloc.invits', t('vd_invits')), t('vd_invits_aide'),
    liste.length ? el('ul', { class: 'ad-vd-barres', role: 'list', 'data-vd-invits': true }, ...liste.map(l => el('li', { 'data-vd-invit': l.code },
      el('span', { class: 'ad-vd-barre-n' }, el('span', { texte: l.nom || l.email || l.code }), el('span', { class: 'ad-num', texte: t('vd_invit_ligne', { n: nombre(l.soirees || 0), c: nombre(l.cadeaux || 0) }) })),
      l.nom && l.email ? el('span', { class: 'ad-vd-sous', texte: l.email }) : null,
      el('span', { class: 'ad-vd-barre-fond', 'aria-hidden': 'true' }, el('span', { class: 'ad-vd-barre ad-vd-c1', style: `width:${Math.max(2, (Number(l.soirees) || 0) / max * 100)}%` })))))
      : el('p', { class: 'ad-vide', texte: t('vd_invits_vide') }));
}

function blocCodes(ctx) {
  const { r, etat, nom, argent, jourCourt, auj } = ctx;
  const { lignes, parType, total } = codesPromo(r.commandes, ctx.donnees.codes || [], { auj });
  if (!lignes.some(l => l.code === etat.code)) etat.code = '';
  const zoneDroite = el('div', { class: 'ad-vd-codes-cote' });
  const max = Math.max(1, ...lignes.map(l => l.encaisse));
  const dessinerCote = () => {
    const choisi = lignes.find(l => l.code === etat.code);
    const parts = choisi ? choisi.parType : parType, somme = choisi ? choisi.encaisse : total;
    const liees = r.commandes.filter(c => c.code && (!choisi || String(c.code).toUpperCase() === choisi.code));
    zoneDroite.replaceChildren(
      el('div', { class: 'ad-vd-sous-bloc', 'data-vd-part': true }, el('h4', { texte: t('vd_part_type') }), el('p', { class: 'ad-vd-sous', texte: choisi ? t('vd_part_de', { c: choisi.code }) : t('vd_tous_codes') }),
        el('div', { class: 'ad-vd-donut' }, anneauSimple([{ cle: 'pass', valeur: parts.pass, classe: 'ad-vd-c1' }, { cle: 'soiree', valeur: parts.soiree, classe: 'ad-vd-c2' }], { resume: `${t('vd_type_pass')} ${pourcent(parts.pass, somme)}, ${t('vd_type_soiree')} ${pourcent(parts.soiree, somme)}` }),
          el('ul', { class: 'ad-vd-legende ad-vd-legende--col', role: 'list' }, ...['pass', 'soiree'].map(ty => el('li', {}, el('span', { class: 'ad-vd-pastille ' + couleurType(ty), 'aria-hidden': 'true' }), el('span', { texte: `${t('vd_type_' + ty)} · ${argent(parts[ty], r.devise)} · ${pourcent(parts[ty], somme)}` })))))),
      el('div', { class: 'ad-vd-sous-bloc', 'data-vd-liees': true }, el('h4', { texte: `${t('vd_liees')} · ${nombre(liees.length)}` }),
        liees.length ? el('ul', { class: 'ad-recentes ad-vd-defile', role: 'list', tabindex: '0', 'aria-label': t('vd_liees') }, ...liees.slice(0, 30).map(c => el('li', { 'data-vd-liee': c.id }, el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' },
          el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: c.nom || c.email || '—' }), el('span', { class: 'ad-recentes-d', texte: [c.code, c.soiree, jourCourt(c.date)].filter(Boolean).join(' · ') })),
          el('span', { class: 'ad-recentes-v', texte: argent(c.montant, c.devise) })))))
          : el('p', { class: 'ad-vide', texte: t('vd_liees_vide') }),
        choisi && ctx.voirCommandes ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vd-tout-voir': choisi.code, texte: t('vd_tout_voir'), onclick: () => ctx.voirCommandes({ code: choisi.code }) }) : null));
  };
  const lignesT = lignes.map((l, i) => {
    const tr = el('tr', { 'data-vt-code': l.code, class: 'ad-vd-ligne-clic', 'aria-selected': String(l.code === etat.code) },
      el('td', { class: 'ad-num ad-vd-hors-tel', texte: String(i + 1) }),
      el('th', { scope: 'row' }, el('button', { type: 'button', class: 'ad-vd-lien', 'aria-pressed': String(l.code === etat.code), texte: l.code, onclick: () => { etat.code = etat.code === l.code ? '' : l.code; tbody.querySelectorAll('tr').forEach(x => { const oui = x.dataset.vtCode === etat.code; x.setAttribute('aria-selected', String(oui)); x.querySelector('button').setAttribute('aria-pressed', String(oui)); }); dessinerCote(); } })),
      el('td', { texte: l.ambassadeur || t('vd_code_promo') }),
      el('td', { class: 'ad-num', texte: l.max ? `${nombre(l.commandes)} / ${nombre(l.max)}` : nombre(l.commandes) }),
      el('td', { class: 'ad-vd-col-barre ad-vd-hors-tel' }, el('span', { class: 'ad-vd-barre-fond', 'aria-hidden': 'true' }, el('span', { class: 'ad-vd-barre ad-vd-c1', style: `width:${Math.max(l.encaisse ? 2 : 0, l.encaisse / max * 100)}%` }))),
      el('td', { class: 'ad-num', texte: argent(l.encaisse, r.devise) }),
      el('td', { class: 'ad-num ad-vd-hors-tel', texte: argent(l.remise, r.devise) }),
      el('td', { class: 'ad-vd-hors-tel' }, l.etat ? el('span', { class: 'ad-vd-etat ad-vd-etat--' + l.etat, texte: t('vd_etat_' + l.etat) }) : null));
    return tr;
  });
  const tbody = el('tbody', {}, ...lignesT);
  dessinerCote();
  return carte('codes', nom('bloc.codes', t('vd_codes')), t('vd_codes_aide'),
    lignes.length ? el('div', { class: 'ad-vd-split ad-vd-split--codes' },
      el('div', { class: 'ad-vd-table', tabindex: '0', role: 'region', 'aria-label': t('vd_codes') }, el('table', { class: 'ad-table ad-vd-t', 'data-vt-t-codes': true },
        el('thead', {}, el('tr', {}, ...[['vd_c_rang', 1, 1], ['vd_c_code'], ['vd_c_qui'], ['vd_c_utilises', 1], ['vd_c_encaisse', 0, 1], ['vd_c_encaisse', 1], ['vd_c_remise', 1, 1], ['vd_c_etat', 0, 1]].map(([k, num, horsTel], i) => {
          const classe = [num ? 'ad-num' : '', horsTel ? 'ad-vd-hors-tel' : ''].join(' ').trim() || null;
          return i === 4 ? el('th', { scope: 'col', class: classe }, el('span', { class: 'ad-cache', texte: t('vd_part_type') })) : el('th', { scope: 'col', class: classe, texte: t(k) });
        }))), tbody)),
      zoneDroite)
      : el('p', { class: 'ad-vide', texte: t('vd_codes_vide') }));
}
