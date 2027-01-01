// Scan : lecteurs de QR. Celui du téléphone quand il existe (Android : toute l'image visible, ~25 essais par seconde) ;
// sinon la bibliothèque html5-qrcode, limitée aux QR, chargée d'avance à l'ouverture de l'écran.
import { el } from './dom.js';

const PAUSE_MS = 30, VISEE = 240, IMAGES_PAR_S = 20;
let bibliotheque = null;

async function natif() {
  try { return !!window.BarcodeDetector && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code'); } catch { return false; }
}
function chargerBibliotheque() {
  return bibliotheque ||= new Promise((ok, ko) => {
    const s = el('script', { src: '/assets/admin/vendor/html5-qrcode.min.js' });
    s.onload = () => ok(window.__Html5QrcodeLibrary__); s.onerror = e => { bibliotheque = null; s.remove(); ko(e); };
    document.head.append(s);
  });
}
/** À l'ouverture de l'écran : rien à attendre au moment d'allumer la caméra. */
export const preparerLecteur = async () => { if (!await natif()) await chargerBibliotheque().catch(() => {}); };

/** Parmi les QR lus, le plus proche du centre ; un QR hors de la partie visible de l'image ne compte pas. */
export function auCentre(codes, { l, h, rapport }) {
  const vl = Math.min(l, h * rapport) / 2, vh = Math.min(h, l / rapport) / 2;
  return codes.map(c => ({ v: c.rawValue, dx: Math.abs(c.boundingBox.x + c.boundingBox.width / 2 - l / 2), dy: Math.abs(c.boundingBox.y + c.boundingBox.height / 2 - h / 2) }))
    .filter(c => c.v && c.dx <= vl && c.dy <= vh).sort((a, b) => a.dx + a.dy - b.dx - b.dy)[0]?.v || null;
}

async function ouvrirNatif(image, surLu) {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  const video = el('video', { playsinline: true, 'aria-hidden': 'true' });
  let fini = false;
  const stop = () => { fini = true; flux.getTracks().forEach(p => p.stop()); video.remove(); image.classList.remove('sc-image--direct'); };
  try {
    const piste = flux.getVideoTracks()[0];
    if (piste.getCapabilities?.().focusMode?.includes('continuous')) piste.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); /* réglage refusé : mise au point d'origine */
    video.muted = true; video.srcObject = flux;
    image.classList.add('sc-image--direct'); image.append(video);
    await video.play();
  } catch (e) { stop(); throw e; }
  const lecteur = new window.BarcodeDetector({ formats: ['qr_code'] });
  (async () => {
    while (!fini) {
      try {
        const codes = document.hidden ? [] : await lecteur.detect(video);
        const v = !fini && codes.length && auCentre(codes, { l: video.videoWidth, h: video.videoHeight, rapport: video.clientWidth / (video.clientHeight || 1) || 1 });
        if (v) surLu(v);
      } catch { /* image pas encore prête : la suivante */ }
      await new Promise(ok => setTimeout(ok, PAUSE_MS));
    }
  })();
  return { stop };
}

async function ouvrirBibliotheque(image, surLu) {
  const { Html5Qrcode, Html5QrcodeSupportedFormats } = await chargerBibliotheque();
  const cam = new Html5Qrcode(image.id, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
  await cam.start({ facingMode: 'environment' }, { fps: IMAGES_PAR_S, qrbox: { width: VISEE, height: VISEE }, aspectRatio: 1 }, surLu, () => {});
  return { stop: async () => { await cam.stop(); cam.clear(); } };
}

/** Allume la caméra dans `image` ; surLu(texte) à chaque lecture ; rend { stop }. */
export const ouvrirLecteur = async (image, surLu) => ((await natif()) ? ouvrirNatif : ouvrirBibliotheque)(image, surLu);
