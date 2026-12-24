// Modèle « formulaire » : une page qui fait agir (liste d'invités, candidature ambassadeur).
// Les champs et l'adresse d'envoi dépendent du type et restent ceux des anciennes pages ; tous les textes se changent dans l'admin.
import { echappe as e, lienSur, imageSure, videoMuette } from '../echappe.mjs';
import { moyenne } from '../reduite.mjs';
import { tt, th, compte } from '../textes.mjs';
import { discussion } from './questions.mjs';
import { periode, instant } from '../format.mjs';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const LIEN = (cle, fr, en, o = {}) => ({ cle, type: 'lien', libelle: L(fr, en), ...o });
const IMG = (cle, fr, en, o = {}) => ({ cle, type: 'image', libelle: L(fr, en), ...o });

/** Champ « prochain événement » (aussi repris par les pages simples, dont la page introuvable). */
export const CHAMP_CIBLE = { cle: 'cible', type: 'groupe', libelle: L('Prochain événement (compte à rebours)', 'Next event (countdown)'), champs: [
    { cle: 'destination', type: 'ref', source: 'pages_festival', libelle: L('Destination (remplit la carte)', 'Destination (fills the card)'), aide: L('Nom, dates, texte, photo et lien viennent de la page destination. Les champs ci-dessous ne servent que sans destination.', 'Name, dates, text, photo and link come from the destination page. The fields below are only used without a destination.') },
    T('titre', 'Nom', 'Name', { max: 60 }), { cle: 'debut', type: 'date', libelle: L('Premier jour', 'First day') },
    { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day') }, T('lieu', 'Lieu', 'Place', { max: 60 }), TL('texte', 'Petite description', 'Short description', { max: 200 }),
    IMG('photo', 'Photo', 'Photo'), T('photo_alt', 'Description de la photo', 'Photo description', { max: 140 }), LIEN('lien', 'Page', 'Page'), T('bouton', 'Bouton', 'Button', { max: 40 })] };

export const schema = [
  { cle: 'type', type: 'choix', requis: true, valeurs: ['inscription', 'ambassadeur', 'contact'], libelle: L('Formulaire', 'Form'), aide: L('Inscription : liste d’invités. Ambassadeur : candidature. Contact : message envoyé à l’adresse réglée dans Réglages → E-mails (jamais affichée).', 'Sign-up: guest list. Ambassador: application. Contact: message sent to the address set in Settings → Emails (never shown).') },
  T('slug', 'Code statistiques', 'Analytics code', { max: 40 }),
  T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the title', { max: 60 }),
  T('titre', 'Grand titre', 'Main title', { requis: true, max: 80 }),
  TL('intro', 'Introduction', 'Intro', { max: 500 }),
  T('ancre', 'Bouton vers le formulaire', 'Button to the form', { max: 40 }),
  { cle: 'points', type: 'liste', libelle: L('Avantages', 'Perks'), champs: [T('texte', 'Avantage', 'Perk', { requis: true, max: 140 })] },
  { cle: 'photos', type: 'liste', libelle: L('Photos qui défilent pour se projeter (3 minimum, 6 à 12 conseillées)', 'Rotating photos to picture yourself there (3 minimum, 6 to 12 advised)'), aide: L('Reprenez des photos déjà chargées sur le site (soirées passées) : aucun poids en plus.', 'Reuse photos already on the site (past parties): no extra weight.'), champs: [
    IMG('photo', 'Photo', 'Photo', { requis: true }), T('alt', 'Description de la photo', 'Photo description', { requis: true, max: 140 }), { cle: 'video', type: 'video', libelle: L('Vidéo courte et muette (facultative, remplace la photo ; MP4 ou WebM, 4 Mo max)', 'Short muted video (optional, replaces the photo; MP4 or WebM, 4 MB max)') }] },
  T('niveaux_titre', 'Titre des niveaux', 'Tiers title', { max: 80 }),
  TL('niveaux_texte', 'Texte des niveaux', 'Tiers text', { max: 400 }),
  { cle: 'niveaux', type: 'liste', libelle: L('Niveaux', 'Tiers'), champs: [
    T('badge', 'Badge', 'Badge', { max: 30 }), T('nom', 'Nom', 'Name', { requis: true, max: 40 }), T('sous_titre', 'Sous-titre', 'Subtitle', { max: 80 }),
    TL('avantages', 'Avantages (un par ligne)', 'Perks (one per line)', { requis: true, max: 1200 }), { cle: 'vedette', type: 'booleen', libelle: L('Mis en avant', 'Highlighted') }] },
  T('etapes_titre', 'Titre des étapes', 'Steps title', { max: 80 }),
  { cle: 'etapes', type: 'liste', libelle: L('Étapes', 'Steps'), champs: [T('titre', 'Titre', 'Title', { requis: true, max: 40 }), TL('texte', 'Texte', 'Text', { requis: true, max: 400 })] },
  CHAMP_CIBLE,
  { cle: 'form', type: 'groupe', requis: true, libelle: L('Formulaire', 'Form'), champs: [
    T('titre', 'Titre', 'Title', { requis: true, max: 80 }), TL('texte', 'Texte', 'Text', { max: 300 }), T('bouton', 'Bouton', 'Button', { requis: true, max: 40 }),
    TL('note', 'Petite note', 'Small note', { max: 300 }), T('succes_titre', 'Titre après envoi', 'Title after sending', { requis: true, max: 80 }),
    TL('succes_texte', 'Texte après envoi', 'Text after sending', { max: 400 })] },
  { cle: 'faq', type: 'liste', libelle: L('Questions', 'Questions'), champs: [T('q', 'Question', 'Question', { requis: true }), TL('r', 'Réponse', 'Answer', { requis: true })] },
];

const href = l => e(lienSur(l) || '#');
const INDICATIFS = () => [['+33', '🇫🇷 +33'], ['+351', '🇵🇹 +351'], ['+1', '🇺🇸 +1'], ['+44', '🇬🇧 +44'], ['+49', '🇩🇪 +49'], ['+34', '🇪🇸 +34'], ['+39', '🇮🇹 +39'], ['+32', '🇧🇪 +32'], ['+41', '🇨🇭 +41'], ['+31', '🇳🇱 +31'], ['other', '🌍 ' + tt('formulaires.indicatif_autre')]];
const CONNU = () => [['', tt('formulaires.choisir')], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['friend', tt('formulaires.connu_ami')], ['attended', tt('formulaires.connu_venu')], ['flyer', tt('formulaires.connu_flyer')], ['other', tt('formulaires.connu_autre')]];

const err = n => `<p class="vo-err" id="${n}-err" aria-live="polite"></p>`;
const champ = (n, lib, type, o = '') => `<div class="vo-ch"><label for="${n}">${lib}</label><input id="${n}" name="${n}" type="${type}" ${o} aria-describedby="${n}-err">${err(n)}</div>`;
const choix = (n, lib, opts) => `<div class="vo-ch"><label for="${n}">${lib}</label><select id="${n}" name="${n}" aria-describedby="${n}-err">${opts.map(([v, t]) => `<option value="${v}">${e(t)}</option>`).join('')}</select>${err(n)}</div>`;

/* Candidature ambassadeur : un e-mail en cours d'écriture, les champs sont les blancs de la lettre. */
const blanc = (n, nom, exemple, o = '') => `<input id="${n}" name="${n}" type="text" aria-label="${e(nom)}" placeholder="${e(exemple)}" aria-describedby="${n}-err" ${o}>`;
function message(f) {
  const blancs = {
    first: blanc('firstName', tt('formulaires.prenom'), tt('formulaires.prenom'), 'autocomplete="given-name" autocapitalize="words" required'),
    last: blanc('lastName', tt('formulaires.nom'), tt('formulaires.nom'), 'autocomplete="family-name" autocapitalize="words" required'),
    city: blanc('city', tt('formulaires.ville'), tt('formulaires.ville'), 'autocomplete="address-level2" required'),
    handle: blanc('instagram', tt('formulaires.instagram'), tt('formulaires.instagram_exemple'), 'autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"'),
  };
  let corps = e(tt('formulaires.ml_corps'));
  for (const [k, champ] of Object.entries(blancs)) corps = corps.includes(`{${k}}`) ? corps.replace(`{${k}}`, champ) : `${corps} ${champ}`;
  return `<div class="fo-ml">
  <div class="fo-ml-h"><b>${th('formulaires.ml_nouveau')}</b><span aria-hidden="true"><i></i><i></i><i></i></span></div>
  <div class="fo-ml-l"><span class="mk-mono">${th('formulaires.ml_a')}</span><span class="fo-ml-p"><i aria-hidden="true">M</i>${th('formulaires.ml_equipe')}</span></div>
  <div class="fo-ml-l"><label class="mk-mono" for="email">${th('formulaires.ml_de')}</label><input id="email" name="email" type="email" autocomplete="email" inputmode="email" spellcheck="false" required placeholder="${e(tt('commun.email_exemple'))}" aria-describedby="email-err"></div>
  <div class="fo-ml-l"><span class="mk-mono">${th('formulaires.ml_objet')}</span><b>${th('formulaires.ml_sujet')}</b></div>
  <div class="fo-ml-c"><p>${corps}</p>
   <textarea id="why" name="why" rows="3" required aria-label="${e(tt('formulaires.pourquoi'))}" placeholder="${e(tt('formulaires.ml_mots'))}" aria-describedby="why-hint why-err"></textarea>
   <p class="fo-aide" id="why-hint">${th('formulaires.pourquoi_aide')}</p>
   <p class="fo-ml-ps"><label for="howHeard">${th('formulaires.ml_ps')}</label> <select id="howHeard" name="howHeard" aria-describedby="howHeard-err">${CONNU().map(([v, t]) => `<option value="${v}">${e(t)}</option>`).join('')}</select></p>
   ${['firstName', 'lastName', 'city', 'instagram', 'email', 'why', 'howHeard'].map(err).join('')}
  </div>
  <div class="fo-ml-f"><span class="mk-mono">${th('formulaires.ml_delai')}</span><button class="mk-btn mk-btn--org vo-envoi" type="submit">${e(f.bouton)}</button></div>
 </div>`;
}

/* Conversation (contact) : chaque question est une bulle du site, la réponse devient une bulle à droite qu'on peut retoucher. */
const HAUT = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const saisie = champ => `<div class="fo-cv-c">${champ}<button type="button" class="fo-cv-ok" aria-label="${e(tt('formulaires.cv_suivant'))}">${HAUT}</button></div>`;
const etape = (n, question, corps) => `<div class="fo-cv-e" data-etape="${n}"><p class="fo-cv-q"><label for="${n}">${question}</label></p><button type="button" class="fo-cv-a" hidden></button><div class="fo-cv-r vo-ch">${corps}</div></div>`;

const CHAMPS = {
  inscription: () => `<div class="vo-2">${champ('firstName', th('formulaires.prenom'), 'text', 'autocomplete="given-name" autocapitalize="words" required')}${champ('lastName', th('formulaires.nom'), 'text', 'autocomplete="family-name" autocapitalize="words" required')}</div>
  ${champ('email', th('formulaires.email'), 'email', 'autocomplete="email" inputmode="email" spellcheck="false" required')}
  <div class="vo-ch"><label for="phone">${th('formulaires.telephone')}</label><div class="fo-tel"><select id="countryCode" name="countryCode" aria-label="${e(tt('formulaires.indicatif'))}">${INDICATIFS().map(([v, t]) => `<option value="${v}">${e(t)}</option>`).join('')}</select><input id="customCountryCode" name="customCountryCode" type="text" inputmode="tel" placeholder="+212" aria-label="${e(tt('formulaires.indicatif_saisie'))}" aria-describedby="customCountryCode-err" hidden><input id="phone" name="phone" type="tel" autocomplete="tel-national" inputmode="tel" required aria-describedby="phone-err"></div>${err('customCountryCode')}${err('phone')}</div>`,
  ambassadeur: f => message(f),
  contact: () => `<div class="fo-cv" data-conversation>
  <div class="fo-cv-bar" role="progressbar" aria-label="${e(tt('formulaires.cv_avance'))}" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0"><i></i></div>
  ${etape('name', th('formulaires.cv_nom'), saisie(`<input id="name" name="name" type="text" autocomplete="name" maxlength="80" required enterkeyhint="next" placeholder="${e(tt('formulaires.nom_complet'))}" aria-describedby="name-err">`) + err('name'))}
  ${etape('email', e(tt('formulaires.cv_email')).replace('{name}', '<span data-cv-nom></span>'), saisie(`<input id="email" name="email" type="email" autocomplete="email" inputmode="email" spellcheck="false" maxlength="160" required enterkeyhint="next" placeholder="${e(tt('commun.email_exemple'))}" aria-describedby="email-err">`) + err('email'))}
  ${etape('topic', th('formulaires.cv_sujet'), saisie(`<select id="topic" name="topic" aria-describedby="topic-err">${SUJETS().map(([v, t]) => `<option value="${v}">${e(t)}</option>`).join('')}</select>`) + `<div class="fo-cv-ch" hidden>${SUJETS().map(([v, t]) => `<button type="button" data-v="${v}">${e(t)}</button>`).join('')}</div>` + err('topic'))}
  ${etape('message', th('formulaires.cv_message'), `<textarea id="message" name="message" rows="4" maxlength="3000" required aria-describedby="message-hint message-err"></textarea><p class="fo-aide" id="message-hint">${th('formulaires.message_aide')}</p>${err('message')}`)}
  </div>
  <div class="fo-pot" aria-hidden="true"><label for="website">Website</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>`,
};
const SUJETS = () => [['tickets', tt('formulaires.sujet_billets')], ['trips', tt('formulaires.sujet_voyages')], ['refunds', tt('formulaires.sujet_remboursement')], ['partnership', tt('formulaires.sujet_partenariat')], ['other', tt('formulaires.sujet_autre')]];

const COCHE = '<svg class="fo-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 12.5l4 4L18 8.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Mur de photos : trois cartes inclinées qui flottent ; chacune fait défiler à son tour ses photos (soirées passées déjà sur le site).
const MUR_MAX = 12;
function mur(d) {
  const ph = (d.photos || []).map(x => ({ src: imageSure(x.photo), alt: x.alt, video: x.video })).filter(x => x.src).slice(0, MUR_MAX);
  if (ph.length < 3) return '';
  if (d.type === 'ambassadeur') return `<div class="fo-mur fo-mur--bande"><div class="fo-bande-p">${ph.map(x => `<figure>${videoMuette(x.video, x.src, x.alt, 'mk-vd is-on') || `<img src="${e(x.src)}" alt="${e(x.alt)}" width="300" height="375" decoding="async">`}</figure>`).join('')}</div></div>`;
  const cartes = [0, 1, 2].map(c => ph.filter((_, i) => i % 3 === c));
  return `<div class="fo-mur">${cartes.map((l, c) => `<figure class="fo-ph">${l.map((x, i) => (videoMuette(x.video, x.src, x.alt, i ? 'mk-vd' : 'mk-vd is-on') || `<img${i ? '' : ' class="is-on"'} src="${e(x.src)}" alt="${e(x.alt)}" width="640" height="320" decoding="async"${c || i ? ' loading="lazy"' : ''}>`)).join('')}</figure>`).join('')}</div>`;
}

const CAL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const PIN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const FLECHE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* Carte du prochain événement, en tête de page : photo, nom, dates, lieu, description, compte à rebours, bouton. */
export function cible(d) {
  const c = d.cible;
  if (!c || !c.debut || !c.titre) return '';
  const photo = imageSure(c.photo);
  return `<aside class="fo-ev" aria-label="${e(tt('formulaires.prochain_evenement'))}">
  <div class="fo-ev-ph"${photo ? ` style="background-image:url(${e(moyenne(photo))})" role="img" aria-label="${e(c.photo_alt || c.titre)}"` : ''}><span class="fs-chip">${th('formulaires.prochain_evenement')}</span></div>
  <div class="fo-ev-b"><p class="fo-ev-n">${e(c.titre)}</p>
  <p class="fo-ev-m"><span class="fo-ev-d">${CAL}${e(periode(c.debut, c.fin))}</span>${c.lieu ? `<span class="fo-ev-l">${PIN}${e(c.lieu)}</span>` : ''}</p>
  ${c.texte ? `<p class="fo-ev-t">${e(c.texte)}</p>` : ''}
  <div class="fs-cd" data-cible="${e(instant(c.debut, null, c.titre, c.lien))}" aria-hidden="true" hidden>${compte('', true)}</div>
  ${c.lien && c.bouton ? `<a class="fo-ev-bt" href="${href(c.lien)}">${e(c.bouton)}${FLECHE}</a>` : ''}</div></aside>`;
}

function formulaire(d) {
  const f = d.form;
  return `<div class="vo-carte fo-carte" id="apply"><h2 data-brut class="fo-h2">${e(f.titre)}</h2>${f.texte ? `<p class="fo-t">${e(f.texte)}</p>` : ''}
 ${d.type === 'inscription' ? `<div class="fo-mc" aria-hidden="true"><span class="fo-mc-h"><span>${th('formulaires.carte_titre')}</span><span>Makena</span></span><span class="fo-mc-b"><b class="fo-mc-n is-vide" data-vide="${e(tt('formulaires.carte_nom'))}">${th('formulaires.carte_nom')}</b><small>${th('formulaires.carte_ligne')}</small></span></div>` : ''}
 <form data-formulaire="${e(d.type)}" data-s="${e(d.slug || d.type)}" novalidate>
  ${CHAMPS[d.type](f)}
  ${d.type === 'ambassadeur' ? '' : `<button class="mk-btn mk-btn--org vo-envoi" type="submit">${e(f.bouton)}</button>`}
  <p class="vo-err" data-formulaire-err aria-live="polite"></p>
  ${f.note ? `<p class="vo-note">${e(f.note)}</p>` : ''}
 </form>
 <div class="vo-ok-box" data-formulaire-ok hidden tabindex="-1"><h3>${e(f.succes_titre)}</h3>${f.succes_texte ? `<p>${e(f.succes_texte)}</p>` : ''}<a class="mk-btn mk-btn--line" href="/#events">${th('formulaires.voir_evenements')}</a></div>
</div>`;
}

const niveaux = d => (d.niveaux.length ? `<section class="fo-s" id="tiers">${d.niveaux_titre ? `<h2 class="fs-h2 fs-rv">${e(d.niveaux_titre)}</h2>` : ''}${d.niveaux_texte ? `<p class="vo-intro">${e(d.niveaux_texte)}</p>` : ''}
 <ul class="fo-nv">${d.niveaux.map(n => `<li class="fo-n${n.vedette ? ' is-top' : ''}">${n.badge ? `<span class="mk-mono">${e(n.badge)}</span>` : ''}<b>${e(n.nom)}</b>${n.sous_titre ? `<span class="fo-st">${e(n.sous_titre)}</span>` : ''}<ul>${String(n.avantages).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${e(x)}</li>`).join('')}</ul></li>`).join('')}</ul></section>` : '');

/* Étapes en chemin : cartes en quinconce reliées par un pointillé, une icône inclinée par étape. */
const ic = t => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${t}</svg>`;
const ICONES = [ic('<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>'), ic('<path d="M3.5 9V7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z"/><path d="M10 9.5l4 5M14 9.5l-4 5"/>'), ic('<path d="M4 20h16M7 20v-6M12 20V9M17 20V4"/>')];
const etapes = d => (d.etapes.length ? `<section class="fo-s" id="how-it-works">${d.etapes_titre ? `<h2 class="fs-h2 fs-rv">${e(d.etapes_titre)}</h2>` : ''}<ol class="fo-et fo-ch">${d.etapes.map((s, i) => `<li><span class="fo-ch-i">${ICONES[i % ICONES.length]}</span><div><b>${e(s.titre)}</b><p>${e(s.texte)}</p></div></li>`).join('')}</ol></section>` : '');

const faq = d => (d.faq.length ? `<section class="fs-fq gd-s" id="faq"><div class="mk-wrap"><h2 class="fs-h2 fs-rv">${th('partage.reponses')}</h2>${discussion(d.faq, '', 'fs-rv')}</div></section>` : '');

export function rendre(d, ctx) {
  const haut = `${d.etiquette ? `<p class="mk-mono fs-k">${e(d.etiquette)}</p>` : ''}<h1 class="gd-h1 fo-h1">${e(d.titre)}</h1>${d.intro ? `<p class="vo-intro">${e(d.intro)}</p>` : ''}`
    + cible(d) + mur(d)
    + (d.points.length ? `<ul class="fo-pts">${d.points.map(p => `<li><span class="fo-ic-b">${COCHE}</span><span>${e(p.texte)}</span></li>`).join('')}</ul>` : '')
    + (d.ancre ? `<p class="fo-anc"><a class="mk-btn mk-btn--org" href="#apply">${e(d.ancre)}</a></p>` : '');
  const ld = d.faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: d.faq.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.r } })) } : null;
  return {
    titre: `${d.titre} | ${ctx.marque.nom}`,
    description: (d.intro || d.titre).slice(0, 300),
    ld,
    tete: '<link rel="stylesheet" href="/assets/festival/festival.css"><link rel="stylesheet" href="/assets/site/voyage.css"><link rel="stylesheet" href="/assets/site/guide.css"><link rel="stylesheet" href="/assets/site/formulaire.css"><script src="/assets/festival/festival.js" defer></script><script src="/assets/site/formulaire.js" defer></script>',
    classe: `fs vo gd fo fo--${d.type}`,
    corps: `<section class="fo-top"><div class="mk-wrap fo-g">
 <div class="fo-main">${haut}${niveaux(d)}${etapes(d)}</div>
 <div class="fo-side">${formulaire(d)}</div>
</div></section>
${faq(d)}`,
  };
}
