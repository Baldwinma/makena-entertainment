// Lignes communes à Réglages et Comptes : ligne touchable avec chevron, ligne avec interrupteur, champ d'erreur.
import { el } from './dom.js';
import { interrupteur } from './mouvement.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Icône au trait 24×24, décorative. */
export function trace(d, cls) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', ...(cls ? { class: cls } : {}) })) s.setAttribute(k, v);
  p.setAttribute('d', d); s.append(p);
  return s;
}
export const chevron = () => trace('M9 5l7 7-7 7', 'le-chev');
export const TRACES = { ajout: 'M12 5v14M5 12h14', filtre: 'M4 7h16M7 12h10M10 17h4', coche: 'M5 12.5l4.5 4.5L19 7.5', croix: 'M6 6l12 12M18 6L6 18' };

/** Ligne qui ouvre quelque chose : nom, petit texte, étiquette à droite, chevron. */
export const ligne = ({ nom, sous, tag, faire, attrs = {} }) => el('button', { type: 'button', class: 'vz-rang le-ligne', onclick: faire, ...attrs },
  el('b', { class: 'vz-r-n', texte: nom }), el('span', { class: 'le-bout' }, tag ? el('span', { class: 'le-tag', texte: tag }) : null, chevron()),
  el('small', { class: 'le-sous', 'data-le-sous': true, texte: sous || '' }));

/** Ligne avec interrupteur : le nom sert aussi de nom accessible. Rend { element, poser(oui) }. */
export function bascule({ nom, sous, actif, attrs, surChange }) {
  const b = interrupteur({ actif, nom, attrs, surChange });
  return { element: el('div', { class: 'vz-rang le-ligne' }, el('b', { class: 'vz-r-n', texte: nom }), el('span', { class: 'le-bout' }, b), sous ? el('small', { class: 'le-sous', texte: sous }) : null),
    poser(oui) { b.setAttribute('aria-checked', String(!!oui)); } };
}
