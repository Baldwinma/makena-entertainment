// Codes promo : choix des billets concernés, rangés par destination, avec recherche et « tout choisir ».
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { rangerBillets } from './billets-arbre.js';

etendre({
  cp_choisir_billets: ['Billets', 'Tickets'], cp_cherche: ['Chercher un billet', 'Search a ticket'], cp_cherche_rien: ['Aucun billet ne correspond.', 'No ticket matches.'],
  cp_tout_choisir: ['Tous les billets de {x}', 'Every ticket of {x}'], cp_choisis: ['{n} choisis', '{n} selected'], cp_sur: ['{n} sur {m}', '{n} of {m}'],
});

/** choisis : Set d'identifiants, modifié sur place ; surChange() après chaque choix. */
export function choixBillets({ tickets, rangement, destinations, choisis, surChange, erreur }) {
  const compte = el('span', { class: 'vz-s', 'aria-live': 'polite' });
  const groupes = rangerBillets(tickets, rangement, destinations).map(g => {
    const nb = el('span', { class: 'vz-s' }), tout = el('input', { type: 'checkbox', 'data-cp-tout': g.id || 'autres', 'aria-label': t('cp_tout_choisir', { x: g.titre }) });
    const lignes = g.tickets.map(tk => el('label', { class: 'cp-case', 'data-nom': `${tk.name} ${tk.id}`.toLowerCase() }, el('span', { texte: tk.name }),
      el('input', { type: 'checkbox', value: tk.id, 'data-cp-billet': tk.id, checked: choisis.has(tk.id), onchange: e => { basculer(e.target); maj(); } })));
    const det = el('details', { class: 'vz-pli cp-groupe', open: g.tickets.some(x => choisis.has(x.id)) }, el('summary', {}, el('span', { class: 'cp-groupe-n', texte: g.titre }), nb),
      el('label', { class: 'cp-case cp-case--tout' }, el('span', { texte: t('cp_tout_choisir', { x: g.titre }) }), tout), ...lignes);
    tout.addEventListener('change', () => { for (const l of lignes) if (!l.hidden) { const c = l.querySelector('input'); c.checked = tout.checked; basculer(c); } maj(); });
    return { g, det, tout, nb, lignes };
  });
  const basculer = c => { if (c.checked) choisis.add(c.value); else choisis.delete(c.value); };
  function maj(prevenir = true) {
    compte.textContent = t('cp_choisis', { n: choisis.size });
    for (const { g, tout, nb } of groupes) {
      const n = g.tickets.filter(x => choisis.has(x.id)).length;
      nb.textContent = n ? t('cp_sur', { n, m: g.tickets.length }) : String(g.tickets.length);
      tout.checked = n > 0 && n === g.tickets.length; tout.indeterminate = n > 0 && n < g.tickets.length;
    }
    if (prevenir) surChange();
  }
  const rien = el('p', { class: 'vz-vide', hidden: true, texte: t('cp_cherche_rien') });
  const cherche = el('input', { id: 'cp-cherche', type: 'search', autocomplete: 'off', placeholder: t('cp_cherche'), 'aria-label': t('cp_cherche') });
  cherche.addEventListener('input', () => {
    const q = cherche.value.trim().toLowerCase(); let total = 0;
    for (const { det, lignes } of groupes) { let n = 0; for (const l of lignes) { l.hidden = !!q && !l.dataset.nom.includes(q); if (!l.hidden) n++; } det.hidden = !n; if (q && n) det.open = true; total += n; }
    rien.hidden = total > 0;
  });
  maj(false);
  return el('fieldset', { class: 'cp-sous', 'data-cp-billets': true }, el('legend', {}, t('cp_choisir_billets'), ', ', compte), cherche, rien, ...groupes.map(x => x.det), erreur);
}
