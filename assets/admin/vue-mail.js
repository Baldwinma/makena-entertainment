// Aperçu d'un e-mail, en clair ou en noir : le bouton montre ce que voit un téléphone en mode sombre (lib/sombre-mail.js).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';

etendre({ vm_groupe: ['Téléphone en mode', 'Phone set to'], vm_clair: ['Mode clair', 'Light mode'], vm_sombre: ['Mode noir', 'Dark mode'] });

const REGLE = '@media (prefers-color-scheme:dark)';
let mode = 'clair';

/** { boutons, montrer(html) } : le choix clair ou noir reste d'un aperçu à l'autre. */
export function vueMail(cadre) {
  let dernier = '';
  const poser = () => { if (dernier) cadre.srcdoc = dernier.replaceAll(REGLE, mode === 'sombre' ? '@media all' : '@media not all'); };
  const liste = ['clair', 'sombre'].map(k => el('button', { type: 'button', 'data-vm': k, onclick: () => { mode = k; peindre(); poser(); } }, t('vm_' + k)));
  const peindre = () => { for (const b of liste) b.setAttribute('aria-pressed', String(b.dataset.vm === mode)); };
  peindre();
  return { boutons: el('div', { class: 'an-modes', role: 'group', 'aria-label': t('vm_groupe') }, ...liste), montrer: html => { dernier = html; poser(); } };
}
