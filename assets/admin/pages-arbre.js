// Écran « Pages » : arbre (Site, Destinations › soirées et guides, Voyages › séjours › réservations, Autres pages),
// recherche qui ouvre les branches et surligne, filtres de statut avec compteurs, clavier (flèches, Entrée),
// ajout direct d'une soirée sous sa destination, lien « Voir » des pages en ligne. Branches ouvertes mémorisées.
import { t, etendre, langue } from './i18n.js';
import { el, remplir } from './dom.js';

etendre({
  ar_g_site: ['Site', 'Site'], ar_g_destinations: ['Destinations', 'Destinations'], ar_g_voyages: ['Voyages', 'Trips'], ar_g_autres: ['Pages et formulaires', 'Pages and forms'],
  ar_f_tout: ['Toutes', 'All'], ar_f_attente: ['À publier', 'To publish'], ar_f_publie: ['En ligne', 'Live'], ar_f_archive: ['Archivées', 'Archived'],
  ar_filtres: ['Filtrer par statut', 'Filter by status'],
  ar_resultats: ['{n} pages', '{n} pages'], ar_resultat_1: ['1 page', '1 page'],
  ar_rien: ['Aucune page ne correspond.', 'No page matches.'], ar_effacer: ['Effacer la recherche et les filtres', 'Clear search and filters'],
  ar_soirees: ['{n} soirées', '{n} parties'], ar_soiree_1: ['1 soirée', '1 party'], ar_guides: ['{n} guides', '{n} guides'], ar_guide_1: ['1 guide', '1 guide'],
  ar_sejours: ['{n} séjours', '{n} trips'], ar_sejour_1: ['1 séjour', '1 trip'], ar_resas: ['{n} réservations', '{n} bookings'], ar_resa_1: ['1 réservation', '1 booking'],
  ar_ouvrir: ['Afficher le contenu de {x}', 'Show what is in {x}'],
  ar_ajout_soiree: ['Ajouter une soirée', 'Add a party'], ar_ajout_voyage: ['Ajouter un voyage', 'Add a trip'], ar_ajout_destination: ['Ajouter une destination', 'Add a destination'],
  ar_voir: ['Voir en ligne', 'View live'], ar_voir_aria: ['Voir {x} sur le site (nouvel onglet)', 'View {x} on the site (new tab)'],
  ar_sans_destination: ['Soirées sans destination', 'Parties without a destination'], ar_passee: ['Passée', 'Past'],
  ar_passes_ev: ['Événements passés', 'Past events'], ar_passes_vo: ['Voyages passés', 'Past trips'],
  ar_aide_clavier: ['Flèches haut et bas pour parcourir, droite et gauche pour ouvrir ou fermer, Entrée pour modifier.', 'Up and down arrows to browse, right and left to open or close, Enter to edit.'],
});

const MEMO = 'mk-pages-ouverts';
const GROUPES = ['site', 'destinations', 'voyages', 'autres'];
const sansAccents = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plur = (n, un, plusieurs) => t(n === 1 ? un : plusieurs, { n });
const lireMemo = () => { try { return new Set(JSON.parse(localStorage.getItem(MEMO) || '[]')); } catch { return new Set(); } };
const ecrireMemo = s => { try { localStorage.setItem(MEMO, JSON.stringify([...s])); } catch { /* stockage plein ou bloqué */ } };
export const dateCourte = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(langue === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Texte avec la recherche surlignée (<mark>), sans innerHTML. */
function surligner(texte, q) {
  const s = String(texte || '');
  if (!q) return [s];
  const i = sansAccents(s).indexOf(q);
  if (i < 0) return [s];
  return [s.slice(0, i), el('mark', { texte: s.slice(i, i + q.length) }), s.slice(i + q.length)];
}

export const statutDe = p => (p.statut === 'archive' ? 'archive' : p.statut === 'brouillon' || p.brouillon ? 'attente' : 'publie');

/** Range les pages : { site, destinations, voyages, autres } ; chaque nœud { page, enfants }. */
export function ranger(pages) {
  const parId = new Map(pages.map(p => [p.id, { page: p, enfants: [] }]));
  const parDate = (a, b) => String(a.page.date || '9999').localeCompare(String(b.page.date || '9999')) || a.page.titre.localeCompare(b.page.titre);
  const g = { site: [], destinations: [], voyages: [], autres: [] };
  const orphelines = [];
  for (const n of parId.values()) {
    const p = n.page, parent = p.parent && parId.get(p.parent);
    if (parent && parent !== n) { parent.enfants.push(n); continue; }
    if (p.modele === 'accueil' || p.modele === 'commun') g.site.push(n);
    else if (p.modele === 'festival') g.destinations.push(n);
    else if (p.modele === 'voyages' || p.modele === 'voyage' || p.modele === 'reservation') g.voyages.push(n);
    else if (p.modele === 'evenement' || p.modele === 'guide') orphelines.push(n);
    else g.autres.push(n);
  }
  for (const n of parId.values()) n.enfants.sort((a, b) => (a.page.modele === 'guide') - (b.page.modele === 'guide') || parDate(a, b));
  g.site.sort((a, b) => (b.page.id === 'accueil') - (a.page.id === 'accueil'));
  g.destinations.sort(parDate);
  g.autres.sort((a, b) => a.page.modele.localeCompare(b.page.modele) || a.page.titre.localeCompare(b.page.titre));
  if (orphelines.length) g.destinations.push({ page: { id: 'sans-destination', titre: t('ar_sans_destination'), modele: 'groupe', virtuel: true }, enfants: orphelines.sort(parDate) });
  /* ce qui est passé va dans un sous-dossier replié, en dernier ; rien à ranger sous un parent déjà passé */
  const auj = new Date().toISOString().slice(0, 10);
  const passe = n => !n.page.virtuel && (n.page.fin || n.page.date) && (n.page.fin || n.page.date) < auj;
  const plier = (liste, id, cle) => {
    const vieux = liste.filter(passe);
    if (!vieux.length) return liste;
    return [...liste.filter(n => !passe(n)), { page: { id: 'passes-' + id, titre: t(cle), modele: 'groupe', virtuel: true }, enfants: vieux }];
  };
  for (const n of parId.values()) if (!passe(n) && n.enfants.length) n.enfants = plier(n.enfants, n.page.id, n.page.modele === 'voyages' ? 'ar_passes_vo' : 'ar_passes_ev');
  g.destinations = plier(g.destinations, 'destinations', 'ar_passes_ev');
  g.voyages = plier(g.voyages, 'voyages', 'ar_passes_vo');
  return g;
}

export function compteEnfants(n) {
  const c = m => n.enfants.filter(x => x.page.modele === m).length;
  const parts = [];
  if (c('evenement')) parts.push(plur(c('evenement'), 'ar_soiree_1', 'ar_soirees'));
  if (c('guide')) parts.push(plur(c('guide'), 'ar_guide_1', 'ar_guides'));
  if (c('voyage')) parts.push(plur(c('voyage'), 'ar_sejour_1', 'ar_sejours'));
  if (c('reservation')) parts.push(plur(c('reservation'), 'ar_resa_1', 'ar_resas'));
  return parts.join(' · ') || String(n.enfants.length);
}

/**
 * pages : liste de admin-site (id, modele, chemin, titre, statut, brouillon, maj, par, parent, date) ;
 * etat : { q, statut } gardé entre deux visites ; surCreer({ modele, depuis }) ouvre la création.
 */
export function arbrePages({ pages, heure, etat, surCreer, courante = null, surChoisir = null }) {
  const ouverts = lireMemo();
  const auj = new Date().toISOString().slice(0, 10);
  const groupes = ranger(pages);
  /* page courante (tiroir de l'éditeur) : ses dossiers parents ouverts, sans toucher à ce qui est retenu */
  const parents = (liste, id) => { for (const n of liste) { if (n.page.id === id) return []; const r = parents(n.enfants, id); if (r) return [n.page.id, ...r]; } return null; };
  for (const id of (courante && parents(Object.values(groupes).flat(), courante)) || []) ouverts.add(id);
  const reelles = pages.filter(p => p.id !== 'commun');
  const comptes = { tout: reelles.length, attente: 0, publie: 0, archive: 0 };
  for (const p of reelles) comptes[statutDe(p)]++;

  const cherche = el('input', { id: 'ad-cherche', type: 'search', placeholder: t('chercher_aide'), autocomplete: 'off', spellcheck: 'false', value: etat.q || '', 'aria-describedby': 'ad-arbre-aide' });
  const resultats = el('p', { class: 'ad-meta ad-arbre-res', 'data-ad-resultats': true, role: 'status' });
  const filtres = el('div', { class: 'ad-arbre-filtres', role: 'group', 'aria-label': t('ar_filtres') },
    ...['tout', 'attente', 'publie', 'archive'].map(f => el('button', { type: 'button', class: 'ad-arbre-filtre', 'data-ad-filtre': f, 'aria-pressed': String((etat.statut || 'tout') === f) },
      el('span', { texte: t('ar_f_' + f) }), el('span', { class: 'ad-arbre-n', texte: String(comptes[f]) }))));
  const rien = el('div', { class: 'ad-arbre-rien', 'data-ad-rien': true, hidden: true },
    el('p', { texte: t('ar_rien') }),
    el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('ar_effacer'), onclick: () => { cherche.value = ''; etat.q = ''; etat.statut = 'tout'; dessiner(); cherche.focus(); } }));
  const cadre = el('div', { class: 'ad-cadre ad-arbre' });

  /* une ligne : lien vers l'éditeur (cible principale), puis statuts, date de mise à jour, « Voir » et bascule */
  const ligne = (n, q, profondeur, ouvert) => {
    const p = n.page;
    const sous = [p.chemin, p.date ? dateCourte(p.date) : null].filter(Boolean).join(' · ') || t('modeles.' + p.modele);
    const passee = p.date && p.date < auj;
    const lien = p.virtuel
      ? el('span', { class: 'ad-arbre-lien ad-arbre-lien--groupe' }, el('span', { class: 'ad-arbre-titre', texte: p.titre }))
      : el('a', { class: 'ad-arbre-lien', href: '#/page/' + encodeURIComponent(p.id), 'aria-current': p.id === courante ? 'page' : null },
        el('span', { class: 'ad-arbre-type ad-arbre-type--' + p.modele, 'aria-hidden': 'true' }),
        el('span', { class: 'ad-arbre-textes' },
          el('span', { class: 'ad-arbre-titre' }, ...surligner(p.titre, q)),
          el('span', { class: 'ad-arbre-sous ad-mono' }, ...surligner(sous, q))));
    const s = statutDe(p);
    const badges = p.virtuel ? null : el('span', { class: 'ad-statuts' },
      p.statut !== 'publie' ? el('span', { class: 'ad-statut ad-statut--' + p.statut, texte: t(p.statut) }) : null,
      p.brouillon && p.statut !== 'brouillon' ? el('span', { class: 'ad-statut ad-statut--brouillon', 'data-ad-attente': true, texte: t('modifs_attente') }) : null,
      passee && s !== 'archive' ? el('span', { class: 'ad-statut ad-statut--passe', texte: t('ar_passee') }) : null);
    const voir = p.chemin && p.statut === 'publie'
      ? el('a', { class: 'ad-arbre-voir', href: p.chemin, target: '_blank', rel: 'noopener', title: t('ar_voir'), 'aria-label': t('ar_voir_aria', { x: p.titre }) }, el('span', { 'aria-hidden': 'true', texte: '↗' }))
      : null;
    const bascule = n.enfants.length ? el('button', { type: 'button', class: 'ad-arbre-bascule', 'data-ad-basculer': p.id, 'aria-expanded': String(ouvert), 'aria-controls': 'ad-enf-' + p.id, 'aria-label': t('ar_ouvrir', { x: p.titre }) },
      el('span', { class: 'ad-arbre-compte', 'data-ad-compte': true, texte: compteEnfants(n) }), el('span', { class: 'ad-arbre-chevron', 'aria-hidden': 'true' })) : null;
    return el('div', { class: 'ad-arbre-ligne' + (s === 'archive' ? ' ad-arbre-ligne--archive' : ''), 'data-ad-ligne': p.virtuel ? null : p.id, style: `--prof:${profondeur}` },
      lien, badges, p.maj ? el('span', { class: 'ad-meta ad-arbre-maj', texte: `${heure(p.maj)}${p.par ? ' · ' + p.par : ''}` }) : null, voir, bascule);
  };

  /* garde un nœud si lui ou un descendant passe la recherche et le filtre ; rend null sinon */
  const noeud = (n, q, f, profondeur) => {
    const p = n.page;
    const passe = !p.virtuel && (!q || sansAccents(`${p.titre} ${p.chemin || ''} ${p.id}`).includes(q)) && (f === 'tout' ? statutDe(p) !== 'archive' || !!q : statutDe(p) === f);
    const enfants = n.enfants.map(e => noeud(e, q, f, profondeur + 1)).filter(Boolean);
    if (!passe && !enfants.length) return null;
    const cherche = !!q || f !== 'tout';
    const ouvert = n.enfants.length > 0 && (cherche ? enfants.length > 0 : ouverts.has(p.id));
    const ajout = !cherche && p.modele === 'festival'
      ? el('li', { class: 'ad-arbre-ajout', style: `--prof:${profondeur + 1}` }, el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret', 'data-ad-ajout-soiree': p.id, onclick: () => surCreer({ modele: 'evenement', parent: p.id, depuis: n.enfants.find(e => e.page.modele === 'evenement')?.page.id }) }, '+ ' + t('ar_ajout_soiree')))
      : null;
    const sousListe = n.enfants.length ? el('ul', { class: 'ad-arbre-enfants', id: 'ad-enf-' + p.id, role: 'list', hidden: !ouvert }, ...enfants, ajout) : null;
    return el('li', { class: 'ad-arbre-noeud' + (passe ? '' : ' ad-arbre-noeud--contexte'), 'data-ad-noeud': n.enfants.length ? p.id : null }, ligne(n, q, profondeur, ouvert), sousListe);
  };

  const ajoutGroupe = { destinations: ['festival', 'ar_ajout_destination'], voyages: ['voyage', 'ar_ajout_voyage'] };
  function dessiner() {
    const q = sansAccents(etat.q.trim());
    const f = etat.statut || 'tout';
    filtres.querySelectorAll('[data-ad-filtre]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.adFiltre === f)));
    const blocs = GROUPES.map(g => {
      const items = groupes[g].map(n => noeud(n, q, f, 0)).filter(Boolean);
      if (!items.length) return null;
      const [modele, cle] = ajoutGroupe[g] || [];
      return el('section', { class: 'ad-arbre-groupe', 'data-ad-groupe': g, 'aria-labelledby': 'ad-g-' + g },
        el('div', { class: 'ad-arbre-gtete' }, el('h2', { id: 'ad-g-' + g, texte: t('ar_g_' + g) }),
          modele && !q && f === 'tout' ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret', 'data-ad-ajout-groupe': modele, onclick: () => surCreer({ modele }) }, '+ ' + t(cle)) : null),
        el('ul', { class: 'ad-arbre-liste', role: 'list' }, ...items));
    }).filter(Boolean);
    remplir(cadre, ...blocs, rien);
    const n = cadre.querySelectorAll('.ad-arbre-noeud:not(.ad-arbre-noeud--contexte) > [data-ad-ligne]').length;
    rien.hidden = blocs.length > 0;
    resultats.textContent = q || f !== 'tout' ? plur(n, 'ar_resultat_1', 'ar_resultats') : '';
  }

  const basculer = (id, ouvrir) => {
    const b = cadre.querySelector(`[data-ad-basculer="${CSS.escape(id)}"]`);
    if (!b) return;
    const liste = document.getElementById(b.getAttribute('aria-controls'));
    const v = ouvrir ?? b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(v));
    liste.hidden = !v;
    liste.classList.toggle('ad-arbre-enfants--ouvre', v);
    if (!etat.q && (etat.statut || 'tout') === 'tout') { if (v) ouverts.add(id); else ouverts.delete(id); ecrireMemo(ouverts); }
  };
  cadre.addEventListener('click', ev => { const b = ev.target.closest('[data-ad-basculer]'); if (b) basculer(b.dataset.adBasculer); });
  /* écran à fiche : un clic simple choisit la page (Ctrl/Cmd-clic garde l'ouverture de l'éditeur) */
  if (surChoisir) cadre.addEventListener('click', ev => {
    const a = ev.target.closest('a.ad-arbre-lien');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    courante = a.closest('[data-ad-ligne]').dataset.adLigne;
    cadre.querySelectorAll('a.ad-arbre-lien[aria-current]').forEach(x => x.removeAttribute('aria-current'));
    a.setAttribute('aria-current', 'page');
    surChoisir(courante);
  });

  /* clavier : les lignes visibles forment une liste ; droite/gauche ouvrent ou ferment la branche */
  const visibles = () => [...cadre.querySelectorAll('[data-ad-ligne] > a.ad-arbre-lien')].filter(a => a.offsetParent);
  const aller = (a, d) => { const l = visibles(); const i = l.indexOf(a); const c = l[Math.max(0, Math.min(l.length - 1, i + d))]; c?.focus(); c?.scrollIntoView({ block: 'nearest' }); };
  cadre.addEventListener('keydown', ev => {
    const a = ev.target.closest('a.ad-arbre-lien');
    if (!a) return;
    const id = a.closest('[data-ad-ligne]').dataset.adLigne;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); aller(a, 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (visibles()[0] === a) cherche.focus(); else aller(a, -1); }
    else if (ev.key === 'Home' || ev.key === 'End') { ev.preventDefault(); const l = visibles(); (ev.key === 'Home' ? l[0] : l.at(-1))?.focus(); }
    else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      const b = cadre.querySelector(`[data-ad-basculer="${CSS.escape(id)}"]`);
      if (b) { ev.preventDefault(); basculer(id, ev.key === 'ArrowRight'); }
      else if (ev.key === 'ArrowLeft') { const parent = a.closest('.ad-arbre-enfants')?.closest('.ad-arbre-noeud')?.querySelector(':scope > [data-ad-ligne] > a'); if (parent) { ev.preventDefault(); parent.focus(); } }
    }
  });
  cherche.addEventListener('keydown', ev => { if (ev.key === 'ArrowDown') { ev.preventDefault(); visibles()[0]?.focus(); } });
  cherche.addEventListener('input', () => { etat.q = cherche.value; dessiner(); });
  filtres.addEventListener('click', ev => { const b = ev.target.closest('[data-ad-filtre]'); if (b) { etat.statut = b.dataset.adFiltre; dessiner(); } });
  dessiner();

  return el('div', { class: 'ad-arbre-ecran' },
    el('div', { class: 'ad-arbre-outils' },
      el('div', { class: 'ad-champ ad-champ--cherche' }, el('label', { for: 'ad-cherche' }, t('chercher'), el('kbd', { texte: '/' })), cherche),
      filtres),
    el('p', { class: 'ad-aide ad-arbre-aide', id: 'ad-arbre-aide', texte: t('ar_aide_clavier') }),
    resultats, cadre);
}
