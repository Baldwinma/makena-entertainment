// Vidéos de la médiathèque : toujours muettes sur le site. Avant l'envoi, la vidéo est rejouée sans le son dans une
// toile, réduite (1280 px au plus) et réenregistrée en WebM sans piste audio, à un débit qui tient sous la limite du serveur.
// Le traitement dure le temps de la vidéo : `progres(p)` reçoit l'avancement entre 0 et 1.

const COTE_MAX = 1280;
const OCTETS_MAX = 3.8 * 1024 * 1024; /* sous les 4 Mo acceptés par le serveur */
const DEBIT_MAX = 2_500_000;
const DEBIT_MIN = 250_000;
export const DUREE_MAX = 90; /* secondes */

const format = () => ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  .find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));

function lireVideo(fichier) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  const url = URL.createObjectURL(fichier);
  v.src = url;
  return new Promise((ok, ko) => {
    v.onloadedmetadata = () => ok({ v, url });
    v.onerror = () => { URL.revokeObjectURL(url); ko(new Error('conversion')); };
  });
}

/* Durée réelle : certains WebM annoncent Infinity tant qu'on n'a pas sauté à la fin. */
async function duree(v) {
  if (Number.isFinite(v.duration)) return v.duration;
  await new Promise(r => { v.ontimeupdate = () => { v.ontimeupdate = null; r(); }; v.currentTime = 1e9; });
  const d = v.duration;
  v.currentTime = 0;
  return Number.isFinite(d) ? d : 0;
}

/** Rend un Blob WebM sans piste son. Erreurs (message) : longue, conversion. */
export async function sansSon(fichier, { dureeMax = DUREE_MAX, progres = () => {} } = {}) {
  const mime = format();
  if (!mime) throw new Error('conversion');
  const { v, url } = await lireVideo(fichier);
  try {
    const d = await duree(v);
    if (d > dureeMax) throw new Error('longue');
    const k = Math.min(1, COTE_MAX / Math.max(v.videoWidth || 1, v.videoHeight || 1));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round((v.videoWidth || 320) * k / 2) * 2);
    c.height = Math.max(2, Math.round((v.videoHeight || 180) * k / 2) * 2);
    const g = c.getContext('2d');
    const debit = Math.round(Math.max(DEBIT_MIN, Math.min(DEBIT_MAX, (OCTETS_MAX * 8 * 0.9) / Math.max(d, 1))));
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: debit }); /* image seule : aucun son */
    const bouts = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) bouts.push(e.data); };
    const fini = new Promise(r => { rec.onstop = r; });
    let boucle = 0;
    const dessiner = () => { g.drawImage(v, 0, 0, c.width, c.height); if (d) progres(Math.min(1, v.currentTime / d)); boucle = requestAnimationFrame(dessiner); };
    v.currentTime = 0;
    await v.play().catch(() => { throw new Error('conversion'); });
    rec.start(250);
    dessiner();
    await new Promise(r => { v.onended = r; });
    cancelAnimationFrame(boucle);
    g.drawImage(v, 0, 0, c.width, c.height);
    rec.stop();
    await fini;
    progres(1);
    const sortie = new Blob(bouts, { type: 'video/webm' });
    if (!sortie.size) throw new Error('conversion');
    return sortie;
  } finally {
    v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
  }
}
