// Annonce aux inscrits : les réglages de mise en page (photos, couleurs à soi, soirées choisies, second bouton, ordre) et l'envoi programmé.
// Chaque bloc change `c` (le contenu de l'annonce) puis appelle `change` ; `redessiner(cible)` refait les réglages et rend le focus.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { choisirImage, srcImage } from './images.js';
import { bouton, locale } from './listes-pieces.js';
import { cadrerPhoto } from './cadrer.js';

etendre({
  cb_aucune: ['Sans photo', 'No photo'], cb_autre: ['Autre photo', 'Another photo'], cb_choisie: ['Photo choisie', 'Chosen photo'], cb_cadrer: ['Cadrer la photo', 'Frame the photo'], cb_cadrer_n: ['Cadrer la photo {n}', 'Frame photo {n}'], cb_entiere: ['Une image large se montre entière. Une photo debout est coupée en haut et en bas : cadrez-la pour choisir ce qui se voit.', 'A wide image shows in full. An upright photo is cut at the top and bottom: frame it to choose what shows.'],
  cb_bas: ['Photos plus bas dans l’e-mail', 'Photos lower in the email'], cb_bas_aide: ['Jusqu’à {n} photos, prises dans Médias ou sur votre téléphone.', 'Up to {n} photos, from Media or your phone.'], cb_ajouter: ['Ajouter une photo', 'Add a photo'], cb_retirer: ['Retirer la photo {n}', 'Remove photo {n}'],
  cb_perso: ['À vous', 'Your own'], cb_fond: ['Fond', 'Background'], cb_papier: ['Carte', 'Card'], cb_bande: ['Bande du haut', 'Top band'], cb_accent: ['Boutons', 'Buttons'], cb_lisible: ['La couleur des textes suit toute seule pour rester lisible.', 'Text colors follow on their own to stay readable.'],
  cb_lesquelles: ['Soirées montrées', 'Parties shown'],
  cb_second: ['Second bouton', 'Second button'], cb_bouton2: ['Texte du bouton', 'Button text'], cb_lien2: ['Lien du bouton', 'Button link'], cb_lien2_aide: ['/page ou https://', '/page or https://'],
  cb_ordre: ['Ordre des blocs', 'Block order'], cb_monter: ['Monter « {n} »', 'Move “{n}” up'], cb_descendre: ['Descendre « {n} »', 'Move “{n}” down'], cb_origine: ['Remettre l’ordre de départ', 'Back to the original order'],
  cb_b_photo: ['Photo du haut', 'Top photo'], cb_b_titre: ['Titre', 'Heading'], cb_b_infos: ['Dates et lieu', 'Dates and place'], cb_b_texte: ['Message', 'Message'], cb_b_prix: ['Prix', 'Prices'], cb_b_bouton: ['Bouton', 'Button'], cb_b_bouton2: ['Second bouton', 'Second button'], cb_b_photos: ['Photos du bas', 'Lower photos'], cb_b_soirees: ['Soirées', 'Parties'],
  cb_prog_titre: ['Ou programmer l’envoi', 'Or schedule it'], cb_prog_quand: ['Date et heure de Paris', 'Date and time in Paris'], cb_prog_aide: ['La liste est relue au moment de l’envoi. Le départ se fait dans les 10 minutes.', 'The list is read again when it goes out. It leaves within 10 minutes.'], cb_prog_bt: ['Programmer', 'Schedule'],
  cb_prog_fait: ['Annonce programmée pour le {d}.', 'Announcement scheduled for {d}.'], cb_prog_liste: ['Annonces programmées', 'Scheduled announcements'], cb_prog_annuler: ['Annuler', 'Cancel'], cb_prog_annuler_l: ['Annuler « {s} »', 'Cancel “{s}”'], cb_prog_conf: ['Annuler l’annonce « {s} » ? Elle ne partira pas.', 'Cancel “{s}”? It will not go out.'], cb_prog_annulee: ['Annonce annulée.', 'Announcement cancelled.'],
  cb_prog_ligne: ['{d}, {l}', '{d}, {l}'], cb_prog_cours: ['En cours : {n} partis', 'In progress: {n} sent'], cb_prog_ratee: ['Pas partie : {r}', 'Not sent: {r}'],
  cb_prog_r_trop_tard: ['le site n’a pas pu l’envoyer à temps', 'the site could not send it in time'], cb_prog_r_page_absente: ['la page n’est plus publiée', 'the page is no longer published'], cb_prog_r_liste: ['la liste n’existe plus', 'the list no longer exists'], cb_prog_r_achats_illisibles: ['les achats étaient illisibles', 'purchases could not be read'], cb_prog_r_autre: ['une panne d’envoi', 'a sending failure'],
});

/* la fenêtre de Médias vit dans la page : ouverte depuis un panneau modal, elle doit passer par-dessus lui */
async function photoDeMedias(retour) {
  const medias = document.getElementById('mka-images'), place = medias.parentNode, suite = medias.nextSibling, hote = el('dialog', { class: 'an-medias', 'aria-labelledby': 'mka-images-t' });
  hote.addEventListener('cancel', e => e.preventDefault());
  document.body.append(hote); hote.append(medias); hote.showModal();
  try { return (await choisirImage())?.url || ''; } finally { place.insertBefore(medias, suite); hote.close(); hote.remove(); retour()?.focus({ preventScroll: true }); }
}

const presse = (attrs, faire, ...x) => el('button', { type: 'button', ...attrs, onclick: faire }, ...x);
const titreBloc = (id, texte) => el('p', { class: 'an-nom', id, texte });
const vue = src => el('img', { src: srcImage(src), alt: '', loading: 'lazy', width: 120, height: 60 });

/** Photo du haut : celles de la page, une de Médias ou du téléphone, ou aucune. */
export function blocPhoto({ c, photos, change, redessiner }) {
  const choisie = c.photo || photos[0] || 'aucune', toutes = [...photos, ...(c.photo && c.photo !== 'aucune' && !photos.includes(c.photo) ? [c.photo] : [])];
  const poser = (v, cible) => { c.photo = v === photos[0] ? '' : v; redessiner(cible); change(); };
  return el('div', { class: 'mka-champ' }, titreBloc('ca-phot', t('ca_photo')), el('div', { class: 'an-photos', role: 'group', 'aria-labelledby': 'ca-phot' },
    ...toutes.map((src, i) => presse({ 'data-ca-photo': i, 'aria-pressed': String(choisie === src), 'aria-label': photos.includes(src) ? t('ca_photo_n', { n: i + 1 }) : t('cb_choisie') }, () => poser(src, `[data-ca-photo="${i}"]`), vue(src))),
    presse({ class: 'an-mot', 'data-ca-photo': 'aucune', 'aria-pressed': String(choisie === 'aucune') }, () => poser(photos.length ? 'aucune' : '', '[data-ca-photo="aucune"]'), t('cb_aucune')),
    presse({ class: 'an-mot', 'data-ca-photo-autre': true }, async () => { const u = await photoDeMedias(() => document.querySelector('[data-ca-photo-autre]')); if (u) poser(u, '[data-ca-photo-autre]'); }, t('cb_autre'))),
    choisie === 'aucune' ? null : el('p', { class: 'mka-aide', texte: t('cb_entiere') }),
    choisie === 'aucune' ? null : bouton(t('cb_cadrer'), async () => { const u = await cadrerPhoto(choisie); if (u) poser(u, '[data-ca-cadrer]'); }, { 'data-ca-cadrer': true }));
}

const COULEURS = ['fond', 'papier', 'bande', 'accent'];
/** Ses propres couleurs : on part du thème choisi juste avant. */
export const couleursDe = th => ({ fond: th.fond, papier: th.papier, bande: th.bande[0], accent: th.accent });
export const blocCouleurs = ({ c, change }) => el('div', { class: 'an-teintes' }, ...COULEURS.map(k => {
  const i = el('input', { type: 'color', id: 'ca-teinte-' + k, oninput: e => { c.couleurs = { ...c.couleurs, [k]: e.currentTarget.value }; change(); } }); i.value = c.couleurs[k];
  return el('label', { for: i.id }, i, el('span', { texte: t('cb_' + k) }));
}), el('p', { class: 'mka-aide', texte: t('cb_lisible') }));

/** Soirées montrées : toutes par défaut, sinon celles cochées. */
export function blocSoirees({ c, soirees, change }) {
  const ids = soirees.map(s => s.id), choisies = () => (c.seulement ? c.seulement.filter(x => ids.includes(x)) : ids);
  return el('div', { class: 'an-lesquelles', role: 'group', 'aria-label': t('cb_lesquelles') }, ...soirees.map((s, n) => {
    const i = el('input', { type: 'checkbox', id: 'ca-soiree-' + n, onchange: e => { const l = new Set(choisies()); l[e.currentTarget.checked ? 'add' : 'delete'](s.id); c.seulement = l.size === ids.length ? null : ids.filter(x => l.has(x)); change(); } });
    i.checked = choisies().includes(s.id);
    return el('label', { class: 'an-coche', for: i.id }, i, el('span', { texte: [s.nom, s.date].filter(Boolean).join(', ') }));
  }));
}

/** Photos du bas : ajouter, retirer. */
export function blocPhotosBas({ c, max, change, redessiner }) {
  const l = c.photos || [];
  return el('div', {}, el('p', { class: 'mka-aide', texte: t('cb_bas_aide', { n: max }) }),
    l.length ? el('div', { class: 'an-photos' }, ...l.map((src, i) => el('div', { class: 'an-bas' }, presse({ class: 'an-retrait', 'data-ca-bas': i, 'aria-label': t('cb_retirer', { n: i + 1 }) }, () => { c.photos = l.filter((_, j) => j !== i); redessiner('[data-ca-bas-ajout]'); change(); }, vue(src), el('i', { 'aria-hidden': 'true', texte: '×' })),
      presse({ class: 'an-mot', 'data-ca-bas-cadrer': i, 'aria-label': t('cb_cadrer_n', { n: i + 1 }) }, async () => { const u = await cadrerPhoto(src); if (u) { c.photos = l.map((x, j) => (j === i ? u : x)); redessiner(`[data-ca-bas-cadrer="${i}"]`); change(); } }, t('cb_cadrer'))))) : null,
    bouton(t('cb_ajouter'), async () => { const u = await photoDeMedias(() => document.querySelector('[data-ca-bas-ajout]')); if (u && !l.includes(u)) { c.photos = [...l, u]; redessiner('[data-ca-bas-ajout]'); change(); } }, { 'data-ca-bas-ajout': true, disabled: l.length >= max }));
}

/** Ordre des blocs : deux flèches par ligne. */
export function blocOrdre({ c, blocs, change, redessiner }) {
  const l = c.ordre?.length ? c.ordre : blocs;
  const bouger = (i, d) => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; c.ordre = n; const k = n[i + d], bout = i + d + d < 0 || i + d + d >= n.length; redessiner(`[data-ca-bouge="${k}"][data-sens="${bout ? -d : d}"]`); change(); };
  const fleche = (k, i, d) => presse({ class: 'an-fleche', 'data-ca-bouge': k, 'data-sens': d, 'aria-label': t(d < 0 ? 'cb_monter' : 'cb_descendre', { n: t('cb_b_' + k) }), disabled: i + d < 0 || i + d >= l.length }, () => bouger(i, d), d < 0 ? '↑' : '↓');
  return el('div', {}, el('ol', { class: 'an-ordre', 'data-ca-ordre': l.join(' ') }, ...l.map((k, i) => el('li', {}, el('span', { texte: t('cb_b_' + k) }), fleche(k, i, -1), fleche(k, i, 1)))),
    c.ordre?.length && c.ordre.join() !== blocs.join() ? bouton(t('cb_origine'), () => { c.ordre = null; redessiner(`[data-ca-bouge="${blocs[0]}"][data-sens="1"]`); change(); }, { 'data-ca-origine': true }) : null);
}

/* ---- envoi programmé ---- */
export const jourParis = iso => new Date(iso).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/** programmer(quand) et annuler(id) rendent la nouvelle liste ; peut() : même règle que l'envoi immédiat. */
export function blocProgrammer({ prevues, ici, nomListe, peut, programmer, annuler, codeErreur, annoncer }) {
  const quand = el('input', { type: 'datetime-local', id: 'ca-quand', min: ici, 'aria-describedby': 'ca-quand-aide ca-quand-err', oninput: () => { err.textContent = ''; peindre(); } }), err = el('p', { class: 'mka-err', id: 'ca-quand-err', role: 'alert' }), liste = el('div', { 'data-ca-prevues': true });
  const bt = bouton(t('cb_prog_bt'), async () => {
    bt.disabled = true; bt.setAttribute('aria-busy', 'true'); err.textContent = '';
    try { const l = await programmer(quand.value), p = l.at(-1); dessiner(l); annoncer?.(t('cb_prog_fait', { d: jourParis((l.find(x => x.neuf) || p).quand) }), { ton: 'ok' }); quand.value = ''; }
    catch (e) { err.textContent = codeErreur(e); } finally { bt.removeAttribute('aria-busy'); peindre(); }
  }, { 'data-ca-programmer': true });
  function peindre() { bt.disabled = !quand.value || !peut(); }
  function dessiner(l) {
    remplir(liste, l.length ? el('h3', { texte: t('cb_prog_liste') }) : null, ...l.map(p => {
      const cle = 'cb_prog_r_' + p.raison, raison = t(cle) === cle ? t('cb_prog_r_autre') : t(cle);
      const b = bouton(t('cb_prog_annuler'), async () => { if (!window.confirm(t('cb_prog_conf', { s: p.sujet }))) return; b.disabled = true; try { dessiner(await annuler(p.id)); annoncer?.(t('cb_prog_annulee'), { ton: 'ok' }); quand.focus({ preventScroll: true }); } catch (e) { b.disabled = false; err.textContent = codeErreur(e); } }, { 'data-ca-annuler': p.id, 'aria-label': t('cb_prog_annuler_l', { s: p.sujet }) });
      return el('div', { class: 'an-prevue', 'data-ca-prevue': p.statut }, el('div', {}, el('p', { class: 'an-sujet', texte: p.sujet }), el('p', { class: 'vz-s', texte: t('cb_prog_ligne', { d: jourParis(p.quand), l: nomListe(p.liste) }) }),
        p.statut === 'ratee' ? el('p', { class: 'mka-err', texte: t('cb_prog_ratee', { r: raison }) }) : p.envoyes ? el('p', { class: 'vz-s', texte: t('cb_prog_cours', { n: p.envoyes }) }) : null), b);
    }));
  }
  dessiner(prevues); peindre();
  return { peindre, noeud: el('section', { class: 'an-prog' }, el('h3', { texte: t('cb_prog_titre') }), el('div', { class: 'mka-champ' }, el('label', { for: 'ca-quand', texte: t('cb_prog_quand') }), el('p', { class: 'mka-aide', id: 'ca-quand-aide', texte: t('cb_prog_aide') }), quand, err), bt, liste) };
}
