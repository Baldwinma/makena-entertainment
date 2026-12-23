// Scan : caméra et viseur. Éteinte : un grand bouton dessiné ; allumée : l'image, les coins et le rayon qui balaie.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { svg } from './ventes-graphes.js';

etendre({
  sc_camera: ['Allumer la caméra', 'Turn on the camera'], sc_camera_stop: ['Arrêter la caméra', 'Turn off the camera'],
  sc_camera_err: ['Caméra indisponible. Autorisez la caméra dans le navigateur, ou tapez le code.', 'Camera unavailable. Allow the camera in the browser, or type the code.'],
  sc_verif: ['Vérification…', 'Checking…'],
});
const MEME_CODE_MS = 3500, VISEE = 240;

function chargerBibliotheque() {
  if (window.__Html5QrcodeLibrary__) return Promise.resolve(window.__Html5QrcodeLibrary__.Html5Qrcode);
  return new Promise((ok, ko) => {
    const s = el('script', { src: '/assets/admin/vendor/html5-qrcode.min.js' });
    s.onload = () => ok(window.__Html5QrcodeLibrary__.Html5Qrcode); s.onerror = ko;
    document.head.append(s);
  });
}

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

/** pret() : vrai si on peut allumer ; surCode(code) ; surErreur(texte). */
export function viseur({ pret, lireCode, surCode, surErreur, actif }) {
  let camera = null, allumage = 0, dernier = { code: '', a: 0 };
  const image = el('div', { id: 'sc-camera', class: 'sc-image' });
  const allumer = el('button', { type: 'button', class: 'sc-allumer', 'data-sc-camera': true }, billet(), el('span', { texte: t('sc_camera') }));
  const attente = el('p', { class: 'sc-verif', role: 'status', hidden: true, texte: t('sc_verif') });
  const cadre = el('div', { class: 'sc-vis', 'data-sc-vis': 'eteint' }, image, el('span', { class: 'sc-coins', 'aria-hidden': 'true' }, el('i', { class: 'sc-ray' })), allumer, attente);
  const couper = el('button', { type: 'button', class: 'vz-lien sc-couper', 'data-sc-camera-stop': true, hidden: true, texte: t('sc_camera_stop'), onclick: () => { arreter(); allumer.focus(); } });
  const peindre = oui => { cadre.dataset.scVis = oui ? 'allume' : 'eteint'; allumer.hidden = oui; couper.hidden = !oui; };

  async function arreter() {
    allumage++;
    const c = camera; camera = null; peindre(false);
    if (c) { try { await c.stop(); c.clear(); } catch { /* déjà arrêtée */ } }
  }
  allumer.addEventListener('click', async () => {
    if (!pret()) return;
    const tour = ++allumage;
    peindre(true); couper.focus({ preventScroll: true });
    try {
      const Html5Qrcode = await chargerBibliotheque();
      if (tour !== allumage || !actif()) return;
      const cam = new Html5Qrcode('sc-camera'); camera = cam;
      await cam.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: VISEE, height: VISEE }, aspectRatio: 1 }, lu => {
        const v = lireCode(lu), maintenant = Date.now(), meme = v === dernier.code && maintenant - dernier.a < MEME_CODE_MS;
        /* un billet laissé devant la caméra ne repasse pas : il doit d'abord en sortir */
        if (meme) { dernier.a = maintenant; return; }
        if (surCode(v)) dernier = { code: v, a: maintenant };
      }, () => {});
      if (tour !== allumage || !actif()) { try { await cam.stop(); } catch { /* déjà arrêtée */ } }
    } catch (e) {
      if (tour !== allumage) return;
      console.error('caméra', e); camera = null; peindre(false); surErreur(t('sc_camera_err'));
    }
  });
  return { noeuds: [cadre, couper], arreter, allumee: () => !!camera, attendre: oui => { attente.hidden = !oui; } };
}
