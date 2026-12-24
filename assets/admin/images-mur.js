// Médias : le mur de photos bord à bord. Une vignette garde son élément tant que son média existe : elle glisse à sa nouvelle place.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';
import { srcImage } from './images.js';
import { trace, TRACES } from './lignes-ecran.js';

etendre({ mur_photo: ['Photo {n}', 'Photo {n}'], mur_video: ['Vidéo {n}, {d}', 'Video {n}, {d}'], mur_envoi: ['{n}, envoi en cours', '{n}, uploading'], mur_utilisee: ['Utilisée', 'In use'], mur_utilisee_aria: ['{n}, utilisée sur le site', '{n}, in use on the site'] });
const DOUX = 'cubic-bezier(.2,.8,.2,1)';
export const estVideo = m => !!m.video || /\.(mp4|webm)(\?|$)/i.test(m.url);
export const duree = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const adresse = m => m.apercu || srcImage(m.url); /* apercu : le fichier local, le temps de l'envoi et après */
export const media = (m, attrs = {}) => (estVideo(m)
  ? el('video', { src: adresse(m), muted: true, playsinline: true, preload: 'metadata', ...attrs })
  : el('img', { src: adresse(m), alt: '', loading: 'lazy', decoding: 'async', ...attrs }));

/** Taille d'une vignette, tirée de son nom : elle ne change ni en filtrant ni quand d'autres photos arrivent. */
export function forme(nom) {
  let h = 7; for (const c of nom) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 9 === 0 ? 'mur-g' : h % 5 === 1 ? 'mur-h' : '';
}

/** Vignette : { element, avancer(p), fini(media) }. `surChoix(media)` au toucher ; pendant l'envoi elle porte une barre et ne s'ouvre pas. */
export function vignette(m, surChoix) {
  let courant = m;
  const temps = el('span', { class: 'mur-duree', hidden: true }), barre = m.envoi ? el('i', { class: 'mur-envoi' }) : null, visuel = media(m, estVideo(m) ? { 'aria-hidden': 'true' } : {});
  let marque = null; /* étiquette « Utilisée » */
  const nommer = () => { const n = barre?.isConnected ? t('mur_envoi', { n: courant.nom }) : estVideo(courant) ? t('mur_video', { n: courant.nom, d: temps.textContent }) : t('mur_photo', { n: courant.nom });
    element.setAttribute('aria-label', marque ? t('mur_utilisee_aria', { n }) : n); };
  const element = el('button', { type: 'button', class: 'mur-t ' + forme(m.nom), 'data-tuile': true, 'data-nom': m.nom.toLowerCase(), title: m.nom, onclick: () => surChoix(courant) }, visuel, temps, barre);
  if (barre) element.setAttribute('aria-disabled', 'true');
  visuel.addEventListener('loadedmetadata', () => { if (Number.isFinite(visuel.duration)) { temps.textContent = duree(visuel.duration); temps.hidden = false; nommer(); } });
  visuel.addEventListener('error', () => element.classList.add('mur-vide'));
  nommer();
  return { element,
    /* pages : où le média sert ; vide ou null = pas d'étiquette */
    utiliser(pages) { const oui = !!pages?.length; if (oui === !!marque) return; marque?.remove(); marque = oui ? el('span', { class: 'mur-usage', 'data-usage': true, texte: t('mur_utilisee') }) : null; if (marque) element.append(marque); nommer(); },
    /* mode « Choisir » : null = hors du mode, sinon choisie ou non */
    marquer(v) { if (v == null) { element.removeAttribute('aria-pressed'); element.querySelector('.mur-coche')?.remove(); return; }
      element.setAttribute('aria-pressed', String(v)); if (!element.querySelector('.mur-coche')) element.append(el('span', { class: 'mur-coche', 'aria-hidden': 'true' }, trace(TRACES.coche))); },
    /* part envoyée, 0 à 1 ; les photos n'annoncent pas la leur : la barre va et vient */
    avancer(p) { barre.classList.toggle('mur-envoi--court', p == null); if (p != null) barre.style.setProperty('--p', p); },
    fini(x) { courant = x; element.dataset.nom = x.nom.toLowerCase(); element.title = x.nom; element.removeAttribute('aria-disabled'); barre?.remove(); nommer(); if (!mouvementReduit()) element.classList.add('mur-pose'); },
  };
}

/** Change le mur (ordre, ajout, retrait) : chaque vignette glisse de son ancienne place à la nouvelle, les nouvelles grandissent. */
export function glisser(mur, faire) {
  const places = () => new Map([...mur.children].map(x => [x, x.getBoundingClientRect()]));
  const avant = places(); faire();
  if (mouvementReduit() || !avant.size) return;
  const vu = r => r.bottom > -200 && r.top < innerHeight + 200; /* hors de l'écran : inutile de l'animer */
  for (const [x, n] of places()) {
    const a = avant.get(x);
    if (!a) { if (vu(n)) x.animate?.([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: DOUX }); }
    else if ((a.left !== n.left || a.top !== n.top) && (vu(a) || vu(n))) x.animate?.([{ transform: `translate(${a.left - n.left}px,${a.top - n.top}px)` }, { transform: 'none' }], { duration: 340, easing: DOUX });
  }
}
