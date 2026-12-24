// Vue d'ensemble en tête des écrans de l'admin : tuiles de chiffres clés, histogramme par jour, classement en barres.
// Une seule couleur de données (turquoise) ; l'orange marque aujourd'hui. Chaque graphique a sa table lisible au clavier.
import { el } from './dom.js';
import { t, etendre, nomme } from './i18n.js';

etendre({ vue_ensemble: ['Vue d’ensemble', 'Overview'] });

/** Bloc « vue d'ensemble » d'un écran (titre lu par les lecteurs d'écran seulement), placé avant le détail. */
export function blocApercu(nom, ...enfants) {
  return el('section', { class: 'mka-apercu-bloc', 'data-apercu': nom, 'aria-labelledby': 'apercu-' + nom },
    el('h2', { id: 'apercu-' + nom, class: 'mka-cache', texte: t('vue_ensemble') }), ...enfants);
}

/** Nombre lisible dans la langue de l'admin. */
export const nombre = n => Number(n || 0).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR');

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...enfants) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); e.append(...enfants.filter(Boolean)); return e; };

/** Tuiles : [{ libelle, valeur, sous?, ton? ('hausse'|'baisse') }]. */
export function tuiles(liste, attrs = {}) {
  return el('div', { class: 'mka-stats mka-stats--apercu', ...attrs }, ...liste.map(x => el('div', { class: 'mka-stat', 'data-tuile': x.cle || null },
    el('p', { class: 'mka-stat-l', texte: x.libelle }),
    el('p', { class: 'mka-stat-v', texte: x.valeur }),
    x.sous ? el('p', { class: 'mka-stat-s' + (x.ton ? ' mka-stat-s--' + x.ton : ''), texte: x.sous }) : null)));
}

/** Histogramme : jours [{ jour: 'AAAA-MM-JJ', valeur }], format(valeur) → texte, titre, resume (phrase pour les lecteurs d'écran). */
export function histogramme(jours, { format, titre, resume, colonne, aujourdhui }) {
  const L = 600, H = 160, bas = H - 22, max = Math.max(1, ...jours.map(j => j.valeur)), pas = L / jours.length, larg = Math.max(2, pas - 2);
  const info = el('p', { class: 'mka-histo-info', 'aria-hidden': 'true' });
  const montrer = j => { info.textContent = `${jourLong(j.jour)} · ${format(j.valeur)}`; };
  const barres = jours.map((j, i) => {
    const h = j.valeur ? Math.max(3, Math.round((j.valeur / max) * (bas - 8))) : 0;
    const g = svg('g', { class: 'mka-histo-b' + (j.jour === aujourdhui ? ' mka-histo-b--auj' : ''), tabindex: '-1' },
      svg('rect', { x: (i * pas).toFixed(1), y: 0, width: pas.toFixed(1), height: bas, class: 'mka-histo-zone' }),
      h ? svg('path', { d: barre(i * pas + (pas - larg) / 2, bas, larg, h), class: 'mka-histo-v' }) : null,
      svg('title', {}, document.createTextNode(nomme(jourLong(j.jour), format(j.valeur)))));
    g.addEventListener('pointerenter', () => montrer(j));
    return g;
  });
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'mka-histo-svg', role: 'img', 'aria-label': resume, preserveAspectRatio: 'none' },
    svg('line', { x1: 0, x2: L, y1: bas + .5, y2: bas + .5, class: 'mka-histo-axe' }), ...barres);
  const fin = jours.length ? jours.at(-1) : null;
  if (fin) montrer(fin);
  dessin.addEventListener('pointerleave', () => fin && montrer(fin));
  const table = el('details', { class: 'mka-details mka-histo-table' }, el('summary', { texte: colonne.voir }),
    el('div', { class: 'mka-cadre' }, el('table', { class: 'mka-table mka-table--donnees' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col', texte: colonne.jour }), el('th', { scope: 'col', texte: colonne.valeur }))),
      el('tbody', {}, ...jours.filter(j => j.valeur).reverse().map(j => el('tr', {}, el('td', { texte: jourLong(j.jour) }), el('td', { texte: format(j.valeur) })))))));
  return el('section', { class: 'mka-carte mka-histo', 'data-histo': true }, el('div', { class: 'mka-histo-tete' }, el('h2', { texte: titre }), info),
    el('div', { class: 'mka-histo-cadre' }, dessin),
    el('div', { class: 'mka-histo-axes', 'aria-hidden': 'true' }, el('span', { texte: jours.length ? jourCourt(jours[0].jour) : '' }), el('span', { texte: fin ? jourCourt(fin.jour) : '' })),
    table);
}

/* barre arrondie en haut (4 px), posée sur la ligne de base */
function barre(x, bas, l, h) {
  const r = Math.min(4, l / 2, h);
  return `M${x.toFixed(1)} ${bas}V${bas - h + r}Q${x.toFixed(1)} ${bas - h} ${(x + r).toFixed(1)} ${bas - h}H${(x + l - r).toFixed(1)}Q${(x + l).toFixed(1)} ${bas - h} ${(x + l).toFixed(1)} ${bas - h + r}V${bas}Z`;
}

/** Classement : lignes [{ cle, nom, valeur, detail? }], format(valeur), action(ligne) facultative (bouton par ligne). */
export function classement(lignes, { titre, format, vide, action, libelleAction }) {
  const max = Math.max(1, ...lignes.map(l => l.valeur));
  return el('section', { class: 'mka-carte mka-classement', 'data-classement': true }, el('h2', { texte: titre }),
    lignes.length ? el('ol', { class: 'mka-classement-l' }, ...lignes.map(l => {
      const corps = [el('span', { class: 'mka-classement-n' }, el('span', { class: 'mka-classement-nom', texte: l.nom }), l.detail ? el('span', { class: 'mka-classement-d', texte: l.detail }) : null),
        el('span', { class: 'mka-classement-v', texte: format(l.valeur) }),
        el('span', { class: 'mka-classement-barre', 'aria-hidden': 'true' }, el('i', { style: `width:${Math.max(2, Math.round((l.valeur / max) * 100))}%` }))];
      return el('li', {}, action && l.cle ? el('button', { type: 'button', class: 'mka-classement-bt', 'data-classement-voir': l.cle, 'aria-label': nomme(libelleAction, l.nom), onclick: () => action(l) }, ...corps) : el('div', { class: 'mka-classement-bt mka-classement-bt--fixe' }, ...corps));
    })) : el('p', { class: 'mka-sous', texte: vide }));
}

const jourLong = j => new Date(j + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const jourCourt = j => new Date(j + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
