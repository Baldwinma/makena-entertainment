// Ventes › Clients › Listes et groupes : pièces communes (bascule Inscrits / Groupes / Plusieurs fois, filtres en ligne, recherche, copie, erreur de lecture).
import { t, etendre } from './i18n.js';
import { el, remplir, titre as enAffiche } from './dom.js';
import { onglets } from './mouvement.js';
import { enAnglais, nombre, section } from './ventes-pieces.js';

etendre({
  lg_inscrits: ['Inscrits', 'Sign-ups'], lg_groupes: ['Groupes', 'Groups'], lg_fois: ['Plusieurs fois', 'Installments'], lg_choix: ['Inscrits, paiements en groupe ou en plusieurs fois', 'Sign-ups, group payments or installments'],
  lg_refus: ['{n} cartes refusées', '{n} declined cards'], lg_refus1: ['1 carte refusée', '1 declined card'],
  lg_presse: ['{n} délais finissent dans moins de 24 h', '{n} deadlines end within 24 h'], lg_presse1: ['1 délai finit dans moins de 24 h', '1 deadline ends within 24 h'],
  lg_erreur: ['Lecture impossible.', 'Could not load this list.'], lg_reessayer: ['Réessayer', 'Try again'],
  lg_copie_err: ['Copie refusée par l’appareil. Utilisez l’export CSV.', 'This device blocked the copy. Use the CSV export.'],
});

export const locale = () => (enAnglais() ? 'en-US' : 'fr-FR');
export const dateCourte = s => { const d = new Date(s || NaN); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
export const dateHeure = s => { const d = new Date(s || NaN); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

/** Un titre, une bascule, une seule liste à la fois. Chaque côté est lu quand il s'affiche la première fois, puis gardé. */
export function listesEtGroupes(titre, lectures, { refus = 0 } = {}) {
  const cotes = { listes: el('div', { role: 'tabpanel', id: 'lg-listes', 'data-ve-listes': true }), groupes: el('div', { role: 'tabpanel', id: 'lg-groupes', 'data-ve-groupes': true, hidden: true }),
    fois: el('div', { role: 'tabpanel', id: 'lg-fois', 'data-ve-fois': true, hidden: true }) };
  const lus = new Set();
  const lire = c => { if (!lus.has(c)) { lus.add(c); lectures[c](cotes[c]); } };
  const barre = onglets({ titre: t('lg_choix'), actif: 'listes', attr: 'data-lg-onglet', liste: [{ cle: 'listes', nom: t('lg_inscrits') }, { cle: 'groupes', nom: t('lg_groupes') }, { cle: 'fois', nom: t('lg_fois') }],
    surChoix: (c, sens) => {
      for (const [k, z] of Object.entries(cotes)) z.hidden = k !== c;
      lire(c);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) cotes[c].animate?.([{ opacity: 0, transform: `translateX(${sens * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
    } });
  barre.classList.add('lg-bascule');
  for (const b of barre.querySelectorAll('[role=tab]')) { b.id = 'lg-o-' + b.dataset.lgOnglet; b.setAttribute('aria-controls', 'lg-' + b.dataset.lgOnglet); cotes[b.dataset.lgOnglet].setAttribute('aria-labelledby', b.id); }
  const bloc = section('listes', titre, {}, barre, cotes.listes, cotes.groupes, cotes.fois);
  /* pastille : un délai de groupe finit bientôt ; remise à jour quand l'écran Groupes se relit */
  const pastille = (onglet, n, un, des) => {
    const b = barre.querySelector(`[data-lg-onglet=${onglet}]`); b.querySelector('.lg-alerte')?.remove();
    if (n) b.append(el('span', { class: 'lg-alerte', 'data-lg-alerte': n }, el('span', { 'aria-hidden': 'true', texte: String(n) }), el('span', { class: 'mka-cache', texte: ' ' + t(n > 1 ? des : un, { n }) })));
  };
  const alerter = n => pastille('groupes', n, 'lg_presse1', 'lg_presse');
  pastille('fois', refus, 'lg_refus1', 'lg_refus'); /* cartes refusées : connues avec les ventes */
  bloc.addEventListener('lg-presses', e => alerter(e.detail));
  /* rien n'est lu tant que le bloc est loin sous l'écran */
  const vue = new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)) { vue.disconnect(); lire('listes'); lectures.alerte?.().then(alerter).catch(e => console.error('groupes : pastille non lue', e?.message)); } }, { rootMargin: '500px' });
  vue.observe(bloc);
  const h = bloc.querySelector('h2');
  return Object.assign(bloc, { renommer: nom => { h.replaceChildren(enAffiche(nom) || nom); } });
}

/** Filtres sur une ligne qui défile vers la droite : [{ cle, nom, n, couleur }]. surChoix(cle). */
export function puces({ liste, actif, titre, attr, surChoix }) {
  const bts = liste.map(p => el('button', { type: 'button', [attr]: p.cle, 'aria-pressed': String(p.cle === actif), onclick: e => {
    const b = e.currentTarget;
    for (const x of bts) x.setAttribute('aria-pressed', String(x === b));
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
    rangee.scrollTo?.({ left: b.offsetLeft - (rangee.clientWidth - b.offsetWidth) / 2, behavior: reduit ? 'auto' : 'smooth' });
    surChoix(p.cle);
  } }, p.couleur ? el('i', { class: 'vz-pt', style: `--c:${p.couleur}`, 'aria-hidden': 'true' }) : null, p.nom, ' ', el('b', { texte: nombre(p.n) })));
  const rangee = el('div', { class: 'lg-puces', role: 'group', 'aria-label': titre }, ...bts);
  return rangee;
}

export const recherche = ({ id, libelle, exemple, surSaisie }) => el('input', { id, type: 'search', class: 'vz-cherche', autocomplete: 'off', enterkeyhint: 'search', placeholder: exemple, 'aria-label': libelle, oninput: e => surSaisie(e.currentTarget.value) });
export const trio = (cases, attrs = {}) => el('dl', { class: 'vz-trio', ...attrs }, ...cases.map(([v, nom]) => el('div', {}, el('dt', { texte: nom }), el('dd', { texte: v }))));
export const bouton = (texte, faire, attrs = {}) => el('button', { type: 'button', class: 'vz-bt', texte, onclick: faire, ...attrs });

export async function copier(texte, fait, annoncer) {
  try { await navigator.clipboard.writeText(texte); annoncer?.(fait, { ton: 'ok' }); } catch { annoncer?.(t('lg_copie_err'), { ton: 'erreur' }); }
}

/** Lecture ratée : dite sur place, avec de quoi recommencer. */
export const erreur = (zone, recharger) => remplir(zone, el('div', { class: 'vz lg', style: 'padding-bottom:180px' }, el('p', { class: 'mka-err', texte: t('lg_erreur') }), bouton(t('lg_reessayer'), recharger, { 'data-lg-reessayer': true })));
