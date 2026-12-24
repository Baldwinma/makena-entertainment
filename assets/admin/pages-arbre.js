// Écran « Pages » : arbre du site. Une branche s'ouvre en hauteur, la page choisie est marquée, la recherche ouvre
// les branches et surligne ; clavier : flèches, Début, Fin, Entrée. Branches ouvertes mémorisées.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { jourMois } from './ventes-pieces.js';
import { echanger } from './mouvement.js';
import { ranger, compteEnfants, plur, dateCourte } from './pages-ranger.js';
import { picto, deplier, statutDe } from './pages-pieces.js';

etendre({
  ar_g_site: ['Site', 'Site'], ar_g_destinations: ['Destinations', 'Destinations'], ar_g_voyages: ['Voyages', 'Trips'], ar_g_autres: ['Pages et formulaires', 'Pages and forms'], ar_g_archive: ['Archivées', 'Archived'],
  ar_f_tout: ['Toutes', 'All'], ar_f_attente: ['À publier', 'To publish'], ar_f_publie: ['En ligne', 'Live'], ar_f_archive: ['Archivées', 'Archived'],
  ar_resultats: ['{n} pages', '{n} pages'], ar_resultat_1: ['1 page', '1 page'],
  ar_rien: ['Aucune page ne correspond.', 'No page matches.'], ar_effacer: ['Effacer la recherche et le filtre', 'Clear search and filter'],
  ar_ouvrir: ['Afficher le contenu de {x}', 'Show what is in {x}'],
  ar_ajout_soiree: ['Ajouter une soirée', 'Add a party'], ar_ajout_voyage: ['Ajouter un voyage', 'Add a trip'], ar_ajout_destination: ['Ajouter une destination', 'Add a destination'],
  ar_aide_clavier: ['Flèches haut et bas pour parcourir, droite et gauche pour ouvrir ou fermer, Entrée pour choisir.', 'Up and down arrows to browse, right and left to open or close, Enter to choose.'],
  ar_chercher: ['Chercher une page', 'Search pages'],
});

const MEMO = 'mk-pages-ouverts';
const GROUPES = ['site', 'destinations', 'voyages', 'autres'];
export const FILTRES = ['tout', 'attente', 'publie', 'archive'];
const AJOUT = { destinations: ['festival', 'ar_ajout_destination'], voyages: ['voyage', 'ar_ajout_voyage'] };
const sansAccents = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const lireMemo = () => { try { return new Set(JSON.parse(localStorage.getItem(MEMO) || '[]')); } catch { return new Set(); } };
const ecrireMemo = s => { try { localStorage.setItem(MEMO, JSON.stringify([...s])); } catch { /* stockage plein ou bloqué */ } };

/** Texte avec la recherche surlignée (<mark>), sans innerHTML. */
function surligner(texte, q) {
  const s = String(texte || ''), i = q ? sansAccents(s).indexOf(q) : -1;
  return i < 0 ? [s] : [s.slice(0, i), el('mark', { texte: s.slice(i, i + q.length) }), s.slice(i + q.length)];
}

/** Nombre de pages par filtre (la partie commune à toutes les pages n'en est pas une). */
export function comptesDe(pages) {
  const c = { tout: 0, attente: 0, publie: 0, archive: 0 };
  for (const p of pages) if (p.id !== 'commun') { c.tout++; c[statutDe(p)]++; }
  return c;
}

/**
 * pages : liste de admin-site ; etat : { q, statut } gardé entre deux visites ; surCreer({ modele, depuis, parent }) ;
 * courante : page marquée ; surChoisir(id) : clic simple (sinon le lien ouvre l'éditeur) ; surFiltre() : recherche ou filtre changé.
 * Le nœud rendu porte .cherche (champ), .dessiner(sens), .majPage(id), .montrer(id).
 */
export function arbrePages({ pages, etat, surCreer, courante = null, surChoisir = null, surFiltre = () => {} }) {
  const ouverts = lireMemo();
  const auj = new Date().toISOString().slice(0, 10);
  const groupes = ranger(pages), parId = new Map(pages.map(p => [p.id, p]));
  /* page courante (panneau de l'éditeur) : ses dossiers parents ouverts, sans toucher à ce qui est retenu */
  const parents = (liste, id) => { for (const n of liste) { if (n.page.id === id) return []; const r = parents(n.enfants, id); if (r) return [n.page.id, ...r]; } return null; };
  for (const id of (courante && parents(Object.values(groupes).flat(), courante)) || []) ouverts.add(id);
  const archives = pages.filter(p => p.id !== 'commun' && statutDe(p) === 'archive').map(page => ({ page, enfants: [] }));

  const cherche = el('input', { id: 'mka-cherche', class: 'vz-cherche', type: 'search', placeholder: t('ar_chercher'), 'aria-label': t('ar_chercher'), autocomplete: 'off', spellcheck: 'false', value: etat.q || '', 'aria-describedby': 'mka-arbre-aide' });
  const resultats = el('p', { class: 'vz-s pg-res', 'data-ad-resultats': true, role: 'status' });
  const effacer = () => { cherche.value = ''; etat.q = ''; etat.statut = 'tout'; surFiltre(); dessiner(0); cherche.focus(); };
  const rien = el('div', { class: 'pg-rien', 'data-ad-rien': true, hidden: true }, el('p', { texte: t('ar_rien') }), el('button', { type: 'button', class: 'vz-bt', texte: t('ar_effacer'), onclick: effacer }));
  const cadre = el('div', { class: 'pg-arbre', 'data-ad-arbre': true });

  /** À droite du nom : ce qui attend, sinon la date ou ce que contient la branche. */
  const droite = p => {
    const s = statutDe(p);
    if (s === 'attente') return el('span', { class: 'pg-att', 'data-ad-attente': true, texte: t('ar_f_attente') });
    if (s === 'archive') return el('span', { texte: t('pg_archivee') });
    return p.date ? el('span', { texte: p.date < auj ? dateCourte(p.date) : jourMois(p.date) }) : null;
  };
  const ligne = (n, q, ouvert) => {
    const p = n.page, compte = n.enfants.length ? el('span', { class: 'pg-compte', 'data-ad-compte': true, texte: compteEnfants(n) }) : null;
    const bascule = { type: 'button', 'data-ad-basculer': p.id, 'aria-expanded': String(ouvert), 'aria-controls': 'mka-enf-' + p.id };
    if (p.virtuel) return el('div', { class: 'pg-ligne' }, el('button', { ...bascule, class: 'pg-ouv pg-ouv--nom' }, picto('droite'), el('span', { class: 'pg-t', 'data-ad-titre': true, texte: p.titre }), compte));
    const parAdresse = q && !sansAccents(p.titre).includes(q);
    return el('div', { class: 'pg-ligne', 'data-ad-ligne': p.id },
      n.enfants.length ? el('button', { ...bascule, class: 'pg-ouv', 'aria-label': t('ar_ouvrir', { x: p.titre }) }, picto('droite')) : null,
      el('a', { class: 'pg-nom', href: '#/page/' + encodeURIComponent(p.id), 'aria-current': p.id === courante ? 'page' : null },
        el('span', { class: 'pg-t', 'data-ad-titre': true }, ...surligner(p.titre, q), parAdresse && p.chemin ? el('small', {}, ...surligner(p.chemin, q)) : null),
        el('span', { class: 'pg-d' }, compte, droite(p))));
  };

  /* garde un nœud si lui ou un descendant passe la recherche et le filtre ; rend null sinon */
  const noeud = (n, q, f, haut) => {
    const p = n.page, filtre = !!q || f !== 'tout';
    const passe = !p.virtuel && (!q || sansAccents(`${p.titre} ${p.chemin || ''} ${p.id}`).includes(q)) && (f === 'tout' ? statutDe(p) !== 'archive' || !!q : statutDe(p) === f);
    const enfants = n.enfants.map(e => noeud(e, q, f)).filter(Boolean);
    if (!passe && !enfants.length) return null;
    const ouvert = enfants.length > 0 && (filtre || ouverts.has(p.id));
    const ajout = !filtre && p.modele === 'festival' ? el('li', { class: 'pg-ajout' }, el('button', { type: 'button', class: 'vz-lien', 'data-ad-ajout-soiree': p.id, texte: t('ar_ajout_soiree'),
      onclick: () => surCreer({ modele: 'evenement', parent: p.id, depuis: n.enfants.find(e => e.page.modele === 'evenement')?.page.id }) })) : null;
    return el('li', { class: 'pg-noeud' + (haut ? ' pg-noeud--haut' : '') + (passe ? '' : ' pg-noeud--contexte'), 'data-ad-noeud': n.enfants.length ? p.id : null }, ligne(n, q, ouvert),
      n.enfants.length ? el('ul', { class: 'pg-enf', id: 'mka-enf-' + p.id, role: 'list', hidden: !ouvert }, ...enfants, ajout) : null);
  };
  const groupe = (g, items, action) => el('section', { class: 'pg-gr', 'data-ad-groupe': g, 'aria-labelledby': 'mka-g-' + g },
    el('div', { class: 'pg-gr-t' }, el('h2', { class: 'pg-gr-n', id: 'mka-g-' + g, texte: t('ar_g_' + g) }), action || null), el('ul', { role: 'list' }, ...items));

  /** sens : null = sans animation (frappe dans la recherche) ; -1, 0, 1 = d'où arrive la nouvelle liste. */
  function dessiner(sens = null) {
    const q = sansAccents(etat.q.trim()), f = etat.statut || 'tout', filtre = !!q || f !== 'tout';
    const blocs = GROUPES.map(g => {
      const items = groupes[g].map(n => noeud(n, q, f, true)).filter(Boolean);
      const [modele, cle] = AJOUT[g] || [];
      return items.length ? groupe(g, items, modele && !filtre ? el('button', { type: 'button', class: 'vz-lien', 'data-ad-ajout-groupe': modele, texte: t(cle), onclick: () => surCreer({ modele }) }) : null) : null;
    }).filter(Boolean);
    /* pages retirées du site : à part, tout en bas */
    if (!filtre && archives.length) blocs.push(groupe('archive', archives.map(n => el('li', { class: 'pg-noeud pg-noeud--haut' }, ligne(n, '', false)))));
    const contenu = [...blocs, rien];
    rien.hidden = blocs.length > 0;
    if (sens === null) remplir(cadre, ...contenu); else echanger(cadre, sens, ...contenu);
    const n = cadre.querySelectorAll('.pg-noeud:not(.pg-noeud--contexte) > [data-ad-ligne]').length;
    resultats.textContent = filtre && blocs.length ? plur(n, 'ar_resultat_1', 'ar_resultats') : '';
  }

  const basculeDe = id => cadre.querySelector(`[data-ad-basculer="${CSS.escape(id)}"]`);
  const basculer = (id, ouvrir) => {
    const b = basculeDe(id), v = ouvrir ?? b?.getAttribute('aria-expanded') !== 'true';
    if (!b || v === (b.getAttribute('aria-expanded') === 'true')) return;
    b.setAttribute('aria-expanded', String(v));
    deplier(document.getElementById(b.getAttribute('aria-controls')), v);
    if (!etat.q && (etat.statut || 'tout') === 'tout') { if (v) ouverts.add(id); else ouverts.delete(id); ecrireMemo(ouverts); }
  };
  function marquer(id) {
    courante = id;
    cadre.querySelectorAll('a.pg-nom[aria-current]').forEach(x => x.removeAttribute('aria-current'));
    cadre.querySelector(`[data-ad-ligne="${CSS.escape(id)}"] > a.pg-nom`)?.setAttribute('aria-current', 'page');
  }
  cadre.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ad-basculer]');
    if (b) return basculer(b.dataset.adBasculer);
    const a = ev.target.closest('a.pg-nom');
    /* un clic simple choisit la page (Ctrl ou Cmd-clic garde l'ouverture de l'éditeur) */
    if (!a || !surChoisir || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    marquer(a.closest('[data-ad-ligne]').dataset.adLigne);
    if (basculeDe(courante)) basculer(courante, true);
    surChoisir(courante, a);
  });

  /* clavier : les lignes visibles forment une liste ; droite et gauche ouvrent ou ferment la branche */
  const visibles = () => [...cadre.querySelectorAll('[data-ad-ligne] > a.pg-nom')].filter(a => a.offsetParent);
  const aller = (a, d) => { const l = visibles(), c = l[Math.max(0, Math.min(l.length - 1, l.indexOf(a) + d))]; c?.focus(); c?.scrollIntoView({ block: 'nearest' }); };
  cadre.addEventListener('keydown', ev => {
    const a = ev.target.closest('a.pg-nom');
    if (!a || !['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowRight', 'ArrowLeft'].includes(ev.key)) return;
    ev.preventDefault();
    const id = a.closest('[data-ad-ligne]').dataset.adLigne;
    if (ev.key === 'ArrowDown') aller(a, 1);
    else if (ev.key === 'ArrowUp') { if (visibles()[0] === a) cherche.focus(); else aller(a, -1); }
    else if (ev.key === 'Home') visibles()[0]?.focus();
    else if (ev.key === 'End') visibles().at(-1)?.focus();
    else if (basculeDe(id)) basculer(id, ev.key === 'ArrowRight');
    else if (ev.key === 'ArrowLeft') a.closest('.pg-enf')?.closest('.pg-noeud')?.querySelector(':scope > [data-ad-ligne] > a')?.focus();
  });
  cherche.addEventListener('keydown', ev => { if (ev.key === 'ArrowDown') { ev.preventDefault(); visibles()[0]?.focus(); } });
  cherche.addEventListener('input', () => { etat.q = cherche.value; surFiltre(); dessiner(); });
  dessiner();

  return Object.assign(el('div', { class: 'pg-arbre-z' }, el('p', { class: 'mka-cache', id: 'mka-arbre-aide', texte: t('ar_aide_clavier') }), resultats, cadre), {
    cherche, dessiner, marquer,
    /** L'état d'une page a changé (publiée, brouillon) : seule sa ligne bouge. */
    majPage(id) {
      const d = cadre.querySelector(`[data-ad-ligne="${CSS.escape(id)}"] .pg-d`), p = parId.get(id);
      if (d && p) echanger(d, 0, d.querySelector('[data-ad-compte]'), droite(p));
    },
  });
}
