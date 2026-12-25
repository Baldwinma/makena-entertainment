// Modèle « festival » : une ville, une semaine d'événements (Portimão, D.C., Paris…).
import { echappe as e, lienSur, imageSure, absolue, videoMuette } from '../echappe.mjs';
import { tt, th, compte } from '../textes.mjs';
import { discussion } from './questions.mjs';
import { periode, horaire, jour, MOIS, MOIS_LONG, JOURS, JOURS_LONG, prixBillet, instant } from '../format.mjs';
import catalogue from '../../ticket-catalog.js';
import { resoudre } from './repertoire.mjs';
import { tailles } from '../tailles.mjs';
import { grande, moyenne, prechargerFond } from '../reduite.mjs';
import { pastilles } from './pastilles.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });

const EVENEMENT = [
  T('id', 'Identifiant (lettres, chiffres, tirets)', 'Id (letters, digits, dashes)', { requis: true, max: 60 }),
  T('nom', 'Nom', 'Name', { requis: true, aide: L('Si l’event a sa page soirée (liée à cette destination), le site, les billets et les e-mails prennent le nom de cette page.', 'If the event has its own party page (linked to this destination), the site, tickets and emails use that page’s name.') }),
  { cle: 'date', type: 'date', libelle: L('Date', 'Date'), requis: true },
  { cle: 'debut', type: 'heure', libelle: L('Début', 'Start'), requis: true },
  { cle: 'fin', type: 'heure', libelle: L('Fin', 'End') },
  { cle: 'type', type: 'choix', libelle: L('Type', 'Kind'), requis: true, valeurs: ['jour', 'nuit', 'bateau'] },
  T('lieu', 'Lieu', 'Venue'),
  T('adresse', 'Adresse', 'Address'),
  { cle: 'lieu_ref', type: 'ref', source: 'lieux', libelle: L('Lieu (répertoire)', 'Venue (directory)'), aide: L('Choisi dans Commun → Répertoire : lieux. Remplace le lieu saisi à la main. Aucun lieu : rien ne s’affiche.', 'Picked from Common → Directory: venues. Replaces the venue typed by hand. No venue: nothing is shown.') },
  { cle: 'lineup', type: 'liste', libelle: L('Line-up (répertoire)', 'Line-up (directory)'), aide: L('Artistes choisis dans Commun → Répertoire : artistes. Vide : rien ne s’affiche.', 'Artists picked from Common → Directory: artists. Empty: nothing is shown.'), champs: [{ cle: 'artiste', type: 'ref', source: 'artistes', requis: true, libelle: L('Artiste', 'Artist') }] },
  TL('description', 'Description', 'Description', { requis: true }),
  T('tenue', 'Tenue', 'Dress code'),
  { cle: 'photo', type: 'image', libelle: L('Photo (sans texte)', 'Photo (no text)'), requis: true },
  { cle: 'page', type: 'lien', libelle: L('Page de la soirée', 'Party page') },
  { cle: 'billets', type: 'lien', libelle: L('Lien billets', 'Tickets link') },
  T('billet_id', 'Identifiant du billet (prix « dès »)', 'Ticket id (“from” price)', { max: 60, motif: '^[a-z0-9_]+$' }),
  T('billet_nom', 'Nom du billet affiché (vide : General admission)', 'Ticket name shown (empty: General admission)', { max: 40 }),
  TL('billet_note', 'Description du billet (facultatif)', 'Ticket description (optional)', { max: 200, aide: L('Une ou deux phrases sous le nom du billet. Ex. « Entrée avant 1 h, shot de bienvenue offert. » Vide : rien ne s’affiche.', 'One or two sentences under the ticket name. E.g. “Entry before 1 AM, free welcome shot.” Empty: nothing is shown.') }),
  { cle: 'autres_billets', type: 'liste', unique: 'billet_id', libelle: L('Autres billets de la soirée (VIP, table…)', 'Other tickets for the party (VIP, table…)'),
    aide: L('Chaque billet a ses propres releases : créez-le dans Billets (identifiant site_…, paliers de prix), puis mettez son identifiant ici. Il s’affiche sous l’entrée générale, avec son bouton Add to cart.', 'Each ticket has its own releases: create it in Tickets (site_… id, price tiers), then put its id here. It shows under general admission, with its own Add to cart button.'),
    champs: [
      T('billet_id', 'Identifiant du billet (Billets)', 'Ticket id (Tickets)', { requis: true, max: 65, motif: '^[a-z0-9_]+$' }),
      T('nom', 'Nom affiché', 'Name shown', { requis: true, max: 40, aide: L('Ex. VIP table · up to 6', 'E.g. VIP table · up to 6') }),
      TL('note', 'Description (facultatif)', 'Description (optional)', { max: 200 }),
    ] },
  { cle: 'ouverture', type: 'date', libelle: L('Ouverture des billets (vide : celle de la page)', 'Tickets open (empty: the page’s date)') },
];
const LIEN = [T('texte', 'Texte du lien', 'Link text', { requis: true }), { cle: 'href', type: 'lien', libelle: L('Adresse', 'URL'), requis: true }];

export const schema = [
  T('slug', 'Code statistiques', 'Analytics code', { requis: true, max: 40 }),
  T('ville', 'Ville', 'City', { requis: true }),
  T('pays', 'Pays', 'Country', { requis: true }),
  T('code_pays', 'Code pays (PT, US…)', 'Country code (PT, US…)', { max: 2 }),
  T('region', 'Région', 'Region'),
  T('titre', 'Grand titre', 'Main title', { requis: true, max: 80 }),
  T('titre_petit', 'Mots du titre en plus petit', 'Title words shown smaller', { max: 80, aide: L('Recopier les mots du grand titre à réduire, séparés par des virgules. Ex. « returns to ». Vide : tout le titre a la même taille.', 'Copy the words of the main title to shrink, separated by commas. E.g. “returns to”. Empty: the whole title keeps one size.') }),
  T('titre_couleur', 'Mots du titre en couleur', 'Title words in colour', { max: 80, aide: L('Recopier les mots du grand titre à colorer, séparés par des virgules. Ex. « Makena, Portimão ». Vide : aucune couleur.', 'Copy the words of the main title to colour, separated by commas. E.g. “Makena, Portimão”. Empty: no colour.') }),
  TL('accroche', 'Accroche', 'Intro line', { requis: true, max: 300 }),
  { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
  { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day'), requis: true },
  { cle: 'statut', type: 'choix', libelle: L('Statut', 'Status'), requis: true, valeurs: ['annonce', 'annonce_cache', 'en_vente', 'passe'],
    aide: L('Annoncé, billets affichés : releases et prix visibles, achat fermé. Annoncé, billets cachés : aucun billet ni prix. Les deux passent en vente à la date d’ouverture.', 'Announced, tickets shown: releases and prices visible, no checkout. Announced, tickets hidden: no tickets or prices. Both go on sale on the opening date.') },
  { cle: 'ouverture', type: 'date', libelle: L('Ouverture des billets', 'Tickets open'),
    aide: L('Date passée et statut « annonce » : la page passe en vente toute seule. Date future : « Tickets on sale » et la date. Chaque event du programme et la carte de l’accueil reprennent cette date, sauf s’ils ont la leur.', 'Past date and status “announced”: the page goes on sale by itself. Future date: “Tickets on sale” and the date. Every programme event and the home page card use this date unless they have their own.') },
  T('etiquette', 'Étiquette sur la photo', 'Photo tag', { defaut: 'Festival week' }),
  { cle: 'fomo', type: 'groupe', libelle: L('Preuve sociale sous le titre', 'Social proof under the title'), aide: L('Ex. « 10K+ » et « people partied with us last year. Don’t watch this one on stories. » Vide : rien ne s’affiche.', 'E.g. “10K+” and “people partied with us last year. Don’t watch this one on stories.” Empty: nothing shows.'), champs: [
    T('chiffre', 'Chiffre mis en avant', 'Highlighted number', { max: 12 }), T('texte', 'Phrase', 'Line', { max: 140 })] },
  { cle: 'carte', type: 'groupe', libelle: L('Carte de l’accueil (Coming up)', 'Home page card (Coming up)'), aide: L('Ville, dates, photo et étiquette viennent de cette page. Vide : réglages par défaut.', 'City, dates, photo and tag come from this page. Empty: defaults.'), champs: [
    T('ville_courte', 'Nom court de la ville (ex. D.C.)', 'Short city name (e.g. D.C.)', { max: 20 }),
    { cle: 'couleur', type: 'choix', libelle: L('Couleur', 'Colour'), valeurs: ['rose', 'orange', 'turquoise'] },
    { cle: 'vedette', type: 'booleen', libelle: L('Bordure animée (event phare)', 'Animated border (headline event)') },
    T('bouton', 'Texte du bouton (ex. See the week →)', 'Button text (e.g. See the week →)', { max: 40 }),
    { cle: 'masquer', type: 'booleen', libelle: L('Masquer de l’accueil', 'Hide from the home page'), aide: L('La carte et la pastille « Next » ne montrent plus cette destination. Sa page reste en ligne.', 'The card and the “Next” pill no longer show this destination. Its page stays online.') }] },
  { cle: 'age_min', type: 'nombre', libelle: L('Âge minimum', 'Minimum age'), requis: true },
  { cle: 'age_affiche', type: 'booleen', libelle: L('Afficher l’âge et la pièce d’identité', 'Show the age and photo ID line'),
    aide: L('Décoché : la mention n’apparaît que dans la FAQ. Son texte se change dans Réglages › Textes.', 'Off: only the FAQ mentions it. Edit the wording in Settings › Texts.') },
  { cle: 'photo_haut', type: 'image', libelle: L('Photo du haut', 'Top photo'), requis: true },
  { cle: 'image_partage', type: 'image', libelle: L('Image de partage 1200×630', 'Share image 1200×630'), requis: true },
  { cle: 'inscription', type: 'lien', libelle: L('Lien « Get notified »', '“Get notified” link'), requis: true },
  { cle: 'inscription_formulaire', type: 'booleen', libelle: L('Get notified : ancien formulaire', 'Get notified: old form'), aide: L('Décoché (conseillé) : Get notified ouvre un billet avec le seul champ e-mail, sans quitter la page. Les inscrits sont dans Ventes → Listes et reçoivent un e-mail automatique à l’ouverture des ventes (Réglages → E-mails). Coché : le long formulaire Sign up.', 'Unticked (recommended): Get notified opens a ticket with the email field only, without leaving the page. Sign-ups are in Sales → Lists and get an automatic email when tickets open (Settings → Emails). Ticked: the long Sign up form.') },
  { cle: 'notif_photo', type: 'image', libelle: L('Get notified : photo du billet', 'Get notified: ticket photo'), aide: L('Vide : la photo du haut. Cadrage : bouton Centrer.', 'Empty: the top photo. Framing: Frame button.') },
  T('notif_choix', 'Get notified : choix proposés', 'Get notified: choices offered', { max: 200, aide: L('Séparés par des virgules (ex. Afrobeats, Boat party). Vide : ceux de Réglages › Textes. Un tiret (-) : aucun choix.', 'Separated by commas (e.g. Afrobeats, Boat party). Empty: those in Settings › Texts. A dash (-): no choices.') }),
  { cle: 'packages', type: 'groupe', libelle: L('Packages (avant les billets à l’unité)', 'Passes (before single tickets)'),
    aide: L('Prix, releases et soirées incluses viennent de Billets. Affichés seulement quand la page est « en vente ». Vide : pas de section.', 'Prices, releases and included parties come from Tickets. Shown only when the page is on sale. Empty: no section.'), champs: [
    TL('accroche', 'Phrase sous le titre', 'Line under the title', { max: 240 }),
    { cle: 'liste', type: 'liste', unique: 'billet_id', libelle: L('Pass', 'Passes'), champs: [
      T('billet_id', 'Identifiant du pass (Billets)', 'Pass id (Tickets)', { requis: true, max: 60, motif: '^[a-z0-9_]+$' }),
      T('nom', 'Nom affiché', 'Display name', { requis: true, max: 40 }),
      T('accroche', 'Promesse en une phrase', 'One-line promise', { max: 120 }),
      TL('avantages', 'Avantages (un par ligne)', 'Perks (one per line)', { max: 400 }),
      T('etiquette', 'Étiquette (ex. « Most chosen », vide : aucune)', 'Tag (e.g. “Most chosen”, empty: none)', { max: 24 }),
      { cle: 'vedette', type: 'booleen', libelle: L('Mettre en avant (un seul pass : carte agrandie + message d’urgence)', 'Highlight (one pass only: larger card + urgency line)') },
      { cle: 'palette', type: 'choix', valeurs: ['standard', 'or', 'nuit'], libelle: L('Palette de la carte', 'Card palette'), aide: L('Or : cadre et fond dorés. Nuit : carte sombre.', 'Gold: golden frame and background. Night: dark card.') },
    ] },
  ] },
  { cle: 'evenements', type: 'liste', unique: 'id', libelle: L('Programme de cette édition', 'This edition’s programme'), aide: L('Rempli tout seul par les pages soirée publiées dont la « Destination parente » mène ici et dont la date tombe dans cette édition : leurs infos remplacent celles d’une ligne liée (même page ou même billet). Ici, gardez seulement ce que la page soirée n’a pas (autres billets, ouverture des ventes).', 'Filled automatically from published party pages whose “Parent destination” links here and whose date falls in this edition: their details replace those of a linked row (same page or same ticket). Keep here only what the party page lacks (other tickets, sales opening).'), champs: EVENEMENT },
  { cle: 'edition_passee', type: 'groupe', requis: true, libelle: L('Édition précédente', 'Last edition'), champs: [
    { cle: 'annee', type: 'nombre', libelle: L('Année', 'Year'), requis: true },
    { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
    { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day'), requis: true },
    { cle: 'evenements', type: 'liste', unique: 'id', libelle: L('Événements', 'Events'), champs: EVENEMENT },
  ] },
  { cle: 'galerie_etiquette', type: 'texte', libelle: L('Ajouter les photos de la médiathèque qui ont l’étiquette…', 'Add media library items tagged…'), max: 40, aide: L('Ex. portimao. Elles s’ajoutent après les photos de cette galerie.', 'E.g. portimao. They come after this gallery’s own photos.') },
  { cle: 'galerie', type: 'liste', libelle: L('Galerie', 'Gallery'), champs: [
    { cle: 'photo', type: 'image', libelle: L('Photo', 'Photo'), requis: true }, T('alt', 'Description de la photo', 'Photo description', { requis: true }), { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo ; MP4 ou WebM, 4 Mo max)', 'Short muted video (optional, replaces the photo; MP4 or WebM, 4 MB max)') }] },
  { cle: 'vibe_landing', type: 'liste', libelle: L('Landings : photos et vidéos en plus dans « The vibe » (toutes les landings de cette destination)', 'Landings: extra photos and videos in “The vibe” (all landings of this destination)'),
    aide: L('Les landings des soirées de cette destination montrent ces médias, puis la galerie ci-dessus. Pas affichés sur cette page. Autant que vous voulez.', 'This destination’s party landings show these items, then the gallery above. Not shown on this page. As many as you like.'),
    champs: [{ cle: 'photo', type: 'image', libelle: L('Photo', 'Photo'), requis: true }, T('alt', 'Description de la photo', 'Photo description', { requis: true }),
      { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo ; MP4 ou WebM, 4 Mo max)', 'Short muted video (optional, replaces the photo; MP4 or WebM, 4 MB max)') }] },
  { cle: 'avis_actif', type: 'booleen', defaut: true, libelle: L('Afficher les avis des clients (« Guest reviews ») sur la page', 'Show guest reviews on the page'), aide: L('Le bloc apparaît dès 3 avis publiés (Admin › Avis). Les clients notent la soirée depuis l’e-mail du lendemain.', 'The block shows once 3 reviews are published (Admin › Reviews). Guests rate the night from the day-after email.') },
  { cle: 'plan_actif', type: 'booleen', libelle: L('Afficher « Plan your week » (bon à savoir + guides) sur la page', 'Show “Plan your week” (good to know + guides) on the page'), aide: L('Éteint : le bloc est masqué.', 'Off: the block is hidden.') },
  { cle: 'infos', type: 'liste', libelle: L('Bon à savoir', 'Good to know'), champs: [
    { cle: 'icone', type: 'choix', libelle: L('Icône', 'Icon'), requis: true, valeurs: ['avion', 'carte', 'tshirt', 'lune', 'calendrier', 'horloge', 'billet', 'soleil'] },
    T('titre', 'Titre', 'Title', { requis: true }), TL('texte', 'Texte', 'Text', { requis: true })] },
  { cle: 'faq', type: 'liste', libelle: L('Questions', 'Questions'), champs: [
    T('q', 'Question', 'Question', { requis: true }), TL('r', 'Réponse', 'Answer', { requis: true }),
    { cle: 'lien', type: 'groupe', libelle: L('Lien après la réponse', 'Link after the answer'), champs: LIEN }] },
  { cle: 'faq_lien', type: 'groupe', libelle: L('Lien vers toutes les questions', 'Link to all questions'), champs: LIEN },
  { cle: 'guides', type: 'liste', libelle: L('Guides', 'Guides'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), T('texte', 'Texte', 'Text', { requis: true }), { cle: 'lien', type: 'lien', libelle: L('Lien', 'Link'), requis: true }] },
];

const NOM_TYPE = { jour: () => tt('partage.type_jour'), nuit: () => tt('partage.type_nuit'), bateau: () => tt('partage.type_bateau') };
/* icônes « premium » : un aplat léger (couleur du texte à 22 %) sous le trait, même dessin partout */
const ICONES = {
  avion: '<path class="a" d="M3 15.5l18-5.2c1.2-.4 1.2-2.1 0-2.4L3 3.4l2.6 6.1z"/><path d="M3 15.5l18-5.2c1.2-.4 1.2-2.1 0-2.4L3 3.4l2.6 6.1L3 15.5zM5.6 9.5H13M4 21h16"/>',
  carte: '<rect class="a" x="3" y="5" width="18" height="14" rx="3"/><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.4 1.8-2.1 3.2-2.1s2.6.7 3.2 2.1M14.5 10h3.5M14.5 13.5h3.5"/>',
  tshirt: '<path class="a" d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z"/><path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z"/>',
  lune: '<path class="a" d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5zM16 3.5v3M14.5 5h3"/>',
  calendrier: '<rect class="a" x="3.5" y="5" width="17" height="15.5" rx="3"/><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9.5 14.8l1.8 1.8 3.4-3.6"/>',
  horloge: '<circle class="a" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  billet: '<path class="a" d="M3.5 9V7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z"/><path d="M3.5 9V7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6zM14 5v2.5M14 10.8v2.4M14 16.5V19"/>',
  soleil: '<circle class="a" cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
};
const svg = n => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ICONES.lune}</svg>`;
const img = p => e(imageSure(p) || '/images/accueil/boat.webp');
const photoHaut = d => imageSure(d.photo_haut) || '/images/accueil/boat.webp';
const href = l => e(lienSur(l) || '#');

/* preuve sociale sous la date : un chiffre fort + une phrase, réglables dans l'admin ; rien si vide */
/* Preuve sociale : le chiffre agrandi et surligné, la première phrase, puis la suite dans un ton plus doux. */
const fomo = d => {
  const f = d.fomo || {}; if (!f.chiffre && !f.texte) return '';
  const t = String(f.texte || ''), i = t.search(/[.!?]\s/), [un, suite] = i < 0 ? [t, ''] : [t.slice(0, i + 1), t.slice(i + 2)];
  return `\n  <p class="fs-fomo">${f.chiffre ? `<b>${e(f.chiffre)}</b> ` : ''}${e(un)}${suite ? ` <span class="fs-fomo-s">${e(suite)}</span>` : ''}</p>`;
};

/* Grand titre : les mots recopiés dans l'admin passent en petit ou en couleur ; le texte du titre ne change pas. */
const mots = x => String(x || '').split(',').map(m => m.trim()).filter(Boolean);
export function titreStyle(d) {
  const titre = String(d.titre || ''), bas = titre.toLowerCase(), pris = [];
  for (const [liste, cls] of [[mots(d.titre_petit), 'fs-t-p'], [mots(d.titre_couleur), 'fs-t-c']]) for (const m of liste) {
    const de = bas.indexOf(m.toLowerCase()), a = de + m.length;
    if (de >= 0 && !pris.some(p => de < p.a && a > p.de)) pris.push({ de, a, cls });
  }
  pris.sort((x, y) => x.de - y.de);
  let html = '', ou = 0;
  for (const p of pris) { html += `${e(titre.slice(ou, p.de))}<span class="${p.cls}">${e(titre.slice(p.de, p.a))}</span>`; ou = p.a; }
  return html + e(titre.slice(ou));
}

/* Dates et lieu en carte d'embarquement : première soirée → avion → dernière soirée, puis ville, pays et année. */
/* nombre de jours du premier au dernier event, bornes comprises ; 0 si une date manque */
const jours = d => { const a = Date.parse(d.debut), b = Date.parse(d.fin); return Number.isFinite(a) && Number.isFinite(b) && b >= a ? Math.round((b - a) / 864e5) + 1 : 0; };
const EPINGLE = '<span class="fs-bp-pin" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M12 2.5a6.8 6.8 0 0 0-6.8 6.8c0 4.6 5.6 11 6.3 11.8a.7.7 0 0 0 1 0c.7-.8 6.3-7.2 6.3-11.8A6.8 6.8 0 0 0 12 2.5z"/><circle cx="12" cy="9.3" r="2.6" fill="var(--pin-in)"/></svg></span>';
const quai = (cle, iso) => { const t = jour(iso); return `<p class="fs-bp-d"><small>${th(cle)}</small><b>${JOURS[t.js]} ${t.j} ${MOIS[t.m - 1]}</b></p>`; };
export function embarquement(d, o = {}) {
  const seul = d.debut === d.fin, lieu = o.lieu || [d.ville, d.pays].filter(Boolean).join(', ');
  return `<div class="fs-bp${seul ? ' fs-bp--1' : ''}" role="group" aria-label="${e(`${periode(d.debut, d.fin)} · ${lieu}`)}">
   <div class="fs-bp-v">${seul ? quai('festival.bp_jour', d.debut) : `${quai(o.debut || 'festival.bp_debut', d.debut)}<span class="fs-bp-l" aria-hidden="true">${jours(d) ? `<span class="fs-bp-n">${th(jours(d) > 1 ? 'festival.bp_jours' : 'festival.bp_jour1', { n: jours(d) })}</span>` : ''}</span>${quai(o.fin || 'festival.bp_fin', d.fin)}`}</div>
   <p class="fs-bp-o">${EPINGLE}<span>${e(lieu)}</span><b class="fs-bp-a">${e(String(d.debut || '').slice(0, 4))}</b></p>
  </div>`;
}

function haut(d) {
  const ed = d.edition_passee || {};
  return `<section class="fs-hero" id="top">
 <div class="fs-hg">
 <div class="fs-ph" style="background-image:url(${e(grande(photoHaut(d)))})" role="img" aria-label="${e(tt('festival.photo', { city: d.ville }))}">${pastilles([d.age_affiche ? `${e(d.age_min)}+` : '', e(d.etiquette || '')])}</div>
 <div class="fs-ht mk-wrap">
  <h1>${titreStyle(d)}</h1>
  ${embarquement(d)}${fomo(d)}
  <p class="fs-accroche">${e(d.accroche)}</p>
  <div class="fs-cd" data-cible="${e(instant(d.debut, null, d.ville, d.pays))}" aria-hidden="true" hidden>${compte('festival.avant', true)}</div>
  ${annonceDe(d) && bientot(ouv(d.ouverture)) ? `<p class="fs-ouv mk-mono">${th('festival.vente_le', { date: `${jourMois(d.ouverture)}, ${d.ouverture.slice(0, 4)}` })}</p>` : ''}
  <div class="fs-bt">${lesPasses(d).length ? `<a class="mk-btn mk-btn--org" href="#passes" data-mk-ev="fest_passes" data-s="${e(d.slug)}">${th('passes.cta')}</a>` : `<a class="mk-btn mk-btn--org" href="${href(d.inscription)}" ${attrNotif(d)} data-mk-ev="fest_notify" data-s="${e(d.slug)}">${th('partage.inscrire')}</a>`}${(d.evenements || []).length ? `<a class="mk-btn mk-btn--line" href="#programme">${th('festival.billets_unite')}</a>` : ''}</div>
 </div></div>
</section>`;
}

/* ouverture des billets : date ISO valide ou '' ; « aujourd'hui » en UTC, comme les dates saisies */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ouv = x => (ISO.test(x || '') ? x : '');
const auj = () => new Date().toISOString().slice(0, 10);
const bientot = o => o && o > auj();
const jourMois = iso => { const t = jour(iso); return `${MOIS[t.m - 1]} ${t.j}`; };
/** Les deux annonces : « annonce » (billets affichés, achat fermé) et « annonce_cache » (aucun billet). */
const annonceDe = d => d.statut === 'annonce' || d.statut === 'annonce_cache';
/** Vente d'une soirée du programme : ouverte, aperçu (billets sans achat) ou cachée. */
const venteDe = d => (d.statut === 'annonce' ? 'apercu' : d.statut === 'annonce_cache' ? 'cache' : 'ouvert');
/** Annonce et date d'ouverture atteinte : la page est en vente. */
const avecOuverture = d => (annonceDe(d) && ouv(d.ouverture) && !bientot(ouv(d.ouverture)) ? { ...d, statut: 'en_vente' } : d);
/** La destination vend aujourd'hui : statut « en vente », ou annonce dont la date d'ouverture est atteinte. */
export const enVenteAujourdhui = d => avecOuverture(d).statut === 'en_vente';

/* partage discret (maquette S3) : copie le lien qui ouvre le programme sur ce jour et cette soirée */
const LIEN_ICONE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>';
function carte(ev) {
  /* lieu juste après l'horaire, sans libellé ; rien quand il n'est pas connu (jamais de « TBA ») */
  const lieu = [ev.lieu, ev.adresse].filter(Boolean).join(', ');
  const artistes = (ev._artistes || []).map(a => a.nom);
  return `<article class="fs-ev" id="soiree-${e(ev.id)}" data-id="${e(ev.id)}"${ev._partage ? ` data-partage="${e(ev._partage)}"` : ''} data-type="${e(ev.type)}"><img class="fs-th" src="${img(ev.photo)}"${tailles(imageSure(ev.photo) || '/images/accueil/boat.webp', '(min-width: 768px) 480px, 100vw')} alt="" width="480" height="160" loading="lazy" decoding="async">`
    + `<div class="fs-eb"><div class="fs-nt"><h4>${ev._landing ? `<a class="fs-nl" href="${e(ev._landing)}">${e(ev.nom)}</a>` : e(ev.nom)}</h4><button class="fs-sh" type="button" data-mk-ev="fest_share" aria-label="${e(tt('festival.partager', { name: ev.nom }))}">${LIEN_ICONE}</button></div><p class="fs-m"><i aria-hidden="true"></i><span>${e(NOM_TYPE[ev.type] ? NOM_TYPE[ev.type]() : '')} · ${e(horaire(ev))}</span>${lieu ? `<span class="fs-lieu" title="${e(lieu)}">${e(lieu)}</span>` : ''}</p>`
    + (ev._prog && artistes.length ? `<p class="fs-lu">${th('festival.lineup', { names: artistes.join(' · ') })}</p>` : '') + (ev.tenue ? `<p class="fs-tag">${th('festival.tenue', { dress: ev.tenue })}</p>` : '')
    + `<p class="fs-ds">${e(ev.description)}</p>${achat(ev)}</div></article>`;
}

/** Bas de carte : « On sale … » avant l'ouverture ; au programme, le tiroir de billets de la soirée ; sinon le prix.
 *  Les pages des soirées sont archivées (2026-12-13) : tout se passe ici. */
function achat(ev) {
  if (ev._vente === 'cache') return bientot(ev._ouv) ? `<p class="fs-px fs-bientot">${th('festival.bientot', { date: jourMois(ev._ouv) })}</p>` : '';
  if (bientot(ev._ouv) && ev._vente !== 'apercu') return `<p class="fs-px fs-bientot">${th('festival.bientot', { date: jourMois(ev._ouv) })}</p>`;
  const px = prixDes(ev);
  if (!px) return '';
  if (!ev._prog) return `<p class="fs-px">${e(px)}</p>`;
  /* maquette B1 : l'entrée générale, puis chaque autre billet de la soirée, chacun avec ses releases */
  const billets = [{ billet_id: ev.billet_id, nom: ev.billet_nom || tt('evenement.entree'), note: ev.billet_note, principal: true }, ...(ev.autres_billets || [])]
    .map(x => ({ ...x, b: x.billet_id && catalogue.getTicketDefinition(x.billet_id) })).filter(x => x.b);
  return billets.length ? billets.map(x => tiroir(ev, x, ev._vente === 'apercu')).join('') : `<p class="fs-px">${e(px)}</p>`;
}

const montant = (a, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: (c || 'eur').toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
const court = n => String(n || '').replace(/ Release$/, '');
/** Tiroir toujours ouvert (maquette W4) : entrée et âge, 4 releases (l'en-cours d'abord), − quantité +, Add to cart.
 *  Jamais de quantité en stock. La barre de paiement est posée par programme.js au premier ajout. */
/** Le billet e-mail seul est la règle ; l'ancien formulaire coché, ou un autre lien que Sign up, garde le lien. */
const billetCourt = d => !d.inscription_formulaire && (!d.inscription || d.inscription === '/sign-up');
/** Adresse qui ouvre le billet d'une destination depuis une autre page, ou '' (déjà en vente, ancien formulaire). */
export const lienNotif = (d, chemin) => (chemin && billetCourt(d) && !enVenteAujourdhui(d) ? `${chemin}#get-notified` : '');
/** Get notified : billet e-mail seul (liste.js), sinon le formulaire Sign up (notif.js). */
const attrNotif = d => (billetCourt(d) ? `data-liste="notif:${e(d.slug)}"` : 'data-nt');
/** Choix facultatifs du billet : ceux de la page, sinon ceux des Textes ; « - » : aucun. */
const choixNotif = d => [...new Set(String(d.notif_choix || tt('liste.billet_choix')).split(/[,;\n]/).map(x => x.trim().slice(0, 40)).filter(x => x && x !== '-'))].slice(0, 6);
/** Billet « Get notified » (liste.js) : dans un <template>, rien n'est chargé ni affiché avant le toucher. */
function billetNotif(d) {
  const v = { city: d.ville }, choix = choixNotif(d), avant = 'data-lb-avant', apres = 'data-lb-apres hidden';
  return `<template id="ls-billet"><div class="lb"><i class="lb-s"></i><i class="lb-s"></i><button type="button" class="nt-x lb-x" aria-label="${e(tt('commun.fermer'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button><div class="lb-t">
 <div class="lb-g"><div class="lb-ph" style="background-image:url(${e(moyenne(imageSure(d.notif_photo) || photoHaut(d)))})"></div><div class="lb-i"><h2 id="lb-h" data-brut tabindex="-1"><span ${avant}>${e(d.ville)}</span><span ${apres}>${th('liste.billet_ok', v)}</span></h2><p>${e(periode(d.debut, d.fin))}</p></div></div>
 <div class="lb-d"><div class="lb-c">
  <form class="lb-f" ${avant} novalidate><p class="lb-p">${th('liste.billet_p', v)}</p><label for="lb-e">${th('liste.email')}</label><input id="lb-e" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" maxlength="254" required aria-describedby="lb-err"><p class="ls-err" id="lb-err" role="alert" hidden></p><button type="submit" class="mk-btn mk-btn--org">${th('liste.billet_envoyer')}</button></form>
  <p ${apres} role="status">${th('liste.billet_suite')}</p>
  ${choix.length ? `<div class="lb-q" role="group" aria-labelledby="lb-q"><p id="lb-q">${th('liste.billet_q')} <span>${th('liste.billet_option')}</span></p><div>${choix.map(c => `<button type="button" data-lb-choix="${e(c)}" aria-pressed="false">${e(c)}</button>`).join('')}</div></div>` : ''}
  <div ${apres} class="lb-fin"><button type="button" class="mk-btn mk-btn--org" data-lb-inviter>${th('liste.billet_inviter')}</button>
   <details><summary>${th('liste.billet_plus')}</summary><form class="lb-f" data-lb-plus novalidate><label for="lb-n">${th('liste.billet_prenom')}</label><input id="lb-n" name="prenom" autocomplete="given-name" autocapitalize="words" maxlength="80"><label for="lb-w">${th('liste.billet_tel')}</label><input id="lb-w" type="tel" name="tel" autocomplete="tel" inputmode="tel" maxlength="24" placeholder="+33 6 12 34 56 78" aria-describedby="lb-err2"><p class="ls-err" id="lb-err2" role="alert" hidden></p><button type="submit" class="mk-btn mk-btn--line">${th('liste.billet_garder')}</button></form></details><p class="lb-garde" role="status" hidden>${th('liste.billet_garde')}</p></div>
 </div><div class="lb-b"><i class="lb-cb" aria-hidden="true"></i><p ${avant}>${th('liste.billet_spam')}</p><p ${apres} data-lb-pris>${e(d.ville)}</p></div></div>
</div></div></template>`;
}

function tiroir(ev, { b, billet_id, nom, note, principal }, apercu = false) {
  const cur = b.currency || 'eur', tiers = catalogue.getTicketTiers(b);
  const i0 = Math.max(0, tiers.findIndex(t => t.amount === b.amount)), debut = Math.max(0, Math.min(i0, tiers.length - 4));
  const t = jour(ev.date);
  const rl = tiers.length > 1 ? `<ol class="fs-rl" aria-label="${e(tt('evenement.releases'))}">${tiers.map((x, k) => `<li data-t="${e(x.id)}"${k === i0 ? ' class="now"' : k < i0 ? ' class="done"' : ''}${k < debut || k > debut + 3 ? ' hidden' : ''}><small>${th(k === i0 ? (apercu ? 'evenement.r_ouv' : 'evenement.r_vente') : k < i0 ? 'evenement.r_fini' : k === tiers.length - 1 ? 'evenement.r_der' : 'evenement.r_suite')}</small><span>${e(court(x.name))}</span><b>${e(montant(x.amount, cur))}</b></li>`).join('')}</ol>` : '';
  /* annonce, billets affichés : releases et prix, pas d'achat (la date d'ouverture si elle est connue) */
  if (apercu) return `<div class="fs-dr fs-dr--ap" data-ev="${e(ev.id)}"><p class="fs-ga mk-mono">${e(nom)}${ev._age ? ` · ${th('festival.age_id', { age: ev._age })}` : ''}</p>${note ? `<p class="fs-gn">${e(note)}</p>` : ''}${rl}`
    + `<p class="fs-px fs-bientot">${bientot(ev._ouv) ? th('festival.bientot', { date: jourMois(ev._ouv) }) : th('festival.pas_encore')}</p></div>`;
  return `<div class="fs-dr" data-ticket-id="${e(billet_id)}" data-ev="${e(ev.id)}" data-nom="${e(b.name)}" data-prix="${e(b.amount)}" data-devise="${e(cur)}" data-max="10" data-quand="${e(`${JOURS[t.js]} ${t.j}`.toUpperCase())}" data-soiree="${e(principal ? ev.nom : `${ev.nom} · ${nom}`)}" data-nuit="${ev.type === 'jour' ? '0' : '1'}">`
    + `<p class="fs-ga mk-mono">${e(nom)}${ev._age ? ` · ${th('festival.age_id', { age: ev._age })}` : ''}</p>${note ? `<p class="fs-gn">${e(note)}</p>` : ''}${rl}`
    + `<div class="fs-da"><span class="fs-stp"><button class="fs-qm" type="button" aria-label="${e(tt('evenement.moins', { name: principal ? ev.nom : `${ev.nom} · ${nom}` }))}" disabled>−</button><output aria-live="polite">1</output><button class="fs-qp" type="button" aria-label="${e(tt('evenement.plus', { name: principal ? ev.nom : `${ev.nom} · ${nom}` }))}">+</button></span>`
    + `<div class="fs-dab"><button class="mk-btn fs-buy" type="button" data-mk-ev="fest_event_buy">${th('partage.reserver')}</button><button class="mk-btn fs-add" type="button" data-mk-ev="fest_event_cart">${th('evenement.ajouter')}</button></div></div></div>`;
}

/** « From €15 » : le plus petit prix des paliers du billet (catalogue du serveur). */
function prixDes(ev) {
  const b = ev.billet_id && catalogue.getTicketDefinition(ev.billet_id);
  if (!b) return '';
  const min = Math.min(...catalogue.getTicketTiers(b).map(t => t.amount));
  return Number.isFinite(min) ? tt('festival.des', { price: prixBillet(min, b.currency) }) : '';
}

/** Liste d'événements groupés par jour, avec la barre de jours (filtre). */
function parJour(liste, annee) {
  const evs = [...liste].sort((a, b) => (a.date + (a.debut || '')).localeCompare(b.date + (b.debut || '')));
  const jours = [];
  for (const ev of evs) { if (!jours.length || jours.at(-1)[0] !== ev.date) jours.push([ev.date, []]); jours.at(-1)[1].push(ev); }
  const seg = [];
  const grp = [];
  for (const [j, l] of jours) {
    const t = jour(j), n = l.length;
    seg.push(`<button type="button" data-j="${e(j)}" aria-pressed="false" aria-label="${JOURS_LONG[t.js]}, ${MOIS_LONG[t.m - 1]} ${t.j}"><small>${JOURS[t.js]}</small><b>${t.j}</b></button>`);
    grp.push(`<div class="fs-jour" data-j="${e(j)}"><h3><span class="fs-jd">${JOURS_LONG[t.js]}, ${MOIS_LONG[t.m - 1]} ${t.j}</span><i aria-hidden="true"></i><span class="fs-jn">${th(n === 1 ? 'festival.un' : 'festival.plusieurs', { n })}</span></h3>${l.map(carte).join('')}</div>`);
  }
  seg.push(`<button type="button" data-j="" aria-pressed="true" aria-label="${e(tt('festival.tous_jours'))}"><b>${th('festival.tous')}</b></button>`);
  return { n: evs.length, html: `<div class="fs-seg" role="group" aria-label="${e(tt('festival.filtre', { year: annee }))}" hidden><span class="fs-bb" aria-hidden="true"></span>${seg.join('')}</div>\n <div class="fs-vue">${grp.join('')}</div>` };
}

/** Packages : pass du catalogue. En vente : interactifs. Annonce : aperçu sans achat (CTA = « Get notified »). */
function lesPasses(d) {
  if (d.statut !== 'en_vente' && d.statut !== 'annonce') return []; // annonce_cache : aucun pass
  if (d.statut === 'annonce' && !((d.packages || {}).liste || []).length) return [];
  return ((d.packages || {}).liste || []).map(p => ({ p, b: catalogue.getTicketDefinition(p.billet_id) }))
    .filter(x => x.b && (catalogue.choixDuPass(x.p.billet_id) || (x.b.includedEventIds || []).length));
}

const OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
/* cloche de la carte « Get notified » : elle sonne de temps en temps (immobile si mouvement réduit) */
const CLOCHE = '<svg class="pk-nt-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>';
const NON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

/** Prix par entrée d'un pass, sans frais, arrondi à l'unité (le script fait le même calcul). */
const parEntree = (montant, n) => Math.round(montant / n / 100) * 100;

function cartePass({ p, b }, d, top) {
  const apercu = d.statut === 'annonce';
  const choix = catalogue.choixDuPass(p.billet_id, d.evenements);
  const soirees = choix ? choix.soirees : catalogue.soireesIncluses(p.billet_id, d.evenements);
  const evs = (d.evenements || []).filter(ev => soirees.includes(ev.billet_id));
  const n = choix ? choix.nombre : soirees.length;
  const tiers = catalogue.getTicketTiers(b), t1 = tiers[0];
  const cur = b.currency || 'eur';
  const types = ['jour', 'nuit', ...((d.evenements || []).some(ev => ev.type === 'bateau') ? ['bateau'] : [])];
  const inclus = types.map(ty => { const oui = evs.some(ev => ev.type === ty); return `<li class="${oui ? 'oui' : 'non'}">${oui ? OK : NON}<span>${th('passes.' + ty)}</span><span class="mk-vh">: ${th(oui ? 'passes.inclus' : 'passes.non_inclus')}</span></li>`; }).join('');
  /* valeur des mêmes soirées en billets seuls (premier palier de chacune), comme le script la recalcule */
  const seuls = soirees.map(id => { const bd = catalogue.getTicketDefinition(id); const t = bd && catalogue.getTicketTiers(bd)[0]; return t ? t.amount : 0; }).filter(x => x > 0);
  const valeur = choix ? Math.round(seuls.reduce((a, x) => a + x, 0) / Math.max(seuls.length, 1)) * n : seuls.reduce((a, x) => a + x, 0);
  const av = String(p.avantages || '').split('\n').map(x => x.trim()).filter(Boolean);
  const pick = apercu
    ? `<div class="pk-nt"><p class="pk-nt-k mk-mono">${th('passes.nt_k')}</p><p class="pk-nt-t">${th('passes.nt_t')}</p><a class="pk-nt-b" href="${href(d.inscription)}" ${attrNotif(d)} data-mk-ev="fest_notify" data-s="${e(d.slug)}">${CLOCHE}<span>${th('partage.inscrire')}</span></a></div>`
    : (choix ? `<div class="pk-pick"><p class="pk-cnt mk-mono"><span class="pk-cl">${th('passes.vos')}</span><b class="pk-ctr"><span class="pk-k">0</span> / ${n}</b><b class="pk-pret" hidden>${OK}${th('passes.pret_c')}</b></p><div class="pk-sl" aria-hidden="true">${'<i></i>'.repeat(n)}</div><ol class="pk-pl" hidden></ol><p class="pk-sn">${th('passes.aucun')}</p></div>
  <button type="button" class="mk-btn mk-btn--org pk-bk" hidden>${th('passes.reserver')}</button>
  <button type="button" class="mk-btn mk-btn--org pk-ch" aria-haspopup="dialog" aria-controls="pk-sheet">${th('passes.choisir', { n })}</button>`
    : `<button type="button" class="mk-btn mk-btn--org pk-add">${th('passes.prendre', { name: p.nom })}</button>`);
  return `<article class="pk-c${['or', 'nuit'].includes(p.palette) ? ' pk-' + p.palette : ''}${top ? ' pk-top' : ''}" data-pass="${e(p.billet_id)}" data-nombre="${choix ? n : 0}" data-nom="${e(b.name)}" data-titre="${e(p.nom)}" data-prix="${e(t1.amount)}" data-devise="${e(cur)}" data-soirees="${e(soirees.join(' '))}">
  ${p.etiquette ? `<p class="pk-tag mk-mono">${e(p.etiquette)}</p>` : ''}
  <div class="pk-hd1"><h3 class="pk-nm" data-1l="libre">${e(p.nom)}</h3>${p.accroche ? `<p class="pk-al">${e(p.accroche)}</p>` : ''}</div>
  <p class="pk-ct mk-mono">${th(choix ? 'passes.nombre' : 'passes.tout', { n })}</p>
  <div class="pk-prix"><p class="pk-px"><b>${e(prixBillet(t1.amount, cur))}</b><span class="pk-cmp"${valeur - t1.amount >= 100 ? '' : ' hidden'}><s>${e(prixBillet(valeur, cur))}</s> ${th('passes.seuls')}</span>${n ? `<span class="pk-pe">${th('passes.par_entree', { price: prixBillet(parEntree(t1.amount, n), cur) })}</span>` : ''}</p>${tiers.length > 1 ? `<ol class="pk-ph" aria-label="${e(tt('passes.phases'))}">${tiers.map((t, k) => `<li data-t="${e(t.id)}"${k === 0 ? ' class="now"' : ''}${k > 2 ? ' hidden' : ''}><span>${e(String(t.name).replace(/ Release$/, ''))}</span><b>${e(prixBillet(t.amount, cur))}</b></li>`).join('')}<li class="pk-mtc"${tiers.length > 3 ? '' : ' hidden'}><span>${th('passes.suite')}</span></li></ol>` : ''}<p class="pk-rel" aria-live="polite"></p></div>
  <ul class="pk-in">${inclus}</ul>
  ${av.length ? `<ul class="pk-li">${av.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : ''}
  <div class="pk-stub">${top && !apercu ? pick.replace('<button', `<p class="pk-fomo"><i aria-hidden="true"></i>${th('passes.fomo')}</p><button`) : pick}</div>
</article>`;
}

/* icône du type de soirée dans la feuille de choix */
const ICONE_TYPE = {
  jour: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',
  nuit: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/><path d="M17 3.5v3M15.5 5h3"/></svg>',
  bateau: '<svg viewBox="0 0 24 24"><path d="M3 16l1.5 3.5h15L21 16H3z"/><path d="M12 3v13M12 4l6 9h-6"/><path d="M2.5 21.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/></svg>',
};

/** Feuille de choix : soirées des pass au choix, groupées par jour ; le script n'affiche que celles du pass ouvert. */
function feuille(d, ps) {
  const ids = new Set(ps.flatMap(({ p }) => (catalogue.choixDuPass(p.billet_id, d.evenements) || { soirees: [] }).soirees));
  const evs = (d.evenements || []).filter(ev => ids.has(ev.billet_id)).sort((a, b) => (a.date + (a.debut || '')).localeCompare(b.date + (b.debut || '')));
  if (!evs.length) return '';
  const jours = [];
  for (const ev of evs) { if (!jours.length || jours.at(-1)[0] !== ev.date) jours.push([ev.date, []]); jours.at(-1)[1].push(ev); }
  const opt = ev => { const bd = catalogue.getTicketDefinition(ev.billet_id); const t = bd && catalogue.getTicketTiers(bd)[0];
    return `<div class="pk-o" data-e="${e(ev.billet_id)}" data-type="${e(ev.type)}" data-prix="${e(t ? t.amount : 0)}" data-nom="${e(ev.nom)}"><span class="pk-oi" aria-hidden="true">${ICONE_TYPE[ev.type] || ICONE_TYPE.nuit}</span><span class="pk-ot"><b>${e(ev.nom)}</b><small>${e(NOM_TYPE[ev.type] ? NOM_TYPE[ev.type]() : '')} · ${e(horaire(ev))}</small></span><span class="pk-stp"><button type="button" class="pk-mi" aria-label="${e(tt('passes.moins', { name: ev.nom }))}" disabled>−</button><output aria-live="off">0</output><button type="button" class="pk-pl" aria-label="${e(tt('passes.plus', { name: ev.nom }))}">+</button></span></div>`; };
  const corps = jours.map(([j, l]) => { const t = jour(j); return `<div class="pk-j"><h4>${JOURS[t.js]} · ${MOIS[t.m - 1]} ${t.j}</h4>${l.map(opt).join('')}</div>`; }).join('');
  return `<dialog id="pk-sheet" class="pk-sh mk-glisse" aria-labelledby="pk-t">
  <div class="pk-hd"><div><p class="pk-k2 mk-mono"></p><h3 id="pk-t"></h3></div><button type="button" class="pk-x" aria-label="${e(tt('commun.fermer'))}">×</button><div class="pk-prog" aria-hidden="true"></div></div>
  <div class="pk-bd"><p class="pk-hi">${th('passes.aide')}</p>${corps}</div>
  <div class="pk-ft"><p><b class="pk-n">0 / 0</b><span class="pk-st" aria-live="polite"></span></p><button type="button" class="mk-btn mk-btn--org pk-ok" disabled>${th('passes.valider')}</button></div>
</dialog>`;
}

function passes(d) {
  const ps = lesPasses(d);
  if (!ps.length) return '';
  const apercu = d.statut === 'annonce';
  const acc = (d.packages || {}).accroche;
  return `<section class="pk" id="passes"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('passes.titre')}</h2>
 ${acc ? `<p class="pk-in0">${e(acc)}</p>` : ''}
 <div class="pk-g">${ps.map(x => cartePass(x, d, x === ps.find(y => y.p.vedette))).join('\n')}</div>
 ${!apercu && (d.evenements || []).length ? `<a class="pk-un" href="#programme"><span>${th('passes.unite')}</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6"/></svg></a>` : ''}
</div>
${apercu ? '' : feuille(d, ps)}
</section>`;
}

/** Plus petit prix de départ des pass (barre du bas). */
const desPass = ps => { const l = ps.map(({ b }) => ({ a: catalogue.getTicketTiers(b)[0].amount, c: b.currency || 'eur' })).sort((x, y) => x.a - y.a)[0]; return l ? prixBillet(l.a, l.c) : ''; };

/** Programme de l'édition à venir. */
function programme(d) {
  if (!(d.evenements || []).length) return '';
  const { n, html } = parJour(d.evenements.map(ev => ({ ...ev, _ouv: ouv(ev.ouverture) || ouv(d.ouverture), _prog: true, _vente: venteDe(d), _age: d.age_affiche ? d.age_min : 0 })), String(d.debut).slice(0, 4));
  return `<section class="fs-rc fs-pg" id="programme"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('festival.programme')}</h2>
 <p class="mk-mono fs-sub">${e(periode(d.debut, d.fin))} · ${th(n === 1 ? 'festival.un' : 'festival.plusieurs', { n })}</p>
 ${html}
</div></section>`;
}

/** Pages « Plan your week » (guides) : les soirées de la destination liée, filtrées par type, avec la billetterie sur
 *  chacune, puis quelques soirées de l'édition passée. Sans soirée du type au programme : toute la semaine en vente. */
export function soireesGuide(f0, { type = 'tout', passees = 4, repertoire } = {}) {
  if (!f0 || typeof f0 !== 'object') return { avenir: '', passe: '' };
  const f = avecOuverture(f0);
  const du = l => (type === 'tout' ? l : l.filter(ev => ev.type === type));
  const prog = (f.evenements || []).map(ev => ({ ...resoudre(ev, repertoire), _ouv: ouv(ev.ouverture) || ouv(f.ouverture), _prog: true, _vente: venteDe(f), _age: f.age_affiche ? f.age_min : 0 }));
  const choix = du(prog);
  const liste = choix.length ? choix : prog;
  const annee = String(f.debut || '').slice(0, 4);
  const lien = href(f.page_lien || '/');
  const avenir = liste.length ? `<section class="fs-rc fs-pg gd-ev" id="a-venir"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th(choix.length ? `pages.vente_${type}` : 'pages.vente_semaine', { year: annee })}</h2>
 <p class="mk-mono fs-sub">${e(periode(f.debut, f.fin))} · ${th(liste.length === 1 ? 'festival.un' : 'festival.plusieurs', { n: liste.length })}</p>
 ${choix.length ? '' : `<p class="vo-intro">${th('pages.sans_type', { year: annee })}</p>`}
 <div class="fs-vue">${[...liste].sort((a, b) => (a.date + (a.debut || '')).localeCompare(b.date + (b.debut || ''))).map(carte).join('')}</div>
 <a class="mk-btn mk-btn--line fs-plus" href="${lien}#programme">${th('festival.voir_programme')} →</a>
</div></section>` : '';
  const ed = f.edition_passee || {};
  const anciens = du(ed.evenements || []).slice(0, Math.max(0, passees));
  const passe = anciens.length ? `<section class="fs-rc gd-ev" id="l-an-dernier"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('pages.an_dernier', { year: ed.annee })}</h2>
 <p class="mk-mono fs-sub">${e(periode(ed.debut, ed.fin))}</p>
 <div class="fs-vue">${anciens.map(carte).join('')}</div>
</div></section>` : '';
  return { avenir, passe };
}

const section = (cls, id, titre, corps) => `<section class="${cls}" id="${id}"><div class="mk-wrap">\n <h2 class="fs-h2 fs-rv">${titre}</h2>\n ${corps}\n</div></section>`;

const galerie = d => (d.galerie.length ? section('fs-gal', 'gal', th('festival.ambiance'),
  `<div class="fs-strip" tabindex="0" role="group" aria-label="${e(tt('festival.photos'))}">${d.galerie.map(g => `<figure class="fs-gp"><img src="${img(g.photo)}"${tailles(imageSure(g.photo) || '/images/accueil/boat.webp', '(min-width: 768px) 400px, 80vw')} alt="${e(g.alt)}" width="400" height="500" loading="lazy" decoding="async">${videoMuette(g.video, imageSure(g.photo), g.alt)}</figure>`).join('')}</div>`) : '');

/* Plan your week (maquette F3) : les infos pratiques en liste compacte, puis les guides en tuiles de couleur.
   Masqué tant que l'admin ne l'active pas. */
function plan(d) {
  if (!d.plan_actif || !(d.infos.length || d.guides.length)) return '';
  const liste = d.infos.length ? `<ul class="fs-pl">${d.infos.map(i => `<li class="fs-rv"><span class="fs-ico">${svg(i.icone)}</span><span><h3>${e(i.titre)}</h3><p>${e(i.texte)}</p></span></li>`).join('')}</ul>` : '';
  const tuiles = d.guides.length ? `<p class="fs-pk mk-mono">${th('festival.plus_loin')}</p><div class="fs-pg2">${d.guides.map(g => `<a href="${href(g.lien)}"><span class="mk-mono">${th('festival.guide')}</span><b>${e(g.titre)} <i aria-hidden="true">→</i></b></a>`).join('')}</div>` : '';
  return section('fs-pw', 'plan', th('festival.guides'), `${liste}\n ${tuiles}`);
}

function faq(d) {
  if (!d.faq.length) return '';
  const qs = discussion(d.faq.map(q => ({ q: q.q, r: q.r, lien: q.lien && q.lien.href ? { href: href(q.lien.href), texte: q.lien.texte } : null })), '', 'fs-rv');
  const plus = d.faq_lien && d.faq_lien.href ? `<a class="mk-btn mk-btn--line fs-plus" href="${href(d.faq_lien.href)}">${e(d.faq_lien.texte)} →</a>` : '';
  /* « Plan your week » masqué : les guides restent liés ici (Google et visiteurs) ; affiché, ils n'ont qu'une maison */
  const guides = !d.plan_actif && d.guides.length ? `<p class="fs-gl"><span class="mk-mono">${th('festival.plus_loin')}</span> ${d.guides.filter(g => g.lien).map(g => `<a href="${href(g.lien)}">${e(g.titre)}</a>`).join('<i aria-hidden="true"> · </i>')}</p>` : '';
  return section('fs-fq', 'faq', th('partage.reponses'), `${qs}\n ${plus}${guides}`);
}

/* Avis (AU6) : bloc vide rendu masqué, rempli par avis.js (dès 3 avis publiés, ou formulaire si l'adresse porte ?avis=). */
function avisSoirees(d) {
  if (d.avis_actif === false) return '';
  const ids = [...new Set((d.evenements || []).flatMap(ev => [ev.billet_id, ...(ev.autres_billets || []).map(x => x.billet_id)]).filter(Boolean))];
  if (!ids.length) return '';
  return `<section class="fs-av" id="avis" data-avis="${e(ids.join(','))}" hidden><div class="mk-wrap">\n <h2 class="fs-h2">${th('avis.titre')}</h2>\n <div class="fs-av-in" aria-live="polite"></div>\n</div></section>`;
}

/* SEO : chaque soirée du programme déclarée à Google (Event schema.org), avec la fourchette de prix de ses releases.
   Sans lieu saisi : la ville de la destination. Annonce cachée : pas de prix. */
const lendemainDe = j => { const t = new Date(j + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
function offreDe(ev, d, url) {
  if (d.statut === 'annonce_cache') return null;
  const b = ev.billet_id && catalogue.getTicketDefinition(ev.billet_id);
  const prix = b ? catalogue.getTicketTiers(b).map(t => t.amount).filter(Number.isFinite) : [];
  if (!prix.length) return null;
  return { '@type': 'AggregateOffer', url, priceCurrency: (b.currency || 'eur').toUpperCase(),
    lowPrice: (Math.min(...prix) / 100).toFixed(2), highPrice: (Math.max(...prix) / 100).toFixed(2),
    availability: annonceDe(d) ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock',
    ...(ouv(ev.ouverture) || ouv(d.ouverture) ? { validFrom: ouv(ev.ouverture) || ouv(d.ouverture) } : {}) };
}
/* La destination : fourchette de toutes ses soirées (même devise), ouverture des ventes de la page. */
function offreDestination(soirees, d, url) {
  const o = soirees.map(s => s.offers).filter(Boolean);
  const devises = new Set(o.map(x => x.priceCurrency));
  if (!o.length || devises.size !== 1) return null;
  return { '@type': 'AggregateOffer', url, priceCurrency: [...devises][0],
    lowPrice: Math.min(...o.map(x => +x.lowPrice)).toFixed(2), highPrice: Math.max(...o.map(x => +x.highPrice)).toFixed(2),
    availability: o[0].availability, ...(ouv(d.ouverture) ? { validFrom: ouv(d.ouverture) } : {}) };
}
/* Artistes du line-up (répertoire) : seulement ceux saisis, jamais inventés. */
const performers = ev => (ev._artistes || []).filter(a => a && a.nom).map(a => ({ '@type': 'Person', name: a.nom }));
function soireesLd(d, ctx, organizer) {
  return (d.evenements || []).filter(ev => ev.nom && /^\d{4}-\d{2}-\d{2}$/.test(ev.date || '') && /^[\w-]+$/.test(String(ev.id || ''))).map(ev => {
    const url = ev._landing ? ctx.base + ev._landing : `${ctx.url}#soiree-${ev.id}`;
    const debut = /^\d{2}:\d{2}$/.test(ev.debut || '') ? ev.debut : '';
    const s = { '@type': 'Event', name: ev.nom, startDate: debut ? `${ev.date}T${debut}` : ev.date, url,
      eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: ev.lieu || `${d.ville}, ${d.pays}`, address: { '@type': 'PostalAddress', ...(ev.adresse ? { streetAddress: ev.adresse } : {}), addressLocality: d.ville, ...(d.region ? { addressRegion: d.region } : {}), addressCountry: d.code_pays || '' } },
      organizer };
    if (ev.description) s.description = ev.description;
    if (debut && /^\d{2}:\d{2}$/.test(ev.fin || '')) s.endDate = `${ev.fin <= debut ? lendemainDe(ev.date) : ev.date}T${ev.fin}`;
    const photo = imageSure(ev.photo);
    if (photo) s.image = absolue(ctx.base, photo);
    if (d.age_min) s.typicalAgeRange = `${d.age_min}-`;
    const o = offreDe(ev, d, url);
    if (o) s.offers = o;
    const p = performers(ev);
    if (p.length) s.performer = p;
    return s;
  });
}

export function rendre(d0, ctx) {
  const d1 = avecOuverture(d0);
  /* nom de l'event → sa landing, dès que la page de l'event est ouverte en landing (case « Page ouverte ») */
  /* partage : la landing quand elle est ouverte (son propre aperçu), sinon la place de la soirée au programme */
  const ouverte = ev => (ev.landing === true && lienSur(ev.page)) || '';
  const d = { ...d1, evenements: (d1.evenements || []).map(ev => ({ ...resoudre(ev, ctx.repertoire),
    _landing: ouverte(ev), _partage: ouverte(ev) })) };
  const quand = periode(d.debut, d.fin);
  const apercu = annonceDe(d);
  const ps = lesPasses(d);
  const soirees = soireesLd(d, ctx, { '@type': 'Organization', name: ctx.marque.nom_long, url: ctx.base + '/' });
  const corps = [haut, passes, programme, galerie, plan, avisSoirees, faq].map(f => f(d)).filter(Boolean).join('\n');
  const barre = !apercu && ps.length
      ? `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(quand)}</span><b>${th('passes.barre', { price: desPass(ps) })}</b></span><a class="mk-btn mk-btn--org" href="#passes" data-mk-ev="fest_passes" data-s="${e(d.slug)}">${th('passes.cta')}</a></div>`
      : `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(quand)}</span><b>${e(d.ville)}</b></span><a class="mk-btn mk-btn--org" href="${href(d.inscription)}" ${attrNotif(d)} data-mk-ev="fest_notify" data-s="${e(d.slug)}">${th('partage.inscrire')}</a></div>`;
  return {
    titre: `${d.titre} · ${quand} | ${ctx.marque.nom}`,
    description: `${d.accroche} ${quand}.`,
    image: imageSure(d.image_partage) || imageSure(d.photo_haut), image_partage: Boolean(imageSure(d.image_partage)),
    image_alt: tt('festival.photo', { city: d.ville }),
    ld: {
      '@context': 'https://schema.org', '@type': 'Event', name: d.titre, description: d.accroche,
      startDate: d.debut, endDate: d.fin, url: ctx.url,
      eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      image: absolue(ctx.base, imageSure(d.photo_haut) || ''),
      location: { '@type': 'Place', name: `${d.ville}, ${d.pays}`, address: { '@type': 'PostalAddress', addressLocality: d.ville, addressRegion: d.region || '', addressCountry: d.code_pays || '' } },
      organizer: { '@type': 'Organization', name: ctx.marque.nom_long, url: ctx.base + '/' },
      subEvent: soirees,
      ...(offreDestination(soirees, d, ctx.url) ? { offers: offreDestination(soirees, d, ctx.url) } : {}),
    },
    tete: `${prechargerFond(photoHaut(d))}\n<link rel="stylesheet" href="/assets/festival/festival.css">\n<script src="/assets/festival/festival.js" defer></script>\n<script src="/assets/festival/programme.js" defer></script>${!apercu && ps.length ? '\n<script src="/assets/festival/passes.js" defer></script>' : '\n<script src="/assets/festival/notif.js" defer></script>'}\n<script src="/assets/festival/liste.js" defer></script>${d.avis_actif === false ? '' : '\n<script src="/assets/festival/avis.js" defer></script>'}`,
    classe: 'fs',
    corps: corps + (`${corps}${barre}`.includes('data-liste="notif:') ? '\n' + billetNotif(d) : ''),
    barre,
  };
}
