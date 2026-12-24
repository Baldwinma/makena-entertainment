// Page Ventes : période et filtres (gardés sur l'appareil pour la période et la devise) et « Personnaliser l'affichage ».
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { enAnglais, jour } from './ventes-pieces.js';
import { NOMS_COLONNES } from './ventes-recap.js';
import { montrer } from './ouverture.js';

etendre({
  vt_filtres: ['Filtrer les ventes', 'Filter sales'], vt_filtres_s: ['S’applique à toute la page', 'Applies to the whole page'], vt_voir: ['Voir les ventes', 'See the sales'],
  vt_devise: ['Devise', 'Currency'], vt_dev_eur: ['Euro (€)', 'Euro (€)'], vt_dev_usd: ['Dollar ($)', 'Dollar ($)'],
  vt_devise_aide: ['Converti au taux du jour : 1 € = {x} $.', 'Converted at today’s rate: €1 = ${x}.'],
  vt_periode: ['Période', 'Period'], vt_p_tout: ['Depuis le début', 'All time'], vt_p_semaine: ['Cette semaine', 'This week'], vt_p_7j: ['7 jours', '7 days'], vt_p_30j: ['30 jours', '30 days'],
  vt_p_mois: ['Ce mois', 'This month'], vt_p_trimestre: ['Ce trimestre', 'This quarter'], vt_p_annee: ['Cette année', 'This year'], vt_p_perso: ['Dates choisies', 'Custom dates'], vt_du: ['Du', 'From'], vt_au: ['Au', 'To'],
  vt_type: ['Type', 'Type'], vt_tous: ['Tous', 'All'], vt_toutes: ['Toutes', 'All'], vt_ty_soiree: ['Soirées', 'Events'], vt_ty_pass: ['Pass', 'Passes'], vt_ty_voyage: ['Voyages', 'Trips'],
  vt_destination: ['Destination', 'Destination'], vt_soiree: ['Soirée ou pass', 'Event or pass'], vt_effacer: ['Effacer les filtres', 'Clear filters'],
  vt_perso: ['Personnaliser l’affichage', 'Customise the view'],
  vt_perso_aide: ['Renommez ou masquez les chiffres, les blocs et les colonnes. Un nom vide reprend le nom d’origine. Gardé sur cet appareil.', 'Rename or hide figures, blocks and columns. An empty name brings back the original. Kept on this device.'],
  vt_perso_tuiles: ['Chiffres clés', 'Key figures'], vt_perso_blocs: ['Blocs', 'Blocks'], vt_perso_cols_soirees: ['Colonnes du tableau par année', 'Yearly table columns'],
  vt_afficher: ['Afficher', 'Show'], vt_nom_de: ['Nom de « {n} »', 'Name of “{n}”'], vt_tout_retablir: ['Tout rétablir', 'Reset all'],
  vt_b_courbe: ['Courbe', 'Curve'],
});

const lire = cle => { try { return localStorage.getItem(cle); } catch { return null; } };
const lireJson = cle => { try { return JSON.parse(lire(cle)) || {}; } catch { return {}; } };
const garder = (cle, v) => { try { localStorage.setItem(cle, v); } catch { /* stockage indisponible : effet pour cette visite */ } };

const CLE_PERSO = 'mk-ventes-perso', CLE_DEVISE = 'mk-ventes-devise', CLE_PERIODE = 'mk-ventes-periode';
const PERIODES = ['7j', '30j', 'semaine', 'mois', 'trimestre', 'annee', 'tout', 'perso'];
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const DEVISES = ['eur', 'usd'];
/* Éléments personnalisables : clé stable → nom d'origine (traduit). */
const ELEMENTS = [
  ['vt_perso_tuiles', ['encaisse', 'billets', 'commandes', 'panier', 'visites'].map(k => ['tuile.' + k, 'vr_' + k])],
  ['vt_perso_blocs', [['courbe', 'vt_b_courbe'], ['tunnel', 'vr_tunnel'], ['remplissage', 'vr_remplissent'], ['savoir', 'vr_savoir'], ['destinations', 'vr_destinations'], ['types', 'vr_types'], ['recentes', 'vr_dernieres'], ['rythme', 'vs_rythme'], ['soirees', 'vt_t_soirees'], ['voyages', 'vs_voyages'], ['chaleur', 'vk_chaleur'], ['codes', 'vk_codes'], ['sources', 'vk_sources'], ['invits', 'vk_invits'], ['listes', 'vk_listes']].map(([k, l]) => ['bloc.' + k, l])],
  ['vt_perso_cols_soirees', NOMS_COLONNES.map(([k, l]) => ['col.soirees.' + k, l])],
];

const champ = (id, libelle, controle) => el('div', { class: 'mka-champ' }, el('label', { for: id, texte: libelle }), controle);
const option = (v, texte) => el('option', { value: v, texte });

/** État des filtres et ses commandes. `maj()` est appelé après chaque changement. */
export function filtresVentes(donnees, maj) {
  const lue = lireJson(CLE_PERIODE), connue = PERIODES.includes(lue.periode);
  const f = { periode: connue ? lue.periode : 'tout', du: connue && JOUR.test(lue.du) ? lue.du : '', au: connue && JOUR.test(lue.au) ? lue.au : '', type: '', destination: '', evenement: '' };
  let devise = lire(CLE_DEVISE) || '';
  if (!DEVISES.includes(devise)) { const n = d => (donnees.commandes || []).filter(c => String(c.devise || 'eur').toLowerCase() === d).length; devise = n('usd') > n('eur') ? 'usd' : 'eur'; }
  let perso = lireJson(CLE_PERSO);

  /* période : toujours à l'écran ; ses dates seulement si on les choisit */
  const fPeriode = el('select', { id: 'vt-periode', class: 'vz-choix-p', 'aria-label': t('vt_periode') }, ...PERIODES.map(p => option(p, t('vt_p_' + p))));
  const fDu = el('input', { id: 'vt-du', type: 'date' }), fAu = el('input', { id: 'vt-au', type: 'date' });
  const dates = el('div', { class: 'vz-dates' }, champ('vt-du', t('vt_du'), fDu), champ('vt-au', t('vt_au'), fAu));
  const refleter = () => { fPeriode.value = f.periode; fDu.value = f.du; fAu.value = f.au; montrer(dates, f.periode === 'perso'); };
  const noterPeriode = () => garder(CLE_PERIODE, JSON.stringify({ periode: f.periode, du: f.periode === 'perso' ? f.du : '', au: f.periode === 'perso' ? f.au : '' }));
  refleter();
  fPeriode.addEventListener('change', () => {
    f.periode = fPeriode.value;
    if (f.periode === 'perso') f.au ||= new Date().toISOString().slice(0, 10);
    refleter(); noterPeriode(); maj();
    if (f.periode === 'perso') fDu.focus();
  });
  for (const [x, k] of [[fDu, 'du'], [fAu, 'au']]) x.addEventListener('change', () => { f[k] = x.value; noterPeriode(); maj(); });

  /* Changer les filtres depuis la page (toucher une destination, choisir une période sur la courbe…). */
  const poser = ch => {
    Object.assign(f, ch);
    const e = (donnees.evenements || []).find(x => x.id === f.evenement);
    if (e && ((f.destination && e.destination !== f.destination) || (f.type && e.type !== f.type))) f.evenement = '';
    if ('periode' in ch) { refleter(); if (f.periode !== 'perso') noterPeriode(); }
    maj();
  };
  const effacer = () => poser({ type: '', destination: '', evenement: '' });
  const nomDest = id => (id === 'voyages' ? t('vt_ty_voyage') : (donnees.destinations || []).find(d => d.id === id)?.nom || id);
  const actifs = () => [['destination', f.destination && nomDest(f.destination)], ['type', f.type && t('vt_ty_' + f.type)], ['evenement', f.evenement && (donnees.evenements || []).find(e => e.id === f.evenement)?.nom]].filter(([, n]) => n);

  function ouvrir() {
    const choix = (id, options, cle) => { const s = el('select', { id }, ...options); s.value = f[cle]; s.addEventListener('change', () => { poser({ [cle]: s.value }); remplirSoirees(); vider.hidden = !actifs().length; }); return s; };
    const fDest = choix('vt-destination', [option('', t('vt_toutes')), ...(donnees.destinations || []).map(d => option(d.id, d.nom)), (donnees.voyages || []).length ? option('voyages', t('vt_ty_voyage')) : null].filter(Boolean), 'destination');
    const fType = choix('vt-type', [option('', t('vt_tous')), ...['soiree', 'pass', 'voyage'].map(x => option(x, t('vt_ty_' + x)))], 'type');
    const fSoiree = choix('vt-soiree', [], 'evenement');
    function remplirSoirees() {
      const l = f.type === 'voyage' || f.destination === 'voyages' ? [] : (donnees.evenements || []).filter(e => (!f.destination || e.destination === f.destination) && (!f.type || e.type === f.type));
      remplir(fSoiree, option('', t('vt_toutes')), ...l.map(e => option(e.id, [e.nom, e.date ? jour(e.date) : ''].filter(Boolean).join(', '))));
      fSoiree.value = f.evenement; fSoiree.disabled = !l.length;
    }
    remplirSoirees();
    const fDevise = el('select', { id: 'vt-devise' }, ...DEVISES.map(d => option(d, t('vt_dev_' + d))));
    fDevise.value = devise;
    fDevise.addEventListener('change', () => { devise = fDevise.value; garder(CLE_DEVISE, devise); maj(); });
    const taux = Number(donnees.taux?.eur) || 0;
    const vider = el('button', { type: 'button', class: 'vz-bt', 'data-vt-effacer': true, hidden: !actifs().length, texte: t('vt_effacer'), onclick: () => { effacer(); fDest.value = fType.value = ''; remplirSoirees(); vider.hidden = true; fDest.focus(); } });
    ouvrirPanneau({ titre: t('vt_filtres'), sous: t('vt_filtres_s'), cle: 'filtres' },
      el('div', { class: 'mka-filtres vz-champs', role: 'group', 'aria-label': t('vt_filtres') }, champ('vt-destination', t('vt_destination'), fDest), champ('vt-type', t('vt_type'), fType), champ('vt-soiree', t('vt_soiree'), fSoiree), champ('vt-devise', t('vt_devise'), fDevise)),
      taux ? el('p', { class: 'vz-s', texte: t('vt_devise_aide', { x: (1 / taux).toLocaleString(enAnglais() ? 'en-US' : 'fr-FR', { maximumFractionDigits: 4 }) }) }) : null,
      el('div', { class: 'vz-actes' }, el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-vz-voir': true, texte: t('vt_voir'), onclick: fermerPanneau }), vider),
      blocPerso());
  }

  function blocPerso() {
    const corps = el('div', { class: 'vz-pli-corps', 'data-vt-perso': true });
    const changer = (cle, k, valeur) => {
      const { [cle]: x = {}, ...reste } = perso, neuf = { ...x, [k]: valeur };
      for (const c of Object.keys(neuf)) if (!neuf[c]) delete neuf[c];
      perso = Object.keys(neuf).length ? { ...reste, [cle]: neuf } : reste;
      garder(CLE_PERSO, JSON.stringify(perso)); maj();
    };
    const dessiner = () => remplir(corps, el('p', { class: 'vz-s', texte: t('vt_perso_aide') }), ...ELEMENTS.map(([titre, l]) => el('fieldset', { class: 'vz-perso' }, el('legend', { texte: t(titre) }), ...l.map(([cle, libelle]) => {
      const id = 'vt-p-' + cle.replace(/\./g, '-'), origine = t(libelle);
      return el('div', { class: 'mka-vt-perso-l' },
        el('input', { id, 'data-vt-nom': cle, value: perso[cle]?.nom || '', placeholder: origine, maxlength: 40, autocomplete: 'off', 'aria-label': t('vt_nom_de', { n: origine }), oninput: e => changer(cle, 'nom', e.target.value.trim()) }),
        el('label', { class: 'mka-vt-perso-voir', for: id + '-v' }, el('input', { type: 'checkbox', role: 'switch', id: id + '-v', 'data-vt-voir': cle, checked: !perso[cle]?.cache, onchange: e => changer(cle, 'cache', !e.target.checked) }), el('span', { texte: t('vt_afficher') })));
    }))), el('button', { type: 'button', class: 'vz-bt', 'data-vt-perso-reset': true, texte: t('vt_tout_retablir'), onclick: () => { perso = {}; garder(CLE_PERSO, '{}'); maj(); dessiner(); bt.focus(); } }));
    dessiner();
    const bt = el('summary', { 'data-vt-perso-bt': true }, el('span', { texte: t('vt_perso') }));
    return el('details', { class: 'vz-pli' }, bt, corps);
  }

  return { f, poser, ouvrir, effacer, actifs, fPeriode, dates, devise: () => devise, nom: (cle, defaut) => (perso[cle]?.nom || '').trim() || defaut, vu: cle => !perso[cle]?.cache, nomDest };
}
