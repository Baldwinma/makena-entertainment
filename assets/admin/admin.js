// Admin du site : connexion, liste des pages (#/), éditeur d'une page (#/page/<id>), aperçu du brouillon.
import { remplir, bloquerFond } from './dom.js';
import { icone } from './nav.js';
import { t, lib, langue, changerLangue } from './i18n.js';
import { creerFormulaire } from './formulaire.js';
import { apercuDirect } from './apercu-direct.js';
import { ouvrirCreation } from './creer.js';
import { afficherBillets } from './billets.js';
import { afficherComptes } from './comptes.js';
import { blocHistorique } from './historique.js';
import { afficherScan, quitterScan, extraireCode } from './scan.js';
import { afficherVentes } from './ventes.js';
import { afficherImages } from './images-ecran.js';
import { afficherAmbassadeurs } from './ambassadeurs.js';
import { afficherReglages } from './reglages.js';
import { apercuPages } from './pages-apercu.js';

const JETON = 'makena_admin_token';
const API = '/.netlify/functions/admin-site';
const PAR_PAGE = 25;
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
let filtre = { q: '', type: '', page: 0 };

const jeton = () => { try { return localStorage.getItem(JETON); } catch { return null; } };
/** Identité lue dans le jeton (le serveur vérifie chaque droit ; ceci ne sert qu'à montrer les bons écrans). */
function moi() {
  try { const p = JSON.parse(atob(jeton().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return { nom: p.username, role: p.role || 'proprietaire' }; } catch { return { nom: '', role: '' }; }
}
const PEUT = { proprietaire: ['pages', 'images', 'billets', 'scan', 'ventes', 'ambassadeurs', 'reglages', 'comptes'], editeur: ['pages', 'images'], accueil: ['scan'] };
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
/* ───────── Coque : tiroir à gauche (ordinateur, se replie en rail) ; onglets en bas + « Plus » (mobile) ───────── */
const ECRANS = ['pages', 'billets', 'ventes', 'scan', 'images', 'ambassadeurs', 'reglages', 'comptes'];
const LIEN = { pages: '#/', images: '#/images', billets: '#/billets', ventes: '#/ventes', scan: '#/scan', ambassadeurs: '#/ambassadeurs', reglages: '#/reglages', comptes: '#/comptes' };
const NOM = { pages: 'pages', images: 'images', billets: 'bi_nav', ventes: 'ventes', scan: 'scan', ambassadeurs: 'ambassadeurs', reglages: 'reglages', comptes: 'comptes' };
const RAIL = 'mk-admin-rail';
const enRail = () => { try { return localStorage.getItem(RAIL) === '1'; } catch { return false; } };
function deconnecter() { if (!peutQuitter()) return; try { localStorage.removeItem(JETON); } catch { /* rien */ } sale = false; fermerFeuille(); afficherConnexion(); }
function lienEcran(k, i) {
  return el('a', { href: LIEN[k], 'data-ad-ecran': k, class: i >= 4 ? 'ad-nav-sup' : null, title: t(NOM[k]), 'aria-current': ecranCourant() === k ? 'page' : null }, icone(k), el('span', { class: 'ad-nav-t', texte: t(NOM[k]) }));
}
function coque() {
  document.documentElement.lang = langue;
  $('.ad-saut').textContent = t('saut');
  document.body.classList.add('ad-avec-nav');
  document.body.classList.toggle('ad-rail', enRail());
  const tete = $('.ad-tete');
  tete.hidden = false;
  const ecrans = ECRANS.filter(peut);
  const courantSup = ecrans.indexOf(ecranCourant()) >= 4;
  const replier = el('button', { type: 'button', class: 'ad-replier', 'data-ad-replier': true, 'aria-expanded': String(!enRail()), 'aria-label': t('nav_replier'), title: t('nav_replier'), onclick: () => {
    const r = !document.body.classList.contains('ad-rail');
    document.body.classList.toggle('ad-rail', r); replier.setAttribute('aria-expanded', String(!r));
    try { localStorage.setItem(RAIL, r ? '1' : '0'); } catch { /* rien */ }
  } }, icone('replier'));
  remplir(tete,
    el('div', { class: 'ad-marque' }, el('a', { class: 'ad-logo', href: ACCUEIL[moi().role] || '#/', 'aria-label': 'Makena ' + t('admin') }, el('span', { class: 'ad-logo-m', 'aria-hidden': 'true', texte: 'M' }), el('span', { class: 'ad-logo-t' }, el('span', { texte: 'Makena' }), el('span', { class: 'ad-logo-s', texte: t('admin') }))), replier),
    el('nav', { class: 'ad-nav', 'aria-label': t('admin') }, ...ecrans.map(lienEcran),
      el('button', { type: 'button', class: 'ad-nav-plus' + (courantSup ? ' ad-on' : ''), 'data-ad-plus': true, 'aria-haspopup': 'dialog', onclick: ouvrirFeuille }, icone('plus'), el('span', { class: 'ad-nav-t', texte: t('nav_plus') }))),
    el('div', { class: 'ad-tete-pied' }, boutonsLangue(),
      el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-sortir', 'data-ad-sortir': true, title: t('deconnexion'), onclick: deconnecter }, icone('sortir'), el('span', { class: 'ad-nav-t', texte: t('deconnexion') }))),
  );
}
/* Feuille « Plus » (mobile) : écrans restants, langue, déconnexion */
let retourFeuille = null;
function ouvrirFeuille() {
  const f = $('#ad-feuille');
  retourFeuille = document.activeElement;
  const ecrans = ECRANS.filter(peut).slice(4);
  remplir(f, el('div', { class: 'ad-feuille-corps' },
    el('div', { class: 'ad-feuille-tete' }, el('h2', { id: 'ad-feuille-t', texte: t('nav_plus') }), el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-bt--icone', 'aria-label': t('nav_fermer'), onclick: fermerFeuille }, icone('fermer'))),
    ecrans.length ? el('nav', { class: 'ad-feuille-nav', 'aria-label': t('admin') }, ...ecrans.map(k => el('a', { href: LIEN[k], 'aria-current': ecranCourant() === k ? 'page' : null, onclick: fermerFeuille }, icone(k), el('span', { texte: t(NOM[k]) })))) : null,
    el('div', { class: 'ad-feuille-pied' }, boutonsLangue(), el('button', { type: 'button', class: 'ad-bt', texte: t('deconnexion'), onclick: deconnecter }))));
  f.hidden = false;
  requestAnimationFrame(() => f.classList.add('ad-ouvert'));
  bloquerFond(true);
  f.querySelector('button').focus();
}
function fermerFeuille() {
  const f = $('#ad-feuille');
  if (!f || f.hidden) return;
  f.classList.remove('ad-ouvert'); f.hidden = true; f.replaceChildren();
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
    err,
    el('button', { type: 'submit', class: 'ad-bt ad-bt--principal ad-bt--plein', texte: t('se_connecter') }),
    boutonsLangue(),
  );
  form.addEventListener('input', () => { err.textContent = ''; });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bt = form.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const r = await fetch('/.netlify/functions/admin-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: form.username.value, password: form.password.value }) });
      const d = await r.json().catch(() => ({}));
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
  main.className = 'ad-main';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('pages') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let d;
  try { d = await api('?action=liste'); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, afficherListe); } finally { main.removeAttribute('aria-busy'); }
  annoncer('');
  const pages = d.pages.map(p => ({ ...p, titre: p.id === 'commun' ? t('commun_titre') : p.titre })).sort((a, b) => (b.id === 'accueil') - (a.id === 'accueil') || a.titre.localeCompare(b.titre));
  const types = [...new Set(pages.map(p => p.modele))].sort();
  const corps = el('tbody');
  const pied = el('div', { class: 'ad-pagination' });
  const cherche = el('input', { id: 'ad-cherche', type: 'search', placeholder: t('chercher_aide'), autocomplete: 'off', value: filtre.q });
  const type = el('select', { id: 'ad-type' }, el('option', { value: '', texte: t('tous') }), ...types.map(m => el('option', { value: m, texte: t('modeles.' + m) })));
  type.value = filtre.type;

  const dessiner = () => {
    const q = filtre.q.trim().toLowerCase();
    const vus = pages.filter(p => (!filtre.type || p.modele === filtre.type) && (!q || `${p.titre} ${p.chemin || ''} ${p.id}`.toLowerCase().includes(q)));
    const n = Math.max(1, Math.ceil(vus.length / PAR_PAGE));
    filtre.page = Math.min(filtre.page, n - 1);
    const tranche = vus.slice(filtre.page * PAR_PAGE, (filtre.page + 1) * PAR_PAGE);
    remplir(corps, ...(tranche.length ? tranche.map(p => el('tr', { 'data-ad-ligne': p.id },
      el('th', { scope: 'row' }, el('a', { href: '#/page/' + encodeURIComponent(p.id), class: 'ad-lien-ligne' }, el('span', {}, el('span', { texte: p.titre }), el('span', { class: 'ad-ligne-sous ad-mono', texte: p.chemin || t('modeles.' + p.modele) })), el('span', { class: 'ad-chevron', 'aria-hidden': 'true', texte: '›' }))),
      el('td', { class: 'ad-mono', texte: p.chemin || '—' }),
      el('td', { texte: t('modeles.' + p.modele) }),
      el('td', { class: 'ad-statuts' }, el('span', { class: 'ad-statut ad-statut--' + p.statut, texte: t(p.statut) }), p.brouillon && p.statut !== 'brouillon' ? el('span', { class: 'ad-statut ad-statut--brouillon', 'data-ad-attente': true, texte: t('modifs_attente') }) : null),
      el('td', { class: 'ad-meta', texte: p.maj ? `${heure(p.maj)}${p.par ? ' · ' + p.par : ''}` : t('jamais') }),
    )) : [el('tr', {}, el('td', { colspan: 5, class: 'ad-vide', texte: t('aucune') }))]));
    const debut = vus.length ? filtre.page * PAR_PAGE + 1 : 0;
    remplir(pied, 
      el('p', { class: 'ad-meta', texte: `${debut}–${filtre.page * PAR_PAGE + tranche.length} ${t('sur')} ${vus.length}` }),
      el('div', { class: 'ad-pag-bts' },
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit', disabled: filtre.page === 0, texte: t('precedent'), onclick: () => { filtre.page--; dessiner(); } }),
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit', disabled: filtre.page >= n - 1, texte: t('suivant'), onclick: () => { filtre.page++; dessiner(); } })),
    );
  };
  cherche.addEventListener('input', () => { filtre.q = cherche.value; filtre.page = 0; dessiner(); });
  type.addEventListener('change', () => { filtre.type = type.value; filtre.page = 0; dessiner(); });
  dessiner();
  remplir(main, 
    el('div', { class: 'ad-titre ad-titre--actions' }, el('h1', { texte: t('pages') }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ad-creer': true, texte: t('cr_bouton'), onclick: async () => {
        const id = await ouvrirCreation({ pages, versionIndex: d.versionIndex, api });
        if (id) location.hash = '#/page/' + encodeURIComponent(id);
      } })),
    el('p', { class: 'ad-sous', texte: t('liste_texte') }),
    apercuPages(pages, heure),
    el('div', { class: 'ad-outils' },
      el('div', { class: 'ad-champ ad-champ--cherche' }, el('label', { for: 'ad-cherche' }, t('chercher'), el('kbd', { texte: '/' })), cherche),
      el('div', { class: 'ad-champ' }, el('label', { for: 'ad-type', texte: t('type') }), type)),
    el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--pages' },
      el('thead', {}, el('tr', {}, ...['col_titre', 'col_adresse', 'col_type', 'col_statut', 'col_maj'].map((k, i) => el('th', { scope: 'col', 'aria-sort': i === 0 ? 'ascending' : null, texte: t(k) })))),
      corps)),
    pied,
  );
}

/* ───────── Éditeur d'une page (formulaire) ───────── */
async function afficherPage(id, { restaurer = null } = {}) {
  coque();
  main.className = 'ad-main ad-main--form';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('p', { class: 'ad-sous', texte: t('chargement') }));
  let d;
  try { d = await api('?action=page&id=' + encodeURIComponent(id)); } catch (e) { main.removeAttribute('aria-busy'); remplir(main, el('a', { href: '#/', class: 'ad-retour', 'data-ad-retour': true, texte: '‹ ' + t('retour') })); return signaler(e, () => afficherPage(id)); } finally { main.removeAttribute('aria-busy'); }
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
  const f = creerFormulaire(d.schema, restaurer || d.contenu, { surChangement: () => { sale = true; changements++; direct?.maj(); }, liens: d.liens || [], references: d.references || {} });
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

  const bt = (cle, classe, faire) => (boutons[cle] = el('button', { type: 'button', class: 'ad-bt ' + classe, 'data-ad-action': cle, texte: t(cle === 'brouillon' ? 'enregistrer' : cle), onclick: faire }));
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

  remplir(main, 
    el('a', { href: '#/', class: 'ad-retour', 'data-ad-retour': true, texte: '‹ ' + t('retour') }),
    el('div', { class: 'ad-titre' }, el('h1', { texte: nom })),
    el('p', { class: 'ad-meta-ligne' }, source, el('span', { class: 'ad-meta', texte: t('modeles.' + d.page.modele) }),
      d.page.chemin ? el('a', { href: d.page.chemin, target: '_blank', rel: 'noopener', class: 'ad-mono', texte: d.page.chemin + ' ↗' }) : null),
    el('div', { class: 'ad-edit' }, sommaire(f.element), el('div', { class: 'ad-edit-corps' }, f.element, plus)),
    el('div', { class: 'ad-barre' }, ...Object.values(boutons)),
    direct?.panneau,
  );
  direct?.demarrer();
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    try { localStorage.removeItem(REPRISE + id); } catch { /* rien */ }
    afficherPage(id, { restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}

/** Sommaire des sections du formulaire (colonne de gauche sur grand écran). */
function sommaire(form) {
  const liens = [...form.querySelectorAll(':scope > .ad-section')].map((s, i) => {
    s.id = 'sec-' + (i + 1);
    const titre = s.querySelector(':scope > h2, :scope > fieldset > legend')?.textContent || '';
    return el('li', {}, el('a', { href: '#' + s.id, 'data-som': true, texte: titre, onclick: ev => { ev.preventDefault(); s.scrollIntoView({ block: 'start' }); s.querySelector('input, textarea, select, button')?.focus({ preventScroll: true }); } }));
  });
  return el('nav', { class: 'ad-som', 'aria-label': t('sections') }, el('p', { class: 'ad-som-t', texte: t('sections') }), el('ol', {}, ...liens));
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
  return 'pages';
}
let navigation = 0;
/** Vrai tant que l'écran ouvert à l'appel est toujours l'écran affiché. */
const gardien = () => { const n = navigation; return () => n === navigation; };
const JAMAIS = () => new Promise(() => {});
function route() {
  formCourant = null;
  navigation++;
  fermerApercu();
  quitterScan();
  if (!jeton()) return afficherConnexion();
  const billetLu = new URLSearchParams(location.search).get('ticket');
  if (billetLu && peut('scan')) { history.replaceState(null, '', location.pathname + '#/scan'); return afficherScanAvec(extraireCode(billetLu)); }
  const ecran = ecranCourant();
  if (!peut(ecran)) {
    if (ecran === 'pages' && !location.hash.replace(/^#\/?/, '')) { location.replace(ACCUEIL[moi().role] || '#/'); return; }
    coque(); annoncer('');
    main.className = 'ad-main';
    return remplir(main, el('h1', { texte: t('admin') }), el('p', { class: 'ad-sous', 'data-ad-refus': true, texte: t('pas_acces') }));
  }
  const m = location.hash.match(/^#\/page\/(.+)$/);
  if (m) return afficherPage(decodeURIComponent(m[1]));
  if (ecran === 'billets') { coque(); return afficherBillets(main, { api, fonction, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }); }
  if (ecran === 'scan') return afficherScanAvec('');
  if (ecran === 'ventes') { coque(); annoncer(''); return afficherVentes(main, { fonction, annoncer, signaler }); }
  if (ecran === 'images') { coque(); annoncer(''); return afficherImages(main, { annoncer }); }
  if (ecran === 'ambassadeurs') { coque(); annoncer(''); return afficherAmbassadeurs(main, { fonction, annoncer, signaler, actif: gardien() }); }
  if (ecran === 'reglages') { coque(); annoncer(''); return afficherReglages(main, { api, heure, actif: gardien(), annoncer, signaler, reprises, surChangement: v => { sale = v !== false; } }, location.hash.split('/')[2] || 'sejours'); }
  if (ecran === 'comptes') { coque(); annoncer(''); return afficherComptes(main, { api, annoncer, signaler, moi: moi().nom }); }
  return afficherListe();
}
function afficherScanAvec(code) { coque(); annoncer(''); return afficherScan(main, { fonction, signaler, heure, actif: gardien() }, { codeInitial: code }); }
window.addEventListener('hashchange', () => {
  if (sale && !window.confirm(t('quitter'))) { history.replaceState(null, '', hashPrecedent); return; }
  sale = false; hashPrecedent = location.hash; route(); window.scrollTo(0, 0);
});
document.addEventListener('click', ev => {
  const a = ev.target.closest('[data-ad-retour]');
  if (a && sale && !window.confirm(t('quitter'))) ev.preventDefault();
  else if (a) sale = false;
});
window.addEventListener('beforeunload', ev => { if (sale) { ev.preventDefault(); ev.returnValue = ''; } });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && !$('#ad-feuille').hidden) { fermerFeuille(); return; }
  if (ev.key === 'Escape' && !$('#ad-apercu').hidden) fermerApercu();
  if (ev.key === '/' && !ev.target.closest('input, textarea, select') && $('#ad-cherche')) { ev.preventDefault(); $('#ad-cherche').focus(); }
});
route();
