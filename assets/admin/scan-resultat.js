// Scan : résultat plein écran, lisible en une demi-seconde (couleur, dessin et mot posés d'un coup, sans attendre une animation),
// son et vibration. Une entrée validée se referme seule ; un refus attend un geste.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { svg } from './ventes-graphes.js';

etendre({ sc_suivant: ['Billet suivant', 'Next ticket'] });

const FERMETURE_MS = 4000;
const DESSINS = { ok: 'M5 17l8 8L28 8', erreur: 'M7 7l18 18M25 7L7 25', attention: 'M16 5v14M16 26v.5', info: 'M16 14v13M16 6v.5' };
const icone = ton => el('span', { class: 'sc-ico', 'data-sc-icone': ton, 'aria-hidden': 'true' },
  svg('svg', { viewBox: '0 0 32 32' }, svg('path', { d: DESSINS[ton], fill: 'none', stroke: 'currentColor', 'stroke-width': '4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));

let audio = null;
export function son(ok) {
  navigator.vibrate?.(ok ? 80 : [120, 80, 120]);
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const d = audio.currentTime;
    (ok ? [523.25, 659.25, 783.99] : [180, 180]).forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), at = d + i * (ok ? 0.13 : 0.22);
      o.type = ok ? 'sine' : 'sawtooth'; o.frequency.value = f; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.001, at); g.gain.linearRampToValueAtTime(0.25, at + 0.03); g.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
      o.start(at); o.stop(at + 0.26);
    });
  } catch { /* son indisponible : l'écran suffit */ }
}

/** surSuivant : écran refermé par la personne ; surFrappe : elle (ou une douchette) commence à taper le code suivant. */
export function ecranResultat({ surSuivant, surFrappe }) {
  let minuterie = 0;
  const corps = el('div', { class: 'sc-res-c' });
  const noeud = el('dialog', { class: 'sc-res', 'data-sc-resultat': true, 'aria-labelledby': 'sc-res-t' }, corps);
  const fermer = () => { clearTimeout(minuterie); if (noeud.open) noeud.close(); };
  const suivant = () => { fermer(); surSuivant(); };
  noeud.addEventListener('click', e => { if (!e.target.closest('[data-sc-faire]')) suivant(); });
  noeud.addEventListener('cancel', e => { e.preventDefault(); suivant(); });
  noeud.addEventListener('keydown', e => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { fermer(); surFrappe(); }
  });

  /** action : { texte, faire }, un deuxième bouton (faire entrer un billet qu'on vient de vérifier). */
  function montrer({ ton, titre, nom, lignes = [], action }) {
    clearTimeout(minuterie);
    noeud.className = 'sc-res sc-res--' + ton;
    noeud.dataset.scTon = ton;
    const bt = el('button', { type: 'button', class: 'sc-suiv', 'data-sc-suivant': true, texte: t('sc_suivant') });
    remplir(corps, icone(ton),
      el('div', { class: 'sc-res-m' }, el('p', { class: 'vz-num sc-res-t', id: 'sc-res-t', role: 'alert', texte: titre }),
        nom ? el('p', { class: 'sc-res-n', texte: nom }) : null, ...lignes.filter(Boolean).map(l => el('p', { class: 'sc-res-d', texte: l }))),
      el('div', { class: 'sc-res-b' }, action ? el('button', { type: 'button', class: 'sc-faire', 'data-sc-faire': true, texte: action.texte, onclick: () => { fermer(); action.faire(); } }) : null, bt));
    if (!noeud.open) noeud.showModal();
    bt.focus({ preventScroll: true });
    if (ton === 'ok') minuterie = setTimeout(suivant, FERMETURE_MS);
  }
  return { noeud, montrer, fermer, ton: () => (noeud.open ? noeud.dataset.scTon : null) };
}
