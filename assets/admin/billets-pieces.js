// Billetterie : petites pièces des panneaux (icône, choix en segments, compteur − n +, ligne, pied, confirmation).
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { svg } from './ventes-graphes.js';
import { fermerDoux, sortieDouce } from './ouverture.js';

etendre({ bl_moins: ['Moins, {x}', 'Less, {x}'], bl_plus: ['Plus, {x}', 'More, {x}'], bl_annuler: ['Annuler', 'Cancel'] });

const TRACES = { ajout: 'M12 5v14M5 12h14', filtre: 'M4 7h16M7 12h10M10 17h4', va: 'M9 5l7 7-7 7', retour: 'M15 5l-7 7 7 7', ok: 'M5 12.5l4.5 4.5L19 7.5', sortir: 'M8 16L18 6M10 6h8v8' };
export const icone = (nom, classe = 'bl-ico') => svg('svg', { class: classe, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: TRACES[nom] }));

/** Message d'un échec : le refus du serveur s'il en donne un ; rien si la session a expiré (écran de connexion). */
export const refus = e => (e?.statut === 401 ? '' : e?.corps?.error || e?.corps?.message || (e?.statut === 503 ? t('err_base') : t('err_reseau')));

export const coche = () => el('span', { class: 'bl-coche', 'aria-hidden': 'true' }, icone('ok'));

/** Champ avec son nom au-dessus (`noeud` : un champ, ou un compteur qui en contient un). */
export const champ = (libelle, noeud, ...suite) => el('div', { class: 'bl-ch' }, el('label', { for: (noeud.input || noeud).id, texte: libelle }), noeud, ...suite);

/** Choix en segments : la bulle glisse vers le choix. liste : [[valeur, texte]]. Rend le nœud ; .choisir(v) sans prévenir. */
export function segments({ liste, actif, nom, attr = 'data-bl-seg', surChoix }) {
  const bulle = el('i', { class: 'bl-bulle', 'aria-hidden': 'true' });
  const bts = liste.map(([v, texte]) => el('button', { type: 'button', [attr]: v || 'tout', texte, onclick: () => { if (v !== actif) { peindre(v); surChoix(v); } } }));
  const noeud = el('div', { class: 'bl-seg', role: 'group', 'aria-label': nom, style: `--n:${liste.length}` }, bulle, ...bts);
  function peindre(v) {
    actif = v;
    const i = Math.max(0, liste.findIndex(x => x[0] === v));
    bulle.style.transform = `translateX(${i * 100}%)`;
    bts.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  }
  peindre(actif);
  return Object.assign(noeud, { choisir: peindre });
}

/** Compteur : − valeur +. `pas` : ce qu'un toucher ajoute ; `depart` : d'où l'on part si la case est vide. */
export function compteur({ id, valeur, pas = 1, min = 0, max = Infinity, nom, attrs = {}, depart = () => 0, surSaisie }) {
  const input = el('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: valeur ?? '', ...attrs });
  const bouger = s => {
    const brut = input.value.trim().replace(',', '.'), x = Number(brut), de = brut !== '' && Number.isFinite(x) ? x : depart();
    input.value = String(Number(Math.min(max, Math.max(min, de + s * pas)).toFixed(2)));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    /* le chiffre monte ou descend d'un cran, dans le bon sens */
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches) input.animate?.([{ transform: `translateY(${s * 10}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  input.addEventListener('input', () => surSaisie?.(input.value.trim().replace(',', '.')));
  const bt = (s, signe) => el('button', { type: 'button', 'aria-label': t(s < 0 ? 'bl_moins' : 'bl_plus', { x: nom }), texte: signe, onclick: () => bouger(s) });
  return Object.assign(el('span', { class: 'bl-pas' }, bt(-1, '−'), input, bt(1, '+')), { input });
}

/** Ligne touchable : titre, petit texte, puis une flèche (bouton, lien) ou `fin`. */
export function ligne({ titre, sous, lien, dehors, faire, fin, attrs = {} }) {
  const corps = [el('span', { class: 'bl-li-t' }, el('b', { texte: titre }), sous instanceof Node ? sous : sous ? el('small', { texte: sous }) : null), fin || (lien || faire ? icone(dehors ? 'sortir' : 'va', 'bl-ico bl-va') : null)];
  if (lien) return el('a', { class: 'bl-li', href: lien, ...(dehors ? { target: '_blank', rel: 'noopener' } : {}), ...attrs }, ...corps);
  return faire ? el('button', { type: 'button', class: 'bl-li', onclick: faire, ...attrs }, ...corps) : el('div', { class: 'bl-li', ...attrs }, ...corps);
}

/** Pied collé en bas du panneau. */
export const pied = (...contenu) => el('div', { class: 'bl-pied' }, ...contenu);

let conf = null;
/** Demande avant une action qui pèse : Promise<boolean>. Le titre nomme l'objet ; le bouton rouge dit l'action. */
export function confirmer({ titre, texte, action }) {
  if (!conf) { conf = sortieDouce(el('dialog', { class: 'bl-conf vz', 'aria-labelledby': 'bl-conf-t', 'aria-describedby': 'bl-conf-p' })); document.body.append(conf); }
  return new Promise(ok => {
    let oui = false;
    const non = el('button', { type: 'button', class: 'vz-bt', 'data-bl-non': true, texte: t('bl_annuler'), onclick: () => fermerDoux(conf) });
    remplir(conf, el('h2', { id: 'bl-conf-t', texte: titre }), el('p', { id: 'bl-conf-p', texte }),
      el('div', { class: 'vz-actes' }, el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-bl-oui': true, texte: action, onclick: () => { oui = true; fermerDoux(conf); } }), non));
    conf.addEventListener('close', () => ok(oui), { once: true });
    conf.showModal(); non.focus();
  });
}
