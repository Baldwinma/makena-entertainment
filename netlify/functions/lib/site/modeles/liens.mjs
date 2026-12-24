// Modèle « liens » : la page /links (lien en bio), maquette « Courant ». Billets d'abord (photo 3/4, prix automatique), soirées ★
// ensuite, puis groupe WhatsApp (ou l'inverse, réglable), autres lieux et réseaux tout en bas. Les lignes viennent de liensAuto ; tout se règle dans l'Admin.
import { echappe as e, lienSur, imageSure, absolue } from '../echappe.mjs';
import { prixBillet } from '../format.mjs';
import { composerLiens } from '../liens-auto.mjs';
import { NOMBRE_SOIREES, CADRAGE } from '../liens-reglages.mjs';
import { tailles } from '../tailles.mjs';
import { ICONES, BILLET, FLECHE, REPERE, RUBANS, RUBAN_GROUPE, fond, reseauDe } from './liens-dessins.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const B = (cle, fr, en, o = {}) => ({ cle, type: 'booleen', libelle: L(fr, en), ...o });
const TITRE = (cle, fr, en, defaut) => T(cle, fr, en, { defaut, max: 40, aide: L('Les mots entre *étoiles* sont en couleur.', 'Words between *stars* are coloured.') });
const PHOTOS = (fr, en) => ({ cle: 'photos', type: 'liste', libelle: L(fr, en), champs: [{ cle: 'image', type: 'image', libelle: L('Photo', 'Photo'), requis: true }] });
const ETAT = [B('visible', 'Visible', 'Visible', { defaut: true }), B('valide', 'Validé', 'Approved'), { cle: 'ordre', type: 'nombre', libelle: L('Ordre', 'Order') }];
const LIEN = [T('nom', 'Nom', 'Name', { requis: true, max: 40 }), { cle: 'url', type: 'lien', libelle: L('Adresse', 'URL'), requis: true },
  { cle: 'icone', type: 'choix', libelle: L('Icône (vide : trouvée par l’adresse)', 'Icon (empty: found from the address)'), valeurs: Object.keys(ICONES) }, T('sous_titre', 'Petit texte', 'Small line', { max: 60 }), ...ETAT];

/* éléments de la page, dans l'ordre où on les voit : chacun a son interrupteur (absent = affiché) */
const ELEMENTS = [
  ['logo', 'Logo', 'Logo'], ['nom', 'Nom', 'Name'], ['accroche', 'Phrase sous le nom', 'Line under the name'],
  ['billets', 'Grand bloc billets', 'Main tickets block'], ['photo', 'Grande photo', 'Main photo'], ['dates', 'Ville et dates', 'City and dates'], ['prix', 'Prix', 'Prices'],
  ['groupe', 'Groupe WhatsApp', 'WhatsApp group'], ['groupe_apres', 'Groupe sous les soirées', 'Group below the parties'],
  ['soirees', 'Soirées', 'Parties'], ['tout', 'Lien « See all »', '“See all” link'], ['passes', 'Pass', 'Passes'], ['passes_haut', 'Pass en premier, en grand', 'Passes first, large'], ['passes_animes', 'Pass animés', 'Animated passes'], ['vignettes', 'Petites photos', 'Small photos'],
  ['lieux', 'Autres lieux', 'Other places'], ['site', 'Lien vers le site', 'Link to the site'], ['externes', 'Liens externes', 'External links'], ['reseaux', 'Réseaux', 'Socials'],
  ['barre', 'Barre du bas', 'Bottom bar'],
];

export const schema = [
  { cle: 'affichage', type: 'groupe', libelle: L('Afficher ou masquer', 'Show or hide'), champs: [
    ...ELEMENTS.map(([cle, fr, en]) => B(cle, fr, en, { defaut: true })),
    { cle: 'nombre', type: 'nombre', defaut: NOMBRE_SOIREES, libelle: L('Nombre de soirées', 'Number of parties') },
    { cle: 'cadrage', type: 'nombre', defaut: CADRAGE, libelle: L('Cadrage des petites photos', 'Small photo framing') },
    { cle: 'logo_passes', type: 'choix', valeurs: ['noir', 'blanc'], defaut: 'noir', libelle: L('Logo sur les pass', 'Logo on the passes') }] },
  { cle: 'haut', type: 'groupe', libelle: L('Haut de page', 'Top of page'), champs: [
    { cle: 'logo', type: 'image', libelle: L('Logo (vide : celui du site)', 'Logo (empty: the site’s)') },
    { cle: 'logo_pass', type: 'image', libelle: L('Logo des pass (fond transparent ; vide : Makena)', 'Logo on the passes (transparent background; empty: Makena)') },
    T('nom', 'Nom', 'Name', { requis: true, max: 60, defaut: 'Makena Entertainment' }),
    T('accroche', 'Phrase sous le nom', 'Line under the name', { max: 60, defaut: 'The most iconic parties of your life' }),
    { cle: 'photo', type: 'image', libelle: L('Grande photo (verticale, 3/4)', 'Main photo (portrait, 3:4)'), aide: L('Le visage au centre ou à droite. Vide : la photo de la destination en vente.', 'Face in the centre or on the right. Empty: the photo of the destination on sale.') },
    { cle: 'bio', type: 'texte_long', libelle: L('Description pour Google', 'Description for Google'), max: 200 }] },
  { cle: 'textes', type: 'groupe', libelle: L('Textes', 'Texts'), champs: [
    TITRE('titre_billets', 'Grand titre', 'Main title', 'Get *tickets.*'),
    T('acheter', 'Bouton d’achat', 'Buy button', { defaut: 'Buy now', max: 20 }),
    T('des', 'Prix d’appel ({price})', 'Lowest price ({price})', { defaut: 'from {price}', max: 24 }),
    TITRE('titre_groupe', 'Titre du groupe', 'Group chat title', 'Join the *group chat.*'),
    TITRE('titre_soirees', 'Titre des soirées', 'Parties title', 'Next *parties.*'),
    T('tout', 'Lien vers toutes les soirées', 'Link to all parties', { defaut: 'See all', max: 20 }),
    T('passes', 'Ligne des pass', 'Passes row', { defaut: 'Passes', max: 20 }),
    T('passes_texte', 'Petit texte des pass', 'Small line for passes', { defaut: 'One pass, many parties', max: 40 }),
    T('passe_n', 'Pass à {n} soirées', 'Pass for {n} parties', { defaut: '{n} parties', max: 20 }),
    T('passe_tout', 'Pass de toutes les soirées', 'Pass for every party', { defaut: 'All {n} parties', max: 20 }),
    T('voir', 'Bouton sans prix', 'Button without a price', { defaut: 'View', max: 10 }),
    T('complet', 'Soirée complète', 'Party sold out', { defaut: 'Sold out', max: 12 }),
    TITRE('titre_lieux', 'Titre des autres lieux', 'Other places title', 'More *places.*'),
    T('en_vente', 'Destination en vente', 'Destination on sale', { defaut: 'Get tickets', max: 20 }),
    T('prevenir', 'Destination pas encore en vente', 'Destination not on sale yet', { defaut: 'Get notified', max: 20 }),
    T('liste', 'Voyage en liste d’intérêt', 'Trip with an interest list', { defaut: 'Join the list', max: 20 }),
    T('voyage', 'Voyage ouvert', 'Trip open', { defaut: 'See the trip', max: 20 }),
    T('site', 'Lien vers le site', 'Link to the site', { defaut: 'Visit', max: 20 })] },
  { cle: 'destinations', type: 'liste', unique: 'ref', libelle: L('Destinations et voyages (automatiques)', 'Destinations and trips (automatic)'),
    aide: L('Chaque destination ou voyage publié arrive seul. Champ vide : valeur de sa page.', 'Each published destination or trip arrives by itself. Empty field: its page’s value.'), champs: [
      T('ref', 'Page', 'Page', { requis: true, max: 60 }),
      T('nom', 'Nom affiché', 'Name shown', { max: 40 }), T('dates', 'Dates affichées', 'Dates shown', { max: 40 }),
      T('sous_titre', 'Sous-titre SEO', 'SEO subtitle', { max: 60 }),
      PHOTOS('Photo (verticale, 3/4)', 'Photo (portrait, 3:4)'),
      { cle: 'lien', type: 'lien', libelle: L('Lien du bouton', 'Button link') }, T('bouton', 'Texte du bouton', 'Button text', { max: 40 }),
      { cle: 'avant', type: 'cases', libelle: L('Soirées mises en avant ★', 'Highlighted parties ★') },
      { cle: 'passes_masques', type: 'cases', libelle: L('Pass masqués', 'Hidden passes') }, ...ETAT] },
  { cle: 'annonces', type: 'liste', libelle: L('Annonces sans page (ex. Berlin)', 'Announcements without a page (e.g. Berlin)'), champs: [
    T('nom', 'Nom', 'Name', { requis: true, max: 40 }), { cle: 'debut', type: 'date', libelle: L('Premier jour (tri)', 'First day (sorting)') },
    T('dates', 'Dates affichées', 'Dates shown', { max: 40 }), T('sous_titre', 'Sous-titre', 'Subtitle', { max: 60 }),
    PHOTOS('Photos', 'Photos'), { cle: 'lien', type: 'lien', libelle: L('Lien', 'Link'), requis: true },
    T('bouton', 'Texte du bouton', 'Button text', { max: 40 }), ...ETAT] },
  { cle: 'groupes', type: 'liste', libelle: L('Groupes WhatsApp par ville', 'WhatsApp groups by city'),
    aide: L('Vide : le lien WhatsApp des liens externes.', 'Empty: the WhatsApp link from the external links.'), champs: LIEN },
  { cle: 'externes', type: 'liste', libelle: L('Liens externes', 'External links'), champs: LIEN },
  { cle: 'reseaux', type: 'liste', libelle: L('Réseaux (bas de page)', 'Social (bottom)'), champs: LIEN },
  B('indexer', 'Visible dans Google', 'Shown in Google', { defaut: true }),
];

const TEXTES = schema.find(c => c.cle === 'textes').champs;
const img = u => imageSure(u) || '';
/** « Get *tickets.* » → Get <em>tickets.</em> ; `coupe` : le mot en couleur passe à la ligne. */
const titre = (t, coupe) => e(t).replace(/\s*\*([^*]+)\*/g, (m, x, i) => `${i ? (coupe ? '<br>' : ' ') : ''}<em>${x}</em>`);
const dehors = u => (/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : '');
const lien = (classe, href, ev, s, html, plus = '') => `<a class="${classe}" href="${e(href)}"${dehors(href)}${plus} data-lk-ev="${ev}" data-s="${e(s)}">${html}</a>`;
const section = (icone, t, suite = '') => `<div class="lk-s"><i>${icone}</i><h2>${titre(t)}</h2>${suite}</div>`;
const vignette = (src, nom, voir) => !voir('vignettes') ? '' : `<span class="lk-th">${img(src) ? `<img src="${e(img(src))}"${tailles(img(src), '68px')} alt="" width="56" height="56" loading="lazy" decoding="async">` : `<b>${e(String(nom || '?').trim().charAt(0).toUpperCase())}</b>`}</span>`;
/* prix du catalogue ; liens.js le remplace par celui de la release en cours */
const appel = (d, t, voir) => (voir('prix') && d.enVente && d.prix != null ? `<span data-lk-des="${e(d.billets_prix.join(' '))}" data-t="${e(t.des)}">${e(t.des.replace('{price}', prixBillet(d.prix, d.devise)))}</span>` : FLECHE);

function haut(v, photo, t, voir) {
  return lien(`lk-pr lk-co${photo ? '' : ' lk-pr--nu'}`, v.enVente ? v.billets : v.lien, 'liens_billets', v.ref,
    `${photo ? `<img src="${e(photo)}"${tailles(photo, '(min-width: 480px) 365px, 76vw')} alt="" width="720" height="960" fetchpriority="high" decoding="async">` : ''}${RUBANS}`
    + `<h2 class="lk-t">${titre(t.titre_billets, true)}</h2>${voir('dates') ? `<p class="lk-pr-d lk-m">${e(v.nom)}<br>${e(v.dates)}</p>` : ''}<span class="lk-bo"><span>${e(v.enVente ? t.acheter : v.bouton)}</span>${appel(v, t, voir)}</span>`);
}

function groupe(groupes, t, vagues) {
  if (!groupes.length) return '';
  return `<section class="lk-gd lk-co">${fond(vagues)}${RUBAN_GROUPE}<div class="lk-ca">${section(ICONES.whatsapp, t.titre_groupe)}<div class="lk-gs">${groupes.map(g => lien('lk-bo lk-bo--n', g.url, 'liens_groupe', g.nom, `<span>${e(g.nom)}</span>${FLECHE}`)).join('')}</div></div></section>`;
}

const LOGO = '/images/logo-makena-2026.png'; /* fond transparent : peut devenir tout noir ou tout blanc */
/* un pass dessiné comme un badge : logo d'une seule couleur (réglage), nombre de soirées en grand, ∞ pour toutes */
const badge = (p, t, logo) => `<span class="lk-bd${p.or ? ' lk-bd--or' : p.vedette ? ' lk-bd--fort' : ''}"><i class="lk-rf" aria-hidden="true"></i><img src="${e(logo)}"${tailles(logo, '40px')} alt="" width="40" height="34" loading="lazy" decoding="async">`
  + `${p.toutes || p.nombre ? `<strong aria-hidden="true">${p.toutes ? '∞' : p.nombre}</strong>` : ''}<b>${e(p.nom)}</b>${p.nombre ? `<small>${e((p.toutes ? t.passe_tout : t.passe_n).replace('{n}', p.nombre))}</small>` : ''}</span>`;
const EVENTAIL = 3; /* au-delà, les badges ne se liraient plus sur un téléphone */
function eventail(v, t, voir, logo, blanc) {
  const payants = v.passes.filter(p => p.prix != null), prix = payants.filter(p => p.devise === payants[0].devise), min = Math.min(...prix.map(p => p.prix));
  const pilule = voir('prix') && prix.length ? `<span data-lk-des="${e(prix.map(p => p.billet).join(' '))}" data-t="${e(t.des)}" data-complet="${e(t.complet)}">${e(t.des.replace('{price}', prixBillet(min, prix[0].devise)))}</span>` : e(t.voir);
  return lien('lk-ps', v.lien_passes, 'liens_pass', v.ref, `<span class="lk-ev3${voir('passes_animes') ? ' vif' : ''}${blanc ? ' blanc' : ''}">${v.passes.slice(0, EVENTAIL).map(p => badge(p, t, logo)).join('')}</span><span class="lk-ps-b"><span class="lk-n"><b>${e(t.passes)}</b><small>${e(t.passes_texte)}</small></span><span class="lk-pi">${pilule}</span></span>`);
}

function soirees(v, liste, t, voir, logo, vagues, blanc) {
  const rang = s => lien('lk-r', s.lien, 'liens_soiree', s.nom, `${vignette(s.photo, s.nom, voir)}<span class="lk-n"><b>${e(s.nom)}</b><span class="lk-m">${e(s.quand)}</span></span>`
    + `<span class="lk-pi"${s.enVente && s.billet ? ` data-lk-prix="${e(s.billet)}" data-complet="${e(t.complet)}"${voir('prix') ? '' : ' data-muet'}` : ''}>${e(voir('prix') && s.prix != null ? prixBillet(s.prix, s.devise) : t.voir)}</span>`);
  const enTete = voir('passes_haut');
  const passes = !voir('passes') || !v.passes.length ? '' : enTete ? eventail(v, t, voir, logo, blanc) : lien('lk-r', v.lien_passes, 'liens_pass', v.ref, `${voir('vignettes') ? `<span class="lk-th lk-th--p">${BILLET}</span>` : ''}<span class="lk-n"><b>${e(t.passes)}</b><small>${e(v.passes.map(p => p.nom).join(', '))}</small></span><span class="lk-pi">${e(t.voir)}</span>`);
  if (!liste.length && !passes) return '';
  return `<section class="lk-ev lk-co">${fond(vagues)}${section(BILLET, t.titre_soirees, voir('tout') ? lien('lk-tout', v.billets, 'liens_plus', v.ref, e(t.tout)) : '')}<div class="lk-ca">${enTete ? passes : ''}${liste.map(rang).join('')}${enTete ? '' : passes}</div></section>`;
}

const lieu = (l, voir) => lien('lk-r', l.lien, 'liens_plus', l.auto ? l.ref : l.nom, `${vignette(l.photo, l.nom, voir)}<span class="lk-n"><b>${e(l.nom)}</b><span class="lk-m">${e(l.dates.replace(/, \d{4}$/, ''))}</span></span>${l.bouton ? `<span class="lk-g">${e(l.bouton)}</span>` : FLECHE}`);

export function rendre(d, ctx) {
  const h = d.haut || {}, t = Object.fromEntries(TEXTES.map(c => [c.cle, String(d.textes?.[c.cle] || c.defaut)]));
  const { destinations = [] } = d._lignes || {};
  const voir = k => d.affichage?.[k] !== false; /* interrupteur jamais touché : affiché */
  const c = composerLiens(d._lignes, d.affichage?.nombre), v = c.vedette;
  const logo = img(h.logo) || img(ctx.marque?.logo) || LOGO;
  const photo = v ? img(h.photo) || img(v.photo) : '';
  const chat = voir('groupe') && c.groupes[0], lieux = voir('lieux') ? c.lieux : [];
  const nom = `<h1${voir('nom') ? '' : ' class="mk-vh"'}>${e(h.nom || ctx.marque?.nom_long || '')}</h1>`;
  const accroche = voir('accroche') && h.accroche ? `<p>${e(h.accroche)}</p>` : '';
  const entete = `${voir('logo') ? `<a class="lk-logo-l" href="/" aria-label="${e(`${h.nom || 'Makena'}, home`)}"><img src="${e(logo)}"${tailles(logo, '58px')} alt="" width="58" height="52"></a>` : ''}<div>${nom}${accroche}</div>`;
  const x = d.affichage?.cadrage, cadrage = Number.isFinite(x) ? Math.min(100, Math.max(0, Math.round(x))) : CADRAGE;
  /* les vagues de couleur ferment la photo : elles vont au premier bloc qui la suit */
  const apres = voir('groupe_apres');
  const fete = vagues => (v && voir('soirees') ? soirees(v, c.soirees, t, voir, img(h.logo_pass) || LOGO, vagues, d.affichage?.logo_passes === 'blanc') : ''), whatsapp = vagues => (voir('groupe') ? groupe(c.groupes, t, vagues) : '');
  const premier = apres ? fete(true) : whatsapp(true), second = (apres ? whatsapp : fete)(apres && !premier);
  const groupeDernier = apres && Boolean(second); /* le fond du groupe déborde : le bas de page repose le sien par-dessus */
  const corps = `<div class="lk" style="--lk-x:${cadrage}%">
 ${voir('logo') || voir('nom') || accroche ? `<header class="lk-haut">${entete}</header>` : nom}
 ${v && voir('billets') ? haut(v, voir('photo') ? photo : '', t, voir) : ''}
 ${premier}
 ${second}
 <section class="lk-fin${groupeDernier ? ' lk-co' : ''}">${groupeDernier ? fond(false) : ''}${lieux.length ? `${section(REPERE, t.titre_lieux)}<div class="lk-ca">${lieux.map(l => lieu(l, voir)).join('')}</div>` : ''}
 ${voir('site') ? lien('lk-site', '/', 'liens_site', 'site', `<span>${e(ctx.base.replace(/^https?:\/\//, ''))}</span><span>${e(t.site)}</span>`) : ''}${(voir('externes') ? c.externes : []).map(x => lien('lk-site', x.url, 'liens_externe', x.nom, `<span>${e(x.nom)}</span><span>${e(x.sous_titre || t.site)}</span>`)).join('')}
 ${voir('reseaux') && c.reseaux.length ? `<nav class="lk-soc" aria-label="Social">${c.reseaux.map(x => { const k = reseauDe(x.url, x.icone); return `<a href="${e(x.url)}"${dehors(x.url)} aria-label="${e(x.nom)}" data-ic="${k}" data-lk-ev="liens_reseau" data-s="${e(x.nom)}">${ICONES[k]}</a>`; }).join('')}</nav>` : ''}</section>
 ${v && voir('barre') ? `<div class="lk-dock" inert>${lien('lk-bo', v.enVente ? v.billets : v.lien, 'liens_billets', v.ref, `<span>${e(v.bouton)}</span>${appel(v, t, voir)}`)}${chat ? lien('lk-bo lk-bo--n lk-bo--c', chat.url, 'liens_groupe', chat.nom, ICONES.whatsapp, ` aria-label="${e(`Group chat: ${chat.nom}`)}"`) : ''}</div>` : ''}
 <div class="lk-ouvre" aria-hidden="true">${['k1', 'k2', 'f'].map(k => `<span style="--w:var(--${k})">${fond(false)}</span>`).join('')}</div>
</div>`;
  const vus = destinations.filter(l => (l === v ? voir('billets') || voir('soirees') : voir('lieux')));
  const villes = vus.map(l => l.nom).filter(Boolean);
  const liste = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: `${h.nom || 'Makena'} destinations`,
    itemListElement: vus.filter(l => l.lien).map((l, i) => ({ '@type': 'ListItem', position: i + 1, name: [l.nom, l.sous_titre].filter(Boolean).join(' · '), url: absolue(ctx.base, l.lien) })),
  };
  const partage = v && img(v.partage);
  return {
    titre: 'Makena Links · Afro Nation Week Portimão after parties',
    description: h.bio ? `${h.bio} ${villes.length ? `Next: ${villes.join(', ')}.` : ''}`.trim() : `Makena: ${villes.join(', ')}.`,
    noindex: d.indexer === false,
    image: partage || photo || null,
    image_partage: Boolean(partage),
    organisation: true,
    ld: vus.length ? [liste] : [],
    seule: true,
    sans_sortie: true,
    classe: 'lk-main',
    tete: '<link rel="stylesheet" href="/assets/site/liens.css"><script src="/assets/site/liens.js" defer></script>',
    corps,
  };
}
