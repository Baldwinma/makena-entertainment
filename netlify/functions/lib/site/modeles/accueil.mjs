// Modèle « accueil » : la page d'accueil, chaque texte, image, date, ville et chiffre venant du contenu.
import { echappe as e, lienSur, imageSure, absolue, videoMuette } from '../echappe.mjs';
import { reduite, largeur, grande, moyenne } from '../reduite.mjs';
import { tt, th } from '../textes.mjs';
import { periode, periodeCourte, jour, MOIS_LONG, instant } from '../format.mjs';
import { SEP_ACCUEIL as SEP, ICONES_AMBIANCE } from './deco.mjs';
import { discussion } from './questions.mjs';
import { billet, JS_BILLET } from './billet-notif.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const IMG = (cle, fr, en, o = {}) => ({ cle, type: 'image', libelle: L(fr, en), ...o });
const DATE = (cle, fr, en, o = {}) => ({ cle, type: 'date', libelle: L(fr, en), ...o });
const N = (cle, fr, en, o = {}) => ({ cle, type: 'nombre', libelle: L(fr, en), ...o });
const BOUTON = (cle, fr, en, o = {}) => ({ cle, type: 'groupe', libelle: L(fr, en), ...o, champs: [T('texte', 'Texte', 'Text', { requis: true }), { cle: 'href', type: 'lien', libelle: L('Lien', 'Link'), requis: true }] });
const TITRE = (cle, fr, en) => ({ cle, type: 'groupe', requis: true, libelle: L(fr, en), champs: [T('debut', 'Début', 'Start', { requis: true }), T('accent', 'Mot en couleur', 'Coloured word')] });
const COULEUR = { cle: 'couleur', type: 'choix', libelle: L('Couleur', 'Colour'), requis: true, valeurs: ['rose', 'orange', 'turquoise'] };
const LIE = L('Si le bouton mène à une page destination ou voyage publiée, ses dates sont reprises de cette page.', 'If the button leads to a published destination or trip page, its dates are taken from that page.');
const SEO_LIEU = { cle: 'seo', type: 'groupe', libelle: L('Google : fiche événement', 'Google: event listing'), aide: L('Rempli : l\'événement apparaît dans Google avec ses dates.', 'Filled: the event shows in Google with its dates.'), champs: [
  T('nom', 'Nom complet', 'Full name', { requis: true }), T('description', 'Description', 'Description'), T('lieu', 'Lieu', 'Venue', { requis: true }),
  T('ville', 'Ville', 'City'), T('region', 'Région', 'Region'), T('pays', 'Code pays (PT, US…)', 'Country code (PT, US…)', { requis: true, max: 2 }), T('age', 'Âge (ex. 21-)', 'Age (e.g. 21-)')] };

export const schema = [
  IMG('image_partage', 'Image de partage 1200×630', 'Share image 1200×630', { requis: true }),
  T('image_partage_alt', 'Description de l\'image de partage', 'Share image description', { requis: true }),
  { cle: 'hero', type: 'groupe', requis: true, libelle: L('Haut de page', 'Top of page'), champs: [
    { cle: 'lignes', type: 'liste', requis: true, libelle: L('Titre animé (une ligne par phrase)', 'Animated title (one line per phrase)'), champs: [T('debut', 'Début', 'Start', { requis: true }), T('accent', 'Mot en couleur', 'Coloured word')] },
    IMG('photo', 'Photo principale', 'Main photo', { requis: true }), IMG('photo_mobile', 'Photo principale, version mobile', 'Main photo, mobile version'),
    { cle: 'photos', type: 'liste', libelle: L('Photos suivantes du diaporama', 'Next slideshow photos'), champs: [IMG('photo', 'Photo', 'Photo', { requis: true }),
      { cle: 'format', type: 'choix', libelle: L('Afficher sur', 'Show on'), requis: true, valeurs: ['partout', 'ordinateur', 'mobile'], defaut: 'partout', aide: L('Une photo en largeur va sur ordinateur, une photo en hauteur sur mobile.', 'A landscape photo suits desktop, a portrait photo suits mobile.') }] },
    BOUTON('bouton', 'Bouton principal', 'Main button', { requis: true }), BOUTON('bouton2', 'Second bouton', 'Second button')] },
  { cle: 'prochain', type: 'groupe', requis: true, libelle: L('Pastille « prochain événement »', '“Next event” pill'), champs: [
    { cle: 'destination', type: 'ref', source: 'pages_festival', libelle: L('Destination mise en avant', 'Featured destination'), aide: L('Photo, ville, dates et compte à rebours viennent de la page destination.', 'Photo, city, dates and countdown come from the destination page.') },
    T('libelle', 'Étiquette', 'Tag', { requis: true }),
    { cle: 'sans_rebours', type: 'booleen', libelle: L('Masquer le compte à rebours', 'Hide the countdown'), aide: L('Toute la carte disparaît (photo, NEXT, ville, dates, compte à rebours) ; le titre et le bouton descendent à sa place. La destination garde sa carte dans « Coming up ».', 'The whole card goes (photo, NEXT, city, dates, countdown); the title and button move down into its place. The destination keeps its “Coming up” card.') }] },
  TITRE('evenements_titre', 'Titre : événements à venir', 'Title: upcoming events'),
  { cle: 'evenements', type: 'liste', unique: 'id', libelle: L('Annonces : destinations sans page', 'Announcements: destinations without a page'), aide: L('Chaque page destination publiée a déjà sa carte, reprise de sa page (photo, dates, couleur…). Ici, seulement les villes qui n’ont pas encore de page.', 'Each published destination page already has its card, taken from its page (photo, dates, colour…). Here, only cities without a page yet.'), champs: [
    T('id', 'Identifiant (lettres, tirets)', 'Id (letters, dashes)', { requis: true, max: 40 }), T('ville', 'Ville', 'City', { requis: true }), T('court', 'Nom court de la ville', 'Short city name'),
    DATE('debut', 'Premier jour', 'First day', { requis: true, aide: LIE }), DATE('fin', 'Dernier jour', 'Last day'), T('sous_titre', 'Sous-titre', 'Subtitle', { requis: true }),
    IMG('photo', 'Photo', 'Photo', { requis: true }), COULEUR, { cle: 'vedette', type: 'booleen', libelle: L('À la une', 'Featured') },
    { cle: 'billets', type: 'choix', valeurs: ['auto', 'en_vente', 'programmee', 'non'], libelle: L('Billets', 'Tickets'),
      aide: L('Auto : « en vente » si la page liée est en vente, ou dès la date d’ouverture. Les events en vente ou programmés passent en tête de « Coming up ».', 'Auto: “on sale” when the linked page is on sale, or from the opening date. Events on sale or scheduled come first in “Coming up”.') },
    DATE('ouverture', 'Ouverture de la vente', 'Sale opens', { aide: L('Vide : pas de date annoncée.', 'Empty: no date announced.') }),
    T('etiquette', 'Étiquette (vide : automatique)', 'Tag (empty: automatic)'), BOUTON('bouton', 'Bouton', 'Button', { requis: true }), SEO_LIEU] },
  { cle: 'voyages_afficher', type: 'booleen', libelle: L('Afficher le bloc Group trips', 'Show the Group trips block'), aide: L('Allumé : chaque page voyage publiée à venir a sa carte, reprise de sa page. La liste ci-dessous sert seulement à changer une carte.', 'On: each upcoming published trip page has its card, taken from its page. The list below only changes a card.') },
  TITRE('voyages_titre', 'Titre : voyages', 'Title: trips'),
  { cle: 'voyages', type: 'liste', libelle: L('Voyages de groupe', 'Group trips'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), T('lieu', 'Lieu', 'Place', { requis: true }), DATE('debut', 'Premier jour', 'First day', { requis: true, aide: LIE }), DATE('fin', 'Dernier jour', 'Last day'),
    T('accroche', 'Accroche', 'Tagline'), T('badge', 'Badge', 'Badge'), IMG('photo', 'Photo', 'Photo', { requis: true }), BOUTON('bouton', 'Bouton', 'Button', { requis: true }),
    { cle: 'reserver', type: 'booleen', libelle: L('Animation « déchirer pour réserver »', '“Tear to reserve” animation') }, SEO_LIEU] },
  { cle: 'genres', type: 'liste', libelle: L('Bandeau des styles', 'Music styles band'), champs: [T('texte', 'Style', 'Style', { requis: true })] },
  { cle: 'records', type: 'groupe', requis: true, libelle: L('Chiffres', 'Numbers'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), T('accent', 'Fin en couleur', 'Coloured end'),
    ...['invites', 'evenements', 'destinations', 'voyages'].map(k => ({ cle: k, type: 'groupe', requis: true, libelle: L({ invites: 'Invités', evenements: 'Événements', destinations: 'Destinations', voyages: 'Voyages' }[k], k), champs: [
      T('libelle', 'Libellé', 'Label', { requis: true }), { cle: 'nombre', type: 'nombre', libelle: L('Nombre', 'Number'), requis: true }, T('suffixe', 'Suffixe (K+, +)', 'Suffix (K+, +)'),
      ...(k === 'invites' ? [] : [{ cle: 'auto', type: 'booleen', libelle: L('Calculer automatiquement depuis les pages publiées', 'Count automatically from published pages'),
        aide: L({ evenements: 'Compte les pages soirée publiées.', destinations: 'Compte les villes des événements à venir et des pages destination ; la liste des lieux affiche ces villes.', voyages: 'Compte les pages voyage publiées ; la liste des lieux est remplie si elle est vide.' }[k],
          { evenements: 'Counts published party pages.', destinations: 'Counts the cities of upcoming events and destination pages; the places list shows those cities.', voyages: 'Counts published trip pages; the places list is filled when empty.' }[k]) }]),
      ...(k === 'destinations' || k === 'voyages' ? [{ cle: 'lieux', type: 'liste', libelle: L('Lieux', 'Places'), champs: [T('texte', 'Lieu', 'Place', { requis: true })] }] : [])] }))] },
  TITRE('passes_titre', 'Titre : événements passés', 'Title: past events'),
  { cle: 'passes', type: 'liste', libelle: L('Événements passés', 'Past events'), champs: [
    T('nom', 'Nom', 'Name', { requis: true }), T('edition', 'Édition', 'Edition'), T('lieu', 'Lieu', 'Place'), DATE('debut', 'Premier jour', 'First day', { requis: true }), DATE('fin', 'Dernier jour', 'Last day'), COULEUR,
    { cle: 'jours', type: 'liste', libelle: L('Événements par jour', 'Events per day'), champs: [T('jour', 'Jour', 'Day', { requis: true }), { cle: 'n', type: 'nombre', libelle: L('Nombre d\'événements', 'Number of events'), requis: true }] }] },
  TITRE('galerie_titre', 'Titre : contenus des événements passés', 'Title: content from past events'),
  { cle: 'galerie_etiquette', type: 'texte', libelle: L('Ajouter les photos de la médiathèque qui ont l’étiquette…', 'Add media library items tagged…'), max: 40, aide: L('Ex. portimao. Elles s’ajoutent après les photos de cette galerie.', 'E.g. portimao. They come after this gallery’s own photos.') },
  { cle: 'galerie', type: 'liste', libelle: L('Contenus des événements passés (galerie 3D, défile seule)', 'Content from past events (3D gallery, plays by itself)'), champs: [
    IMG('photo', 'Photo', 'Photo', { requis: true }), T('alt', 'Description de la photo', 'Photo description', { requis: true }), { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo ; MP4 ou WebM, 4 Mo max)', 'Short muted video (optional, replaces the photo; MP4 or WebM, 4 MB max)') }] },
  { cle: 'manifeste', type: 'groupe', requis: true, libelle: L('Phrase', 'Statement'), champs: [T('texte', 'Texte', 'Text', { requis: true }), T('accent', 'Fin en couleur', 'Coloured end')] },
  { cle: 'histoire', type: 'groupe', requis: true, libelle: L('Section rose', 'Pink section'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), T('accent', 'Suite du titre', 'Title continued'), TL('texte', 'Texte', 'Text'),
    { cle: 'ambiances', type: 'liste', libelle: L('Ambiances', 'Moods'), champs: [T('texte', 'Texte', 'Text', { requis: true }), T('accent', 'Suite', 'Continued'), IMG('photo', 'Photo', 'Photo', { requis: true }), COULEUR,
      { cle: 'icone', type: 'choix', libelle: L('Icône', 'Icon'), requis: true, valeurs: ['soleil', 'etoiles', 'flocon'] }] },
    { cle: 'compteur', type: 'groupe', requis: true, libelle: L('Compteur', 'Counter'), champs: [{ cle: 'nombre', type: 'nombre', libelle: L('Nombre', 'Number'), requis: true }, T('suffixe', 'Suffixe', 'Suffix'), T('fort', 'Texte en gras', 'Bold text'), T('texte', 'Texte', 'Text')] },
    { cle: 'visages', type: 'liste', libelle: L('Photos rondes', 'Round photos'), champs: [IMG('photo', 'Photo', 'Photo', { requis: true })] },
    BOUTON('bouton', 'Bouton', 'Button', { requis: true }), T('rebours', 'Texte avant le compte à rebours', 'Text before the countdown')] },
  { cle: 'faq', type: 'groupe', requis: true, libelle: L('Questions', 'Questions'), champs: [T('titre', 'Titre', 'Title', { requis: true }), T('accueil', 'Premier message', 'First message'),
    { cle: 'questions', type: 'liste', libelle: L('Questions', 'Questions'), champs: [T('q', 'Question', 'Question', { requis: true }), TL('r', 'Réponse', 'Answer', { requis: true })] }] },
  { cle: 'liste', type: 'groupe', requis: true, libelle: L('Inscription', 'Sign-up'), champs: [T('titre', 'Titre', 'Title', { requis: true }), T('texte', 'Texte', 'Text'), T('question', 'Question', 'Question'),
    { cle: 'ancien', type: 'booleen', libelle: L('Ancien formulaire', 'Old form'), aide: L('Décoché (conseillé) : le bouton ouvre le billet Get notified, sans quitter la page. Les villes viennent des cartes « Coming up » pas encore en vente ; chaque inscrit reçoit l’e-mail d’ouverture de ses villes. Coché : l’ancien champ e-mail, qui mène à la page Sign up.', 'Unticked (recommended): the button opens the Get notified ticket without leaving the page. Cities come from the “Coming up” cards not on sale yet; each sign-up gets the opening email of their cities. Ticked: the old email field, which leads to the Sign up page.') },
    IMG('notif_photo', 'Photo du billet (vide : la grande photo du haut)', 'Ticket photo (empty: the big photo at the top)'),
    T('notif_plus', 'Autres choix du billet', 'Other ticket choices', { max: 120, defaut: 'Group trips', aide: L('Ajoutés après les villes, séparés par des virgules.', 'Added after the cities, separated by commas.') }),
    { cle: 'choix', type: 'liste', libelle: L('Choix (ancien formulaire)', 'Choices (old form)'), champs: [T('texte', 'Choix', 'Choice', { requis: true })] }, T('bouton', 'Bouton', 'Button', { requis: true })] },
  { cle: 'barre', type: 'groupe', requis: true, libelle: L('Barre du bas', 'Bottom bar'), champs: [T('etiquette', 'Petit texte', 'Small text'), T('titre', 'Titre', 'Title', { requis: true }), BOUTON('bouton', 'Bouton', 'Button', { requis: true })] },
];

const RGBA = { rose: 'rgba(255,46,147,.55)', orange: 'rgba(255,138,31,.55)', turquoise: 'rgba(16,181,176,.55)' };
const HEX = { rose: '#FF2E93', orange: '#FF8A1F', turquoise: '#10B5B0' };
const img = p => imageSure(p) || '/images/accueil/hero.webp';
/* la photo du haut passe par sa variable : version légère sur mobile, une seule image chargée */
let photoHaut = '';
/* Photo de fond : celle du haut tout de suite ; les autres en data-bg, posées par le script quand elles approchent de l'écran. */
const urlBg = p => `url(${e(reduite(img(p)))})`;
const bg = p => img(p) === photoHaut ? 'style="background-image:var(--p-hero)"' : `data-bg="${urlBg(p)}"`;
const href = l => e(lienSur(l) || '#');
const titre2 = (t, cls = 'gt it', style = '') => `${e(t.debut)}${t.accent ? ` <span class="${cls}"${style}>${e(t.accent)}</span>` : ''}`;
const lisible = (n, s = '') => `${n}${s.replace(/^K\+$/, 'K plus').replace(/^\+$/, ' plus')}`;
const longue = (a, b) => { const x = jour(a), y = jour(b || a); return x.m === y.m ? `${MOIS_LONG[x.m - 1]} ${x.j}${y.j !== x.j ? ` to ${y.j}` : ''}` : `${MOIS_LONG[x.m - 1]} ${x.j} to ${MOIS_LONG[y.m - 1]} ${y.j}`; };

/* nom court d'une photo du fondu (sa variable CSS --p-<nom>) : lettres, chiffres, tirets */
const cleFondu = p => { const n = String(p).split('/').pop().replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'photo'; return n === 'hero' ? 'hero-2' : n; };

/* Prochain event en vente (date de début à venir, la plus proche) : cible du compte à rebours du hero. */
function hero(d, prochain) {
  const h = d.hero;
  const label = h.lignes.map(l => `${l.debut}${l.accent ? ' ' + l.accent : ''}`).join(' ');
  const lignes = h.lignes.map((l, i) => `<span class="ln${i ? '' : ' on'}" aria-hidden="true">${e(l.debut)}${l.accent ? ` <i>${e(l.accent)}</i>` : ''}</span>`).join('');
  const slides = h.photos.map(p => `<span class="hs" data-p="${cleFondu(p.photo)}"${p.format === 'ordinateur' || p.format === 'mobile' ? ` data-f="${p.format}"` : ''}><i class="l0"></i><i class="l1"><em></em></i></span>`).join('');
  const nx = prochain ? `<a class="nx" href="#ev-${e(prochain.id)}"${d.prochain.sans_rebours ? ' hidden' : ''}><span class="nth" aria-hidden="true" ${bg(d.prochain.photo || prochain.photo)}></span><span class="tag">${e(d.prochain.libelle)}</span><span class="nm"><b>${e(prochain.court || prochain.ville)}</b><span class="mono">${e(periodeCourte(prochain.debut, prochain.fin))}</span></span><span class="mk-vh">, ${e(tt('accueil.prochain_aria', { label: d.prochain.libelle, title: prochain.sous_titre, city: prochain.ville, dates: longue(prochain.debut, prochain.fin) }))}</span><span class="cd" id="ac-cd" data-cible="${e(instant(prochain.debut, null, prochain.ville))}" aria-hidden="true">${['d', 'h', 'm', 's'].map(u => `<span><b data-u="${u}">00</b><small>${e(tt('accueil.cd_' + (u === 'd' ? 'j' : u)))}</small></span>`).join('')}</span><span class="ar" aria-hidden="true">→</span><span class="bd neon" aria-hidden="true"><i></i><i></i></span></a>` : '';
  return `<div class="hero" id="hero"><div class="hb" id="hb" aria-hidden="true"><span class="hs on"><i class="l0"></i><i class="l1"><em></em></i></span>${slides}<i class="l2"></i><i class="l3"></i></div>
 <div class="hm"><h1 class="trl" aria-label="${e(label)}" data-lignes="${h.lignes.length}">${lignes}</h1>
 <div class="bt"><a class="btn r" href="${href(h.bouton.href)}">${e(h.bouton.texte)}</a>${h.bouton2 && h.bouton2.href ? `<a class="btn o" href="${href(h.bouton2.href)}">${e(h.bouton2.texte)}</a>` : ''}</div>${nx}</div>${SEP.hero}</div>`;
}

/** Bouton d'une carte : en vente, un texte d'annonce (« Get notified ») devient le texte de vente (Textes du site) ; sinon le texte de la carte. */
const ANNONCE = /notif|notify/i;
const texteGo = (v, sv) => (sv === 'ok' && ANNONCE.test(v.bouton.texte || '') ? tt('accueil.bouton_vente') : v.bouton.texte);

/** Vente des billets d'une ligne : 'ok' (en vente), 'prog' (vente programmée) ou null. */
function vente(v, auj = new Date().toISOString().slice(0, 10)) {
  const mode = v.billets || 'auto', date = /^\d{4}-\d{2}-\d{2}$/.test(v.ouverture || '') ? v.ouverture : '';
  if (mode === 'non') return null;
  if (mode === 'en_vente') return 'ok';
  if (mode === 'programmee') return date && date <= auj ? 'ok' : 'prog';
  if (v.statut_lie === 'en_vente') return 'ok';
  return date ? (date <= auj ? 'ok' : 'prog') : null;
}

/* Billet Get notified de l'accueil : liste générale « notif:site », plus la liste de chaque ville choisie (cartes pas encore en vente). */
const VILLE = /^[a-z0-9_-]{1,60}$/, CHOIX_MAX = 6;
const nomVille = v => String(v.court || v.ville || '').trim().slice(0, 40);
const villesNotif = d => d.evenements.filter(v => vente(v) !== 'ok' && VILLE.test(v.id || '') && nomVille(v)).map(v => ({ texte: nomVille(v), ville: v.id }));
const choixBillet = d => { const vus = new Set(); return [...villesNotif(d), ...String(d.liste.notif_plus || '').split(',').map(x => ({ texte: x.trim().slice(0, 40) }))].filter(c => c.texte && !vus.has(c.texte) && vus.add(c.texte)).slice(0, CHOIX_MAX); };
/** Ville annoncée sans page : sa carte ouvre le billet, ville déjà choisie. */
const attrVille = v => (v.billet && vente(v) !== 'ok' && v.bouton.href === '/sign-up' ? ` data-liste="notif:site" data-lb-choisi="${e(nomVille(v))}" data-mk-ev="home_notify"` : '');

/* Carte « Coming up » (billet sable) : grande photo calée en haut, étiquette « On sale » seulement si en vente,
   puis une bande séparée par un pointillé : dates, event, ville, bouton à droite. */
function ligne(v, i) {
  const sv = vente(v);
  const ch = sv === 'ok' ? `<span class="ev-ch">${th('accueil.en_vente')}</span>` : '';
  return `<div id="ev-${e(v.id)}" class="rowb"${sv ? ` data-vente="${sv}"` : ''} ${i ? `data-bgi="${urlBg(v.photo)}" ` : ''}style="--tc:${RGBA[v.couleur]}${i ? '' : `;--bgi:${urlBg(v.photo)}`}"><a class="bk2" href="${href(v.bouton.href)}"${attrVille(v)}><span class="ev-im">${ch}</span><span class="ev-bn"><span class="ev-tx"><span class="ev-dt">${e(periodeCourte(v.debut, v.fin))}</span><span class="ev-sb">${e(v.sous_titre)}</span><span class="ev-ct">${e(v.ville)}</span>${sv === 'ok' && v.prix_des ? `<span class="ev-pr">${th('festival.des', { price: v.prix_des })}</span>` : ''}</span><span class="go">${e(texteGo(v, sv))}</span></span></a></div>`;
}

/* ordre de « Coming up » : d'abord en vente ; la première carte est l'élément LCP du téléphone (photo posée dans le HTML et préchargée) */
const ordre = d => [...d.evenements.filter(v => vente(v)), ...d.evenements.filter(v => !vente(v))];

function evenements(d) {
  const tri = ordre(d);
  return `<section class="cmg dk" id="events"><div class="wrap">
 <h2 class="d h2 rv" style="margin:6px 0 14px">${titre2(d.evenements_titre)}</h2>
 <div class="cup rv" id="ac-cup"><div class="cscr" id="ac-cscr" tabindex="0" role="region" aria-label="${e(tt('accueil.a_venir'))}"><div id="ac-board">${tri.map((v, i) => ligne(d.liste.ancien ? v : { ...v, billet: true }, i)).join('')}</div></div></div></div>${SEP.events}</section>`;
}

/* Bouton d'une carte voyage : texte saisi, sinon celui du statut de la page voyage (comme sur /trips). */
const BOUTON_STATUT = { interet: 'voyage.rejoindre', en_vente: 'partage.reserver', complet: 'voyage.voir', passe: 'voyage.recap' };
const texteBouton = v => (v.bouton && v.bouton.texte) || tt(BOUTON_STATUT[v.statut] || 'voyage.voir');

function voyages(d) {
  if (!d.voyages_afficher || !d.voyages.length) return '';
  const cartes = d.voyages.map(v => `<div class="pass"><i class="nb"></i><i class="nb r2"></i><div class="pm"><div class="im" ${bg(v.photo)} role="img" aria-label="${e(v.titre)}"></div>${v.badge ? `<span class="adm">${e(v.badge)}</span>` : ''}<div class="bdy"><div class="hd"><h3>${e(v.titre)}</h3><span class="dte">${e(periode(v.debut, v.fin))}</span></div><p class="mono">${e(v.lieu)}</p><p class="rcp">${e(v.accroche || '')}</p></div></div><a class="ps" href="${href(v.bouton.href)}"${v.reserver ? ' data-ac-reserve' : ''} aria-label="${e(`${texteBouton(v)}: ${v.titre}`)}"><div><b>${e(texteBouton(v))}</b></div><span class="ar" aria-hidden="true">→</span></a></div>`).join('');
  return `<section class="cal" id="trips"><div class="wrap">
 <h2 class="d h2 rv sh2" style="margin-top:12px">${titre2(d.voyages_titre)}</h2>
 <div class="tks rv" id="ac-tks">${cartes}</div><div class="dts" id="dts" aria-hidden="true">${d.voyages.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div></div>${SEP.trips}</section>`;
}

/* Bandeau : les genres défilent ; le script en change certains en villes (celles des événements) et certains points en icônes. */
const bande = d => { const villes = [...new Set(d.evenements.map(v => v.court || v.ville).filter(Boolean))];
  return d.genres.length ? `<div class="bandw"><div class="band" id="band" aria-hidden="true" data-villes="${e(villes.join('|'))}"><div class="bt2" data-s="1">${Array(4).fill(d.genres.map(g => `<span><b class="bw">${e(g.texte)}</b><i class="bi"></i></span>`).join('')).join('')}</div></div></div>` : ''; };

function records(d) {
  const r = d.records;
  const carte = (k, cls, viz, extra = '') => { const x = r[k]; return `<button class="rc ${cls}" type="button" aria-label="${e(tt('accueil.rejouer', { label: x.libelle, value: [`${x.nombre}${x.suffixe}`, ...(x.lieux || []).map(l => l.texte)].join(' ') }))}"><span class="lb mono"><span>${e(x.libelle)}</span></span><b class="num" data-n="${e(x.nombre)}" data-s="${e(x.suffixe)}">${e(x.nombre)}${e(x.suffixe)}</b>${viz}${extra}</button>`; };
  const lieux = (k, cls) => `<span class="${cls}">${r[k].lieux.map(l => `<span>${e(l.texte)}</span>`).join('')}</span>`;
  return `<section class="arc" id="arc"><div class="wrap"><h2 class="d h2 rv" style="margin-top:12px">${e(r.titre)}${r.accent ? `<br><span class="it" style="color:#FFC285">${e(r.accent)}</span>` : ''}</h2>
 <div class="rg" id="rg">
  ${carte('invites', 'c1', '<span class="viz crowd"></span>')}
  ${carte('evenements', 'c2', '<span class="eq"></span>')}
  ${carte('destinations', 'c3', '<span class="viz pins"></span>', lieux('destinations', 'cl2'))}
  ${carte('voyages', 'c4', '<span class="viz flt"></span>', lieux('voyages', 'tl2'))}</div>
</div>
 ${SEP.arc}</section>`;
}

function passes(d) {
  if (!d.passes.length) return '';
  const n = d.passes.length, deux = i => String(i).padStart(2, '0');
  const eds = d.passes.map((p, i) => { const total = p.jours.reduce((s, j) => s + j.n, 0), max = Math.max(1, ...p.jours.map(j => j.n));
    return `<div class="pg2" style="--ac:${HEX[p.couleur]}"><div class="stg2" data-n="${deux(i + 1)}"><span class="mono kk">${deux(i + 1)} / ${deux(n)}${p.edition ? ' · ' + e(p.edition) : ''}</span><h3>${e(p.nom)}</h3>${p.lieu ? `<p class="mono">${e(p.lieu)}</p>` : ''}<p class="mono">${e(periode(p.debut, p.fin))}</p><div class="dt"><div class="nmb"><div class="cnt"><div><b aria-hidden="true" data-v="${total}">${total}</b><span class="mk-vh">${total} ${th('accueil.evenements')}</span><span class="mono" aria-hidden="true">${th('accueil.evenements')}</span></div><div><b aria-hidden="true" data-v="${p.jours.length}">${p.jours.length}</b><span class="mk-vh">${p.jours.length} ${th('partage.jours')}</span><span class="mono" aria-hidden="true">${th('partage.jours')}</span></div></div><span class="mono cap">${th('accueil.par_jour')}</span><div class="prg" style="--n:${p.jours.length}">${p.jours.map(j => `<div class="dy"><span class="stk" data-n="${j.n}" style="--h:${(Math.max(0, j.n) / max).toFixed(3)}"><i><em aria-hidden="true">${j.n}</em></i></span><b class="dnum">${e(j.jour)}</b></div>`).join('')}</div></div></div></div></div>`; }).join('');
  return `<section class="pst" id="pst"><div class="wrap"><h2 class="d h2 rv">${titre2(d.passes_titre, 'it', ' style="color:#C93F0A"')}</h2>
 <div class="pb" id="pb" style="--n:${n}"><div class="pbs"><div class="rail" id="rail" aria-hidden="true"><i class="rl"><u id="rlf"></u></i>${'<b class="nd"></b>'.repeat(n)}<span class="cab" id="cab"></span></div>
 <div class="ps2" id="ps2" role="region" aria-label="${e(tt('accueil.passes'))}"><div id="pl">${eds}</div></div></div></div></div>${SEP.pst}</section>`;
}

/** Galerie 3D des photos d'événements passés : coverflow (script), simple bande qui défile sans script. */
function galerie(d) {
  if (!d.galerie.length) return '';
  const n = d.galerie.length;
  const cartes = d.galerie.map((g, i) => `<button type="button" class="cf-c" data-i="${i}" aria-current="${i === 0}" aria-label="${e(tt('accueil.photo_n', { n: i + 1, total: n }))}"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-src="${e(reduite(img(g.photo)))}" alt="${e(g.alt)}" width="600" height="800" decoding="async" draggable="false">${videoMuette(g.video, reduite(img(g.photo)), g.alt, 'mk-vd', true)}<noscript><img src="${e(reduite(img(g.photo)))}" alt="" width="600" height="800" loading="lazy"></noscript></button>`).join('');
  return `<section class="glr" id="galerie"><div class="wrap"><h2 class="d h2 rv">${titre2(d.galerie_titre, 'it', ' style="color:#C93F0A"')}</h2>
 <div class="cf" id="ac-cf" tabindex="0" role="group" aria-roledescription="carousel" aria-label="${e(tt('accueil.galerie'))}"><div class="cf-st">${cartes}</div></div>
</div></section>`;
}

function manifeste(d) {
  const m = d.manifeste;
  /* data-t est posé en innerHTML par le script : le texte est échappé deux fois, la balise <i> une seule. */
  const t = e(e(m.texte)) + (m.accent ? ` ${e('<i>')}${e(e(m.accent))}${e('</i>')}` : '');
  return `<section class="ab"><div class="wrap"><p class="stm" id="stm" data-t="${t}">${e(m.texte)}${m.accent ? ` <i>${e(m.accent)}</i>` : ''}</p></div>${SEP.ab}</section>`;
}

function histoire(d, prochain) {
  const h = d.histoire, c = h.compteur;
  const amb = h.ambiances.map(a => `<li style="--c:${HEX[a.couleur]}"><span class="mp" ${bg(a.photo)}><i>${ICONES_AMBIANCE[a.icone]}</i></span><span class="ml">${e(a.texte)}${a.accent ? ` <em>${e(a.accent)}</em>` : ''}</span></li>`).join('');
  const rebours = prochain ? `<p class="ab-cd" id="ac-cd2" aria-live="off"><span class="mono">${e(periodeCourte(prochain.debut, prochain.fin))}${h.rebours ? ' · ' + e(h.rebours) : ''}</span> <b data-u="d">00</b>d <b data-u="h">00</b>h <b data-u="m">00</b>m <b data-u="s">00</b>s</p>` : '';
  return `<section class="abx" id="abx"><div class="wrap">
 <h2 data-brut class="ab-h rv">${e(h.titre)}${h.accent ? `<br><span>${e(h.accent)}</span>` : ''}</h2>
 ${h.texte ? `<p class="ab-s rv">${e(h.texte)}</p>` : ''}
 ${amb ? `<ul class="mood" id="mo">${amb}</ul>` : ''}
 <div class="ab-f rv"><b class="k20" id="k20" data-n="${e(c.nombre)}" data-s="${e(c.suffixe)}" aria-label="${e(c.nombre)}${e(c.suffixe)}">${e(c.nombre)}${e(c.suffixe)}</b><div class="afc"><span class="faces" aria-hidden="true">${h.visages.map(v => `<i ${bg(v.photo)}></i>`).join('')}</span><p>${c.fort ? `<strong>${e(c.fort)}</strong> ` : ''}${e(c.texte)}</p></div></div>
 <a class="btn w kick" href="${href(h.bouton.href)}"><span>${e(h.bouton.texte)}</span> <span aria-hidden="true">→</span><span class="kf" aria-hidden="true"></span><span class="bd pulse" aria-hidden="true"><i></i><i></i></span></a>
 ${rebours}
</div>${SEP.abx}</section>`;
}

function destinations(d) {
  const items = d.evenements.slice(0, 3);
  if (!items.length) return '';
  const MOIS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dateFmt = (a, b) => { const [,ma,da] = a.split('-').map(Number), [,mb,db] = (b||a).split('-').map(Number); return ma === mb ? `${MOIS[ma-1]} ${da}–${db}` : `${MOIS[ma-1]} ${da} – ${MOIS[mb-1]} ${db}`; };
  const cards = items.map(v => `<a class="dstc" href="${href(v.bouton.href)}"><div class="dstc-img" style="background-image:url(${e(reduite(img(v.photo)))})"></div><div class="dstc-body"><p class="dstc-sub">${e(v.sous_titre)}</p><h3 class="dstc-city">${e(v.court || v.ville)}</h3><p class="dstc-date">${dateFmt(v.debut, v.fin)}</p><span class="dstc-btn">${e(v.bouton.texte)}</span></div></a>`).join('');
  return `<section class="dsts" id="events"><div class="wrap"><h2 class="d h2 dsts-h">${titre2(d.evenements_titre)}</h2><div class="dsts-grid">${cards}</div></div></section>`;
}

const faq = d => `<section class="faq" id="faq"><div class="wrap"><h2 class="d h2 rv">${e(d.faq.titre)}</h2>
 ${discussion(d.faq.questions, d.faq.accueil, 'rv')}</div>${SEP.faq}</section>`;

/** « Get on the list » : villes à toucher, puis le billet (e-mail seul) ; sans script, le bouton mène à Sign up. */
function inscription(d) {
  const l = d.liste;
  if (l.ancien) return liste(d);
  const c = choixBillet(d), titre = e(l.titre);
  return `<section class="join" id="join"><div class="wrap"><div><h2 class="d h2">${titre}</h2>${l.texte ? `<p class="t">${e(l.texte)}</p>` : ''}</div>
 <div class="wb"><div class="fm2">${c.length ? `<fieldset><legend class="mono">${e(l.question)}</legend><div class="chips" id="ac-chips">${c.map(x => `<button type="button" aria-pressed="false">${e(x.texte)}</button>`).join('')}</div></fieldset>` : ''}<a class="btn" id="ac-notif" href="/sign-up" data-liste="notif:site" data-lb-depuis="#ac-chips" data-mk-ev="home_notify">${e(l.bouton)}</a></div><div class="bar" aria-hidden="true"></div></div></div></section>
<link rel="stylesheet" href="/assets/festival/billet.css">
${billet({ nom: l.titre, dates: l.texte, photo: imageSure(l.notif_photo) || img(d.hero.photo), choix: c, question: e(l.question), phrase: th('liste.billet_p_villes'), ok: th('liste.billet_ok', { city: 'Makena' }), pris: 'Makena' })}`;
}
const liste = d => { const l = d.liste; return `<section class="join" id="join"><div class="wrap"><div><h2 class="d h2">${e(l.titre)}</h2>${l.texte ? `<p class="t">${e(l.texte)}</p>` : ''}</div>
 <form class="wb" id="ac-jf" action="/sign-up" method="get" novalidate><div class="fm2"><fieldset><legend class="mono">${e(l.question)}</legend><div class="chips" id="ac-chips">${l.choix.map((c, i) => `<button type="button" aria-pressed="${i === 0}">${e(c.texte)}</button>`).join('')}</div></fieldset><label class="mono" for="ac-je">${th('formulaires.email')}</label><input id="ac-je" type="email" inputmode="email" autocomplete="email" spellcheck="false" enterkeyhint="send" placeholder="${e(tt('commun.email_exemple'))}" aria-describedby="ac-jm"><button class="btn" type="submit">${e(l.bouton)}</button><p class="msg" id="ac-jm" aria-live="polite"></p></div><div class="bar" aria-hidden="true"></div></form></div></section>`; };

function ldEvenement(ctx, nom, x, debut, fin, lien, photo) {
  const base = ctx.base;
  const s = x.seo;
  const adresse = Object.fromEntries(Object.entries({ '@type': 'PostalAddress', addressLocality: s.ville, addressRegion: s.region, addressCountry: s.pays }).filter(([, v]) => v));
  const l = lienSur(lien);
  return { '@type': 'Event', name: s.nom || nom, startDate: debut, endDate: fin || debut, url: l && l.startsWith('/') ? base + l : l, image: [absolue(base, img(photo))],
    ...(s.description ? { description: s.description } : {}),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: s.lieu, address: adresse }, organizer: { '@type': 'Organization', name: ctx.marque.nom_long, url: base + '/' },
    ...(s.age ? { typicalAgeRange: s.age } : {}) };
}

export function rendre(d, ctx) {
  photoHaut = img(d.hero.photo);
  const prochain = d.evenements.find(v => v.id === d.prochain.evenement) || d.evenements[0];
  const graphe = [...(d.voyages_afficher ? d.voyages : []).filter(v => v.seo && v.seo.nom).map(v => ldEvenement(ctx, v.titre, v, v.debut, v.fin, v.bouton.href, v.photo)),
    ...d.evenements.filter(v => v.seo && v.seo.nom).map(v => ldEvenement(ctx, v.ville, v, v.debut, v.fin, v.bouton.href, v.photo))];
  /* photo de l'admin sans version mobile : le service d'images la sert en 800 px au téléphone, 1600 px à l'ordinateur */
  const h0 = img(d.hero.photo), loin = /^https:\/\//.test(h0) && !imageSure(d.hero.photo_mobile);
  const h = loin ? largeur(h0, 1600) : grande(h0), hm = loin ? largeur(h0, 800) : moyenne(imageSure(d.hero.photo_mobile));
  /* photos qui défilent : même règle, à la taille de l'écran (<style> : adresses déjà sûres, posées telles quelles) */
  const fondus = (taille, l = d.hero.photos) => `.ac{${l.map(p => `--p-${cleFondu(p.photo)}:url(${taille(img(p.photo))})`).join(';')}}`;
  const lointaines = d.hero.photos.filter(p => grande(img(p.photo)) !== img(p.photo));
  const fondu = d.hero.photos.length ? fondus(grande) + (lointaines.length ? `@media (max-width:767.98px){${fondus(moyenne, lointaines)}}` : '') : '';
  return {
    titre: 'Makena Entertainment | Afrobeats & Caribbean Events',
    description: 'Afrobeats, Amapiano, Dancehall, Soca and R&B events across DC, Portimão and Paris.',
    image: imageSure(d.image_partage), image_partage: true, image_alt: d.image_partage_alt,
    ld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: ctx.marque.nom_long, alternateName: ctx.marque.nom, url: ctx.base + '/', inLanguage: 'en' }, ...(graphe.length ? [{ '@context': 'https://schema.org', '@graph': graphe }] : [])],
    organisation: true,
    tete: (hm ? `<link rel="preload" as="image" href="${e(hm)}" media="(max-width: 767.98px)" fetchpriority="high">\n<link rel="preload" as="image" href="${e(h)}" media="(min-width: 768px)" fetchpriority="high">`
      : `<link rel="preload" as="image" href="${e(h)}" fetchpriority="high">`)
      + (ordre(d)[0] && img(ordre(d)[0].photo) ? `\n<link rel="preload" as="image" href="${e(reduite(img(ordre(d)[0].photo)))}">` : '')
      + `\n<link rel="stylesheet" href="/assets/accueil/accueil.css">\n<style>${fondu}${hm ? `@media (min-width:768px){.ac{--p-hero:url(${h})}}@media (max-width:767.98px){.ac{--p-hero:url(${hm})}}` : `.ac{--p-hero:url(${h})}`}</style>\n<script src="/assets/accueil/accueil.js" defer></script>${d.liste.ancien ? '' : JS_BILLET}`,
    classe: 'ac', sans_liste: true,
    corps: [hero(d, prochain), evenements(d), voyages(d), bande(d), records(d), galerie(d), inscription(d)].filter(Boolean).join('\n'),
    barre: `<div class="mk-sb" data-mk-manual><span class="mk-sb-l">${d.barre.etiquette ? `<span class="mk-mono">${e(d.barre.etiquette)}</span>` : ''}<b>${e(d.barre.titre)}</b></span><a class="mk-btn mk-btn--org" href="${href(d.barre.bouton.href)}" data-mk-ev="sticky_bar">${e(d.barre.bouton.texte)}</a></div>`,
  };
}
