// Réglages › Taille du texte : trois tailles (l'actuelle est la plus grande), gardées sur l'appareil. L'échelle est posée par theme.js.
import { el } from './dom.js';
import { t, etendre } from './i18n.js';

etendre({
  ta_titre: ['Taille du texte', 'Text size'], ta_aide: ['Tout suit : textes, filtres, boutons. Gardé sur cet appareil.', 'Everything follows: text, filters, buttons. Saved on this device.'],
  ta_grande: ['Grande', 'Large'], ta_moyenne: ['Moyenne', 'Medium'], ta_petite: ['Petite', 'Small'],
});
const CLE = 'mk-admin-taille', TAILLES = ['petite', 'moyenne', 'grande'];
const courante = () => document.documentElement.dataset.adTaille || 'grande';

export function choixTaille() {
  const boite = el('div', { class: 'ta', role: 'group', 'aria-label': t('ta_titre') });
  const peindre = () => { boite.style.setProperty('--rang', TAILLES.indexOf(courante())); for (const b of boite.children) b.setAttribute('aria-pressed', String(b.dataset.taille === courante())); };
  boite.append(...TAILLES.map(nom => el('button', { type: 'button', 'data-taille': nom, onclick: () => {
    window.mkTaille(nom);
    try { if (nom === 'grande') localStorage.removeItem(CLE); else localStorage.setItem(CLE, nom); } catch { /* stockage bloqué : gardée jusqu'au prochain chargement */ }
    peindre(); window.dispatchEvent(new Event('resize')); /* les traits des onglets et les dessins se replacent */
    boite.scrollIntoView({ block: 'nearest' });
  } }, el('span', { class: 'ta-a', 'aria-hidden': 'true', texte: 'Aa' }), t('ta_' + nom))));
  peindre();
  return boite;
}
