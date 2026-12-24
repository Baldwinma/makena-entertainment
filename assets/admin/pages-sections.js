// Éditeur : une section à la fois. Fil d'avancement (téléphone), noms des sections (ordinateur) ; la section suivante
// arrive de la droite, la précédente de la gauche. « Toutes les sections » les met bout à bout (choix retenu).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { interrupteur } from './mouvement.js';
import { rond, immobile, DOUX, picto } from './pages-pieces.js';

etendre({
  ps_toutes: ['Toutes les sections à la suite', 'All sections in a row'], ps_toutes_x: ['Au lieu d’une section à la fois.', 'Instead of one section at a time.'],
  ps_rang: ['Section {i} sur {n}', 'Section {i} of {n}'],
});

const MODE = 'mk-admin-sections';
const titreDe = s => s.querySelector(':scope > h2, :scope > fieldset > legend, :scope > :first-child > h2')?.textContent || '';

/**
 * form : le formulaire et ses .mka-section ; depart : section montrée ; surSection(section, i) quand elle change.
 * Rend { nav (ordinateur), tel (téléphone), bascule (ligne à interrupteur), montrer(i), marquerErreurs() }.
 */
export function sommaire(form, { depart = 0, surSection = () => {} } = {}) {
  const secs = [...form.querySelectorAll(':scope > .mka-section')], n = secs.length, titres = secs.map(titreDe);
  let tout = false, cour = -1;
  try { tout = localStorage.getItem(MODE) === 'toutes'; } catch { /* stockage bloqué */ }

  const onglets = secs.map((s, i) => {
    s.id = 'sec-' + (i + 1);
    return el('button', { type: 'button', class: 'pe-som-bt', 'data-som': i, 'aria-controls': s.id, texte: titres[i], onclick: () => montrer(i, { vers: 'nav' }) });
  });
  secs.forEach((s, i) => s.append(el('div', { class: 'pe-pas' },
    i ? el('button', { type: 'button', class: 'pe-pas-bt', 'data-som-precedent': true, onclick: () => montrer(i - 1, { vers: 'titre' }) }, picto('gauche'), el('span', { texte: titres[i - 1] })) : el('span'),
    i < n - 1 ? el('button', { type: 'button', class: 'pe-pas-bt pe-pas-bt--suiv', 'data-som-suivant': true, onclick: () => montrer(i + 1, { vers: 'titre' }) }, el('span', { texte: titres[i + 1] }), picto('droite')) : null)));

  const trait = el('i', { class: 'pe-som-trait', 'aria-hidden': 'true' });
  const nav = el('nav', { class: 'pe-som', 'data-som-liste': true, 'aria-label': t('sections') }, trait, ...onglets);
  const choix = el('select', { 'data-som-select': true, 'aria-label': t('som_choisir'), onchange: () => montrer(Number(choix.value), { vers: 'nav' }) }, ...titres.map((x, i) => el('option', { value: String(i), texte: x })));
  const pas = (d, nom, attr) => rond(d < 0 ? 'gauche' : 'droite', nom, { [attr]: true, onclick: () => montrer(cour + d, { vers: 'nav' }) });
  const prec = pas(-1, t('som_precedent'), 'data-som-tel-precedent'), suiv = pas(1, t('som_suivant'), 'data-som-tel-suivant');
  const segments = secs.map(() => el('i'));
  const fil = el('div', { class: 'pe-fil', 'data-som-fil': true, role: 'img' }, ...segments);
  const tel = el('div', { class: 'pe-tel' }, el('div', { class: 'pe-tel-l' }, prec, choix, suiv), fil);

  const bascule = el('div', { class: 'pe-ligne' }, el('span', {}, el('b', { texte: t('ps_toutes') }), el('small', { texte: t('ps_toutes_x') })),
    interrupteur({ actif: tout, nom: t('ps_toutes'), attrs: { 'data-som-tout': true }, surChange: oui => {
      tout = oui;
      try { localStorage.setItem(MODE, oui ? 'toutes' : 'une'); } catch { /* stockage bloqué */ }
      poser(); secs[cour].scrollIntoView({ block: 'start' });
    } }));

  function poser() {
    form.classList.toggle('pe-toutes', tout);
    secs.forEach((s, j) => { s.hidden = !tout && j !== cour; });
  }
  const placerTrait = () => { const b = onglets[cour]; if (b?.offsetHeight) { trait.style.height = b.offsetHeight - 16 + 'px'; trait.style.transform = `translateY(${b.offsetTop + 8}px)`; } };
  function montrer(i, { vers } = {}) {
    if (i < 0 || i >= n) return;
    const sens = cour < 0 ? 0 : Math.sign(i - cour); cour = i;
    poser(); placerTrait();
    choix.value = String(i); prec.disabled = i === 0; suiv.disabled = i === n - 1;
    onglets.forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
    segments.forEach((x, j) => { x.className = j < i ? 'fait' : j === i ? 'ici' : ''; });
    fil.setAttribute('aria-label', t('ps_rang', { i: i + 1, n }));
    const s = secs[i];
    if (sens) {
      if (!tout && !immobile()) s.animate?.([{ opacity: 0, transform: `translateX(${sens * 44}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: DOUX });
      surSection(s, i);
    }
    if (!vers) return;
    /* début de la section en vue : sous l'aperçu collé au téléphone (scroll-margin), sinon en haut */
    const haut = s.getBoundingClientRect().top;
    if (tout || haut < 0 || haut > innerHeight * .8) s.scrollIntoView({ block: 'start', behavior: tout && !immobile() ? 'smooth' : 'auto' });
    if (vers === 'titre') { const h = s.querySelector('h2, legend'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(placerTrait).observe(nav);
  /* champ en erreur : sa section s'affiche avant de recevoir le focus */
  form.addEventListener('mka-montrer', ev => { const i = secs.indexOf(ev.target.closest('.mka-form > .mka-section')); if (i >= 0 && !tout && i !== cour) montrer(i); });
  montrer(Math.min(Math.max(0, depart), n - 1));
  return {
    nav, tel, bascule, montrer, courante: () => secs[cour],
    /** Un repère sur chaque section qui contient un champ refusé ; il part quand le champ est corrigé. */
    marquerErreurs() { secs.forEach((s, i) => { const oui = !!s.querySelector('[aria-invalid=true]'); onglets[i].classList.toggle('pe-som-bt--err', oui); segments[i].classList.toggle('err', oui); }); },
  };
}
