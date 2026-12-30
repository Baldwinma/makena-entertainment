// Réglages › E-mails : l'e-mail tel qu'il se lit, redessiné à chaque lettre. Un mot entre accolades devient une étiquette
// (« la soirée », « le prénom ») : on voit ce qui sera rempli à l'envoi, sans inventer de client.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';

const MOTS = {
  event: ['la soirée', 'the party'], name: ['le prénom', 'first name'], count: ['le nombre', 'the number'], contact: ['adresse de contact', 'contact address'], trip: ['le séjour', 'the trip'], ref: ['la référence', 'the reference'],
  amount: ['le montant', 'the amount'], date: ['la date', 'the date'], deadline: ['la date limite', 'the deadline'], organizer: ['l’organisateur', 'the organizer'], paid: ['les payés', 'the paid ones'], code: ['le code', 'the code'], percent: ['la remise', 'the discount'],
  n: ['le numéro', 'the number'], retry: ['le prochain essai', 'the next try'], done: ['déjà prises', 'already booked'], left: ['ce qui manque', 'what is left'], free: ['soirées offertes', 'free nights'], nights: ['la soirée offerte', 'the free night'], until: ['la date de fin', 'the end date'],
  time: ['l’heure', 'the time'], venue: ['le lieu', 'the venue'], year: ['l’année', 'the year'], city: ['la page', 'the page'], dates: ['les dates', 'the dates'], room: ['la chambre', 'the room'], release: ['la release', 'the release'],
};
etendre({ ...Object.fromEntries(Object.entries(MOTS).map(([k, v]) => ['mo_' + k, v])), ma_qr: ['QR code du billet', 'Ticket QR code'], ma_photo: ['la photo de la soirée', 'the party photo'], ma_d_date: ['Date', 'Date'], ma_d_heure: ['Time', 'Time'], ma_d_lieu: ['Where', 'Where'], ma_d_plus: ['Plan, tenue et artistes s’ajoutent s’ils sont sur la page de la soirée.', 'Map, dress code and line-up are added when they are on the party page.'], ma_vide: ['Sans texte', 'No text'],
  'choix.auto': ['Selon la page', 'Follow the page'], 'choix.nuit': ['Nuit', 'Night'], 'choix.soleil': ['Soleil', 'Sunshine'], 'choix.ocean': ['Océan', 'Ocean'], 'choix.rouge': ['Rouge', 'Red'], 'choix.or': ['Or', 'Gold'], 'choix.blanc': ['Tout blanc', 'All white'], 'choix.noir': ['Tout noir', 'All black'], 'choix.makena': ['Makena', 'Makena'] });
export const nomMot = k => (k in MOTS ? t('mo_' + k) : k);

/** Texte de l'e-mail → nœuds : étiquettes, gras, sauts de ligne. */
function lire(texte) {
  return String(texte || '').split(/(\{\w+\}|\*\*[^*]+\*\*|\n)/).filter(Boolean).map(x => {
    if (x === '\n') return el('br');
    if (/^\{\w+\}$/.test(x)) return el('span', { class: 'ma-mot', texte: nomMot(x.slice(1, -1)) });
    if (x.startsWith('**')) return el('strong', {}, ...lire(x.slice(2, -2)));
    return document.createTextNode(x);
  });
}
const BOUTONS = new Set(['bouton', 'second_bouton', 'whatsapp_bouton']), SANS = new Set(['photo', 'conseils_voir', 'theme', 'actif', 'heure', 'heures', 'jours', 'jours2', 'lien', 'second_lien', 'whatsapp', 'seuil_avis', 'mots_interdits', 'code_titre']);
const NS = 'http://www.w3.org/2000/svg';
function qr() {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 21 21'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', t('ma_qr')); s.setAttribute('class', 'ma-qr');
  const p = document.createElementNS(NS, 'path');
  /* trois repères et un semis régulier : un dessin de QR code, pas un vrai billet */
  let d = ''; const plein = (x, y, w = 1, h = 1) => { d += `M${x} ${y}h${w}v${h}h-${w}z`; };
  for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) { plein(x, y, 7, 1); plein(x, y + 6, 7, 1); plein(x, y + 1, 1, 5); plein(x + 6, y + 1, 1, 5); plein(x + 2, y + 2, 3, 3); }
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) if (!((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) && (x * 7 + y * 11 + x * y) % 5 < 2) plein(x, y);
  p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); s.append(p); return s;
}

/* e-mails qui montrent la soirée : sa photo (un exemple ici) et ses détails, remplis à l'envoi depuis sa page */
const DETAILS = new Set(['soiree_veille', 'soiree_jour', 'groupe_orga', 'groupe_invite', 'groupe_rappel', 'groupe_fin']);
const photo = () => el('figure', { class: 'ma-photo', 'data-ma-photo': true }, el('img', { src: '/images/accueil/boat.webp', alt: '', width: 600, height: 300, loading: 'lazy' }), el('figcaption', { class: 'ma-mot', texte: t('ma_photo') }));
const details = () => el('dl', { class: 'ma-details', 'data-ma-details': true }, ...[['ma_d_date', 'date'], ['ma_d_heure', 'time'], ['ma_d_lieu', 'venue']].map(([k, m]) => el('div', {}, el('dt', { texte: t(k) }), el('dd', {}, el('span', { class: 'ma-mot', texte: nomMot(m) })))), el('p', { texte: t('ma_d_plus') }));

/** Aperçu d'un e-mail. champs : schéma du groupe. viser(cle) : toucher un morceau place le curseur dans son champ. */
export function apercuMail({ cle, champs, valeurs, viser }) {
  const carte = el('div', { class: 'ma', 'data-rg-apercu': cle, 'data-ma': true });
  carte.addEventListener('click', e => { const m = e.target.closest('[data-ma-champ]'); if (m) viser(m.dataset.maChamp); });
  let vise = null;
  const morceau = (c, tag, attrs, ...x) => el(tag, { ...attrs, 'data-ma-champ': c }, ...x);
  function maj(v) {
    const g = v || {}, dedans = [], tous = champs.find(c => c.cle === 'theme')?.couleurs, th = tous && (tous[g.theme] || tous.nuit);
    /* e-mail à thème : ses vraies couleurs */
    carte.classList.toggle('ma--theme', !!th);
    if (th) for (const [k, x] of Object.entries({ papier: th.papier, encre: th.encre, b1: th.bande[0], b2: th.bande[1], sb: th.surBande, accent: th.accent, sa: th.surAccent })) carte.style.setProperty('--m-' + k, x);
    for (const c of champs) {
      const x = g[c.cle];
      if (/^conseils/.test(c.cle) && !g.conseils_voir) continue;
      if (SANS.has(c.cle) || x == null || x === '' || (Array.isArray(x) && !x.length)) continue;
      if (c.cle === 'sujet') dedans.push(morceau('sujet', 'p', { class: 'ma-sujet' }, ...lire(x)), el('div', { class: 'ma-bandeau' }, el('img', { src: '/images/logo-mail.png', width: 60, height: 59, alt: '' })));
      else if (c.cle === 'titre') dedans.push(morceau('titre', 'p', { class: 'ma-titre' }, ...lire(x)), ...(g.photo ? [photo()] : []));
      else if (BOUTONS.has(c.cle)) dedans.push(morceau(c.cle, 'p', {}, el('span', { class: c.cle === 'bouton' ? 'ma-bouton' : 'ma-bouton ma-bouton--second' }, ...lire(x))));
      else if (c.type === 'liste') dedans.push(morceau(c.cle, 'ul', { class: 'ma-liste' }, ...x.map(i => el('li', {}, ...c.champs.map(s => i?.[s.cle]).filter(Boolean).map((z, n) => el(n === 1 && c.cle === 'programme' || n === 0 && c.cle === 'prix' ? 'b' : 'span', { texte: z }))))));
      else if (c.cle === 'inclus' || c.cle === 'conseils') dedans.push(morceau(c.cle, 'ul', { class: 'ma-inclus' }, ...x.split('\n').filter(Boolean).map(i => el('li', {}, ...lire(i)))));
      else dedans.push(morceau(c.cle, 'p', { class: c.cle === 'intro' ? 'ma-texte' : /_titre$/.test(c.cle) ? 'ma-sous-titre' : 'ma-petit' }, ...lire(x)));
      if (c.cle === 'intro' && DETAILS.has(cle)) dedans.push(details());
      if (c.cle === 'intro' && ['billet', 'pass'].includes(cle)) dedans.push(qr());
      if (c.cle === 'intro' && g.code_titre) dedans.push(morceau('code_titre', 'p', { class: 'ma-code' }, el('small', {}, ...lire(g.code_titre)), el('span', { class: 'ma-mot', texte: nomMot('code') })));
    }
    remplir(carte, ...dedans); eclairer(vise);
  }
  function eclairer(c) { vise = c; for (const m of carte.querySelectorAll('[data-ma-champ]')) m.classList.toggle('ma-vise', m.dataset.maChamp === c); }
  maj(valeurs);
  return { element: carte, maj, eclairer };
}
