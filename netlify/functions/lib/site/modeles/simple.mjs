// Modèle « simple » : titre, introduction, sections de texte, un bouton (404, mentions légales, remboursements…).
import { echappe as e, lienSur } from '../echappe.mjs';
import { tt, th } from '../textes.mjs';
import { cible, CHAMP_CIBLE } from './formulaire.mjs';

const L = (fr, en) => ({ fr, en });
export const schema = [
  { cle: 'etiquette', type: 'texte', libelle: L('Petit texte au-dessus du titre', 'Small text above the title') },
  { cle: 'titre', type: 'texte', libelle: L('Titre', 'Title'), requis: true, max: 80 },
  { cle: 'intro', type: 'texte_long', libelle: L('Introduction', 'Intro') },
  { cle: 'maj', type: 'date', libelle: L('Mis à jour le', 'Last updated') },
  { cle: 'bouton', type: 'groupe', libelle: L('Bouton', 'Button'), champs: [
    { cle: 'texte', type: 'texte', libelle: L('Texte', 'Text'), requis: true },
    { cle: 'href', type: 'lien', libelle: L('Lien', 'Link'), requis: true }] },
  { cle: 'sections', type: 'liste', libelle: L('Sections', 'Sections'), aide: L('Une ligne vide sépare deux paragraphes ; « - » en début de ligne fait une liste.', 'A blank line separates paragraphs; “- ” at the start of a line makes a list.'), champs: [
    { cle: 'titre', type: 'texte', libelle: L('Titre', 'Title') },
    { cle: 'texte', type: 'texte_long', libelle: L('Texte', 'Text'), requis: true, max: 20000 }] },
  { cle: 'encart', type: 'groupe', libelle: L('Encart d’aide (à droite sur ordinateur)', 'Help box (right side on desktop)'), champs: [
    { cle: 'titre', type: 'texte', libelle: L('Titre', 'Title'), max: 60 },
    { cle: 'texte', type: 'texte_long', libelle: L('Texte', 'Text'), max: 400 },
    { cle: 'bouton', type: 'texte', libelle: L('Texte du bouton', 'Button text'), max: 40 },
    { cle: 'href', type: 'lien', libelle: L('Lien du bouton', 'Button link') },
    { cle: 'lien_texte', type: 'texte', libelle: L('Second lien : texte', 'Second link: text'), max: 40 },
    { cle: 'lien', type: 'lien', libelle: L('Second lien : adresse', 'Second link: address') }] },
  { ...CHAMP_CIBLE, aide: L('Carte affichée sous l’introduction, avant le bouton (page introuvable). Vide : pas de carte.', 'Card shown under the intro, before the button (page not found). Empty: no card.') },
  { cle: 'indexer', type: 'booleen', libelle: L('Visible dans Google', 'Shown in Google'), defaut: true },
];

const MOIS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Texte brut → paragraphes et listes, toujours échappés. Les liens s'écrivent [texte](https://… ou /page). */
export function paragraphes(t) {
  const enLigne = s => e(s).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => {
    const l = lienSur(u.replace(/&amp;/g, '&'));
    return l ? `<a href="${e(l)}">${txt}</a>` : txt;
  });
  return String(t || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    const lignes = b.split('\n');
    if (lignes.every(l => /^\s*-\s+/.test(l))) return `<ul>${lignes.map(l => `<li>${enLigne(l.replace(/^\s*-\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p>${lignes.map(enLigne).join('<br>')}</p>`;
  }).join('');
}

const aide = c => (c && (c.titre || c.texte) ? `<aside class="pg-aide"><b>${e(c.titre || '')}</b>${c.texte ? paragraphes(c.texte) : ''}`
  + (c.href && c.bouton ? `<a class="mk-btn mk-btn--org" href="${e(lienSur(c.href) || '/')}">${e(c.bouton)}</a>` : '')
  + (c.lien && c.lien_texte ? `<a class="pg-l2" href="${e(lienSur(c.lien) || '/')}">${e(c.lien_texte)} →</a>` : '') + '</aside>' : '');

export function rendre(d, ctx) {
  const maj = d.maj ? (([a, m, j]) => `${MOIS[m - 1]} ${j}, ${a}`)(d.maj.split('-').map(Number)) : '';
  const bouton = d.bouton && d.bouton.href ? `<div class="pg-bt"><a class="mk-btn mk-btn--org" href="${e(lienSur(d.bouton.href) || '/')}">${e(d.bouton.texte)}</a></div>` : '';
  const titres = d.sections.filter(s => s.titre);
  const sommaire = titres.length >= 3
    ? `<nav class="pg-som" aria-label="${e(tt('pages.sommaire'))}"><p class="mk-mono">${th('pages.sommaire')}</p><ol>${d.sections.map((s, i) => (s.titre ? `<li><a href="#s-${i + 1}">${e(s.titre)}</a></li>` : '')).join('')}</ol></nav>` : '';
  const encart = aide(d.encart);
  const sections = d.sections.map((s, i) => `<section class="pg-s" id="s-${i + 1}">${s.titre ? `<h2 data-brut>${e(s.titre)}</h2>` : ''}${paragraphes(s.texte)}</section>`).join('');
  const carte = cible(d);
  const haut = `${d.etiquette ? `<p class="mk-mono pg-k">${e(d.etiquette)}</p>` : ''}<h1>${e(d.titre)}</h1>`
    + (d.intro ? `<div class="pg-in">${paragraphes(d.intro)}</div>` : '') + (maj ? `<p class="mk-mono pg-maj">${th('pages.maj', { date: maj })}</p>` : '') + (carte ? `<div class="fo pg-ev">${carte}</div>` : '') + bouton;
  const grille = sommaire || encart;
  return {
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: d.intro ? String(d.intro).slice(0, 160) : d.titre,
    noindex: !d.indexer,
    tete: '<link rel="stylesheet" href="/assets/site/page.css">' + (carte ? '<link rel="stylesheet" href="/assets/festival/festival.css"><link rel="stylesheet" href="/assets/site/formulaire.css"><script src="/assets/festival/festival.js" defer></script>' : ''),
    classe: 'pg',
    corps: `<section class="pg-c"><div class="mk-wrap">${haut}`
      + (grille ? `<div class="pg-g${sommaire ? ' pg-g--som' : ''}${encart ? ' pg-g--aide' : ''}">${sommaire}<div class="pg-txt">${sections}</div>${encart}</div>` : sections) + '</div></section>',
  };
}
