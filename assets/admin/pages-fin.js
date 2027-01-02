// Éditeur, dernière section « Historique et adresse » : versions précédentes, adresse, lien en ligne, mode d'affichage
// des sections, puis les deux actions qui comptent (revenir à la version en ligne, archiver), en rouge et confirmées.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { blocHistorique } from './historique.js';
import { blocAdresse } from './pages-adresse.js';
import { confirmer } from './pages-pieces.js';

etendre({
  pf_titre: ['Historique et adresse', 'History and address'], pf_adresse: ['Adresse de la page', 'Page address'],
  pf_remettre_t: ['Remettre la version du {d} ?', 'Put the version from {d} back?'], pf_remettre: ['Remettre cette version', 'Put this version back'],
  pf_remettre_x: ['Elle remplace le brouillon de « {n} ». La page en ligne ne change pas avant de publier.', 'It replaces the draft of “{n}”. The live page does not change until you publish.'],
  pf_remettre_sale: ['Vos modifications non enregistrées de « {n} » seront perdues. La page en ligne ne change pas avant de publier.', 'Your unsaved changes to “{n}” will be lost. The live page does not change until you publish.'],
  pf_retablir_t: ['Effacer le brouillon de « {n} » ?', 'Discard the draft of “{n}”?'], pf_retablir_x: ['Ce qui n’a pas été publié est perdu. La page revient à sa version en ligne.', 'Anything not published is lost. The page goes back to its live version.'], pf_retablir: ['Effacer le brouillon', 'Discard the draft'],
  pf_archiver_t: ['Archiver « {n} » ?', 'Archive “{n}”?'], pf_archiver_x: ['La page disparaît du site tout de suite. Son contenu est gardé ici, dans « Archivées ».', 'The page leaves the site right away. Its content is kept here, under “Archived”.'],
});

const FIXES = ['accueil', '404', 'commun'];

/** o : { ctx, page, nom, index, versions, recharger, live, surAdresse }. Rend { section, historique }. */
export function derniereSection({ ctx, page, nom, index, versions, recharger, live, surAdresse, retablissable = true }) {
  const { api, annoncer, signaler, heure, saisie } = ctx, id = page.id;
  const historique = blocHistorique(id, { api, signaler, heure, restaurer: async (n, quand, le) => {
    if (!await confirmer({ titre: t('pf_remettre_t', { d: quand }), texte: t(saisie.sale ? 'pf_remettre_sale' : 'pf_remettre_x', { n: nom }), oui: t('pf_remettre') })) return;
    try { await api('', { action: 'restaurer', id, n, le, version: versions.brouillon }); saisie.sale = false; await recharger(); annoncer(t('hi_ok', { d: quand }), { ton: 'ok' }); } catch (e) {
      if (e.statut === 409 && e.corps?.erreur === 'historique_change') { historique.recharger(); annoncer(t('hi_change'), { ton: 'erreur' }); return; }
      signaler(e, recharger);
    }
  } });
  const rouge = (cle, texte, faire) => el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-ad-action': cle, texte, onclick: faire });
  /* page jamais publiée : son brouillon est la seule copie, rien à rétablir (elle s'archive) */
  const retablir = !retablissable ? null : rouge('retablir', t('retablir'), async () => {
    if (!await confirmer({ titre: t('pf_retablir_t', { n: nom }), texte: t('pf_retablir_x'), oui: t('pf_retablir') })) return;
    try { await api('', { action: 'retablir', id, versionBrouillon: versions.brouillon ?? null }); saisie.sale = false; await recharger(); annoncer(t('ok_retabli'), { ton: 'ok' }); } catch (e) { signaler(e, recharger); }
  });
  const archiver = FIXES.includes(id) ? null : rouge('archiver', t('archiver'), async () => {
    if (!await confirmer({ titre: t('pf_archiver_t', { n: nom }), texte: t('pf_archiver_x'), oui: t('archiver') })) return;
    try { await api('', { action: 'archiver', id, versionIndex: index.versionIndex }); saisie.sale = false; location.hash = '#/'; annoncer(t('ok_archive'), { ton: 'ok', garder: true }); } catch (e) { signaler(e, recharger); }
  });
  const section = el('section', { class: 'mka-section pe-fin' }, el('h2', { texte: t('pf_titre') }),
    page.chemin && id !== 'commun' ? el('div', { class: 'pe-fin-a' }, el('h3', { texte: t('pf_adresse') }), blocAdresse({ page, index, api, annoncer, surChange: surAdresse }), live) : null,
    historique, el('div', { class: 'vz-actes pe-fin-r' }, retablir, archiver));
  return { section, historique };
}
