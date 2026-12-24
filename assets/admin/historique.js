// « Versions précédentes » d'une page : les 10 dernières versions publiées, chacune peut revenir dans le brouillon.
import { t } from './i18n.js';
import { el, remplir, squelette } from './dom.js';

/** Bloc repliable chargé à l'ouverture. `restaurer(n, libelle)` remet la version n dans le brouillon.
 *  Réglages : `url` donne la liste, `suffixe` ('_rg') choisit les textes « formulaire » au lieu de « brouillon ». */
export function blocHistorique(id, { api, signaler, heure, restaurer, url = '?action=historique&id=' + encodeURIComponent(id), suffixe = '' }) {
  const liste = el('div', { class: 'mka-historique-corps' }, squelette(t('chargement'), 'court'));
  const bloc = el('details', { class: 'mka-historique', 'data-ad-historique': true }, el('summary', { texte: t('hi_titre') }), liste);
  let charge = false;
  bloc.addEventListener('toggle', async () => {
    if (!bloc.open || charge) return;
    charge = true;
    let d;
    try { d = await api(url); } catch (e) { charge = false; remplir(liste, el('p', { class: 'mka-meta', texte: t('err_reseau') })); return signaler(e); }
    if (!d.versions.length) return remplir(liste, el('p', { class: 'mka-meta', texte: t('hi_vide' + suffixe) }));
    remplir(liste, el('p', { class: 'mka-aide', texte: t('hi_aide' + suffixe) }), el('ol', { class: 'mka-versions' }, ...d.versions.map(v => {
      const quand = v.le ? heure(v.le) : t('hi_origine' + suffixe);
      return el('li', { 'data-version': v.n },
        el('span', {}, el('b', { texte: quand }), el('span', { class: 'mka-meta', texte: [v.par ? t('hi_par', { p: v.par }) : null, v.titre].filter(Boolean).join(' · ') })),
        el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('hi_remettre' + suffixe), onclick: () => restaurer(v.n, quand, v.le) }));
    })));
  });
  /* après un enregistrement ou une publication, la liste a changé : la relire (tout de suite si elle est ouverte) */
  bloc.recharger = () => { charge = false; if (bloc.open) bloc.dispatchEvent(new Event('toggle')); };
  return bloc;
}
