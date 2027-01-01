// Mouvement de l'admin : une valeur part toujours de l'ancienne pour aller à la nouvelle, dans le bon sens
// (chiffre qui compte, barre qui pousse, vue qui glisse, liste qui se réordonne). Mouvement réduit : tout est posé d'un coup.
import { el, remplir } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';
import { icone } from './nav.js';
import { t } from './i18n.js';
import { boutonCloche } from './cloche.js';

const DOUX = 'cubic-bezier(.2,.8,.2,1)';
const memoire = new Map(); // dernière valeur montrée, par clé : un écran redessiné repart de là, pas de zéro
const immobile = () => mouvementReduit() || typeof requestAnimationFrame !== 'function';

/** Chiffre qui monte ou descend de l'ancienne valeur à la nouvelle. `cle` : unique dans l'admin. Flèche verte ou rouge si la valeur vient de changer. */
export function compter(noeud, valeur, { format = String, cle, duree = 750 } = {}) {
  const connu = cle != null && memoire.has(cle), avant = connu ? memoire.get(cle) : 0;
  if (cle != null) memoire.set(cle, valeur);
  noeud.textContent = format(valeur);
  if (connu && avant !== valeur) { noeud.classList.remove('mv-monte', 'mv-descend'); void noeud.offsetWidth; noeud.classList.add(valeur > avant ? 'mv-monte' : 'mv-descend'); }
  if (immobile() || avant === valeur) return noeud;
  const tour = (noeud.mvTour = (noeud.mvTour || 0) + 1), entier = Number.isInteger(valeur) && Number.isInteger(avant);
  let debut = null;
  const pas = maintenant => {
    if (noeud.mvTour !== tour) return;
    debut ??= maintenant;
    const p = Math.min(1, (maintenant - debut) / duree), v = avant + (valeur - avant) * (1 - (1 - p) ** 3);
    noeud.textContent = format(p < 1 ? (entier ? Math.round(v) : v) : valeur);
    if (p < 1) requestAnimationFrame(pas);
  };
  noeud.textContent = format(avant);
  requestAnimationFrame(pas);
  return noeud;
}

/** Barre, marche, jauge : pose `prop` (--p, width, height…) à l'ancienne valeur puis la fait aller à la nouvelle. Le CSS de l'élément porte la transition (classe .mv). */
export function pousser(noeud, prop, valeur, { cle, depart = '0%', delai = 0 } = {}) {
  const avant = cle != null && memoire.has(cle) ? memoire.get(cle) : depart;
  if (cle != null) memoire.set(cle, valeur);
  noeud.classList.add('mv');
  if (delai) noeud.style.transitionDelay = delai + 'ms';
  if (immobile() || avant === valeur) { noeud.style.setProperty(prop, valeur); return noeud; }
  noeud.style.setProperty(prop, avant);
  requestAnimationFrame(() => requestAnimationFrame(() => noeud.style.setProperty(prop, valeur)));
  return noeud;
}

/** Remplace le contenu de `zone` ; il arrive de la droite (sens > 0), de la gauche (< 0) ou du bas (0). */
export function echanger(zone, sens, ...contenu) {
  remplir(zone, ...contenu);
  if (!immobile()) zone.animate?.([{ opacity: 0, transform: sens ? `translateX(${sens > 0 ? 28 : -28}px)` : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: DOUX });
  return zone;
}

/** Liste dont l'ordre ou le nombre change : chaque ligne glisse à sa nouvelle place, les nouvelles apparaissent. Lignes repérées par data-mv. */
export function reordonner(liste, faire) {
  const places = () => new Map([...liste.querySelectorAll('[data-mv]')].map(x => [x.dataset.mv, x.getBoundingClientRect().top]));
  const avant = places(); faire();
  if (immobile() || !avant.size) return;
  for (const x of liste.querySelectorAll('[data-mv]')) {
    const a = avant.get(x.dataset.mv), n = x.getBoundingClientRect().top;
    if (a == null) x.animate?.([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: DOUX });
    else if (Math.abs(a - n) > 1) x.animate?.([{ transform: `translateY(${a - n}px)` }, { transform: 'none' }], { duration: 340, easing: DOUX });
  }
}

/** Retire une ligne en la refermant ; résolu quand elle est partie. */
export async function retirer(ligne, vers = 0) {
  if (!immobile() && ligne.animate) {
    const h = ligne.offsetHeight; ligne.style.overflow = 'hidden';
    await ligne.animate([{ height: h + 'px', opacity: 1, transform: 'none' }, { height: h + 'px', opacity: 0, transform: `translateX(${vers * 60}px)`, offset: .5 }, { height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, opacity: 0, transform: `translateX(${vers * 60}px)` }], { duration: 340, easing: DOUX }).finished.catch(() => {});
  }
  ligne.remove();
}

/** Bouton « Actualiser » : admin.js relit les données de l'écran (événement ad:actualiser). */
export const boutonActualiser = () => el('button', { type: 'button', class: 'vz-rond', 'data-ad-actualiser': true, 'aria-label': t('ad_actualiser'), title: t('ad_actualiser'), onclick: () => window.dispatchEvent(new Event('ad:actualiser')) }, icone('actualiser'));

/** Tête d'écran : grand titre sur une ligne, boutons ronds à droite, puis la cloche et « Actualiser » (sauf si l'écran a le sien). */
export const tete = (titre, ...boutons) => el('div', { class: 'vz-tete' }, titre instanceof Node ? titre : el('h1', { texte: titre }), ...(boutons.some(b => b?.matches?.('[data-sc-actualiser]')) ? [boutonCloche(), ...boutons] : [...boutons, boutonCloche(), boutonActualiser()]));

/**
 * Onglets à trait qui glisse. liste : [{ cle, nom, nombre? }]. surChoix(cle, sens) avec sens -1 / 1.
 * Rend le nœud ; .choisir(cle) sans prévenir, .renommer(cle, nom).
 */
export function onglets({ liste, actif, titre, panneau, attr = 'data-mv-onglet', surChoix }) {
  let courant = actif;
  const trait = el('i', { class: 'vz-trait-o', 'aria-hidden': 'true' });
  const bts = liste.map(o => el('button', { type: 'button', role: 'tab', [attr]: o.cle, 'aria-controls': panneau || null, onclick: () => aller(o.cle), texte: o.nom }));
  const barre = el('div', { class: 'vz-onglets', role: 'tablist', 'aria-label': titre }, trait, ...bts);
  const rang = c => liste.findIndex(o => o.cle === c);
  function placer() {
    const b = bts[rang(courant)];
    if (!b?.offsetWidth) return;
    trait.style.width = b.offsetWidth - 8 + 'px'; trait.style.transform = `translateX(${b.offsetLeft + 4}px)`;
  }
  function peindre() { bts.forEach((b, i) => { const oui = liste[i].cle === courant; b.setAttribute('aria-selected', String(oui)); b.tabIndex = oui ? 0 : -1; }); placer(); }
  function aller(c) {
    if (c === courant) return;
    const sens = Math.sign(rang(c) - rang(courant)); courant = c; peindre();
    bts[rang(c)].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    surChoix(c, sens);
  }
  barre.addEventListener('keydown', e => {
    const i = rang(courant), n = bts.length, j = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (j == null) return;
    e.preventDefault(); aller(liste[j].cle); bts[j].focus();
  });
  peindre();
  if (typeof ResizeObserver === 'function') new ResizeObserver(placer).observe(barre);
  return Object.assign(barre, { choisir(c) { courant = c; peindre(); }, renommer(c, nom) { bts[rang(c)].textContent = nom; placer(); } });
}

/** Interrupteur : surChange(oui) peut rendre une promesse ; refusée, il revient à sa place. */
export function interrupteur({ actif, nom, attrs = {}, surChange }) {
  const b = el('button', { type: 'button', role: 'switch', class: 'vz-inter', 'aria-checked': String(!!actif), 'aria-label': nom, ...attrs, onclick: async () => {
    const oui = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(oui));
    b.disabled = true;
    try { if (await surChange(oui) === false) b.setAttribute('aria-checked', String(!oui)); } catch (e) { b.setAttribute('aria-checked', String(!oui)); console.error('interrupteur', e); } finally { b.disabled = false; }
  } });
  return b;
}

const feuilles = new Map();
/** Feuille de style d'un écran, chargée une fois avec lui (même adresse versionnée que ce module). */
export function feuille(nom) {
  if (!feuilles.has(nom)) feuilles.set(nom, new Promise(ok => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL(`./ecran-${nom}.css`, import.meta.url).href;
    l.onload = ok; l.onerror = () => { console.error('style non chargé :', nom); feuilles.delete(nom); ok(); };
    document.head.append(l);
  }));
  return feuilles.get(nom);
}
