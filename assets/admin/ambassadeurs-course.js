// Ambassadeurs : la course aux billets vendus. Chaque ambassadeur avance sur sa piste vers la ligne Elite ; qui dépasse change de rang.
import { t, etendre } from './i18n.js';
import { el, dollars, remplir } from './dom.js';
import { nombre } from './ventes-pieces.js';
import { compter, pousser, reordonner } from './mouvement.js';

etendre({
  am_course: ['Billets vendus', 'Tickets sold'], am_elite: ['Elite', 'Elite'],
  am_course_vide: ['Aucun ambassadeur approuvé pour l’instant.', 'No approved ambassador yet.'],
  am_seuil_t: ['À partir de {n} billets, la commission passe de {a} à {b} %.', 'From {n} tickets, the commission goes from {a} to {b}%.'], am_changer: ['Changer', 'Change'],
  am_coureur: ['{n}, {b} billets, {c} de commission. Ouvrir la fiche.', '{n}, {b} tickets, {c} commission. Open the record.'],
});

export const nomDe = a => [a.first_name, a.last_name].filter(Boolean).join(' ') || a.email || '—';
export const billetsDe = a => Number(a.tickets_sold) || 0;
/** Ordre de la course : billets, puis ventes, puis nom. */
export const classer = l => [...l].sort((a, b) => billetsDe(b) - billetsDe(a) || (b.total_revenue_cents || 0) - (a.total_revenue_cents || 0) || nomDe(a).localeCompare(nomDe(b)));
/** Longueur de la piste, en billets : la ligne Elite reste toujours visible, avec de la place après. */
export const longueur = (l, seuil) => Math.max(1, (seuil || 0) * 1.35, ...l.map(billetsDe)) * 1.04;

/** regle : { seuil, scout, elite } ou null si le réglage ne se lit pas (la ligne et sa phrase ne s'affichent pas). */
export function course({ regle, ouvrir }) {
  const pistes = new Map();
  const ligne = regle ? el('div', { class: 'am-seuil', 'data-am-seuil': regle.seuil, 'aria-hidden': 'true' }, el('span', { texte: t('am_elite') })) : null;
  const liste = el('ul', { class: 'am-ul', role: 'list' }), vide = el('p', { class: 'vz-vide', 'data-am-vide': true, texte: t('am_course_vide') });
  const piste = el('div', { class: 'am-piste-c' }, ligne, liste);
  const noeud = el('section', { class: 'vz-sec', 'data-am-course': true, 'aria-labelledby': 'am-course-t' }, el('header', { class: 'vz-sec-t' }, el('h2', { id: 'am-course-t', texte: t('am_course') })), piste, vide,
    regle ? el('p', { class: 'vz-s am-regle' }, t('am_seuil_t', { n: nombre(regle.seuil), a: regle.scout, b: regle.elite }), ' ', el('a', { class: 'am-lien', href: '#/reglages/ambassadeurs', texte: t('am_changer') })) : null);

  function coureur(a) {
    const n = el('b', { class: 'am-n' }), c = el('small'), nom = el('b'), trace = el('i'), pion = el('u');
    const bt = el('button', { type: 'button', class: 'am-cou', 'data-amb': a.id, onclick: () => ouvrir(a.id) }, el('span', { class: 'am-l', 'aria-hidden': 'true' }, nom, el('span', {}, n, ' ', c)), el('span', { class: 'am-piste', 'aria-hidden': 'true' }, trace, pion));
    return { li: el('li', { 'data-mv': a.id }, bt), bt, n, c, nom, trace, pion };
  }
  function peindre(tous) {
    const l = classer(tous.filter(a => a.status === 'approved')), max = longueur(l, regle?.seuil);
    vide.hidden = !!l.length; piste.hidden = !l.length;
    if (ligne) ligne.style.left = `calc(8px + (100% - 16px) * ${(regle.seuil / max).toFixed(4)})`;
    for (const a of l) if (!pistes.has(a.id)) pistes.set(a.id, coureur(a));
    reordonner(liste, () => remplir(liste, ...l.map(a => pistes.get(a.id).li)));
    l.forEach((a, i) => {
      const p = pistes.get(a.id), x = 100 * billetsDe(a) / max + '%', o = { cle: 'am:x' + a.id, delai: Math.min(i, 8) * 60 };
      p.nom.textContent = nomDe(a); p.bt.dataset.amNiveau = a.tier === 'elite' ? 'elite' : 'scout';
      p.bt.setAttribute('aria-label', t('am_coureur', { n: nomDe(a), b: billetsDe(a), c: dollars(a.commission_earned_cents) }));
      compter(p.n, billetsDe(a), { format: nombre, cle: 'am:n' + a.id }); p.c.textContent = dollars(a.commission_earned_cents);
      pousser(p.trace, 'width', x, o); pousser(p.pion, 'left', x, { ...o, cle: 'am:u' + a.id });
    });
  }
  return { noeud, peindre };
}
