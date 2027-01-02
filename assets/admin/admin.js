// Admin du site : connexion, menu, écran demandé par l'adresse (un module par écran), aperçu plein écran du brouillon.
import { demarrerCloche, marquerLue, oublierCloche, relever } from './cloche.js';
import { remplir, bloquerFond, squelette } from './dom.js';
import { feuille } from './mouvement.js';
import { animerVolets } from './ouverture.js';
import { creerMemoire, enMemoire, LECTURES, lecturesDe } from './memoire.js';
import { icone } from './nav.js';
import { creerSession, memeConnexion } from './session.js';
import { t, langue, changerLangue } from './i18n.js';
import { demarrerInstallation, blocInstaller } from './installer.js';

const JETON = 'makena_admin_token';
const $ = s => document.querySelector(s);
const main = $('#mka-main');
const etat = $('[data-ad-etat]');
let sale = false; // modifications non enregistrées
animerVolets();
let formCourant = null; // { id, valeurs } : page en cours d'édition, pour garder la saisie si la session expire
const REPRISE = 'mk-admin-reprise:';
/** Garde la saisie en cours dans ce navigateur : proposée à la réouverture de la page. */
function garderSaisie() {
  if (sale && formCourant) { try { localStorage.setItem(REPRISE + formCourant.id, JSON.stringify(formCourant.valeurs())); } catch { /* stockage plein ou bloqué */ } }
}
/** Écrans hors pages (réglages, billets) : suivre la saisie et proposer la copie gardée. */
const reprises = {
  suivre: (cle, valeurs) => { formCourant = { id: cle, valeurs }; },
  lire: cle => { try { return JSON.parse(localStorage.getItem(REPRISE + cle) || 'null'); } catch { return null; } },
  oublier: cle => { try { localStorage.removeItem(REPRISE + cle); } catch { /* rien */ } },
};
/** Un écran a reçu un refus : la session est vérifiée ; si elle est bonne, l'échec est dit (jamais un clic sans réponse). */
async function sessionExpiree() { if (await verifierSession() === 'valable') annoncer(t('err_reseau'), { ton: 'erreur' }); }
/** Vérifie la session auprès du serveur avant de la fermer. Rend 'valable', 'refusee' ou 'inconnue'. */
async function verifierSession() {
  if ($('#mka-login')) return 'refusee';
  const e = await session.etat();
  if (e === 'refusee' && !$('#mka-login')) fermerSession();
  else if (e === 'inconnue') signaler({ statut: 503 });
  return e;
}
/** Session refusée : la saisie non enregistrée est gardée dans ce navigateur, puis proposée à la réouverture de la page. */
function fermerSession() {
  garderSaisie();
  const ouvert = document.querySelector('dialog[open],#mka-creer:not([hidden])'), { nom } = moi();
  try { localStorage.removeItem(JETON); } catch { /* rien */ }
  if (ouvert) return connexionPardessus(nom);
  sale = false; oublierCloche(); afficherConnexion();
}
window.addEventListener('ad:session-expiree', () => sessionExpiree());
/** Quitter l'écran courant sans enregistrer : demande confirmation s'il reste des modifications. */
const peutQuitter = () => !sale || window.confirm(t('quitter'));
let filtre = { q: '', statut: 'tout', choisie: null };

const jeton = () => { try { return localStorage.getItem(JETON); } catch { return null; } };
const session = creerSession({ jeton, garder: j => { try { localStorage.setItem(JETON, j); } catch { /* stockage bloqué : l'ancienne session sert encore */ } } });
/** Identité lue dans le jeton (le serveur vérifie chaque droit ; ceci ne sert qu'à montrer les bons écrans). */
function moi() {
  try { const p = JSON.parse(atob(jeton().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return { nom: p.username, role: p.role || 'proprietaire' }; } catch { return { nom: '', role: '' }; }
}
const PEUT = { proprietaire: ['pages', 'images', 'billets', 'scan', 'ventes', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes'], editeur: ['pages', 'images'], accueil: ['scan'] };
const ACCUEIL = { proprietaire: '#/', editeur: '#/', accueil: '#/scan' };
const peut = ecran => (PEUT[moi().role] || []).includes(ecran);
function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}

/** Message d'état (zone annoncée aux lecteurs d'écran) ; `action` ajoute un bouton. */
/** `garder` : le message survit au changement d'écran qui le suit. */
function annoncer(texte, { ton = 'info', action, garder = false } = {}) {
  if (!texte && etat.dataset.garder) { delete etat.dataset.garder; return; }
  if (garder) etat.dataset.garder = 'oui'; else delete etat.dataset.garder;
  etat.className = 'mka-etat mka-etat--' + ton;
  remplir(etat, ...(texte ? [el('span', { texte }), action ? el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: action.texte, onclick: action.faire }) : null] : []));
}

class Erreur extends Error { constructor(statut, corps) { super(corps?.erreur || String(statut)); this.statut = statut; this.corps = corps; } }

/* ───────── Appels au serveur ───────── */
/** Un appel à une fonction Netlify. Erreur : statut + corps. */
async function appeler(cle, { methode = 'GET', corps, dejaRefait = false } = {}) {
  const envoye = jeton();
  let r;
  try {
    r = await fetch('/.netlify/functions/' + cle, { method: methode, headers: { Authorization: `Bearer ${envoye}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  } catch { throw new Erreur(0, { erreur: 'reseau' }); }
  const d = await r.json().catch(() => ({}));
  /* refus d'une ancienne session, ou connexion déjà affichée : ne pas effacer ce qui se tape */
  if (r.status === 401) {
    /* session prolongée entre-temps (même connexion) : la demande repart avec la nouvelle */
    const e = envoye === jeton() ? await verifierSession() : memeConnexion(envoye, jeton()) ? 'valable' : 'refusee';
    /* refus isolé, session bonne : rien n'a été fait côté serveur, la demande repart une fois */
    if (e === 'valable' && !dejaRefait) return appeler(cle, { methode, corps, dejaRefait: true });
    throw new Erreur({ valable: 403, inconnue: 503 }[e] || 401, d);
  }
  if (!r.ok) throw new Erreur(r.status, d);
  return d;
}
/* Mémoire courte : un écran déjà vu s'affiche tout de suite, relu derrière. Un envoi l'efface avant et après. */
const memoire = creerMemoire({ lire: cle => appeler(cle), surNouveau: cle => { if (cle === 'admin-events') return scanOuvert?.relireScan(); /* sur place : la caméra reste allumée */ clearTimeout(rafraichir.fin); rafraichir.fin = setTimeout(rafraichir, 60, gardien()); },
  /* jamais d'anciens chiffres sans le dire */
  surEchec: () => { if (jeton()) annoncer(t('ad_ancien'), { ton: 'erreur', action: { texte: t('ad_actualiser'), faire: () => { if (peutQuitter()) { sale = false; memoire.vider(); route(); } } } }); } });
let lireEcran = memoire.ouvrir(), lecturesEcran = new Set(); /* ce que l'écran affiché a lu : relu par « Actualiser » */
async function demander(cle, o = {}) {
  const actif = gardien(), envoi = !!o.corps || (o.methode && o.methode !== 'GET');
  if (envoi) memoire.vider(); else if (enMemoire(cle)) lecturesEcran.add(cle);
  try { const r = await (!envoi && !o.frais && enMemoire(cle) ? lireEcran(cle) : appeler(cle, o)); return actif() ? r : JAMAIS(); } catch (e) { if (!actif()) return JAMAIS(); throw e; } finally { if (envoi) memoire.vider(); }
}
const api = (query, corps) => demander('admin-site' + (query || ''), corps ? { methode: 'POST', corps: { langue: 'en', ...corps } } : {});
/** Appel d'une fonction de gestion (contrat inchangé). Erreur : statut + corps ({ error } ou { status, message }). */
const fonction = (nom, { query = '', ...o } = {}) => demander(nom + query, o);
/** Le serveur a du nouveau : l'écran se redessine sur place, ou le propose si quelqu'un est en train de s'en servir. */
let touche = false;
for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, () => { touche = true; }, true);
function rafraichir(actif) {
  if (!actif()) return;
  const refaire = () => { const y = window.scrollY; sale = false; route({ surPlace: true }); requestAnimationFrame(() => window.scrollTo(0, y)); };
  if (sale || touche || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) annoncer(t('ad_nouveau'), { action: { texte: t('ad_actualiser'), faire: () => { if (peutQuitter()) refaire(); } } });
  else refaire();
}

/* Bouton « Actualiser » : l'écran reste affiché pendant la relecture, puis se redessine au même endroit (onglets compris). */
const ongletsOuverts = () => [...main.querySelectorAll('[role=tab][aria-selected=true]')].map(b => { const a = [...b.attributes].find(x => x.name.startsWith('data-')); return a && `[${a.name}="${CSS.escape(a.value)}"]`; }).filter(Boolean);
async function rouvrirOnglets(liste, actif) {
  const fin = Date.now() + 4000;
  for (const sel of liste) {
    let b;
    while (actif() && !(b = main.querySelector(sel)) && Date.now() < fin) await new Promise(r => setTimeout(r, 50));
    if (!actif()) return;
    if (b && b.getAttribute('aria-selected') !== 'true') b.click();
  }
}
async function actualiser() {
  const bt = $('[data-ad-actualiser]');
  if (!bt || bt.getAttribute('aria-busy') || !jeton() || !peutQuitter()) return;
  const actif = gardien(), onglets = ongletsOuverts(), auClavier = document.activeElement === bt;
  const saisie = sale; sale = false; bt.setAttribute('aria-busy', 'true'); annoncer('');
  try { await memoire.relire([...lecturesEcran]); } catch (e) { sale = sale || saisie; /* rien n'a bougé : la saisie reste protégée */ if (actif()) signaler(e, actualiser); return; } finally { bt.removeAttribute('aria-busy'); }
  if (!actif() || !peutQuitter()) return; /* écran quitté, ou saisie commencée pendant la relecture */
  sale = false;
  const ouvert = route({ surPlace: true, relu: true }), toujours = gardien();
  await ouvert; await rouvrirOnglets(onglets, toujours);
  if (!toujours() || etat.textContent) return; /* l'écran a déjà quelque chose à dire */
  if (auClavier) $('[data-ad-actualiser]')?.focus({ preventScroll: true });
  const dit = t('ad_a_jour', { h: new Date().toLocaleTimeString(langue === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit' }) });
  annoncer(dit, { ton: 'ok' }); setTimeout(() => { if (etat.textContent === dit) annoncer(''); }, 3000);
}
window.addEventListener('ad:actualiser', actualiser);

function heure(iso) {
  if (!iso) return t('heure_inconnue');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? (iso || '') : d.toLocaleString(langue === 'en' ? 'en-US' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Erreur courante → message clair. */
function signaler(e, recharger) {
  if (e.statut === 401) return;
  if (e.statut === 409) return annoncer(t('err_conflit', { p: e.corps.par || t('quelquun'), h: heure(e.corps.maj) }), { ton: 'erreur', action: { texte: t('recharger'), faire: () => { garderSaisie(); sale = false; recharger(); } } });
  if (e.statut === 503) return annoncer(t('err_base'), { ton: 'erreur', action: recharger ? { texte: t('recharger'), faire: recharger } : null });
  if (e.statut === 403) return annoncer(t('pas_acces'), { ton: 'erreur' });
  if (e.statut === 404) return annoncer(t('err_inconnue'), { ton: 'erreur' });
  if (e.statut === 400 && e.corps?.erreurs) return annoncer(t('err_champs'), { ton: 'erreur' });
  annoncer(t('err_reseau'), { ton: 'erreur', action: recharger ? { texte: t('recharger'), faire: recharger } : null });
}

/* ───────── Coque ───────── */
function boutonsLangue() {
  return el('div', { class: 'mka-langue', role: 'group', 'aria-label': t('langue') }, ...['fr', 'en'].map(l => el('button', {
    type: 'button', class: 'mka-langue-bt', 'data-ad-langue': l, 'aria-pressed': String(langue === l), texte: l.toUpperCase(),
    onclick: () => { if (langue !== l && peutQuitter()) { sale = false; changerLangue(l); route(); } },
  })));
}
/* Thème de l'admin : sombre (noir, par défaut) ou clair, gardé sur l'appareil (appliqué avant l'affichage par theme.js). */
const THEME = 'mk-admin-theme';
const themeCourant = () => document.documentElement.dataset.adTheme === 'clair' ? 'clair' : 'sombre';
function changerTheme(th) {
  const h = document.documentElement; h.classList.add('mka-theme-change'); clearTimeout(changerTheme.fin); changerTheme.fin = setTimeout(() => h.classList.remove('mka-theme-change'), 400);
  if (th === 'clair') document.documentElement.dataset.adTheme = 'clair'; else delete document.documentElement.dataset.adTheme;
  try { localStorage.setItem(THEME, th); } catch { /* rien */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th === 'clair' ? '#FFFFFF' : '#000000');
  document.querySelector('meta[name=color-scheme]')?.setAttribute('content', th === 'clair' ? 'light' : 'dark');
  for (const b of document.querySelectorAll('[data-ad-theme-bt]')) b.setAttribute('aria-pressed', String(b.dataset.adThemeBt === th));
}
function boutonsTheme() {
  return el('div', { class: 'mka-langue mka-theme', role: 'group', 'aria-label': t('theme') }, ...['sombre', 'clair'].map(th => el('button', {
    type: 'button', class: 'mka-langue-bt', 'data-ad-theme-bt': th, 'aria-pressed': String(themeCourant() === th), 'aria-label': t('theme_' + th), title: t('theme_' + th),
    onclick: () => changerTheme(th),
  }, icone(th === 'clair' ? 'soleil' : 'lune'))));
}
const boutonsVue = () => el('div', { class: 'mka-vue' }, boutonsLangue(), boutonsTheme());
/* ───────── Coque : tiroir à gauche (ordinateur, se replie en rail) ; onglets en bas + « Plus » (mobile) ───────── */
const ECRANS = ['pages', 'billets', 'ventes', 'scan', 'images', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes'];
const LIEN = { pages: '#/', images: '#/images', billets: '#/billets', ventes: '#/ventes', scan: '#/scan', ambassadeurs: '#/ambassadeurs', codes: '#/codes', avis: '#/avis', reglages: '#/reglages', comptes: '#/comptes' };
/** Nom court des onglets du bas (téléphone) quand le nom complet ne tient pas sur une ligne. */
const COURT = { billets: 'bi_nav_court' };
const NOM = { pages: 'pages', images: 'images', billets: 'bi_nav', ventes: 'ventes', scan: 'scan', ambassadeurs: 'ambassadeurs', codes: 'codes_nav', avis: 'av_nav', reglages: 'reglages', comptes: 'comptes' };
const RAIL = 'mk-admin-rail';
const enRail = () => { try { return localStorage.getItem(RAIL) === '1'; } catch { return false; } };
function deconnecter() { if (!peutQuitter()) return; const j = jeton(); import('./push.js').then(m => m.oublierTelephone(j)).catch(() => { /* téléphone jamais abonné, ou hors ligne */ }); try { localStorage.removeItem(JETON); } catch { /* rien */ } sale = false; oublierCloche(); fermerFeuille(); afficherConnexion(); }
function lienEcran(k, i) {
  return el('a', { href: LIEN[k], 'data-ad-ecran': k, class: i >= 4 ? 'mka-nav-sup' : null, title: t(NOM[k]), 'aria-current': ecranCourant() === k ? 'page' : null }, icone(k), el('span', { class: 'mka-nav-t' }, ...(COURT[k] ? [el('span', { class: 'mka-nav-long', texte: t(NOM[k]) }), el('span', { class: 'mka-nav-court', texte: t(COURT[k]) })] : [t(NOM[k])])));
}
/* Bulle de l'onglet actif : un seul élément, qui glisse de l'ancien onglet au nouveau (le menu est reconstruit à chaque écran). */
let ongletAvant = null, veilleNav = null;
const petitEcran = () => matchMedia('(max-width:767.98px)').matches;
const placerCurseur = (c, pos) => { c.style.setProperty('--cx', pos.x + 'px'); c.style.setProperty('--cy', pos.y + 'px'); c.style.setProperty('--ch', pos.h + 'px'); };
function poserCurseur(nav, c) {
  const actif = [...nav.querySelectorAll('a[aria-current="page"], .mka-nav-plus.mka-on')].find(e => e.offsetWidth > 0);
  c.classList.toggle('mka-nav-curseur--vide', !actif);
  if (!actif) return null;
  const tel = petitEcran();
  /* téléphone : bulle centrée sur l'onglet (glisse en largeur) ; ordinateur : bulle sur toute la ligne (glisse en hauteur) */
  const pos = tel ? { x: actif.offsetLeft + (actif.offsetWidth - c.offsetWidth) / 2, y: 0, h: c.offsetHeight, tel } : { x: 0, y: actif.offsetTop, h: actif.offsetHeight, tel };
  placerCurseur(c, pos);
  return pos;
}
/** Où la bulle se trouve à l'écran en ce moment (même en pleine glissade), pour repartir de là. */
function curseurVisible(tete) {
  const v = tete.querySelector('.mka-nav-curseur');
  if (!v || v.classList.contains('mka-nav-curseur--vide')) return null;
  const m = new DOMMatrixReadOnly(getComputedStyle(v).transform);
  return { x: m.m41, y: m.m42, h: v.offsetHeight, tel: petitEcran() };
}
function animerOnglets(nav, depart) {
  const c = el('span', { class: 'mka-nav-curseur mka-nav-curseur--fixe', 'aria-hidden': 'true' });
  nav.prepend(c);
  const cle = ecranCourant();
  if (depart && depart.tel === petitEcran()) placerCurseur(c, depart); else poserCurseur(nav, c);
  void c.offsetWidth; /* la position de départ est prise en compte avant de lancer la glissade */
  c.classList.remove('mka-nav-curseur--fixe');
  poserCurseur(nav, c);
  if (ongletAvant !== null && ongletAvant !== cle) [...nav.querySelectorAll('a[aria-current="page"], .mka-nav-plus.mka-on')].forEach(a => a.classList.add('mka-nav-arrive'));
  ongletAvant = cle;
  veilleNav?.disconnect();
  if (typeof ResizeObserver === 'function') {
    /* largeur de l'écran ou tiroir replié : la bulle se recale sans glisser */
    let premier = true;
    veilleNav = new ResizeObserver(() => { if (premier) { premier = false; return; } c.classList.add('mka-nav-curseur--fixe'); poserCurseur(nav, c); void c.offsetWidth; c.classList.remove('mka-nav-curseur--fixe'); });
    veilleNav.observe(nav);
  }
}
/* Arrivée d'un écran : son contenu monte en fondu (classe retirée ensuite : les mises à jour de l'écran ne rejouent pas l'animation). */
function arriver() {
  /* attribut et non classe : les écrans remplacent main.className */
  const fond = location.hash.split('/').filter(Boolean).length, sens = arriver.fond == null || fond === arriver.fond ? '' : fond > arriver.fond ? 'avant' : 'arriere';
  arriver.fond = fond; /* plus profond (une page) : arrive de la droite ; retour à la liste : de la gauche */
  main.removeAttribute('data-ad-arrive'); void main.offsetWidth; main.setAttribute('data-ad-arrive', sens);
  clearTimeout(arriver.fin); arriver.fin = setTimeout(() => main.removeAttribute('data-ad-arrive'), 1500);
}
function coque() {
  document.documentElement.lang = langue;
  $('.mka-saut').textContent = t('saut');
  document.body.classList.add('mka-avec-nav');
  document.body.classList.toggle('mka-rail', enRail());
  const tete = $('.mka-tete');
  const depart = tete.hidden ? null : curseurVisible(tete);
  tete.hidden = false;
  const ecrans = ECRANS.filter(peut);
  const courantSup = ecranCourant() === 'securite' || ecrans.indexOf(ecranCourant()) >= 4;
  const replier = el('button', { type: 'button', class: 'mka-replier', 'data-ad-replier': true, 'aria-expanded': String(!enRail()), 'aria-label': t('nav_replier'), title: t('nav_replier'), onclick: () => {
    const r = !document.body.classList.contains('mka-rail');
    document.body.classList.toggle('mka-rail', r); replier.setAttribute('aria-expanded', String(!r));
    try { localStorage.setItem(RAIL, r ? '1' : '0'); } catch { /* rien */ }
  } }, icone('replier'));
  remplir(tete,
    el('div', { class: 'mka-marque' }, el('a', { class: 'mka-logo', href: ACCUEIL[moi().role] || '#/', 'aria-label': 'Makena ' + t('admin') }, el('img', { class: 'mka-logo-m', src: '/assets/socle/logo-120.webp', srcset: '/assets/socle/logo-120.webp 120w, /assets/socle/logo.webp 240w', sizes: '40px', width: 40, height: 36, alt: '' }), el('span', { class: 'mka-logo-t' }, el('span', { texte: 'Makena' }), el('span', { class: 'mka-logo-s', texte: t('admin') }))), replier),
    el('nav', { class: 'mka-nav', 'aria-label': t('admin') }, ...ecrans.map(lienEcran),
      el('button', { type: 'button', class: 'mka-nav-plus' + (courantSup ? ' mka-on' : ''), 'data-ad-plus': true, 'aria-haspopup': 'dialog', onclick: ouvrirFeuille }, icone('plus'), el('span', { class: 'mka-nav-t', texte: t('nav_plus') }))),
    el('div', { class: 'mka-tete-pied' }, boutonsVue(),
      el('a', { class: 'mka-bt mka-bt--discret mka-sortir', href: '#/securite', 'data-ad-securite': true, title: t('securite'), 'aria-current': location.hash.startsWith('#/securite') ? 'page' : null }, icone('cadenas'), el('span', { class: 'mka-nav-t', texte: t('securite') })),
      el('button', { type: 'button', class: 'mka-bt mka-bt--discret mka-sortir', 'data-ad-sortir': true, title: t('deconnexion'), onclick: deconnecter }, icone('sortir'), el('span', { class: 'mka-nav-t', texte: t('deconnexion') }))),
  );  animerOnglets(tete.querySelector('.mka-nav'), depart);
}
/* Feuille « Plus » (mobile) : écrans restants, installation de l'appli, langue, déconnexion */
let retourFeuille = null;
function ouvrirFeuille() {
  const f = $('#mka-feuille');
  retourFeuille = document.activeElement;
  const ecrans = ECRANS.filter(peut).slice(4);
  remplir(f, el('div', { class: 'mka-feuille-corps' },
    el('div', { class: 'mka-feuille-tete' }, el('h2', { id: 'mka-feuille-t', texte: t('nav_plus') }), el('button', { type: 'button', class: 'mka-bt mka-bt--discret mka-bt--icone', 'aria-label': t('nav_fermer'), onclick: fermerFeuille }, icone('fermer'))),
    ecrans.length ? el('nav', { class: 'mka-feuille-nav', 'aria-label': t('admin') }, ...ecrans.map(k => el('a', { href: LIEN[k], 'aria-current': ecranCourant() === k ? 'page' : null, onclick: fermerFeuille }, icone(k), el('span', { texte: t(NOM[k]) })))) : null,
    blocInstaller(el, t),
    el('div', { class: 'mka-feuille-pied' }, boutonsVue(), el('a', { class: 'mka-bt', href: '#/securite', onclick: fermerFeuille, texte: t('securite') }), el('button', { type: 'button', class: 'mka-bt', texte: t('deconnexion'), onclick: deconnecter }))));
  clearTimeout(fermerFeuille.fin); fermerFeuille.fin = 0;
  f.onclick = ev => { if (ev.target === f) fermerFeuille(); }; /* le voile au-dessus */
  f.hidden = false;
  requestAnimationFrame(() => f.classList.add('mka-ouvert'));
  bloquerFond(true);
  f.querySelector('button').focus();
}
function fermerFeuille() {
  const f = $('#mka-feuille');
  if (!f || f.hidden) return;
  if (!f.classList.contains('mka-ouvert') && fermerFeuille.fin) return;
  f.classList.remove('mka-ouvert');
  /* la feuille redescend et le voile s'efface avant de la retirer */
  const finir = () => { fermerFeuille.fin = 0; f.hidden = true; f.replaceChildren(); };
  clearTimeout(fermerFeuille.fin);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finir(); else fermerFeuille.fin = setTimeout(finir, 260);
  bloquerFond(false);
  retourFeuille?.focus?.();
}

/* ───────── Connexion (formulaire d'authentification) ───────── */
/** Session coupée avec un panneau ouvert : la connexion se pose par-dessus, l'écran et la saisie restent dessous. */
let pardessus = null;
function connexionPardessus(nom) {
  const d = el('dialog', { id: 'mka-connexion', 'aria-labelledby': 'mka-login-t' });
  const echap = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); } }; /* ne ferme ni la connexion, ni le panneau dessous */
  const retirer = () => { pardessus = null; window.removeEventListener('keydown', echap, true); d.remove(); };
  const form = formulaireConnexion({ texte: t('connexion_reprise'), vue: false, apres: () => {
    retirer();
    if (moi().nom !== nom) { sale = false; return location.reload(); } /* un autre compte ne reprend pas cette saisie */
    if (formCourant) reprises.oublier(formCourant.id); /* la saisie est encore à l'écran */
    annoncer(t('reconnecte'), { ton: 'ok' }); setTimeout(() => relever(), 800);
  } });
  d.append(form);
  d.addEventListener('cancel', ev => ev.preventDefault());
  d.addEventListener('close', () => { if (pardessus === d && d.isConnected) d.showModal(); });
  window.addEventListener('keydown', echap, true);
  pardessus = d; d.retirer = retirer;
  document.body.append(d); d.showModal(); form.username.focus();
}
function afficherConnexion() {
  pardessus?.retirer();
  /* un panneau de création resté ouvert rendrait la connexion inutilisable : il se ferme comme avec Échap */
  if (!$('#mka-creer').hidden) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  memoire.vider();
  document.documentElement.lang = langue;
  $('.mka-tete').hidden = true;
  document.body.classList.remove('mka-avec-nav', 'mka-rail');
  annoncer('');
  const form = formulaireConnexion({ texte: t('connexion_texte'), apres: () => route() });
  main.className = 'mka-main mka-main--centre';
  remplir(main, form);
  form.username.focus();
}
function formulaireConnexion({ texte, apres, vue = true }) {
  const err = el('p', { class: 'mka-err', id: 'mka-login-err', role: 'alert' });
  const form = el('form', { id: 'mka-login', class: 'mka-carte mka-login', novalidate: true },
    el('p', { class: 'mka-logo mka-logo--grand' }, el('span', { texte: 'Makena' }), el('span', { class: 'mka-logo-s', texte: t('admin') })),
    el('h1', { id: 'mka-login-t', texte: t('connexion_titre') }),
    el('p', { class: 'mka-sous', texte }),
    el('div', { class: 'mka-champ' }, el('label', { for: 'mka-user', texte: t('identifiant') }), el('input', { id: 'mka-user', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true })),
    el('div', { class: 'mka-champ' }, el('label', { for: 'mka-pass', texte: t('mot_de_passe') }), el('input', { id: 'mka-pass', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    /* Double vérification : montrée seulement quand le serveur la demande (après le bon mot de passe) */
    el('div', { class: 'mka-champ', 'data-ad-code': true, hidden: true }, el('label', { for: 'mka-code', texte: t('connexion_code') }),
      el('input', { id: 'mka-code', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxlength: 7, 'aria-describedby': 'mka-code-aide mka-login-err' }),
      el('p', { class: 'mka-aide', id: 'mka-code-aide', texte: t('connexion_code_aide') }),
      el('button', { type: 'button', class: 'mka-bt mka-bt--discret mka-bt--petit', 'data-ad-code-secours': true, texte: t('connexion_secours'), onclick: ev => {
        const i = form.code; i.setAttribute('inputmode', 'text'); i.removeAttribute('pattern'); i.setAttribute('autocomplete', 'off'); i.maxLength = 11;
        form.querySelector('#mka-code-aide').textContent = t('connexion_secours_aide'); ev.currentTarget.hidden = true; i.value = ''; i.focus();
      } })),
    el('label', { class: 'mka-case' }, el('input', { type: 'checkbox', id: 'mka-rester', name: 'rester', checked: true }), el('span', { class: 'mka-case-nom', texte: t('connexion_rester') })),
    err,
    el('button', { type: 'submit', class: 'mka-bt mka-bt--principal mka-bt--plein', texte: t('se_connecter') }),
    vue ? boutonsVue() : null,
  );
  form.addEventListener('input', () => { err.textContent = ''; });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bt = form.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const zoneCode = form.querySelector('[data-ad-code]');
      const brut = zoneCode.hidden ? '' : form.code.value.trim();
      const code = /^[\d\s]+$/.test(brut) ? brut.replace(/\s+/g, '') : brut;
      const r = await fetch('/.netlify/functions/admin-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: form.username.value, password: form.password.value, rester: form.rester.checked, ...(code ? { code } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (d.deuxFacteurs) {
        if (!zoneCode.hidden) err.textContent = t('connexion_code_faux');
        zoneCode.hidden = false; form.code.value = ''; form.code.focus(); return;
      }
      if (!r.ok || !d.token) { err.textContent = r.status === 401 || r.status === 400 ? t('connexion_echec') : t('connexion_reseau'); form.password.select(); return; }
      localStorage.setItem(JETON, d.token);
      apres();
    } catch { err.textContent = t('connexion_reseau'); } finally { bt.disabled = false; }
  });
  return form;
}

/* ───────── Pages : liste (#/) et éditeur d'une page (#/page/<id>/<section>) ───────── */
const contextePages = () => ({ main, api, jeton, heure, annoncer, signaler, reprises, filtre, refus: sessionExpiree, ouvrirApercu, actif: gardien(),
  saisie: { get sale() { return sale; }, set sale(v) { sale = v; } } });
const chargerListe = () => { annoncerModules('pages-liste.js'); return avecStyle('pages', import('./pages-liste.js')); };
const chargerEditeur = () => { annoncerModules('pages-editeur.js'); return avecStyle('pages', import('./pages-editeur.js')); };

/* ───────── Aperçu du brouillon (panneau) ───────── */
let retourFocus = null;
async function ouvrirApercu(chemin) {
  const p = $('#mka-apercu');
  retourFocus = document.activeElement;
  let html;
  try {
    const r = await fetch(chemin + '?apercu=1', { headers: { Authorization: `Bearer ${jeton()}` } });
    if (r.status === 401) { sessionExpiree(); return; }
    html = await r.text();
  } catch { annoncer(t('err_reseau'), { ton: 'erreur' }); return; }
  const cadre = el('iframe', { title: t('apercu_titre'), class: 'mka-apercu-cadre', sandbox: 'allow-scripts' });
  cadre.srcdoc = html;
  const choix = l => el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'aria-pressed': String(l === 'ordinateur'), texte: t(l), onclick: ev => {
    cadre.classList.toggle('mka-apercu-cadre--mobile', l === 'mobile');
    ev.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
  } });
  remplir(p, el('div', { class: 'mka-apercu-tete' },
    el('h2', { id: 'mka-apercu-t', texte: t('apercu_titre') }),
    el('div', { class: 'mka-apercu-taille', role: 'group' }, choix('mobile'), choix('ordinateur')),
    el('button', { type: 'button', class: 'mka-bt', 'data-ad-fermer': true, texte: t('fermer'), onclick: fermerApercu })), cadre);
  p.onclick = ev => { if (ev.target === p) fermerApercu(); }; /* le vide de chaque côté du téléphone */
  p.hidden = false;
  bloquerFond(true);
  p.querySelector('[data-ad-fermer]').focus();
}
function fermerApercu() {
  const p = $('#mka-apercu');
  if (p.hidden) return;
  p.hidden = true; p.replaceChildren();
  bloquerFond(false);
  retourFocus?.focus();
}

/* ───────── Navigation ───────── */
let hashPrecedent = location.hash;
function ecranCourant() {
  if (location.hash.startsWith('#/securite')) return 'securite';
  if (location.hash.startsWith('#/billets')) return 'billets';
  if (location.hash.startsWith('#/images')) return 'images';
  if (location.hash.startsWith('#/comptes')) return 'comptes';
  if (location.hash.startsWith('#/scan')) return 'scan';
  if (location.hash.startsWith('#/ventes')) return 'ventes';
  if (location.hash.startsWith('#/voyages')) return 'ventes'; // Voyages fusionné dans Ventes (section des réservations)
  if (location.hash.startsWith('#/ambassadeurs')) return 'ambassadeurs';
  if (location.hash.startsWith('#/reglages')) return 'reglages';
  if (location.hash.startsWith('#/codes')) return 'codes';
  if (location.hash.startsWith('#/avis')) return 'avis';
  return 'pages';
}
let navigation = 0;
/** Vrai tant que l'écran ouvert à l'appel est toujours l'écran affiché. */
const gardien = () => { const n = navigation; return () => n === navigation; };
const JAMAIS = () => new Promise(() => {});
/* Un écran = un module, chargé quand on l'ouvre : le téléphone ne télécharge pas toute l'admin pour un seul écran. */
/* chaque écran a sa feuille de style (ecran-<nom>.css), prête avant qu'il s'affiche */
const avecStyle = (nom, module) => Promise.all([module, feuille(nom)]).then(([m]) => m);
/* modules de chaque écran, écrits dans la page par outils/site/genere.mjs : demandés tous ensemble, pas l'un après l'autre */
const modules = (() => { try { return JSON.parse($('#mka-modules').textContent); } catch { return {}; } })();
function annoncerModules(entree) {
  for (const f of modules[entree] || []) document.head.append(el('link', { rel: 'modulepreload', href: new URL(f, import.meta.url).href }));
  delete modules[entree];
}
const FICHIER = { billets: 'billets.js', ventes: 'ventes.js', scan: 'scan.js', images: 'images-ecran.js', ambassadeurs: 'ambassadeurs.js', codes: 'codes-promo.js', avis: 'avis.js', reglages: 'reglages.js', comptes: 'comptes.js' };
const MODULE = { billets: () => import('./billets.js'), ventes: () => import('./ventes.js'), scan: () => import('./scan.js'), images: () => import('./images-ecran.js'), ambassadeurs: () => import('./ambassadeurs.js'), codes: () => import('./codes-promo.js'), avis: () => import('./avis.js'), reglages: () => import('./reglages.js'), comptes: () => import('./comptes.js') };
const ECRAN = Object.fromEntries(Object.entries(MODULE).map(([e, f]) => [e, () => { annoncerModules(FICHIER[e]); return e === 'ventes' ? f() : avecStyle(e, f()); }]));
let scanOuvert = null;
/** Menu tout de suite, contenu dès que le module est là ; rien ne s'affiche si on a changé d'écran entre-temps. */
async function ouvrirEcran(charger, afficher, { garderMessage = false } = {}) {
  const actif = gardien();
  coque();
  if (!garderMessage) annoncer('');
  main.className = 'mka-main';
  remplir(main, squelette(t('chargement')));
  let module;
  try { module = await charger(); } catch (e) {
    if (!actif()) return;
    console.error('écran non chargé :', e);
    remplir(main, el('p', { class: 'mka-err', role: 'alert', texte: t('ecran_err') }), el('button', { type: 'button', class: 'mka-bt', texte: t('recharger'), onclick: () => location.reload() }));
    return;
  }
  /* session expirée pendant le chargement : l'écran ne se dessine pas par-dessus la connexion */
  if (actif() && !$('#mka-login')) return afficher(module);
}
function route({ surPlace = false, relu = false } = {}) {
  formCourant = null;
  navigation++;
  touche = false;
  lireEcran = memoire.ouvrir(); lecturesEcran = new Set();
  if (!surPlace) arriver();
  setTimeout(() => relever(), 800); /* la cloche, une fois l'écran parti */
  fermerApercu();
  scanOuvert?.quitterScan();
  if (!jeton()) return afficherConnexion();
  const billetLu = new URLSearchParams(location.search).get('ticket');
  if (billetLu && peut('scan')) { history.replaceState(null, '', location.pathname + '#/scan'); return afficherScanAvec(billetLu); }
  if (location.hash.startsWith('#/securite')) return ouvrirEcran(() => import('./securite.js'), m => m.afficherSecurite(main, { jeton, annoncer, signaler }));
  const ecran = ecranCourant();
  if (!peut(ecran)) {
    if (ecran === 'pages' && !location.hash.replace(/^#\/?/, '')) { location.replace(ACCUEIL[moi().role] || '#/'); return; }
    coque(); annoncer('');
    main.className = 'mka-main';
    return remplir(main, el('h1', { texte: t('admin') }), el('p', { class: 'mka-sous', 'data-ad-refus': true, texte: t('pas_acces') }));
  }
  /* données demandées en même temps que le code de l'écran : il les trouve en route, ou déjà là */
  if (!surPlace) lecturesDe(ecran, location.hash).forEach(memoire.preparer);
  const m = location.hash.match(/^#\/page\/([^/]+)(?:\/(\d+))?$/);
  if (m) return ouvrirEcran(chargerEditeur, x => x.afficherPage(contextePages(), decodeURIComponent(m[1]), { section: Number(m[2]) || 1 }), { garderMessage: true });
  if (ecran === 'billets') return ouvrirEcran(ECRAN.billets, m => m.afficherBillets(main, { api, fonction, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }), { garderMessage: true });
  if (ecran === 'scan') return afficherScanAvec('');
  if (ecran === 'ventes') return ouvrirEcran(ECRAN.ventes, m => m.afficherVentes(main, { fonction, annoncer, signaler, session: jeton() }, { relu }));
  if (ecran === 'images') return ouvrirEcran(ECRAN.images, m => m.afficherImages(main, { annoncer }));
  if (ecran === 'ambassadeurs') return ouvrirEcran(ECRAN.ambassadeurs, m => m.afficherAmbassadeurs(main, { fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'codes') return ouvrirEcran(ECRAN.codes, m => m.afficherCodesPromo(main, { api, fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'avis') return ouvrirEcran(ECRAN.avis, m => m.afficherAvis(main, { fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'reglages') return ouvrirEcran(ECRAN.reglages, m => m.afficherReglages(main, { api, jeton, refus: sessionExpiree, fonction, heure, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }, location.hash.split('/')[2] || 'sejours'));
  if (ecran === 'comptes') return ouvrirEcran(ECRAN.comptes, m => m.afficherComptes(main, { api, annoncer, signaler, moi: moi().nom, jeton }));
  return ouvrirEcran(chargerListe, x => x.afficherListe(contextePages()), { garderMessage: true });
}
function afficherScanAvec(billetLu) {
  return ouvrirEcran(ECRAN.scan, m => { scanOuvert = m; return m.afficherScan(main, { fonction, signaler, heure, actif: gardien() }, { codeInitial: billetLu ? m.extraireCode(billetLu) : '' }); });
}
/* Préparation : le code de tous les écrans permis une fois le premier affiché ; les données d'un écran dès que le doigt ou la souris vise son lien. */
const quandLibre = f => (window.requestIdleCallback || (g => setTimeout(g, 500)))(f, { timeout: 4000 });
const chargeur = e => (e === 'pages' ? chargerListe : ECRAN[e]);
function preparerEcrans() {
  if (navigator.connection?.saveData) return;
  /* un écran après l'autre : la page affichée reste fluide ; puis, une fois, les données des quatre onglets du bas */
  const file = ECRANS.filter(peut), onglets = file.slice(0, 4).filter(e => e !== ecranCourant()), suivant = () => { const e = file.shift(); if (!e) return jeton() && onglets.forEach(o => (LECTURES[o] || []).forEach(memoire.preparer)); chargeur(e)().catch(() => { /* réessayé à l'ouverture de l'écran */ }).then(() => quandLibre(suivant)); };
  if (document.readyState === 'complete') quandLibre(suivant); else window.addEventListener('load', () => quandLibre(suivant), { once: true });
}
function viser(ev) {
  const a = ev.target.closest?.('a[href^="#/"]'); if (!a || !jeton()) return;
  const page = a.getAttribute('href').match(/^#\/page\/([^/]+)/), e = page ? 'pages' : a.dataset.adEcran || Object.keys(LIEN).find(k => LIEN[k] === a.getAttribute('href'));
  if (!e || !peut(e) || a.getAttribute('aria-current') === 'page') return;
  (page ? chargerEditeur : chargeur(e))().catch(() => { /* réessayé à l'ouverture de l'écran */ });
  for (const cle of lecturesDe(e, a.getAttribute('href'))) memoire.preparer(cle);
}
for (const e of ['pointerdown', 'pointerover', 'focusin']) document.addEventListener(e, viser, { passive: true });
window.addEventListener('hashchange', () => {
  if (sale && !window.confirm(t('quitter'))) { history.replaceState(null, '', hashPrecedent); return; }
  sale = false; hashPrecedent = location.hash; route(); window.scrollTo(0, 0);
});
document.addEventListener('click', ev => {
  const a = ev.target.closest('a[data-ad-retour]');
  if (a && sale && !window.confirm(t('quitter'))) ev.preventDefault();
  else if (a) sale = false;
});
window.addEventListener('beforeunload', ev => { if (sale) { ev.preventDefault(); ev.returnValue = ''; } });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && !$('#mka-feuille').hidden) { fermerFeuille(); return; }
  if (ev.key === 'Escape' && !$('#mka-apercu').hidden) fermerApercu();
  if (ev.key === '/' && !ev.target.closest('input, textarea, select') && $('#mka-cherche')) { ev.preventDefault(); $('#mka-cherche').focus(); }
});
/* liste des pages, écran d'accueil de l'admin : son module part tout de suite */
if (jeton() && !location.hash.replace(/^#\/?/, '')) chargerListe().catch(() => { /* repris à l'ouverture de l'écran */ });
demarrerCloche({ permis: () => !!jeton() && peut('reglages'), appeler, annoncer, signaler, charger: () => avecStyle('notifications', import('./notifications.js')) });
/* notification touchée, Admin fermée : elle s'ouvre avec ?n=<id>, lue puis retirée de l'adresse */
const touchee = new URLSearchParams(location.search).get('n');
if (touchee) { history.replaceState(null, '', location.pathname + location.hash); marquerLue(touchee); }
if (demarrerInstallation()) { route(); if (jeton()) { preparerEcrans(); session.prolonger(); } }
/* notification touchée alors que l'admin est déjà ouverte : elle passe sur le bon écran (une saisie en cours est protégée par hashchange) */
try { navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'ad:ouvrir' && /^#\/[\w/-]*$/.test(e.data.hash || '')) { marquerLue(e.data.n); location.hash = e.data.hash; } else if (e.data?.type === 'ad:notif') { relever(true); window.dispatchEvent(new Event('ad:notif')); } }); } catch { /* cadre isolé */ }
/* téléphone déjà abonné : son abonnement est vérifié une fois par jour, après l'affichage */
let abonne = false; try { abonne = !!localStorage.getItem('mk-admin-push'); } catch { /* stockage bloqué */ }
if (abonne && jeton() && self === top) setTimeout(() => import('./push.js').then(m => m.entretenir(jeton)).catch(() => { /* repris demain */ }), 4000);
/* appli rouverte ou laissée ouverte : la session suit */
document.addEventListener('visibilitychange', () => { if (!document.hidden && jeton()) session.prolonger(); });
setInterval(() => { if (!document.hidden && jeton()) session.prolonger(); }, 10 * 60_000);
