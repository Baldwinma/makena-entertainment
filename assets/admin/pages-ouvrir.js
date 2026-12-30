// Fiche d'une destination : ouvrir (ou fermer) en une fois les pages de ses soirées à venir.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { confirmer } from './pages-pieces.js';

etendre({
  po_titre: ['Pages des soirées', 'Party pages'], po_n: ['{n} ouvertes sur {x}', '{n} of {x} open'], po_n1: ['1 ouverte sur {x}', '1 of {x} open'], po_n0: ['Aucune ouverte sur {x}', 'None of {x} open'],
  po_x: ['Fermée, une soirée s’ouvre dans le programme de la destination.', 'When closed, a party opens inside the destination’s programme.'],
  po_relire: ['À relire : la page cite encore l’ancien nom.', 'To review: the page still uses the old name.'], po_ancien: ['{x} (ancien nom : {a})', '{x} (old name: {a})'],
  po_ouvrir: ['Tout ouvrir', 'Open all'], po_fermer: ['Tout fermer', 'Close all'],
  po_ouvrir_t: ['Ouvrir {n} pages ?', 'Open {n} pages?'], po_ouvrir_t1: ['Ouvrir 1 page ?', 'Open 1 page?'], po_ouvrir_x: ['Chacune sera en ligne tout de suite, à sa propre adresse. Les brouillons en cours ne sont pas publiés.', 'Each one goes live right away at its own address. Drafts in progress are not published.'],
  po_fermer_t: ['Fermer {n} pages ?', 'Close {n} pages?'], po_fermer_t1: ['Fermer 1 page ?', 'Close 1 page?'], po_fermer_x: ['Leurs liens mèneront au programme de la destination. Les textes sont gardés.', 'Their links will lead to the destination’s programme. The texts are kept.'],
  po_ok: ['Pages ouvertes : {n}.', 'Pages opened: {n}.'], po_ok_f: ['Pages fermées : {n}.', 'Pages closed: {n}.'], po_refus: ['À compléter d’abord (photo ou champ manquant) : {l}.', 'To complete first (missing photo or field): {l}.'],
});

/** page : destination ; pages : liste de admin-site (chaque soirée porte `ouverte`). Rien sans soirée à venir en ligne. */
export function blocOuvrir({ page, pages, api, annoncer, signaler }) {
  const auj = new Date().toISOString().slice(0, 10);
  const soirees = pages.filter(p => p.modele === 'evenement' && p.parent === page.id && p.statut === 'publie' && p.date >= auj);
  if (page.modele !== 'festival' || !soirees.length) return null;
  const court = p => p.titre.split(` · ${page.titre}`)[0], anciens = soirees.filter(p => p.ancienNom), relire = el('div', { class: 'pg-relire', 'data-po-relire': true });
  const compte = el('p', { 'data-po-compte': true, role: 'status' }), actes = el('div', { class: 'vz-actes' });
  async function changer(ouvrir, bouton) {
    const l = soirees.filter(p => !!p.ouverte !== ouvrir), k = ouvrir ? 'po_ouvrir' : 'po_fermer', n = l.length;
    if (!await confirmer({ titre: t(k + (n === 1 ? '_t1' : '_t'), { n }), texte: t(k + '_x'), details: l.map(court), oui: t(k), mal: !ouvrir })) return;
    bouton.disabled = true; bouton.setAttribute('aria-busy', 'true');
    try {
      const r = await api('', { action: 'soirees', id: page.id, ouvrir });
      for (const p of soirees) if (r.faites.includes(p.id)) p.ouverte = ouvrir;
      const refus = r.refusees.length ? t('po_refus', { l: r.refusees.join(', ') }) : '';
      annoncer([t(ouvrir ? 'po_ok' : 'po_ok_f', { n: r.faites.length }), refus].filter(Boolean).join(' '), { ton: refus ? 'erreur' : 'ok' });
    } catch (e) { signaler(e); }
    peindre();
  }
  function peindre() {
    const n = soirees.filter(p => p.ouverte).length, x = soirees.length;
    compte.textContent = t(n > 1 ? 'po_n' : n ? 'po_n1' : 'po_n0', { n, x });
    const bt = (ouvrir, cle) => el('button', { type: 'button', class: 'vz-bt' + (ouvrir ? ' vz-bt--plein' : ''), 'data-po': ouvrir ? 'ouvrir' : 'fermer', texte: t(cle), onclick: e => changer(ouvrir, e.currentTarget) });
    remplir(relire, ...(anciens.length ? [el('p', { texte: t('po_relire') }), el('ul', { role: 'list' }, ...anciens.map(p => el('li', {}, el('a', { href: '#/page/' + encodeURIComponent(p.id), texte: t('po_ancien', { x: court(p), a: p.ancienNom }) }))))] : []));
    remplir(actes, n < x ? bt(true, 'po_ouvrir') : null, n ? bt(false, 'po_fermer') : null);
  }
  peindre();
  return el('section', { class: 'pg-ouvrir', 'data-po-bloc': page.id }, el('h3', { class: 'pg-secs-t', texte: t('po_titre') }), compte, el('p', { class: 'vz-s', texte: t('po_x') }), relire, actes);
}
