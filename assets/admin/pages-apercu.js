// Vue d'ensemble de l'écran « Pages » : nombre de pages par statut, puis les dernières pages modifiées (liens vers l'éditeur).
// Calculée à partir de la liste déjà chargée (admin-site ?action=liste) ; la page « commun » (en-tête, pied) n'est pas comptée.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { tuiles, blocApercu, nombre } from './apercu.js';

etendre({
  pa_t_pages: ['Pages', 'Pages'], pa_t_publie: ['En ligne', 'Live'], pa_t_brouillon: ['Brouillons', 'Drafts'],
  pa_t_attente: ['Modifs à publier', 'Changes to publish'], pa_t_archive: ['Archivées', 'Archived'],
  pa_recentes: ['Dernières modifications', 'Latest changes'], pa_ouvrir: ['Modifier', 'Edit'],
});

const RECENTES = 5;

/** pages : [{ id, titre, chemin, statut, brouillon, maj, par }] ; heure(iso) → texte. */
export function apercuPages(pages, heure) {
  const vraies = pages.filter(p => p.id !== 'commun');
  const compte = f => nombre(vraies.filter(f).length);
  const recentes = pages.filter(p => p.maj).sort((a, b) => Date.parse(b.maj) - Date.parse(a.maj)).slice(0, RECENTES);
  return blocApercu('pages',
    tuiles([
      { cle: 'pages', libelle: t('pa_t_pages'), valeur: nombre(vraies.length) },
      { cle: 'publie', libelle: t('pa_t_publie'), valeur: compte(p => p.statut === 'publie') },
      { cle: 'brouillon', libelle: t('pa_t_brouillon'), valeur: compte(p => p.statut === 'brouillon') },
      { cle: 'attente', libelle: t('pa_t_attente'), valeur: compte(p => p.brouillon && p.statut !== 'brouillon') },
      { cle: 'archive', libelle: t('pa_t_archive'), valeur: compte(p => p.statut === 'archive') },
    ]),
    recentes.length ? el('section', { class: 'ad-carte ad-apercu-recentes' }, el('h2', { texte: t('pa_recentes') }),
      el('ul', { class: 'ad-recentes', role: 'list' }, ...recentes.map(p => el('li', {},
        el('a', { class: 'ad-recentes-bt', href: '#/page/' + encodeURIComponent(p.id), 'data-recente': p.id, 'aria-label': `${t('pa_ouvrir')} : ${p.titre}` },
          el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: p.titre }),
            el('span', { class: 'ad-recentes-d', texte: [heure(p.maj), p.par].filter(Boolean).join(' · ') })),
          el('span', { class: 'ad-statut ad-statut--' + p.statut, texte: t(p.statut) })))))) : null);
}
