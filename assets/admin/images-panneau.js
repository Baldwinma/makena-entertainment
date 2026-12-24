// Médias : les trois panneaux de l'écran : une photo en grand, ajouter des fichiers, filtrer.
import { t, etendre, langue } from './i18n.js';
import { el } from './dom.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { trace, TRACES } from './lignes-ecran.js';
import { srcImage } from './images.js';
import { estVideo, media } from './images-mur.js';

etendre({
  ip_photo: ['Photo', 'Photo'], ip_video: ['Vidéo', 'Video'], ip_usage: ['Utilisée sur', 'Used on'], ip_verif: ['Vérifié avant de supprimer', 'Checked before deleting'], ip_modifier: ['Ouvrir', 'Open'], ip_nulle: ['Nulle part', 'Nowhere'], ip_date: ['Ajoutée le', 'Added on'],
  ip_site: ['Fait partie du site : ne se supprime pas ici', 'Part of the site: cannot be deleted here'], ip_copier: ['Copier l’adresse', 'Copy the address'], ip_copie: ['Adresse copiée.', 'Address copied.'], ip_grand: ['Ouvrir en grand', 'Open full size'],
  ip_ajout: ['Ajouter des médias', 'Add media'], ip_ajout_s: ['Plusieurs fichiers à la fois', 'Several files at once'], ip_choisir: ['Choisir des photos ou vidéos', 'Choose photos or videos'],
  ip_limites: ['Photos jusqu’à 8 Mo (JPEG, PNG, WebP), vidéos jusqu’à 90 secondes (MP4, MOV, WebM). Tout est allégé, le son des vidéos est retiré.', 'Photos up to 8 MB (JPEG, PNG, WebP), videos up to 90 seconds (MP4, MOV, WebM). Everything is made lighter, video sound is removed.'],
  ip_filtrer: ['Filtrer', 'Filter'], ip_nom: ['Chercher par nom', 'Search by name'], ip_type: ['Type de média', 'Media type'], ip_tout: ['Tout', 'All'], ip_photos: ['Photos', 'Photos'], ip_videos: ['Vidéos', 'Videos'], ip_voir: ['Voir les médias : {n}', 'Show results: {n}'],
});
export const TYPES_MEDIA = [['', 'ip_tout'], ['photo', 'ip_photos'], ['video', 'ip_videos']];
const jour = d => { const x = new Date(String(d)); return Number.isNaN(x.getTime()) ? String(d).slice(0, 10) : x.toLocaleDateString(langue === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const rang = (nom, valeur, attrs) => el('div', { class: 'ip-rang' }, el('span', { texte: nom }), el('span', { class: 'vz-s', ...attrs, texte: valeur }));

/** Un média en grand. usage : pages où il sert ([] = nulle part, null = pas encore su). supprimer(media) → { ok } ou { erreur, pages } ; absent pour une photo du site. */
export function panneauPhoto(m, { supprimer, annoncer, usage: pages = null, lieux = [], nomPage = x => x }) {
  const video = estVideo(m), noms = l => [...new Set(l.map(nomPage))].join(', '), usage = rang(t('ip_usage'), lieux.length ? '' : pages ? noms(pages) || t('ip_nulle') : t('ip_verif'), { 'data-ip-usage': true, ...(pages?.length ? { class: 'ip-oui' } : {}) }), err = el('p', { class: 'mka-err', role: 'alert', 'data-ip-err': true });
  /* chaque endroit : la page, le champ exact, et l'éditeur ouvert dessus au toucher */
  const liste = lieux.length ? el('ul', { class: 'ip-lieux', 'data-ip-lieux': true }, ...lieux.map(l => el('li', {}, el(l.href ? 'a' : 'div', { class: 'ip-lieu', ...(l.href ? { href: l.href, onclick: () => fermerPanneau() } : {}) },
    el('span', {}, el('b', { texte: l.nom }), l.detail ? el('small', { texte: l.detail }) : null), l.href ? el('span', { class: 'ip-lieu-m', texte: t('ip_modifier') }) : null)))) : null;
  const copier = el('button', { type: 'button', class: 'vz-bt', 'data-ip-copier': true, texte: t('ip_copier'), onclick: async () => {
    const url = new URL(srcImage(m.url), location.href).href;
    try { await navigator.clipboard.writeText(url); annoncer(t('ip_copie'), { ton: 'ok' }); } catch { err.textContent = url; /* copie refusée : l'adresse se lit et se sélectionne */ }
  } });
  const suppr = supprimer && el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-image-supprimer': m.nom, 'aria-label': t('im_suppr_aria', { n: m.nom }), texte: t('supprimer'), onclick: async () => {
    if (!window.confirm(t('im_suppr_confirmer', { n: m.nom }))) return;
    suppr.disabled = true; err.textContent = '';
    const r = await supprimer(m);
    if (r.ok) return;
    suppr.disabled = false;
    if (r.erreur === 'utilisee') { if (!liste) usage.lastChild.textContent = noms(r.pages); usage.lastChild.className = 'ip-oui'; }
    err.textContent = r.erreur === 'utilisee' ? t('im_utilisee', { n: m.nom, p: noms(r.pages) }) : t('err_base');
  } });
  ouvrirPanneau({ titre: t(video ? 'ip_video' : 'ip_photo'), sous: m.nom, cle: 'photo' },
    el('div', { class: 'ip-grande' }, media(m, video ? { controls: true, 'aria-label': m.nom } : { loading: 'eager', alt: m.nom })),
    el('div', { class: 'ip-faits' }, supprimer || pages ? usage : null, liste, supprimer ? null : rang(t('ip_site'), ''), m.date ? rang(t('ip_date'), jour(m.date)) : null,
      el('a', { class: 'ip-lien', href: srcImage(m.url), target: '_blank', rel: 'noopener', texte: t('ip_grand') })),
    err, el('div', { class: suppr ? 'ip-duo' : '' }, copier, suppr || null));
}

/** Ajouter : choisir ou déposer des fichiers ; ils partent aussitôt. raison : pourquoi l'envoi est impossible ('' sinon). */
export function panneauAjout({ raison, envoyer }) {
  const partir = l => { if (l.length) { fermerPanneau(); envoyer([...l]); } };
  const champ = el('input', { id: 'mka-imgs-fichiers', type: 'file', multiple: true, disabled: !!raison, accept: 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime', 'aria-describedby': 'ip-limites', onchange: () => partir(champ.files) });
  const zone = el('label', { class: 'ip-depot', for: 'mka-imgs-fichiers' }, champ, trace(TRACES.ajout), el('b', { texte: t('ip_choisir') }));
  const survol = oui => ev => { ev.preventDefault(); zone.classList.toggle('ip-depot--oui', oui && !raison); };
  zone.addEventListener('dragover', survol(true)); zone.addEventListener('dragleave', survol(false));
  zone.addEventListener('drop', ev => { survol(false)(ev); if (!raison) partir(ev.dataTransfer.files); });
  ouvrirPanneau({ titre: t('ip_ajout'), sous: t('ip_ajout_s'), cle: 'ajout' }, raison ? el('p', { class: 'mka-err', role: 'alert', texte: raison }) : null, zone, el('p', { class: 'vz-s', id: 'ip-limites', texte: t('ip_limites') }));
}

/** Filtrer : le mur suit derrière le panneau. filtre : { q, type }, modifié par changer(cle, valeur) → nombre de médias vus. */
export function panneauFiltre({ filtre, nombre, changer }) {
  const voir = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-ip-voir': true, onclick: fermerPanneau });
  const dire = n => { voir.textContent = t('ip_voir', { n }); };
  const types = TYPES_MEDIA.map(([v, k]) => el('button', { type: 'button', 'data-ip-type': v || 'tout', 'aria-pressed': String(filtre.type === v), texte: t(k), onclick: () => { types.forEach((b, i) => b.setAttribute('aria-pressed', String(TYPES_MEDIA[i][0] === v))); dire(changer('type', v)); } }));
  dire(nombre);
  ouvrirPanneau({ titre: t('ip_filtrer'), sous: t('images'), cle: 'filtre' },
    el('div', { class: 'mka-champ' }, el('label', { for: 'mka-imgs-cherche', texte: t('ip_nom') }), el('input', { id: 'mka-imgs-cherche', type: 'search', autocomplete: 'off', value: filtre.q, oninput: e => dire(changer('q', e.target.value)) })),
    el('div', { class: 'ip-types', role: 'group', 'aria-label': t('ip_type') }, ...types), voir);
}
