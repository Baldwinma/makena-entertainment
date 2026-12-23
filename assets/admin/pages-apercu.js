// Tête de l'écran « Pages » : ce qui attend d'être publié (brouillons, modifications d'une page en ligne), plus récent
// d'abord. Publier : la ligne part, le nombre descend. Rien quand tout est en ligne à l'ouverture de l'écran.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { nombre, jourMois } from './ventes-pieces.js';
import { compter, retirer, echanger } from './mouvement.js';
import { deplier, statutDe, picto } from './pages-pieces.js';

etendre({
  pa_n: ['pages à publier', 'pages to publish'], pa_1: ['page à publier', 'page to publish'], pa_0: ['Tout est en ligne', 'Everything is live'],
  pa_modifiee: ['Modifiée, pas encore publiée', 'Edited, not published yet'], pa_depuis: ['Modifiée depuis sa publication du {d}', 'Edited since it was published on {d}'], pa_brouillon: ['Brouillon, jamais en ligne', 'Draft, never live'],
  pa_publier: ['Publier', 'Publish'], pa_publier_x: ['Publier {x}', 'Publish {x}'], pa_ouvrir: ['Voir {x}', 'See {x}'],
  pa_autres: ['Voir les {n} autres', 'Show the {n} others'],
});

const VISIBLES = 5;
const CLE = 'pages-attente';

/** Pages à publier, plus récentes d'abord. */
export const enAttente = pages => pages.filter(p => statutDe(p) === 'attente').sort((a, b) => (Date.parse(b.maj) || 0) - (Date.parse(a.maj) || 0));

/* p.maj : date de la dernière publication (la liste ne donne pas celle du brouillon) */
const quoi = p => (p.statut === 'brouillon' ? t('pa_brouillon') : p.maj ? t('pa_depuis', { d: jourMois(p.maj) }) : t('pa_modifiee'));

/** pages ; publier(page, bouton) → true si en ligne ; surChoisir(id). Rend null s'il n'y a rien à publier ; .retirer(id) ferme la ligne d'une page publiée ailleurs. */
export function apercuPages(pages, { publier, surChoisir }) {
  const liste = enAttente(pages);
  if (!liste.length) { compter(el('span'), 0, { cle: CLE }); return null; }
  let n = liste.length;
  const chiffre = el('span', { class: 'vz-gros vz-num', 'data-pg-nombre': true });
  const nom = el('span', { class: 'pg-att-nom' });
  const dire = () => { nom.textContent = t(n === 0 ? 'pa_0' : n === 1 ? 'pa_1' : 'pa_n'); };
  const ligne = p => {
    const bt = el('button', { type: 'button', class: 'pg-pil', 'data-pg-publier': p.id, 'aria-label': t('pa_publier_x', { x: p.titre }), texte: t('pa_publier'), onclick: () => publier(p, bt) });
    return el('li', { 'data-pg-attente': p.id },
      el('a', { href: '#/page/' + encodeURIComponent(p.id), 'data-a-publier': p.id, onclick: ev => { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); surChoisir(p.id); } },
        el('b', { texte: p.titre }), el('small', { texte: quoi(p) })), bt);
  };
  const ul = el('ul', { class: 'pg-att-l', role: 'list' }, ...liste.slice(0, VISIBLES).map(ligne));
  const reste = liste.slice(VISIBLES);
  const suite = reste.length ? el('ul', { class: 'pg-att-l', role: 'list', hidden: true }, ...reste.map(ligne)) : null;
  const autres = suite ? el('button', { type: 'button', class: 'vz-lien pg-att-autres', 'data-pg-autres': true, texte: t('pa_autres', { n: nombre(reste.length) }), onclick: () => { deplier(suite, true); autres.remove(); suite.querySelector('a')?.focus({ preventScroll: true }); } }) : null;
  dire(); compter(chiffre, n, { cle: CLE, format: nombre });
  const bloc = el('section', { class: 'pg-att-z', 'data-apercu': 'pages', 'aria-labelledby': 'pg-att-t' },
    el('h2', { class: 'pg-att-t', id: 'pg-att-t' }, chiffre, ' ', nom), ul, suite, autres);
  return Object.assign(bloc, {
    async retirer(id) {
      const li = bloc.querySelector(`[data-pg-attente="${CSS.escape(id)}"]`);
      if (!li) return;
      const voisin = li.nextElementSibling || li.previousElementSibling, focus = li.contains(document.activeElement);
      n--; compter(chiffre, n, { cle: CLE, format: nombre }); dire();
      await retirer(li, 1);
      if (focus) voisin?.querySelector('button')?.focus({ preventScroll: true });
      if (!n) { bloc.classList.add('pg-att-z--vide'); echanger(chiffre, 0, picto('coche')); }
    },
  });
}
