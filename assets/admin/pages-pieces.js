// Écran Pages (liste et éditeur) : icônes, volet qui s'ouvre en hauteur, état d'une page, confirmation qui nomme l'objet.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';
import { jourMois } from './ventes-pieces.js';
import { fermerDoux, sortieDouce } from './ouverture.js';

etendre({
  pg_annuler: ['Annuler', 'Cancel'],
  pg_a_publier: ['À publier', 'To publish'], pg_archivee: ['Archivée', 'Archived'],
  pg_et_modifiee: ['Modifiée, pas publiée', 'Edited, not published'], pg_et_brouillon: ['Brouillon, jamais en ligne', 'Draft, never live'], pg_et_ligne: ['En ligne', 'Live'],
  pg_par: ['{p}, {d}', '{p}, {d}'],
});

const SVG = 'http://www.w3.org/2000/svg';
const TRACES = {
  plus: 'M12 5v14M5 12h14', loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5', pages: 'M8 4h8v16H8zM4 7v10M20 7v10', filtre: 'M4 7h16M7 12h10M10 17h4', droite: 'M9 5l7 7-7 7', gauche: 'M15 5l-7 7 7 7', bas: 'M6 9l6 6 6-6',
  agrandir: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', fermer: 'M6 6l12 12M18 6 6 18', lien: 'M8 5h11v11M19 5 5 19', coche: 'M5 12.5l4.5 4.5L19 7.5', oeil: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};
export function picto(nom) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', TRACES[nom]); s.append(p);
  return s;
}
/** Bouton rond à icône ; `nom` est lu par les lecteurs d'écran et montré au survol. */
export const rond = (icone, nom, attrs = {}) => el('button', { type: 'button', class: 'vz-rond', 'aria-label': nom, title: nom, ...attrs }, picto(icone));

export const DOUX = 'cubic-bezier(.2,.8,.2,1)';
export const immobile = () => mouvementReduit();

/** Ouvre ou ferme un volet en hauteur : ce qui est dessous descend ou remonte avec lui. */
export function deplier(volet, ouvrir) {
  volet.pgAnim?.cancel(); volet.pgAnim = null;
  if (immobile() || !volet.animate) { volet.hidden = !ouvrir; return; }
  const depart = volet.hidden ? 0 : volet.offsetHeight;
  volet.hidden = false;
  const fin = ouvrir ? volet.offsetHeight : 0;
  volet.style.overflow = 'hidden';
  const a = volet.pgAnim = volet.animate([{ height: depart + 'px', opacity: ouvrir ? 0 : 1 }, { height: fin + 'px', opacity: ouvrir ? 1 : 0 }], { duration: Math.min(420, 200 + Math.abs(fin - depart) / 6), easing: DOUX });
  a.onfinish = () => { volet.pgAnim = null; volet.style.overflow = ''; volet.hidden = !ouvrir; };
  a.oncancel = () => { volet.style.overflow = ''; };
  if (ouvrir) [...volet.children].slice(0, 14).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: i * 18, easing: DOUX, fill: 'backwards' }));
}

export const statutDe = p => (p.statut === 'archive' ? 'archive' : p.statut === 'brouillon' || p.brouillon ? 'attente' : 'publie');
/** État dit en clair dans la fiche. */
export const etatClair = p => t(p.statut === 'archive' ? 'pg_archivee' : p.statut === 'brouillon' ? 'pg_et_brouillon' : p.brouillon ? 'pg_et_modifiee' : 'pg_et_ligne');
/** « lea, 13 déc. » : qui a publié la page et quand ; vide si elle ne l'a jamais été depuis l'admin. */
export const parQuand = p => (p.maj ? (p.par ? t('pg_par', { p: p.par, d: jourMois(p.maj) }) : jourMois(p.maj)) : '');

/** Question avant une action qui compte : le bouton dit ce qui va se passer. Rend true ou false. `mal` : bouton rouge. */
export function confirmer({ titre, texte = '', details = [], oui, mal = true }) {
  return new Promise(resoudre => {
    let rep = false;
    const d = sortieDouce(el('dialog', { class: 'pg-conf', 'data-pg-confirmer': true, 'aria-labelledby': 'pg-conf-t', 'aria-describedby': texte ? 'pg-conf-x' : null },
      el('h2', { id: 'pg-conf-t', texte: titre }), texte ? el('p', { id: 'pg-conf-x', texte }) : null,
      details.length ? el('ul', { role: 'list' }, ...details.map(x => el('li', { texte: x }))) : null,
      el('div', { class: 'vz-actes' },
        el('button', { type: 'button', class: 'vz-bt ' + (mal ? 'vz-bt--mal' : 'vz-bt--plein'), 'data-pg-oui': true, texte: oui, onclick: () => { rep = true; fermerDoux(d); } }),
        el('button', { type: 'button', class: 'vz-bt', 'data-pg-non': true, autofocus: true, texte: t('pg_annuler'), onclick: () => fermerDoux(d) }))));
    d.addEventListener('close', () => { d.remove(); resoudre(rep); });
    document.body.append(d); d.showModal();
  });
}
