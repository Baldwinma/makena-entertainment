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
  vt_devise: ['Devise', 'Currency'], vt_dev_eur: ['Euro (€)', 'Euro (€)'], vt_dev_usd: ['Dollar ($)', 'Dollar ($)'],
  vt_devise_aide: ['Converti au taux du jour : 1 € = {x} $.', 'Converted at today’s rate: €1 = ${x}.'],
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
  vt_perso: ['Personnaliser l’affichage', 'Customise the view'],
  vt_perso_aide: ['Renommez ou masquez les chiffres, les blocs et les colonnes. Un nom vide reprend le nom d’origine. Gardé sur cet appareil.', 'Rename or hide figures, blocks and columns. An empty name brings back the original. Kept on this device.'],
  vt_perso_tuiles: ['Chiffres clés', 'Key figures'], vt_perso_blocs: ['Blocs', 'Blocks'],
  vt_perso_cols_soirees: ['Colonnes des soirées', 'Event columns'], vt_perso_cols_codes: ['Colonnes des codes', 'Code columns'],
  vt_afficher: ['Afficher', 'Show'], vt_nom_de: ['Nom de « {n} »', 'Name of “{n}”'], vt_tout_retablir: ['Tout rétablir', 'Reset all'],
  vt_voir_chiffres: ['Voir les chiffres', 'See the figures'],
  vt_histo_nom: ['Encaissé dans le temps', 'Collected over time'],
  vt_h_jour: ['Encaissé par jour', 'Collected per day'], vt_h_semaine: ['Encaissé par semaine', 'Collected per week'], vt_h_mois: ['Encaissé par mois', 'Collected per month'], vt_reste: ['{m} à encaisser', '{m} to collect'],
  vt_commandes: ['Commandes payées', 'Paid orders'], vt_commandes_vide: ['Aucune commande pour ces filtres.', 'No orders for these filters.'],
  vt_csv: ['Exporter en CSV', 'Export CSV'],
  vt_t_soirees: ['Ventes par année et groupe d’events', 'Sales by year and event group'],
  vt_total: ['Total', 'Total'], vt_sans_annee: ['Sans année', 'No year'],
  vt_type_pass: ['Pass', 'Passes'], vt_type_soirees: ['Events', 'Events'],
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
const CLE_PERSO = 'mk-ventes-perso';
const lirePerso = () => { try { return JSON.parse(localStorage.getItem(CLE_PERSO)) || {}; } catch { return {}; } };
const ecrirePerso = p => { try { localStorage.setItem(CLE_PERSO, JSON.stringify(p)); } catch { /* stockage indisponible : effet pour cette visite */ } };
/* Éléments personnalisables : clé stable → nom d'origine (traduit). */
const ELEMENTS = {
  tuiles: [['encaisse', 've_t_encaisse'], ['commandes', 've_t_commandes'], ['billets', 've_t_billets'], ['reelle', 'vt_reelle'], ['panier', 've_t_panier'], ['acheteurs', 've_t_acheteurs']].map(([k, l]) => ['tuile.' + k, l]),
  blocs: [['histo', 'vt_histo_nom'], ['arbre', 'vt_arbre'], ['commandes', 'vt_commandes'], ['soirees', 'vt_t_soirees'], ['codes', 'vt_t_codes']].map(([k, l]) => ['bloc.' + k, l]),
  cols_soirees: [['soiree', 'vt_c_soiree'], ['date', 'vt_c_date'], ['prix', 'vt_c_prix'], ['capacite', 'vt_c_capacite'], ['commandes', 'vt_c_commandes'], ['billets', 'vt_c_billets'], ['reelle', 'vt_c_reelle'], ['encaisse', 'vt_c_encaisse']].map(([k, l]) => ['col.soirees.' + k, l]),
  cols_codes: [['code', 'vt_c_code'], ['amb', 'vt_c_amb'], ['commandes', 'vt_c_commandes'], ['billets', 'vt_c_billets'], ['reelle', 'vt_c_reelle'], ['encaisse', 'vt_c_encaisse'], ['remise', 'vt_c_remise']].map(([k, l]) => ['col.codes.' + k, l]),
};
const CLE_DEVISE = 'mk-ventes-devise';
const PERIODES = ['tout', 'semaine', 'mois', 'trimestre', 'annee', 'perso'];

/** Section du tableau de bord ; ouvrir(idSoiree) ouvre le détail d'une soirée, voirVoyages() descend aux réservations. */
export function tableauVentes(donnees, { ouvrir, voirVoyages } = {}) {
  let perso = lirePerso();
  const nom = (cle, defaut) => (perso[cle]?.nom || '').trim() || defaut;
  const vu = cle => !perso[cle]?.cache;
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
      champ('vt-q', t('vt_chercher'), fQ),
      champ('vt-devise', t('vt_devise'), fDevise), effacer,
      tauxEur ? el('p', { class: 'ad-aide ad-vt-taux', id: 'vt-devise-aide', texte: t('vt_devise_aide', { x: (1 / tauxEur).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { maximumFractionDigits: 4 }) }) }) : null),
    panneauPerso(),
    contenu);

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
          const voir = el('input', { type: 'checkbox', id: id + '-v', 'data-vt-voir': cle, checked: vu(cle), onchange: e => changer(cle, 'cache', !e.target.checked) });
          const entree = el('input', { id, 'data-vt-nom': cle, value: perso[cle]?.nom || '', placeholder: t(l), maxlength: 40, autocomplete: 'off', 'aria-label': t('vt_nom_de', { n: t(l) }), oninput: e => changer(cle, 'nom', e.target.value.trim()) });
          return el('div', { class: 'ad-vt-perso-l' }, entree, el('label', { class: 'ad-vt-perso-voir', for: id + '-v' }, voir, el('span', { texte: t('vt_afficher') })));
        }));
      remplir(corps, el('p', { class: 'ad-aide', texte: t('vt_perso_aide') }),
        el('div', { class: 'ad-vt-perso-grille' }, groupe('vt_perso_tuiles', ELEMENTS.tuiles), groupe('vt_perso_blocs', ELEMENTS.blocs), groupe('vt_perso_cols_soirees', ELEMENTS.cols_soirees), groupe('vt_perso_cols_codes', ELEMENTS.cols_codes)),
        el('div', { class: 'ad-actions' }, el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-perso-reset': true, texte: t('vt_tout_retablir'), onclick: () => { perso = {}; ecrirePerso(perso); maj(); dessinerPerso(); bt.focus(); } })));
    }
    return el('div', { class: 'ad-vt-perso-zone' }, bt, corps);
  }

  function filtres() {
    const p = f.periode === 'perso' ? { du: fDu.value, au: fAu.value } : periode(f.periode, aujourdhui());
    const [du, au] = p.du && p.au && p.du > p.au ? [p.au, p.du] : [p.du, p.au];
    return { du, au, type: f.type, destination: f.destination, evenement: f.evenement, q: f.q, devise: fDevise.value };
  }

  function maj() {
    remplirSoirees();
    const r = tableau(donnees, filtres());
    effacer.hidden = !(f.periode !== 'tout' || f.type || f.destination || f.evenement || f.q);
    remplir(contenu, chiffres(r), histo(r), grille(arbre(r), commandes(r)), tableSoirees(r), tableCodes(r));
  }

  const grille = (...blocs) => { const l = blocs.filter(Boolean); return l.length ? el('div', { class: 'ad-apercu-grille ad-vt-grille' + (l.length === 1 ? ' ad-vt-grille--1' : '') }, ...l) : null; };

  function chiffres(r) {
    const x = r.totaux;
    const l = [
      { cle: 'encaisse', libelle: t('ve_t_encaisse'), valeur: sommes(x.encaisse) },
      { cle: 'commandes', libelle: t('ve_t_commandes'), valeur: nombre(x.commandes) },
      { cle: 'billets', libelle: t('ve_t_billets'), valeur: nombre(x.billets) },
      { cle: 'reelle', libelle: t('vt_reelle'), valeur: nombre(x.reelle), sous: t('vt_reelle_aide') },
      { cle: 'panier', libelle: t('ve_t_panier'), valeur: argent(x.panier, r.devise) },
      { cle: 'acheteurs', libelle: t('ve_t_acheteurs'), valeur: nombre(x.acheteurs) },
    ].filter(x => vu('tuile.' + x.cle)).map(x => ({ ...x, libelle: nom('tuile.' + x.cle, x.libelle) }));
    return l.length ? tuiles(l) : null;
  }

  function histo(r) {
    if (!r.parJour.length || !vu('bloc.histo')) return null;
    const total = r.parJour.reduce((s, j) => s + j.valeur, 0);
    const meilleur = r.parJour.reduce((a, j) => (j.valeur > (a?.valeur || 0) ? j : a), null);
    const fmt = v => argent(v, r.devise);
    const h = nom('bloc.histo', t('vt_h_' + r.pas));
    return el('div', { class: 'ad-vt-histo' }, histogramme(r.parJour, { format: fmt, titre: h, aujourdhui: r.pas === 'jour' ? aujourdhui() : null,
      resume: meilleur ? t('vt_histo_resume', { h, m: fmt(total), j: jourCourt(meilleur.jour), b: fmt(meilleur.valeur) }) : t('vt_histo_vide', { h }),
      colonne: { voir: t('vt_voir_chiffres'), jour: r.pas === 'jour' ? t('ve_col_jour') : t('vt_periode'), valeur: t('ve_col_montant') } }));
  }

  function arbre(r) {
    const noeud = (n, i) => {
      const voyage = n.id === 'voyages';
      const enfants = n.enfants.map(e => {
        const corps = [el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: e.nom }),
          el('span', { class: 'ad-recentes-d', texte: voyage ? [resumeVoyage(e), e.reste ? t('vt_reste', { m: argent(e.reste, r.devise) }) : ''].filter(Boolean).join(' · ')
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
    if (!vu('bloc.arbre')) return null;
    const titre = nom('bloc.arbre', t('vt_arbre'));
    return el('section', { class: 'ad-carte ad-vt-bloc', 'data-vt-arbre': true }, el('h3', { texte: titre }),
      el('div', { class: 'ad-vt-defile', tabindex: '0', 'aria-label': titre },
        ...(r.arbre.length ? r.arbre.map(noeud) : [el('p', { class: 'ad-vide', texte: t('vt_arbre_vide') })])));
  }

  function commandes(r) {
    const csv = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vt-csv': true, texte: t('vt_csv'), disabled: !r.commandes.length, onclick: () => telechargerCsv(`ventes-${aujourdhui()}.csv`, [
      ['order', 'date', 'type', 'event', 'name', 'email', 'tickets', 'real_quantity', 'paid', 'currency', 'promo_code', 'discount'],
      ...r.commandes.map(c => [c.ref || c.id, c.date, c.type, c.soiree, c.nom, c.email, c.quantite, c.reelle, (c.montant || 0) / 100, c.devise, c.code || '', (c.remise || 0) / 100]),
    ]) });
    if (!vu('bloc.commandes')) return null;
    const titre = nom('bloc.commandes', t('vt_commandes'));
    return el('section', { class: 'ad-carte ad-vt-bloc', 'data-vt-commandes': true },
      el('div', { class: 'ad-entete-section' }, el('h3', { texte: `${titre} · ${nombre(r.commandes.length)}` }), csv),
      el('div', { class: 'ad-vt-defile', tabindex: '0', 'aria-label': titre },
        r.commandes.length ? el('ul', { class: 'ad-recentes', role: 'list' }, ...r.commandes.map(c => el('li', { 'data-vt-commande': c.id },
          el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' },
            el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: c.nom || c.email || '—' }),
              el('span', { class: 'ad-recentes-d', texte: [c.soiree, c.type === 'voyage' ? t('vo_personnes', { n: c.quantite }) : '× ' + c.quantite, c.code ? c.code : '', jourCourt(c.date)].filter(Boolean).join(' · ') })),
            el('span', { class: 'ad-recentes-v', texte: argent(c.montant, c.devise) })))))
          : el('p', { class: 'ad-vide', texte: t('vt_commandes_vide') })));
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
    const ligneTotal = (classe, libelle, x, attrs = {}) => el('tr', { class: classe, ...attrs }, ...cols.map((c, i) => i
      ? td(SOMMES[c.cle] ? SOMMES[c.cle](x) : '', c.num)
      : el('th', { scope: 'rowgroup', texte: libelle })));
    const tete = [el('tr', {}, ...cols.map(c => th(c.titre, c.num))), ligneTotal('ad-vt-total', t('vt_total'), r.soireesTotal, { 'data-vt-total': '' })];
    const bloc = table(nom('bloc.soirees', t('vt_t_soirees')), 'data-vt-t-soirees', null,
      r.soireesGroupes.map(a => el('tbody', { 'data-vt-annee': a.annee || 'aucune' },
        ligneTotal('ad-vt-annee', a.annee || t('vt_sans_annee'), a.total),
        ...a.groupes.flatMap(g => [
          ligneTotal('ad-vt-groupe', g.nom, g.total, { 'data-vt-groupe': g.id }),
          ...g.types.flatMap(ty => [
            ligneTotal('ad-vt-type', ty.type === 'pass' ? t('vt_type_pass') : t('vt_type_soirees'), ty.total),
            ...ty.lignes.map(s => ligneDe(cols, s, { 'data-vt-ligne': s.id })),
          ]),
        ]))), tete);
    /* petit écran : les colonnes chiffrées défilent, le total encaissé reste à côté du titre */
    bloc.querySelector('h3').append(el('span', { class: 'ad-vt-total-court', 'data-vt-total-court': '', texte: `${t('vt_total')} : ${sommes(r.soireesTotal.encaisse)}` }));
    return bloc;
  }

  function tableCodes(r) {
    if (!vu('bloc.codes')) return null;
    const cols = visibles('col.codes.', [
      ['code', 'vt_c_code', 0, c => c.code], ['amb', 'vt_c_amb', 0, c => c.ambassadeur || '—'],
      ['commandes', 'vt_c_commandes', 1, c => nombre(c.commandes)], ['billets', 'vt_c_billets', 1, c => nombre(c.billets)],
      ['reelle', 'vt_c_reelle', 1, c => nombre(c.reelle)], ['encaisse', 'vt_c_encaisse', 1, c => sommes(c.encaisse)], ['remise', 'vt_c_remise', 1, c => sommes(c.remise)],
    ]);
    if (!cols.length) return null;
    const corps = r.codes.length ? r.codes.map(c => ligneDe(cols, c, { 'data-vt-code': c.code }))
      : [el('tr', {}, el('td', { colspan: String(cols.length), class: 'ad-vide', texte: t('vt_codes_vide') }))];
    return table(nom('bloc.codes', t('vt_t_codes')), 'data-vt-t-codes', cols.map(c => th(c.titre, c.num)), [el('tbody', {}, ...corps)]);
  }

  maj();
  return section;
}
