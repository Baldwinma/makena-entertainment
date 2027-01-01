// Scan : caméra et viseur. Éteinte : un grand bouton dessiné ; allumée : l'image, les coins et le rayon qui balaie.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { svg } from './ventes-graphes.js';
import { ouvrirLecteur, preparerLecteur } from './scan-lecteur.js';
import { preparerSon } from './scan-resultat.js';

etendre({
  sc_camera: ['Allumer la caméra', 'Turn on the camera'], sc_camera_stop: ['Arrêter la caméra', 'Turn off the camera'],
  sc_camera_err: ['La caméra ne s’allume pas. Réessayez, ou tapez le code.', 'The camera won’t turn on. Try again, or type the code.'],
  sc_camera_refus: ['Caméra bloquée. Touchez l’icône à gauche de l’adresse, puis Autorisations, et autorisez la caméra. Ensuite, réessayez.', 'Camera blocked. Tap the icon left of the address, then Permissions, and allow the camera. Then try again.'],
  sc_camera_absente: ['Aucune caméra trouvée sur cet appareil. Tapez le code.', 'No camera found on this device. Type the code.'],
  sc_camera_prise: ['Une autre application utilise la caméra. Fermez-la, puis réessayez.', 'Another app is using the camera. Close it, then try again.'],
  sc_verif: ['Vérification…', 'Checking…'],
});
const MEME_CODE_MS = 3500;

/* carré dessiné (décor, ne mène à aucun billet) : trois repères et un semis fixe */
function carre() {
  let g = 7, d = '';
  const suite = () => (g = (g * 16807) % 2147483647) / 2147483647, coin = (x, y, a, b) => x >= a - 1 && x < a + 8 && y >= b - 1 && y < b + 8;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) if (![[0, 0], [14, 0], [0, 14]].some(c => coin(x, y, ...c)) && suite() > .52) d += `M${x} ${y}h1v1h-1z`;
  for (const [a, b] of [[0, 0], [14, 0], [0, 14]]) d += `M${a} ${b}h7v7h-7zM${a + 1} ${b + 1}v5h5v-5zM${a + 2} ${b + 2}h3v3h-3z`;
  return d;
}
const billet = () => svg('svg', { class: 'sc-dessin', viewBox: '0 0 104 152', 'aria-hidden': 'true' },
  svg('rect', { width: 104, height: 152, rx: 12, fill: '#2B2B31' }), svg('rect', { x: 10, y: 18, width: 84, height: 84, rx: 4, fill: '#F6F5F3' }),
  svg('path', { transform: 'translate(15 23) scale(3.52)', 'fill-rule': 'evenodd', d: carre(), fill: '#111' }),
  svg('rect', { x: 10, y: 114, width: 56, height: 7, rx: 3, fill: '#8A8992' }), svg('rect', { x: 10, y: 128, width: 36, height: 6, rx: 3, fill: '#5B5A62' }));

const icone = () => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  svg('path', { d: 'M3 8.5A1.5 1.5 0 0 1 4.5 7h2.7l1.6-2.5h6.4L16.8 7h2.7A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z' }), svg('circle', { cx: 12, cy: 12.8, r: 3.6 }));

/** Le message qui dit quoi faire, d'après l'erreur du navigateur (objet ou phrase de la bibliothèque). */
export const messageCamera = e => {
  const x = `${e?.name || ''} ${e?.message || e || ''}`;
  if (/NotAllowed|PermissionDenied|Permission denied/i.test(x)) return 'sc_camera_refus';
  if (/NotFound|DevicesNotFound|Overconstrained/i.test(x)) return 'sc_camera_absente';
  if (/NotReadable|TrackStart|AbortError/i.test(x)) return 'sc_camera_prise';
  return 'sc_camera_err';
};

/** pret() : vrai si on peut allumer ; surCode(code) ; surErreur(texte). */
export function viseur({ pret, lireCode, surCode, surErreur, actif }) {
  let camera = null, allumage = 0, dernier = { code: '', a: 0 };
  const image = el('div', { id: 'sc-camera', class: 'sc-image' });
  const allumer = el('button', { type: 'button', class: 'sc-allumer', 'data-sc-camera': true }, billet(), el('span', { class: 'sc-allumer-bt' }, icone(), el('b', { texte: t('sc_camera') })));
  const attente = el('p', { class: 'sc-verif', role: 'status', hidden: true, texte: t('sc_verif') });
  const cadre = el('div', { class: 'sc-vis', 'data-sc-vis': 'eteint' }, image, el('span', { class: 'sc-coins', 'aria-hidden': 'true' }, el('i', { class: 'sc-ray' })), allumer, attente);
  const couper = el('button', { type: 'button', class: 'vz-lien sc-couper', 'data-sc-camera-stop': true, hidden: true, texte: t('sc_camera_stop'), onclick: () => { arreter(); allumer.focus(); } });
  const peindre = oui => { cadre.dataset.scVis = oui ? 'allume' : 'eteint'; allumer.hidden = oui; couper.hidden = !oui; };

  async function arreter() {
    allumage++;
    const c = camera; camera = null; peindre(false);
    if (c) { try { await c.stop(); } catch { /* déjà arrêtée */ } }
  }
  allumer.addEventListener('click', async () => {
    if (!pret()) return;
    const tour = ++allumage;
    preparerSon(); peindre(true); couper.focus({ preventScroll: true });
    try {
      const cam = await ouvrirLecteur(image, lu => {
        if (tour !== allumage) return;
        const v = lireCode(lu), maintenant = Date.now(), meme = v === dernier.code && maintenant - dernier.a < MEME_CODE_MS;
        /* un billet laissé devant la caméra ne repasse pas : il doit d'abord en sortir */
        if (meme) { dernier.a = maintenant; return; }
        if (surCode(v)) dernier = { code: v, a: maintenant };
      });
      if (tour !== allumage || !actif()) { try { await cam.stop(); } catch { /* déjà arrêtée */ } return; }
      camera = cam;
    } catch (e) {
      if (tour !== allumage) return;
      console.error('caméra', e); camera = null; peindre(false); surErreur(t(messageCamera(e)));
    }
  });
  preparerLecteur();
  return { noeuds: [cadre, couper], arreter, allumee: () => !!camera, attendre: oui => { attente.hidden = !oui; } };
}
