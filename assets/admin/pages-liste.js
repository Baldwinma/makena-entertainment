// Écran « Pages » : pages à publier en tête, arbre du site dessous, fiche de la page choisie (colonne à droite sur
// ordinateur, panneau du bas au téléphone), filtre par état, création, reprise des textes du site.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { tete, echanger } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau, quitterPanneau } from './ventes-panneau.js';
import { nombre } from './ventes-pieces.js';
import { ouvrirCreation } from './creer.js';
import { ouvrirVoyage } from './voyage-form.js';
import { blocOuvrir } from './pages-ouvrir.js';
import { apercuPages } from './pages-apercu.js';
import { arbrePages, comptesDe, FILTRES } from './pages-arbre.js';
import { plur } from './pages-ranger.js';
import { publierEtDire } from './pages-publier.js';
import { fichePage } from './pages-fiche.js';
import { rond, confirmer, picto, deplier } from './pages-pieces.js';
import { vitrine, squeletteVitrine } from './pages-vitrine.js';

etendre({
  pl_filtrer: ['Filtrer les pages', 'Filter pages'], pl_quelles: ['Quelles pages', 'Which pages'], pl_retirer: ['Retirer le filtre {x}', 'Remove the {x} filter'],
  pl_chercher: ['Chercher dans toutes les pages', 'Search all pages'], pl_vitrine: ['Revenir aux aperçus', 'Back to previews'],
  pl_reprise_x: ['Met à jour les pages restées à un ancien texte. Les textes écrits ici ne changent pas.', 'Updates pages still showing an old text. Texts written here stay as they are.'],
  pl_reprise_t: ['Mettre à jour {x} dans {p} ?', 'Update {x} in {p}?'], pl_reprise_d: ['Les textes écrits dans l’admin et les réglages ne changent pas. L’ancienne version reste dans l’historique.', 'Texts written in the admin and settings stay as they are. The old version stays in the history.'],
  pl_reprise_oui: ['Mettre à jour', 'Update'],
});

export const nommer = pages => pages.map(p => ({ ...p, titre: p.id === 'commun' ? t('commun_titre') : p.titre }));
/** Assez large pour montrer la fiche à côté de l'arbre. */
const large = () => matchMedia('(min-width: 1024px)').matches;

/** ctx : { main, api, jeton, heure, annoncer, signaler, filtre } ; filtre = { q, statut, choisie } gardé entre deux visites. */
export async function afficherListe(ctx) {
  const { main, api, annoncer, signaler, filtre } = ctx;
  main.className = 'mka-main mka-main--pages';
  main.setAttribute('aria-busy', 'true');
  if (!main.querySelector(':scope > .pg')) remplir(main, el('div', { class: 'vz pg' }, tete(t('pages')), large() ? squelette(t('chargement')) : squeletteVitrine()));
  const recharger = () => afficherListe(ctx);
  let d;
  try { d = await api('?action=liste'); } catch (e) { return ctx.actif() ? signaler(e, recharger) : undefined; } finally { if (ctx.actif()) main.removeAttribute('aria-busy'); }
  if (!ctx.actif()) return; /* on a changé d'écran pendant le chargement */
  annoncer('');
  const pages = nommer(d.pages), parId = new Map(pages.map(p => [p.id, p])), comptes = comptesDe(pages);
  let fiche = null;

  const creer = async (choix = {}) => {
    await quitterPanneau(); /* téléphone : le formulaire s'ouvrait sous le panneau */
    /* un voyage a son formulaire complet ; la copie d'une page reste possible depuis lui */
    const id = choix.modele === 'voyage' && !choix.copie ? await ouvrirVoyage({ api, versionIndex: d.versionIndex, surCopier: () => setTimeout(() => creer({ modele: 'voyage', copie: true }), 0) })
      : await ouvrirCreation({ pages, versionIndex: d.versionIndex, api, ...choix });
    if (id) location.hash = '#/page/' + encodeURIComponent(id);
  };
  /* une page publiée : sa ligne part, le nombre descend, l'arbre et la fiche suivent */
  async function publier(page, bouton) {
    bouton.disabled = true; bouton.setAttribute('aria-busy', 'true');
    const ok = await publierEtDire(page, { ...ctx, recharger });
    if (!ok) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); return; }
    arbre.majPage(page.id);
    if (fiche?.dataset.pgFiche === page.id) fiche.maj();
    Object.assign(comptes, comptesDe(pages));
    vit?.maj();
    attente?.retirer(page.id);
  }
  const colonne = el('aside', { class: 'pg-col', 'aria-label': t('pages') });
  function choisir(id, { panneau = !large() } = {}) {
    const page = parId.get(id);
    if (!page) return;
    filtre.choisie = id; arbre.marquer(id);
    fiche = fichePage(page, { ctx, index: Object.assign(d, { pages }), publier, titre: !panneau, recharger: async () => { fermerPanneau(); await recharger(); } });
    if (panneau) ouvrirPanneau({ titre: page.titre, sous: t('modeles.' + page.modele), cle: 'page', surFermeture: () => { fiche = null; } }, fiche);
    else echanger(colonne, 0, fiche);
  }

  /* recherche ou filtre en cours : la liste des pages à publier laisse la place aux résultats */
  const puce = el('div', { class: 'vz-actifs', hidden: true }), badge = el('b', { hidden: true, texte: '1' });
  function surFiltre() {
    const f = filtre.statut || 'tout', actif = f !== 'tout';
    if (attente) { const montrer = !actif && !filtre.q.trim(); if (attente.hidden === montrer) deplier(attente, montrer); }
    badge.hidden = !actif;
    if (puce.hidden === actif) deplier(puce, actif);
    if (actif) remplir(puce, el('button', { type: 'button', 'data-pg-filtre-actif': f, 'aria-label': t('pl_retirer', { x: t('ar_f_' + f) }), onclick: () => filtrer('tout') }, t('ar_f_' + f), picto('fermer')));
  }
  function filtrer(f) {
    const sens = Math.sign(FILTRES.indexOf(f) - FILTRES.indexOf(filtre.statut || 'tout'));
    filtre.statut = f; surFiltre(); arbre.dessiner(sens);
  }
  const ouvrirFiltre = () => ouvrirPanneau({ titre: t('pl_quelles'), cle: 'filtre-pages' }, el('div', { class: 'pg-choix', role: 'radiogroup', 'aria-label': t('pl_quelles') },
    ...FILTRES.map(f => el('button', { type: 'button', role: 'radio', 'data-ad-filtre': f, 'aria-checked': String((filtre.statut || 'tout') === f), onclick: () => { filtrer(f); fermerPanneau(); } },
      el('span', { class: 'pg-choix-c', 'aria-hidden': 'true' }, picto('coche')), el('b', { texte: t('ar_f_' + f) }), el('span', { class: 'vz-num', texte: nombre(comptes[f]) })))));

  const attente = apercuPages(pages, { publier, surChoisir: id => choisir(id) });
  const arbre = arbrePages({ pages, etat: filtre, surCreer: creer, courante: null, surChoisir: id => choisir(id), surFiltre });
  const btFiltre = rond('filtre', t('pl_filtrer'), { 'data-pg-filtrer': true, 'aria-haspopup': 'dialog', onclick: ouvrirFiltre }); btFiltre.append(badge);
  const reprise = el('button', { type: 'button', class: 'pg-reprise', 'data-ad-reprise': true, onclick: () => reprendreTextes(reprise, { ...ctx, recharger }) },
    el('span', {}, el('b', { texte: t('rp_bouton') }), el('small', { texte: t('pl_reprise_x') })), picto('droite'));
  /* téléphone : les vraies pages d'abord ; la loupe ouvre la liste complète (recherche, filtre, arbre) */
  const vit = large() ? null : vitrine({ pages, etat: filtre, jeton: ctx.jeton, publier, surCreer: creer, surChoisir: id => choisir(id, { panneau: true }), ouvrir: page => blocOuvrir({ page, pages, api, annoncer, signaler }) });
  if (vit) {
    const zone = el('div', { class: 'pg-zone' });
    const loupe = el('button', { type: 'button', class: 'vz-rond', 'data-pg-liste': true, onclick: () => { filtre.liste = !filtre.liste; if (!filtre.liste) { filtre.q = ''; filtre.statut = 'tout'; arbre.cherche.value = ''; surFiltre(); arbre.dessiner(); } poser(filtre.liste ? 1 : -1); if (filtre.liste) arbre.cherche.focus({ preventScroll: true }); } });
    const poser = sens => {
      const l = !!filtre.liste, nom = t(l ? 'pl_vitrine' : 'pl_chercher');
      remplir(loupe, picto(l ? 'pages' : 'loupe')); loupe.title = nom; loupe.setAttribute('aria-label', nom); loupe.setAttribute('aria-pressed', String(l));
      btFiltre.hidden = !l;
      const contenu = l ? [arbre.cherche, attente, puce, arbre, reprise] : [vit, attente];
      if (sens) echanger(zone, sens, ...contenu); else remplir(zone, ...contenu);
      if (!l) vit.placer();
    };
    if (filtre.q || (filtre.statut || 'tout') !== 'tout') filtre.liste = true;
    remplir(main, el('div', { class: 'vz pg' }, tete(t('pages'), loupe, rond('plus', t('cr_bouton'), { 'data-ad-creer': true, 'aria-haspopup': 'dialog', onclick: () => creer() }), btFiltre), zone));
    surFiltre(); poser(0);
    if (!parId.has(filtre.choisie)) filtre.choisie = null;
    return;
  }
  remplir(main, el('div', { class: 'vz pg' },
    tete(t('pages'), rond('plus', t('cr_bouton'), { 'data-ad-creer': true, 'aria-haspopup': 'dialog', onclick: () => creer() }), btFiltre),
    arbre.cherche,
    el('div', { class: 'pg-grille' }, el('div', { class: 'pg-g' }, attente, puce, arbre, reprise), large() ? colonne : null)));
  surFiltre();
  if (!parId.has(filtre.choisie)) filtre.choisie = null;
  if (large()) choisir(filtre.choisie || (parId.has('accueil') ? 'accueil' : pages[0]?.id), { panneau: false });
}

/** Pages restées à un ancien texte du dépôt : aperçu, confirmation, puis mise à jour (textes de l'admin gardés). */
async function reprendreTextes(bouton, { api, annoncer, signaler, recharger }) {
  bouton.disabled = true; bouton.setAttribute('aria-busy', 'true');
  try {
    const a = await api('?action=reprise');
    if (!a.pages.length) return annoncer(t('rp_rien'), { ton: 'ok' });
    const p = plur(a.pages.length, 'rp_page_1', 'rp_pages');
    if (!await confirmer({ titre: t('pl_reprise_t', { p, x: plur(a.textes, 'rp_texte_1', 'rp_textes') }), texte: t('pl_reprise_d'), details: [...a.pages.slice(0, 8).map(x => x.titre), ...(a.pages.length > 8 ? ['…'] : [])], oui: t('pl_reprise_oui') })) return;
    const r = await api('', { action: 'reprise' });
    await recharger();
    annoncer(t(r.purge ? 'rp_fait' : 'rp_fait_lent', { p: plur(r.pages.length, 'rp_page_1', 'rp_pages') }) + (r.conflits ? ' ' + t('rp_conflits') : ''), { ton: r.conflits ? 'erreur' : 'ok' });
  } catch (e) { signaler(e); } finally { if (bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); bouton.focus({ preventScroll: true }); } }
}
