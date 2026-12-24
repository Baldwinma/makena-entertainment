// Écran « Médias » : tout ce qui a été envoyé, puis les photos du site, en mur bord à bord. Un toucher ouvre la photo en grand.
// Les fichiers choisis prennent tout de suite leur place sur le mur, avec leur barre d'envoi. La suppression est refusée par le serveur tant qu'une page utilise le média.
import { el, remplir, squelette } from './dom.js';
import { t, etendre } from './i18n.js';
import { tete, onglets, echanger } from './mouvement.js';
import { fermerPanneau } from './ventes-panneau.js';
import { trace, TRACES } from './lignes-ecran.js';
import { charger, envoyerFichier, nomDuFichier, refusFichier, supprimerImage } from './images.js';
import { vignette, glisser, estVideo } from './images-mur.js';
import { chargerUsages, usageDe, lieuxDe, nomPage } from './images-usages.js';
import { choixMultiple } from './images-choix.js';
import { panneauPhoto, panneauAjout, panneauFiltre, TYPES_MEDIA } from './images-panneau.js';

etendre({
  me_envoyes: ['Envoyés, {n}', 'Uploaded, {n}'], me_site: ['Photos du site, {n}', 'Site photos, {n}'], me_oter: ['Retirer le filtre {n}', 'Remove filter {n}'], me_filtre_n: ['Filtrer, {n} actif(s)', 'Filter, {n} active'],
  me_aucun: ['Aucun média envoyé pour l’instant.', 'No uploaded media yet.'], me_rien: ['Aucun média ne correspond.', 'No media matches.'],
  me_type: ['format refusé', 'format refused'], me_lourd: ['trop lourd', 'too large'], me_longue: ['plus de 90 s', 'over 90 s'], me_conversion: ['illisible', 'unreadable'], me_espace: ['espace d’envoi absent', 'upload space missing'], me_base: ['réseau ou base indisponible', 'network or database unavailable'],
});
const RAISONS = ['type', 'lourd', 'longue', 'conversion', 'espace'];

export function afficherImages(main, { annoncer }) {
  let groupe = 'envois', raison = '', pret = false, suite = Promise.resolve();
  const filtre = { q: '', type: '' }, listes = { envois: [], site: [] }, vignettes = new Map(); /* media.cle → vignette */
  const note = el('p', { class: 'me-note', role: 'status', 'data-images-note': true }), actifs = el('div', { class: 'vz-actifs me-actifs' }), badge = el('b', { hidden: true });
  const mur = el('div', { class: 'mur' }), vide = el('div', { class: 'me-vide', hidden: true }), sous = el('p', { class: 'vz-note', texte: t('im_site_note') });
  const zone = el('div', { id: 'me-zone', 'data-groupe': 'envois', 'aria-busy': 'true' }, squelette(t('chargement'), 'grille'));
  const rond = (nom, trait, attrs, faire, ...x) => el('button', { type: 'button', class: 'vz-rond', 'aria-label': nom, title: nom, onclick: faire, ...attrs }, trace(trait), ...x);
  const ajouter = () => { annoncer?.(''); panneauAjout({ raison, envoyer }); };
  const filtrer = rond(t('ip_filtrer'), TRACES.filtre, { 'data-images-filtrer': true }, () => panneauFiltre({ filtre, nombre: vus().length, changer }), badge);
  const barre = onglets({ liste: [{ cle: 'envois', nom: t('me_envoyes', { n: '…' }) }, { cle: 'site', nom: t('me_site', { n: '…' }) }], actif: groupe, titre: t('images'), panneau: 'me-zone', attr: 'data-images-onglet', surChoix: aller });
  const choix = choixMultiple({ vus: () => (groupe === 'envois' ? vus() : []), marquer: (m, v) => vignettes.get(m.cle)?.marquer(v),
    retirer(l) { if (!l.length) return; listes.envois = listes.envois.filter(m => !l.includes(m)); l.forEach(m => vignettes.delete(m.cle)); peindre(); },
    dire(texte, mal = false) { note.textContent = texte; note.classList.toggle('me-note--mal', mal); if (texte) note.scrollIntoView({ block: 'center' }); } });
  main.className = 'mka-main';
  const ecran = el('div', { class: 'vz me', 'data-images-ecran': true }, tete(t('images'), choix.bouton, rond(t('im_ajouter'), TRACES.ajout, { 'data-images-ajouter': true }, ajouter), filtrer), barre, actifs, note, zone, choix.barre);
  remplir(main, ecran);

  const vus = () => { const q = filtre.q.trim().toLowerCase(); return listes[groupe].filter(m => (!q || m.nom.toLowerCase().includes(q)) && (!filtre.type || (filtre.type === 'video') === estVideo(m))); };
  const ouvrir = m => { if (m.envoi) return; if (choix.actif()) return choix.cocher(m); annoncer?.(''); panneauPhoto(m, { annoncer, usage: usageDe(m), lieux: lieuxDe(m), nomPage, supprimer: groupe === 'envois' ? supprimer : null }); };
  function aller(g, sens) { groupe = g; if (!raison && !listes.envois.some(m => m.envoi)) note.textContent = ''; /* le bilan d'un envoi fini ne suit pas d'un onglet à l'autre */
    choix.montrer(g === 'envois' && listes.envois.length > 0);
    if (pret) { zone.dataset.groupe = g; mur.replaceChildren(); peindre(); echanger(zone, sens, ...contenu()); } }
  const contenu = () => [mur, vide, groupe === 'site' ? sous : null];
  function changer(cle, v) { filtre[cle] = v; peindre(); return vus().length; }

  function peindre() {
    const l = vus();
    glisser(mur, () => {
      const garde = new Set(l.map(m => { if (!vignettes.has(m.cle)) { const v = vignette(m, ouvrir); v.utiliser(usageDe(m)); vignettes.set(m.cle, v); } return vignettes.get(m.cle).element; }));
      for (const x of [...mur.children]) if (!garde.has(x)) x.remove();
      [...garde].forEach((x, i) => { if (mur.children[i] !== x) mur.insertBefore(x, mur.children[i] || null); });
    });
    for (const [g, k] of [['envois', 'me_envoyes'], ['site', 'me_site']]) barre.renommer(g, t(k, { n: listes[g].length }));
    vide.hidden = !!l.length;
    if (!l.length) remplir(vide, el('p', { texte: t(listes[groupe].length ? 'me_rien' : 'me_aucun') }), listes[groupe].length || groupe === 'site' ? null : el('button', { type: 'button', class: 'vz-bt vz-bt--plein', onclick: ajouter, texte: t('im_ajouter') }));
    const q = filtre.q.trim(), n = (q ? 1 : 0) + (filtre.type ? 1 : 0), pilule = (cle, nom) => el('button', { type: 'button', 'data-images-oter': cle, 'aria-label': t('me_oter', { n: nom }), onclick: () => { changer(cle, ''); filtrer.focus(); } }, nom, el('span', { 'aria-hidden': 'true', texte: '×' }));
    badge.hidden = !n; badge.textContent = n || ''; filtrer.setAttribute('aria-label', n ? t('me_filtre_n', { n }) : t('ip_filtrer'));
    choix.montrer(groupe === 'envois' && listes.envois.length > 0); choix.suivre();
    remplir(actifs, q ? pilule('q', q) : null, filtre.type ? pilule('type', t(TYPES_MEDIA.find(([v]) => v === filtre.type)[1])) : null);
  }

  async function supprimer(m) {
    const r = await supprimerImage(m.nom).catch(() => ({ erreur: 'base' }));
    if (r.erreur === 'session') { fermerPanneau(); window.dispatchEvent(new Event('ad:session-expiree')); return r; }
    if (r.erreur) return r;
    fermerPanneau(); listes.envois = listes.envois.filter(x => x !== m); vignettes.delete(m.cle); peindre();
    annoncer?.(t('im_suppr_ok', { n: m.nom }), { ton: 'ok' });
    return r;
  }

  /** Les fichiers acceptés prennent leur place tout de suite, puis partent l'un après l'autre. */
  function envoyer(fichiers) {
    choix.finir();
    const echecs = [], neufs = [];
    for (const f of fichiers) {
      const video = f.type.startsWith('video/'), refus = refusFichier(f, video);
      if (refus) { echecs.push(`${f.name} (${t('me_' + refus)})`); continue; }
      const apercu = URL.createObjectURL(f);
      neufs.push({ f, m: { cle: apercu, apercu, url: '', nom: nomDuFichier(f) || f.name, video, envoi: true, date: new Date().toISOString() } });
    }
    filtre.q = ''; filtre.type = ''; listes.envois = [...neufs.map(x => x.m), ...listes.envois]; note.textContent = '';
    if (groupe !== 'envois') { barre.choisir('envois'); aller('envois', -1); } else peindre();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    suite = suite.then(() => partir(neufs, echecs));
  }
  async function partir(neufs, echecs) {
    let ok = 0;
    const retirer = m => { listes.envois = listes.envois.filter(x => x !== m); vignettes.delete(m.cle); peindre(); URL.revokeObjectURL(m.apercu); };
    for (const [i, { f, m }] of neufs.entries()) {
      const v = vignettes.get(m.cle), n = neufs.length;
      note.textContent = t('img_progres', { i: i + 1, n }); v?.avancer(null);
      try {
        m.url = (await envoyerFichier(f, '', { progres: m.video ? p => { v?.avancer(p); note.textContent = t('im_video_progres', { i: i + 1, n, p: Math.round(p * 100) }); } : undefined })).url;
        m.nom = decodeURIComponent(m.url.split('/').pop()); m.envoi = false; ok++; v?.fini(m);
      } catch (e) {
        if (e.message === 'session') { neufs.slice(i).forEach(x => retirer(x.m)); window.dispatchEvent(new Event('ad:session-expiree')); return; }
        echecs.push(`${f.name} (${t('me_' + (RAISONS.includes(e.message) ? e.message : 'base'))})`); retirer(m);
      }
    }
    note.textContent = [ok ? t('im_envoyees_ok', { n: ok }) : '', echecs.length ? t('im_echecs', { l: echecs.join(', ') }) : ''].filter(Boolean).join(' ');
    note.classList.toggle('me-note--mal', !!echecs.length);
  }

  charger().then(({ site, envois }) => {
    if (!ecran.isConnected) return;
    raison = envois.erreur ? t('img_base') : !envois.espace ? t('img_espace') : '';
    if (raison) { note.textContent = raison; note.classList.add('me-note--mal'); }
    listes.envois = [...listes.envois, ...(envois.images || []).map(i => ({ ...i, cle: i.url }))];
    listes.site = site.map(u => ({ cle: u, url: u, nom: u.replace(/^images\//, '') }));
    pret = true; zone.dataset.groupe = groupe; zone.removeAttribute('aria-busy');
    peindre(); echanger(zone, 0, ...contenu());
    /* après l'affichage du mur : l'étiquette « Utilisée » ne le retarde jamais */
    chargerUsages().then(() => { for (const m of [...listes.envois, ...listes.site]) vignettes.get(m.cle)?.utiliser(usageDe(m)); });
  });
}
