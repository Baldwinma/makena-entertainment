// Réglages › Outils : ce qui vaut pour tout l'admin, à un seul endroit. Taille du texte, versions précédentes de chaque réglage, cache du site.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { section } from './ventes-pieces.js';
import { ligne } from './lignes-ecran.js';
import { choixTaille } from './taille.js';
import { blocHistorique } from './historique.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';

etendre({
  rg_cache: ['Cache du site', 'Site cache'],
  rg_versions_x: ['Choisissez un réglage : ses dernières versions s’ouvrent. Rien ne change tant que vous n’enregistrez pas.', 'Pick a setting: its last versions open. Nothing changes until you save.'],
  rg_d_ambassadeurs: ['Ambassadeurs', 'Ambassadors'], rg_d_invitations: ['Invitations', 'Invites'], rg_d_fenetre_paiement: ['Fenêtre de paiement', 'Payment window'], rg_d_emails: ['E-mails et avis', 'Emails and reviews'], rg_d_sejours: ['Séjours', 'Trips'], rg_d_textes: ['Textes du site', 'Site texts'], rg_d_meta: ['Pixel Meta', 'Meta Pixel'],
});

/* Vider le cache du site (étiquette « site ») : après un changement fait directement dans Supabase. */
async function viderCache(bouton, { api, annoncer, signaler }) {
  bouton.disabled = true;
  bouton.setAttribute('aria-busy', 'true');
  try {
    const r = await api('', { action: 'vider-cache' });
    annoncer(t(r.purge ? 'vc_fait' : 'vc_rate'), { ton: r.purge ? 'ok' : 'erreur' });
  } catch (e) { signaler(e); } finally { if (bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); } }
}

/** Versions précédentes d'un réglage : celle qu'on remet s'affiche dans son onglet, et reste à enregistrer. */
function versions(R, doc) {
  const { ctx, magasin, annoncer, signaler } = R, { api, heure = x => x } = ctx;
  const h = blocHistorique(doc, { api, signaler, heure, suffixe: '_rg', url: '?action=historique&reglage=' + doc, restaurer: async (n, quand, le) => {
    if (magasin.sale(doc) && !window.confirm(t('hi_confirmer_rg', { d: quand }))) return;
    try {
      const r = await api(`?action=reglage&nom=${doc}&n=${n}&le=${encodeURIComponent(String(le))}`);
      await magasin.lire(doc);
      fermerPanneau(); magasin.poser(doc, r.contenu, { anime: true }); await R.montrerDoc(doc); annoncer(t('hi_ok_rg', { d: quand }), { ton: 'ok' });
    } catch (e) {
      if (e.statut === 409 && e.corps?.erreur === 'historique_change') { h.recharger(); annoncer(t('hi_change'), { ton: 'erreur' }); } else { fermerPanneau(); signaler(e, R.recharger); }
    }
  } });
  h.open = true;
  ouvrirPanneau({ titre: t('rg_d_' + doc), sous: t('hi_titre'), cle: 'versions' }, el('div', { class: 'rg-versions' }, h));
}

export async function ongletOutils(R) {
  const vider = ligne({ nom: t('vc_bouton'), sous: t('vc_aide'), attrs: { 'data-rg-vider-cache': true }, faire: () => viderCache(vider, R.ctx) });
  return {
    noeuds: [
      section('rg-taille', t('ta_titre'), { attrs: { 'data-rg': 'outils' } }, el('p', { class: 'vz-s', texte: t('ta_aide') }), choixTaille()),
      section('rg-versions', t('hi_titre'), {}, el('p', { class: 'vz-s', texte: t('rg_versions_x') }), ...R.magasin.noms.map(doc => ligne({ nom: t('rg_d_' + doc), attrs: { 'data-rg-versions': doc }, faire: () => versions(R, doc) }))),
      section('rg-cache', t('rg_cache'), {}, vider),
    ],
    maj() {},
  };
}
