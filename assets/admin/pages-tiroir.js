// Depuis l'éditeur : changer de page sans repasser par la liste. L'arbre s'ouvre dans le panneau, la page courante en vue.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { arbrePages } from './pages-arbre.js';

etendre({ pt_titre: ['Changer de page', 'Switch page'] });

export async function ouvrirTiroir(courante, { api }) {
  const corps = el('div', { class: 'pg-tiroir', 'data-ad-tiroir-pages': true, 'aria-busy': 'true' }, squelette(t('chargement')));
  ouvrirPanneau({ titre: t('pt_titre'), cle: 'tiroir-pages' }, corps, el('a', { href: '#/', class: 'vz-bt', 'data-ad-liste-complete': true, onclick: fermerPanneau, texte: t('tiroir_liste') }));
  try {
    const r = await api('?action=liste');
    const pages = r.pages.map(p => ({ ...p, titre: p.id === 'commun' ? t('commun_titre') : p.titre }));
    const arbre = arbrePages({ pages, etat: { q: '', statut: 'tout' }, courante, surCreer: () => { fermerPanneau(); location.hash = '#/'; } });
    remplir(corps, arbre.cherche, arbre);
    corps.addEventListener('click', ev => { if (ev.target.closest('a[href^="#"]')) fermerPanneau(); });
    const ici = corps.querySelector('a[aria-current="page"]');
    ici?.scrollIntoView({ block: 'center' }); ici?.focus({ preventScroll: true });
  } catch { remplir(corps, el('p', { class: 'mka-err', role: 'alert', texte: t('err_reseau') })); } finally { corps.removeAttribute('aria-busy'); }
}
