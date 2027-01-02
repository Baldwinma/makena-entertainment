// Modèle « voyage » : un voyage de groupe (Jamaica, Punta Cana…) — dates, prix, programme, inclus, liste d'intérêt.
// La liste d'intérêt envoie à trip-interest exactement les mêmes champs que l'ancien formulaire (assets/site/voyage.js).
import { echappe as e, lienSur, imageSure, videoMuette } from '../echappe.mjs';
import { grande, prechargerFond } from '../reduite.mjs';
import { tailles } from '../tailles.mjs';
import { tt, th, compte } from '../textes.mjs';
import { discussion } from './questions.mjs';
import { periode, instant } from '../format.mjs';
import catalogue from '../../ticket-catalog.js';
import { embarquement } from './festival.mjs';
import { acompteFini, blocSejour } from './reservation.mjs';
import { CHAMPS_NOTIF, attrBillet, aBillet, billet, choixDe, CSS_BILLET, JS_BILLET } from './billet-notif.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });
const BOUTON = (cle, fr, en, o = {}) => ({ cle, type: 'groupe', libelle: L(fr, en), ...o, champs: [T('texte', 'Texte', 'Text', { requis: true, max: 60 }), LIEN('href', 'Lien', 'Link', { requis: true })] });

export const PAYS = ['United States', 'United Kingdom', 'Canada', 'France', 'Germany', 'Nigeria', 'Ghana', 'Cameroon', 'Ivory Coast', 'Senegal', 'South Africa', 'Kenya', 'Jamaica', 'Trinidad and Tobago', 'Barbados', 'Dominican Republic', 'Brazil', 'Colombia', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Switzerland', 'Italy', 'Other'];

export const schema = [
  T('slug', 'Code statistiques', 'Analytics code', { requis: true, max: 40 }),
  T('titre', 'Grand titre', 'Main title', { requis: true, max: 60 }),
  T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the title', { max: 60 }),
  TL('accroche', 'Accroche', 'Intro line', { requis: true, max: 300 }),
  T('lieu', 'Lieu', 'Place', { requis: true }),
  T('pays', 'Pays', 'Country', { requis: true }),
  T('code_pays', 'Code pays (JM, DO…)', 'Country code (JM, DO…)', { max: 2 }),
  { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
  { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day'), requis: true },
  T('duree', 'Durée affichée', 'Length shown', { max: 40, aide: L('Ex. 7 days, 6 nights', 'E.g. 7 days, 6 nights') }),
  { cle: 'statut', type: 'choix', libelle: L('Statut', 'Status'), requis: true, valeurs: ['interet', 'en_vente', 'complet', 'passe'],
    aide: L('intérêt : liste d\'intérêt ; en vente : bouton de réservation ; complet / passé : renvoi vers le prochain voyage.', 'interest: interest list; on sale: booking button; sold out / past: points to the next trip.') },
  { cle: 'age_min', type: 'nombre', libelle: L('Âge minimum', 'Minimum age'), requis: true },
  { cle: 'age_affiche', type: 'booleen', libelle: L('Afficher l’âge et la pièce d’identité', 'Show the age and photo ID line'),
    aide: L('Décoché : la mention n’apparaît que dans la FAQ. Son texte se change dans Réglages › Textes.', 'Off: only the FAQ mentions it. Edit the wording in Settings › Texts.') },
  { cle: 'photo', type: 'image', libelle: L('Photo du haut', 'Top photo'), requis: true },
  T('photo_alt', 'Description de la photo', 'Photo description', { requis: true }),
  BOUTON('reserver', 'Bouton de réservation (en vente)', 'Booking button (on sale)'),
  { cle: 'tarifs', type: 'groupe', libelle: L('Prix', 'Pricing'), champs: [
    T('titre', 'Titre', 'Title', { max: 60 }), TL('intro', 'Introduction', 'Intro'),
    { cle: 'liste', type: 'liste', libelle: L('Chambres', 'Rooms'), champs: [
      T('valeur', 'Code envoyé (triple, double…)', 'Code sent (triple, double…)', { requis: true, max: 20, motif: '^[a-z0-9-]+$' }),
      T('nom', 'Nom', 'Name', { requis: true, max: 40 }), T('prix', 'Prix', 'Price', { requis: true, max: 20 }),
      T('details', 'Détails', 'Details', { max: 240 }), { cle: 'vedette', type: 'booleen', libelle: L('Mise en avant', 'Highlighted') },
      T('unite', 'Après le prix (/ person…)', 'After the price (/ person…)', { max: 30, defaut: '/ person' }),
      TL('points', 'Ce qui est compris (un par ligne)', 'What it includes (one per line)', { max: 1200 }),
      T('billet_id', 'Billet en ligne (code Stripe)', 'Online ticket (Stripe code)', { max: 60, motif: '^[a-z0-9_]+$', aide: L('Rempli : bouton d’achat direct, prix et places restantes en direct.', 'Filled: direct buy button, live price and remaining spots.') }),
      T('bouton', 'Texte du bouton', 'Button text', { max: 40 }), LIEN('lien', 'Lien du bouton (sans billet en ligne)', 'Button link (no online ticket)'),
      T('mention', 'Petite mention sous le bouton', 'Small line under the button', { max: 120 })] },
    TL('note', 'Note sous les prix', 'Note under the prices'),
    { cle: 'reservation', type: 'groupe', libelle: L('Réservation sous les forfaits', 'Booking under the packages'), champs: [
      { cle: 'sejour', type: 'texte', max: 12, motif: '^[A-Z0-9]{2,12}$', libelle: L('Code du séjour vendu (écran Séjours)', 'Code of the trip sold (Trips setup screen)'),
        aide: L('Rempli : « qui vient », forfait ski et façon de payer s’affichent sous les forfaits dont le code est une chambre du séjour.', 'Filled: who’s coming, ski pass and how to pay show under the packages whose code is a room of the trip.') },
      LIEN('page', 'Page de réservation', 'Booking page'), T('solde_avant', 'Solde à payer avant le', 'Balance due by', { max: 40 }),
      T('mention', 'Mention sous le bouton', 'Line under the button', { max: 120 })] },
    { cle: 'par_nuit', type: 'booleen', libelle: L('Afficher le prix par nuit (calculé avec la durée « … nights »)', 'Show the price per night (from the “… nights” length)') }] },
  { cle: 'programme', type: 'liste', libelle: L('Programme', 'Itinerary'), champs: [
    T('quand', 'Quand (Apr 21…)', 'When (Apr 21…)', { requis: true, max: 30 }), T('titre', 'Titre', 'Title', { requis: true, max: 80 }), TL('texte', 'Texte', 'Text', { requis: true })] },
  { cle: 'inclus', type: 'liste', libelle: L('Inclus', 'Included'), champs: [T('texte', 'Élément', 'Item', { requis: true, max: 80 })] },
  { cle: 'non_inclus', type: 'liste', libelle: L('Non inclus', 'Not included'), champs: [T('texte', 'Élément', 'Item', { requis: true, max: 80 })] },
  { cle: 'interet', type: 'groupe', libelle: L('Liste d\'intérêt', 'Interest list'), champs: [
    T('trip', 'Code du voyage (enregistré avec chaque inscription)', 'Trip code (saved with each sign-up)', { requis: true, max: 60, motif: '^[a-z0-9-]+$' }),
    T('titre', 'Titre', 'Title', { requis: true, max: 60 }), TL('texte', 'Texte', 'Text'),
    TL('avantages', 'Raisons de s’inscrire (une par ligne, 3 conseillées)', 'Reasons to sign up (one per line, 3 recommended)', { max: 300 }),
    T('bouton', 'Texte du bouton', 'Button text', { requis: true, max: 60 }), TL('note', 'Note sous le bouton', 'Note under the button'),
    T('succes_titre', 'Titre après envoi', 'Title after sending', { requis: true, max: 60 }), TL('succes_texte', 'Texte après envoi', 'Text after sending'),
    LIEN('whatsapp', 'Lien du groupe WhatsApp', 'WhatsApp group link')] },
  ...CHAMPS_NOTIF,
  { cle: 'galerie_etiquette', type: 'texte', libelle: L('Ajouter les photos de la médiathèque qui ont l’étiquette…', 'Add media library items tagged…'), max: 40, aide: L('Ex. portimao. Elles s’ajoutent après les photos de cette galerie.', 'E.g. portimao. They come after this gallery’s own photos.') },
  { cle: 'galerie', type: 'liste', libelle: L('Photos et vidéos du voyage', 'Trip photos and videos'), champs: [
    { cle: 'photo', type: 'image', libelle: L('Photo', 'Photo'), requis: true }, T('alt', 'Description de la photo', 'Photo description', { requis: true }),
    { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo ; MP4 ou WebM, 4 Mo max)', 'Short muted video (optional, replaces the photo; MP4 or WebM, 4 MB max)') }] },
  { cle: 'instagram', type: 'liste', libelle: L('Publications Instagram du voyage', 'Instagram posts from the trip'), champs: [
    LIEN('lien', 'Lien de la publication ou du reel', 'Post or reel link', { requis: true }), T('titre', 'Titre affiché', 'Title shown', { requis: true, max: 60 }),
    { cle: 'photo', type: 'image', libelle: L('Vignette (facultative)', 'Thumbnail (optional)') }] },
  { cle: 'faq', type: 'liste', libelle: L('Questions', 'Questions'), champs: [T('q', 'Question', 'Question', { requis: true }), TL('r', 'Réponse', 'Answer', { requis: true })] },
  { cle: 'masquer', type: 'groupe', libelle: L('Masquer des sections (le même modèle sert à tous les voyages)', 'Hide sections (one template for every trip)'), champs: [
    ['prix', 'Prix', 'Prices'], ['programme', 'Programme', 'Itinerary'], ['inclus', 'Inclus / non inclus', 'Included / not included'], ['galerie', 'Photos et vidéos', 'Photos and videos'],
    ['instagram', 'Instagram', 'Instagram'], ['interet', 'Liste d’intérêt', 'Interest list'], ['faq', 'Questions', 'Questions']].map(([cle, fr, en]) => ({ cle, type: 'booleen', libelle: L(`Masquer : ${fr}`, `Hide: ${en}`) })) },
  { cle: 'suite', type: 'groupe', libelle: L('Prochain voyage (complet ou passé)', 'Next trip (sold out or past)'), champs: [
    T('titre', 'Titre', 'Title', { requis: true }), { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day'), requis: true },
    { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day') }, LIEN('lien', 'Lien', 'Link', { requis: true })] },
];

const img = p => e(imageSure(p) || '/images/accueil/boat.webp');
const href = l => e(lienSur(l) || '#');
const STATUT = { passe: 'voyage.fini_statut', complet: 'partage.complet', en_vente: 'partage.en_vente', interet: 'voyage.interet_statut' };
const fini = d => d.statut === 'complet' || d.statut === 'passe';
const cache = (d, s) => !!(d.masquer && d.masquer[s]);
const avecPrix = d => d.statut !== 'passe' && !cache(d, 'prix') && !!(d.tarifs && d.tarifs.liste && d.tarifs.liste.length);
const avecInteret = d => !cache(d, 'interet') && !!(d.interet && d.interet.trip) && !fini(d);
const avecSuite = d => fini(d) && d.suite && d.suite.lien && d.suite.debut;

function action(d) {
  if (d.statut === 'en_vente' && d.reserver && d.reserver.href) return { texte: d.reserver.texte, lien: d.reserver.href, ev: 'trip_book' };
  if (avecSuite(d)) return { texte: tt('voyage.voir_suite', { title: d.suite.titre }), lien: d.suite.lien, ev: 'trip_next' };
  if (avecInteret(d)) return { texte: d.interet.bouton, lien: '#interet', ev: 'trip_interest', attr: attrBillet(d) };
  return { texte: tt('partage.inscrire'), lien: '/sign-up', ev: 'trip_notify', attr: attrBillet(d) };
}

/* « North coast, Jamaica » contient déjà le pays : on ne le répète pas. */
const lieuComplet = d => (d.lieu && d.pays && !String(d.lieu).toLowerCase().includes(String(d.pays).toLowerCase()) ? `${d.lieu}, ${d.pays}` : d.lieu || d.pays || '');

function haut(d) {
  const a = action(d);
  return `<section class="fs-hero vo-hero" id="top"><div class="fs-hg">
 <div class="fs-ph" style="background-image:url(${e(grande(imageSure(d.photo) || '/images/accueil/boat.webp'))})" role="img" aria-label="${e(d.photo_alt)}"><div class="fs-chp"><span class="fs-chip"><span class="fs-dt" aria-hidden="true"></span>${d.age_affiche ? `${e(d.age_min)}+</span><span class="fs-chip">` : ''}${th(STATUT[d.statut] || STATUT.interet)}</span></div></div>
 <div class="fs-ht mk-wrap">
  <h1>${e(d.titre)}</h1>
  ${embarquement(d, { debut: 'voyage.arrivee', fin: 'voyage.depart', lieu: lieuComplet(d) })}
  <p class="fs-accroche">${e(d.accroche)}</p>
  ${fini(d) ? '' : `<div class="fs-cd" data-cible="${e(instant(d.debut, null, d.lieu, d.pays))}" aria-hidden="true" hidden>${compte('voyage.avant', true)}</div>`}
  ${avecSuite(d) ? `<p class="ev-fini"><b>${th(d.statut === 'passe' ? 'voyage.fini' : 'voyage.complet')}</b> ${th('voyage.prochain', { title: d.suite.titre })} <span>${e(periode(d.suite.debut, d.suite.fin))}</span></p>` : ''}
  <div class="fs-bt"><a class="mk-btn mk-btn--org" href="${href(a.lien)}"${a.attr ? ` ${a.attr}` : ''} data-mk-ev="${a.ev}" data-s="${e(d.slug)}">${e(a.texte)}</a>${avecPrix(d) ? `<a class="mk-btn mk-btn--line" href="#prix">${th('voyage.voir_prix')}</a>` : ''}</div>
 </div></div></section>`;
}

const section = (cls, id, titre, corps) => `<section class="${cls}" id="${id}"><div class="mk-wrap">\n <h2 class="fs-h2 fs-rv">${titre}</h2>\n ${corps}\n</div></section>`;

const enLigne = d => d.statut === 'en_vente' && !!(d.tarifs && d.tarifs.liste.some(c => c.billet_id));

/* Nom, prix et devise du billet pour le panier (le catalogue du serveur fait foi ; le prix du palier en direct le remplace ensuite). */
const infosBillet = id => { const b = catalogue.getTicketDefinition(id); return b ? ` data-nom="${e(b.name)}" data-prix="${e(b.amount)}" data-devise="${e(b.currency || 'usd')}"` : ''; };

function achat(d, c) {
  if (d.statut !== 'en_vente') return '';
  const btn = c.billet_id
    ? `<div class="ticket-actions vo-acts"><button class="mk-btn mk-btn--org stripe-ticket-button" type="button" data-ticket-id="${e(c.billet_id)}"${infosBillet(c.billet_id)}>${c.bouton ? e(c.bouton) : th('voyage.acheter')}</button></div>`
    : c.lien ? `<div class="vo-acts"><a class="mk-btn mk-btn--org" href="${href(c.lien)}" data-mk-ev="trip_book" data-s="${e(d.slug)}">${c.bouton ? e(c.bouton) : th('partage.reserver')}</a></div>` : '';
  return btn + (c.mention && !acompteFini(d.tarifs && d.tarifs.reservation) ? `<p class="vo-men">${e(c.mention)}</p>` : '');
}

/* prix par nuit : « ~$850 » et « 7 days, 6 nights » → « ~$142 » ; rien si l'un des deux ne se lit pas */
function parNuit(prix, duree) {
  const n = /(\d+)\s*nights?/i.exec(duree || ''), m = /^([^\d]*)([\d,]+(?:\.\d+)?)/.exec(String(prix || '').trim());
  if (!n || !m || !+n[1]) return '';
  const v = Number(m[2].replace(/,/g, ''));
  return Number.isFinite(v) && v > 0 ? m[1] + Math.round(v / +n[1]).toLocaleString('en-US') : '';
}
const garder = (d, c) => (d.statut === 'interet' && avecInteret(d)
  ? `<a class="mk-btn ${c.vedette ? 'mk-btn--org' : 'mk-btn--line'} vo-garder" href="#interet" data-room="${e(c.valeur)}"${attrBillet(d) ? ` ${attrBillet(d)} data-lb-choisi="${e(choixDe(String(c.nom).replace(/,/g, ''))[0] || '')}"` : ''} data-mk-ev="trip_hold" data-s="${e(d.slug)}">${th('voyage.garder')}</a>` : '');

const COCHE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const points = c => String(c.points || '').split('\n').map(x => x.trim()).filter(Boolean);

/* Tableau « ce qui est compris » : une colonne par formule qui partage au moins un élément avec une autre ; les lignes les plus communes d'abord. */
function comparatif(liste) {
  const cle = x => x.toLowerCase(), compte = new Map();
  liste.forEach(c => new Set(points(c).map(cle)).forEach(k => compte.set(k, (compte.get(k) || 0) + 1)));
  const cols = liste.filter(c => points(c).some(x => compte.get(cle(x)) > 1));
  if (cols.length < 2) return { cols: [], html: '' };
  const lignes = [];
  cols.forEach(c => points(c).forEach(x => { if (!lignes.some(l => cle(l) === cle(x))) lignes.push(x); }));
  lignes.sort((a, b) => compte.get(cle(b)) - compte.get(cle(a)));
  const a = c => points(c).some(x => true) && new Set(points(c).map(cle));
  const tete = cols.map(c => `<th scope="col"${c.vedette ? ' class="is-top"' : ''}>${e(c.nom)}</th>`).join('');
  const corps = lignes.map(l => `<tr><th scope="row">${e(l)}</th>${cols.map(c => `<td${c.vedette ? ' class="is-top"' : ''}>${a(c).has(cle(l)) ? `${COCHE}<span class="mk-vh">${th('voyage.compris')}</span>` : `<span aria-hidden="true">–</span><span class="mk-vh">${th('voyage.pas_compris')}</span>`}</td>`).join('')}</tr>`).join('');
  return { cols, html: `<div class="vo-cmp-w fs-rv"><table class="vo-cmp"><caption class="mk-vh">${th('voyage.comparer')}</caption><thead><tr><td></td>${tete}</tr></thead><tbody>${corps}</tbody></table></div>` };
}

const resa = d => (d.statut === 'en_vente' && d.tarifs && d.tarifs.reservation ? blocSejour(d.tarifs.reservation, d.tarifs.liste) : '');

function tarifs(d) {
  const t = d.tarifs || {};
  if (!avecPrix(d)) return '';
  const cmp = comparatif(t.liste);
  const cartes = t.liste.map(c => { const pts = cmp.cols.includes(c) ? [] : points(c); return `<li class="vo-px${c.vedette ? ' is-top' : ''}">${c.vedette ? `<span class="vo-top mk-mono">${th('voyage.populaire')}</span>` : ''}<h3>${e(c.nom)}</h3><p class="vo-prix"><b>${e(c.prix)}</b><small>${c.unite ? e(c.unite) : th('partage.par_personne')}</small>${t.par_nuit && parNuit(c.prix, d.duree) ? `<span class="vo-pn">${th('voyage.par_nuit', { price: parNuit(c.prix, d.duree) })}</span>` : ''}</p>${c.details ? `<p>${e(c.details)}</p>` : ''}${pts.length ? `<ul class="vo-pts">${pts.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : ''}${achat(d, c)}${garder(d, c)}</li>`; }).join('');
  return section('vo-tf', 'prix', t.titre ? e(t.titre) : th('voyage.prix'), `${t.intro ? `<p class="vo-intro">${e(t.intro)}</p>` : ''}${cmp.html}<ul class="vo-pxs${fini(d) ? ' is-fini' : ''}">${cartes}</ul>${resa(d)}${t.note ? `<p class="vo-note">${e(t.note)}</p>` : ''}`);
}

const programme = d => (!cache(d, 'programme') && (d.programme || []).length ? section('vo-pg', 'programme', th('voyage.semaine'),
  `<ol class="vo-jours">${d.programme.map((j, i) => `<li><span class="vo-n mk-mono">${th('voyage.jour', { n: i + 1 })}</span><div><p class="mk-mono vo-q">${e(j.quand)}</p><h3>${e(j.titre)}</h3><p>${e(j.texte)}</p></div></li>`).join('')}</ol>`) : '');

const inclus = d => (!cache(d, 'inclus') && (d.inclus || []).length ? section('vo-in', 'inclus', th('voyage.inclus'),
  `<div class="vo-okc"><ul class="vo-ok">${d.inclus.map(i => `<li>${e(i.texte)}</li>`).join('')}</ul>${(d.non_inclus || []).length ? `<p class="mk-mono vo-nk-t">${th('voyage.non_inclus')}</p><ul class="vo-nk">${d.non_inclus.map(i => `<li>${e(i.texte)}</li>`).join('')}</ul>` : ''}</div>`) : '');

const avantages = f => { const l = String(f.avantages || '').split('\n').map(x => x.trim()).filter(Boolean); return l.length ? `<ul class="vo-av">${l.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : ''; };

function interet(d) {
  const f = d.interet;
  if (!avecInteret(d)) return '';
  const champ = (n, lib, type, o = '') => `<div class="vo-ch"><label for="vi-${n}">${lib}</label><input id="vi-${n}" name="${n}" type="${type}" ${o} aria-describedby="vi-${n}-err"><p class="vo-err" id="vi-${n}-err" aria-live="polite"></p></div>`;
  const chambres = d.tarifs && d.tarifs.liste.length ? `<fieldset class="vo-ch vo-rm"><legend>${th('voyage.chambre')}</legend>${d.tarifs.liste.map((c, i) => `<label><input type="radio" name="roomPreference" value="${e(c.valeur)}"${c.vedette || (!d.tarifs.liste.some(x => x.vedette) && i === 0) ? ' checked' : ''}><span><b>${e(c.nom)}</b>${cache(d, 'prix') ? '' : `<small>${e(c.prix)}</small>`}</span></label>`).join('')}</fieldset>` : '';
  if (attrBillet(d)) return `<section class="vo-it" id="interet"><div class="mk-wrap vo-it-g">
 <div><h2 class="fs-h2 fs-rv">${e(f.titre)}</h2>${f.texte ? `<p class="vo-intro">${e(f.texte)}</p>` : ''}${avantages(f)}</div>
 <div class="vo-carte"><a class="mk-btn mk-btn--org vo-envoi" href="/sign-up" ${attrBillet(d)} data-mk-ev="trip_interest" data-s="${e(d.slug)}">${e(f.bouton)}</a>${f.note ? `<p class="vo-note">${e(f.note)}</p>` : ''}</div>
 </div></section>`;
  return `<section class="vo-it" id="interet"><div class="mk-wrap vo-it-g">
 <div><h2 class="fs-h2 fs-rv">${e(f.titre)}</h2>${f.texte ? `<p class="vo-intro">${e(f.texte)}</p>` : ''}${avantages(f)}</div>
 <div class="vo-carte">
 <form data-voyage-interet data-trip="${e(f.trip)}" novalidate>
  <div class="vo-2">${champ('firstName', th('formulaires.prenom'), 'text', 'autocomplete="given-name" autocapitalize="words" required')}${champ('lastName', th('formulaires.nom_option'), 'text', 'autocomplete="family-name" autocapitalize="words"')}</div>
  ${champ('email', th('formulaires.email'), 'email', 'autocomplete="email" inputmode="email" required')}
  ${champ('phone', th('formulaires.telephone'), 'tel', 'autocomplete="tel" inputmode="tel" required')}
  <div class="vo-2"><div class="vo-ch"><label for="vi-country">${th('formulaires.pays')}</label><select id="vi-country" name="country" required aria-describedby="vi-country-err"><option value="">${th('formulaires.choisir_pays')}</option>${PAYS.map(p => `<option>${e(p)}</option>`).join('')}</select><p class="vo-err" id="vi-country-err" aria-live="polite"></p></div>
  <div class="vo-ch"><label for="vi-guests">${th('voyage.combien')}</label><select id="vi-guests" name="guests"><option value="1">${th('voyage.seul')}</option><option value="2">${th('voyage.deux')}</option><option value="3">${th('voyage.trois')}</option><option value="4">${th('voyage.quatre')}</option></select><p class="vo-err" aria-hidden="true"></p></div></div>
  ${chambres}
  <button class="mk-btn mk-btn--org vo-envoi" type="submit">${e(f.bouton)}</button>
  <p class="vo-err" data-voyage-err aria-live="polite"></p>
  ${f.note ? `<p class="vo-note">${e(f.note)}</p>` : ''}
 </form>
 <div class="vo-ok-box" data-voyage-ok hidden tabindex="-1"><h3>${e(f.succes_titre)}</h3>${f.succes_texte ? `<p>${e(f.succes_texte)}</p>` : ''}${f.whatsapp ? `<a class="mk-btn mk-btn--line" href="${href(f.whatsapp)}" rel="noopener" target="_blank">${th('voyage.whatsapp')}</a>` : ''}</div>
 </div></div></section>`;
}

const galerie = d => (!cache(d, 'galerie') && (d.galerie || []).length ? `<section class="fs-gal" id="gal"><div class="mk-wrap">\n <h2 class="fs-h2 fs-rv">${th('voyage.galerie')}</h2>
 <div class="fs-strip" tabindex="0" role="group" aria-label="${e(tt('festival.photos'))}">${d.galerie.map(g => `<figure class="fs-gp"><img src="${img(g.photo)}"${tailles(imageSure(g.photo) || '/images/accueil/boat.webp', '(min-width: 768px) 400px, 80vw')} alt="${e(g.alt)}" width="400" height="500" loading="lazy" decoding="async">${videoMuette(g.video, imageSure(g.photo), g.alt)}</figure>`).join('')}</div>
</div></section>` : '');

const IG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>';
const instagram = d => (!cache(d, 'instagram') && (d.instagram || []).some(p => lienSur(p.lien)) ? section('vo-ig', 'insta', th('voyage.instagram'),
  `<ul class="vo-igs">${d.instagram.filter(p => lienSur(p.lien)).map(p => `<li><a class="vo-igc" href="${href(p.lien)}" target="_blank" rel="noopener">${p.photo ? `<img src="${img(p.photo)}"${tailles(imageSure(p.photo), '320px')} alt="" width="320" height="400" loading="lazy" decoding="async">` : `<span class="vo-igph" aria-hidden="true">${IG}</span>`}<span class="vo-igt">${IG}<b>${e(p.titre)}</b><small>${th('voyage.voir_insta')}</small></span></a></li>`).join('')}</ul>`) : '');

const faq = d => (!cache(d, 'faq') && (d.faq || []).length ? section('fs-fq', 'faq', th('partage.reponses'), discussion(d.faq, '', 'fs-rv')) : '');

/** Billet du séjour : ses chambres ou formules en choix (une seule), le texte et le groupe WhatsApp de la liste d'intérêt. */
function billetSejour(d) {
  const f = avecInteret(d) ? d.interet : {}, formules = d.statut === 'interet' ? ((d.tarifs && d.tarifs.liste) || []).map(c => String(c.nom).replace(/,/g, '')).join(',') : '';
  return billet({ nom: d.titre, dates: periode(d.debut, d.fin), photo: imageSure(d.notif_photo) || imageSure(d.photo) || '/images/accueil/boat.webp',
    choix: choixDe(d.notif_choix || formules), question: !d.notif_choix && avecInteret(d) ? th('voyage.chambre') : '', un: !d.notif_choix, haut: '20%', /* photos de groupe : les visages sont en haut */ suite: f.succes_texte, whatsapp: f.whatsapp });
}

export function rendre(d, ctx) {
  const a = action(d), quand = periode(d.debut, d.fin);
  const page = {
    titre: `${d.titre} · ${quand} | ${tt('voyage.suffixe')}`,
    description: `${d.accroche} ${quand}.`.slice(0, 300),
    image: imageSure(d.photo), image_alt: d.photo_alt,
    ld: {
      '@context': 'https://schema.org', '@type': 'Event', name: d.titre, description: d.accroche, startDate: d.debut, endDate: d.fin, url: ctx.url,
      eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      image: ctx.base + (imageSure(d.photo) || ''),
      location: { '@type': 'Place', name: `${d.lieu}, ${d.pays}`, address: { '@type': 'PostalAddress', addressLocality: d.lieu, addressCountry: d.code_pays || '' } },
      organizer: { '@type': 'Organization', name: ctx.marque.nom_long, url: ctx.base + '/' },
    },
    tete: `${prechargerFond(imageSure(d.photo) || '/images/accueil/boat.webp')}\n<link rel="stylesheet" href="/assets/festival/festival.css">\n<link rel="stylesheet" href="/assets/site/evenement.css">\n<link rel="stylesheet" href="/assets/site/voyage.css">\n<script src="/assets/festival/festival.js" defer></script>\n<script src="/assets/site/voyage.js" defer></script>${resa(d) ? '\n<link rel="stylesheet" href="/assets/site/sejour.css">\n<script src="/assets/site/sejour.js" defer></script>' : ''}${enLigne(d) ? '\n<link rel="stylesheet" href="/assets/site/achat.css">\n<script src="/assets/site/panier.js" defer></script>' : ''}`,
    classe: resa(d) ? 'fs ev vo sj' : 'fs ev vo',
    corps: [haut, tarifs, programme, inclus, galerie, instagram, interet, faq].map(f => f(d)).filter(Boolean).join('\n'),
    barre: `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(quand)}</span><b>${e(d.titre)}</b></span><a class="mk-btn mk-btn--org" href="${href(a.lien)}"${a.attr ? ` ${a.attr}` : ''} data-mk-ev="${a.ev}" data-s="${e(d.slug)}">${e(a.texte)}</a></div>`,
  };
  return aBillet(page.corps + page.barre) ? { ...page, tete: page.tete + CSS_BILLET + JS_BILLET, corps: `${page.corps}\n${billetSejour(d)}` } : page;
}
