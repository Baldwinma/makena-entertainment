// Billet « Get notified », le même sur chaque page pas encore en vente : destination, soirée, séjour.
// Une seule case (e-mail), envoyée dans la liste « notif:<slug de la page> » ; ouvert par assets/festival/liste.js.
import { echappe as e, lienSur } from '../echappe.mjs';
import { moyenne } from '../reduite.mjs';
import { tt, th } from '../textes.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });

/** Réglages du billet, les mêmes dans l'admin pour les trois sortes de pages. */
export const CHAMPS_NOTIF = [
  { cle: 'inscription_formulaire', type: 'booleen', libelle: L('Get notified : ancien formulaire', 'Get notified: old form'), aide: L('Décoché (conseillé) : Get notified ouvre un billet avec le seul champ e-mail, sans quitter la page. Les inscrits sont dans Ventes → Listes et reçoivent un e-mail automatique à l’ouverture des ventes (Réglages → E-mails). Coché : le long formulaire Sign up.', 'Unticked (recommended): Get notified opens a ticket with the email field only, without leaving the page. Sign-ups are in Sales → Lists and get an automatic email when tickets open (Settings → Emails). Ticked: the long Sign up form.') },
  { cle: 'notif_photo', type: 'image', libelle: L('Get notified : photo du billet', 'Get notified: ticket photo'), aide: L('Vide : la photo de la page. Cadrage : bouton Centrer.', 'Empty: the page photo. Framing: Frame button.') },
  T('notif_choix', 'Get notified : choix proposés', 'Get notified: choices offered', { max: 200, aide: L('Séparés par des virgules (ex. Afrobeats, Boat party). Vide : ceux de Réglages › Textes pour une destination, les chambres pour un séjour, rien pour une soirée. Un tiret (-) : aucun choix.', 'Separated by commas (e.g. Afrobeats, Boat party). Empty: those in Settings › Texts for a destination, the rooms for a trip, none for a party. A dash (-): no choices.') }),
];

/** Le billet est la règle ; l'ancien formulaire coché, ou un autre lien que Sign up, garde le lien. */
export const billetCourt = d => !d.inscription_formulaire && (!d.inscription || d.inscription === '/sign-up');
/** Attribut du bouton qui ouvre le billet, ou '' quand la page garde son lien. */
export const attrBillet = d => (d.slug && billetCourt(d) ? `data-liste="notif:${e(d.slug)}"` : '');
export const aBillet = html => html.includes('data-liste="notif:');
/** Choix facultatifs, séparés par des virgules ; « - » : aucun. */
export const choixDe = texte => [...new Set(String(texte || '').split(/[,;\n]/).map(x => x.trim().slice(0, 40)).filter(x => x && x !== '-'))].slice(0, 6);
export const CSS_BILLET = '\n<link rel="stylesheet" href="/assets/festival/billet.css">';
export const JS_BILLET = '\n<script src="/assets/festival/liste.js" defer></script>';

/** Le billet, dans un <template> : rien n'est chargé ni affiché avant le toucher.
 *  o : nom, dates, photo, choix ; facultatifs : question, un (un seul choix), suite (texte après l'envoi), whatsapp (lien du groupe), haut (hauteur du cadrage de la photo, ex. 20%),
 *  phrase et ok (HTML déjà échappé : invitation, titre après l'envoi), pris (texte du talon). Un choix { texte, ville } inscrit aussi à la liste de cette ville. */
export function billet(o) {
  const v = { city: o.nom }, avant = 'data-lb-avant', apres = 'data-lb-apres hidden';
  return `<template id="ls-billet"><div class="lb"><i class="lb-s"></i><i class="lb-s"></i><button type="button" class="nt-x lb-x" aria-label="${e(tt('commun.fermer'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button><div class="lb-t">
 <div class="lb-g"><div class="lb-ph" style="background-image:url(${e(moyenne(o.photo))})${o.haut ? ';--lb-y:' + o.haut : ''}"></div><div class="lb-i"><h2 id="lb-h" data-brut tabindex="-1"><span ${avant}>${e(o.nom)}</span><span ${apres}>${o.ok || th('liste.billet_ok', v)}</span></h2><p>${e(o.dates)}</p></div></div>
 <div class="lb-d"><div class="lb-c">
  <form class="lb-f" ${avant} novalidate><p class="lb-p">${o.phrase || th('liste.billet_p', v)}</p><label for="lb-e">${th('liste.email')}</label><input id="lb-e" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" maxlength="254" required aria-describedby="lb-err"><p class="ls-err" id="lb-err" role="alert" hidden></p><button type="submit" class="mk-btn mk-btn--org">${th('liste.billet_envoyer')}</button></form>
  <p ${apres} role="status">${o.suite ? e(o.suite) : th('liste.billet_suite')}</p>
  ${o.choix.length ? `<div class="lb-q" role="group"${o.un ? ' data-lb-un' : ''} aria-labelledby="lb-q"><p id="lb-q">${o.question || th('liste.billet_q')} <span>${th('liste.billet_option')}</span></p><div>${o.choix.map(c => (typeof c === 'string' ? { texte: c } : c)).map(c => `<button type="button" data-lb-choix="${e(c.texte)}"${c.ville ? ` data-lb-ville="${e(c.ville)}"` : ''} aria-pressed="false">${e(c.texte)}</button>`).join('')}</div></div>` : ''}
  <div ${apres} class="lb-fin"><button type="button" class="mk-btn mk-btn--org" data-lb-inviter>${th('liste.billet_inviter')}</button>${lienSur(o.whatsapp) ? `<a class="mk-btn mk-btn--line" href="${e(lienSur(o.whatsapp))}" target="_blank" rel="noopener">${th('voyage.whatsapp')}</a>` : ''}
   <details><summary>${th('liste.billet_plus')}</summary><form class="lb-f" data-lb-plus novalidate><label for="lb-n">${th('liste.billet_prenom')}</label><input id="lb-n" name="prenom" autocomplete="given-name" autocapitalize="words" maxlength="80"><label for="lb-w">${th('liste.billet_tel')}</label><input id="lb-w" type="tel" name="tel" autocomplete="tel" inputmode="tel" maxlength="24" placeholder="+33 6 12 34 56 78" aria-describedby="lb-err2"><p class="ls-err" id="lb-err2" role="alert" hidden></p><button type="submit" class="mk-btn mk-btn--line">${th('liste.billet_garder')}</button></form></details><p class="lb-garde" role="status" hidden>${th('liste.billet_garde')}</p></div>
 </div><div class="lb-b"><i class="lb-cb" aria-hidden="true"></i><p ${avant}>${th('liste.billet_spam')}</p><p ${apres} data-lb-pris>${e(o.pris || o.nom)}</p></div></div>
</div></div></template>`;
}
