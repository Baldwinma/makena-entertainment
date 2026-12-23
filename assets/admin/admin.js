// Admin du site : connexion, liste des pages (#/), éditeur d'une page (#/page/<id>), aperçu du brouillon.
import { remplir, bloquerFond, squelette } from './dom.js';
import { icone } from './nav.js';
import { t, lib, langue, changerLangue } from './i18n.js';
import { creerFormulaire } from './formulaire.js';
import { ouvrirCreation } from './creer.js';
import { apercuPages } from './pages-apercu.js';
import { arbrePages } from './pages-arbre.js';
import { dossiersPages } from './pages-dossiers.js';
/** Téléphone : dossiers en cascade, éditeur plein écran (même seuil que les onglets du bas). */
const TEL = '(max-width: 767.98px)';
const surTel = () => matchMedia(TEL).matches;
import { ecranPages } from './pages-fiche.js';
import { demarrerInstallation, blocInstaller } from './installer.js';

const JETON = 'makena_admin_token';
const API = '/.netlify/functions/admin-site';
const $ = s => document.querySelector(s);
const main = $('#ad-main');
const etat = $('[data-ad-etat]');
let sale = false; // modifications non enregistrées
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
/** Session expirée : la saisie non enregistrée est gardée dans ce navigateur, puis proposée à la réouverture de la page. */
function sessionExpiree() {
  garderSaisie();
  try { localStorage.removeItem(JETON); } catch { /* rien */ }
  sale = false; afficherConnexion();
}
window.addEventListener('ad:session-expiree', () => sessionExpiree());
/** Quitter l'écran courant sans enregistrer : demande confirmation s'il reste des modifications. */
const peutQuitter = () => !sale || window.confirm(t('quitter'));
let filtre = { q: '', statut: 'tout', choisie: null };

const jeton = () => { try { return localStorage.getItem(JETON); } catch { return null; } };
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
function annoncer(texte, { ton = 'info', action } = {}) {
  etat.className = 'ad-etat ad-etat--' + ton;
  remplir(etat, ...(texte ? [el('span', { texte }), action ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: action.texte, onclick: action.faire }) : null] : []));
}

class Erreur extends Error { constructor(statut, corps) { super(corps?.erreur || String(statut)); this.statut = statut; this.corps = corps; } }

async function api(query, corps) {
  const actif = gardien();
  try { const r = await apiBrut(query, corps); return actif() ? r : JAMAIS(); } catch (e) { if (!actif()) return JAMAIS(); throw e; }
}
async function apiBrut(query, corps) {
  let r;
  try {
    r = await fetch(API + (query || ''), { method: corps ? 'POST' : 'GET', headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' }, body: corps ? JSON.stringify({ langue: 'en', ...corps }) : undefined });
  } catch { throw new Erreur(0, { erreur: 'reseau' }); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { sessionExpiree(); throw new Erreur(401, d); }
  if (!r.ok) throw new Erreur(r.status, d);
  return d;
}

/** Appel d'une fonction de gestion existante (contrat inchangé). Erreur : statut + corps ({ error } ou { status, message }). */
async function fonction(nom, o = {}) {
  const actif = gardien();
  try { const r = await fonctionBrute(nom, o); return actif() ? r : JAMAIS(); } catch (e) { if (!actif()) return JAMAIS(); throw e; }
}
async function fonctionBrute(nom, { methode = 'GET', query = '', corps } = {}) {
  let r;
  try {
    r = await fetch('/.netlify/functions/' + nom + query, { method: methode, headers: { Authorization: `Bearer ${jeton()}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  } catch { throw new Erreur(0, { erreur: 'reseau' }); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { sessionExpiree(); throw new Erreur(401, d); }
  if (!r.ok) throw new Erreur(r.status, d);
  return d;
}

function heure(iso) {
  if (!iso) return t('heure_inconnue');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? (iso || '') : d.toLocaleString(langue === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' });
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
  return el('div', { class: 'ad-langue', role: 'group', 'aria-label': t('langue') }, ...['fr', 'en'].map(l => el('button', {
    type: 'button', class: 'ad-langue-bt', 'data-ad-langue': l, 'aria-pressed': String(langue === l), texte: l.toUpperCase(),
    onclick: () => { if (langue !== l && peutQuitter()) { sale = false; changerLangue(l); route(); } },
  })));
}
/* Thème de l'admin : sombre (noir, par défaut) ou clair, gardé sur l'appareil (appliqué avant l'affichage par theme.js). */
const THEME = 'mk-admin-theme';
const themeCourant = () => document.documentElement.dataset.adTheme === 'clair' ? 'clair' : 'sombre';
function changerTheme(th) {
  const h = document.documentElement; h.classList.add('ad-theme-change'); clearTimeout(changerTheme.fin); changerTheme.fin = setTimeout(() => h.classList.remove('ad-theme-change'), 400);
  if (th === 'clair') document.documentElement.dataset.adTheme = 'clair'; else delete document.documentElement.dataset.adTheme;
  try { localStorage.setItem(THEME, th); } catch { /* rien */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th === 'clair' ? '#FFFFFF' : '#000000');
  document.querySelector('meta[name=color-scheme]')?.setAttribute('content', th === 'clair' ? 'light' : 'dark');
  for (const b of document.querySelectorAll('[data-ad-theme-bt]')) b.setAttribute('aria-pressed', String(b.dataset.adThemeBt === th));
}
function boutonsTheme() {
  return el('div', { class: 'ad-langue ad-theme', role: 'group', 'aria-label': t('theme') }, ...['sombre', 'clair'].map(th => el('button', {
    type: 'button', class: 'ad-langue-bt', 'data-ad-theme-bt': th, 'aria-pressed': String(themeCourant() === th), 'aria-label': t('theme_' + th), title: t('theme_' + th),
    onclick: () => changerTheme(th),
  }, icone(th === 'clair' ? 'soleil' : 'lune'))));
}
const boutonsVue = () => el('div', { class: 'ad-vue' }, boutonsLangue(), boutonsTheme());
/* ───────── Coque : tiroir à gauche (ordinateur, se replie en rail) ; onglets en bas + « Plus » (mobile) ───────── */
const ECRANS = ['pages', 'billets', 'ventes', 'scan', 'images', 'ambassadeurs', 'codes', 'avis', 'reglages', 'comptes'];
const LIEN = { pages: '#/', images: '#/images', billets: '#/billets', ventes: '#/ventes', scan: '#/scan', ambassadeurs: '#/ambassadeurs', codes: '#/codes', avis: '#/avis', reglages: '#/reglages', comptes: '#/comptes' };
/** Nom court des onglets du bas (téléphone) quand le nom complet ne tient pas sur une ligne. */
const COURT = { billets: 'bi_nav_court' };
const NOM = { pages: 'pages', images: 'images', billets: 'bi_nav', ventes: 'ventes', scan: 'scan', ambassadeurs: 'ambassadeurs', codes: 'codes_nav', avis: 'av_nav', reglages: 'reglages', comptes: 'comptes' };
const RAIL = 'mk-admin-rail';
const enRail = () => { try { return localStorage.getItem(RAIL) === '1'; } catch { return false; } };
function deconnecter() { if (!peutQuitter()) return; try { localStorage.removeItem(JETON); } catch { /* rien */ } sale = false; fermerFeuille(); afficherConnexion(); }
function lienEcran(k, i) {
  return el('a', { href: LIEN[k], 'data-ad-ecran': k, class: i >= 4 ? 'ad-nav-sup' : null, title: t(NOM[k]), 'aria-current': ecranCourant() === k ? 'page' : null }, icone(k), el('span', { class: 'ad-nav-t' }, ...(COURT[k] ? [el('span', { class: 'ad-nav-long', texte: t(NOM[k]) }), el('span', { class: 'ad-nav-court', texte: t(COURT[k]) })] : [t(NOM[k])])));
}
/* Bulle de l'onglet actif : un seul élément, qui glisse de l'ancien onglet au nouveau (le menu est reconstruit à chaque écran). */
let ongletAvant = null, veilleNav = null;
const petitEcran = () => matchMedia('(max-width:767.98px)').matches;
const placerCurseur = (c, pos) => { c.style.setProperty('--cx', pos.x + 'px'); c.style.setProperty('--cy', pos.y + 'px'); c.style.setProperty('--ch', pos.h + 'px'); };
function poserCurseur(nav, c) {
  const actif = [...nav.querySelectorAll('a[aria-current="page"], .ad-nav-plus.ad-on')].find(e => e.offsetWidth > 0);
  c.classList.toggle('ad-nav-curseur--vide', !actif);
  if (!actif) return null;
  const tel = petitEcran();
  /* téléphone : bulle centrée sur l'onglet (glisse en largeur) ; ordinateur : bulle sur toute la ligne (glisse en hauteur) */
  const pos = tel ? { x: actif.offsetLeft + (actif.offsetWidth - c.offsetWidth) / 2, y: 0, h: c.offsetHeight, tel } : { x: 0, y: actif.offsetTop, h: actif.offsetHeight, tel };
  placerCurseur(c, pos);
  return pos;
}
/** Où la bulle se trouve à l'écran en ce moment (même en pleine glissade), pour repartir de là. */
function curseurVisible(tete) {
  const v = tete.querySelector('.ad-nav-curseur');
  if (!v || v.classList.contains('ad-nav-curseur--vide')) return null;
  const m = new DOMMatrixReadOnly(getComputedStyle(v).transform);
  return { x: m.m41, y: m.m42, h: v.offsetHeight, tel: petitEcran() };
}
function animerOnglets(nav, depart) {
  const c = el('span', { class: 'ad-nav-curseur ad-nav-curseur--fixe', 'aria-hidden': 'true' });
  nav.prepend(c);
  const cle = location.hash.startsWith('#/securite') ? 'securite' : ecranCourant();
  if (depart && depart.tel === petitEcran()) placerCurseur(c, depart); else poserCurseur(nav, c);
  void c.offsetWidth; /* la position de départ est prise en compte avant de lancer la glissade */
  c.classList.remove('ad-nav-curseur--fixe');
  poserCurseur(nav, c);
  if (ongletAvant !== null && ongletAvant !== cle) [...nav.querySelectorAll('a[aria-current="page"], .ad-nav-plus.ad-on')].forEach(a => a.classList.add('ad-nav-arrive'));
  ongletAvant = cle;
  veilleNav?.disconnect();
  if (typeof ResizeObserver === 'function') {
    /* largeur de l'écran ou tiroir replié : la bulle se recale sans glisser */
    let premier = true;
    veilleNav = new ResizeObserver(() => { if (premier) { premier = false; return; } c.classList.add('ad-nav-curseur--fixe'); poserCurseur(nav, c); void c.offsetWidth; c.classList.remove('ad-nav-curseur--fixe'); });
    veilleNav.observe(nav);
  }
}
/* Arrivée d'un écran : son contenu monte en fondu (classe retirée ensuite : les mises à jour de l'écran ne rejouent pas l'animation). */
function arriver() {
  /* attribut et non classe : les écrans remplacent main.className */
  main.removeAttribute('data-ad-arrive'); void main.offsetWidth; main.setAttribute('data-ad-arrive', '');
  clearTimeout(arriver.fin); arriver.fin = setTimeout(() => main.removeAttribute('data-ad-arrive'), 1500);
}
function coque() {
  document.documentElement.lang = langue;
  $('.ad-saut').textContent = t('saut');
  document.body.classList.add('ad-avec-nav');
  document.body.classList.toggle('ad-rail', enRail());
  const tete = $('.ad-tete');
  const depart = tete.hidden ? null : curseurVisible(tete);
  tete.hidden = false;
  const ecrans = ECRANS.filter(peut);
  const courantSup = ecrans.indexOf(ecranCourant()) >= 4;
  const replier = el('button', { type: 'button', class: 'ad-replier', 'data-ad-replier': true, 'aria-expanded': String(!enRail()), 'aria-label': t('nav_replier'), title: t('nav_replier'), onclick: () => {
    const r = !document.body.classList.contains('ad-rail');
    document.body.classList.toggle('ad-rail', r); replier.setAttribute('aria-expanded', String(!r));
    try { localStorage.setItem(RAIL, r ? '1' : '0'); } catch { /* rien */ }
  } }, icone('replier'));
  remplir(tete,
    el('div', { class: 'ad-marque' }, el('a', { class: 'ad-logo', href: ACCUEIL[moi().role] || '#/', 'aria-label': 'Makena ' + t('admin') }, el('img', { class: 'ad-logo-m', src: '/assets/socle/logo-120.webp', srcset: '/assets/socle/logo-120.webp 120w, /assets/socle/logo.webp 240w', sizes: '40px', width: 40, height: 36, alt: '' }), el('span', { class: 'ad-logo-t' }, el('span', { texte: 'Makena' }), el('span', { class: 'ad-logo-s', texte: t('admin') }))), replier),
    el('nav', { class: 'ad-nav', 'aria-label': t('admin') }, ...ecrans.map(lienEcran),
      el('button', { type: 'button', class: 'ad-nav-plus' + (courantSup ? ' ad-on' : ''), 'data-ad-plus': true, 'aria-haspopup': 'dialog', onclick: ouvrirFeuille }, icone('plus'), el('span', { class: 'ad-nav-t', texte: t('nav_plus') }))),
    el('div', { class: 'ad-tete-pied' }, boutonsVue(),
      el('a', { class: 'ad-bt ad-bt--discret ad-sortir', href: '#/securite', 'data-ad-securite': true, title: t('securite'), 'aria-current': location.hash.startsWith('#/securite') ? 'page' : null }, icone('cadenas'), el('span', { class: 'ad-nav-t', texte: t('securite') })),
      el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-sortir', 'data-ad-sortir': true, title: t('deconnexion'), onclick: deconnecter }, icone('sortir'), el('span', { class: 'ad-nav-t', texte: t('deconnexion') }))),
  );  animerOnglets(tete.querySelector('.ad-nav'), depart);
}
/* Feuille « Plus » (mobile) : écrans restants, installation de l'appli, langue, déconnexion */
let retourFeuille = null;
function ouvrirFeuille() {
  const f = $('#ad-feuille');
  retourFeuille = document.activeElement;
  const ecrans = ECRANS.filter(peut).slice(4);
  remplir(f, el('div', { class: 'ad-feuille-corps' },
    el('div', { class: 'ad-feuille-tete' }, el('h2', { id: 'ad-feuille-t', texte: t('nav_plus') }), el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-bt--icone', 'aria-label': t('nav_fermer'), onclick: fermerFeuille }, icone('fermer'))),
    ecrans.length ? el('nav', { class: 'ad-feuille-nav', 'aria-label': t('admin') }, ...ecrans.map(k => el('a', { href: LIEN[k], 'aria-current': ecranCourant() === k ? 'page' : null, onclick: fermerFeuille }, icone(k), el('span', { texte: t(NOM[k]) })))) : null,
    blocInstaller(el, t),
    el('div', { class: 'ad-feuille-pied' }, boutonsVue(), el('a', { class: 'ad-bt', href: '#/securite', onclick: fermerFeuille, texte: t('securite') }), el('button', { type: 'button', class: 'ad-bt', texte: t('deconnexion'), onclick: deconnecter }))));
  clearTimeout(fermerFeuille.fin); fermerFeuille.fin = 0;
  f.hidden = false;
  requestAnimationFrame(() => f.classList.add('ad-ouvert'));
  bloquerFond(true);
  f.querySelector('button').focus();
}
function fermerFeuille() {
  const f = $('#ad-feuille');
  if (!f || f.hidden) return;
  if (!f.classList.contains('ad-ouvert') && fermerFeuille.fin) return;
  f.classList.remove('ad-ouvert');
  /* la feuille redescend et le voile s'efface avant de la retirer */
  const finir = () => { fermerFeuille.fin = 0; f.hidden = true; f.replaceChildren(); };
  clearTimeout(fermerFeuille.fin);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finir(); else fermerFeuille.fin = setTimeout(finir, 260);
  bloquerFond(false);
  retourFeuille?.focus?.();
}

/* ───────── Connexion (formulaire d'authentification) ───────── */
function afficherConnexion() {
  document.documentElement.lang = langue;
  $('.ad-tete').hidden = true;
  document.body.classList.remove('ad-avec-nav', 'ad-rail');
  annoncer('');
  const err = el('p', { class: 'ad-err', id: 'ad-login-err', role: 'alert' });
  const form = el('form', { id: 'ad-login', class: 'ad-carte ad-login', novalidate: true },
    el('p', { class: 'ad-logo ad-logo--grand' }, el('span', { texte: 'Makena' }), el('span', { class: 'ad-logo-s', texte: t('admin') })),
    el('h1', { texte: t('connexion_titre') }),
    el('p', { class: 'ad-sous', texte: t('connexion_texte') }),
    el('div', { class: 'ad-champ' }, el('label', { for: 'ad-user', texte: t('identifiant') }), el('input', { id: 'ad-user', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true })),
    el('div', { class: 'ad-champ' }, el('label', { for: 'ad-pass', texte: t('mot_de_passe') }), el('input', { id: 'ad-pass', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    /* Double vérification : montrée seulement quand le serveur la demande (après le bon mot de passe) */
    el('div', { class: 'ad-champ', 'data-ad-code': true, hidden: true }, el('label', { for: 'ad-code', texte: t('connexion_code') }),
      el('input', { id: 'ad-code', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxlength: 7, 'aria-describedby': 'ad-code-aide ad-login-err' }),
      el('p', { class: 'ad-aide', id: 'ad-code-aide', texte: t('connexion_code_aide') }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-bt--petit', 'data-ad-code-secours': true, texte: t('connexion_secours'), onclick: ev => {
        const i = form.code; i.setAttribute('inputmode', 'text'); i.removeAttribute('pattern'); i.setAttribute('autocomplete', 'off'); i.maxLength = 11;
        form.querySelector('#ad-code-aide').textContent = t('connexion_secours_aide'); ev.currentTarget.hidden = true; i.value = ''; i.focus();
      } })),
    err,
    el('button', { type: 'submit', class: 'ad-bt ad-bt--principal ad-bt--plein', texte: t('se_connecter') }),
    boutonsVue(),
  );
  form.addEventListener('input', () => { err.textContent = ''; });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bt = form.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const zoneCode = form.querySelector('[data-ad-code]');
      const brut = zoneCode.hidden ? '' : form.code.value.trim();
      const code = /^[\d\s]+$/.test(brut) ? brut.replace(/\s+/g, '') : brut;
      const r = await fetch('/.netlify/functions/admin-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: form.username.value, password: form.password.value, ...(code ? { code } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (d.deuxFacteurs) {
        if (!zoneCode.hidden) err.textContent = t('connexion_code_faux');
        zoneCode.hidden = false; form.code.value = ''; form.code.focus(); return;
      }
      if (!r.ok || !d.token) { err.textContent = r.status === 401 || r.status === 400 ? t('connexion_echec') : t('connexion_reseau'); form.password.select(); return; }
      localStorage.setItem(JETON, d.token);
      route();
    } catch { err.textContent = t('connexion_reseau'); } finally { bt.disabled = false; }
  });
  main.className = 'ad-main ad-main--centre';
  remplir(main, form);
  form.username.focus();
}

/* ───────── Liste des pages (index) ───────── */
async function afficherListe() {
  coque();
  main.className = 'ad-main ad-main--pages';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('pages') }), squelette(t('chargement')));
  let d;
  try { d = await api('?action=liste'); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, afficherListe); } finally { main.removeAttribute('aria-busy'); }
  annoncer('');
  const pages = d.pages.map(p => ({ ...p, titre: p.id === 'commun' ? t('commun_titre') : p.titre }));
  const tel = surTel();
  const creer = async (choix = {}) => {
    const id = await ouvrirCreation({ pages, versionIndex: d.versionIndex, api, ...choix });
    if (id) location.hash = '#/page/' + encodeURIComponent(id);
  };
  remplir(main, 
    el('div', { class: 'ad-titre ad-titre--actions' }, el('h1', { texte: t('pages') }),
      el('div', { class: 'ad-titre-boutons' },
        el('button', { type: 'button', class: 'ad-bt ad-bt--alerte', 'data-ad-reprise': true, texte: t('rp_bouton'), title: t('rp_aide'), onclick: ev => reprendreTextes(ev.currentTarget) }),
        el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ad-creer': true, texte: t('cr_bouton'), onclick: () => creer() }))),
    tel ? null : el('p', { class: 'ad-sous', texte: t('liste_texte') }),
    apercuPages(pages, heure),
    ecranPages({ pages, api, jeton, etat: filtre, index: d, arbre: o => (tel ? dossiersPages : arbrePages)({ pages, heure, etat: filtre, surCreer: creer, ...o }) }),
  );
}

const plur = (n, un, plusieurs) => t(n === 1 ? un : plusieurs, { n });
/* Pages restées à un ancien texte du dépôt : aperçu, confirmation, puis mise à jour (textes de l'admin gardés). */
async function reprendreTextes(bouton) {
  bouton.disabled = true;
  bouton.setAttribute('aria-busy', 'true');
  try {
    const a = await api('?action=reprise');
    if (!a.pages.length) return annoncer(t('rp_rien'), { ton: 'ok' });
    const noms = a.pages.slice(0, 8).map(p => '• ' + p.titre).join('\n') + (a.pages.length > 8 ? '\n…' : '');
    if (!window.confirm(t('rp_confirmer', { p: plur(a.pages.length, 'rp_page_1', 'rp_pages'), x: plur(a.textes, 'rp_texte_1', 'rp_textes') }) + '\n\n' + noms)) return;
    const r = await api('', { action: 'reprise' });
    await afficherListe();
    annoncer(t(r.purge ? 'rp_fait' : 'rp_fait_lent', { p: plur(r.pages.length, 'rp_page_1', 'rp_pages') }) + (r.conflits ? ' ' + t('rp_conflits') : ''), { ton: r.conflits ? 'erreur' : 'ok' });
  } catch (e) { signaler(e); } finally { if (bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); } }
}

/* ───────── Éditeur d'une page (formulaire) ───────── */
async function afficherPage(id, { restaurer = null, section = 1 } = {}) {
  coque();
  main.className = 'ad-main ad-main--form';
  main.setAttribute('aria-busy', 'true');
  remplir(main, squelette(t('chargement')));
  let d, editeursLiens, statsLiens, apercuDirect, blocHistorique;
  try {
    /* modules de l'éditeur : chargés en même temps que la page */
    [d, { editeursLiens }, { statsLiens }, { apercuDirect }, { blocHistorique }] = await Promise.all([api('?action=page&id=' + encodeURIComponent(id)), import('./liens-lignes.js'), import('./liens-stats.js'), import('./apercu-direct.js'), import('./historique.js')]);
  } catch (e) { main.removeAttribute('aria-busy'); remplir(main, el('a', { href: '#/', class: 'ad-retour', 'data-ad-retour': true, texte: '‹ ' + t('retour') })); return signaler(e, () => afficherPage(id)); } finally { main.removeAttribute('aria-busy'); }
  annoncer('');
  sale = false;
  const versions = { ...d.versions };
  let versionIndex = d.versionIndex;
  const nom = d.page.id === 'commun' ? t('commun_titre') : d.page.titre;
  const source = el('span', { class: 'ad-statut ad-statut--' + (d.source === 'brouillon' ? 'brouillon' : 'publie'), texte: t('source_' + d.source) });
  let reprise = null;
  if (!restaurer) { try { reprise = JSON.parse(localStorage.getItem(REPRISE + id) || 'null'); } catch { /* copie illisible */ } }
  let changements = 0; /* saisie faite pendant un envoi : reste « non enregistrée » */
  let direct = null;
  const f = creerFormulaire(d.schema, restaurer || d.contenu, { surChangement: () => { sale = true; changements++; direct?.maj(); }, liens: d.liens || [], references: d.references || {}, decouper: true,
    surMesure: d.page.modele === 'liens' ? editeursLiens({ api }) : {} });
  if (restaurer) sale = true;
  formCourant = { id, valeurs: () => f.valeurs() };
  const boutons = {};
  const occupe = v => Object.values(boutons).forEach(b => { b.disabled = v; });

  async function envoyer(action) {
    if (!f.verifier()) { annoncer(t('err_champs'), { ton: 'erreur' }); return null; }
    const cle = action === 'publier' ? 'publie' : 'brouillon';
    occupe(true);
    const n = changements;
    try {
      const r = await api('', { action, id, contenu: f.valeurs(), version: versions[cle], ...(action === 'publier' ? { versionBrouillon: versions.brouillon ?? null } : {}) });
      versions[cle] = r.version;
      if (action === 'publier') { versions.brouillon = null; historique.recharger(); source.className = 'ad-statut ad-statut--publie'; source.textContent = t('source_publie'); }
      else { source.className = 'ad-statut ad-statut--brouillon'; source.textContent = t('source_brouillon'); }
      sale = changements !== n;
      if (!sale) { try { localStorage.removeItem(REPRISE + id); } catch { /* rien */ } }
      return r;
    } catch (e) {
      if (e.statut === 400 && e.corps?.erreurs) f.erreursServeur(e.corps.erreurs);
      signaler(e, () => afficherPage(id));
      return null;
    } finally { occupe(false); }
  }

  const bt = (cle, classe, faire) => (boutons[cle] = el('button', { type: 'button', class: 'ad-bt ' + classe, 'data-ad-action': cle, onclick: faire },
    ...(cle === 'brouillon' ? [el('span', { class: 'ad-bt-long', texte: t('enregistrer') }), el('span', { class: 'ad-bt-court', texte: t('enregistrer_court') })] : [t(cle)])));
  bt('brouillon', '', async () => { if (await envoyer('brouillon')) annoncer(t('ok_brouillon'), { ton: 'ok' }); });
  /* commun (en-tête, menu, pied) : aperçu sur l'accueil */
  const cheminApercu = d.page.id === 'commun' ? '/' : d.page.chemin;
  if (cheminApercu) bt('apercu', '', async () => { if (sale || versions.brouillon === null) { if (!(await envoyer('brouillon'))) return; } ouvrirApercu(cheminApercu); });
  /* en direct : la saisie rendue sans enregistrer (pas pour Commun, rendu sur toutes les pages) */
  if (d.page.chemin && d.page.id !== 'commun') {
    direct = apercuDirect({ chemin: d.page.chemin, valeurs: () => f.valeurs(), jeton, refus: afficherConnexion });
    boutons.direct = direct.bouton;
  }
  bt('publier', 'ad-bt--principal', async () => { const r = await envoyer('publier'); if (r) annoncer(r.purge ? t('ok_publie') : t('ok_publie_lent'), { ton: 'ok' }); });

  const historique = blocHistorique(id, { api, signaler, heure, restaurer: async (n, quand, le) => {
    if (!window.confirm(t(sale ? 'hi_confirmer_sale' : 'hi_confirmer', { d: quand }))) return;
    try { await api('', { action: 'restaurer', id, n, le, version: versions.brouillon }); sale = false; await afficherPage(id); annoncer(t('hi_ok', { d: quand }), { ton: 'ok' }); } catch (e) {
      if (e.statut === 409 && e.corps?.erreur === 'historique_change') { historique.recharger(); annoncer(t('hi_change'), { ton: 'erreur' }); return; }
      signaler(e, () => afficherPage(id));
    }
  } });
  const plus = el('div', { class: 'ad-plus' }, historique,
    el('button', { type: 'button', class: 'ad-bt ad-bt--discret', 'data-ad-action': 'retablir', texte: t('retablir'), onclick: async () => {
      if (!window.confirm(t('confirmer_retablir', { n: nom }))) return;
      try { await api('', { action: 'retablir', id, versionBrouillon: versions.brouillon ?? null }); sale = false; await afficherPage(id); annoncer(t('ok_retabli'), { ton: 'ok' }); } catch (e) { signaler(e, () => afficherPage(id)); }
    } }),
    ['accueil', '404', 'commun'].includes(id) ? null : el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-bt--danger', 'data-ad-action': 'archiver', texte: t('archiver'), onclick: async () => {
      if (!window.confirm(t('confirmer_archiver', { n: nom }))) return;
      try { const r = await api('', { action: 'archiver', id, versionIndex }); versionIndex = r.version; sale = false; location.hash = '#/'; annoncer(t('ok_archive'), { ton: 'ok' }); } catch (e) { signaler(e, () => afficherPage(id)); }
    } }));

  f.element.append(el('section', { class: 'ad-section ad-section--plus' }, el('h2', { texte: t('section_plus') }), plus));
  /* téléphone : retour au dossier d'où l'on vient ; ailleurs : l'arborescence s'ouvre sur place */
  const retour = surTel()
    ? el('button', { type: 'button', class: 'ad-retour', 'data-ad-retour': true, texte: '‹ ' + t('pages'), onclick: () => { location.hash = '#/'; } })
    : el('button', { type: 'button', class: 'ad-retour', 'data-ad-retour': true, 'aria-haspopup': 'dialog', texte: '‹ ' + t('retour'), onclick: () => ouvrirTiroirPages(id, retour) });
  /* lien vers la page publiée : un bouton bien visible, pas un petit lien */
  const live = d.page.chemin && d.page.id !== 'commun' ? el('a', { href: d.page.chemin, target: '_blank', rel: 'noopener', class: 'ad-live', 'data-ad-live': true, title: t('voir_en_ligne_aide'), 'aria-label': t('voir_en_ligne') + ' (' + d.page.chemin + ')' },
    el('span', { class: 'ad-live-t' }, el('span', { texte: t('voir_en_ligne') }), el('span', { 'aria-hidden': 'true', texte: ' ↗' })),
    el('span', { class: 'ad-live-c ad-mono', texte: d.page.chemin })) : null;
  remplir(main, 
    retour,
    el('div', { class: 'ad-edit-tete' },
      el('div', { class: 'ad-edit-tete-t' },
        el('div', { class: 'ad-titre' }, el('h1', { texte: nom })),
        el('p', { class: 'ad-meta-ligne' }, source, el('span', { class: 'ad-meta', texte: t('modeles.' + d.page.modele) }))),
      live),
    ...(d.page.modele === 'liens' ? [statsLiens({ api })] : []),
    el('div', { class: 'ad-edit' }, sommaire(f.element, section - 1), el('div', { class: 'ad-edit-corps' }, f.element)),
    el('div', { class: 'ad-barre' }, ...Object.values(boutons)),
    direct?.panneau,
  );
  direct?.demarrer();
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    try { localStorage.removeItem(REPRISE + id); } catch { /* rien */ }
    afficherPage(id, { restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}

/** Blocs de l'éditeur : une section à la fois (onglets, précédent/suivant), ou toutes (choix retenu). */
const MODE_SECTIONS = 'mk-admin-sections';
function sommaire(form, depart = 0) {
  const secs = [...form.querySelectorAll(':scope > .ad-section')];
  const titre = s => s.querySelector(':scope > h2, :scope > fieldset > legend')?.textContent || '';
  let tout = false;
  try { tout = localStorage.getItem(MODE_SECTIONS) === 'toutes'; } catch { /* stockage bloqué */ }
  let cour = 0;
  const onglets = secs.map((s, i) => {
    s.id = 'sec-' + (i + 1);
    return el('button', { type: 'button', class: 'ad-som-bt', 'data-som': i, 'aria-controls': s.id, texte: titre(s), onclick: () => montrer(i, { vers: 'onglet' }) });
  });
  secs.forEach((s, i) => {
    const prec = secs[i - 1], suiv = secs[i + 1];
    s.append(el('div', { class: 'ad-som-pied' },
      prec ? el('button', { type: 'button', class: 'ad-bt ad-som-pas', 'data-som-precedent': true, onclick: () => montrer(i - 1, { vers: 'champ' }) },
        '‹ ' + t('som_precedent'), el('span', { class: 'ad-som-pas-x', texte: ' : ' + titre(prec) })) : el('span'),
      suiv ? el('button', { type: 'button', class: 'ad-bt ad-som-pas ad-som-pas--suiv', 'data-som-suivant': true, onclick: () => montrer(i + 1, { vers: 'champ' }) },
        t('som_suivant'), el('span', { class: 'ad-som-pas-x', texte: ' : ' + titre(suiv) }), ' ›') : null));
  });
  const bascule = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret ad-som-tout', 'data-som-tout': true, onclick: () => {
    tout = !tout;
    try { localStorage.setItem(MODE_SECTIONS, tout ? 'toutes' : 'une'); } catch { /* stockage bloqué */ }
    montrer(cour, {});
  } });
  /* téléphone : ‹ liste des sections › (une section à la fois) */
  const choix = el('select', { class: 'ad-som-select', 'data-som-select': true, 'aria-label': t('som_choisir') },
    ...secs.map((s, i) => el('option', { value: String(i), texte: `${i + 1}. ${titre(s)} · ${i + 1}/${secs.length}` })));
  choix.addEventListener('change', () => montrer(Number(choix.value), { vers: 'onglet' }));
  const pas = (d, cle, attr) => el('button', { type: 'button', class: 'ad-bt ad-bt--icone ad-som-tel-pas', [attr]: true, 'aria-label': t(cle), onclick: () => { const j = cour + d; if (j >= 0 && j < secs.length) montrer(j, { vers: 'onglet' }); } }, el('span', { 'aria-hidden': 'true', texte: d < 0 ? '‹' : '›' }));
  const precTel = pas(-1, 'som_precedent', 'data-som-tel-precedent'), suivTel = pas(1, 'som_suivant', 'data-som-tel-suivant');
  const nav = el('nav', { class: 'ad-som', 'aria-label': t('sections') }, el('p', { class: 'ad-som-t', texte: t('sections') }), el('div', { class: 'ad-som-liste' }, ...onglets), bascule,
    el('div', { class: 'ad-som-tel' }, precTel, choix, suivTel));
  function montrer(i, { vers } = {}) {
    cour = i;
    const tous = tout;
    secs.forEach((s, j) => { s.hidden = !tous && j !== i; });
    choix.value = String(i);
    precTel.disabled = i === 0;
    suivTel.disabled = i === secs.length - 1;
    onglets.forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
    form.classList.toggle('ad-form--toutes', tous);
    bascule.textContent = t(tout ? 'som_une' : 'som_tout');
    bascule.setAttribute('aria-pressed', String(tout));
    onglets[i]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (!vers) return;
    const s = secs[i];
    if (tous || nav.getBoundingClientRect().top < 0) (tous ? s : nav).scrollIntoView({ block: 'start' });
    if (vers === 'champ') (s.querySelector('input, textarea, select, summary, button:not([data-som-precedent])') || onglets[i]).focus({ preventScroll: true });
  }
  /* champ en erreur : son bloc s'affiche avant de recevoir le focus */
  form.addEventListener('ad-montrer', ev => { const i = secs.indexOf(ev.target.closest('.ad-form > .ad-section')); if (i >= 0 && !tout && i !== cour) montrer(i, {}); });
  montrer(Math.min(Math.max(0, depart), secs.length - 1), {});
  return nav;
}

/** « Toutes les pages » depuis l'éditeur : l'arborescence s'ouvre sur place, la page courante en vue. */
async function ouvrirTiroirPages(courante, declencheur) {
  if (document.querySelector('[data-ad-tiroir-pages]')) return;
  const corps = el('div', { class: 'ad-tiroir-corps', 'aria-busy': 'true' }, squelette(t('chargement')));
  const d = el('dialog', { class: 'ad-tiroir-pages', 'data-ad-tiroir-pages': true, 'aria-labelledby': 'ad-tiroir-t' },
    el('div', { class: 'ad-tiroir-tete' }, el('h2', { id: 'ad-tiroir-t', texte: t('pages') }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-ad-fermer-tiroir': true, texte: t('tiroir_fermer'), onclick: () => d.close() })),
    corps,
    el('div', { class: 'ad-tiroir-pied' }, el('a', { href: '#/', class: 'ad-bt', 'data-ad-liste-complete': true, texte: t('tiroir_liste') })));
  let part = false;
  d.addEventListener('close', () => { d.remove(); if (!part && declencheur?.isConnected) declencheur.focus(); });
  d.addEventListener('click', ev => {
    if (ev.target === d) return d.close();
    const a = ev.target.closest('a[href^="#"]');
    if (a) { part = true; d.close(); }
  });
  document.body.append(d);
  d.showModal();
  try {
    const r = await api('?action=liste');
    const pages = r.pages.map(p => ({ ...p, titre: p.id === 'commun' ? t('commun_titre') : p.titre }));
    remplir(corps, arbrePages({ pages, heure, etat: { q: '', statut: 'tout' }, courante, surCreer: () => { part = true; d.close(); location.hash = '#/'; } }));
    const ici = corps.querySelector('a[aria-current="page"]');
    ici?.scrollIntoView({ block: 'center' });
    ici?.focus({ preventScroll: true });
  } catch (e) {
    remplir(corps, el('p', { class: 'ad-err', role: 'alert', texte: t('err_reseau') }));
  } finally { corps.removeAttribute('aria-busy'); }
}

/* ───────── Aperçu du brouillon (panneau) ───────── */
let retourFocus = null;
async function ouvrirApercu(chemin) {
  const p = $('#ad-apercu');
  retourFocus = document.activeElement;
  let html;
  try {
    const r = await fetch(chemin + '?apercu=1', { headers: { Authorization: `Bearer ${jeton()}` } });
    if (r.status === 401) { afficherConnexion(); return; }
    html = await r.text();
  } catch { annoncer(t('err_reseau'), { ton: 'erreur' }); return; }
  const cadre = el('iframe', { title: t('apercu_titre'), class: 'ad-apercu-cadre', sandbox: 'allow-scripts' });
  cadre.srcdoc = html;
  const choix = l => el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'aria-pressed': String(l === 'ordinateur'), texte: t(l), onclick: ev => {
    cadre.classList.toggle('ad-apercu-cadre--mobile', l === 'mobile');
    ev.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
  } });
  remplir(p, el('div', { class: 'ad-apercu-tete' },
    el('h2', { id: 'ad-apercu-t', texte: t('apercu_titre') }),
    el('div', { class: 'ad-apercu-taille', role: 'group' }, choix('mobile'), choix('ordinateur')),
    el('button', { type: 'button', class: 'ad-bt', 'data-ad-fermer': true, texte: t('fermer'), onclick: fermerApercu })), cadre);
  p.hidden = false;
  bloquerFond(true);
  p.querySelector('[data-ad-fermer]').focus();
}
function fermerApercu() {
  const p = $('#ad-apercu');
  if (p.hidden) return;
  p.hidden = true; p.replaceChildren();
  bloquerFond(false);
  retourFocus?.focus();
}

/* ───────── Navigation ───────── */
let hashPrecedent = location.hash;
function ecranCourant() {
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
const ECRAN = { billets: () => import('./billets.js'), ventes: () => import('./ventes.js'), scan: () => import('./scan.js') };
let scanOuvert = null;
/** Menu tout de suite, contenu dès que le module est là ; rien ne s'affiche si on a changé d'écran entre-temps. */
async function ouvrirEcran(charger, afficher, { garderMessage = false } = {}) {
  const actif = gardien();
  coque();
  if (!garderMessage) annoncer('');
  main.className = 'ad-main';
  remplir(main, squelette(t('chargement')));
  let module;
  try { module = await charger(); } catch (e) {
    if (!actif()) return;
    console.error('écran non chargé :', e);
    remplir(main, el('p', { class: 'ad-err', role: 'alert', texte: t('ecran_err') }), el('button', { type: 'button', class: 'ad-bt', texte: t('recharger'), onclick: () => location.reload() }));
    return;
  }
  if (actif()) return afficher(module);
}
function route() {
  formCourant = null;
  navigation++;
  arriver();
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
    main.className = 'ad-main';
    return remplir(main, el('h1', { texte: t('admin') }), el('p', { class: 'ad-sous', 'data-ad-refus': true, texte: t('pas_acces') }));
  }
  const m = location.hash.match(/^#\/page\/([^/]+)(?:\/(\d+))?$/);
  if (m) return afficherPage(decodeURIComponent(m[1]), { section: Number(m[2]) || 1 });
  if (ecran === 'billets') return ouvrirEcran(ECRAN.billets, m => m.afficherBillets(main, { api, fonction, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }), { garderMessage: true });
  if (ecran === 'scan') return afficherScanAvec('');
  if (ecran === 'ventes') return ouvrirEcran(ECRAN.ventes, m => m.afficherVentes(main, { fonction, annoncer, signaler, session: jeton() }));
  if (ecran === 'images') return ouvrirEcran(() => import('./images-ecran.js'), m => m.afficherImages(main, { annoncer }));
  if (ecran === 'ambassadeurs') return ouvrirEcran(() => import('./ambassadeurs.js'), m => m.afficherAmbassadeurs(main, { fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'codes') return ouvrirEcran(() => import('./codes-promo.js'), m => m.afficherCodesPromo(main, { api, fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'avis') return ouvrirEcran(() => import('./avis.js'), m => m.afficherAvis(main, { fonction, annoncer, signaler, actif: gardien() }));
  if (ecran === 'reglages') return ouvrirEcran(() => import('./reglages.js'), m => m.afficherReglages(main, { api, fonction, heure, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }, location.hash.split('/')[2] || 'sejours'));
  if (ecran === 'comptes') return ouvrirEcran(() => import('./comptes.js'), m => m.afficherComptes(main, { api, annoncer, signaler, moi: moi().nom, jeton }));
  return afficherListe();
}
function afficherScanAvec(billetLu) {
  return ouvrirEcran(ECRAN.scan, m => { scanOuvert = m; return m.afficherScan(main, { fonction, signaler, heure, actif: gardien() }, { codeInitial: billetLu ? m.extraireCode(billetLu) : '' }); });
}
/* Écrans du bas de l'écran : préparés une fois l'écran demandé affiché, pour s'ouvrir sans attendre. */
function preparerEcrans() {
  if (navigator.connection?.saveData) return;
  const charger = () => { for (const e of Object.keys(ECRAN)) if (peut(e)) ECRAN[e]().catch(() => { /* réessayé à l'ouverture de l'écran */ }); };
  const quandLibre = () => (window.requestIdleCallback || (f => setTimeout(f, 500)))(charger, { timeout: 4000 });
  if (document.readyState === 'complete') quandLibre(); else window.addEventListener('load', quandLibre, { once: true });
}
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
  if (ev.key === 'Escape' && !$('#ad-feuille').hidden) { fermerFeuille(); return; }
  if (ev.key === 'Escape' && !$('#ad-apercu').hidden) fermerApercu();
  if (ev.key === '/' && !ev.target.closest('input, textarea, select') && $('#ad-cherche')) { ev.preventDefault(); $('#ad-cherche').focus(); }
});
if (demarrerInstallation()) { route(); if (jeton()) preparerEcrans(); }
