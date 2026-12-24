// Centrer une photo : la photo entière, un point à toucher (ou à déplacer aux flèches), et un aperçu par format du site.
// centrerImage({ src, centre }) rend « x y » (pourcentages entiers) ou null si on ferme sans garder.
import { el, remplir, bloquerFond } from './dom.js';
import { t } from './i18n.js';
import { auVide, partir, rester } from './ouverture.js';

const FORMATS = [['ordinateur', '16 / 9'], ['mobile', '4 / 5'], ['carre', '1 / 1']];
const borne = n => Math.max(0, Math.min(100, Math.round(n)));

/** « x y » → [x, y], 50 50 par défaut. */
export function lireCentre(v) {
  const m = typeof v === 'string' && v.match(/^(\d{1,3}) (\d{1,3})$/);
  return m && +m[1] <= 100 && +m[2] <= 100 ? [+m[1], +m[2]] : [50, 50];
}

/** Photo d'un champ, entière, avec son point à garder visible : on touche l'endroit, ou flèches du clavier. */
export function pointSurPhoto(img, { lire, poser }) {
  const point = el('span', { class: 'mka-centre-point', 'aria-hidden': 'true' });
  const zone = el('div', { class: 'mka-photo-point', 'data-photo-point': true, tabindex: '0', role: 'group' }, img, point);
  const maj = () => { const [x, y] = lireCentre(lire()); point.style.left = x + '%'; point.style.top = y + '%'; zone.setAttribute('aria-label', t('ce_zone', { x, y })); };
  const mettre = (x, y) => { const v = `${borne(x)} ${borne(y)}`; if (v !== lire()) poser(v); maj(); };
  zone.addEventListener('click', ev => { const r = img.getBoundingClientRect(); if (r.width && r.height) mettre(((ev.clientX - r.left) / r.width) * 100, ((ev.clientY - r.top) / r.height) * 100); });
  zone.addEventListener('keydown', ev => {
    const pas = ev.shiftKey ? 10 : 2, d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[ev.key];
    if (!d) return;
    const [x, y] = lireCentre(lire()); ev.preventDefault(); mettre(x + d[0], y + d[1]);
  });
  /* photo absente ou introuvable : pas de point à poser */
  const presence = () => { zone.hidden = !img.getAttribute('src'); };
  img.addEventListener('error', () => zone.classList.add('mka-photo-point--sans')); img.addEventListener('load', () => { zone.classList.remove('mka-photo-point--sans'); presence(); });
  new MutationObserver(presence).observe(img, { attributes: true, attributeFilter: ['src', 'style'] });
  new MutationObserver(maj).observe(img, { attributes: true, attributeFilter: ['style'] });
  presence(); maj();
  return zone;
}

export function centrerImage({ src, centre }) {
  return new Promise(resoudre => {
    const panneau = document.getElementById('mka-images');
    const retour = document.activeElement;
    let [x, y] = lireCentre(centre), fini = false, finVide = () => {};
    const fermer = r => {
      if (fini) return; fini = true;
      partir(panneau, () => { panneau.hidden = true; panneau.replaceChildren(); }); bloquerFond(false);
      document.removeEventListener('keydown', echap, true); finVide();
      retour?.focus();
      resoudre(r);
    };
    const echap = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fermer(null); } };

    const point = el('span', { class: 'mka-centre-point', 'aria-hidden': 'true' });
    const photo = el('img', { src, alt: '', draggable: 'false' });
    const zone = el('div', { class: 'mka-centre-zone', 'data-centre-zone': true, tabindex: '0', role: 'group' }, photo, point);
    const apercus = FORMATS.map(([k, ratio]) => el('figure', { class: 'mka-centre-apercu', 'data-apercu': k },
      Object.assign(el('img', { src, alt: '' }), { style: `aspect-ratio:${ratio}` }), el('figcaption', { texte: t('ce_' + k) })));
    const maj = () => {
      point.style.left = x + '%'; point.style.top = y + '%';
      zone.setAttribute('aria-label', t('ce_zone', { x, y }));
      for (const f of apercus) f.querySelector('img').style.objectPosition = `${x}% ${y}%`;
    };
    const viser = ev => {
      const r = photo.getBoundingClientRect();
      if (!r.width || !r.height) return;
      x = borne(((ev.clientX - r.left) / r.width) * 100); y = borne(((ev.clientY - r.top) / r.height) * 100); maj();
    };
    zone.addEventListener('pointerdown', ev => { zone.focus(); viser(ev); zone.setPointerCapture?.(ev.pointerId); });
    zone.addEventListener('pointermove', ev => { if (ev.buttons) viser(ev); });
    zone.addEventListener('keydown', ev => {
      const pas = ev.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[ev.key];
      if (!d) return;
      ev.preventDefault(); x = borne(x + d[0]); y = borne(y + d[1]); maj();
    });

    remplir(panneau,
      el('div', { class: 'mka-panneau-tete' }, el('h2', { id: 'mka-images-t', texte: t('ce_titre') }), el('button', { type: 'button', class: 'mka-bt', texte: t('fermer_panneau'), onclick: () => fermer(null) })),
      el('div', { class: 'mka-panneau-corps mka-centre' },
        el('p', { class: 'mka-aide', texte: t('ce_aide') }),
        zone,
        el('div', { class: 'mka-centre-apercus' }, ...apercus),
        el('div', { class: 'mka-centre-actions' },
          el('button', { type: 'button', class: 'mka-bt mka-bt--principal', 'data-centre-valider': true, texte: t('ce_valider'), onclick: () => fermer(`${x} ${y}`) }),
          el('button', { type: 'button', class: 'mka-bt', 'data-centre-milieu': true, texte: t('ce_milieu'), onclick: () => { x = 50; y = 50; maj(); zone.focus(); } }))));
    maj();
    rester(panneau); panneau.hidden = false; bloquerFond(true);
    document.addEventListener('keydown', echap, true); finVide = auVide(panneau, () => fermer(null));
    zone.focus();
  });
}
