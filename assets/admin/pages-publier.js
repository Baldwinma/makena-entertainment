// Publier une page depuis la liste : mêmes appels que l'éditeur (lecture de la page, puis publication de son brouillon
// avec les versions lues). Une page refusée ou modifiée entre-temps n'est jamais écrasée : le message mène à l'éditeur.
import { t, etendre } from './i18n.js';

etendre({
  pb_fait: ['« {n} » est en ligne.', '“{n}” is live.'],
  pb_lent: ['« {n} » est publiée. Le site peut mettre quelques minutes à l’afficher.', '“{n}” is published. The site may take a few minutes to show it.'],
  pb_champs: ['« {n} » a un champ à corriger avant de publier.', '“{n}” has a field to fix before publishing.'],
  pb_depasse: ['« {n} » a été changée en ligne après ce brouillon. Ouvrez-la pour vérifier avant de publier.', '“{n}” changed online after this draft. Open it to check before publishing.'],
  pb_ouvrir: ['Ouvrir', 'Open'],
});

/** Publie la page (brouillon s'il y en a un, sinon son contenu). Rend { purge, chemin } ; lève l'erreur de api(). */
export async function publierPage(api, id) {
  const d = await api('?action=page&id=' + encodeURIComponent(id));
  return api('', { action: 'publier', id, contenu: d.contenu, version: d.versions.publie, versionBrouillon: d.versions.brouillon ?? null });
}

/** Publie, prévient et met `page` à jour. Rend true si la page est en ligne. */
export async function publierEtDire(page, { api, annoncer, signaler, recharger }) {
  try {
    const r = await publierPage(api, page.id);
    Object.assign(page, { statut: 'publie', brouillon: false, maj: new Date().toISOString(), ...(r.chemin ? { chemin: r.chemin } : {}) });
    annoncer(t(r.purge ? 'pb_fait' : 'pb_lent', { n: page.titre }), { ton: 'ok' });
    return true;
  } catch (e) {
    const depasse = e.statut === 409 && e.corps?.depasse;
    if (e.statut === 400 || depasse) annoncer(t(depasse ? 'pb_depasse' : 'pb_champs', { n: page.titre }), { ton: 'erreur', action: { texte: t('pb_ouvrir'), faire: () => { location.hash = '#/page/' + encodeURIComponent(page.id); } } });
    else signaler(e, recharger);
    return false;
  }
}
