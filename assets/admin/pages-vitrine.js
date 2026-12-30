// Écran « Pages » au téléphone : les vraies pages dans des cadres de téléphone qu'on fait glisser, rangées par rayon ;
// sous le cadre du milieu, son état et ses actions ; dessous, une pellicule de toutes les pages. Chaque cadre montre
// d'abord une petite page dessinée (photo et titre), puis la vraie page, sans ses scripts : celle du milieu et ses voisines.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { onglets, echanger } from './mouvement.js';
import { jourMois } from './ventes-pieces.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { ranger, rayons, compteEnfants, dateCourte } from './pages-ranger.js';
import { picto, statutDe, etatClair, deplier, immobile } from './pages-pieces.js';
import { enAttente } from './pages-apercu.js';

etendre({
  vi_rayons: ['Rayons du site', 'Parts of the site'], vi_destinations: ['Destinations', 'Destinations'], vi_voyages: ['Voyages', 'Trips'], vi_pages: ['Site', 'Site'], vi_infos: ['Infos', 'Info'],
  vi_modifier: ['Modifier la page', 'Edit page'], vi_modifier_1: ['Modifier', 'Edit'], vi_publier: ['Publier', 'Publish'], vi_soirees: ['Soirées', 'Parties'], vi_sejours: ['Séjours', 'Trips'], vi_contenu: ['Réservation', 'Booking'],
  vi_options: ['Adresse, sections, versions', 'Address, sections, versions'], vi_voir: ['Voir en ligne', 'View live'],
  vi_changer: ['Changer de page', 'Change page'], vi_montrer: ['Montrer {x}', 'Show {x}'], vi_ouvrir: ['Options de {x}', '{x} options'],
  vi_attente: ['{n} pages à publier', '{n} pages to publish'], vi_attente_1: ['1 page à publier', '1 page to publish'],
});

const LARGEUR = 390, PAUSE = 130, RIEN = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
/* en-tête, menu et pied : montrés sur l'accueil */
const adresse = p => p.chemin || (p.id === 'commun' ? '/' : null);
/* la page est figée : pas de mouvement, et seulement son début (le reste ne se voit pas dans le cadre) */
const FIGE = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important}html{overflow:hidden}main>:nth-child(n+6){display:none!important}';

/** HTML de la page prêt pour un cadre : sans script, sans vidéo, sans les images du bas ; comptes à rebours remplis. */
export function figer(html, maintenant = Date.now()) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,video,iframe,noscript,link[rel=preload],link[rel=manifest]').forEach(x => x.remove());
  d.querySelectorAll('img[loading=lazy]').forEach(x => { x.removeAttribute('srcset'); x.setAttribute('src', RIEN); x.alt = ''; });
  d.querySelectorAll('.ln').forEach(x => x.classList.add('on')); /* titre de l'accueil : ses lignes sont allumées par son script */
  for (const c of d.querySelectorAll('[data-cible]')) {
    const r = Math.max(0, Date.parse(c.dataset.cible) - maintenant) / 1000, v = { d: r / 86400, h: r / 3600 % 24, m: r / 60 % 60, s: r % 60 };
    if (r > 0) for (const b of c.querySelectorAll('[data-u]')) if (b.dataset.u in v) b.textContent = String(Math.floor(v[b.dataset.u])).padStart(2, '0');
  }
  const s = d.createElement('style'); s.textContent = FIGE; d.head.append(s);
  return '<!DOCTYPE html>' + d.documentElement.outerHTML;
}

/** Petite page dessinée : photo si la page en a une, titre. */
const dessin = p => el('span', { class: 'pg-vi-d', 'aria-hidden': 'true' }, p.photo ? el('img', { src: p.photo, alt: '', loading: 'lazy', decoding: 'async', onerror: ev => ev.target.remove() }) : null, el('b', { texte: p.titre }));

/** Forme de la vitrine pendant le chargement de la liste. */
export const squeletteVitrine = () => el('div', { class: 'pg-vi-sq', role: 'status', 'aria-busy': 'true', 'aria-label': t('chargement') }, ...['a', 'b', 'c'].map(c => el('span', { class: 'mka-sq-b pg-vi-sq-' + c })));

/** etat : gardé entre deux visites ({ rayon, page }) ; publier(page, bouton) ; surChoisir(id) ouvre la fiche. Porte .placer() et .maj(). */
export function vitrine({ pages, etat, jeton, publier, surCreer, surChoisir, ouvrir = () => null }) {
  const liste = rayons(ranger(pages)), html = new Map(); /* pages déjà lues, le temps de l'écran */
  const auj = new Date().toISOString().slice(0, 10);
  let rayon = liste.find(r => r.cle === etat.rayon) || liste[0], ici = null, attente = 0;
  const piste = el('div', { class: 'pg-vi-p', role: 'group', id: 'pg-vi-p', 'data-pg-piste': true, tabindex: '-1' });
  const infos = el('div', { class: 'pg-vi-i', 'data-pg-ici': '', 'aria-live': 'polite' });
  const film = el('div', { class: 'pg-vi-f', 'data-pg-film': true });
  const alerte = el('button', { type: 'button', class: 'pg-vi-a', 'data-pg-alerte': true, onclick: () => document.querySelector('[data-apercu=pages]')?.scrollIntoView({ behavior: immobile() ? 'auto' : 'smooth', block: 'start' }) });
  const noeudDe = id => rayon.noeuds.find(n => n.page.id === id), cartes = () => [...piste.children];
  const barre = onglets({ liste: liste.map(r => ({ cle: r.cle, nom: t('vi_' + r.cle) })), actif: rayon.cle, titre: t('vi_rayons'), panneau: 'pg-vi-p', attr: 'data-pg-rayon', surChoix: (c, sens) => changer(c, null, sens) });

  /* ── vraies pages ── */
  const vider = c => { c.vue = null; c.querySelector('iframe')?.remove(); };
  async function lire(page) {
    const r = await fetch(adresse(page) + '?apercu=1', { headers: { Authorization: `Bearer ${jeton()}` } });
    if (!r.ok) throw new Error(String(r.status));
    return figer(await r.text());
  }
  async function charger(carte) {
    const page = noeudDe(carte?.dataset.pgCarte)?.page;
    if (!page || !adresse(page) || carte.vue) return;
    const tour = carte.vue = {}; /* vidé puis rempli à nouveau pendant la lecture : seul le dernier tour pose son cadre */
    try {
      /* la lecture elle-même est gardée : jamais deux demandes pour la même page */
      if (!html.has(page.id)) html.set(page.id, lire(page).catch(e => { html.delete(page.id); throw e; }));
      const texte = await html.get(page.id);
      if (!carte.isConnected || carte.vue !== tour) return;
      /* aucun script dans ce cadre (pas de allow-scripts) ; même origine : les polices du site s'y chargent */
      const f = el('iframe', { sandbox: 'allow-same-origin', tabindex: '-1', 'aria-hidden': 'true', title: page.titre });
      const e = carte.firstElementChild, k = e.clientWidth / LARGEUR;
      Object.assign(f.style, { width: LARGEUR + 'px', height: Math.ceil(e.clientHeight / k) + 'px', transform: `scale(${k})` });
      f.addEventListener('load', () => f.classList.add('pg-tel-la'));
      f.srcdoc = texte; e.append(f);
    } catch (e) { if (carte.vue === tour) carte.vue = null; console.error('aperçu :', page.id, e.message); /* la page dessinée reste */ }
  }
  /* le milieu d'abord, puis ses voisines ; les cadres loin de l'écran sont vidés */
  async function remplirCadres() {
    const l = cartes(), i = l.findIndex(c => c.dataset.pgCarte === ici);
    l.forEach((c, j) => { if (Math.abs(i - j) > 2) vider(c); });
    await charger(l[i]);
    if (l[i]?.isConnected && l[i].dataset.pgCarte === ici) await Promise.all([charger(l[i + 1]), charger(l[i - 1])]);
  }

  /* ── sous le cadre ── */
  function enfants(n) {
    /* la destination est déjà dans le titre du panneau */
    const p = n.page, court = x => { const i = x.lastIndexOf(' · '); return i > 0 && x.slice(i + 3).startsWith(p.titre) ? x.slice(0, i) : x; };
    const rang = e => el('li', {}, el('a', { href: '#/page/' + encodeURIComponent(e.page.id), 'data-pg-enfant': e.page.id, onclick: ev => { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); surChoisir(e.page.id); } },
      el('b', { texte: court(e.page.titre) }), statutDe(e.page) === 'attente' ? el('span', { class: 'pg-att', texte: t('ar_f_attente') }) : e.page.date ? el('span', { texte: e.page.date < auj ? dateCourte(e.page.date) : jourMois(e.page.date) }) : null, picto('droite')));
    const passes = n.enfants.find(e => e.page.virtuel), suite = passes && el('ul', { class: 'pg-vi-e', role: 'list', hidden: true }, ...passes.enfants.map(rang));
    const plus = passes && el('button', { type: 'button', class: 'vz-lien', 'data-pg-passes': true, 'aria-expanded': 'false', texte: `${passes.page.titre} (${passes.enfants.length})`, onclick: () => { const v = plus.getAttribute('aria-expanded') !== 'true'; plus.setAttribute('aria-expanded', String(v)); deplier(suite, v); } });
    ouvrirPanneau({ titre: p.titre, sous: compteEnfants(n), cle: 'enfants-' + p.id },
      p.modele === 'festival' ? el('button', { type: 'button', class: 'vz-bt', 'data-ad-ajout-soiree': p.id, texte: t('ar_ajout_soiree'), onclick: () => surCreer({ modele: 'evenement', parent: p.id, depuis: n.enfants.find(e => e.page.modele === 'evenement')?.page.id }) }) : null,
      p.modele === 'voyages' ? el('button', { type: 'button', class: 'vz-bt', 'data-ad-ajout-groupe': 'voyage', texte: t('ar_ajout_voyage'), onclick: () => surCreer({ modele: 'voyage' }) }) : null, ouvrir(p),
      el('ul', { class: 'pg-vi-e', role: 'list' }, ...n.enfants.filter(e => !e.page.virtuel).map(rang)), plus, suite);
  }
  function peindre(sens = null) {
    const n = noeudDe(ici);
    if (!n) return;
    const p = n.page, s = statutDe(p), a = n.enfants.length > 0;
    const modifier = el('a', { class: 'vz-bt' + (s === 'attente' ? '' : ' pg-vi-m'), href: '#/page/' + encodeURIComponent(p.id), 'data-pg-editer': true, texte: t(s === 'attente' ? 'vi_modifier_1' : 'vi_modifier') });
    const bt = s === 'attente' ? el('button', { type: 'button', class: 'vz-bt pg-vi-m', 'data-pg-vi-publier': true, texte: t('vi_publier'), onclick: () => publier(p, bt) }) : null;
    const contenu = [el('h2', { texte: p.titre }),
      el('p', { class: 'pg-vi-s' }, el('b', { class: 'pg-etat pg-etat--' + s, texte: etatClair(p) }), a ? el('span', { texte: compteEnfants(n) }) : null),
      el('div', { class: 'pg-vi-b' }, bt, modifier, a ? el('button', { type: 'button', class: 'vz-bt', 'data-pg-enfants': p.id, 'aria-haspopup': 'dialog', texte: t(p.modele === 'festival' ? 'vi_soirees' : p.modele === 'voyages' ? 'vi_sejours' : 'vi_contenu'), onclick: () => enfants(n) }) : null),
      el('div', { class: 'pg-vi-l' }, el('button', { type: 'button', class: 'vz-lien', 'data-pg-options': true, 'aria-haspopup': 'dialog', texte: t('vi_options'), onclick: () => surChoisir(p.id) }),
        p.chemin && p.statut === 'publie' ? el('a', { class: 'vz-lien', href: p.chemin, target: '_blank', rel: 'noopener', 'data-pg-voir': true, texte: t('vi_voir') }) : null)];
    infos.dataset.pgIci = p.id;
    if (sens === null) remplir(infos, ...contenu); else echanger(infos, sens, ...contenu);
  }
  function marquer(id, sens = null) {
    if (!noeudDe(id)) return;
    ici = etat.page = id; etat.rayon = rayon.cle;
    for (const c of cartes()) { const oui = c.dataset.pgCarte === id, nom = noeudDe(c.dataset.pgCarte).page.titre; c.classList.toggle('est-ici', oui); c.setAttribute('aria-label', t(oui ? 'vi_ouvrir' : 'vi_montrer', { x: nom })); if (oui) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); }
    for (const b of film.children) { const oui = b.dataset.pgFilm === id; b.classList.toggle('est-ici', oui); if (oui) film.scrollTo({ left: b.offsetLeft - (film.clientWidth - b.offsetWidth) / 2, behavior: sens === null || immobile() ? 'auto' : 'smooth' }); }
    peindre(sens);
  }

  /* ── glisser ── */
  const milieu = c => c.offsetLeft + c.offsetWidth / 2 - piste.clientWidth / 2;
  const aller = (c, doux = true) => piste.scrollTo({ left: milieu(c), behavior: doux && !immobile() ? 'smooth' : 'auto' });
  let image = 0;
  piste.addEventListener('scroll', () => {
    if (!image) image = requestAnimationFrame(() => {
      image = 0;
      const l = cartes(); if (!l.length || !piste.clientWidth) return;
      const x = piste.scrollLeft, c = l.reduce((a, b) => (Math.abs(milieu(b) - x) < Math.abs(milieu(a) - x) ? b : a));
      if (c.dataset.pgCarte !== ici) marquer(c.dataset.pgCarte, Math.sign(l.indexOf(c) - l.findIndex(y => y.dataset.pgCarte === ici)));
    });
    clearTimeout(attente); attente = setTimeout(remplirCadres, PAUSE);
  }, { passive: true });
  piste.addEventListener('click', ev => { const c = ev.target.closest('[data-pg-carte]'); if (!c) return; if (c.dataset.pgCarte === ici) surChoisir(ici); else aller(c); });
  piste.addEventListener('keydown', ev => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key], l = cartes(), c = d && l[l.findIndex(x => x.dataset.pgCarte === ici) + d];
    if (c) { ev.preventDefault(); aller(c); c.focus({ preventScroll: true }); }
  });

  function changer(cle, id = null, sens = null) {
    rayon = liste.find(r => r.cle === cle) || rayon;
    const x = rayon.noeuds.map(n => el('button', { type: 'button', class: 'pg-vi-c', 'data-pg-carte': n.page.id }, el('span', { class: 'pg-vi-e2' }, dessin(n.page))));
    if (sens === null) remplir(piste, ...x); else echanger(piste, sens, ...x);
    marquer(id && noeudDe(id) ? id : rayon.premier, sens); placer();
  }
  function placer() {
    const c = cartes().find(x => x.dataset.pgCarte === ici);
    if (!c || !piste.clientWidth) return;
    aller(c, false); clearTimeout(attente); attente = setTimeout(remplirCadres, 0);
  }
  function maj() { const n = enAttente(pages).length; alerte.hidden = !n; alerte.textContent = t(n === 1 ? 'vi_attente_1' : 'vi_attente', { n }); peindre(); }

  film.append(...liste.flatMap(r => (r.noeuds.length > 2 ? [...r.noeuds.slice(1), r.noeuds[0]] : r.noeuds).map(n => el('button', { type: 'button', 'data-pg-film': n.page.id, 'aria-label': t('vi_montrer', { x: n.page.titre }), onclick: () => {
    if (r === rayon) return aller(cartes().find(c => c.dataset.pgCarte === n.page.id));
    const sens = Math.sign(liste.indexOf(r) - liste.indexOf(rayon)); barre.choisir(r.cle); changer(r.cle, n.page.id, sens);
  } }, dessin(n.page), el('small', { texte: n.page.titre })))));
  const bloc = el('div', { class: 'pg-vi', 'data-pg-vitrine': true }, alerte, barre, piste, infos, el('h2', { class: 'pg-vi-h', texte: t('vi_changer') }), film);
  changer(rayon.cle, etat.page); maj();
  let large = 0;
  new ResizeObserver(() => { if (piste.clientWidth && piste.clientWidth !== large) { const avant = large; large = piste.clientWidth; if (avant) cartes().forEach(vider); placer(); } }).observe(piste);
  return Object.assign(bloc, { placer, maj });
}
