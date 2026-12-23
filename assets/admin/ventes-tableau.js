// Ventes : cadre du tableau de bord. Filtres partagés (période, type, destination, soirée, recherche, devise) en une barre,
// deux onglets : Dashboard (ventes-dashboard.js) et Commandes (ventes-commandes.js), personnalisation (noms, blocs
// masqués) et récapitulatif année > destination > Pass / Events aux niveaux pliables.
// Calcul pur dans ventes-calc.js et ventes-dash-calc.js ; données de admin-sales-summary (champ « tableau »).
import { t, etendre } from './i18n.js';
import { el, remplir, telechargerCsv } from './dom.js';
import { nombre } from './apercu.js';
import { tableau, periode, convertir } from './ventes-calc.js';
import { periodePrecedente } from './ventes-dash-calc.js';
import { dashboard } from './ventes-dashboard.js';
import { blocVisiteurs } from './ventes-visiteurs.js';
import { vueCommandes } from './ventes-commandes.js';
import { mouvementReduit } from './ventes-graphes.js';

etendre({
  vt_filtres: ['Filtrer les ventes', 'Filter sales'],
  vt_devise: ['Devise', 'Currency'], vt_dev_eur: ['Euro (€)', 'Euro (€)'], vt_dev_usd: ['Dollar ($)', 'Dollar ($)'],
  vt_devise_aide: ['Converti au taux du jour : 1 € = {x} $.', 'Converted at today’s rate: €1 = ${x}.'],
  vt_periode: ['Période', 'Period'], vt_p_tout: ['Depuis le début', 'All time'], vt_p_semaine: ['Cette semaine', 'This week'], vt_p_7j: ['7 derniers jours', 'Last 7 days'], vt_p_30j: ['30 derniers jours', 'Last 30 days'],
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
  vt_perso: ['Personnaliser l’affichage', 'Customise the view'],
  vt_perso_aide: ['Renommez ou masquez les chiffres, les blocs et les colonnes. Un nom vide reprend le nom d’origine. Gardé sur cet appareil.', 'Rename or hide figures, blocks and columns. An empty name brings back the original. Kept on this device.'],
  vt_perso_tuiles: ['Chiffres clés', 'Key figures'], vt_perso_blocs: ['Blocs', 'Blocks'],
  vt_perso_cols_soirees: ['Colonnes des soirées', 'Event columns'], vt_perso_cols_codes: ['Colonnes des codes', 'Code columns'],
  vt_afficher: ['Afficher', 'Show'], vt_nom_de: ['Nom de « {n} »', 'Name of “{n}”'], vt_tout_retablir: ['Tout rétablir', 'Reset all'],
  vt_voir_chiffres: ['Voir les chiffres', 'See the figures'],
  vt_histo_nom: ['Encaissé dans le temps', 'Collected over time'],
  vt_h_jour: ['Encaissé / jour', 'Collected / day'], vt_h_semaine: ['Encaissé / semaine', 'Collected / week'], vt_h_mois: ['Encaissé / mois', 'Collected / month'], vt_reste: ['{m} à encaisser', '{m} to collect'],
  vt_commandes: ['Commandes payées', 'Paid orders'], vt_commandes_vide: ['Aucune commande pour ces filtres.', 'No orders for these filters.'],
  vt_csv: ['Exporter en CSV', 'Export CSV'],
  vt_t_soirees: ['Récap par année', 'Yearly recap'],
  vt_total: ['Total', 'Total'], vt_sans_annee: ['Sans année', 'No year'],
  vt_type_pass: ['Pass', 'Passes'], vt_type_soirees: ['Events', 'Events'],
  vt_c_soiree: ['Soirée', 'Event'], vt_c_date: ['Date', 'Date'], vt_c_prix: ['Prix', 'Price'], vt_c_capacite: ['Capacité', 'Capacity'],
  vt_c_commandes: ['Commandes', 'Orders'], vt_c_billets: ['Billets', 'Tickets'], vt_c_reelle: ['Qté réelle', 'Real qty'], vt_c_encaisse: ['Encaissé', 'Collected'],
  vt_illimitee: ['Illimitée', 'Unlimited'], vt_pass: ['Pass', 'Pass'],
  vt_t_codes: ['Codes promo et ambassadeurs', 'Promo codes and ambassadors'], vt_codes_vide: ['Aucun code promo utilisé sur la période.', 'No promo code used in this period.'],
  vt_c_code: ['Code', 'Code'], vt_c_amb: ['Ambassadeur', 'Ambassador'], vt_c_remise: ['Remise', 'Discount'],
  vt_ouvrir: ['Ouvrir le détail', 'Open the detail'], vt_voir_voyages: ['Voir les réservations', 'See the bookings'],
  vt_onglets: ['Vues des ventes', 'Sales views'], vt_o_dashboard: ['Dashboard', 'Dashboard'], vt_o_commandes: ['Commandes', 'Orders'],
  vt_plier: ['Plier ou déplier {n}', 'Fold or unfold {n}'],
});

const enAnglais = () => document.documentElement.lang === 'en';
const argent = (c, devise = 'usd') => (Number(c || 0) / 100).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { style: 'currency', currency: String(devise || 'usd').toUpperCase() });
const sommes = s => { const e = Object.entries(s || {}).filter(([, v]) => v); return e.length ? e.map(([d, v]) => argent(v, d)).join(' · ') : argent(0, 'eur'); };
const jourCourt = iso => (iso ? new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(enAnglais() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const compte = (n, un, plusieurs) => `${nombre(n)} ${t(Number(n) === 1 ? un : plusieurs)}`;
const resumeVentes = x => [compte(x.commandes, 'vt_commande', 'vt_commandes_n'), compte(x.billets, 'vt_billet', 'vt_billets_n'), compte(x.reelle, 'vt_entree', 'vt_entrees')].join(' · ');
const resumeVoyage = x => [compte(x.commandes, 'vt_resa', 'vt_resas'), `${nombre(x.personnes)} ${t('vt_pers')}`].join(' · ');
const CLE_PERSO = 'mk-ventes-perso';
const lirePerso = () => { try { return JSON.parse(localStorage.getItem(CLE_PERSO)) || {}; } catch { return {}; } };
const ecrirePerso = p => { try { localStorage.setItem(CLE_PERSO, JSON.stringify(p)); } catch { /* stockage indisponible : effet pour cette visite */ } };
/* Éléments personnalisables : clé stable → nom d'origine (traduit). */
const ELEMENTS = {
  tuiles: [['encaisse', 've_t_encaisse'], ['billets', 've_t_billets'], ['commandes', 've_t_commandes'], ['panier', 've_t_panier'], ['rembourse', 'vd_t_rembourse']].map(([k, l]) => ['tuile.' + k, l]),
  blocs: [['courbe', 'vt_histo_nom'], ['destinations', 'vd_par_destination'], ['types', 'vd_par_type'], ['meilleures', 'vd_meilleures'], ['remplissage', 'vd_remplissage'],
    ['anneaux', 'vd_anneaux'], ['chaleur', 'vd_chaleur'], ['rythme', 'vd_rythme'], ['codes', 'vd_codes'], ['sources', 'vd_sources'], ['invits', 'vd_invits'], ['soirees', 'vt_t_soirees']].map(([k, l]) => ['bloc.' + k, l]),
  cols_soirees: [['soiree', 'vt_c_soiree'], ['date', 'vt_c_date'], ['prix', 'vt_c_prix'], ['capacite', 'vt_c_capacite'], ['commandes', 'vt_c_commandes'], ['billets', 'vt_c_billets'], ['reelle', 'vt_c_reelle'], ['encaisse', 'vt_c_encaisse']].map(([k, l]) => ['col.soirees.' + k, l]),
};
const CLE_DEVISE = 'mk-ventes-devise';
const PERIODES = ['tout', '7j', '30j', 'semaine', 'mois', 'trimestre', 'annee', 'perso'];
/* période choisie gardée sur cet appareil jusqu'au prochain changement (comme la devise) */
const CLE_PERIODE = 'mk-ventes-periode';
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
function lirePeriode() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_PERIODE)) || {};
    if (!PERIODES.includes(v.periode)) return { periode: 'tout', du: '', au: '' };
    return { periode: v.periode, du: JOUR.test(v.du) ? v.du : '', au: JOUR.test(v.au) ? v.au : '' };
  } catch { return { periode: 'tout', du: '', au: '' }; }
}
const ecrirePeriode = v => { try { localStorage.setItem(CLE_PERIODE, JSON.stringify(v)); } catch { /* stockage indisponible : effet pour cette visite */ } };

/**
 * Section du tableau de bord ; ouvrir(idSoiree, email) ouvre le détail d'une soirée (remboursements),
 * surOnglet(cle) : prévenu à chaque ouverture d'onglet (contenu lu à la demande).
 * extras : [{ cle, nom, noeud }] onglets en plus (détail d'une soirée, réservations de voyages) ; section.ouvrirOnglet(cle) en ouvre un.
 */
export function tableauVentes(donnees, { ouvrir, extras = [], surOnglet = () => {}, fonction = null } = {}) {
  let perso = lirePerso();
  const nom = (cle, defaut) => (perso[cle]?.nom || '').trim() || defaut;
  const vu = cle => !perso[cle]?.cache;
  const gardee = lirePeriode();
  const f = { ...gardee, type: '', destination: '', evenement: '', q: '' };
  const champ = (id, libelle, controle, aide) => el('div', { class: 'ad-champ' }, el('label', { for: id, texte: libelle }), controle, aide ? el('p', { class: 'ad-aide', id: id + '-aide', texte: aide }) : null);
  const option = (v, texte) => el('option', { value: v, texte });

  const fPeriode = el('select', { id: 'vt-periode' }, ...PERIODES.map(p => option(p, t('vt_p_' + p))));
  const fDu = el('input', { id: 'vt-du', type: 'date' }), fAu = el('input', { id: 'vt-au', type: 'date' });
  const dates = el('div', { class: 'ad-vt-dates', hidden: f.periode !== 'perso' }, champ('vt-du', t('vt_du'), fDu), champ('vt-au', t('vt_au'), fAu));
  fPeriode.value = f.periode; fDu.value = f.du; fAu.value = f.au;
  const garderPeriode = () => ecrirePeriode({ periode: fPeriode.value, du: fPeriode.value === 'perso' ? fDu.value : '', au: fPeriode.value === 'perso' ? fAu.value : '' });
  const fType = el('select', { id: 'vt-type' }, option('', t('vt_tous')), ...['soiree', 'pass', 'voyage'].map(x => option(x, t('vt_ty_' + x))));
  const fDest = el('select', { id: 'vt-destination' }, option('', t('vt_toutes')),
    ...(donnees.destinations || []).map(d => option(d.id, d.nom)), (donnees.voyages || []).length ? option('voyages', t('vt_ty_voyage')) : null);
  const fSoiree = el('select', { id: 'vt-soiree' });
  const devises = ['eur', 'usd'];
  let deviseLue = ''; try { deviseLue = localStorage.getItem(CLE_DEVISE) || ''; } catch { /* stockage indisponible */ }
  if (!devises.includes(deviseLue)) {
    const n = d => (donnees.commandes || []).filter(c => String(c.devise || 'eur').toLowerCase() === d).length;
    deviseLue = n('usd') > n('eur') ? 'usd' : 'eur';
  }
  const fDevise = el('select', { id: 'vt-devise', ...(Number(donnees.taux?.eur) > 0 ? { 'aria-describedby': 'vt-devise-aide' } : {}) }, ...devises.map(d => option(d, t('vt_dev_' + d))));
  fDevise.value = deviseLue;
  const tauxEur = Number(donnees.taux?.eur) || 0;
  fDevise.addEventListener('change', () => { try { localStorage.setItem(CLE_DEVISE, fDevise.value); } catch { /* idem */ } maj(); });
  const fQ = el('input', { id: 'vt-q', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('vt_chercher_aide') });
  const effacer = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-effacer': true, texte: t('vt_effacer'), onclick: () => {
    /* la période reste celle choisie (gardée) ; seuls les autres filtres sont remis */
    Object.assign(f, { type: '', destination: '', evenement: '', q: '' });
    fType.value = ''; fDest.value = ''; fQ.value = '';
    maj(); fType.focus();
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
    garderPeriode();
    maj();
  });
  for (const x of [fDu, fAu]) x.addEventListener('change', () => { garderPeriode(); maj(); });
  fType.addEventListener('change', () => { f.type = fType.value; maj(); });
  fDest.addEventListener('change', () => { f.destination = fDest.value; maj(); });
  fSoiree.addEventListener('change', () => { f.evenement = fSoiree.value; maj(); });
  fQ.addEventListener('input', () => { f.q = fQ.value.trim(); maj(); });

  const etat = {};
  let onglet = 'dashboard';
  const contenu = el('div', { 'data-vt-contenu': true });
  const nomsExtras = Object.fromEntries(extras.map(x => [x.cle, x.nom]));
  const tabs = ['dashboard', 'commandes', ...extras.map(x => x.cle)].map(o => el('button', { type: 'button', role: 'tab', id: 'vt-o-' + o, class: 'ad-vt-onglet', 'data-vt-onglet': o, 'aria-controls': 'vt-panneau', 'aria-selected': String(o === onglet), tabindex: o === onglet ? '0' : '-1', onclick: () => changerOnglet(o) },
    el('span', { texte: nomsExtras[o] || t('vt_o_' + o) }), o === 'commandes' ? el('span', { class: 'ad-vt-onglet-n', 'data-vt-n': true }) : null));
  const barreOnglets = el('div', { class: 'ad-vt-onglets', role: 'tablist', 'aria-label': t('vt_onglets') }, ...tabs);
  barreOnglets.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const i = tabs.findIndex(b => b.dataset.vtOnglet === onglet);
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    changerOnglet(tabs[j].dataset.vtOnglet); tabs[j].focus();
  });
  extras.forEach(x => { x.noeud.hidden = true; });
  const panneau = el('div', { id: 'vt-panneau', role: 'tabpanel', 'aria-labelledby': 'vt-o-dashboard', class: 'ad-vt-panneau' }, contenu, ...extras.map(x => x.noeud));
  function changerOnglet(o) {
    if (!tabs.some(b => b.dataset.vtOnglet === o)) return;
    onglet = o;
    const extra = o in nomsExtras;
    tabs.forEach(b => { const oui = b.dataset.vtOnglet === o; b.setAttribute('aria-selected', String(oui)); b.tabIndex = oui ? 0 : -1; });
    panneau.setAttribute('aria-labelledby', 'vt-o-' + o);
    extras.forEach(x => { x.noeud.hidden = x.cle !== o; });
    contenu.hidden = extra;
    barreFiltres.hidden = extra;
    persoZone.hidden = o !== 'dashboard';
    if (!extra) maj();
    surOnglet(o);
  }
  const barreFiltres = el('div', { class: 'ad-filtres ad-vt-filtres', role: 'group', 'aria-label': t('vt_filtres') },
      champ('vt-periode', t('vt_periode'), fPeriode), dates,
      champ('vt-type', t('vt_type'), fType), champ('vt-destination', t('vt_destination'), fDest), champ('vt-soiree', t('vt_soiree'), fSoiree),
      champ('vt-q', t('vt_chercher'), fQ),
      champ('vt-devise', t('vt_devise'), fDevise), effacer,
      tauxEur ? el('p', { class: 'ad-aide ad-vt-taux', id: 'vt-devise-aide', texte: t('vt_devise_aide', { x: (1 / tauxEur).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { maximumFractionDigits: 4 }) }) }) : null);
  const section = el('section', { class: 'ad-vt', 'data-ve-apercu': true, 'data-vt': true, 'aria-labelledby': 'vt-t' },
    el('h2', { id: 'vt-t', class: 'ad-cache', texte: t('ve_apercu') }),
    barreFiltres, barreOnglets);
  section.ouvrirOnglet = changerOnglet;
  const persoZone = panneauPerso();
  section.append(persoZone, panneau);

  function panneauPerso() {
    const corps = el('div', { class: 'ad-carte ad-vt-perso', id: 'vt-perso', 'data-vt-perso': true, hidden: true });
    const bt = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-perso-bt': true, 'aria-expanded': 'false', 'aria-controls': 'vt-perso', texte: t('vt_perso'),
      onclick: () => { const o = corps.hidden; corps.hidden = !o; bt.setAttribute('aria-expanded', String(o)); if (o) dessinerPerso(); } });
    const changer = (cle, champ, valeur) => {
      const x = { ...(perso[cle] || {}), [champ]: valeur };
      if (!x.nom) delete x.nom;
      if (!x.cache) delete x.cache;
      perso = { ...perso }; if (Object.keys(x).length) perso[cle] = x; else delete perso[cle];
      ecrirePerso(perso); maj();
    };
    function dessinerPerso() {
      const groupe = (titre, liste) => el('fieldset', { class: 'ad-vt-perso-g' }, el('legend', { texte: t(titre) }),
        ...liste.map(([cle, l]) => {
          const id = 'vt-p-' + cle.replace(/\./g, '-');
          const voir = el('input', { type: 'checkbox', role: 'switch', id: id + '-v', 'data-vt-voir': cle, checked: vu(cle), onchange: e => changer(cle, 'cache', !e.target.checked) });
          const entree = el('input', { id, 'data-vt-nom': cle, value: perso[cle]?.nom || '', placeholder: t(l), maxlength: 40, autocomplete: 'off', 'aria-label': t('vt_nom_de', { n: t(l) }), oninput: e => changer(cle, 'nom', e.target.value.trim()) });
          return el('div', { class: 'ad-vt-perso-l' }, entree, el('label', { class: 'ad-vt-perso-voir', for: id + '-v' }, voir, el('span', { texte: t('vt_afficher') })));
        }));
      remplir(corps, el('p', { class: 'ad-aide', texte: t('vt_perso_aide') }),
        el('div', { class: 'ad-vt-perso-grille' }, groupe('vt_perso_tuiles', ELEMENTS.tuiles), groupe('vt_perso_blocs', ELEMENTS.blocs), groupe('vt_perso_cols_soirees', ELEMENTS.cols_soirees)),
        el('div', { class: 'ad-actions' }, el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-perso-reset': true, texte: t('vt_tout_retablir'), onclick: () => { perso = {}; ecrirePerso(perso); maj(); dessinerPerso(); bt.focus(); } })));
    }
    return el('div', { class: 'ad-vt-perso-zone' }, bt, corps);
  }

  function filtres() {
    const p = f.periode === 'perso' ? { du: fDu.value, au: fAu.value } : periode(f.periode, aujourdhui());
    const [du, au] = p.du && p.au && p.du > p.au ? [p.au, p.du] : [p.du, p.au];
    return { du, au, type: f.type, destination: f.destination, evenement: f.evenement, q: f.q, devise: fDevise.value };
  }

  /** Changer les filtres depuis un visuel (clic sur une destination, fenêtre glissée…) : barre de filtres à jour, puis rendu. */
  function poser(ch) {
    Object.assign(f, ch);
    if ('periode' in ch) { fPeriode.value = f.periode; dates.hidden = f.periode !== 'perso'; if (f.periode === 'perso') { fDu.value = f.du; fAu.value = f.au; } }
    if ('type' in ch) fType.value = f.type;
    if ('destination' in ch) fDest.value = f.destination;
    if ('q' in ch) fQ.value = f.q;
    maj();
  }

  const taux = donnees.taux || {};
  const avecTaux = Number(taux.eur) > 0 && Number(taux.usd) > 0;
  const court = (c, devise) => (Number(c || 0) / 100).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { style: 'currency', currency: String(devise || 'usd').toUpperCase(), notation: 'compact', maximumFractionDigits: 1 });
  const jourHeure = iso => (iso ? new Date(iso).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  function maj() {
    remplirSoirees();
    const fl = filtres();
    const r = tableau(donnees, fl);
    effacer.hidden = !(f.type || f.destination || f.evenement || f.q);
    section.querySelector('[data-vt-n]').textContent = nombre(r.commandes.length);
    const devise = fl.devise && avecTaux ? fl.devise : r.devise;
    const evenements = (donnees.evenements || []).map(e => (avecTaux ? { ...e, devise, prix: (e.prix || []).map(p => ({ ...p, montant: convertir(p.montant, e.devise, devise, taux) })) } : e));
    if (onglet === 'commandes') {
      const nomDest = new Map((donnees.destinations || []).map(d => [d.id, d.nom]));
      const evs = new Map(evenements.map(e => [e.id, e]));
      remplir(contenu, vueCommandes({ r, etat, argent, jourHeure,
        destinationDe: c => (c.type === 'voyage' ? t('vt_ty_voyage') : nomDest.get(evs.get(c.evenement)?.destination) || ''),
        ouvrir,
        poserQ: q => poser({ q }) }));
      return;
    }
    const prec = periodePrecedente(fl.du, fl.au);
    remplir(contenu, dashboard({
      donnees, r, f, poser, vu, nom, argent, court, jourCourt, ouvrir, etat, mouvementReduit, auj: aujourdhui(),
      rToutes: tableau(donnees, { ...fl, du: '', au: '' }),
      rPrec: prec ? tableau(donnees, { ...fl, ...prec }) : null,
      evenements,
      evenementsFiltres: f.type === 'voyage' || f.destination === 'voyages' ? [] : evenements.filter(e => (!f.type || e.type === f.type) && (!f.destination || e.destination === f.destination) && (!f.evenement || e.id === f.evenement)),
      voirCommandes: ch => { etat.commandes = { ...(etat.commandes || {}), release: '', statut: '', scan: '', page: 0, ...ch }; changerOnglet('commandes'); },
      recap: tableSoirees,
      visiteurs: fonction ? () => blocVisiteurs({ fonction, du: fl.du, au: fl.au, etat, nomBillet: id => { const e = (donnees.evenements || []).find(x => x.id === id); return e ? e.nom : id; } }) : null,
    }));
  }

  const th = (texte, num) => el('th', { scope: 'col', class: num ? 'ad-num' : null, texte });
  const td = (texte, num) => el('td', { class: num ? 'ad-num' : null, texte });
  const table = (titre, attr, tete, corps, lignesTete) => el('section', { class: 'ad-carte ad-vt-bloc', [attr]: true }, el('h3', { id: attr + '-t', texte: titre }),
    el('div', { class: 'ad-vt-table', tabindex: '0', role: 'region', 'aria-labelledby': attr + '-t' },
      el('table', { class: 'ad-table ad-vt-t' }, el('thead', {}, ...(lignesTete || [el('tr', {}, ...tete)])), ...corps)));
  /* colonnes : [cle, libellé d'origine, numérique, cellule(ligne)] ; la 1re cellule visible est l'en-tête de ligne */
  const visibles = (prefixe, cols) => cols.filter(c => vu(prefixe + c[0])).map(([k, l, num, cellule]) => ({ cle: k, titre: nom(prefixe + k, t(l)), num, cellule }));
  const ligneDe = (cols, x, attrs) => el('tr', attrs, ...cols.map((c, i) => {
    const v = c.cellule(x);
    if (i) return td(v, c.num);
    return el('th', { scope: 'row', class: c.num ? 'ad-num' : null }, ...(Array.isArray(v) ? v : [v]));
  }));

  function tableSoirees(r) {
    if (!r.soirees.length || !vu('bloc.soirees')) return null;
    const prix = s => s.prixMin == null ? '—' : s.prixMin === s.prixMax ? argent(s.prixMin, s.devise) : `${argent(s.prixMin, s.devise)} – ${argent(s.prixMax, s.devise)}`;
    const cols = visibles('col.soirees.', [
      ['soiree', 'vt_c_soiree', 0, s => s.nom],
      ['date', 'vt_c_date', 0, s => (s.date ? jourCourt(s.date) : '—')],
      ['prix', 'vt_c_prix', 1, prix],
      ['capacite', 'vt_c_capacite', 1, s => (s.capacite == null ? t('vt_illimitee') : nombre(s.capacite))],
      ['commandes', 'vt_c_commandes', 1, s => nombre(s.commandes)],
      ['billets', 'vt_c_billets', 1, s => nombre(s.billets)],
      ['reelle', 'vt_c_reelle', 1, s => nombre(s.reelle)],
      ['encaisse', 'vt_c_encaisse', 1, s => sommes(s.encaisse)],
    ]);
    if (!cols.length) return null;
    /* ligne de total : libellé puis sommes des colonnes cumulables (commandes, billets, réelle, encaissé) */
    const SOMMES = { commandes: x => nombre(x.commandes), billets: x => nombre(x.billets), reelle: x => nombre(x.reelle), encaisse: x => sommes(x.encaisse) };
    /* niveaux pliables : année > groupe > type ; une ligne est cachée si un de ses niveaux parents est plié */
    const plies = etat.plies ||= new Set(r.soireesGroupes.slice(1).map(a => 'a:' + (a.annee || 'aucune')));
    const ligneTotal = (classe, libelle, x, attrs = {}, cle = '', parents = []) => el('tr', { class: classe, 'data-vt-parents': parents.join(' ') || null, ...attrs }, ...cols.map((c, i) => i
      ? td(SOMMES[c.cle] ? SOMMES[c.cle](x) : '', c.num)
      : el('th', { scope: 'rowgroup' }, cle ? el('button', { type: 'button', class: 'ad-vt-plier', 'data-vt-plier': cle, 'aria-expanded': String(!plies.has(cle)), 'aria-label': t('vt_plier', { n: libelle }), onclick: () => basculer(cle) },
        el('span', { class: 'ad-vt-chevron', 'aria-hidden': 'true' }), el('span', { texte: libelle })) : libelle)));
    const tete = [el('tr', {}, ...cols.map(c => th(c.titre, c.num))), ligneTotal('ad-vt-total', t('vt_total'), r.soireesTotal, { 'data-vt-total': '' })];
    const bloc = table(nom('bloc.soirees', t('vt_t_soirees')), 'data-vt-t-soirees', null,
      r.soireesGroupes.map(a => {
        const ka = 'a:' + (a.annee || 'aucune');
        return el('tbody', { 'data-vt-annee': a.annee || 'aucune' },
          ligneTotal('ad-vt-annee', a.annee || t('vt_sans_annee'), a.total, {}, ka),
          ...a.groupes.flatMap(g => {
            const kg = `${ka}|g:${g.id}`;
            return [
              ligneTotal('ad-vt-groupe', g.nom, g.total, { 'data-vt-groupe': g.id }, kg, [ka]),
              ...g.types.flatMap(ty => {
                const kt = `${kg}|t:${ty.type}`;
                return [
                  ligneTotal('ad-vt-type', ty.type === 'pass' ? t('vt_type_pass') : t('vt_type_soirees'), ty.total, {}, kt, [ka, kg]),
                  ...ty.lignes.map(s => ligneDe(cols, s, { 'data-vt-ligne': s.id, 'data-vt-parents': [ka, kg, kt].join(' ') })),
                ];
              }),
            ];
          }));
      }), tete);
    const appliquer = () => bloc.querySelectorAll('tr[data-vt-parents]').forEach(tr => { tr.hidden = tr.dataset.vtParents.split(' ').some(k => plies.has(k)); });
    function basculer(cle) {
      if (plies.has(cle)) plies.delete(cle); else plies.add(cle);
      bloc.querySelector(`[data-vt-plier="${CSS.escape(cle)}"]`)?.setAttribute('aria-expanded', String(!plies.has(cle)));
      appliquer();
    }
    appliquer();
    /* téléphone : date, prix, capacité et quantité réelle sont masquées pour que le tableau tienne en entier */
    const horsTel = cols.map((c, i) => (['date', 'prix', 'capacite', 'reelle'].includes(c.cle) ? i : -1)).filter(i => i >= 0);
    bloc.querySelectorAll('tr').forEach(tr => horsTel.forEach(i => tr.children[i]?.classList.add('ad-vd-hors-tel')));
    /* petit écran : les colonnes chiffrées défilent, le total encaissé reste à côté du titre */
    bloc.querySelector('h3').after(el('p', { class: 'ad-vt-total-court', 'data-vt-total-court': '', texte: `${t('vt_total')} : ${sommes(r.soireesTotal.encaisse)}` }));
    return bloc;
  }

  maj();
  return section;
}
