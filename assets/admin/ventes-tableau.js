// Ventes : tableau de bord détaillé. Filtres (période, type, destination, soirée, recherche) en une barre,
// chiffres clés, encaissé par jour, arbre Destination > soirées (et Group trips) et commandes payées dans deux blocs
// qui défilent, puis le tableau des soirées par destination et celui des codes promo / ambassadeurs.
// Calcul pur dans ventes-calc.js ; données de admin-sales-summary (champ « tableau »).
import { t, etendre } from './i18n.js';
import { el, remplir, telechargerCsv } from './dom.js';
import { tuiles, histogramme, nombre } from './apercu.js';
import { tableau, periode } from './ventes-calc.js';

etendre({
  vt_filtres: ['Filtrer les ventes', 'Filter sales'],
  vt_periode: ['Période', 'Period'], vt_p_tout: ['Depuis le début', 'All time'], vt_p_semaine: ['Cette semaine', 'This week'],
  vt_p_mois: ['Ce mois', 'This month'], vt_p_trimestre: ['Ce trimestre', 'This quarter'], vt_p_annee: ['Cette année', 'This year'],
  vt_p_perso: ['Dates choisies', 'Custom dates'], vt_du: ['Du', 'From'], vt_au: ['Au', 'To'],
  vt_type: ['Type', 'Type'], vt_tous: ['Tous', 'All'], vt_toutes: ['Toutes', 'All'],
  vt_ty_soiree: ['Soirées', 'Events'], vt_ty_pass: ['Pass', 'Passes'], vt_ty_voyage: ['Group trips', 'Group trips'],
  vt_destination: ['Destination', 'Destination'], vt_soiree: ['Soirée ou pass', 'Event or pass'],
  vt_chercher: ['Chercher', 'Search'], vt_chercher_aide: ['Nom, e-mail, code promo ou soirée', 'Name, email, promo code or event'],
  vt_effacer: ['Effacer les filtres', 'Clear filters'],
  vt_reelle: ['Quantité réelle', 'Real quantity'], vt_reelle_aide: ['Entrées réelles : un pass compte chacune de ses soirées.', 'Real entries: a pass counts each of its events.'],
  vt_histo_resume: ['{h} : {m} au total, meilleure période {j} avec {b}.', '{h}: {m} in total, best period {j} with {b}.'],
  vt_histo_vide: ['{h} : aucune vente sur la période.', '{h}: no sales in this period.'],
  vt_arbre: ['Par destination', 'By destination'], vt_arbre_vide: ['Aucune vente pour ces filtres.', 'No sales for these filters.'],
  vt_commande: ['commande', 'order'], vt_commandes_n: ['commandes', 'orders'], vt_billet: ['billet', 'ticket'], vt_billets_n: ['billets', 'tickets'],
  vt_entree: ['entrée', 'entry'], vt_entrees: ['entrées', 'entries'], vt_resa: ['réservation', 'booking'], vt_resas: ['réservations', 'bookings'], vt_pers: ['pers.', 'ppl'],
  vt_voir_chiffres: ['Voir les chiffres', 'See the figures'],
  vt_h_jour: ['Encaissé par jour', 'Collected per day'], vt_h_semaine: ['Encaissé par semaine', 'Collected per week'], vt_h_mois: ['Encaissé par mois', 'Collected per month'], vt_reste: ['{m} à encaisser', '{m} to collect'],
  vt_commandes: ['Commandes payées', 'Paid orders'], vt_commandes_vide: ['Aucune commande pour ces filtres.', 'No orders for these filters.'],
  vt_csv: ['Exporter en CSV', 'Export CSV'],
  vt_t_soirees: ['Soirées par destination', 'Events by destination'],
  vt_c_soiree: ['Soirée', 'Event'], vt_c_date: ['Date', 'Date'], vt_c_prix: ['Prix', 'Price'], vt_c_capacite: ['Capacité', 'Capacity'],
  vt_c_commandes: ['Commandes', 'Orders'], vt_c_billets: ['Billets', 'Tickets'], vt_c_reelle: ['Qté réelle', 'Real qty'], vt_c_encaisse: ['Encaissé', 'Collected'],
  vt_illimitee: ['Illimitée', 'Unlimited'], vt_pass: ['Pass', 'Pass'],
  vt_t_codes: ['Codes promo et ambassadeurs', 'Promo codes and ambassadors'], vt_codes_vide: ['Aucun code promo utilisé sur la période.', 'No promo code used in this period.'],
  vt_c_code: ['Code', 'Code'], vt_c_amb: ['Ambassadeur', 'Ambassador'], vt_c_remise: ['Remise', 'Discount'],
  vt_ouvrir: ['Ouvrir le détail', 'Open the detail'], vt_voir_voyages: ['Voir les réservations', 'See the bookings'],
});

const enAnglais = () => document.documentElement.lang === 'en';
const argent = (c, devise = 'usd') => (Number(c || 0) / 100).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { style: 'currency', currency: String(devise || 'usd').toUpperCase() });
const sommes = s => { const e = Object.entries(s || {}).filter(([, v]) => v); return e.length ? e.map(([d, v]) => argent(v, d)).join(' · ') : argent(0, 'eur'); };
const jourCourt = iso => (iso ? new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(enAnglais() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const compte = (n, un, plusieurs) => `${nombre(n)} ${t(Number(n) === 1 ? un : plusieurs)}`;
const resumeVentes = x => [compte(x.commandes, 'vt_commande', 'vt_commandes_n'), compte(x.billets, 'vt_billet', 'vt_billets_n'), compte(x.reelle, 'vt_entree', 'vt_entrees')].join(' · ');
const resumeVoyage = x => [compte(x.commandes, 'vt_resa', 'vt_resas'), `${nombre(x.personnes)} ${t('vt_pers')}`].join(' · ');
const PERIODES = ['tout', 'semaine', 'mois', 'trimestre', 'annee', 'perso'];

/** Section du tableau de bord ; ouvrir(idSoiree) ouvre le détail d'une soirée, voirVoyages() descend aux réservations. */
export function tableauVentes(donnees, { ouvrir, voirVoyages } = {}) {
  const f = { periode: 'tout', du: '', au: '', type: '', destination: '', evenement: '', q: '' };
  const champ = (id, libelle, controle, aide) => el('div', { class: 'ad-champ' }, el('label', { for: id, texte: libelle }), controle, aide ? el('p', { class: 'ad-aide', id: id + '-aide', texte: aide }) : null);
  const option = (v, texte) => el('option', { value: v, texte });

  const fPeriode = el('select', { id: 'vt-periode' }, ...PERIODES.map(p => option(p, t('vt_p_' + p))));
  const fDu = el('input', { id: 'vt-du', type: 'date' }), fAu = el('input', { id: 'vt-au', type: 'date' });
  const dates = el('div', { class: 'ad-vt-dates', hidden: true }, champ('vt-du', t('vt_du'), fDu), champ('vt-au', t('vt_au'), fAu));
  const fType = el('select', { id: 'vt-type' }, option('', t('vt_tous')), ...['soiree', 'pass', 'voyage'].map(x => option(x, t('vt_ty_' + x))));
  const fDest = el('select', { id: 'vt-destination' }, option('', t('vt_toutes')),
    ...(donnees.destinations || []).map(d => option(d.id, d.nom)), (donnees.voyages || []).length ? option('voyages', t('vt_ty_voyage')) : null);
  const fSoiree = el('select', { id: 'vt-soiree' });
  const fQ = el('input', { id: 'vt-q', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('vt_chercher_aide') });
  const effacer = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-effacer': true, texte: t('vt_effacer'), onclick: () => {
    Object.assign(f, { periode: 'tout', du: '', au: '', type: '', destination: '', evenement: '', q: '' });
    fPeriode.value = 'tout'; fDu.value = ''; fAu.value = ''; fType.value = ''; fDest.value = ''; fQ.value = '';
    maj(); fPeriode.focus();
  } });

  const soireesDuChoix = () => (donnees.evenements || []).filter(e => (!f.destination || e.destination === f.destination) && (!f.type || e.type === f.type));
  function remplirSoirees() {
    const liste = f.type === 'voyage' || f.destination === 'voyages' ? [] : soireesDuChoix();
    if (!liste.some(e => e.id === f.evenement)) f.evenement = '';
    fSoiree.replaceChildren(option('', t('vt_toutes')), ...liste.map(e => option(e.id, [e.nom, e.date ? jourCourt(e.date) : ''].filter(Boolean).join(' · '))));
    fSoiree.value = f.evenement;
    fSoiree.disabled = !liste.length;
  }

  fPeriode.addEventListener('change', () => {
    f.periode = fPeriode.value;
    dates.hidden = f.periode !== 'perso';
    if (f.periode === 'perso') { fDu.value ||= f.du; fAu.value ||= f.au || aujourdhui(); fDu.focus(); }
    maj();
  });
  for (const x of [fDu, fAu]) x.addEventListener('change', maj);
  fType.addEventListener('change', () => { f.type = fType.value; maj(); });
  fDest.addEventListener('change', () => { f.destination = fDest.value; maj(); });
  fSoiree.addEventListener('change', () => { f.evenement = fSoiree.value; maj(); });
  fQ.addEventListener('input', () => { f.q = fQ.value.trim(); maj(); });

  const contenu = el('div', { 'data-vt-contenu': true, 'aria-live': 'polite' });
  const section = el('section', { class: 'ad-vt', 'data-ve-apercu': true, 'data-vt': true, 'aria-labelledby': 'vt-t' },
    el('h2', { id: 'vt-t', class: 'ad-cache', texte: t('ve_apercu') }),
    el('div', { class: 'ad-filtres ad-vt-filtres', role: 'group', 'aria-label': t('vt_filtres') },
      champ('vt-periode', t('vt_periode'), fPeriode), dates,
      champ('vt-type', t('vt_type'), fType), champ('vt-destination', t('vt_destination'), fDest), champ('vt-soiree', t('vt_soiree'), fSoiree),
      champ('vt-q', t('vt_chercher'), fQ), effacer),
    contenu);

  function filtres() {
    const p = f.periode === 'perso' ? { du: fDu.value, au: fAu.value } : periode(f.periode, aujourdhui());
    const [du, au] = p.du && p.au && p.du > p.au ? [p.au, p.du] : [p.du, p.au];
    return { du, au, type: f.type, destination: f.destination, evenement: f.evenement, q: f.q };
  }

  function maj() {
    remplirSoirees();
    const r = tableau(donnees, filtres());
    effacer.hidden = !(f.periode !== 'tout' || f.type || f.destination || f.evenement || f.q);
    remplir(contenu, chiffres(r), histo(r), el('div', { class: 'ad-apercu-grille ad-vt-grille' }, arbre(r), commandes(r)), tableSoirees(r), tableCodes(r));
  }

  function chiffres(r) {
    const x = r.totaux;
    return tuiles([
      { cle: 'encaisse', libelle: t('ve_t_encaisse'), valeur: sommes(x.encaisse) },
      { cle: 'commandes', libelle: t('ve_t_commandes'), valeur: nombre(x.commandes) },
      { cle: 'billets', libelle: t('ve_t_billets'), valeur: nombre(x.billets) },
      { cle: 'reelle', libelle: t('vt_reelle'), valeur: nombre(x.reelle), sous: t('vt_reelle_aide') },
      { cle: 'panier', libelle: t('ve_t_panier'), valeur: argent(x.panier, r.devise) },
      { cle: 'acheteurs', libelle: t('ve_t_acheteurs'), valeur: nombre(x.acheteurs) },
    ]);
  }

  function histo(r) {
    if (!r.parJour.length) return null;
    const total = r.parJour.reduce((s, j) => s + j.valeur, 0);
    const meilleur = r.parJour.reduce((a, j) => (j.valeur > (a?.valeur || 0) ? j : a), null);
    const fmt = v => argent(v, r.devise);
    const h = t('vt_h_' + r.pas);
    return el('div', { class: 'ad-vt-histo' }, histogramme(r.parJour, { format: fmt, titre: h, aujourdhui: r.pas === 'jour' ? aujourdhui() : null,
      resume: meilleur ? t('vt_histo_resume', { h, m: fmt(total), j: jourCourt(meilleur.jour), b: fmt(meilleur.valeur) }) : t('vt_histo_vide', { h }),
      colonne: { voir: t('vt_voir_chiffres'), jour: r.pas === 'jour' ? t('ve_col_jour') : t('vt_periode'), valeur: t('ve_col_montant') } }));
  }

  function arbre(r) {
    const noeud = (n, i) => {
      const voyage = n.id === 'voyages';
      const enfants = n.enfants.map(e => {
        const corps = [el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: e.nom }),
          el('span', { class: 'ad-recentes-d', texte: voyage ? [resumeVoyage(e), e.reste ? t('vt_reste', { m: argent(e.reste, 'usd') }) : ''].filter(Boolean).join(' · ')
            : [e.date ? jourCourt(e.date) : '', resumeVentes(e)].filter(Boolean).join(' · ') })),
          el('span', { class: 'ad-recentes-v', texte: sommes(e.encaisse) })];
        const agir = voyage ? voirVoyages : (ouvrir && e.id ? () => ouvrir(e.id) : null);
        return el('li', {}, agir ? el('button', { type: 'button', class: 'ad-recentes-bt', 'data-vt-soiree': e.id, 'aria-label': `${voyage ? t('vt_voir_voyages') : t('vt_ouvrir')} : ${e.nom}`, onclick: agir }, ...corps)
          : el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' }, ...corps));
      });
      return el('details', { class: 'ad-vt-noeud', 'data-vt-noeud': n.id, open: i === 0 || r.arbre.length <= 2 },
        el('summary', {}, el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: n.nom }),
          el('span', { class: 'ad-recentes-d', texte: voyage ? resumeVoyage(n) : resumeVentes(n) })),
          el('span', { class: 'ad-recentes-v', texte: sommes(n.encaisse) })),
        el('ul', { class: 'ad-recentes', role: 'list' }, ...enfants));
    };
    return el('section', { class: 'ad-carte ad-vt-bloc', 'data-vt-arbre': true }, el('h3', { texte: t('vt_arbre') }),
      el('div', { class: 'ad-vt-defile', tabindex: '0', 'aria-label': t('vt_arbre') },
        ...(r.arbre.length ? r.arbre.map(noeud) : [el('p', { class: 'ad-vide', texte: t('vt_arbre_vide') })])));
  }

  function commandes(r) {
    const csv = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-csv': true, texte: t('vt_csv'), disabled: !r.commandes.length, onclick: () => telechargerCsv(`ventes-${aujourdhui()}.csv`, [
      ['order', 'date', 'type', 'event', 'name', 'email', 'tickets', 'real_quantity', 'paid', 'currency', 'promo_code', 'discount'],
      ...r.commandes.map(c => [c.ref || c.id, c.date, c.type, c.soiree, c.nom, c.email, c.quantite, c.reelle, (c.montant || 0) / 100, c.devise, c.code || '', (c.remise || 0) / 100]),
    ]) });
    return el('section', { class: 'ad-carte ad-vt-bloc', 'data-vt-commandes': true },
      el('div', { class: 'ad-entete-section' }, el('h3', { texte: `${t('vt_commandes')} · ${nombre(r.commandes.length)}` }), csv),
      el('div', { class: 'ad-vt-defile', tabindex: '0', 'aria-label': t('vt_commandes') },
        r.commandes.length ? el('ul', { class: 'ad-recentes', role: 'list' }, ...r.commandes.map(c => el('li', { 'data-vt-commande': c.id },
          el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' },
            el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: c.nom || c.email || '—' }),
              el('span', { class: 'ad-recentes-d', texte: [c.soiree, c.type === 'voyage' ? t('vo_personnes', { n: c.quantite }) : '× ' + c.quantite, c.code ? c.code : '', jourCourt(c.date)].filter(Boolean).join(' · ') })),
            el('span', { class: 'ad-recentes-v', texte: argent(c.montant, c.devise) })))))
          : el('p', { class: 'ad-vide', texte: t('vt_commandes_vide') })));
  }

  const th = (texte, num) => el('th', { scope: 'col', class: num ? 'ad-num' : null, texte });
  const td = (texte, num) => el('td', { class: num ? 'ad-num' : null, texte });
  const table = (titre, attr, tete, corps) => el('section', { class: 'ad-carte ad-vt-bloc', [attr]: true }, el('h3', { id: attr + '-t', texte: titre }),
    el('div', { class: 'ad-vt-table', tabindex: '0', role: 'region', 'aria-labelledby': attr + '-t' },
      el('table', { class: 'ad-table ad-vt-t' }, el('thead', {}, el('tr', {}, ...tete)), ...corps)));

  function tableSoirees(r) {
    if (!r.soirees.length) return null;
    const groupes = new Map();
    for (const s of r.soirees) { if (!groupes.has(s.destination)) groupes.set(s.destination, []); groupes.get(s.destination).push(s); }
    const prix = s => s.prixMin == null ? '—' : s.prixMin === s.prixMax ? argent(s.prixMin, s.devise) : `${argent(s.prixMin, s.devise)} – ${argent(s.prixMax, s.devise)}`;
    return table(t('vt_t_soirees'), 'data-vt-t-soirees',
      [th(t('vt_c_soiree')), th(t('vt_c_date')), th(t('vt_c_prix'), 1), th(t('vt_c_capacite'), 1), th(t('vt_c_commandes'), 1), th(t('vt_c_billets'), 1), th(t('vt_c_reelle'), 1), th(t('vt_c_encaisse'), 1)],
      [...groupes].map(([dest, l]) => el('tbody', {},
        el('tr', { class: 'ad-vt-groupe' }, el('th', { scope: 'colgroup', colspan: '8', texte: dest })),
        ...l.map(s => el('tr', { 'data-vt-ligne': s.id },
          el('th', { scope: 'row' }, el('span', { texte: s.nom }), s.type === 'pass' ? el('span', { class: 'ad-statut', texte: t('vt_pass') }) : null),
          td(s.date ? jourCourt(s.date) : '—'), td(prix(s), 1), td(s.capacite == null ? t('vt_illimitee') : nombre(s.capacite), 1),
          td(nombre(s.commandes), 1), td(nombre(s.billets), 1), td(nombre(s.reelle), 1), td(sommes(s.encaisse), 1))))));
  }

  function tableCodes(r) {
    const tete = [th(t('vt_c_code')), th(t('vt_c_amb')), th(t('vt_c_commandes'), 1), th(t('vt_c_billets'), 1), th(t('vt_c_reelle'), 1), th(t('vt_c_encaisse'), 1), th(t('vt_c_remise'), 1)];
    const corps = r.codes.length ? r.codes.map(c => el('tr', { 'data-vt-code': c.code }, el('th', { scope: 'row', texte: c.code }), td(c.ambassadeur || '—'),
      td(nombre(c.commandes), 1), td(nombre(c.billets), 1), td(nombre(c.reelle), 1), td(sommes(c.encaisse), 1), td(sommes(c.remise), 1)))
      : [el('tr', {}, el('td', { colspan: '7', class: 'ad-vide', texte: t('vt_codes_vide') }))];
    return table(t('vt_t_codes'), 'data-vt-t-codes', tete, [el('tbody', {}, ...corps)]);
  }

  maj();
  return section;
}
