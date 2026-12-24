// Médias : choisir plusieurs photos envoyées et les supprimer en une fois. Une photo cachée par le filtre n'est jamais choisie.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { supprimerImage } from './images.js';
import { nomPage } from './images-usages.js';

etendre({
  mc_choisir: ['Choisir', 'Select'], mc_terminer: ['Terminer', 'Done'], mc_tout: ['Tout choisir', 'Select all'], mc_rien: ['Tout enlever', 'Clear all'],
  mc_compte_0: ['Touchez les photos', 'Tap the photos'], mc_compte_1: ['1 choisie', '1 selected'], mc_compte: ['{n} choisies', '{n} selected'], mc_suppr: ['Supprimer', 'Delete'], mc_progres: ['Suppression {i} sur {n}…', 'Deleting {i} of {n}…'],
  mc_conf_1: ['Supprimer « {x} » ? C’est définitif. Un média encore utilisé sur une page est gardé.', 'Delete “{x}”? This cannot be undone. Media still used on a page is kept.'],
  mc_conf: ['Supprimer {n} médias ? C’est définitif. Ceux encore utilisés sur une page sont gardés.', 'Delete {n} media files? This cannot be undone. Those still used on a page are kept.'],
  mc_fait_1: ['1 média supprimé.', '1 media file deleted.'], mc_fait: ['{n} médias supprimés.', '{n} media files deleted.'],
  mc_gardes: ['Gardés, car encore utilisés : {l}.', 'Kept, still in use: {l}.'], mc_echecs: ['Pas supprimés, réessayez : {l}.', 'Not deleted, try again: {l}.'],
});
const ENSEMBLE = 3; /* suppressions en même temps : rapide sans bousculer le serveur */
const pluriel = (cle, n) => t(n === 1 ? `${cle}_1` : cle, { n });

/** Bilan d'une suppression : { ok, gardes: [texte], rates: [nom] } → une phrase. */
export const bilan = ({ ok, gardes, rates }) => [ok ? pluriel('mc_fait', ok) : '', gardes.length ? t('mc_gardes', { l: gardes.join(', ') }) : '', rates.length ? t('mc_echecs', { l: rates.join(', ') }) : ''].filter(Boolean).join(' ');

/**
 * vus() → médias visibles ; marquer(media, null | bool) habille sa vignette ; retirer(medias) les ôte du mur ; dire(texte, mal) écrit le bilan.
 * Rend { bouton, barre, actif(), cocher(media), suivre(), finir(), montrer(oui) }.
 */
export function choixMultiple({ vus, marquer, retirer, dire }) {
  const choisis = new Set();
  let actif = false, envoi = false;
  const libres = () => vus().filter(m => !m.envoi);
  const bouton = el('button', { type: 'button', class: 'vz-choix-p me-choisir', 'data-images-choisir': true, 'aria-pressed': 'false', onclick: () => (actif ? finir() : commencer()) });
  const compte = el('span', { role: 'status', 'data-images-compte': true });
  const tout = el('button', { type: 'button', class: 'vz-lien', 'data-images-tout': true, onclick: () => { const l = libres(), plein = choisis.size === l.length; choisis.clear(); if (!plein) l.forEach(m => choisis.add(m)); suivre(); } });
  const suppr = el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-images-supprimer': true, texte: t('mc_suppr'), onclick: supprimer });
  const barre = el('div', { class: 'me-barre', 'data-images-barre': true, hidden: true }, tout, compte, suppr);

  function commencer() { actif = true; dire(''); suivre(); }
  function finir() { if (envoi) return; actif = false; choisis.clear(); suivre(); }
  function cocher(m) { if (envoi || m.envoi) return; choisis[choisis.has(m) ? 'delete' : 'add'](m); suivre(); }
  /** À rappeler quand le mur change : ce qui n'est plus visible n'est plus choisi. */
  function suivre() {
    const l = vus(), visibles = new Set(l);
    if (!envoi) for (const m of choisis) if (!visibles.has(m)) choisis.delete(m);
    l.forEach(m => marquer(m, actif && !m.envoi ? choisis.has(m) : null));
    const n = choisis.size;
    barre.hidden = !actif; bouton.textContent = t(actif ? 'mc_terminer' : 'mc_choisir'); bouton.setAttribute('aria-pressed', String(actif));
    if (!envoi) compte.textContent = n ? pluriel('mc_compte', n) : t('mc_compte_0');
    tout.textContent = t(n && n === libres().length ? 'mc_rien' : 'mc_tout');
    suppr.disabled = envoi || !n; tout.disabled = bouton.disabled = envoi;
  }

  async function supprimer() {
    const l = [...choisis], n = l.length;
    if (!n || envoi || !window.confirm(n === 1 ? t('mc_conf_1', { x: l[0].nom }) : t('mc_conf', { n }))) return;
    envoi = true; suivre();
    const file = [...l], partis = [], gardes = [], rates = [];
    let vu = 0, session = false;
    const ouvrier = async () => {
      for (let m = file.shift(); m && !session; m = file.shift()) {
        compte.textContent = t('mc_progres', { i: Math.min(++vu, n), n });
        const r = await supprimerImage(m.nom).catch(() => ({ erreur: 'base' }));
        if (r.ok) partis.push(m); else if (r.erreur === 'session') session = true;
        else if (r.erreur === 'utilisee') gardes.push(`${m.nom} (${r.pages.map(nomPage).join(', ')})`); else rates.push(m.nom);
      }
    };
    await Promise.all(Array.from({ length: Math.min(ENSEMBLE, n) }, ouvrier));
    envoi = false; actif = false; choisis.clear();
    retirer(partis); suivre();
    dire(bilan({ ok: partis.length, gardes, rates }), !!(gardes.length || rates.length));
    if (session) window.dispatchEvent(new Event('ad:session-expiree'));
  }
  return { bouton, barre, actif: () => actif, cocher, suivre, finir, montrer(oui) { bouton.hidden = !oui; if (!oui) finir(); } };
}
