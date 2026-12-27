// Modèle « commun » : ce qui est partagé par toutes les pages (marque, en-tête, menu, pied de page, réseaux).
import { echappe as e, lienSur, imageSure, absolue } from '../echappe.mjs';
import { reduite } from '../reduite.mjs';
import { PIED_BRAS, PIED_SOCLE, PIED_JOG, ICONES_RESEAUX } from './deco.mjs';
import { tt, th } from '../textes.mjs';
/* Logo par défaut : 120 px suffit à l'écran (58 px affichés), 240 px pour les écrans très denses. */
const LOGO = '<img src="/assets/socle/logo-120.webp" srcset="/assets/socle/logo-120.webp 120w, /assets/socle/logo.webp 240w" sizes="58px"';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });
const BOUTON = [T('texte', 'Texte', 'Text', { requis: true }), LIEN('href', 'Lien', 'Link', { requis: true })];

export const schema = [
  { cle: 'marque', type: 'groupe', requis: true, libelle: L('Marque', 'Brand'), champs: [
    T('nom', 'Nom', 'Name', { requis: true }), T('nom_long', 'Nom complet', 'Full name', { requis: true }),
{ cle: 'logo', type: 'image', libelle: L('Logo (Google)', 'Logo (Google)'), requis: true },
    { cle: 'logo_entete', type: 'image', libelle: L('Logo de l’en-tête (facultatif)', 'Header logo (optional)'), aide: L('Image large et basse, affichée en 58 × 52 px. Vide : le logo actuel.', 'Wide, short image shown at 58 × 52 px. Empty: the current logo.') },
    { cle: 'icone', type: 'image', libelle: L('Icône d’onglet (facultatif)', 'Tab icon (optional)'), aide: L('Image carrée (PNG 180 × 180 px conseillé). Vide : l’icône actuelle.', 'Square image (PNG 180 × 180 px recommended). Empty: the current icon.') }] },
  { cle: 'reseaux', type: 'groupe', requis: true, libelle: L('Réseaux', 'Social'), champs: [
    LIEN('instagram', 'Instagram', 'Instagram'), T('instagram_nom', 'Nom Instagram', 'Instagram handle'),
    LIEN('tiktok', 'TikTok', 'TikTok', { defaut: 'https://tiktok.com/@makena_entertainment' }),
    LIEN('whatsapp', 'Communauté WhatsApp', 'WhatsApp community'), LIEN('eventbrite', 'Eventbrite', 'Eventbrite')] },
  { cle: 'entete_bouton', type: 'groupe', requis: true, libelle: L('Bouton de l\'en-tête', 'Header button'), champs: BOUTON },
  { cle: 'menu', type: 'liste', requis: true, libelle: L('Menu', 'Menu'), aide: L('Un élément avec des sous-liens devient un groupe dépliable. Cochez « Ajouter les destinations publiées » : chaque page destination y apparaît toute seule, avec ses dates.', 'An item with sub-links becomes a collapsible group. Tick “Add published destinations”: every destination page shows up there by itself, with its dates.'), champs: [...BOUTON,
    { cle: 'auto', type: 'booleen', libelle: L('Ajouter les destinations publiées (ville, dates, photo)', 'Add published destinations (city, dates, photo)') },
    { cle: 'voyages_auto', type: 'booleen', libelle: L('Ajouter les voyages de la page Trips (titre, dates, photo)', 'Add the trips from the Trips page (title, dates, photo)') },
    { cle: 'sous', type: 'liste', libelle: L('Sous-liens (facultatif)', 'Sub-links (optional)'), champs: [...BOUTON,
      T('info', 'Détail (dates…)', 'Detail (dates…)'), { cle: 'image', type: 'image', libelle: L('Photo au survol (PC)', 'Photo on hover (desktop)') }] }] },
  { cle: 'face_a', type: 'liste', requis: true, libelle: L('Pied de page : face A', 'Footer: side A'), aide: L('4 liens au plus.', '4 links at most.'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), T('sous', 'Sous-titre', 'Subtitle'), LIEN('href', 'Lien', 'Link', { requis: true })] },
  { cle: 'face_b', type: 'liste', libelle: L('Pied de page : face B', 'Footer: side B'), champs: BOUTON },
  { cle: 'liste', type: 'groupe', requis: true, libelle: L('Bloc 10% OFF : liste d\'invités (pied de page)', '10% OFF block: guest list (footer)'), champs: [
    { cle: 'affiche', type: 'booleen', defaut: false, libelle: L('Afficher le bloc 10% OFF', 'Show the 10% OFF block'), aide: L('Décoché : masqué sur tout le site.', 'Unticked: hidden across the whole site.') },
    T('titre', 'Début du titre', 'Title start', { requis: true }), T('accent', 'Mot en couleur', 'Coloured words'), T('fin', 'Fin du titre', 'Title end'), T('bouton', 'Bouton', 'Button', { requis: true })] },
  { cle: 'lieux', type: 'liste', unique: 'id', masquable: false, libelle: L('Répertoire : lieux', 'Directory: venues'),
    aide: L('Saisis une fois, choisis ensuite dans chaque event (champ « Lieu (répertoire) »). Modifier un lieu ici le met à jour partout.', 'Entered once, then picked in every event (“Venue (directory)” field). Editing a venue here updates it everywhere.'), champs: [
    T('id', 'Identifiant (minuscules, chiffres, tirets)', 'Id (lowercase, digits, dashes)', { requis: true, max: 60, motif: '^[a-z0-9][a-z0-9-]*$' }),
    T('nom', 'Nom', 'Name', { requis: true, max: 80 }), T('adresse', 'Adresse', 'Address', { max: 160 }), T('ville', 'Ville', 'City', { max: 60 }),
    LIEN('carte', 'Lien vers la carte (facultatif)', 'Map link (optional)')] },
  { cle: 'artistes', type: 'liste', unique: 'id', masquable: false, libelle: L('Répertoire : artistes (line-up)', 'Directory: artists (line-up)'),
    aide: L('DJ, MC, hôtes… choisis ensuite dans le line-up de chaque event.', 'DJs, MCs, hosts… then picked in each event’s line-up.'), champs: [
    T('id', 'Identifiant (minuscules, chiffres, tirets)', 'Id (lowercase, digits, dashes)', { requis: true, max: 60, motif: '^[a-z0-9][a-z0-9-]*$' }),
    T('nom', 'Nom', 'Name', { requis: true, max: 60 }), T('role', 'Rôle (DJ, Host…)', 'Role (DJ, Host…)', { max: 40 }),
    LIEN('instagram', 'Instagram (facultatif)', 'Instagram (optional)'), { cle: 'photo', type: 'image', libelle: L('Photo (facultatif)', 'Photo (optional)') }] },
  { cle: 'mediatheque', type: 'liste', masquable: false, libelle: L('Médiathèque (photos et vidéos réutilisables)', 'Media library (reusable photos and videos)'),
    aide: L('Chaque photo ou vidéo est envoyée et décrite une fois ici, avec des étiquettes (portimao, punta-cana…). Une galerie qui porte la même étiquette (accueil, festival, trip) l’affiche automatiquement.', 'Each photo or video is uploaded and described once here, with tags (portimao, punta-cana…). Any gallery with the same tag (home, festival, trip) shows it automatically.'), champs: [
    { cle: 'photo', type: 'image', libelle: L('Photo', 'Photo'), requis: true }, T('alt', 'Description de la photo', 'Photo description', { requis: true, max: 140 }),
    { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo)', 'Short muted video (optional, replaces the photo)') },
    T('etiquettes', 'Étiquettes, séparées par des virgules', 'Tags, comma separated', { max: 120 })] },
  { cle: 'sortie', type: 'groupe', libelle: L('Fenêtre avant de quitter le site', 'Exit window'),
    aide: L('S’ouvre une fois par visite quand le visiteur s’apprête à partir (souris vers le haut sur PC, remontée rapide sur mobile). Panier rempli : rappel du panier. Panier vide : suggestions. Sans suggestion saisie : les destinations du menu.', 'Opens once per visit when the visitor is about to leave (mouse to the top on desktop, fast scroll up on mobile). Cart with tickets: cart reminder. Empty cart: suggestions. With no suggestion entered: the menu destinations.'), champs: [
    { cle: 'actif', type: 'booleen', defaut: true, libelle: L('Activer la fenêtre', 'Turn the window on') },
    { cle: 'destination', type: 'ref', source: 'pages_festival', libelle: L('Destination proposée en premier', 'Destination suggested first'), aide: L('Panier vide : cette destination passe en tête des suggestions (ville, dates, photo de sa page).', 'Empty cart: this destination comes first in the suggestions (city, dates, photo from its page).') },
    T('titre_panier', 'Titre (panier rempli)', 'Title (cart with tickets)', { max: 60 }),
    T('texte_panier', 'Texte (panier rempli, {n} = nombre de billets)', 'Text (cart with tickets, {n} = number of tickets)', { max: 160 }),
    T('bouton_panier', 'Bouton (panier rempli)', 'Button (cart with tickets)', { max: 40 }),
    T('titre_vide', 'Titre (panier vide)', 'Title (empty cart)', { max: 60 }),
    T('texte_vide', 'Texte (panier vide)', 'Text (empty cart)', { max: 160 }),
    { cle: 'suggestions', type: 'liste', libelle: L('Suggestions (3 au plus ; vide : destinations du menu)', 'Suggestions (3 at most; empty: menu destinations)'), champs: [...BOUTON,
      T('info', 'Détail (dates…)', 'Detail (dates…)'), { cle: 'image', type: 'image', libelle: L('Photo', 'Photo') }] }] },
  { cle: 'meta', type: 'groupe', requis: true, libelle: L('Pixel Meta (pubs Facebook et Instagram)', 'Meta Pixel (Facebook and Instagram ads)'),
    aide: L('Le pixel ne se charge qu’après « Accepter » dans le bandeau cookies. L’achat est aussi envoyé par le serveur (API Conversions) quand un jeton est enregistré plus bas.', 'The pixel only loads after “Accept” in the cookie banner. Purchases are also sent by the server (Conversions API) when a token is saved below.'), champs: [
    { cle: 'actif', type: 'booleen', defaut: true, libelle: L('Activer le pixel Meta et le bandeau cookies', 'Turn the Meta Pixel and cookie banner on') },
    T('pixel', 'Numéro du pixel (ID de l’ensemble de données)', 'Pixel ID (dataset ID)', { defaut: '1231363645790523', max: 20, motif: '^[0-9]{6,20}$' }),
    T('verification', 'Code de vérification du domaine (facultatif)', 'Domain verification code (optional)', { max: 60, motif: '^[A-Za-z0-9]{10,60}$', aide: L('Le code de la balise facebook-domain-verification donnée par Meta (Paramètres de l’entreprise › Domaines).', 'The facebook-domain-verification code given by Meta (Business settings › Domains).') }),
    T('code_test', 'Code d’événement test (facultatif)', 'Test event code (optional)', { max: 20, motif: '^TEST[0-9A-Za-z]{1,16}$', aide: L('Onglet « Tester les événements » de Meta : les achats envoyés par le serveur y apparaissent. Videz-le après le test.', 'Meta “Test events” tab: purchases sent by the server show there. Empty it after testing.') }),
    T('bandeau_court', 'Texte du bandeau cookies (court : une ou deux lignes)', 'Cookie banner text (short: one or two lines)', { max: 90, defaut: 'Meta cookies for our ads, only if you accept.' }),
    T('accepter', 'Bouton Accepter', 'Accept button', { max: 24, defaut: 'Accept' }),
    T('refuser', 'Bouton Refuser', 'Decline button', { max: 24, defaut: 'Decline' }),
    T('lien', 'Lien vers la page cookies', 'Link to the cookie page', { max: 40, defaut: 'Cookie policy' })] },
  { cle: 'google', type: 'groupe', requis: true, libelle: L('Google Search Console', 'Google Search Console'), champs: [
    T('verification', 'Code de vérification Google', 'Google verification code', { defaut: 'yBpuUzDXCjU8nNPFwSTHvBLBMgnTwze81XJvWHx8y0E', max: 80, motif: '^[A-Za-z0-9_-]{20,80}$', aide: L('Le code « content » de la balise google-site-verification (Search Console › Ajouter une propriété › Balise HTML). Vide : pas de balise.', 'The “content” code of the google-site-verification tag (Search Console › Add property › HTML tag). Empty: no tag.') })] },
  { cle: 'mentions', type: 'groupe', requis: true, libelle: L('Mentions', 'Legal'), champs: [
    T('copyright', 'Copyright', 'Copyright', { requis: true }), { cle: 'liens', type: 'liste', libelle: L('Liens', 'Links'), champs: BOUTON }] },
];

const href = l => e(lienSur(l) || '#');
const ANGLES = [0, 5.6, 11.6, 17.9];
const num = i => String(i + 1).padStart(2, '0');

export const entete = c => `<header class="mk-top" id="mk-top">
 <a class="mk-logo" href="/" aria-label="${e(tt('commun.logo', { name: c.marque.nom.split(' ')[0] }))}">${imageSure(c.marque.logo_entete) ? `<img src="${e(imageSure(c.marque.logo_entete))}"` : LOGO} width="58" height="52" alt=""></a>
 <div class="mk-tr">
  <a class="mk-pill mk-pill--ink" href="${href(c.entete_bouton.href)}" data-mk-ev="header_tickets">${e(c.entete_bouton.texte)}</a>
  <button type="button" class="mk-cart" id="mk-cart" aria-label="${e(tt('commun.panier'))}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2l1.7-7.3H6.1"/><circle cx="9.5" cy="20" r="1.4" fill="currentColor" stroke="none"/><circle cx="17.5" cy="20" r="1.4" fill="currentColor" stroke="none"/></svg><span class="mk-cart-n" hidden>0</span></button>
  <a class="mk-pill" id="mk-mb" href="#mk-menu" role="button" aria-controls="mk-menu" aria-expanded="false">${th('commun.menu')}</a>
 </div>
</header>`;

/* icône de chaque titre du menu, choisie d'après le lien (repli : étincelle) */
const ICONES = {
  dest: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  trip: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M8 7v13M16 7v13"/>',
  billet: '<path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3z" transform="translate(0 2)"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  etoile: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  faq: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  autre: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
};
const icone = m => { const h = String(m.href || '').toLowerCase(), t = String(m.texte || '').toLowerCase();
  const k = m.voyages_auto || /trip|voyage/.test(h + t) ? 'trip' : /ticket|billet/.test(h + t) ? 'billet' : /ambassad/.test(h + t) ? 'etoile' : /faq|question/.test(h + t) ? 'faq' : /event|destination|ville|cit/.test(h + t) ? 'dest' : 'autre';
  return `<svg class="mk-menu-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[k]}</svg>`; };
const tete = m => `${icone(m)}<span class="mk-menu-l">${e(m.texte)}</span>`;
const sousLien = s => { const im = reduite(imageSure(s.image)); return `<a href="${href(s.href)}"><span class="mk-menu-c">${e(s.texte)}</span>${s.info ? `<span class="mk-menu-i">${e(s.info)}</span>` : ''}${im ? `<img class="mk-menu-ph" src="${e(im)}" alt="" width="800" height="600" loading="lazy" decoding="async">` : ''}</a>`; };
/* élément simple → lien ; élément avec sous-liens → groupe dépliable (fonctionne sans JS) */
const lienMenu = (m, i) => Array.isArray(m.sous) && m.sous.length
  ? `  <details class="mk-menu-grp"${m.voyages_auto ? "" : " open"}><summary>${tete(m, i)}</summary><div class="mk-menu-sub">${m.sous.map(sousLien).join('')}</div></details>`
  : `  <a href="${href(m.href)}">${tete(m, i)}</a>`;

export const menu = c => `<div class="mk-menu" id="mk-menu" tabindex="-1">
 <div class="mk-menu-hd"><span class="mk-menu-t">${th('commun.menu')}</span><a class="mk-menu-x" href="#main" role="button"><span class="mk-vh">${th('commun.fermer')}</span><span aria-hidden="true">×</span></a></div>
 <section class="mk-mcart" id="mk-mcart" aria-labelledby="mk-mcart-t" hidden><p class="mk-mcart-t"><span id="mk-mcart-t">${th('commun.panier_titre')}</span><span class="mk-mcart-nb"></span></p><ul class="mk-mcart-l"></ul><p class="mk-mcart-tot"><span>Total</span><b></b></p><button type="button" class="mk-mcart-go"><span class="mk-mcart-gt">${th('commun.finaliser')}</span><span aria-hidden="true">→</span></button></section>
 <nav aria-label="${e(tt('commun.nav_principale'))}">
${c.menu.map((m, i) => lienMenu(m, i)).join('\n')}
 </nav>
 <a class="mk-menu-cta" href="${href(c.entete_bouton.href)}" data-mk-ev="menu_tickets">${e(c.entete_bouton.texte)}<span aria-hidden="true">→</span></a>
 <fieldset class="mk-theme"><legend class="mk-menu-t">${e(tt('commun.theme'))}</legend>${[['auto', 'theme_auto'], ['light', 'theme_clair'], ['dark', 'theme_sombre']].map(([v, k]) => `<label for="mk-theme-${v}"><input type="radio" id="mk-theme-${v}" name="mk-theme" value="${v}"${v === 'auto' ? ' checked' : ''}><span>${e(tt('commun.' + k))}</span></label>`).join('')}</fieldset>
 <span class="mk-menu-disc" aria-hidden="true"></span>
</div>`;

const RESEAUX = [['instagram', () => 'Instagram'], ['tiktok', () => 'TikTok'], ['whatsapp', () => tt('commun.whatsapp')], ['eventbrite', () => 'Eventbrite']];

export function pied(c, sansListe = false) {
  sansListe = sansListe || !(c.liste && c.liste.affiche === true); /* 10% OFF : masqué tant que l'admin ne le coche pas */
  const a = c.face_a.slice(0, 4);
  const sub = (i, x) => `${tt('commun.face_a')} · ${num(i)}${x.sous ? ' · ' + x.sous : ''}`;
  const pistes = a.map((x, i) => `<li><a href="${href(x.href)}" data-k="${e(x.titre.toLowerCase())}" data-a="${ANGLES[i]}" data-sub="${e(sub(i, x))}"><span class="vy-tn">${num(i)}</span><b>${e(x.titre)}</b>${x.sous ? `<small>${e(x.sous)}</small>` : ''}</a></li>`).join('');
  const b = c.face_b.map((x, i) => `<a href="${href(x.href)}"${/^mailto:/.test(x.href) ? ' data-mk-ev="footer_email"' : ''} data-a="20.5" data-sub="${e(tt('commun.face_b'))} · ${num(i)}">${e(x.texte)}</a>`).join('');
  const soc = RESEAUX.filter(([k]) => lienSur(c.reseaux[k])).map(([k, nom]) => `<a href="${href(c.reseaux[k])}" target="_blank" rel="noopener"${k === 'whatsapp' ? ' id="vymfwa"' : ''} aria-label="${e(tt('commun.nouvel_onglet', { name: nom() }))}" data-mk-ev="footer_social" data-s="${k}">${ICONES_RESEAUX[k]}</a>`).join('');
  const l = c.liste;
  return `<footer class="vy${sansListe ? ' vy-nogl' : ''}" id="vyrc"><div class="mk-wrap vy-rcw">
 <div class="vy-np" aria-live="off"><p class="vy-k">${th('commun.en_lecture')}</p><b id="vynpt">${e(a[0]?.titre || '')}</b><small id="vynps">${a[0] ? e(sub(0, a[0])) : ''}</small></div>
 <div class="vy-deck vy-platine" aria-hidden="true">${PIED_SOCLE}<div class="vy-disc">${PIED_JOG}</div><div class="vy-disc vy-disc2">${PIED_JOG}</div><div class="vy-arm" id="vyarm">${PIED_BRAS}</div></div>
 <nav class="vy-sa" aria-label="${e(tt('commun.nav_pied'))}"><p class="vy-sh"><span>${th('commun.face_a')}</span><span>${e(c.marque.nom.split(' ')[0])}</span></p><ol class="vy-tkr" id="vytrk">${pistes}</ol></nav>
 <nav class="vy-sb2" aria-label="${e(tt('commun.nav_aide'))}"><span>${th('commun.face_b')}</span>${b}</nav>
${sansListe ? '' : ` <section class="vy-gl3 vy-cp" aria-labelledby="vyglt"><h2 id="vyglt">${e(l.titre)}${l.accent ? ` <em>${e(l.accent)}</em>` : ''}${l.fin ? ' ' + e(l.fin) : ''}</h2>
  <form id="vyglform" action="/sign-up" method="get" novalidate><label class="vy-vh" for="vyglm">${th('commun.email')}</label><div class="vy-glf" id="vyglf"><input id="vyglm" type="email" placeholder="${e(tt('commun.email_exemple'))}" autocomplete="email" inputmode="email" spellcheck="false" enterkeyhint="send" aria-describedby="vygle"><button type="submit">${e(l.bouton)}</button></div><p class="vy-gle" id="vygle" aria-live="polite"></p></form>
 </section>
`} <div class="vy-bt">
  <div class="vy-soc">${soc}</div>
  <div class="vy-lg"><span>${e(c.mentions.copyright)}</span>${c.mentions.liens.map(x => `<a href="${href(x.href)}">${e(x.texte)}</a>`).join('')}</div>
  <a class="vy-tp" href="#top">${th('commun.haut')}</a>
 </div>
</div></footer>`;
}

export const organisation = (c, base) => ({
  '@context': 'https://schema.org', '@type': 'Organization', name: c.marque.nom, alternateName: c.marque.nom_long,
  url: base + '/', logo: absolue(base, imageSure(c.marque.logo) || ''), contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: base + '/contact' },
  sameAs: [c.reseaux.instagram, c.reseaux.tiktok, c.reseaux.eventbrite].filter(x => lienSur(x)),
});

export const rendre = () => { throw new Error('commun ne se rend pas seul'); };

/* fenêtre de sortie : rappel du panier ou suggestions (le script du socle choisit la variante et l'ouvre une fois par visite) */
export const sortie = c => {
  const x = c.sortie;
  if (!x || x.actif === false) return '';
  const sugg = ((x.suggestions || []).length ? x.suggestions : (c.menu || []).flatMap(m => m.sous || [])).filter(s => s && s.href && s.texte).slice(0, 3);
  const ligne = s => { const im = imageSure(s.image); return `<li><a class="mk-exit-s" href="${href(s.href)}" data-mk-ev="exit_suggestion">${im ? `<img src="${e(reduite(im))}" alt="" width="56" height="56" loading="lazy" decoding="async">` : ''}<span><b>${e(s.texte)}</b>${s.info ? `<small>${e(s.info)}</small>` : ''}</span><i aria-hidden="true">→</i></a></li>`; };
  const texteP = e(x.texte_panier || '').replace('{n}', '<b class="mk-exit-n">0</b>');
  return `<dialog class="mk-exit mk-glisse" aria-labelledby="mk-exit-tv">
 <button type="button" class="mk-exit-x"><span class="mk-vh">${th('commun.fermer')}</span><span aria-hidden="true">×</span></button>
 <div class="mk-exit-panier" hidden><h2 id="mk-exit-tp">${e(x.titre_panier || '')}</h2><p>${texteP}</p><button type="button" class="mk-btn mk-btn--org mk-exit-go">${e(x.bouton_panier || '')}<span aria-hidden="true"> →</span></button></div>
 <div class="mk-exit-vide" hidden><h2 id="mk-exit-tv">${e(x.titre_vide || '')}</h2>${x.texte_vide ? `<p>${e(x.texte_vide)}</p>` : ''}${sugg.length ? `<ul>${sugg.map(ligne).join('')}</ul>` : ''}</div>
</dialog>`;
};
