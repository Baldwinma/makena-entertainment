// Réglages › E-mails : tous les e-mails envoyés aux clients, rangés par moment. Une ligne ouvre l'e-mail : aperçu vivant, textes, mots à glisser.
import { t, lib, etendre } from './i18n.js';
import { el } from './dom.js';
import { section } from './ventes-pieces.js';
import { ligne } from './lignes-ecran.js';
import { panneauChamps } from './reglages-panneau.js';
import { apercuMail, nomMot } from './reglages-mail-apercu.js';
import { champEssai } from './essai.js';

const GROUPES = [
  ['billets', ['billet', 'pass', 'retrouver', 'panier', 'attente', 'ouverture', 'ouverture_rappel']],
  ['soiree', ['soiree_veille', 'soiree_jour', 'soiree_lendemain']],
  ['fois', ['fp_confirmation', 'fp_rappel', 'fp_recu', 'fp_echec', 'fp_annulation']],
  ['groupe', ['groupe_orga', 'groupe_invite', 'groupe_rappel', 'groupe_fin', 'groupe_retire', 'groupe_annule']],
  ['sejours', ['ouverture_sejour', 'acompte', 'colocation', 'relance', 'solde', 'annonce']],
  ['auto', ['auto_release', 'auto_derniere', 'auto_solde', 'auto_pause']],
  ['invitations', ['ambassadeur', 'invitation_cadeau', 'invitation_progres']],
];
const AILLEURS = { soiree_lendemain: ['seuil_avis', 'mots_interdits'] }; /* écrits dans Règles › Avis */
const PAS_ICI = new Set(['candidature', 'messages', 'surveillance']); /* adresses et alertes : Règles › Qui reçoit quoi */

etendre({
  rm_g_billets: ['Billets', 'Tickets'], rm_g_soiree: ['Autour de la soirée', 'Around the party'], rm_g_fois: ['Paiement en plusieurs fois', 'Pay in installments'],
  rm_g_groupe: ['Paiement à plusieurs', 'Group payment'], rm_g_sejours: ['Séjours', 'Trips'], rm_g_invitations: ['Ambassadeurs et invitations', 'Ambassadors and invites'], rm_g_autres: ['Autres', 'Other'],
  rm_billet: ['Billet d’une soirée', 'Ticket for one party'], rm_pass: ['Pass de plusieurs soirées', 'Pass for several parties'], rm_ouverture_sejour: ['Get notified : séjour ouvert', 'Get notified: trip open'], rm_ouverture: ['Get notified : ventes ouvertes', 'Get notified: tickets on sale'], rm_ouverture_rappel: ['Get notified : le rappel', 'Get notified: the reminder'], rm_retrouver: ['Retrouver ses billets', 'Find my tickets'], rm_panier: ['Panier abandonné', 'Abandoned cart'], rm_attente: ['Une place est revenue', 'A spot is back'],
  rm_soiree_veille: ['La veille', 'The day before'], rm_soiree_jour: ['Le jour même', 'On the day'], rm_soiree_lendemain: ['Le lendemain, demande d’avis', 'The day after, review request'],
  rm_fp_confirmation: ['Dates des paiements', 'Payment dates'], rm_fp_rappel: ['Rappel 3 jours avant', 'Reminder 3 days before'], rm_fp_recu: ['Paiement reçu', 'Payment received'], rm_fp_echec: ['Carte refusée', 'Card declined'], rm_fp_annulation: ['Billets annulés', 'Tickets cancelled'],
  rm_groupe_orga: ['À l’organisateur', 'To the organizer'], rm_groupe_invite: ['Invitation d’un ami', 'Friend invite'], rm_groupe_rappel: ['Rappel 24 h avant', 'Reminder 24 h before'], rm_groupe_fin: ['Bilan à l’organisateur', 'Final list to the organizer'], rm_groupe_retire: ['Ami retiré du groupe', 'Friend removed from the group'], rm_groupe_annule: ['Groupe annulé', 'Group cancelled'],
  rm_acompte: ['Acompte payé', 'Deposit paid'], rm_colocation: ['Acompte avec colocation', 'Deposit with roommate matching'], rm_relance: ['Réservation pas terminée', 'Unfinished booking'], rm_solde: ['Solde payé', 'Balance paid'], rm_annonce: ['Annonce : réservations ouvertes', 'Announcement: bookings are open'],
  rm_ambassadeur: ['Bienvenue ambassadeur', 'Ambassador welcome'], rm_invitation_cadeau: ['Soirée offerte gagnée', 'Free night earned'], rm_invitation_progres: ['Un ami a réservé', 'A friend booked'],
  rm_g_auto: ['Envois automatiques', 'Automatic emails'], rm_auto_release: ['Nouvelle release', 'New release'], rm_auto_derniere: ['Dernière chance', 'Last call'], rm_auto_solde: ['Séjour : solde à payer', 'Trip: balance due'], rm_auto_pause: ['Jours entre deux annonces', 'Days between two announcements'],
  rm_pied: ['Dernière ligne des e-mails de séjour', 'Last line of the trip emails'],
  rm_coupe: ['Coupé', 'Off'], rm_sous: ['L’e-mail se dessine pendant que vous écrivez', 'The email is drawn as you type'],
  rm_mots: ['Mots remplis à l’envoi : touchez pour en glisser un dans le texte.', 'Words filled in when sending: tap to drop one in the text.'], rm_glisser: ['Glisser « {n} » dans le texte', 'Drop “{n}” in the text'],
  rm_gras: ['Entre deux étoiles doubles, **un mot** passe en gras.', 'Between double stars, **a word** is bold.'],
  rm_essai: ['Recevoir un essai', 'Get a test'], rm_essai_ko: ['Enregistrez d’abord : l’essai part avec le texte enregistré.', 'Save first: the test uses the saved text.'],
});

const nom = (R, cle) => (t('rm_' + cle) !== 'rm_' + cle ? t('rm_' + cle) : lib(R.magasin.doc('emails').schema.find(c => c.cle === cle)?.libelle));

function ouvrirMail(R, cle, erreursAvant) {
  const { magasin } = R, groupe = magasin.doc('emails').schema.find(c => c.cle === cle);
  if (groupe.type !== 'groupe') return panneauChamps(R, { nom: 'emails', titre: nom(R, cle), cle: 'mail-' + cle, schema: [groupe] });
  const ailleurs = AILLEURS[cle] || [], champs = groupe.champs.filter(c => !ailleurs.includes(c.cle));
  const mots = [...new Set([...lib(groupe.aide).matchAll(/\{(\w+)\}/g)].map(m => m[1]))];
  let dernier = null; /* dernier champ de texte touché : c'est là que se glisse un mot */
  const champDe = (f, c) => f.element.querySelector(`[data-chemin="${cle}.${c}"]`) || f.element.querySelector(`[data-liste="${cle}.${c}"] [data-chemin]`);
  let vue;
  const haut = f => {
    vue = apercuMail({ cle, champs, valeurs: magasin.valeur('emails', cle), viser: c => { const x = champDe(f, c); x?.focus(); x?.scrollIntoView({ block: 'center' }); } });
    f.element.addEventListener('focusin', e => {
      if (!e.target.matches('input[type=text],textarea')) return;
      dernier = e.target; vue.eclairer(dernier.dataset.chemin?.slice(cle.length + 1).split(/[.[]/)[0]);
    });
    const glisser = m => {
      const x = dernier?.isConnected ? dernier : champDe(f, 'intro') || champDe(f, 'sujet');
      const [a, b] = [x.selectionStart ?? x.value.length, x.selectionEnd ?? x.value.length];
      x.focus(); x.setRangeText(`{${m}}`, a, b, 'end'); x.dispatchEvent(new Event('input', { bubbles: true }));
    };
    return [vue.element, el('div', { class: 'rg-mots', role: 'group', 'aria-label': t('rm_mots') }, el('p', { class: 'vz-s', texte: t('rm_mots') }),
      el('div', {}, ...mots.map(m => el('button', { type: 'button', 'data-rg-mot': m, 'aria-label': t('rm_glisser', { n: nomMot(m) }), onpointerdown: e => e.preventDefault(), onclick: () => glisser(m), texte: nomMot(m) }))),
      el('p', { class: 'vz-s', texte: t('rm_gras') }))];
  };
  /* essai : le serveur ne sait envoyer un essai seul que pour l'annonce des réservations */
  const bas = () => {
    if (cle !== 'annonce' || !R.ctx.fonction) return null;
    const erreur = el('p', { class: 'mka-err', id: 'rg-essai-err', role: 'alert' }), resultat = el('div', { role: 'status' });
    const e = champEssai({ prefixe: 'rg', erreur, resultat, annoncer: R.annoncer, avant: () => { if (!magasin.sale('emails')) return true; erreur.textContent = t('rm_essai_ko'); return false; }, envoyer: a => R.ctx.fonction('admin-trip-blast', { methode: 'POST', corps: { test: a } }) });
    e.bouton.classList.add('vz-bt');
    return el('div', { class: 'rg-essai' }, el('h3', { texte: t('rm_essai') }), e.champ, erreur, e.bouton, resultat);
  };
  const p = panneauChamps(R, { nom: 'emails', titre: nom(R, cle), sous: t('rm_sous'), cle: 'mail-' + cle,
    schema: [{ ...groupe, aide: null, replie: false, requis: ailleurs.length > 0, champs }], haut, bas, suivi: v => vue.maj(v[cle]) });
  if (erreursAvant) p.erreurs(erreursAvant);
}

export async function ongletEmails(R) {
  const { magasin } = R, { schema } = await magasin.lire('emails');
  const connus = new Set(GROUPES.flatMap(([, l]) => l)), presents = new Set(schema.map(c => c.cle));
  const autres = schema.filter(c => c.type === 'groupe' && !connus.has(c.cle) && !PAS_ICI.has(c.cle)).map(c => c.cle);
  const lignes = new Map();
  const faire = cle => { const l = ligne({ nom: nom(R, cle), faire: () => ouvrirMail(R, cle), attrs: { 'data-rg-mail': cle } }); lignes.set(cle, l); return l; };
  const blocs = [...GROUPES, ['autres', autres]].map(([g, l]) => [g, l.filter(c => presents.has(c))]).filter(([, l]) => l.length)
    .map(([g, l]) => section('rm-' + g, t('rm_g_' + g), {}, ...l.map(faire), g === 'sejours' ? faire('pied') : null));
  const maj = () => {
    for (const [cle, l] of lignes) {
      const v = magasin.valeur('emails', cle), sous = l.querySelector('[data-le-sous]'), coupe = v?.actif === false;
      sous.textContent = ['string', 'number'].includes(typeof v) ? String(v) : v?.sujet || '';
      l.querySelector('.le-tag')?.remove();
      if (coupe) l.querySelector('.le-bout').prepend(el('span', { class: 'le-tag', texte: t('rm_coupe') }));
    }
  };
  maj();
  return { noeuds: [el('div', { class: 'rg-paire', 'data-rg': 'emails' }, ...blocs)], maj, refuser(n, chemin, message, erreurs) { const cle = String(chemin).split(/[.[]/)[0]; if (n !== 'emails' || !lignes.has(cle)) return false; ouvrirMail(R, cle, erreurs); return true; } };
}
