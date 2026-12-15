// Écran « Pages » sur téléphone (maquette « Dossiers en cascade ») : dossiers Site, Destinations, Voyages,
// Pages et formulaires (+ À publier, Archivées s'il y en a), un sous-dossier par destination ou voyage,
// fil d'Ariane et retour. Dossier courant retenu le temps de la session (retour depuis l'éditeur).
// La recherche affiche l'arbre filtré (même module que sur PC).
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { arbrePages, ranger, statutDe, compteEnfants, dateCourte } from './pages-arbre.js';

etendre({
  dos_recents: ['Modifiées récemment', 'Recently edited'],
  dos_retour: ['Retour au dossier précédent', 'Back to the previous folder'],
  dos_dossiers: ['Dossiers', 'Folders'],
  dos_pages: ['{n} pages', '{n} pages'], dos_page_1: ['1 page', '1 page'],
  dos_fil: ['Emplacement', 'Location'],
});

const MEMO = 'mk-pages-dossier';
const lirePile = () => { try { const v = JSON.parse(sessionStorage.getItem(MEMO) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const ecrirePile = v => { try { sessionStorage.setItem(MEMO, JSON.stringify(v)); } catch { /* stockage bloqué */ } };
const AJOUT = { destinations: ['festival', 'ar_ajout_destination'], voyages: ['voyage', 'ar_ajout_voyage'] };

/** Garde l'arbre sans les pages archivées (elles ont leur dossier) ; un dossier virtuel vide disparaît. */
function sansArchives(liste) {
  return liste.flatMap(n => {
    const enfants = sansArchives(n.enfants);
    if (n.page.virtuel) return enfants.length ? [{ ...n, enfants }] : [];
    if (statutDe(n.page) === 'archive') return [];
    return [{ ...n, enfants }];
  });
}
const nbPages = liste => liste.reduce((s, n) => s + (n.page.virtuel ? 0 : 1) + nbPages(n.enfants), 0);
const plurPages = n => t(n === 1 ? 'dos_page_1' : 'dos_pages', { n });

/**
 * Mêmes entrées que arbrePages : pages, heure, etat ({ q, statut }), surCreer, courante, surChoisir.
 */
export function dossiersPages({ pages, heure, etat, surCreer, courante = null, surChoisir = null }) {
  const g = ranger(pages);
  const racines = ['site', 'destinations', 'voyages', 'autres'].map(id => ({ id, titre: t('ar_g_' + id), enfants: sansArchives(g[id]) }));
  const plat = filtre => pages.filter(p => p.id !== 'commun' && filtre(p)).map(page => ({ page, enfants: [] }));
  const archives = plat(p => statutDe(p) === 'archive');
  /* « À publier » : la vue d'ensemble au-dessus les liste déjà (pas de dossier en double) */
  if (archives.length) racines.push({ id: 'archive', titre: t('ar_f_archive'), enfants: archives });

  /* dossiers par identifiant (racines et nœuds qui ont des enfants) */
  const dossiers = new Map();
  const indexer = (liste, groupe) => liste.forEach(n => { if (n.enfants.length) { dossiers.set(n.page.id, { id: n.page.id, titre: n.page.titre, noeud: n, groupe }); indexer(n.enfants, groupe); } });
  for (const r of racines) { dossiers.set(r.id, { id: r.id, titre: r.titre, enfants: r.enfants, groupe: r.id }); indexer(r.enfants, r.id); }

  let pile = lirePile().filter(id => dossiers.has(id));
  const racine = el('div', { class: 'ad-dos', 'data-ad-dossiers': true });

  const ligne = n => {
    const p = n.page;
    const s = statutDe(p);
    const sous = [p.date ? dateCourte(p.date) : null, t('modeles.' + p.modele)].filter(Boolean).join(' · ');
    return el('li', {}, el('div', { class: 'ad-arbre-ligne ad-dos-ligne', 'data-ad-ligne': p.id },
      el('a', { class: 'ad-arbre-lien', href: '#/page/' + encodeURIComponent(p.id), 'aria-current': p.id === courante ? 'page' : null },
        el('span', { class: 'ad-arbre-type ad-arbre-type--' + p.modele, 'aria-hidden': 'true' }),
        el('span', { class: 'ad-arbre-textes' }, el('span', { class: 'ad-arbre-titre', texte: p.titre }), el('span', { class: 'ad-arbre-sous', texte: sous })),
        s === 'attente' ? el('span', { class: 'ad-statut ad-statut--brouillon', texte: t('ar_f_attente') }) : null,
        el('span', { class: 'ad-dos-chevron', 'aria-hidden': 'true', texte: '›' }))));
  };
  const dossier = (id, titre, compte, groupe) => el('li', {}, el('button', { type: 'button', class: 'ad-dos-dossier', 'data-ad-dossier': id, onclick: () => ouvrir([...pile, id]) },
    el('span', { class: 'ad-dos-carre ad-dos-carre--' + groupe, 'aria-hidden': 'true' }),
    el('span', { class: 'ad-dos-nom', texte: titre }),
    el('span', { class: 'ad-dos-compte', texte: compte }),
    el('span', { class: 'ad-dos-chevron', 'aria-hidden': 'true', texte: '›' })));
  /* un nœud avec enfants s'ouvre comme un dossier ; sinon c'est une page */
  const element = (n, groupe) => (n.enfants.length ? dossier(n.page.id, n.page.titre, compteEnfants(n), groupe) : ligne(n));

  function accueil() {
    const cherche = el('input', { id: 'ad-cherche', type: 'search', placeholder: t('chercher_aide'), autocomplete: 'off', spellcheck: 'false', value: '' });
    cherche.addEventListener('input', () => { if (cherche.value.trim()) recherche(cherche.value); });
    const recents = pages.filter(p => p.maj && p.id !== 'commun' && statutDe(p) !== 'archive').sort((a, b) => String(b.maj).localeCompare(String(a.maj))).slice(0, 3);
    remplir(racine,
      el('div', { class: 'ad-champ ad-champ--cherche' }, el('label', { for: 'ad-cherche', texte: t('chercher') }), cherche),
      el('ul', { class: 'ad-dos-liste', role: 'list' }, ...racines.map(r => dossier(r.id, r.titre, plurPages(nbPages(r.enfants)), r.id))),
      recents.length ? el('section', { class: 'ad-dos-recents', 'data-ad-recents': true, 'aria-labelledby': 'ad-dos-recents-t' },
        el('h2', { id: 'ad-dos-recents-t', class: 'ad-dos-st', texte: t('dos_recents') }),
        el('ul', { class: 'ad-dos-liste', role: 'list' }, ...recents.map(page => ligne({ page, enfants: [] })))) : null);
  }

  function vueDossier() {
    const d = dossiers.get(pile.at(-1));
    const n = d.noeud;
    const contenu = n ? [...(n.page.virtuel ? [] : [ligne({ page: n.page, enfants: [] })]), ...n.enfants.map(e => element(e, d.groupe))] : d.enfants.map(e => element(e, d.groupe));
    const [modele, cle] = (!n && AJOUT[d.id]) || [];
    const ajout = modele
      ? el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-dos-ajout', 'data-ad-ajout-groupe': modele, onclick: () => surCreer({ modele }) }, '+ ' + t(cle))
      : n?.page.modele === 'festival'
        ? el('button', { type: 'button', class: 'ad-bt ad-bt--discret ad-dos-ajout', 'data-ad-ajout-soiree': n.page.id, onclick: () => surCreer({ modele: 'evenement', parent: n.page.id, depuis: n.enfants.find(e => e.page.modele === 'evenement')?.page.id }) }, '+ ' + t('ar_ajout_soiree'))
        : null;
    const fil = [t('pages'), ...pile.slice(0, -1).map(id => dossiers.get(id).titre)];
    remplir(racine,
      el('div', { class: 'ad-dos-tete' },
        el('button', { type: 'button', class: 'ad-bt ad-bt--icone ad-dos-retour', 'data-ad-dos-retour': true, 'aria-label': t('dos_retour'), onclick: () => ouvrir(pile.slice(0, -1)) }, el('span', { 'aria-hidden': 'true', texte: '‹' })),
        el('div', { class: 'ad-dos-tete-t' },
          el('nav', { class: 'ad-dos-fil', 'data-ad-dos-fil': true, 'aria-label': t('dos_fil') }, ...fil.flatMap((x, i) => [i ? el('span', { 'aria-hidden': 'true', texte: '›' }) : null,
            el('button', { type: 'button', class: 'ad-dos-fil-bt', texte: x, onclick: () => ouvrir(pile.slice(0, i)) })])),
          el('h2', { class: 'ad-dos-titre', 'data-ad-dos-titre': true, texte: d.titre }))),
      el('ul', { class: 'ad-dos-liste', role: 'list' }, ...contenu),
      ajout);
  }

  function recherche(q) {
    const e = { ...etat, q, statut: 'tout' };
    const arbre = arbrePages({ pages, heure, etat: e, surCreer, courante, surChoisir });
    remplir(racine, el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--discret ad-dos-quitter', 'data-ad-dos-quitter-recherche': true, onclick: () => ouvrir(pile) }, '‹ ' + t('dos_dossiers')), arbre);
    const c = racine.querySelector('#ad-cherche');
    c.addEventListener('input', () => { if (!c.value.trim()) ouvrir(pile); });
    c.focus();
    c.setSelectionRange(c.value.length, c.value.length);
  }

  function ouvrir(nouvelle) {
    const avant = pile.length;
    pile = nouvelle;
    ecrirePile(pile);
    if (pile.length) vueDossier(); else accueil();
    if (racine.isConnected && pile.length !== avant) (racine.querySelector('[data-ad-dos-retour]') || racine.querySelector('[data-ad-dossier]'))?.focus({ preventScroll: true });
  }

  /* une page choisie : la fiche s'ouvre (écran à fiche) ; Ctrl/Cmd-clic garde l'ouverture de l'éditeur */
  if (surChoisir) racine.addEventListener('click', ev => {
    const a = ev.target.closest('[data-ad-dossiers] .ad-dos-ligne a.ad-arbre-lien');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    courante = a.closest('[data-ad-ligne]').dataset.adLigne;
    racine.querySelectorAll('a.ad-arbre-lien[aria-current]').forEach(x => x.removeAttribute('aria-current'));
    a.setAttribute('aria-current', 'page');
    surChoisir(courante);
  });

  ouvrir(pile);
  return racine;
}
