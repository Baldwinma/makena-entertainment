// Ventes → Groupes : paiements groupés (un lien par ami). Un groupe par ligne (soirée, parts payées / personnes, délai),
// qui se déplie : chaque personne avec son e-mail et le statut de sa part. Lit admin-groupes.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';

etendre({
  gr_titre: ['Groupes', 'Groups'],
  gr_intro: ['Paiements groupés : chaque ami paie sa part avec son lien. Une part non payée au délai est remise en vente ; les parts payées gardent leur billet.', 'Group payments: each friend pays their share with their own link. A share unpaid at the deadline goes back on sale; paid shares keep their ticket.'],
  gr_payees: ['{p} / {n} payées', '{p} / {n} paid'],
  gr_delai: ['Délai : {d}', 'Deadline: {d}'], gr_clos: ['Terminé', 'Closed'],
  gr_paye: ['Payé', 'Paid'], gr_attente: ['En attente', 'Waiting'], gr_libere: ['Remise en vente', 'Back on sale'],
  gr_vide: ['Aucun groupe pour l’instant. Ils apparaissent quand un client partage sa commande depuis le panier.', 'No groups yet. They show up when a customer splits their order from the cart.'],
});

const STATUT = { paye: 'gr_paye', attente: 'gr_attente', libere: 'gr_libere' };
const date = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

function bloc(g) {
  const fini = g.clos || !g.parts.some(p => p.statut === 'attente');
  return el('details', { class: 'ad-ls ad-gr', 'data-gr-groupe': g.id },
    el('summary', { class: 'ad-ls-tete' },
      el('b', { class: 'ad-ls-nom', texte: g.nomSoiree }),
      el('span', { class: 'ad-ls-type', texte: fini ? t('gr_clos') : t('gr_delai', { d: date(g.expire) }) }),
      el('span', { class: 'ad-ls-n', texte: t('gr_payees', { p: g.payees, n: g.parts.length }) })),
    el('ul', { class: 'ad-ls-emails ad-gr-parts' }, ...g.parts.map(p => el('li', { 'data-gr-statut': p.statut },
      el('span', {}, el('b', { texte: p.nom }), ' ', el('span', { class: 'ad-gr-mail', texte: p.email })),
      el('small', { texte: t(STATUT[p.statut] || 'gr_libere') })))));
}

export async function afficherGroupes(zone, { fonction, signaler }) {
  const recharger = () => afficherGroupes(zone, { fonction, signaler });
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, el('h2', { texte: t('gr_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let r;
  try { r = await fonction('admin-groupes'); } catch (e) { zone.removeAttribute('aria-busy'); return signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
  const groupes = r.groupes || [];
  remplir(zone, el('h2', { texte: t('gr_titre') }), el('p', { class: 'ad-sous', texte: t('gr_intro') }),
    el('div', { class: 'ad-cadre ad-ls-cadre' }, ...(groupes.length ? groupes.map(bloc) : [el('p', { class: 'ad-vide', texte: t('gr_vide') })])));
}
