// Page Ventes : le cadre. Titre, période, bouton de filtres, cinq onglets (Résumé, Visiteurs, Soirées, Commandes, Clients)
// et le contexte partagé par les vues. Données de admin-sales-summary (« tableau ») ; calculs purs dans ventes-calc.js,
// ventes-dash-calc.js et ventes-page-calc.js.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { svg, mouvementReduit } from './ventes-graphes.js';
import { tableau, periode, convertir } from './ventes-calc.js';
import { listesEtGroupes } from './listes-pieces.js';
import { periodePrecedente, remplissage } from './ventes-dash-calc.js';
import { couleurDe } from './ventes-pieces.js';
import { filtresVentes } from './ventes-filtres.js';
import { boutonActualiser } from './mouvement.js';
import { boutonCloche } from './cloche.js';
import { fermerPanneau } from './ventes-panneau.js';
import { vueResume } from './ventes-resume.js';
import { vueVisiteurs } from './ventes-visiteurs.js';
import { vueSoirees, panneauSoiree, pli } from './ventes-soirees.js';
import { vueCommandes, reglerCommandes } from './ventes-commandes.js';
import { vueClients } from './ventes-clients.js';

etendre({
  vt_onglets: ['Vues des ventes', 'Sales views'], vt_o_resume: ['Résumé', 'Summary'], vt_o_visiteurs: ['Visiteurs', 'Visitors'], vt_o_soirees: ['Soirées', 'Events'], vt_o_commandes: ['Commandes', 'Orders'], vt_o_clients: ['Clients', 'Customers'],
  vt_filtrer: ['Filtrer', 'Filter'], vt_filtrer_n: ['Filtrer, {n} filtre(s) actif(s)', 'Filter, {n} active'], vt_retirer: ['Retirer le filtre {n}', 'Remove filter {n}'],
  vt_tests: ['{n} achats de test retirés des chiffres.', '{n} test purchases left out of the figures.'], vt_test: ['1 achat de test retiré des chiffres.', '1 test purchase left out of the figures.'],
  vk_listes: ['Listes et groupes', 'Lists and groups'],
});

const VUES = { resume: vueResume, visiteurs: vueVisiteurs, soirees: vueSoirees, commandes: vueCommandes, clients: vueClients };
const picto = () => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M4 7h16M7 12h10M10 17h4' }));

const FILTRES = ['type', 'destination', 'evenement'];
/**
 * titre : nœud h1. catalogue : [{ id, name, date }], tous les billets ouvrables. detail : { commandes(zone, id, email), email(zone, id) }. lectures : { voyages, afriskii, listes, groupes }
 * (fonctions qui remplissent une zone, lues à l'ouverture). Le nœud rendu porte ouvrirOnglet(cle) et ouvrirVoyages().
 */
export function tableauVentes(donnees, { titre, catalogue = [], fonction = null, detail, lectures, depart = {} }) {
  const etat = {};
  let onglet = VUES[depart.onglet] ? depart.onglet : 'resume';
  const auj = new Date().toISOString().slice(0, 10);
  const fi = filtresVentes(donnees, () => maj());
  const { f, poser } = fi;
  for (const k of FILTRES) if (depart[k]) f[k] = depart[k];

  /* contenus lus à la demande, gardés d'une vue à l'autre */
  const plis = {
    voyages: pli('voyages', t('vs_resas_t'), lectures.voyages, { attrs: { id: 've-voyages', 'data-ve-voyages': true } }), afriskii: pli('afriskii', t('vs_afriskii'), lectures.afriskii, { attrs: { 'data-ve-afriskii': true } }),
    listes: listesEtGroupes(t('vk_listes'), lectures, { refus: (donnees.commandes || []).filter(c => c.fois?.etat === 'refuse').length }),
  };

  /* visites : une lecture par période, partagée par toutes les vues ; une lecture ratée se retente */
  const lues = new Map();
  const cleDe = p => `${p.du || ''}|${p.au || ''}`;
  function lireVisites(p) {
    const cle = cleDe(p), deja = lues.get(cle);
    if (deja) return deja.promesse;
    const x = { d: null };
    x.promesse = fonction('admin-site', { query: `?action=passages&du=${p.du || ''}&au=${p.au || ''}` }).then(d => { x.d = d; return d; }, e => { lues.delete(cle); throw e; });
    lues.set(cle, x);
    return x.promesse;
  }

  const compte = el('b', { hidden: true, 'aria-hidden': 'true' });
  const btFiltrer = el('button', { type: 'button', class: 'vz-rond', 'data-vz-filtrer': true, onclick: fi.ouvrir }, picto(), compte);
  const actifs = el('div', { class: 'vz-actifs', 'data-vz-actifs': true });
  const trait = el('i', { class: 'vz-trait-o', 'aria-hidden': 'true' });
  const tabs = Object.keys(VUES).map(o => el('button', { type: 'button', role: 'tab', id: 'vt-o-' + o, 'data-vt-onglet': o, 'aria-controls': 'vt-panneau', onclick: () => ouvrirOnglet(o), texte: t('vt_o_' + o) }));
  const barre = el('div', { class: 'vz-onglets', role: 'tablist', 'aria-label': t('vt_onglets') }, trait, ...tabs);
  barre.addEventListener('keydown', e => {
    const i = tabs.findIndex(b => b.dataset.vtOnglet === onglet), n = tabs.length;
    const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (j == null) return;
    e.preventDefault(); ouvrirOnglet(tabs[j].dataset.vtOnglet); tabs[j].focus();
  });
  const vue = el('div', { id: 'vt-panneau', role: 'tabpanel', class: 'vz-vue' });
  const n = Number(donnees.tests) || 0;
  const page = el('div', { class: 'vz', 'data-vt': true },
    el('div', { class: 'vz-tete' }, titre, fi.fPeriode, btFiltrer, boutonCloche(), boutonActualiser()), fi.dates, barre, actifs, vue,
    n ? el('p', { class: 'vz-note', 'data-vz-tests': n, texte: n === 1 ? t('vt_test') : t('vt_tests', { n }) }) : null);

  function placerTrait() {
    const b = tabs.find(x => x.dataset.vtOnglet === onglet);
    if (!b?.offsetWidth) return;
    trait.style.width = b.offsetWidth - 8 + 'px';
    trait.style.transform = `translateX(${b.offsetLeft + 4}px)`;
  }
  new ResizeObserver(placerTrait).observe(barre);

  function ouvrirOnglet(o) {
    if (!VUES[o]) return;
    const change = o !== onglet;
    onglet = o;
    maj();
    if (!change) return;
    if (!mouvementReduit()) vue.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    if (barre.getBoundingClientRect().top <= 0) page.scrollIntoView({ block: 'start' });
  }
  const ouvrirVoyages = () => { fi.effacer(); ouvrirOnglet('soirees'); plis.voyages.open = true; plis.voyages.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' }); };

  const taux = donnees.taux || {}, avecTaux = Number(taux.eur) > 0 && Number(taux.usd) > 0;
  function contexte() {
    const p = f.periode === 'perso' ? { du: f.du, au: f.au } : periode(f.periode, auj);
    const [du, au] = p.du && p.au && p.du > p.au ? [p.au, p.du] : [p.du, p.au];
    const fl = { du, au, type: f.type, destination: f.destination, evenement: f.evenement, devise: fi.devise() };
    const r = tableau(donnees, fl), devise = avecTaux ? fl.devise : r.devise, prec = periodePrecedente(du, au);
    const evenements = (donnees.evenements || []).map(e => (avecTaux ? { ...e, devise, prix: (e.prix || []).map(x => ({ ...x, montant: convertir(x.montant, e.devise, devise, taux) })) } : e));
    const gardes = f.type === 'voyage' || f.destination === 'voyages' ? [] : evenements.filter(e => (!f.type || e.type === f.type) && (!f.destination || e.destination === f.destination) && (!f.evenement || e.id === f.evenement));
    /* remplissage : ventes depuis l'ouverture, pas seulement celles de la période */
    const rToutes = tableau(donnees, { ...fl, du: '', au: '' });
    const paresseux = calcul => { let v; return () => (v ??= calcul()); };
    const destination = id => evenements.find(e => e.id === id)?.destination;
    const ctx = {
      donnees, r, rToutes, rPrec: prec ? tableau(donnees, { ...fl, ...prec }) : null, f, fl, etat, auj, evenements, catalogue, detail, plis, poser, vu: fi.vu, nom: fi.nom,
      nomDest: id => (donnees.destinations || []).find(d => d.id === id)?.nom || '', couleur: id => couleurDe(donnees.destinations, id),
      lignes: paresseux(() => remplissage(gardes, rToutes.commandes.filter(c => c.type !== 'voyage'), { auj })),
      toutesLignes: paresseux(() => remplissage(evenements, tableau(donnees, { devise: fl.devise }).commandes.filter(c => c.type !== 'voyage'), { auj })),
      connue: id => [...evenements, ...catalogue].some(e => e.id === id), destinationDe: c => (c.type === 'voyage' ? t('vt_ty_voyage') : ctx.nomDest(destination(c.evenement))),
      visites: fonction ? () => lireVisites(fl) : null, visitesLues: () => lues.get(cleDe(fl))?.d || null, visitesPrec: () => (prec ? lireVisites(prec) : Promise.resolve(null)),
      aller: ouvrirOnglet, ouvrirVoyages, voirPlan: lectures.plan, ouvrirSoiree: (id, o) => panneauSoiree(ctx, id, o),
      voirCommandes: ch => { reglerCommandes(etat, ch); ouvrirOnglet('commandes'); }, voirSoiree: id => { fermerPanneau(); poser({ type: '', destination: '', evenement: id }); ouvrirOnglet('resume'); },
    };
    return ctx;
  }

  function maj() {
    const focus = document.activeElement?.closest?.('[data-vz-cle]')?.dataset.vzCle;
    tabs.forEach(b => { const oui = b.dataset.vtOnglet === onglet; b.setAttribute('aria-selected', String(oui)); b.tabIndex = oui ? 0 : -1; });
    vue.setAttribute('aria-labelledby', 'vt-o-' + onglet);
    const l = fi.actifs();
    compte.hidden = !l.length; compte.textContent = l.length;
    btFiltrer.setAttribute('aria-label', l.length ? t('vt_filtrer_n', { n: l.length }) : t('vt_filtrer'));
    actifs.hidden = !l.length;
    remplir(actifs, ...l.map(([cle, nom]) => el('button', { type: 'button', 'data-vz-oter': cle, 'aria-label': t('vt_retirer', { n: nom }), onclick: () => { poser({ [cle]: '' }); btFiltrer.focus(); } }, nom, el('span', { 'aria-hidden': 'true', texte: '×' }))));
    vue.dataset.vzVue = onglet;
    remplir(vue, ...VUES[onglet](contexte()).filter(Boolean));
    placerTrait();
    if (focus) vue.querySelector(`[data-vz-cle="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  maj();
  /* vue : onglet et filtres, repris quand l'écran est actualisé */
  return Object.assign(page, { ouvrirOnglet, ouvrirVoyages, vue: () => ({ onglet, ...Object.fromEntries(FILTRES.map(k => [k, f[k]])) }) });
}
