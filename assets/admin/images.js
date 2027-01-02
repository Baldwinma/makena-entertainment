// Sélecteur d'images de l'admin : images du site et images envoyées, recherche, envoi converti en WebP 1600 px.
// choisirImage() ouvre le panneau et rend { url, description } ou null si on ferme sans choisir ;
// choisirImage({ video: true }) fait de même pour les petites vidéos MP4/WebM.
import { remplir, bloquerFond, squelette } from './dom.js';
import { t } from './i18n.js';
import { auVide, partir, rester } from './ouverture.js';

export const API = '/.netlify/functions/admin-images';
const MAX_OCTETS = 8 * 1024 * 1024;
const COTE_MAX = 1600;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/* vidéos des galeries, toujours muettes : avant l'envoi le son est retiré et la vidéo réduite en WebM (video.js),
   sous les 4 Mo du serveur ; le fichier choisi peut peser bien plus (300 Mo) et venir d'un téléphone (MOV). */
const TYPES_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
const MAX_VIDEO = 300 * 1024 * 1024;
const MAX_ENVOI_VIDEO = 4 * 1024 * 1024;
const estVideo = u => /\.(mp4|webm)$/i.test(u);
let imagesSite = null; // liste mise en cache après la première ouverture

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}
export const srcImage = v => (!v ? '' : /^https?:\/\//.test(v) ? v : '/' + String(v).replace(/^\//, ''));
export const jeton = () => { try { return localStorage.getItem('makena_admin_token'); } catch { return null; } };

/** Réduit l'image à 1600 px au plus et la convertit en WebP (PNG si le navigateur ne sait pas faire de WebP). */
async function enWebp(fichier) {
  const bmp = await createImageBitmap(fichier);
  const k = Math.min(1, COTE_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('conversion'))), 'image/webp', 0.82));
}

/** Nom envoyé au serveur quand aucune description n'est saisie : le nom du fichier sans son extension. */
export const nomDuFichier = f => String(f?.name || '').replace(/\.[^.]+$/, '').trim().slice(0, 80);
/** Raison du refus d'un fichier avant tout envoi ('' si accepté). */
export function refusFichier(f, video = false) {
  const types = video ? TYPES_VIDEO : TYPES, max = video ? MAX_VIDEO : MAX_OCTETS;
  return !types.includes(f.type) ? 'type' : f.size > max ? 'lourd' : '';
}
/** Envoie un fichier (image réduite en WebP, vidéo telle quelle) ; rend { url } ou lève une Error dont le message est le code
 *  du refus : type, lourd, longue, session, espace, base ou conversion. Vidéo : son retiré, réduite en WebM. */
export async function envoyerFichier(fichier, nom = '', { progres } = {}) {
  const video = TYPES_VIDEO.includes(fichier.type), max = video ? MAX_ENVOI_VIDEO : MAX_OCTETS;
  let blob;
  try { blob = video ? await (await import('./video.js')).sansSon(fichier, { progres }) : await enWebp(fichier); }
  catch (e) { throw new Error(e.message === 'longue' ? 'longue' : 'conversion'); }
  if (blob.size > max) throw new Error('lourd');
  let r;
  try { r = await fetch(API, { method: 'POST', body: blob, headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': blob.type, 'X-Nom': encodeURIComponent(nom || nomDuFichier(fichier)) } }); } catch { throw new Error('base'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('session');
  if (!r.ok) throw new Error(d.erreur === 'espace' ? 'espace' : r.status === 413 ? 'lourd' : r.status === 415 ? 'type' : 'base');
  return { url: d.url };
}
/** Supprime une image envoyée ; rend { ok } ou { erreur, pages }. */
export async function supprimerImage(nom) {
  const r = await fetch(API + '?nom=' + encodeURIComponent(nom), { method: 'DELETE', headers: { Authorization: `Bearer ${jeton()}` } });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) return { erreur: 'session' };
  return r.ok ? { ok: true } : { erreur: d.erreur || 'base', pages: d.pages || [] };
}

export async function charger() {
  const [site, envois] = await Promise.all([
    imagesSite ? Promise.resolve(imagesSite) : fetch('/assets/admin/images-site.json').then(r => r.json()).catch(() => []),
    fetch(API + '?action=liste', { headers: { Authorization: `Bearer ${jeton()}` } }).then(async r => (r.ok ? r.json() : { erreur: true })).catch(() => ({ erreur: true })),
  ]);
  imagesSite = site;
  return { site, envois };
}

export function choisirImage({ video = false } = {}) {
  const types = video ? TYPES_VIDEO : TYPES, tx = k => t(video ? 'vid_' + k : 'img_' + k);
  return new Promise(resoudre => {
    const panneau = document.getElementById('mka-images');
    const retour = document.activeElement;
    let fini = false, envoi = false, finVide = () => {};
    const fermer = resultat => {
      if (fini) return; fini = true;
      partir(panneau, () => { panneau.hidden = true; panneau.replaceChildren(); });
      bloquerFond(false);
      document.removeEventListener('keydown', echap, true); finVide();
      retour?.focus();
      resoudre(resultat);
    };
    const echap = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fermer(null); } };

    const errFichier = el('p', { class: 'mka-err', id: 'err-ad-img-fichier', role: 'alert' });
    const errDesc = el('p', { class: 'mka-err', id: 'err-ad-img-desc' });
    const fichier = el('input', { id: 'mka-img-fichier', type: 'file', multiple: true, accept: types.join(','), 'aria-describedby': 'aide-ad-img-fichier err-ad-img-fichier' });
    const desc = el('input', { id: 'mka-img-desc', maxlength: 140, 'aria-describedby': 'aide-ad-img-desc err-ad-img-desc' });
    const envoyer = el('button', { type: 'submit', class: 'mka-bt mka-bt--principal', 'data-image-envoyer': true, texte: t('img_envoyer') });
    const note = el('p', { class: 'mka-note', role: 'status' });
    const verifierFichier = () => {
      const l = [...fichier.files], refus = l.map(f => refusFichier(f, video)).find(Boolean);
      const e = !l.length ? t('img_fichier_requis') : refus ? tx(refus) : '';
      errFichier.textContent = e;
      return !e;
    };
    fichier.addEventListener('change', verifierFichier);

    const formEnvoi = el('form', { class: 'mka-img-envoi', novalidate: true },
      el('h3', { texte: tx('envoi_titre') }),
      el('div', { class: 'mka-champ' }, el('label', { for: 'mka-img-fichier', texte: t('img_fichier') }), el('p', { class: 'mka-aide', id: 'aide-ad-img-fichier', texte: tx('fichier_aide') }), fichier, errFichier),
      el('div', { class: 'mka-champ' }, el('label', { for: 'mka-img-desc', texte: t('img_desc_facultatif') }), el('p', { class: 'mka-aide', id: 'aide-ad-img-desc', texte: t('img_desc_aide') }), desc, errDesc),
      note, envoyer);
    formEnvoi.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!verifierFichier()) { fichier.focus(); return; }
      const l = [...fichier.files], nom = desc.value.trim(), urls = [], rates = [];
      envoyer.disabled = true; envoi = true; /* un clic à côté ne perd pas la photo qui part */
      const raison = e => (e.message === 'espace' ? t('img_espace') : e.message === 'lourd' ? tx('lourd') : e.message === 'longue' ? t('vid_longue') : e.message === 'type' ? tx('type') : e.message === 'conversion' ? t('img_conversion') : t('err_base'));
      try {
        for (const [i, f] of l.entries()) {
          note.textContent = l.length > 1 ? t('img_progres', { i: i + 1, n: l.length }) : t('img_en_cours');
          try { urls.push((await envoyerFichier(f, nom && l.length > 1 ? `${nom} ${i + 1}` : nom)).url); } catch (e) {
            /* session expirée : la fenêtre se ferme, l'admin garde la saisie de la page et demande de se reconnecter */
            if (e.message === 'session') { fermer(null); window.dispatchEvent(new Event('ad:session-expiree')); return; }
            rates.push(l.length > 1 ? t('img_rate', { f: f.name, r: raison(e) }) : raison(e)); /* un fichier refusé n'arrête pas les autres */
          }
        }
        if (rates.length) note.textContent = rates.join(' ');
      } finally { envoi = false; if (!fini) envoyer.disabled = false; }
      if (!urls.length || fini) return;
      /* un seul fichier : il est utilisé tout de suite ; plusieurs : ils rejoignent la liste, on choisit ensuite */
      if (l.length === 1) return fermer({ url: urls[0], description: nom });
      fichier.value = ''; desc.value = '';
      note.textContent = [t('img_plusieurs', { n: urls.length }), ...rates].join(' ');
      afficherGrilles();
    });

    const cherche = el('input', { id: 'mka-img-cherche', type: 'search', autocomplete: 'off', placeholder: t('img_cherche_aide') });
    const grilles = el('div', { class: 'mka-img-grilles', 'aria-busy': 'true' }, squelette(t('chargement'), 'grille'));
    remplir(panneau, 
      el('div', { class: 'mka-panneau-tete' }, el('h2', { id: 'mka-images-t', texte: tx('titre') }), el('button', { type: 'button', class: 'mka-bt', 'data-images-fermer': true, texte: t('fermer_panneau'), onclick: () => fermer(null) })),
      el('div', { class: 'mka-panneau-corps' }, formEnvoi,
        el('div', { class: 'mka-img-choix' }, el('div', { class: 'mka-champ' }, el('label', { for: 'mka-img-cherche', texte: t('img_cherche') }), cherche), grilles)));
    rester(panneau); panneau.hidden = false;
    bloquerFond(true);
    document.addEventListener('keydown', echap, true); finVide = auVide(panneau, () => { if (!envoi) fermer(null); });
    panneau.querySelector('[data-images-fermer]').focus();

    const afficherGrilles = () => charger().then(({ site, envois }) => {
      if (fini) return;
      if (envois.erreur) { note.textContent = t('img_base'); envoyer.disabled = true; } else if (!envois.espace) { note.textContent = t('img_espace'); envoyer.disabled = true; }
      const tuile = (url, nom) => el('li', {}, el('button', { type: 'button', class: 'mka-img', 'data-image': url, 'data-nom': nom.toLowerCase(), onclick: () => fermer({ url, description: '' }) },
        video ? el('video', { src: srcImage(url), muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true' }) : el('img', { src: srcImage(url), alt: '', loading: 'lazy', decoding: 'async' }), el('span', { texte: nom })));
      const groupe = (titre, liste) => (liste.length ? el('section', {}, el('h3', { texte: `${titre} (${liste.length})` }), el('ul', { class: 'mka-img-grille' }, liste)) : null);
      const envoyees = (envois.images || []).filter(i => (i.video || estVideo(i.url)) === video).map(i => tuile(i.url, i.nom));
      const duSite = video ? [] : site.filter(u => !estVideo(u)).map(u => tuile(u, u.replace(/^images\//, '')));
      remplir(grilles, ...[groupe(tx('envoyees'), envoyees), groupe(t('img_site'), duSite)].filter(Boolean));
      grilles.removeAttribute('aria-busy');
      filtrer();
    });
    const filtrer = () => {
      const q = cherche.value.trim().toLowerCase();
      for (const b of grilles.querySelectorAll('[data-image]')) b.parentElement.hidden = !!q && !b.dataset.nom.includes(q) && !b.dataset.image.toLowerCase().includes(q);
    };
    cherche.addEventListener('input', filtrer);
    afficherGrilles();
  });
}
