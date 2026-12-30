// Fiche d'une page de la liste : état, Modifier, Publier, vue au téléphone, sections (chacune ouvre l'éditeur au bon
// endroit), adresse, versions précédentes. Colonne de droite sur ordinateur ; panneau du bas au téléphone.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { echanger } from './mouvement.js';
import { creerFormulaire } from './formulaire.js';
import { blocHistorique } from './historique.js';
import { blocAdresse } from './pages-adresse.js';
import { telephone } from './pages-telephone.js';
import { blocOuvrir } from './pages-ouvrir.js';
import { quitterPanneau } from './ventes-panneau.js';
import { ouvrirVoyage } from './voyage-form.js';
import { confirmer, etatClair, parQuand, picto, statutDe } from './pages-pieces.js';

etendre({
  pg_reserver_t: ['Réservations', 'Bookings'], pg_reserver_x: ['Ce voyage prend des inscriptions, pas encore de paiement.', 'This trip takes sign-ups, no payment yet.'], pg_reserver: ['Ouvrir les réservations', 'Open bookings'],
  pg_sections: ['Sections de la page', 'Page sections'], pg_modifier: ['Modifier', 'Edit'], pg_modifier_aria: ['Modifier la section {x}', 'Edit the {x} section'],
  pg_publier: ['Publier', 'Publish'], pg_voir: ['Voir en ligne', 'View live'], pg_changee: ['Dernière publication : {x}', 'Last published: {x}'],
  pg_err: ['Impossible de charger cette page.', 'Could not load this page.'], pg_reessayer: ['Réessayer', 'Try again'],
  pg_remettre: ['Remettre cette version', 'Put this version back'], pg_remettre_t: ['Remettre la version du {d} ?', 'Put the version from {d} back?'],
  pg_remettre_x: ['Elle remplace le brouillon de « {n} ». La page en ligne ne change pas avant de publier.', 'It replaces the draft of “{n}”. The live page does not change until you publish.'],
});

/** Titres des sections telles que l'éditeur les découpe (même formulaire, jamais affiché). */
export function sectionsDe(schema, contenu) {
  const f = creerFormulaire(schema, contenu, { decouper: true });
  return [...f.element.querySelectorAll(':scope > .mka-section')].map(s => s.querySelector(':scope > h2, :scope > fieldset > legend')?.textContent || '');
}

/**
 * page ; ctx : { api, jeton, heure, annoncer, signaler } ; index : { versionIndex } ; publier(page, bouton) ;
 * recharger() après une version remise ; titre : la fiche porte son titre (colonne) ou le panneau s'en charge.
 * Le nœud rendu porte .maj() : l'état de la page a changé.
 */
export function fichePage(page, { ctx, index, publier, recharger, titre = true }) {
  const { api, jeton, heure, annoncer, signaler } = ctx;
  const lien = '#/page/' + encodeURIComponent(page.id);
  const etat = el('p', { class: 'pg-etat', 'data-pg-etat': true }), quand = el('p', { class: 'vz-s' });
  const actes = el('div', { class: 'pg-actes' }), sections = el('div', { class: 'pg-secs-z' }, squelette(t('chargement'), 'court'));
  const voir = el('p', { class: 'pg-voir-z' });
  const tel = telephone(jeton);
  function peindre() {
    const s = statutDe(page), q = parQuand(page);
    etat.className = 'pg-etat pg-etat--' + s; etat.textContent = etatClair(page);
    quand.textContent = [titre ? t('modeles.' + page.modele) : null, q ? t('pg_changee', { x: q }) : null].filter(Boolean).join('. '); quand.hidden = !quand.textContent;
    const bt = s === 'attente' ? el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-pg-fiche-publier': true, texte: t('pg_publier'), onclick: () => publier(page, bt) }) : null;
    remplir(actes, el('a', { class: 'vz-bt', href: lien, 'data-pg-editer': true, texte: t('pg_modifier') }), bt);
    remplir(voir, page.chemin && page.statut === 'publie' && page.id !== 'commun'
      ? el('a', { class: 'pg-voir', href: page.chemin, target: '_blank', rel: 'noopener', 'data-pg-voir': true }, t('pg_voir'), picto('lien')) : null);
  }
  peindre();

  async function lire() {
    let d;
    try { d = await api('?action=page&id=' + encodeURIComponent(page.id)); } catch {
      return remplir(sections, el('p', { class: 'mka-err', role: 'alert', texte: t('pg_err') }), el('button', { type: 'button', class: 'vz-bt', texte: t('pg_reessayer'), onclick: () => { remplir(sections, squelette(t('chargement'), 'court')); lire(); } }));
    }
    const versions = blocHistorique(page.id, { api, signaler, heure, restaurer: async (n, d2, le) => {
      if (!await confirmer({ titre: t('pg_remettre_t', { d: d2 }), texte: t('pg_remettre_x', { n: page.titre }), oui: t('pg_remettre') })) return;
      try { await api('', { action: 'restaurer', id: page.id, n, le, version: d.versions.brouillon }); await recharger(); annoncer(t('hi_ok', { d: d2 }), { ton: 'ok' }); } catch (e) {
        if (e.statut === 409 && e.corps?.erreur === 'historique_change') { versions.recharger(); return annoncer(t('hi_change'), { ton: 'erreur' }); }
        signaler(e, recharger);
      }
    } });
    /* voyage en liste d'intérêt : le même formulaire que la création fixe ses prix et prépare sa réservation */
    const vendre = page.modele === 'voyage' && page.statut === 'publie' && d.contenu.statut === 'interet' && d.contenu.fin >= new Date().toISOString().slice(0, 10) && el('section', { class: 'pg-ouvrir' }, el('h3', { class: 'pg-secs-t', texte: t('pg_reserver_t') }), el('p', { texte: t('pg_reserver_x') }),
      el('div', { class: 'vz-actes' }, el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-pg-reserver': true, texte: t('pg_reserver'), onclick: async () => { await quitterPanneau(); const id = await ouvrirVoyage({ api, versionIndex: index.versionIndex, voyage: { id: page.id, titre: page.titre, contenu: d.contenu } }); if (id) location.hash = '#/page/' + encodeURIComponent(id); } })));
    echanger(sections, 0, vendre || null, el('h3', { class: 'pg-secs-t', texte: t('pg_sections') }),
      el('ol', { class: 'pg-secs', role: 'list' }, ...sectionsDe(d.schema, d.contenu).map((x, i) => el('li', {},
        el('a', { href: `${lien}/${i + 1}`, 'data-pg-section': String(i + 1), 'aria-label': t('pg_modifier_aria', { x }) }, el('span', { 'data-pg-section-nom': true, texte: x }), picto('droite'))))),
      versions);
  }
  lire(); tel.montrer(page);
  const fiche = el('div', { class: 'pg-fiche', 'data-pg-fiche': page.id }, titre ? el('h2', { class: 'pg-fiche-t', texte: page.titre }) : null,
    el('div', { class: 'pg-etat-z' }, etat, page.chemin ? blocAdresse({ page, index, api, annoncer, surChange: () => { peindre(); tel.montrer(page); } }) : null, quand),
    actes, tel.element, voir, blocOuvrir({ page, pages: index.pages || [], api, annoncer, signaler }), sections);
  return Object.assign(fiche, { maj: peindre });
}
