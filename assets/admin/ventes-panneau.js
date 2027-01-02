// Page Ventes : panneau unique (feuille du bas au téléphone, à droite sur ordinateur) pour une soirée, une commande, les filtres.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { fermerDoux, rester, sortieDouce } from './ouverture.js';

etendre({ vz_fermer: ['Fermer', 'Close'] });

let dialogue = null, rappel = null;
const croix = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M6 6l12 12M18 6L6 18'); s.append(p);
  return s;
};

/* les messages de l'Admin passeraient sous un dialogue modal : ils y entrent le temps qu'il est ouvert */
const messages = () => document.querySelector('[data-ad-etat]');

function creer() {
  dialogue = sortieDouce(el('dialog', { class: 'vz-pan', id: 'vz-pan', 'aria-labelledby': 'vz-pan-t' }));
  dialogue.addEventListener('close', () => {
    const m = messages(); if (m && dialogue.contains(m)) document.body.append(m);
    document.body.classList.remove('vz-fige');
    dialogue.replaceChildren();
    const r = rappel; rappel = null; r?.();
  });
  /* l'écran a changé : l'envoi se finit sans ce panneau, qui reste libre pour le suivant */
  addEventListener('hashchange', () => { occuperPanneau(false); rester(dialogue); if (dialogue.open) dialogue.close(); });
  document.body.append(dialogue);
}

/** Ouvre le panneau (ou remplace son contenu). `surFermeture` : prévenu une fois. */
export function ouvrirPanneau({ titre, sous, cle, surFermeture }, ...contenu) {
  if (!dialogue) creer();
  occuperPanneau(false);
  rester(dialogue); /* rouvert pendant qu'il partait */
  const m = messages(); if (m && dialogue.contains(m)) document.body.append(m);
  const avant = rappel; rappel = surFermeture || null; avant?.();
  const h = el('h2', { id: 'vz-pan-t', tabindex: '-1', texte: titre });
  /* le contenu monte à l'ouverture et quand le panneau change de sujet, pas à chaque mise à jour */
  if (!dialogue.open || dialogue.dataset.vzPan !== cle) { dialogue.classList.add('vz-entre'); clearTimeout(creer.fin); creer.fin = setTimeout(() => dialogue.classList.remove('vz-entre'), 800); }
  dialogue.dataset.vzPan = cle;
  dialogue.replaceChildren(
    el('div', { class: 'vz-pan-tete' }, el('div', {}, h, sous ? el('p', { class: 'vz-s', texte: sous }) : null),
      el('button', { type: 'button', class: 'vz-rond', 'data-vz-fermer': true, 'aria-label': t('vz_fermer'), onclick: fermerPanneau }, croix())),
    el('div', { class: 'vz-pan-corps vz' }, ...contenu.flat().filter(Boolean)));
  if (m) dialogue.append(m);
  if (!dialogue.open) { dialogue.showModal(); document.body.classList.add('vz-fige'); }
  dialogue.scrollTop = 0;
  h.focus({ preventScroll: true });
}
export const fermerPanneau = () => fermerDoux(dialogue);
/** Pendant un envoi, le panneau ne se ferme pas (croix, voile, Échap) : sa réponse y sera montrée. */
export function occuperPanneau(oui) {
  if (!dialogue) return;
  if (oui) dialogue.dataset.occupe = 'oui'; else delete dialogue.dataset.occupe;
  const b = dialogue.querySelector('[data-vz-fermer]'); if (b) b.disabled = oui;
}
/** Ferme le panneau et attend qu'il soit parti : ce qui s'ouvre ensuite n'est pas dessous. */
export const quitterPanneau = () => new Promise(ok => {
  if (!dialogue?.open) return ok();
  dialogue.addEventListener('close', () => setTimeout(ok), { once: true });
  fermerPanneau();
});
