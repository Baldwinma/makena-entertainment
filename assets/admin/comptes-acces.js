// Comptes : la barre d'icônes qui montre les écrans qu'un rôle peut ouvrir. Changer de rôle allume ou éteint les cases une à une.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { icone } from './nav.js';

etendre({ ca_peut: ['Peut ouvrir : {l}', 'Can open: {l}'], ca_rien: ['Ne peut rien ouvrir', 'Cannot open anything'] });

/* mêmes droits que le serveur (lib/comptes.js) et le menu (admin.js) ; un test les compare */
export const ACCES = {
  proprietaire: ['pages', 'images', 'billets', 'scan', 'ventes', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes'],
  editeur: ['pages', 'images'],
  accueil: ['scan'],
};
export const ROLES = Object.keys(ACCES);
const NOMS = { billets: 'bi_nav', codes: 'codes_nav', avis: 'av_nav' };
const COULEURS = { proprietaire: 'var(--vz-mg)', editeur: 'var(--vz-tq)', accueil: 'var(--vz-or)' };
export const nomsAcces = role => (ACCES[role] || []).map(k => t(NOMS[k] || k));

/** Rend { element, poser(role, actif) }. */
export function barreAcces(role, actif = true) {
  const cases = new Map(ACCES.proprietaire.map(k => [k, el('span', { 'data-ca': k }, icone(k))]));
  const element = el('span', { class: 'ca', role: 'img' }, ...cases.values());
  function poser(r, oui = true) {
    const l = oui ? ACCES[r] || [] : [];
    element.style.setProperty('--c', COULEURS[r] || 'var(--mut)');
    element.setAttribute('aria-label', l.length ? t('ca_peut', { l: nomsAcces(r).join(', ') }) : t('ca_rien'));
    let i = 0;
    for (const [k, x] of cases) { x.style.setProperty('--d', (i++) * 28 + 'ms'); x.classList.toggle('ca-oui', l.includes(k)); }
  }
  poser(role, actif);
  return { element, poser };
}
