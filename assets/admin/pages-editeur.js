// Éditeur d'une page : une section à la fois, la vraie page à côté en direct, « Garder en brouillon » et « Publier »
// toujours sous la main. L'état en haut à droite suit chaque geste (pas enregistrée, à publier, en ligne).
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { echanger } from './mouvement.js';
import { creerFormulaire } from './formulaire.js';
import { aGarder, reposer } from './fusion.js';
import { editeursLiens } from './liens-lignes.js';
import { statsLiens } from './liens-stats.js';
import { apercuDirect } from './apercu-direct.js';
import { sommaire } from './pages-sections.js';
import { derniereSection } from './pages-fin.js';
import { aidesGoogle, aidesLiens, textesDe } from './pages-aides.js';
import { allerAuTexte, champsTouches, montrerChamp, texteAttendu, trouverAilleurs } from './toucher.js';
import { ouvrirTiroir } from './pages-tiroir.js';
import { confirmer, picto } from './pages-pieces.js';

etendre({
  pe_sale: ['Pas enregistrée', 'Not saved'], pe_brouillon: ['À publier', 'To publish'], pe_ligne: ['En ligne', 'Live'], pe_archive: ['Archivée', 'Archived'],
  pe_depasse: ['La page en ligne a été changée par {p} depuis ce brouillon. Publier ce brouillon remplacera ses changements.', 'The live page was changed by {p} since this draft. Publishing this draft will replace those changes.'],
  pe_rien: ['Ce texte ne se change pas ici.', 'This text can’t be changed here.'], pe_cherche: ['Recherche de ce texte', 'Looking for this text'],
  pe_vient: ['Ce texte est dans la page « {n} ».', 'This text is in the page “{n}”.'], pe_vient_t: ['Ce texte est dans Réglages › Textes.', 'This text is in Settings › Texts.'], pe_ouvrir: ['Ouvrir ce texte', 'Open this text'],
  pe_garder: ['Garder en brouillon', 'Keep as draft'], pe_changer: ['Changer de page : {n}', 'Switch page: {n}'],
  pe_suppr_t: ['Supprimer « {n} » ?', 'Delete “{n}”?'], pe_suppr_x: ['L’élément quitte la page. Le site change seulement quand vous publiez.', 'The item leaves the page. The site only changes when you publish.'], pe_suppr: ['Supprimer', 'Delete'],
});

const surTel = () => matchMedia('(max-width: 767.98px)').matches;

/** ctx : { main, api, jeton, heure, annoncer, signaler, reprises, saisie, refus, ouvrirApercu } ; section : numéro de la section à montrer (1 = première). */
export async function afficherPage(ctx, id, { restaurer = null, section = 1 } = {}) {
  const { main, api, annoncer, signaler, reprises, saisie } = ctx;
  main.className = 'mka-main mka-main--form';
  main.setAttribute('aria-busy', 'true');
  const recharger = () => afficherPage(ctx, id);
  const retour = () => el('a', { href: '#/', class: 'vz-rond', 'data-ad-retour': true, 'aria-label': t('retour'), title: t('retour') }, picto('gauche'));
  const ancien = main.querySelector(':scope > .pe');
  if (ancien) for (const x of main.children) x.inert = true; /* rien à saisir dans la page qu'on quitte */
  else remplir(main, el('div', { class: 'vz pe' }, el('div', { class: 'pe-tete' }, retour()), squelette(t('chargement'))));
  let d;
  try { d = await api('?action=page&id=' + encodeURIComponent(id)); } catch (e) { if (!ctx.actif()) return; remplir(main, el('div', { class: 'vz pe' }, el('div', { class: 'pe-tete' }, retour()))); return signaler(e, recharger); } finally { if (ctx.actif()) main.removeAttribute('aria-busy'); }
  if (!ctx.actif()) return; /* on a changé d'écran pendant le chargement */
  annoncer('');
  saisie.sale = false;
  const page = { ...d.page }, versions = { ...d.versions }, index = { versionIndex: d.versionIndex };
  const nom = id === 'commun' ? t('commun_titre') : page.titre, liens = d.liens || [];
  const reprise = restaurer ? null : reprises.lire(id);
  let changements = 0; /* saisie faite pendant un envoi : reste « non enregistrée » */
  let direct = null;

  /* état de la page, en haut à droite */
  let etatVu = null;
  const etat = el('p', { class: 'pe-etat', role: 'status', 'data-pe-etat': true });
  const dire = () => {
    const e = saisie.sale ? 'sale' : versions.brouillon || page.statut === 'brouillon' ? 'brouillon' : page.statut === 'archive' ? 'archive' : 'ligne';
    if (e === etatVu) return;
    const premier = etatVu === null; etatVu = e; etat.dataset.peEtat = e;
    if (premier) etat.textContent = t('pe_' + e); else echanger(etat, 0, t('pe_' + e));
  };

  const f = creerFormulaire(d.schema, restaurer ? reposer(restaurer, d.contenu) : d.contenu, {
    surChangement: () => { saisie.sale = true; changements++; dire(); direct?.maj(); }, liens, references: d.references || {}, decouper: true, pointer: true,
    confirmerSuppr: n => confirmer({ titre: t('pe_suppr_t', { n }), texte: t('pe_suppr_x'), oui: t('pe_suppr') }),
    surMesure: page.modele === 'liens' ? editeursLiens({ api }) : id === 'commun' ? { meta: () => null } : {}, /* Pixel Meta : Réglages › Meta */
  });
  if (restaurer) saisie.sale = true;
  let depart = restaurer ? d.contenu : f.valeurs(); /* contenu ouvert : sert à ne reposer que ce qui a changé ici */
  reprises.suivre(id, () => aGarder(depart, f.valeurs()));

  const boutons = [];
  const occupe = v => boutons.forEach(b => { b.disabled = v; });
  async function envoyer(action, bt) {
    const bon = f.verifier(); som.marquerErreurs();
    if (!bon) { annoncer(t('err_champs'), { ton: 'erreur' }); return null; }
    const cle = action === 'publier' ? 'publie' : 'brouillon', n = changements;
    occupe(true); bt.setAttribute('aria-busy', 'true');
    try {
      const contenu = f.valeurs();
      const r = await api('', { action, id, contenu, version: versions[cle], ...(action === 'publier' ? { versionBrouillon: versions.brouillon ?? null, depasse: d.depasse === true } : d.depasse ? {} : { versionPublie: versions.publie ?? null }) });
      versions[cle] = r.version; depart = contenu;
      if (action === 'publier') {
        if (r.versionIndex) index.versionIndex = r.versionIndex;
        versions.brouillon = null; d.depasse = false; page.statut = 'publie'; historique.recharger();
        if (r.chemin && r.chemin !== page.chemin) { page.chemin = r.chemin; majAdresse(); }
      }
      saisie.sale = changements !== n; dire();
      if (!saisie.sale) reprises.oublier(id);
      return r;
    } catch (e) {
      if (e.statut === 400 && e.corps?.erreurs) { f.erreursServeur(e.corps.erreurs); som.marquerErreurs(); }
      signaler(e, recharger);
      return null;
    } finally { occupe(false); bt.removeAttribute('aria-busy'); }
  }
  const bouton = (cle, texte, plein, faire) => { const b = el('button', { type: 'button', class: 'vz-bt' + (plein ? ' vz-bt--plein' : ''), 'data-ad-action': cle, texte, onclick: () => faire(b) }); boutons.push(b); return b; };
  bouton('brouillon', t('pe_garder'), false, async b => { if (await envoyer('brouillon', b)) annoncer(t('ok_brouillon'), { ton: 'ok' }); });
  /* en-tête, menu et pied : pas de page à eux, le brouillon se voit sur l'accueil */
  if (id === 'commun') bouton('apercu', t('apercu'), false, async b => { if ((saisie.sale || versions.brouillon === null) && !(await envoyer('brouillon', b))) return; ctx.ouvrirApercu('/'); });
  bouton('publier', t('publier'), true, async b => { const r = await envoyer('publier', b); if (r) annoncer(t(r.purge ? 'ok_publie' : 'ok_publie_lent'), { ton: 'ok' }); });

  /* page publiée, dans un nouvel onglet : en tête sur ordinateur, avec l'adresse au téléphone */
  const live = page.chemin && id !== 'commun' ? el('a', { target: '_blank', rel: 'noopener', class: 'pg-voir', 'data-ad-live': true, title: t('voir_en_ligne_aide') }, t('voir_en_ligne'), picto('lien')) : null;
  const majAdresse = () => { live?.setAttribute('href', page.chemin); const c = fin.querySelector('[data-pg-chemin]'); if (c) c.textContent = page.chemin; };
  const { section: fin, historique } = derniereSection({ ctx, page, nom, index, versions, recharger, live: surTel() ? live : null, retablissable: d.retablissable !== false, surAdresse: () => { majAdresse(); direct?.maj(); } });
  majAdresse();
  f.element.append(fin);
  aidesLiens(f.element, liens);
  const google = aidesGoogle(f.element, () => page.chemin);

  const som = sommaire(f.element, { depart: section - 1, surSection: s => direct?.viser(() => textesDe(s), !touche) });
  fin.querySelector('.pe-fin-r').before(som.bascule);
  /* texte ou photo touchés dans l'aperçu : la section s'ouvre sur leur champ, l'aperçu ne bouge pas */
  let touche = false;
  async function ailleurs(x) {
    annoncer(t('pe_cherche'));
    let ou = null;
    try { ou = await trouverAilleurs({ api, pages: (await api('?action=liste')).pages, id, touche: x, sauf: [id], textes: true }); } catch { /* liste illisible : même réponse que « introuvable » */ }
    if (!f.element.isConnected) return; /* on a changé d'écran entre-temps */
    if (!ou) return annoncer(t('pe_rien'));
    /* on est en train de modifier cette page : on ne la quitte pas sans le dire */
    annoncer(ou.textes ? t('pe_vient_t') : t('pe_vient', { n: ou.id === 'commun' ? t('commun_titre') : ou.titre || ou.id }), { action: { texte: t('pe_ouvrir'), faire: () => (ou.textes ? allerAuTexte('#/reglages/textes', x, page.chemin) : allerAuTexte('#/page/' + encodeURIComponent(ou.id), x)) } });
  }
  function toucher(x, chercher = true) {
    const champs = [...f.element.querySelectorAll('textarea[data-chemin], input[data-chemin]:not([type=checkbox], [type=hidden])')].map(input => ({ input, valeur: input.value }));
    const [c] = champsTouches(champs, x);
    if (!c) return chercher ? ailleurs(x) : annoncer(t('pe_rien'));
    annoncer(''); touche = true;
    try { f.ouvrir(c.input); montrerChamp(c.input); } finally { touche = false; }
  }
  /* en direct : la saisie rendue sans enregistrer (pas pour la partie commune, rendue sur toutes les pages) */
  if (page.chemin && id !== 'commun') {
    direct = apercuDirect({ chemin: () => page.chemin, corps: () => ({ contenu: f.valeurs() }), surTouche: x => toucher(x), jeton: ctx.jeton, refus: ctx.refus, surRendu: google });
    direct.viser(() => textesDe(som.courante()));
    f.element.addEventListener('focusin', ev => { const s = ev.target.closest('.mka-form > .mka-section'); if (s && ev.target.dataset.chemin) direct.viser(() => textesDe(ev.target.closest('[data-element]') || s, ev.target), !touche); });
  }
  f.element.addEventListener('input', () => setTimeout(som.marquerErreurs));

  remplir(main, el('div', { class: 'vz pe' + (direct ? '' : ' pe--sans') },
    el('div', { class: 'pe-tete', 'data-pe-tete': true }, retour(),
      el('h1', {}, el('button', { type: 'button', class: 'pe-nom', 'data-pg-changer': true, 'aria-haspopup': 'dialog', 'aria-label': t('pe_changer', { n: nom }), onclick: () => ouvrirTiroir(id, ctx) }, el('span', { texte: nom }), picto('bas'))),
      surTel() ? null : live, etat),
    page.modele === 'liens' ? statsLiens({ api }) : null,
    som.tel,
    el('div', { class: 'pe-grille' }, som.nav, direct?.panneau, el('div', { class: 'pe-champs', 'data-pe-champs': true }, f.element))),
  el('div', { class: 'mka-barre pe-barre' }, ...boutons));
  dire(); som.montrer(section - 1);
  direct?.demarrer();
  const attendu = texteAttendu(); /* texte touché dans un autre écran */
  if (attendu) toucher(attendu.touche, false);
  if (d.depasse && !reprise && !restaurer) annoncer(t('pe_depasse', { p: d.publiePar || t('quelquun') }), { ton: 'erreur' });
  if (reprise) annoncer((d.depasse ? t('pe_depasse', { p: d.publiePar || t('quelquun') }) + ' ' : '') + t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    reprises.oublier(id);
    afficherPage(ctx, id, { restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
