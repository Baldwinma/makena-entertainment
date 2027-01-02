// Modèle « réservation » : réserver un séjour (acompte ou paiement complet) en quatre étapes.
// Textes, chambres affichées et étapes se modifient dans l'admin ; les prix viennent de lib/trips.js (écran « Séjours »),
// la même source que trip-booking-checkout, pour afficher exactement ce que Stripe facturera.
import trips from '../../trips.js';
import currency from '../../currency.js';
import { echappe as e, lienSur, imageSure } from '../echappe.mjs';
import { moyenne } from '../reduite.mjs';
import { tt, th, compte } from '../textes.mjs';
import { PAYS } from './voyage.mjs';
import fins from '../../fin-releases.js';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });


export const schema = [
  T('slug', 'Code statistiques', 'Analytics code', { requis: true, max: 40 }),
  { cle: 'sejour', type: 'texte', requis: true, max: 12, motif: '^[A-Z0-9]{2,12}$', libelle: L('Code du séjour vendu (écran Séjours)', 'Code of the trip sold (Trips setup screen)'),
    aide: L('Ex. PC2026. Les prix, l’acompte et les chambres se changent dans l’écran « Séjours ».', 'E.g. PC2026. Prices, deposit and rooms are changed in the “Trips setup” screen.') },
  T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the title', { requis: true, max: 80 }),
  T('titre', 'Grand titre', 'Main title', { requis: true, max: 40 }),
  T('titre_accent', 'Fin du titre en couleur', 'Coloured end of the title', { max: 30 }),
  TL('accroche', 'Accroche', 'Intro line', { requis: true, max: 300 }),
  { cle: 'photo', type: 'image', requis: true, libelle: L('Photo du haut', 'Top photo') },
  T('photo_alt', 'Description de la photo', 'Photo description', { requis: true, max: 160 }),
  T('lieu', 'Lieu (récapitulatif)', 'Place (summary)', { requis: true, max: 80 }),
  T('dates', 'Dates (récapitulatif)', 'Dates (summary)', { requis: true, max: 60 }),
  { cle: 'age_min', type: 'nombre', requis: true, libelle: L('Âge minimum', 'Minimum age') },
  { cle: 'age_affiche', type: 'booleen', libelle: L('Afficher l’âge et la pièce d’identité', 'Show the age and photo ID line'),
    aide: L('Décoché : la mention n’apparaît que dans la FAQ. Son texte se change dans Réglages › Textes.', 'Off: only the FAQ mentions it. Edit the wording in Settings › Texts.') },
  T('solde_avant', 'Solde à payer avant le', 'Balance due by', { requis: true, max: 40 }),
  { cle: 'retour', type: 'groupe', libelle: L('Lien retour', 'Back link'), champs: [T('texte', 'Texte', 'Text', { requis: true, max: 40 }), LIEN('href', 'Lien', 'Link', { requis: true })] },
  { cle: 'chambres', type: 'liste', requis: true, libelle: L('Chambres proposées', 'Rooms offered'), champs: [
    { cle: 'type', type: 'texte', requis: true, max: 30, motif: '^[a-z0-9_]{1,30}$', libelle: L('Code de la chambre (écran Séjours)', 'Room code (Trips setup screen)') },
    T('nom', 'Nom affiché', 'Name shown', { requis: true, max: 60 }),
    TL('inclus', 'Inclus (une ligne par élément)', 'Included (one line per item)', { max: 600 }),
    { cle: 'personnes_max', type: 'nombre', defaut: 2, libelle: L('Personnes par réservation (chambre partagée)', 'People per booking (shared room)') },
    T('aide_nombre', 'Texte sous le choix du nombre', 'Line under the people picker', { max: 120 }),
  ] },
  { cle: 'etapes', type: 'liste', libelle: L('Comment ça se passe', 'What happens next'), champs: [
    T('titre', 'Étape', 'Step', { requis: true, max: 30 }), T('texte', 'Texte', 'Text', { requis: true, max: 120 })] },
  T('mention', 'Mention sous le bouton', 'Line under the button', { max: 120 }),
  TL('conditions', 'Conditions de l’acompte', 'Deposit terms', { requis: true, max: 1500 }),
  T('case', 'Texte de la case à cocher', 'Checkbox text', { requis: true, max: 160 }),
  T('succes_titre', 'Titre après paiement', 'Title after payment', { requis: true, max: 60 }),
  TL('succes_texte', 'Texte après paiement', 'Text after payment', { max: 300 }),
  LIEN('groupe', 'Lien du groupe WhatsApp', 'WhatsApp group link'),
];

const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const usd2 = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const href = l => e(lienSur(l) || '#');

/** Chambres affichées avec leurs montants du paiement (centimes USD, frais Stripe compris). */
export function chambres(d) {
  const t = trips.TRIP_CONFIGS[d.sejour];
  if (!t) return [];
  return (d.chambres || []).filter(c => t.rooms[c.type]).map(c => {
    const r = t.rooms[c.type];
    const max = r.guestCount || Math.max(1, Math.min(4, Number(c.personnes_max) || 1));
    return { ...c, label: r.label, prix: r.pricePerPerson, acompte: t.depositPerPerson, solde: r.pricePerPerson - t.depositPerPerson,
      fraisAcompte: currency.processingFee(t.depositPerPerson, 'USD'), fraisComplet: currency.processingFee(r.pricePerPerson, 'USD'),
      fixe: !!r.guestCount, max: r.guestCount || max, equipe: !r.guestCount && t.guestChoice ? Math.min(10, t.maxGuests) : 0 };
  });
}

function haut(d, ouvert) {
  return `<section class="fs-hero vo-hero sj-hero" id="top"><div class="fs-hg">
 <div class="fs-ph" style="background-image:url(${e(moyenne(imageSure(d.photo) || '/images/accueil/boat.webp'))})" role="img" aria-label="${e(d.photo_alt)}"><div class="fs-chp"><span class="fs-chip"><span class="fs-dt" aria-hidden="true"></span>${d.age_affiche ? `${e(d.age_min)}+</span><span class="fs-chip">` : ''}${th('partage.en_vente')}</span></div></div>
 <div class="fs-ht mk-wrap">
  <p class="mk-mono fs-k">${e(d.etiquette)}</p>
  <h1>${e(d.titre)}${d.titre_accent ? ` <em>${e(d.titre_accent)}</em>` : ''}</h1>
  <p class="fs-accroche">${e(d.accroche)}</p>
  <div class="fs-bt">${ouvert ? `<a class="mk-btn mk-btn--org" href="#reserver">${th('reservation.choisir')}</a>` : ''}${d.retour && d.retour.href ? `<a class="mk-btn mk-btn--line" href="${href(d.retour.href)}">${e(d.retour.texte)}</a>` : ''}</div>
 </div></div></section>`;
}

const TETE = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><path d="M${x - 2 * r} 30c0-${r + 2} ${r - 1}-${2 * r} ${2 * r}-${2 * r}s${2 * r} ${r - 2} ${2 * r} ${2 * r}z" fill="${c}"/>`;
const DESSIN = (l, corps) => `<svg viewBox="0 0 ${l} 30" aria-hidden="true">${corps}</svg>`;
const SEUL = DESSIN(40, TETE(20, 9, 6, 'currentColor'));
const DEUX = DESSIN(54, TETE(17, 9, 6, 'currentColor') + TETE(37, 9, 6, 'var(--pink)'));
const GROUPE = DESSIN(74, TETE(13, 10, 5, 'var(--teal)') + TETE(61, 10, 5, 'var(--pink)') + TETE(37, 8, 6.5, 'currentColor'));

/** Étapes communes à la page de réservation et à la page du séjour : qui vient, forfait ski, façon de payer, addition. */
export function etapes(ch, ski, t, plein = false) {
  const partagees = ch.filter(c => !c.fixe);
  const max = Math.max(1, ...partagees.map(c => c.max));
  const equipe = Math.max(0, ...partagees.map(c => c.equipe));
  const tuile = (v, dessin, nom, sous) => `<label><input type="radio" name="sj-nombre" value="${v}"><span>${dessin}<b>${nom}</b><small>${sous}</small></span></label>`;
  const compteur = (cle, moins, plus) => `<span class="sj-st"><button type="button" data-sj-moins aria-label="${e(tt(moins))}">−</button><b data-sj-${cle} aria-live="polite">0</b><button type="button" data-sj-plus aria-label="${e(tt(plus))}">+</button></span>`;
  const nombre = partagees.length ? `<fieldset class="sj-pa" data-sj-nombre hidden><legend>${th('reservation.qui')}</legend><div class="sj-seg">${tuile(1, SEUL, th('reservation.seul'), th('reservation.seul_sous'))}${max >= 2 ? tuile(2, DEUX, th('reservation.deux'), th('reservation.deux_sous')) : ''}${equipe >= 3 ? tuile('crew', GROUPE, th('reservation.equipe'), th('reservation.equipe_sous')) : ''}</div>
  ${equipe >= 3 ? `<div class="sj-ligne sj-crew" data-sj-crew hidden><span><b>${th('reservation.places')}</b><small>${th('reservation.places_sous')}</small></span>${compteur('places', 'reservation.place_moins', 'reservation.place_plus')}</div>` : ''}</fieldset>` : '';
  const suite = `<div class="sj-suite" data-sj-suite hidden>
  ${ski ? `<div class="sj-ligne" data-sj-ski><span><b>${th('reservation.ski')}</b><small>${th('reservation.ski_sous', { amount: usd(ski.prix) })}</small></span>${compteur('forfaits', 'reservation.ski_moins', 'reservation.ski_plus')}</div>` : ''}
  <fieldset class="sj-pa"><legend>${th('reservation.comment')}</legend><div class="sj-seg${plein ? '' : ' sj-deux'}">${plein ? '' : `<label><input type="radio" name="sj-mode" value="deposit" checked><span><b>${th('reservation.mode_acompte')}</b><small>${th('reservation.mode_acompte_sous', { amount: usd(t ? t.depositPerPerson : 0) })}</small></span></label>`}<label><input type="radio" name="sj-mode" value="full"${plein ? ' checked' : ''}><span><b>${th('reservation.complet')}</b><small>${th('reservation.mode_complet_sous')}</small></span></label></div></fieldset>
  <div class="sj-bill" data-sj-total><p class="mk-mono sj-bill-t">${th('reservation.votre')}</p><div data-sj-lignes></div><p class="sj-due"><span class="mk-mono">${th('reservation.du')}</span><b data-sj-du></b></p></div></div>`;
  return { nombre, suite };
}

function choix(d, ch, ski, plein) {
  const t = trips.TRIP_CONFIGS[d.sejour];
  const lignes = c => String(c.inclus || '').split('\n').map(x => x.trim()).filter(Boolean);
  const cartes = ch.map(c => `<label class="vo-px sj-ch"><input type="radio" name="sj-chambre" value="${e(c.type)}"><span class="sj-coche" aria-hidden="true"></span>
   <h3>${e(c.nom)}</h3><p class="vo-prix"><b>${usd(c.prix)}</b><small>${th('partage.par_personne')}</small></p>
   ${plein ? '' : `<p class="sj-dep">${th('reservation.acompte_solde', { deposit: usd2(c.acompte), fee: c.fraisAcompte ? tt('reservation.frais_carte', { fee: usd2(c.fraisAcompte) }) : '', balance: usd2(c.solde) })}</p>`}
   ${lignes(c).length ? `<ul class="vo-pts">${lignes(c).map(x => `<li>${e(x)}</li>`).join('')}</ul>` : ''}</label>`).join('');
  const { nombre, suite } = etapes(ch, ski, t, plein);
  return `<section class="vo-tf sj-res" id="reserver"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('reservation.choisir_titre')}</h2>
 <fieldset class="sj-chs"><legend class="mk-vh">${th('reservation.chambre')}</legend><div class="vo-pxs">${cartes}</div></fieldset>
 ${nombre}
 ${suite}
 <div class="sj-go"><button class="mk-btn mk-btn--org" type="button" data-sj-reserver disabled>${th('reservation.choisir_dabord')}</button>${d.mention && !plein ? `<p class="vo-men">${e(d.mention)}</p>` : ''}</div>
 ${d.etapes && d.etapes.length && !plein ? `<ol class="sj-etapes">${d.etapes.map((x, i) => `<li><span class="mk-mono">${i + 1}</span><b>${e(x.titre)}</b><p${i === 2 ? ' data-sj-solde' : ''}>${e(x.texte)}</p></li>`).join('')}</ol>` : ''}
</div></section>`;
}

/** Séjour masqué ou fini : plus de choix (le paiement serait refusé), un mot clair et les autres voyages.
 *  Le bouton éteint reste pour le script, qui montre encore la confirmation au retour d'un paiement. */
const complet = () => `<section class="vo-tf sj-res" id="reserver"><div class="mk-wrap">
 <h2 class="fs-h2 fs-rv">${th('reservation.ferme_titre')}</h2><p data-sj-ferme>${th('reservation.ferme_texte')}</p>
 <div class="sj-go"><a class="mk-btn mk-btn--org" href="/trips">${th('reservation.ferme_bouton')}</a><button type="button" data-sj-reserver disabled hidden></button></div>
</div></section>`;

function dialogue(d, plein) {
  const ch = (i, n, lib, type, o = '') => `<div class="vo-ch"><label for="sj-${i}-${n}">${lib}</label><input id="sj-${i}-${n}" data-champ="${n}" type="${type}" ${o}></div>`;
  return `<dialog class="sj-dlg mk-glisse" data-sj-dialogue aria-labelledby="sj-dlg-t">
 <div class="sj-dlg-t"><p class="mk-mono" id="sj-dlg-t">${th('reservation.titre')}</p><ol class="sj-pts" aria-hidden="true"><li></li><li></li><li></li><li></li></ol><button class="sj-x" type="button" data-sj-fermer aria-label="${e(tt('commun.fermer'))}">×</button></div>
 <section class="sj-et" data-sj-etape="1"><h3>${th('reservation.confirmer')}</h3><p class="sj-sous">${e(d.lieu)} · ${e(d.dates)}${d.age_affiche ? ` · ${e(d.age_min)}+` : ''}</p><div class="sj-recap" data-sj-resume></div>
  <div class="sj-nav"><button class="mk-btn mk-btn--org" type="button" data-sj-aller="2">${th('reservation.details')}</button></div></section>
 <section class="sj-et" data-sj-etape="2" hidden><h3>${th('reservation.invites')}</h3><p class="sj-sous" data-sj-invites-sous></p>
  <template data-sj-invite><fieldset class="sj-inv"><legend></legend>
   <div class="vo-2">${ch('{i}', 'firstName', th('formulaires.prenom'), 'text', 'autocomplete="given-name" autocapitalize="words" required')}${ch('{i}', 'lastName', th('formulaires.nom_option'), 'text', 'autocomplete="family-name" autocapitalize="words"')}</div>
   ${ch('{i}', 'email', th('formulaires.email'), 'email', 'autocomplete="email" inputmode="email" required')}
   <div class="vo-2" data-sj-principal>${ch('{i}', 'phone', th('formulaires.telephone'), 'tel', 'autocomplete="tel" inputmode="tel" required')}<div class="vo-ch"><label for="sj-{i}-country">${th('formulaires.pays')}</label><select id="sj-{i}-country" data-champ="country" required><option value="">${th('formulaires.choisir_pays')}</option>${PAYS.map(p => `<option>${e(p)}</option>`).join('')}</select></div></div>
  </fieldset></template>
  <div data-sj-invites></div><p class="vo-err" id="sj-err-2" role="alert"></p>
  <div class="sj-nav"><button class="mk-btn mk-btn--line" type="button" data-sj-aller="1">${th('reservation.retour')}</button><button class="mk-btn mk-btn--org" type="button" data-sj-aller="3">${th('reservation.verifier')}</button></div></section>
 <section class="sj-et" data-sj-etape="3" hidden><h3>${th('reservation.payer_titre')}</h3><div class="sj-recap" data-sj-recap></div>
  <fieldset class="sj-pay"><legend class="mk-vh">${th('reservation.paiement')}</legend>
   ${plein ? '' : `<label><input type="radio" name="sj-paiement" value="deposit" checked><span><b>${th('reservation.acompte')}</b><strong data-sj-prix-acompte></strong><small>${th('reservation.acompte_sous')}</small></span></label>`}
   <label><input type="radio" name="sj-paiement" value="full"${plein ? ' checked' : ''}><span><b>${th('reservation.complet')}</b><strong data-sj-prix-complet></strong><small>${th('reservation.complet_sous')}</small></span></label></fieldset>
  <div class="sj-cond">${String(d.conditions).split('\n').filter(x => x.trim()).map(x => `<p>${e(x)}</p>`).join('')}</div>
  <label class="sj-case"><input type="checkbox" id="sj-conditions"><span>${e(d.case)}</span></label>
  <p class="vo-err" id="sj-err-3" role="alert"></p>
  <div class="sj-nav"><button class="mk-btn mk-btn--line" type="button" data-sj-aller="2">${th('reservation.retour')}</button><button class="mk-btn mk-btn--org" type="button" data-sj-payer>${th('reservation.payer')}</button></div></section>
 <section class="sj-et" data-sj-etape="4" hidden><div class="bp"><i class="bp-sous" style="--i:1" data-sj-liasse></i><div class="bp-tout">
  <div class="bp-haut"><div class="bp-photo bp-photo--seule" style="background-image:url(${e(moyenne(imageSure(d.photo) || '/images/accueil/boat.webp'))})"></div><div class="bp-infos"><div><b>${e(d.lieu)}</b><span>${e(d.dates)}</span><span data-sj-b-chambre></span></div></div></div>
  <div class="bp-corps" data-sj-corps><div><h3>${th('reservation.securiser')}</h3><p class="sj-sous" data-sj-paie-sous></p><div data-sj-stripe class="sj-stripe"></div><p class="vo-err" id="sj-err-4" role="alert"></p></div></div>
  <div class="bp-bas"><span class="bp-cb" aria-hidden="true"></span><b class="bp-n" data-sj-b-n></b><p class="bp-garde bp-garde--oui">${th('reservation.billet_confirme')}</p></div></div></div></section>
 <section class="sj-et" data-sj-etape="5" hidden><div class="sj-ok"><h3>${e(d.succes_titre)}</h3><p>${th('reservation.reference')}</p><p class="sj-ref mk-mono" data-sj-ref></p>${d.succes_texte ? `<p>${e(d.succes_texte)}</p>` : ''}${d.groupe ? `<a class="mk-btn mk-btn--org" href="${href(d.groupe)}" target="_blank" rel="noopener">${th('reservation.groupe')}</a>` : ''}</div></section>
</dialog>`;
}

/* prix de la Billetterie, le même qu'au paiement ; fermé à la main (0 place) : plus proposé */
const optionSki = t => { const b = t && t.addOnTicket ? fins.billetCourant(t.addOnTicket) : null; return b && b.amount > 0 && fins.paliersOuverts(b).some(x => x.capacity !== 0) ? { prix: b.amount, frais: currency.processingFee(b.amount, 'USD') } : null; };
const enJson = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/'/g, '\\u0027');
const montantsChambres = ch => Object.fromEntries(ch.map(c => [c.type, { label: c.label, prix: c.prix, acompte: c.acompte, solde: c.solde, fraisAcompte: c.fraisAcompte, fraisComplet: c.fraisComplet, fixe: c.fixe, max: c.max, equipe: c.equipe }]));

/** Date du solde passée : l'acompte n'est plus proposé. `r` : réservation de la page du séjour. */
export const acompteFini = r => !!r && trips.soldePasse(r.solde_avant, trips.TRIP_CONFIGS[r.sejour]);

/** Sous les forfaits de la page d'un séjour : mêmes étapes, « Reserve » mène à la page de réservation avec les choix faits. */
export function blocSejour(r, liste) {
  const t = r && trips.TRIP_CONFIGS[r.sejour], vers = r && lienSur(r.page);
  if (!trips.reservable(t) || !vers) return '';
  const forfaits = (liste || []).filter(c => t.rooms[c.valeur]);
  const ch = chambres({ sejour: r.sejour, chambres: forfaits.map(c => ({ type: c.valeur, nom: c.nom, personnes_max: 2 })) });
  if (!ch.length) return '';
  const plein = trips.soldePasse(r.solde_avant, t); /* date du solde passée : l'acompte n'aurait plus de sens */
  const ski = optionSki(t), { nombre, suite } = etapes(ch, ski, t, plein);
  const choisi = (forfaits.find(c => c.vedette) || forfaits[0]).valeur;
  const config = { trip: r.sejour, ski, vers, solde: r.solde_avant || '', chambres: montantsChambres(ch) };
  return `<div class="sj-ici" id="book"><div data-sejour='${enJson(config)}'></div>
 <fieldset class="sj-pa"><legend>${th('reservation.forfait')}</legend><div class="sj-seg sj-deux">${ch.map(c => `<label><input type="radio" name="sj-chambre" value="${e(c.type)}"${c.type === choisi ? ' checked' : ''}><span><b>${e(c.nom)}</b><small>${usd(c.prix)} ${th('partage.par_personne')}</small></span></label>`).join('')}</div></fieldset>
 ${nombre}
 ${suite}
 <div class="sj-go"><button class="mk-btn mk-btn--org" type="button" data-sj-reserver disabled>${th('reservation.choisir_dabord')}</button>${r.mention && !plein ? `<p class="vo-men">${e(r.mention)}</p>` : ''}</div></div>`;
}

export function rendre(d, ctx) {
  const t = trips.TRIP_CONFIGS[d.sejour], ouvert = trips.reservable(t);
  const ch = chambres(d);
  const ski = optionSki(t), plein = trips.soldePasse(d.solde_avant, t);
  const config = { trip: d.sejour, ski, lieu: d.lieu, dates: d.dates, age: d.age_affiche ? d.age_min : 0, solde: d.solde_avant, chambres: montantsChambres(ch) };
  const json = enJson(config);
  const titre = `${d.titre}${d.titre_accent ? ' ' + d.titre_accent : ''}`;
  return {
    titre: `${titre} · ${d.dates} | ${tt('reservation.suffixe')}`,
    description: `${d.accroche}`.slice(0, 300),
    image: imageSure(d.photo), image_alt: d.photo_alt,
    tete: `<link rel="stylesheet" href="/assets/festival/festival.css">\n<link rel="stylesheet" href="/assets/site/evenement.css">\n<link rel="stylesheet" href="/assets/site/voyage.css">\n<link rel="stylesheet" href="/assets/site/achat.css">\n<link rel="stylesheet" href="/assets/site/sejour.css">\n<script src="/assets/festival/festival.js" defer></script>\n<script src="/assets/site/sejour.js" defer></script>`,
    classe: 'fs ev vo sj',
    corps: `<div data-sejour='${json}'></div>\n${haut(d, ouvert)}\n${ouvert ? choix(d, ch, ski, plein) : complet()}\n${dialogue(d, plein)}`,
    barre: `<div class="mk-sb"><span class="mk-sb-l"><span class="mk-mono">${e(d.dates)}</span><b>${e(titre)}</b></span><a class="mk-btn mk-btn--org" href="${ouvert ? '#reserver' : '/trips'}">${th(ouvert ? 'partage.reserver' : 'reservation.ferme_bouton')}</a></div>`,
  };
}
