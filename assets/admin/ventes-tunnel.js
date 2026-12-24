// Page Ventes : le tunnel d'achat en entonnoir de verre. Toucher une étape la met en avant et dit ce qui s'y passe.
import { t, etendre, nomme } from './i18n.js';
import { el } from './dom.js';
import { compter } from './mouvement.js';
import { dessinEntonnoir } from './ventes-entonnoir.js';
import { tunnel } from './ventes-page-calc.js';
import { nombre, pourcent } from './ventes-pieces.js';

etendre({
  vt2_visites: ['Visites', 'Visits'], vt2_ajout: ['Ajouts au panier', 'Added to cart'], vt2_paiement: ['Paiements ouverts', 'Checkouts opened'], vt2_achat: ['Achats', 'Purchases'],
  vt2_suite: ['continuent', 'go on'],
  vt2_perte_visites: ['{n} sans rien ajouter', '{n} add nothing'], vt2_perte_ajout: ['{n} sans ouvrir le paiement', '{n} never open checkout'], vt2_perte_paiement: ['{n} sans payer', '{n} don’t pay'],
  vt2_partent: ['{n} partent', '{n} leave'],
  vt2_fuite: ['Plus grosse perte', 'Biggest loss'],
  vt2_total: ['{p} des visites finissent par un achat.', '{p} of visits end in a purchase.'], vt2_total_page: ['{p} des visites de cette page ouvrent le paiement.', '{p} of this page’s visits open checkout.'],
  vt2_conseil_visites: ['C’est sur la page que ça se joue : l’affiche, le prix et le bouton doivent se voir tout de suite.', 'It happens on the page: poster, price and button must show right away.'],
  vt2_conseil_ajout: ['Ils ont choisi un billet puis laissé le panier. Regardez le total et les frais affichés.', 'They picked a ticket then left the cart. Check the total and fees shown.'],
  vt2_conseil_paiement: ['Ils étaient devant le paiement. Une relance ou un moyen de paiement de plus peut suffire.', 'They were at checkout. A reminder or one more payment method may be enough.'],
  vt2_conseil_achat: ['Ils ont leur billet.', 'They have their ticket.'],
  vt2_legende: ['Touchez une étape. Les billets qui sortent sur le côté sont ceux qui partent.', 'Tap a stage. Tickets leaving on the side are the people who leave.'],
  vt2_rien: ['Aucune visite comptée sur cette période. Le compteur démarre à la mise en ligne de cette version : les visites d’avant n’y sont pas.', 'No visits in this period. Counting starts when this version goes live, so earlier visits are not included.'],
});

/** parcours : { visites, ajout, paiement, achat? } (sans achat : entonnoir d'une page). cle : même entonnoir d'un affichage à l'autre, sa forme et ses chiffres bougent. */
export function blocTunnel(parcours, { conseil = true, cle = 'site' } = {}) {
  const cles = ['visites', 'ajout', 'paiement', 'achat'].filter(k => parcours[k] !== undefined);
  const x = tunnel(cles.map(k => [k, Number(parcours[k]) || 0]));
  if (!x.etapes.some(e => e.n)) return el('p', { class: 'vz-vide', texte: t('vt2_rien') });
  const dessin = dessinEntonnoir(x.etapes.map(e => e.n), { cle, billet: parcours.achat !== undefined });
  const dire = el('p', { class: 'vz-tu-dire', 'aria-live': 'polite' });
  const total = x.total == null ? '' : t(parcours.achat === undefined ? 'vt2_total_page' : 'vt2_total', { p: pourcent(x.total) });
  let vise = null;
  const parler = () => { const c = vise ?? x.fuite; dire.replaceChildren(el('b', { texte: vise == null ? total + (x.fuite ? ' ' + nomme(t('vt2_fuite'), t('vt2_perte_' + x.fuite, { n: nombre(x.etapes.find(e => e.cle === x.fuite).partis) })) + '.' : '') : t('vt2_' + vise) + (vise === 'achat' ? '.' : ' : ' + t('vt2_perte_' + vise, { n: nombre(x.etapes.find(e => e.cle === vise).partis) }) + '.') }), conseil && c ? ' ' + t('vt2_conseil_' + c) : ''); };
  const li = (e, i) => {
    const fuite = e.cle === x.fuite, suite = i + 1 < x.etapes.length;
    const bt = el('button', { type: 'button', class: 'vz-tu-bt', 'aria-pressed': 'false', 'data-vz-viser': e.cle, onclick: () => {
      vise = vise === e.cle ? null : e.cle;
      bts.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vzViser === vise)));
      dessin.viser(vise == null ? null : i); parler();
    } },
    el('span', { class: 'vz-tu-g' }, compter(el('b', { class: 'vz-num' }), e.n, { format: nombre, cle: `tunnel.${cle}.${e.cle}` }), el('span', { texte: t('vt2_' + e.cle) })),
    suite ? el('span', { class: 'vz-tu-d' }, e.taux == null ? null : el('b', { texte: `${pourcent(e.taux)} ${t('vt2_suite')}` }),
      el('small', { class: fuite ? 'vz-fuite' : null, texte: t('vt2_partent', { n: nombre(e.partis) }) })) : null);
    return el('li', { 'data-vz-etape': e.cle, 'data-vz-fuite': fuite || null }, bt);
  };
  const lignes = x.etapes.map(li), bts = lignes.map(l => l.firstChild);
  parler();
  return el('div', { class: 'vz-tunnel', 'data-vz-tunnel': true }, el('div', { class: 'vz-tu-scene' }, dessin, el('ol', {}, ...lignes)), dire, el('p', { class: 'vz-s', texte: t('vt2_legende') }));
}
