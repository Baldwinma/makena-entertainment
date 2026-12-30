// Modèle « soirée » : une seule fête (/events/<slug>) — date, heures, lieu, ce qui attend, billets, festival parent.
// Les billets restent ceux qui existent (lien d'achat, paliers lus en direct par ticket-availability) : rien n'est vendu ici.
import { echappe as e, lienSur, imageSure, absolue } from '../echappe.mjs';
import { tt, th, compte } from '../textes.mjs';
import { periode, horaire, dateLongue, instant } from '../format.mjs';
import catalogue from '../../ticket-catalog.js';
import { faits } from './faits.mjs';
import { resoudre } from './repertoire.mjs';
import { tailles, prechargerImage } from '../tailles.mjs';
import { reduite } from '../reduite.mjs';
import { pastilles } from './pastilles.mjs';
import { landing, TAILLES_HAUT } from './landing.mjs';
import { CHAMPS_FOMO } from './fomo.mjs';
import { CHAMPS_NOTIF, attrBillet, aBillet, billet, choixDe, CSS_BILLET, JS_BILLET } from './billet-notif.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });

export const schema = [
  T('slug', 'Code statistiques', 'Analytics code', { requis: true, max: 60 }),
  T('nom', 'Nom de la soirée', 'Party name', { requis: true, max: 80 }),
  TL('accroche', 'Description courte', 'Short description', { requis: true, max: 300, aide: L('Une ou deux phrases. Affichée dans The Programme et sous le nom sur la landing.', 'One or two sentences. Shown in The Programme and under the name on the landing.') }),
  ...CHAMPS_FOMO,
  { cle: 'statut', type: 'choix', libelle: L('Statut', 'Status'), requis: true, valeurs: ['annonce', 'annonce_cache', 'en_vente', 'passe'],
    aide: L('annonce : billets affichés sans achat et bouton « Get notified » ; annonce billets cachés : aucun billet ; en vente : bouton billets ; passé : renvoi vers la prochaine édition.', 'announced: tickets shown without checkout and “Get notified” button; announced, tickets hidden: no tickets; on sale: tickets button; past: points to the next edition.') },
  { cle: 'type', type: 'choix', libelle: L('Type', 'Kind'), requis: true, valeurs: ['jour', 'nuit', 'bateau'] },
  { cle: 'date', type: 'date', libelle: L('Date', 'Date'), requis: true },
  { cle: 'debut', type: 'heure', libelle: L('Début', 'Start'), requis: true },
  { cle: 'fin', type: 'heure', libelle: L('Fin', 'End') },
  T('lieu', 'Lieu', 'Venue'),
  T('adresse', 'Adresse (lien vers la carte)', 'Address (links to the map)'),
  { cle: 'lieu_ref', type: 'ref', source: 'lieux', libelle: L('Lieu (répertoire)', 'Venue (directory)'), aide: L('Choisi dans Commun → Répertoire : lieux. Remplace le lieu saisi à la main. Aucun lieu : rien ne s’affiche.', 'Picked from Common → Directory: venues. Replaces the venue typed by hand. No venue: nothing is shown.') },
  { cle: 'lineup', type: 'liste', libelle: L('Line-up (répertoire)', 'Line-up (directory)'), aide: L('Artistes choisis dans Commun → Répertoire : artistes. Vide : rien ne s’affiche.', 'Artists picked from Common → Directory: artists. Empty: nothing is shown.'), champs: [{ cle: 'artiste', type: 'ref', source: 'artistes', requis: true, libelle: L('Artiste', 'Artist') }] },
  T('ville', 'Ville', 'City', { requis: true }),
  T('pays', 'Pays', 'Country', { requis: true }),
  T('code_pays', 'Code pays (PT, US…)', 'Country code (PT, US…)', { max: 2 }),
  T('ville_google', 'Ville pour Google (si différente)', 'City for Google (if different)', { aide: L('Ex. Beltsville quand la page affiche Washington DC.', 'E.g. Beltsville when the page shows Washington DC.') }),
  T('region', 'Région ou État (MD, VA…)', 'Region or state (MD, VA…)', { max: 40 }),
  T('tenue', 'Tenue', 'Dress code'),
  { cle: 'age_min', type: 'nombre', libelle: L('Âge minimum', 'Minimum age'), requis: true },
  { cle: 'age_affiche', type: 'booleen', libelle: L('Afficher l’âge et la pièce d’identité', 'Show the age and photo ID line'),
    aide: L('Décoché : la mention n’apparaît que dans la FAQ. Son texte se change dans Réglages › Textes.', 'Off: only the FAQ mentions it. Edit the wording in Settings › Texts.') },
  { cle: 'photo', type: 'image', libelle: L('Affiche ou photo', 'Flyer or photo'), requis: true },
  T('photo_alt', 'Description de l\'image', 'Image description', { requis: true }),
  { cle: 'festival', type: 'groupe', libelle: L('Destination parente', 'Parent destination'), champs: [
    T('nom', 'Nom', 'Name', { requis: true }), LIEN('lien', 'Page de la destination', 'Destination page', { requis: true })] },
  T('titre_section', 'Titre du texte', 'Text title', { max: 80 }),
  TL('texte', 'Description longue', 'Long description', { aide: L('Le texte qui convainc sur la landing. Une ligne vide sépare les paragraphes.', 'The text that sells the night on the landing. A blank line separates paragraphs.') }),
  { cle: 'points', type: 'liste', libelle: L('Ce qui vous attend', 'What to expect'), champs: [T('texte', 'Point', 'Point', { requis: true, max: 140 })] },
  { cle: 'affiche', type: 'liste', libelle: L('Line-up', 'Line-up'), champs: [T('role', 'Rôle (Headliner…)', 'Role (Headliner…)', { requis: true, max: 40 }), T('nom', 'Nom', 'Name', { requis: true, max: 60 })] },
  T('prix_des', 'Prix affiché « à partir de »', '“From” price shown', { max: 20, aide: L('Ex. $20. Vide : rien.', 'E.g. $20. Empty: nothing.') }),
  T('billet_id', 'Identifiant du billet (Stripe)', 'Ticket id (Stripe)', { max: 60, motif: '^[a-z0-9_]+$',
    aide: L('Celui des billets existants, ex. dc_welcome_party. Affiche les paliers en direct.', 'The existing ticket id, e.g. dc_welcome_party. Shows live tiers.') }),
  T('billet_nom', 'Nom du billet affiché', 'Ticket name shown', { max: 40, defaut: 'General admission' }),
  TL('billet_texte', 'Ce que comprend le billet', 'What the ticket includes', { max: 160, aide: L('Une phrase sous les releases. Vide : rien.', 'One line under the releases. Empty: nothing.') }),
  LIEN('billets', 'Lien d\'achat', 'Buy link'),
  LIEN('inscription', 'Lien « Get notified »', '“Get notified” link', { defaut: '/sign-up' }),
  ...CHAMPS_NOTIF,
  { cle: 'suite', type: 'groupe', libelle: L('Prochaine édition (soirée passée)', 'Next edition (past party)'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
    { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day') }, LIEN('lien', 'Lien', 'Link', { requis: true })] },
  { cle: 'landing', type: 'booleen', libelle: L('Page ouverte (landing de campagne)', 'Page open (campaign landing)'),
    aide: L('Allumé : /events/… s’ouvre en page d’atterrissage (billet, releases, ambiance, infos, semaine, amis). Dans The Programme de la destination, le nom de la soirée devient un lien vers cette page. Éteint : renvoi vers la destination, sur cette soirée, et le nom reste du texte.', 'On: /events/… opens as a landing page (ticket, releases, vibe, info, week, friends). In the destination’s The Programme, the party name links to this page. Off: redirects to the destination, on this party, and the name stays plain text.') },
  ...[['ld_qui', 'Landing : bloc « Who is Makena? » (chiffres de l’accueil)', 'Landing: “Who is Makena?” block (home numbers)'],
    ['ld_vibe', 'Landing : bloc « The vibe » (photos de la destination)', 'Landing: “The vibe” block (destination photos)'],
    ['ld_semaine', 'Landing : bloc « Make it a week » (autres soirées)', 'Landing: “Make it a week” block (other parties)'],
    ['ld_amis', 'Landing : bloc « Coming with friends? »', 'Landing: “Coming with friends?” block'],
    ['ld_infos', 'Landing : bloc « Know before you go » (entrée, portes, lieu, billets)', 'Landing: “Know before you go” block (entry, doors, venue, tickets)'],
    ['ld_offre', 'Landing : proposition de pass dans la barre du bas', 'Landing: pass suggestion in the bottom bar']]
    .map(([cle, fr, en]) => ({ cle, type: 'booleen', defaut: true, libelle: L(fr, en) })),
  TL('regles', 'Règles affichées en bas', 'Rules shown at the bottom', { defaut: 'By attending, you agree to respect the venue, staff and guests. Any inappropriate behaviour means immediate removal.' }),
];

const NOM_TYPE = { jour: 'evenement.jour', nuit: 'evenement.nuit', bateau: 'evenement.bateau' };
const photo = p => imageSure(p) || '/images/accueil/boat.webp';
const img = p => e(photo(p));
const TAILLES_PHOTO = '(min-width: 1024px) 900px, 100vw';
const href = l => e(lienSur(l) || '#');
const carte = a => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const aSuite = d => d.statut === 'passe' && d.suite && d.suite.lien && d.suite.debut;

/** Achat direct sur la page (panier) : soirée en vente, billet du catalogue, pas de lien de billetterie externe. */
const enLigne = d => d.statut === 'en_vente' && !d.billets && !!d.billet_id && !!catalogue.getTicketDefinition(d.billet_id);
/** Le haut et la barre du bas renvoient vers le choix des billets (prix de départ affiché). */
function lienBillets(d, cls = '') {
  const texte = d.prix_des ? tt('evenement.billets_des', { price: d.prix_des }) : tt('evenement.billets');
  return `<a class="mk-btn mk-btn--org${cls}" href="#tickets" data-mk-ev="event_tickets" data-s="${e(d.slug)}">${e(texte)}</a>`;
}

const montant = (a, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: (c || 'eur').toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
const court = n => String(n || '').replace(/ Release$/, '');

/** Choix des billets (maquette validée) : releases centrées avant la description, % vendu dès 80 %, compteur, total, paiement. */
function billets(d) {
  if (apercuBillets(d)) return billetsApercu(d);
  if (!enLigne(d)) return '';
  const b = catalogue.getTicketDefinition(d.billet_id), cur = b.currency || 'eur';
  const tiers = Array.isArray(b.tiers) ? b.tiers : [];
  const i0 = Math.max(0, tiers.findIndex(t => t.amount === b.amount));
  const rl = tiers.length > 1 ? `<ol class="ev-rl" aria-label="${e(tt('evenement.releases'))}">${tiers.map((t, k) => `<li data-t="${e(t.id)}"${k === i0 ? ' class="now"' : ''}${k > 3 ? ' hidden' : ''}><small>${th(k === i0 ? 'evenement.r_vente' : k === tiers.length - 1 ? 'evenement.r_der' : 'evenement.r_suite')}</small><span>${e(court(t.name))}</span><b>${e(montant(t.amount, cur))}</b></li>`).join('')}</ol>` : '';
  const nom = d.billet_nom || tt('evenement.entree');
  return `<section class="ev-tk" id="tickets"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('evenement.choisir')}</h2>
 <div class="ev-tt" data-ticket-id="${e(d.billet_id)}" data-nom="${e(b.name)}" data-prix="${e(b.amount)}" data-devise="${e(cur)}" data-max="10">
  <div class="ev-th"><h3>${e(nom)}</h3><b class="ev-tp">${e(montant(b.amount, cur))}</b></div>
  ${rl}
  ${d.billet_texte ? `<p class="ev-td">${e(d.billet_texte)}</p>` : ''}
  <div class="ev-tb"><div class="ev-lv" hidden><span class="ev-bar"><u></u></span><span class="ev-lt"></span></div><span class="ev-stp"><button class="ev-mi" type="button" aria-label="${e(tt('evenement.moins', { name: nom }))}" disabled>−</button><output aria-live="polite">0</output><button class="ev-pl" type="button" aria-label="${e(tt('evenement.plus', { name: nom }))}">+</button></span></div>
 </div>
 <div class="ev-tot"><div><span class="mk-mono">${th('evenement.total')}</span><b>${e(montant(0, cur))}</b><small>${th('evenement.vide')}</small></div><span class="ev-act"><button class="mk-btn mk-btn--line ev-ajout" type="button" disabled>${th('evenement.ajouter')}</button><button class="mk-btn mk-btn--org ev-co" type="button" data-mk-ev="event_checkout" data-s="${e(d.slug)}" disabled>${th('evenement.payer')}</button></span></div>
</div></section>`;
}

/** Annonce, billets affichés : le billet, ses releases et ses prix, sans compteur ni paiement. */
const apercuBillets = d => d.statut === 'annonce' && !d.billets && !!d.billet_id && !!catalogue.getTicketDefinition(d.billet_id);
function billetsApercu(d) {
  const b = catalogue.getTicketDefinition(d.billet_id), cur = b.currency || 'eur';
  const tiers = Array.isArray(b.tiers) ? b.tiers : [];
  const i0 = Math.max(0, tiers.findIndex(t => t.amount === b.amount));
  const rl = tiers.length > 1 ? `<ol class="ev-rl" aria-label="${e(tt('evenement.releases'))}">${tiers.map((t, k) => `<li${k === i0 ? ' class="now"' : ''}${k > 3 ? ' hidden' : ''}><small>${th(k === i0 ? 'evenement.r_ouv' : k === tiers.length - 1 ? 'evenement.r_der' : 'evenement.r_suite')}</small><span>${e(court(t.name))}</span><b>${e(montant(t.amount, cur))}</b></li>`).join('')}</ol>` : '';
  return `<section class="ev-tk ev-tk--ap" id="tickets"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('evenement.choisir')}</h2>
 <div class="ev-tt"><div class="ev-th"><h3>${e(d.billet_nom || tt('evenement.entree'))}</h3><b class="ev-tp">${e(montant(b.amount, cur))}</b></div>
  ${rl}
  ${d.billet_texte ? `<p class="ev-td">${e(d.billet_texte)}</p>` : ''}
  <p class="fs-px fs-bientot">${th('festival.pas_encore')}</p>
 </div>
</div></section>`;
}

/** Soirée à venir : son propre billet. Passée : le billet de sa destination (d._notif, pour la prochaine édition) ou Sign up. */
const attrSoiree = d => (d._notif || d.statut === 'passe' ? '' : attrBillet(d));

/** Le bouton principal dépend du statut : billets, prochaine édition ou inscription. */
function action(d) {
  if (d.statut === 'en_vente' && d.billets) return { texte: d.prix_des ? tt('evenement.billets_des', { price: d.prix_des }) : tt('evenement.billets'), lien: d.billets, ev: 'event_tickets' };
  if (aSuite(d)) return { texte: tt('evenement.suite'), lien: d.suite.lien, ev: 'event_next' };
  return { texte: tt('partage.inscrire'), lien: d._notif || d.inscription || '/sign-up', ev: 'event_notify', attr: attrSoiree(d) };
}

function haut(d) {
  const a = action(d), lieu = [d.lieu, d.ville].filter(Boolean).join(' · ');
  const avenir = d.statut !== 'passe';
  return `<section class="fs-hero ev-hero" id="top"><div class="fs-hg">
 <div class="fs-ph ev-ph" style="--ev-img:url(${e(reduite(photo(d.photo)))})"><img src="${img(d.photo)}"${tailles(photo(d.photo), TAILLES_PHOTO)} alt="${e(d.photo_alt)}" width="900" height="450" fetchpriority="high" decoding="async">${pastilles([d.age_affiche ? `${e(d.age_min)}+` : '', NOM_TYPE[d.type] ? th(NOM_TYPE[d.type]) : ''])}</div>
 <div class="fs-ht mk-wrap">
  <h1>${e(d.nom)}</h1>
  ${faits([['date', dateLongue(d.date)], ['duree', horaire(d)], ['lieu', d.lieu ? lieu : [tt('evenement.lieu_annonce'), d.ville].filter(Boolean).join(' · ')]])}
  <p class="fs-accroche">${e(d.accroche)}</p>
  ${avenir ? `<div class="fs-cd" data-cible="${e(instant(d.date, d.debut, d.ville, d.lieu))}" aria-hidden="true" hidden>${compte('evenement.avant', true)}</div>` : ''}
  ${d.statut === 'en_vente' && d.billet_id && !enLigne(d) ? `<p class="ev-pal" data-ticket-id="${e(d.billet_id)}" aria-live="polite" hidden></p>` : ''}
  ${aSuite(d) ? `<p class="ev-fini"><b>${th('evenement.fini')}</b> ${e(d.suite.titre)}: <span>${e(periode(d.suite.debut, d.suite.fin))}</span></p>` : ''}
  <div class="fs-bt">${enLigne(d) ? lienBillets(d) : `<a class="mk-btn mk-btn--org" href="${href(a.lien)}"${a.attr ? ` ${a.attr}` : ''} data-mk-ev="${a.ev}" data-s="${e(d.slug)}">${e(a.texte)}</a>`}${d.festival && d.festival.lien ? `<a class="mk-btn mk-btn--line" href="${href(d.festival.lien)}">${th('evenement.toutes', { festival: d.festival.nom })}</a>` : ''}</div>
 </div></div></section>`;
}

/* icônes du billet (grille 24, trait 1,8) */
const ICI = {
  ok: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  age: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h3"/>',
  tenue: '<path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  adresse: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  haut: '<path d="M12 19V5M6 11l6-6 6 6"/>',
};
const ico = k => `<svg class="ev-ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICI[k]}</svg>`;
/* un point qui redit le haut de page (horaire, tenue) n'est pas répété dans le billet */
const repete = p => /\b\d{1,2}(:\d{2})?\s?(AM|PM)\b/i.test(p) || /^\s*dress code\b/i.test(p);

/* titre du billet : dernier mot en lettres évidées (hors du style « affiche » des autres titres) */
const titreBillet = t => { const i = t.trimEnd().lastIndexOf(' '); return `<h2 data-brut>${i > 0 ? `${t.slice(0, i)} <em>${t.slice(i + 1)}</em>` : t}</h2>`; };
/** Billet de concert vertical : en-tête de couleur, texte et points, puis bande détachable (âge, tenue, adresse, retour aux billets). Même gabarit pour toutes les soirées ; ni date, ni horaire, ni lieu, ni prix (déjà en haut). */
function texte(d) {
  const pts = d.points.map(p => p.texte).filter(p => p && !repete(p));
  const liste = pts.length ? `<ul class="ev-cks">${pts.map(p => `<li class="ev-ck">${ico('ok')}<span>${e(p)}</span></li>`).join('')}</ul>` : '';
  const lu = d.affiche.length ? `<div class="ev-lu"><h3 class="mk-mono">${th('evenement.programme')}</h3><ul>${d.affiche.map(a => `<li><small>${e(a.role)}</small><b>${e(a.nom)}</b></li>`).join('')}</ul></div>` : '';
  const regle = (k, l, v) => `<div class="ev-rgi">${ico(k)}<span><em class="mk-mono">${l}</em><b>${v}</b></span></div>`;
  const adr = d.adresse ? `<a href="${e(carte(d.adresse))}" rel="noopener" target="_blank">${e(d.adresse)} ↗</a>` : '';
  const cta = enLigne(d) ? `<a class="mk-btn mk-btn--org ev-bil-cta" href="#tickets">${ico('haut')}${th('evenement.billets')}</a>` : '';
  return `<section class="ev-tx" id="about"><div class="mk-wrap"><article class="ev-bil">
 <div class="ev-bil-top"><span class="mk-mono">Makena · ${th('evenement.admettre')}</span>${titreBillet(d.titre_section ? e(d.titre_section) : th('evenement.attendre'))}</div>
 ${d.texte || liste || lu ? `<div class="ev-bil-body">${d.texte ? String(d.texte).trim().split(/\n\s*\n/).filter(x => x.trim()).map(x => `<p class="ev-p">${e(x.trim())}</p>`).join('') : ''}${liste}${lu}</div>` : ''}
 ${d.age_affiche || d.tenue || adr || cta ? `<div class="ev-bil-tear">${d.age_affiche ? regle('age', th('evenement.age'), th('evenement.age_texte', { age: d.age_min })) : ''}${d.tenue ? regle('tenue', th('partage.tenue'), e(d.tenue)) : ''}${adr ? regle('adresse', th('evenement.adresse'), adr) : ''}${cta}</div>` : ''}
</article></div></section>`;
}

const regles = d => (d.regles ? `<p class="mk-wrap ev-rg">${e(d.regles)}</p>` : '');

/* paliers en direct (lecture seule, montants en centimes) : prix du palier actif, prix suivant, complet (jamais de quantités) — uniquement ce que renvoie ticket-availability */
const SCRIPT_PALIERS = '<script src="/assets/site/paliers.js" defer></script>';
const SCRIPT_BILLETS = '<script src="/assets/site/billets-soiree.js" defer></script>';
const SCRIPT_LANDING = '<script src="/assets/site/landing-soiree.js" defer></script>';

/** Jour suivant (AAAA-MM-JJ) : une soirée qui finit après minuit. */
const lendemain = j => { const t = new Date(j + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };

export function rendre(d0, ctx) {
  const r = resoudre(d0, ctx.repertoire);
  const d = { ...r, affiche: [...(r.affiche || []), ...r._artistes.map(a => ({ role: a.role || tt('evenement.artiste'), nom: a.nom }))] };
  const a = action(d), quand = dateLongue(d.date);
  const debut = `${d.date}T${d.debut}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Event', name: d.nom, description: d.seo_description || d.accroche, startDate: debut, url: ctx.url,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    image: absolue(ctx.base, imageSure(d.photo) || ''),
    location: { '@type': 'Place', name: d.lieu || d.ville, address: { '@type': 'PostalAddress', streetAddress: d.adresse || '', addressLocality: d.ville_google || d.ville, ...(d.region ? { addressRegion: d.region } : {}), addressCountry: d.code_pays || '' } },
    organizer: { '@type': 'Organization', name: ctx.marque.nom_long, url: ctx.base + '/' },
  };
  if (d.fin) ld.endDate = `${d.fin < d.debut ? lendemain(d.date) : d.date}T${d.fin}`;
  if (d.festival && d.festival.lien) ld.superEvent = { '@type': 'Event', name: d.festival.nom, url: ctx.base + (lienSur(d.festival.lien) || '') };
  if (enLigne(d)) { const b = catalogue.getTicketDefinition(d.billet_id); ld.offers = { '@type': 'Offer', url: ctx.url, price: (b.amount / 100).toFixed(2), priceCurrency: (b.currency || 'eur').toUpperCase(), availability: 'https://schema.org/InStock' }; }
  if (d.statut === 'en_vente' && d.billets) ld.offers = { '@type': 'Offer', url: /^https?:/.test(d.billets) ? d.billets : ctx.base + d.billets, availability: 'https://schema.org/InStock' };
  /* Search Console : artistes du line-up (jamais inventés) et ouverture des ventes quand elle est connue */
  const artistes = r._artistes.filter(x => x && x.nom).map(x => ({ '@type': 'Person', name: x.nom }));
  if (artistes.length) ld.performer = artistes;
  if (ld.offers && /^\d{4}-\d{2}-\d{2}$/.test(d.ouverture || '')) ld.offers.validFrom = d.ouverture;
  const ld1 = d.landing === true ? landing(d, { vente: enLigne(d), attr: attrSoiree(d) }) : null;
  const page = {
    titre: `${d.nom} · ${d.ville} · ${quand} | ${ctx.marque.nom}`,
    description: `${d.accroche} ${quand}, ${horaire(d)}${d.lieu ? ', ' + d.lieu : ''}.`.slice(0, 300),
    image: imageSure(d.photo),
    image_alt: d.photo_alt,
    ld,
    tete: `${prechargerImage(photo(d.photo), TAILLES_PHOTO)}\n<link rel="stylesheet" href="/assets/festival/festival.css">\n<link rel="stylesheet" href="/assets/site/evenement.css">\n<script src="/assets/festival/festival.js" defer></script>`, /* panier.js et achat.css : chargés au premier clic (MK.chargerPanier dans billets-soiree.js) */
    classe: ld1 ? 'fs ev ld-page' : 'fs ev',
    ...(ld1 ? { tete: `${prechargerImage(photo(d.photo), TAILLES_HAUT)}\n<link rel="stylesheet" href="/assets/site/landing.css">`,
      corps: ld1.corps + regles(d) + SCRIPT_LANDING, barre: ld1.barre } : {}),
    ...(ld1 ? {} : { corps: [haut, billets, texte, regles].map(f => f(d)).filter(Boolean).join('\n') + (enLigne(d) ? SCRIPT_BILLETS : d.statut === 'en_vente' && d.billet_id ? SCRIPT_PALIERS : '') }),
    ...(ld1 ? {} : { barre: `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(quand)}</span><b>${e(d.nom)}</b></span>${enLigne(d) ? lienBillets(d, ' ev-sbb') : `<a class="mk-btn mk-btn--org" href="${href(a.lien)}"${a.attr ? ` ${a.attr}` : ''} data-mk-ev="${a.ev}" data-s="${e(d.slug)}">${e(a.texte)}</a>`}</div>` }),
  };
  if (!aBillet(page.corps + page.barre)) return page;
  return { ...page, tete: page.tete + CSS_BILLET + JS_BILLET,
    corps: `${page.corps}\n${billet({ nom: d.nom, dates: dateLongue(d.date), photo: imageSure(d.notif_photo) || photo(d.photo), choix: choixDe(d.notif_choix) })}` };
}
