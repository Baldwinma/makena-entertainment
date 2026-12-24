// Ventes → Groupes : paiements groupés (un lien par ami). Un groupe par ligne (soirée, parts payées / personnes, délai),
// qui se déplie : chaque personne avec son e-mail et le statut de sa part. Lit admin-groupes.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';

etendre({
  gr_titre: ['Groupes', 'Groups'],
  gr_intro: ['Paiements groupés : chaque ami paie sa part avec son lien. Une part non payée au délai est remise en vente ; les parts payées gardent leur billet.', 'Group payments: each friend pays their share with their own link. A share unpaid at the deadline goes back on sale; paid shares keep their ticket.'],
  gr_payees: ['{p} / {n} payées', '{p} / {n} paid'],
  gr_delai: ['Délai : {d}', 'Deadline: {d}'], gr_clos: ['Terminé', 'Closed'],
  gr_paye: ['Payé', 'Paid'], gr_attente: ['En attente', 'Waiting'], gr_libere: ['Remise en vente', 'Back on sale'],
  gr_annule: ['Annulé', 'Cancelled'],
  gr_annuler: ['Annuler le groupe', 'Cancel the group'],
  gr_annuler_conf: ['Annuler le groupe « {n} » ? Les places non payées repartent en vente tout de suite, les billets déjà payés restent valables, et les amis qui n’ont pas payé reçoivent un e-mail. Action définitive.', 'Cancel the group “{n}”? Unpaid spots go back on sale right away, paid tickets stay valid, and friends who haven’t paid get an email. This can’t be undone.'],
  gr_annule_ok: ['Groupe annulé, places remises en vente.', 'Group cancelled, spots back on sale.'],
  gr_vide: ['Aucun groupe pour l’instant. Ils apparaissent quand un client partage sa commande depuis le panier.', 'No groups yet. They show up when a customer splits their order from the cart.'],
});

const STATUT = { paye: 'gr_paye', attente: 'gr_attente', libere: 'gr_libere' };
const date = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

function boutonAnnuler(g, { fonction, annoncer, signaler, recharger }) {
  const b = el('button', { type: 'button', class: 'mka-bt mka-bt--rouge', 'data-gr-annuler': g.id, texte: t('gr_annuler') });
  b.addEventListener('click', async () => {
    if (!window.confirm(t('gr_annuler_conf', { n: g.nomSoiree }))) return;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    try { await fonction('admin-groupes', { methode: 'POST', corps: { id: g.id } }); await recharger(); annoncer && annoncer(t('gr_annule_ok'), { ton: 'ok' }); }
    catch (e) { b.disabled = false; b.removeAttribute('aria-busy'); signaler(e); }
  });
  return el('div', { class: 'mka-gr-actions' }, b);
}

function bloc(g, ctx) {
  const fini = g.clos || !g.parts.some(p => p.statut === 'attente');
  return el('details', { class: 'mka-ls mka-gr', 'data-gr-groupe': g.id },
    el('summary', { class: 'mka-ls-tete' },
      el('b', { class: 'mka-ls-nom', texte: g.nomSoiree }),
      el('span', { class: 'mka-ls-type', texte: g.annule ? t('gr_annule') : fini ? t('gr_clos') : t('gr_delai', { d: date(g.expire) }) }),
      el('span', { class: 'mka-ls-n', texte: t('gr_payees', { p: g.payees, n: g.parts.length }) })),
    el('ul', { class: 'mka-ls-emails mka-gr-parts' }, ...g.parts.map(p => el('li', { 'data-gr-statut': p.statut },
      el('span', {}, el('b', { texte: p.nom }), ' ', el('span', { class: 'mka-gr-mail', texte: p.email })),
      el('small', { texte: t(STATUT[p.statut] || 'gr_libere') })))),
    fini ? null : boutonAnnuler(g, ctx));
}

export async function afficherGroupes(zone, { fonction, annoncer, signaler }) {
  const recharger = () => afficherGroupes(zone, { fonction, annoncer, signaler });
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, el('h2', { texte: t('gr_titre') }), squelette(t('chargement'), 'court'));
  let r;
  try { r = await fonction('admin-groupes'); } catch (e) { zone.removeAttribute('aria-busy'); return signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
  const groupes = r.groupes || [];
  remplir(zone, el('h2', { texte: t('gr_titre') }), el('p', { class: 'mka-sous', texte: t('gr_intro') }),
    el('div', { class: 'mka-cadre mka-ls-cadre' }, ...(groupes.length ? groupes.map(g => bloc(g, { fonction, annoncer, signaler, recharger })) : [el('p', { class: 'mka-vide', texte: t('gr_vide') })])));
}
