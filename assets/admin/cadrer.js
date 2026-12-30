// Cadrer une photo d'e-mail : on fait glisser la photo sous le cadre, on agrandit, on garde. Le cadrage devient une nouvelle photo
// de Médias (l'original ne change pas) ; recadrer la même repart de l'original. cadrerPhoto(src) → adresse, ou null si on ferme.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { envoyerFichier, srcImage } from './images.js';

etendre({
  cd_titre: ['Cadrer la photo', 'Frame the photo'], cd_aide: ['Faites glisser la photo. Ce qui est dans le cadre se verra dans l’e-mail.', 'Drag the photo. What is inside the frame shows in the email.'],
  cd_zone: ['Photo à déplacer : glissez, ou utilisez les flèches du clavier', 'Photo to move: drag it, or use the arrow keys'], cd_zoom: ['Agrandir', 'Zoom in'], cd_forme: ['Forme', 'Shape'], cd_large: ['Large', 'Wide'], cd_haute: ['Haute', 'Tall'],
  cd_milieu: ['Remettre au milieu', 'Back to the middle'], cd_garder: ['Garder ce cadrage', 'Keep this framing'], cd_fermer: ['Fermer', 'Close'],
  cd_e_image: ['Photo illisible. Choisissez-en une autre.', 'This photo can’t be read. Pick another one.'], cd_e_envoi: ['Le cadrage n’a pas été gardé. Réessayez.', 'The framing was not saved. Try again.'],
});

const FORMES = { large: 2, haute: 4 / 3 }, LARGEUR = 1200, ZOOM_MAX = 3, COPIE = 1600;
const borne = (n, a, b) => Math.min(b, Math.max(a, n));
/* adresse du cadrage → photo d'origine et réglages, tant que l'Admin reste ouvert */
const gardes = new Map();
/* même adresse que l'Admin : sans cela le navigateur interdit de relire les pixels d'une photo de Médias */
const copie = src => `/.netlify/images?url=${encodeURIComponent(srcImage(src))}&w=${COPIE}`;

/** Morceau de la photo sous le cadre, en pixels de la photo. x, y : 0 à 1 dans la place libre. */
export function morceau({ l, h, ratio, zoom, x, y }) {
  const large = Math.min(l, h * ratio) / zoom, haut = large / ratio;
  return { gauche: (l - large) * x, dessus: (h - haut) * y, large, haut };
}

export function cadrerPhoto(src) {
  const avant = gardes.get(src), origine = avant?.origine || src;
  const e = { x: 0.5, y: 0.5, zoom: 1, forme: '', ...avant?.reglage };
  return new Promise(fini => {
    const retour = document.activeElement, img = el('img', { alt: '', draggable: 'false' });
    const cadre = el('div', { class: 'cd-cadre', 'data-cd-cadre': true, tabindex: '0', role: 'group', 'aria-label': t('cd_zone') }, img);
    const err = el('p', { class: 'mka-err', role: 'alert' });
    const zoom = el('input', { type: 'range', id: 'cd-zoom', min: '1', max: String(ZOOM_MAX), step: '0.05', oninput: () => { e.zoom = Number(zoom.value); peindre(); } });
    const formes = Object.keys(FORMES).map(k => el('button', { type: 'button', class: 'mka-bt', 'data-cd-forme': k, onclick: () => { e.forme = k; peindre(); } }, t('cd_' + k)));
    const garder = el('button', { type: 'button', class: 'mka-bt mka-bt--principal', 'data-cd-garder': true, disabled: true, onclick: sauver }, t('cd_garder'));
    const milieu = el('button', { type: 'button', class: 'mka-bt', 'data-cd-milieu': true, onclick: () => { Object.assign(e, { x: 0.5, y: 0.5, zoom: 1 }); peindre(); } }, t('cd_milieu'));
    const boite = el('dialog', { class: 'cd', 'aria-labelledby': 'cd-t' },
      el('div', { class: 'cd-tete' }, el('h2', { id: 'cd-t', texte: t('cd_titre') }), el('button', { type: 'button', class: 'mka-bt', 'data-cd-fermer': true, onclick: () => fermer(null) }, t('cd_fermer'))),
      el('p', { class: 'mka-aide', texte: t('cd_aide') }), cadre,
      el('div', { class: 'cd-reglages' }, el('label', { for: 'cd-zoom', texte: t('cd_zoom') }), zoom, el('div', { class: 'cd-formes', role: 'group', 'aria-label': t('cd_forme') }, ...formes)),
      err, el('div', { class: 'cd-actes' }, garder, milieu));
    boite.addEventListener('cancel', ev => { ev.preventDefault(); fermer(null); });

    const coupe = () => morceau({ l: img.naturalWidth, h: img.naturalHeight, ratio: FORMES[e.forme], zoom: e.zoom, x: e.x, y: e.y });
    function peindre() {
      if (!img.naturalWidth) return;
      const m = coupe(), k = 100 / m.large;
      cadre.style.aspectRatio = String(FORMES[e.forme]); zoom.value = String(e.zoom);
      Object.assign(img.style, { width: img.naturalWidth * k + '%', left: -m.gauche * k + '%', top: -(m.dessus / m.haut) * 100 + '%' });
      for (const b of formes) b.setAttribute('aria-pressed', String(b.dataset.cdForme === e.forme));
    }
    /* déplacement en pixels de l'écran → place libre restante */
    function bouger(dx, dy) {
      const m = coupe(), k = m.large / cadre.clientWidth, libreX = img.naturalWidth - m.large, libreY = img.naturalHeight - m.haut;
      if (libreX > 0.5) e.x = borne(e.x - dx * k / libreX, 0, 1);
      if (libreY > 0.5) e.y = borne(e.y - dy * k / libreY, 0, 1);
      peindre();
    }
    let prise = null;
    cadre.addEventListener('pointerdown', ev => { if (!img.naturalWidth) return; prise = [ev.clientX, ev.clientY]; cadre.setPointerCapture?.(ev.pointerId); });
    cadre.addEventListener('pointermove', ev => { if (!prise) return; bouger(ev.clientX - prise[0], ev.clientY - prise[1]); prise = [ev.clientX, ev.clientY]; });
    for (const n of ['pointerup', 'pointercancel']) cadre.addEventListener(n, () => { prise = null; });
    cadre.addEventListener('keydown', ev => {
      const pas = ev.shiftKey ? 40 : 10, d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[ev.key];
      if (d && img.naturalWidth) { ev.preventDefault(); bouger(...d); }
    });

    async function sauver() {
      garder.disabled = true; garder.setAttribute('aria-busy', 'true'); err.textContent = '';
      try {
        const m = coupe(), c = document.createElement('canvas');
        c.width = LARGEUR; c.height = Math.round(LARGEUR / FORMES[e.forme]);
        c.getContext('2d').drawImage(img, m.gauche, m.dessus, m.large, m.haut, 0, 0, c.width, c.height);
        const blob = await new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('conversion'))), 'image/jpeg', 0.92));
        const { url } = await envoyerFichier(new File([blob], 'cadrage.jpg', { type: 'image/jpeg' }), 'cadrage');
        gardes.set(url, { origine, reglage: { ...e } });
        fermer(url);
      } catch (x) { console.error('cadrage :', x.message); err.textContent = t('cd_e_envoi'); garder.disabled = false; } finally { garder.removeAttribute('aria-busy'); }
    }
    function fermer(r) { boite.close(); boite.remove(); if (retour?.isConnected) retour.focus({ preventScroll: true }); fini(r); }

    img.addEventListener('load', () => { e.forme ||= img.naturalWidth / img.naturalHeight < 1.2 ? 'haute' : 'large'; garder.disabled = false; peindre(); });
    img.addEventListener('error', () => { err.textContent = t('cd_e_image'); });
    document.body.append(boite); boite.showModal(); cadre.focus({ preventScroll: true });
    img.src = copie(origine);
  });
}
