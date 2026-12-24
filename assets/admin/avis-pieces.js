// Avis : étoiles, note moyenne et répartition des avis en ligne (chiffres et barres qui montent ou descendent).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { svg } from './ventes-graphes.js';
import { compter, pousser } from './mouvement.js';

etendre({
  av_moyenne: ['En ligne sur le site', 'Live on the site'],
  av_en_ligne: ['{n} avis en ligne', '{n} reviews live'], av_en_ligne_1: ['1 avis en ligne', '1 review live'], av_en_ligne_0: ['Aucun avis en ligne', 'No reviews live'],
  av_barre: ['{n} étoiles : {v}', '{n} stars: {v}'],
});

const ETOILE = 'M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.3l-5.7 3.1 1.1-6.4L2.8 9.5l6.4-.9z';
export const etoiles = n => el('span', { class: 'av-et', role: 'img', 'aria-label': t('av_note', { n }) },
  ...[1, 2, 3, 4, 5].map(i => svg('svg', { viewBox: '0 0 24 24', class: i > n ? 'av-et-v' : null, 'aria-hidden': 'true' }, svg('path', { d: ETOILE }))));

const decimal = v => Number(v).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Moyenne (null sans avis) et nombre d'avis par note, de 5 à 1. */
export function bilan(publies) {
  const n = publies.length;
  return { n, moyenne: n ? publies.reduce((s, a) => s + a.note, 0) / n : null, parNote: [5, 4, 3, 2, 1].map(k => [k, publies.filter(a => a.note === k).length]) };
}

/** Bloc de la note : .peindre(avis publiés) fait bouger le chiffre et les barres. */
export function noteEnLigne() {
  const note = el('span', { class: 'vz-gros av-moy', 'data-av-moyenne': true }), combien = el('small', { 'data-av-en-ligne': true });
  const rangs = [5, 4, 3, 2, 1].map(k => { const i = el('i'), v = el('b'); return { k, i, v, li: el('li', {}, el('span', { 'aria-hidden': 'true', texte: k }), el('span', { class: 'av-b', 'aria-hidden': 'true' }, i), v) }; });
  const noeud = el('section', { class: 'av-bilan', 'data-av-bilan': true, 'aria-label': t('av_moyenne') }, el('div', { class: 'av-n' }, note, combien), el('ul', { class: 'av-rep', role: 'list' }, ...rangs.map(r => r.li)));
  function peindre(publies) {
    const b = bilan(publies);
    if (b.n) compter(note, Math.round(b.moyenne * 10) / 10, { format: decimal, cle: 'avis:moyenne' }); else { note.mvTour = (note.mvTour || 0) + 1; note.textContent = '–'; }
    combien.textContent = t(b.n > 1 ? 'av_en_ligne' : b.n ? 'av_en_ligne_1' : 'av_en_ligne_0', { n: b.n });
    b.parNote.forEach(([k, v], i) => {
      const r = rangs[i];
      compter(r.v, v, { cle: 'avis:n' + k }); r.li.setAttribute('aria-label', t('av_barre', { n: k, v }));
      pousser(r.i, 'width', (b.n ? Math.round(100 * v / b.n) : 0) + '%', { cle: 'avis:b' + k });
    });
  }
  return { noeud, peindre };
}
