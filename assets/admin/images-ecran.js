// Écran « Images » de l'admin : toutes les images (envoyées puis celles du site), envoi de plusieurs fichiers d'un coup,
// suppression des images envoyées (refusée par le serveur tant qu'une page les utilise). Les images du site ne se suppriment pas.
import { remplir } from './dom.js';
import { t } from './i18n.js';
import { charger, envoyerFichier, refusFichier, supprimerImage, srcImage } from './images.js';

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}
const estVideo = u => /\.(mp4|webm)$/i.test(u);
const jourCourt = d => (d ? String(d).slice(0, 10) : '');

export function afficherImages(main, { annoncer }) {
  main.className = 'ad-main';
  const note = el('p', { class: 'ad-note', role: 'status', 'data-images-note': true });
  const fichiers = el('input', { id: 'ad-imgs-fichiers', type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime', 'aria-describedby': 'aide-ad-imgs-fichiers' });
  const envoyer = el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', 'data-images-envoyer': true, texte: t('im_envoyer') });
  const form = el('form', { class: 'ad-section ad-imgs-ajout', novalidate: true },
    el('div', { class: 'ad-champ' }, el('label', { for: 'ad-imgs-fichiers', texte: t('im_ajouter') }), el('p', { class: 'ad-aide', id: 'aide-ad-imgs-fichiers', texte: t('im_ajouter_aide') }), fichiers),
    el('div', { class: 'ad-imgs-actions' }, envoyer, note));
  const cherche = el('input', { id: 'ad-imgs-cherche', type: 'search', autocomplete: 'off', placeholder: t('img_cherche_aide') });
  const grilles = el('div', { class: 'ad-imgs-grilles', 'aria-busy': 'true' }, el('p', { class: 'ad-sous', texte: t('chargement') }));
  remplir(main, el('div', { 'data-images-ecran': true },
    el('h1', { texte: t('images') }), el('p', { class: 'ad-sous', texte: t('im_intro') }),
    form,
    el('div', { class: 'ad-champ ad-imgs-cherche' }, el('label', { for: 'ad-imgs-cherche', texte: t('img_cherche') }), cherche),
    grilles));

  const filtrer = () => {
    const q = cherche.value.trim().toLowerCase();
    for (const li of grilles.querySelectorAll('[data-tuile]')) li.hidden = !!q && !li.dataset.nom.includes(q);
  };
  cherche.addEventListener('input', filtrer);

  const media = url => (estVideo(url)
    ? el('video', { src: srcImage(url), muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true' })
    : el('img', { src: srcImage(url), alt: '', loading: 'lazy', decoding: 'async' }));

  async function supprimer(img, bouton) {
    if (!window.confirm(t('im_suppr_confirmer', { n: img.nom }))) return;
    bouton.disabled = true;
    const r = await supprimerImage(img.nom).catch(() => ({ erreur: 'base' }));
    if (r.erreur === 'session') { window.dispatchEvent(new Event('ad:session-expiree')); return; }
    if (r.erreur === 'utilisee') { bouton.disabled = false; note.textContent = t('im_utilisee', { n: img.nom, p: r.pages.join(', ') }); return; }
    if (r.erreur) { bouton.disabled = false; note.textContent = t('err_base'); return; }
    note.textContent = t('im_suppr_ok', { n: img.nom });
    annoncer?.(t('im_suppr_ok', { n: img.nom }), { ton: 'ok' });
    dessiner();
  }

  const tuile = (img, supprimable) => {
    const li = el('li', { class: 'ad-tuile', 'data-tuile': true, 'data-nom': img.nom.toLowerCase() },
      el('a', { class: 'ad-tuile-media', href: srcImage(img.url), target: '_blank', rel: 'noopener', 'aria-label': img.nom }, media(img.url)),
      el('div', { class: 'ad-tuile-pied' },
        el('span', { class: 'ad-tuile-nom', title: img.nom, texte: img.nom }),
        img.date ? el('span', { class: 'ad-tuile-date', texte: jourCourt(img.date) }) : null));
    if (supprimable) {
      const b = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-image-supprimer': img.nom, 'aria-label': t('im_suppr_aria', { n: img.nom }), texte: t('supprimer') });
      b.addEventListener('click', () => supprimer(img, b));
      li.lastChild.append(b);
    }
    return li;
  };

  async function dessiner() {
    const { site, envois } = await charger();
    const envoyees = envois.images || [];
    if (envois.erreur) note.textContent = t('img_base');
    else if (!envois.espace) { note.textContent = t('img_espace'); envoyer.disabled = true; }
    remplir(grilles,
      el('section', { 'data-groupe': 'envois' }, el('h2', { texte: `${t('img_envoyees')} (${envoyees.length})` }),
        envoyees.length ? el('ul', { class: 'ad-galerie' }, envoyees.map(i => tuile(i, true))) : el('p', { class: 'ad-sous', texte: t('im_aucune') })),
      el('section', { 'data-groupe': 'site' }, el('h2', { texte: `${t('img_site')} (${site.length})` }), el('p', { class: 'ad-sous', texte: t('im_site_note') }),
        el('ul', { class: 'ad-galerie' }, site.map(u => tuile({ url: u, nom: u.replace(/^images\//, '') }, false)))));
    grilles.removeAttribute('aria-busy');
    filtrer();
  }

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const l = [...fichiers.files];
    if (!l.length) { note.textContent = t('img_fichier_requis'); fichiers.focus(); return; }
    envoyer.disabled = true;
    const echecs = []; let ok = 0;
    for (const [i, f] of l.entries()) {
      note.textContent = t('img_progres', { i: i + 1, n: l.length });
      const refus = refusFichier(f, f.type.startsWith('video/'));
      if (refus) { echecs.push(f.name); continue; }
      const progres = f.type.startsWith('video/') ? x => { note.textContent = t('im_video_progres', { i: i + 1, n: l.length, p: Math.round(x * 100) }); } : undefined;
      try { await envoyerFichier(f, '', { progres }); ok++; } catch (e) {
        if (e.message === 'session') { window.dispatchEvent(new Event('ad:session-expiree')); return; }
        echecs.push(e.message === 'longue' ? t('im_trop_longue', { n: f.name }) : f.name);
      }
    }
    envoyer.disabled = false; fichiers.value = '';
    note.textContent = [ok ? t('im_envoyees_ok', { n: ok }) : '', echecs.length ? t('im_echecs', { l: echecs.join(', ') }) : ''].filter(Boolean).join(' ');
    dessiner();
  });

  dessiner();
}
