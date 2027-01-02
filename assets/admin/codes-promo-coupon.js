// Codes promo : le coupon à talon (code, billets concernés, jauge des utilisations, remise) et ses textes.
import { t, etendre, pct } from './i18n.js';
import { el } from './dom.js';
import { couleurDe, jourMois, nombre } from './ventes-pieces.js';
import { compter, pousser } from './mouvement.js';

etendre({
  cp_votre: ['VOTRE-CODE', 'YOUR-CODE'], cp_modifier_titre: ['Modifier {c}', 'Edit {c}'],
  cp_st_actif: ['Actif', 'Active'], cp_st_off: ['Coupé', 'Off'], cp_st_expire: ['Expiré', 'Expired'], cp_st_epuise: ['Épuisé', 'Used up'],
  cp_usages: ['utilisé {n} fois', 'Uses: {n}'], cp_usages_max: ['{n} / {m} utilisations', '{n} / {m} uses'], cp_jusque: ['jusqu’au {d}', 'until {d}'],
  cp_tout: ['Tous les billets', 'All tickets'], cp_n_billets: ['{n} billets', '{n} tickets'], cp_n_billets_1: ['1 billet', '1 ticket'], cp_aucun: ['Rien de choisi', 'Nothing chosen'], cp_plus_pass: ['pass compris', 'passes included'],
});

const auj = () => new Date().toISOString().slice(0, 10);
/** État d'un code : actif, off (coupé), expire, epuise. */
export function etatCode(c, n = 0) {
  if (c.actif === false) return 'off';
  if (c.fin && auj() > c.fin) return 'expire';
  if (Number.isInteger(c.max) && n >= c.max) return 'epuise';
  return 'actif';
}

export const remiseTexte = c => (c.type === 'montant' ? `−${Number(c.valeur || 0).toFixed(2).replace(/\.00$/, '')} €/$` : '−' + pct(c.valeur || 0));
/** noms : { billet: Map, destination: Map } */
export function porteeTexte(c, noms) {
  const l = c.portee === 'billets' ? c.billets.map(b => noms.billet.get(b.id) || b.id) : c.portee === 'destinations' ? c.destinations.map(x => noms.destination.get(x.id) || x.id) : [t('cp_tout')];
  const base = !l.length ? t('cp_aucun') : c.portee === 'billets' && l.length > 2 ? t('cp_n_billets', { n: l.length }) : l.join(', ');
  return c.pass && c.portee !== 'billets' ? `${base}, ${t('cp_plus_pass')}` : base;
}
/** Une destination : sa couleur, la même que dans Ventes ; des billets choisis : turquoise ; sinon magenta. */
const couleur = (c, destinations) => (c.portee === 'destinations' && c.destinations.length === 1 ? couleurDe(destinations, c.destinations[0].id) : c.portee === 'billets' ? 'var(--vz-tq)' : 'var(--vz-mg)');

/**
 * Coupon : .peindre(code, utilisations) le met à jour en place. `ouvrir` : la partie gauche devient un bouton ; `talon` : ce qui va sous la remise.
 * Sans `ouvrir` (aperçu du panneau) : ni jauge ni utilisations.
 */
export function coupon({ noms, destinations, ouvrir, talon, attrs = {} }) {
  const code = el('span', { class: 'cp-code' }), portee = el('small', { class: 'cp-portee' }), plein = el('i'), jauge = el('span', { class: 'cp-jauge', 'aria-hidden': 'true' }, plein);
  const etat = el('b', { class: 'cp-etat' }), nb = el('span'), fin = el('span'), bas = el('small', { class: 'cp-bas' }, etat, nb, fin), remise = el('span', { class: 'cp-remise' });
  const corps = [code, portee, ouvrir ? jauge : null, ouvrir ? bas : null].filter(Boolean);
  const gauche = ouvrir ? el('button', { type: 'button', class: 'cp-g', onclick: ouvrir }, ...corps) : el('div', { class: 'cp-g' }, ...corps);
  const noeud = el(ouvrir ? 'li' : 'div', { class: 'cp', ...attrs }, gauche, el('div', { class: 'cp-d' }, remise, talon || null));
  function peindre(c, n = 0) {
    const e = etatCode(c, n), max = Number.isInteger(c.max);
    noeud.dataset.cpEtat = e; noeud.style.setProperty('--c', couleur(c, destinations));
    code.textContent = c.code || t('cp_votre'); portee.textContent = porteeTexte(c, noms);
    remise.textContent = remiseTexte(c); remise.classList.toggle('cp-remise--long', remise.textContent.length > 7);
    if (!ouvrir) return;
    gauche.dataset.cpModifier = c.code; gauche.setAttribute('aria-label', [t('cp_modifier_titre', { c: c.code }), remise.textContent, portee.textContent, t('cp_st_' + e)].join(', '));
    etat.textContent = e === 'actif' ? '' : t('cp_st_' + e);
    compter(nb, n, { cle: 'cp:n' + c.code, format: v => (max ? t('cp_usages_max', { n: nombre(v), m: nombre(c.max) }) : t('cp_usages', { n: nombre(v) })) });
    fin.textContent = c.fin ? t('cp_jusque', { d: jourMois(c.fin) }) : '';
    jauge.hidden = !max;
    if (max) pousser(plein, 'width', Math.min(100, Math.round(100 * n / c.max)) + '%', { cle: 'cp:j' + c.code });
  }
  return { noeud, peindre };
}
