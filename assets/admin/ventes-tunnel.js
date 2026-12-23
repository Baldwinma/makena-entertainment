// Page Ventes : le tunnel d'achat dessiné en entonnoir, une tranche par étape, large en haut et étroite en bas.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { svg } from './ventes-graphes.js';
import { tunnel } from './ventes-page-calc.js';
import { nombre, pourcent } from './ventes-pieces.js';

etendre({
  vt2_visites: ['Visites', 'Visits'], vt2_ajout: ['Ajouts au panier', 'Added to cart'], vt2_paiement: ['Paiements ouverts', 'Checkouts opened'], vt2_achat: ['Achats', 'Purchases'],
  vt2_suite: ['continuent', 'go on'],
  vt2_perte_visites: ['{n} sans rien ajouter', '{n} add nothing'], vt2_perte_ajout: ['{n} sans ouvrir le paiement', '{n} never open checkout'], vt2_perte_paiement: ['{n} sans payer', '{n} don’t pay'],
  vt2_fuite: ['Plus grosse perte', 'Biggest loss'],
  vt2_total: ['{p} des visites finissent par un achat.', '{p} of visits end in a purchase.'], vt2_total_page: ['{p} des visites de cette page ouvrent le paiement.', '{p} of this page’s visits open checkout.'],
  vt2_conseil_visites: ['C’est sur la page que ça se joue : l’affiche, le prix et le bouton doivent se voir tout de suite.', 'It happens on the page: poster, price and button must show right away.'],
  vt2_conseil_ajout: ['Ils ont choisi un billet puis laissé le panier. Regardez le total et les frais affichés.', 'They picked a ticket then left the cart. Check the total and fees shown.'],
  vt2_conseil_paiement: ['Ils étaient devant le paiement. Une relance ou un moyen de paiement de plus peut suffire.', 'They were at checkout. A reminder or one more payment method may be enough.'],
  vt2_rien: ['Aucune visite comptée sur cette période.', 'No visit counted in this period.'],
});

const L = 400, H = 100;
const MIN = 0.1; // une étape comptée reste toujours visible
/* une tranche de l'entonnoir : de sa largeur à celle de l'étape suivante ; la dernière est le goulot, droit */
function tranche(large, suivante, i) {
  const f = n => Math.round(n * 10) / 10, a = large * L / 2, b = suivante * L / 2, m = L / 2;
  return svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false', class: 'vz-tranche' },
    svg('path', { class: 'vz-tr-' + i, d: `M${f(m - a)} 0H${f(m + a)}L${f(m + b)} ${H}H${f(m - b)}Z` }));
}

/** parcours : { visites, ajout, paiement, achat? } (sans achat : entonnoir d'une page). */
export function blocTunnel(parcours, { conseil = true } = {}) {
  const cles = ['visites', 'ajout', 'paiement', 'achat'].filter(k => parcours[k] !== undefined);
  const x = tunnel(cles.map(k => [k, Number(parcours[k]) || 0]));
  if (!x.etapes.some(e => e.n)) return el('p', { class: 'vz-vide', texte: t('vt2_rien') });
  /* un entonnoir ne s'élargit jamais, même si une étape a été comptée plus que celle d'avant */
  const larges = x.etapes.reduce((l, e) => [...l, Math.min(l.at(-1) ?? 1, e.n ? Math.max(MIN, e.large) : 0)], []);
  const li = (e, i) => {
    const fuite = e.cle === x.fuite, suite = i + 1 < x.etapes.length;
    return el('li', { 'data-vz-etape': e.cle, 'data-vz-fuite': fuite || null },
      el('div', { class: 'vz-tu-g' }, el('b', { class: 'vz-num', texte: nombre(e.n) }), el('span', { texte: t('vt2_' + e.cle) })),
      tranche(larges[i], larges[i + 1] ?? larges[i], i),
      el('div', { class: 'vz-tu-d' }, !suite ? null : el('span', {}, e.taux == null ? null : el('b', { texte: `${pourcent(e.taux)} ${t('vt2_suite')}` })),
        !suite ? null : el('small', { class: fuite ? 'vz-fuite' : null, texte: (fuite ? t('vt2_fuite') + ' : ' : '') + t('vt2_perte_' + e.cle, { n: nombre(e.partis) }) })));
  };
  return el('div', { class: 'vz-tunnel', 'data-vz-tunnel': true }, el('ol', {}, ...x.etapes.map(li)),
    x.total == null ? null : el('p', { class: 'vz-tu-fin' }, el('b', { texte: t(parcours.achat === undefined ? 'vt2_total_page' : 'vt2_total', { p: pourcent(x.total) }) }), conseil && x.fuite ? ' ' + t('vt2_conseil_' + x.fuite) : null));
}
