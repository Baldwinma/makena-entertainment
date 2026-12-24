// Page Ventes, vue Visiteurs : le tunnel de tout le site, les pages (toucher une page ouvre son propre tunnel), la provenance
// et les billets mis au panier. Compté par le site sans cookies ; seule la période s'applique.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { nombre, section, barres, vide, deux, zoneVisites } from './ventes-pieces.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { blocTunnel } from './ventes-tunnel.js';
import { sectionTunnel } from './ventes-resume.js';
import { nomSource } from './sources.js';

etendre({
  vv_inscription: ['Inscriptions reçues : {n}', 'Sign-ups received: {n}'],
  vv_pages: ['Visites par page', 'Visits by page'], vv_page: ['Page', 'Page'], vv_c_visites: ['Visites', 'Visits'], vv_c_ajouts: ['Panier', 'Cart'], vv_c_paiements: ['Paiement', 'Checkout'],
  vv_sources: ['D’où viennent les visiteurs', 'Where visitors come from'], vv_billets: ['Billets mis au panier', 'Tickets added to cart'],
  vv_tout: ['Voir toutes les pages ({n})', 'See all pages ({n})'],
  vv_vide: ['Aucune visite comptée sur cette période. Le compteur démarre à la mise en ligne de cette version : les visites d’avant n’y sont pas.', 'No visits in this period. Counting starts when this version goes live, so earlier visits are not included.'],
  vv_aide: ['Compté tout seul, sans cookies. Une visite = une ouverture de page. Seule la période s’applique ici, pas les autres filtres.', 'Counted automatically, without cookies. One visit = one page opening. Only the period applies here, not the other filters.'],
});

const PAGES_VUES = 10;

function tableauPages(pages) {
  const ouvrir = x => ouvrirPanneau({ titre: x.titre, sous: x.page, cle: 'page:' + x.page }, blocTunnel({ visites: x.visites, ajout: x.ajouts, paiement: x.paiements }));
  const ligne = (x, i) => el('tr', { 'data-vv-page': x.page, hidden: i >= PAGES_VUES }, el('th', { scope: 'row' }, el('button', { type: 'button', class: 'vz-tab-bt', onclick: () => ouvrir(x) }, el('span', { texte: x.titre }), x.titre === x.page ? null : el('small', { texte: x.page }))),
    ...[x.visites, x.ajouts, x.paiements].map(n => el('td', { texte: nombre(n) })));
  const corps = el('tbody', {}, ...pages.map(ligne));
  return section('pages', t('vv_pages'), {},
    el('table', { class: 'vz-t' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col', texte: t('vv_page') }), ...['visites', 'ajouts', 'paiements'].map(k => el('th', { scope: 'col', texte: t('vv_c_' + k) })))), corps),
    pages.length > PAGES_VUES ? el('button', { type: 'button', class: 'vz-bt', 'data-vv-tout': true, texte: t('vv_tout', { n: pages.length }), onclick: e => { corps.querySelectorAll('[hidden]').forEach(x => { x.hidden = false; }); e.currentTarget.remove(); } }) : null);
}

export function vueVisiteurs(ctx) {
  const nomBillet = id => (ctx.donnees.evenements || []).find(x => x.id === id)?.nom || id;
  return [
    ctx.vu('bloc.tunnel') ? sectionTunnel(ctx, { lien: false }) : null,
    zoneVisites(ctx, d => [
      d.pages.length ? tableauPages(d.pages) : (ctx.vu('bloc.tunnel') && !d.parcours.visites ? '' : vide(t('vv_vide'))),
      deux(d.sources.length ? section('provenance', t('vv_sources'), {}, barres(d.sources.map(s => ({ nom: nomSource(s.source), v: s.n })))) : '',
        d.ajouts.length ? section('ajouts', t('vv_billets'), {}, barres(d.ajouts.slice(0, PAGES_VUES).map(a => ({ nom: nomBillet(a.billet), v: a.n })), { couleur: 'var(--vz-mg)' })) : ''),
      el('p', { class: 'vz-note', texte: [d.parcours.inscription ? t('vv_inscription', { n: nombre(d.parcours.inscription) }) + '.' : '', t('vv_aide')].filter(Boolean).join(' ') }),
    ]),
  ];
}
