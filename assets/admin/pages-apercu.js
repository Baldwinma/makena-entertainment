// Tête de l'écran « Pages » : seulement ce qui attend d'être publié (brouillons jamais mis en ligne, modifications
// non publiées d'une page en ligne), plus récent d'abord, chaque ligne ouvre l'éditeur. Rien quand tout est publié :
// le nombre de pages et leur statut sont déjà dans la liste en dessous.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { blocApercu, nombre } from './apercu.js';

etendre({
  pa_a_publier: ['À publier', 'To publish'], pa_a_publier_n: ['{n} page attend', '{n} page waiting'], pa_a_publier_ns: ['{n} pages attendent', '{n} pages waiting'],
  pa_ouvrir: ['Modifier', 'Edit'],
});

/** pages : [{ id, titre, statut, brouillon, maj, par }] ; heure(iso) → texte. Renvoie null s'il n'y a rien à publier. */
export function apercuPages(pages, heure) {
  const enAttente = pages
    .filter(p => p.id !== 'commun' || p.brouillon)
    .filter(p => p.statut !== 'archive' && (p.statut === 'brouillon' || p.brouillon))
    .sort((a, b) => (Date.parse(b.maj) || 0) - (Date.parse(a.maj) || 0));
  if (!enAttente.length) return null;
  const n = enAttente.length;
  return blocApercu('pages', el('section', { class: 'ad-carte ad-apercu-recentes' },
    el('div', { class: 'ad-apercu-tete2' }, el('h2', { texte: t('pa_a_publier') }),
      el('span', { class: 'ad-meta', texte: t(n === 1 ? 'pa_a_publier_n' : 'pa_a_publier_ns', { n: nombre(n) }) })),
    el('ul', { class: 'ad-recentes', role: 'list' }, ...enAttente.map(p => el('li', {},
      el('a', { class: 'ad-recentes-bt', href: '#/page/' + encodeURIComponent(p.id), 'data-a-publier': p.id, 'aria-label': `${t('pa_ouvrir')} : ${p.titre}` },
        el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: p.titre }),
          el('span', { class: 'ad-recentes-d', texte: [p.maj ? heure(p.maj) : null, p.par].filter(Boolean).join(' · ') || '—' })),
        el('span', { class: 'ad-statut ad-statut--brouillon', texte: t(p.statut === 'brouillon' ? 'brouillon' : 'modifs_attente') })))))));
}
