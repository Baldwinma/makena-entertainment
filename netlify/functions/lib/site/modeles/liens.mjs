// Modèle « liens » : la page /links (lien en bio). Haut avec diaporama, destinations qui se retournent
// (soirées ★ au dos), liens externes, réseaux. Les lignes viennent de liensAuto (contenu._lignes) ; tout se règle dans l'Admin.
import { echappe as e, lienSur, imageSure, absolue } from '../echappe.mjs';
import { ICONES_RESEAUX } from './deco.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const B = (cle, fr, en, o = {}) => ({ cle, type: 'booleen', libelle: L(fr, en), ...o });
const PHOTOS = (fr, en) => ({ cle: 'photos', type: 'liste', libelle: L(fr, en), champs: [{ cle: 'image', type: 'image', libelle: L('Photo', 'Photo'), requis: true }] });
const ETAT = [B('visible', 'Visible', 'Visible', { defaut: true }), B('valide', 'Validé', 'Approved'), { cle: 'ordre', type: 'nombre', libelle: L('Ordre', 'Order') }];
const ICONES = ['instagram', 'tiktok', 'whatsapp', 'eventbrite', 'shotgun', 'lien'];
const LIEN = [T('nom', 'Nom', 'Name', { requis: true, max: 40 }), { cle: 'url', type: 'lien', libelle: L('Adresse', 'URL'), requis: true },
  { cle: 'icone', type: 'choix', libelle: L('Icône', 'Icon'), valeurs: ICONES }, T('sous_titre', 'Petit texte', 'Small line', { max: 60 }), ...ETAT];

export const schema = [
  { cle: 'haut', type: 'groupe', libelle: L('Haut de page', 'Top of page'), champs: [
    { cle: 'logo', type: 'image', libelle: L('Logo (vide : celui du site)', 'Logo (empty: the site’s)') },
    T('nom', 'Nom', 'Name', { requis: true, max: 60, defaut: 'Makena Entertainment' }),
    { cle: 'bio', type: 'texte_long', libelle: L('Bio', 'Bio'), max: 200 },
    PHOTOS('Photos du diaporama', 'Slideshow photos'),
    { cle: 'duree', type: 'nombre', libelle: L('Secondes par photo', 'Seconds per photo'), defaut: 5 },
    B('diaporama', 'Diaporama allumé', 'Slideshow on', { defaut: true })] },
  { cle: 'textes', type: 'groupe', libelle: L('Textes', 'Texts'), champs: [
    T('titre_dest', 'Titre des destinations', 'Destinations title', { defaut: 'Destinations', max: 40 }),
    T('titre_ext', 'Titre des liens externes', 'External links title', { defaut: 'Elsewhere', max: 40 }),
    T('repli', 'Dos sans soirée', 'Back with no party', { defaut: 'Line-up coming soon · join the list', max: 80 }),
    T('plus', 'Bouton « More » ({name} = destination)', '“More” button ({name} = destination)', { defaut: 'More {name}', max: 40 }),
    T('tickets', 'Lien d’une soirée', 'Party link', { defaut: 'Tickets', max: 20 }),
    T('soirees', 'Compteur de soirées ({n})', 'Party counter ({n})', { defaut: '{n} parties', max: 30 })] },
  { cle: 'destinations', type: 'liste', unique: 'ref', libelle: L('Destinations et voyages (automatiques)', 'Destinations and trips (automatic)'),
    aide: L('Chaque destination ou voyage publié arrive seul. Champ vide : valeur de sa page.', 'Each published destination or trip arrives by itself. Empty field: its page’s value.'), champs: [
      T('ref', 'Page', 'Page', { requis: true, max: 60 }),
      T('nom', 'Nom affiché', 'Name shown', { max: 40 }), T('dates', 'Dates affichées', 'Dates shown', { max: 40 }),
      T('sous_titre', 'Sous-titre SEO', 'SEO subtitle', { max: 60 }),
      PHOTOS('Photos de la vignette', 'Thumbnail photos'),
      { cle: 'lien', type: 'lien', libelle: L('Lien du bouton', 'Button link') }, T('bouton', 'Texte du bouton', 'Button text', { max: 40 }),
      { cle: 'avant', type: 'cases', libelle: L('Soirées mises en avant ★', 'Highlighted parties ★') }, ...ETAT] },
  { cle: 'annonces', type: 'liste', libelle: L('Annonces sans page (ex. Berlin)', 'Announcements without a page (e.g. Berlin)'), champs: [
    T('nom', 'Nom', 'Name', { requis: true, max: 40 }), { cle: 'debut', type: 'date', libelle: L('Premier jour (tri)', 'First day (sorting)') },
    T('dates', 'Dates affichées', 'Dates shown', { max: 40 }), T('sous_titre', 'Sous-titre', 'Subtitle', { max: 60 }),
    PHOTOS('Photos', 'Photos'), { cle: 'lien', type: 'lien', libelle: L('Lien', 'Link'), requis: true },
    T('bouton', 'Texte du bouton', 'Button text', { max: 40 }), ...ETAT] },
  { cle: 'externes', type: 'liste', libelle: L('Liens externes', 'External links'), champs: LIEN },
  { cle: 'reseaux', type: 'liste', libelle: L('Réseaux (bas de page)', 'Social (bottom)'), champs: LIEN },
  B('indexer', 'Visible dans Google', 'Shown in Google', { defaut: true }),
];

const img = u => imageSure(u) || '';
const ICONE_LIEN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';
const icone = k => ICONES_RESEAUX[k] || ICONE_LIEN;
const lettre = s => e(String(s || '?').trim().charAt(0).toUpperCase());

function dos(l, t, ouverte) {
  const soirees = l.avant.length
    ? `<ul class="lk-evs">${l.avant.map(s => `<li><a class="lk-ev" href="${e(s.lien)}" data-lk-ev="liens_soiree" data-s="${e(l.ref)}" data-n="${e(s.nom)}"><span class="lk-ev-d"><b>${e(s.jour)}</b>${e(s.mois)}</span><span class="lk-ev-n"><b>${e(s.nom)}</b><small>${e(s.horaire)}</small></span><span class="lk-ev-t">${e(t.tickets)}</span></a></li>`).join('')}</ul>`
    : `<p class="lk-repli">${e(t.repli)}</p>`;
  return `<div class="lk-dos" aria-hidden="${!ouverte}"><div class="lk-dos-h"><span class="lk-dos-t"><b>${e(l.nom)}</b><span>${e(l.dates)}</span></span><button type="button" class="lk-ret" aria-label="${e(`Close ${l.nom}`)}"><span aria-hidden="true">↺</span></button></div>${soirees}<a class="lk-plus" href="${e(l.lien)}" data-lk-ev="liens_plus" data-s="${e(l.ref)}">${e(l.bouton)} <span aria-hidden="true">→</span></a></div>`;
}

const seRetourne = l => Boolean(l.auto && l.possibles.length);

function ligne(l, t, i, ouverte) {
  const ph = l.photos.map(img).filter(Boolean);
  const vignette = ph.length ? `<img src="${e(ph[0])}" alt="" width="56" height="56" loading="${i < 3 ? 'eager' : 'lazy'}" decoding="async">` : `<span class="lk-ini">${lettre(l.nom)}</span>`;
  const n = l.avant.length ? ` · ${e(t.soirees.replace('{n}', l.avant.length))}` : '';
  const info = `<span class="lk-n">${e(l.nom)}</span><span class="lk-d">${e(l.dates)}${n}</span>${l.sous_titre ? `<span class="lk-st">${e(l.sous_titre)}</span>` : ''}`;
  /* annonce sans soirée possible : la ligne mène tout droit à son lien */
  if (!seRetourne(l)) return `<li class="lk-ligne lk-ann" data-ref="${e(l.ref)}" style="--i:${i}"><a class="lk-avant" href="${e(l.lien)}" data-lk-ev="liens_plus" data-s="${e(l.nom)}"><span class="lk-vg">${vignette}</span><span class="lk-t">${info}</span><span class="lk-go">${e(l.bouton || '→')}</span></a></li>`;
  return `<li class="lk-ligne${ouverte ? ' retourne' : ''}" data-ref="${e(l.ref)}"${ouverte ? ' data-defaut' : ''} style="--i:${i}"><div class="lk-carte"><div class="lk-avant"><span class="lk-vg">${vignette}</span><a class="lk-t" href="${e(l.lien)}">${info}</a><button type="button" class="lk-bt" aria-expanded="${ouverte}" aria-label="${e(`Show ${l.nom}`)}" data-lk-ev="liens_ouvrir" data-s="${e(l.ref)}"><span aria-hidden="true">+</span></button></div>${dos(l, t, ouverte)}</div></li>`;
}

const externe = (x, ev) => `<li><a class="lk-ext" href="${e(x.url)}" target="_blank" rel="noopener" data-lk-ev="${ev}" data-s="${e(x.nom)}"><span class="lk-ic lk-ic--${e(x.icone || 'lien')}">${icone(x.icone)}</span><span class="lk-t"><span class="lk-n">${e(x.nom)}</span>${x.sous_titre ? `<span class="lk-d">${e(x.sous_titre)}</span>` : ''}</span><span class="lk-go" aria-hidden="true">↗</span></a></li>`;

export function rendre(d, ctx) {
  const h = d.haut || {}, t = d.textes || {};
  const { destinations = [], externes = [], reseaux = [] } = d._lignes || {};
  const premiere = destinations.findIndex(seRetourne); /* ouverte dès l'arrivée (Pat, 23/12) */
  const logo = img(h.logo) || img(ctx.marque?.logo) || '/images/logo-makena-2026.png';
  const photos = (h.photos || []).map(p => img(p.image)).filter(Boolean);
  const dia = h.diaporama !== false && photos.length
    ? `<div class="lk-dia" aria-hidden="true" data-duree="${Math.max(2, Number(h.duree) || 5)}">${photos.map((p, i) => `<span class="lk-dia-ph${i === 0 ? ' on' : ''}" style="background-image:url('${e(p)}')"></span>`).join('')}</div>` : '';
  const corps = `<div class="lk">
 <header class="lk-haut${dia ? ' lk-haut--dia' : ''}">${dia}<img class="lk-logo" src="${e(logo)}" alt="" width="88" height="88"><h1>${e(h.nom || ctx.marque?.nom_long || '')}</h1>${h.bio ? `<p class="lk-bio">${e(h.bio)}</p>` : ''}</header>
 ${destinations.length ? `<section class="lk-sec" aria-labelledby="lk-t-dest"><h2 class="lk-h" id="lk-t-dest">${e(t.titre_dest)}<span>${destinations.length}</span></h2><ul class="lk-liste">${destinations.map((l, i) => ligne(l, t, i, i === premiere)).join('')}</ul></section>` : ''}
 ${externes.length ? `<section class="lk-sec" aria-labelledby="lk-t-ext"><h2 class="lk-h" id="lk-t-ext">${e(t.titre_ext)}</h2><ul class="lk-liste">${externes.map(x => externe(x, 'liens_externe')).join('')}</ul></section>` : ''}
 ${reseaux.length ? `<nav class="lk-soc" aria-label="Social">${reseaux.map(x => `<a href="${e(x.url)}" target="_blank" rel="noopener" aria-label="${e(x.nom)}" data-lk-ev="liens_reseau" data-s="${e(x.nom)}">${icone(x.icone)}</a>`).join('')}</nav>` : ''}
</div>`;
  const villes = destinations.map(l => l.nom).filter(Boolean);
  const liste = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: `${h.nom || 'Makena'} destinations`,
    itemListElement: destinations.filter(l => l.lien).map((l, i) => ({ '@type': 'ListItem', position: i + 1, name: [l.nom, l.sous_titre].filter(Boolean).join(' · '), url: absolue(ctx.base, l.lien) })),
  };
  return {
    titre: 'Makena Links · Afro Nation Week Portimão after parties',
    description: h.bio ? `${h.bio} ${villes.length ? `Next: ${villes.join(', ')}.` : ''}`.trim() : `Makena: ${villes.join(', ')}.`,
    noindex: d.indexer === false,
    image: photos[0] || null,
    organisation: true,
    ld: destinations.length ? [liste] : [],
    sans_sortie: true,
    classe: 'lk-main',
    tete: '<link rel="stylesheet" href="/assets/site/liens.css"><script src="/assets/site/liens.js" defer></script>',
    corps,
  };
}
