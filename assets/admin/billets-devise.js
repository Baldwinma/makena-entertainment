// Billetterie : devise du paiement d'une destination en euros. Interrupteur « dollars pour les acheteurs aux États-Unis »
// (Klarna et Cash App ne marchent qu'en dollars) et marge facultative sur le taux du jour.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { interrupteur } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { champ, compteur, ligne, pied } from './billets-pieces.js';
import { messageFin } from './billets-fin.js';
import { montrer } from './ouverture.js';

const MARGE_MAX = 5;
etendre({
  bv_titre: ['Devise du paiement', 'Payment currency'], bv_oui: ['Euros, dollars aux États-Unis', 'Euros, dollars in the United States'], bv_non: ['Euros pour tous', 'Euros for everyone'],
  bv_marge_l: ['marge {n} %', '{n}% margin'],
  bv_aide: ['Les prix restent affichés en euros. Aux États-Unis, l’acheteur voit le montant en dollars dans le panier, puis paie en dollars.', 'Prices stay in euros. In the United States, the buyer sees the dollar amount in the cart, then pays in dollars.'],
  bv_usd: ['Dollars aux États-Unis', 'Dollars in the United States'], bv_usd_s: ['Klarna et Cash App ne marchent qu’en dollars', 'Klarna and Cash App only work in dollars'],
  bv_marge: ['Marge sur le taux du jour (%)', 'Margin on the daily rate (%)'], bv_marge_a: ['De 0 à 5. À 0, le prix en dollars suit le taux du jour, sans supplément.', 'From 0 to 5. At 0, the dollar price follows the daily rate, with no extra.'],
  bv_fois: ['Le paiement en plusieurs fois et le paiement de groupe restent en euros.', 'Installments and group payments stay in euros.'],
  bv_enr: ['Enregistrer', 'Save'], bv_ok: ['Devise du paiement enregistrée.', 'Payment currency saved.'], bv_err: ['Entrez un nombre de 0 à 5.', 'Enter a number from 0 to 5.'],
});

/** Règle d'une destination ; sans réglage : dollars aux États-Unis, sans marge. */
const regleDe = (ctx, d) => ({ actif: true, marge: 0, ...ctx.devises.contenu.regles.find(r => r.destination === d) });

/** Ligne de la destination, seulement si elle vend en euros. */
export function ligneDevise(ctx, tous) {
  const d = ctx.etat.onglet, page = ctx.pageDe(d);
  if (!page || !ctx.devises || !tous.some(b => String(b.devise).toLowerCase() === 'eur')) return null;
  const r = regleDe(ctx, d);
  const sous = r.actif ? [t('bv_oui'), r.marge ? t('bv_marge_l', { n: r.marge }) : ''].filter(Boolean).join(', ') : t('bv_non');
  return ligne({ titre: t('bv_titre'), sous, faire: () => ouvrirDevise(ctx, tous, page), attrs: { 'data-bv-ouvrir': d } });
}

function ouvrirDevise(ctx, tous, page) {
  const d = page.id, r = regleDe(ctx, d), err = el('p', { class: 'mka-err', role: 'alert', id: 'bv-err' });
  let actif = r.actif, marge = String(r.marge || 0);
  const pas = compteur({ id: 'bv-marge', valeur: marge, pas: .5, min: 0, max: MARGE_MAX, nom: t('bv_marge'), attrs: { 'data-bv-marge': true, 'aria-describedby': 'bv-err' }, surSaisie: v => { marge = v; err.textContent = ''; pas.input.removeAttribute('aria-invalid'); } });
  const zone = champ(t('bv_marge'), pas, el('p', { class: 'vz-s', texte: t('bv_marge_a') }));
  montrer(zone, actif);
  const bt = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-bv-enregistrer': true, texte: t('bv_enr'), onclick: enregistrer });
  async function enregistrer() {
    const n = marge === '' ? NaN : Number(marge);
    if (actif && !(n >= 0 && n <= MARGE_MAX)) { err.textContent = t('bv_err'); pas.input.setAttribute('aria-invalid', 'true'); pas.input.focus(); return; }
    bt.disabled = true;
    try {
      const autres = ctx.devises.contenu.regles.filter(x => x.destination !== d);
      await ctx.devises.enregistrer({ regles: [...autres, { destination: d, actif, marge: actif ? n : r.marge || 0, billets: tous.map(b => b.id) }] });
      fermerPanneau(); ctx.annoncer(t('bv_ok'), { ton: 'ok' }); ctx.redessiner();
    } catch (e) { if (e?.statut === 401) return fermerPanneau(); err.textContent = messageFin(e); } finally { bt.disabled = false; }
  }
  ouvrirPanneau({ titre: t('bv_titre'), sous: page.titre, cle: 'devise:' + d, surFermeture: () => document.querySelector('[data-bv-ouvrir]')?.focus() },
    el('p', { texte: t('bv_aide') }),
    el('div', { class: 'bf-rels' }, el('div', { class: 'bf-rel' }, ligne({ titre: t('bv_usd'), sous: t('bv_usd_s'), attrs: { class: 'bl-li bl-li--fin' },
      fin: interrupteur({ actif, nom: t('bv_usd'), attrs: { 'data-bv-actif': true }, surChange: v => { actif = v; err.textContent = ''; montrer(zone, v); } }) }), zone)),
    el('p', { class: 'vz-s', texte: t('bv_fois') }), pied(err, bt));
}
