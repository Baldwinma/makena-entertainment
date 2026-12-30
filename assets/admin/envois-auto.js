// Ventes › Clients › Inscrits › Envois automatiques : ce qui part tout seul, allumé ou non. Un envoi ne s'allume qu'après un essai de son texte.
// Les textes, délais et heures se changent dans Réglages › E-mails. Fonction admin-envois-auto.
import { vueMail } from './vue-mail.js';
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { champEssai } from './essai.js';
import { fermerPanneau, ouvrirPanneau } from './ventes-panneau.js';
import { nombre } from './ventes-pieces.js';
import { interrupteur } from './mouvement.js';
import { bouton, dateHeure } from './listes-pieces.js';

etendre({
  ea_titre: ['Envois automatiques', 'Automatic emails'], ea_sous: ['Le site écrit à votre place. Rien ne s’allume sans un essai chez vous.', 'The site writes for you. Nothing turns on without a test to you.'],
  ea_auto_release: ['Nouvelle release', 'New release'], ea_auto_release_x: ['Quand le prix passe à la release suivante : e-mail aux inscrits de la page qui n’ont pas acheté.', 'When the price moves to the next release: email to the page’s sign-ups who did not buy.'],
  ea_auto_derniere: ['Dernière chance', 'Last call'], ea_auto_derniere_x: ['{jours} jours avant le début : e-mail aux inscrits qui n’ont pas acheté.', '{jours} days before it starts: email to sign-ups who did not buy.'],
  ea_relance: ['Réservation de séjour pas terminée', 'Unfinished trip booking'], ea_relance_x: ['{heures} heures après une réservation commencée mais pas payée. Une seule fois.', '{heures} hours after a booking was started but not paid. Only once.'],
  ea_auto_solde: ['Solde d’un séjour à payer', 'Trip balance due'], ea_auto_solde_x: ['{jours} jours puis {jours2} jours avant la date limite, avec un bouton pour payer.', '{jours} days then {jours2} days before the due date, with a pay button.'],
  ea_heure: ['Pas avant {h} h, heure de Paris.', 'Not before {h}:00, Paris time.'], ea_pause: ['Jamais deux annonces à la même personne en moins de {n} jours.', 'Never two announcements to the same person within {n} days.'],
  ea_on: ['Allumé', 'On'], ea_off: ['Coupé', 'Off'], ea_arrete: ['Arrêté', 'Stopped'], ea_change: ['Le texte a changé : l’envoi est arrêté. Refaites un essai, puis rallumez-le.', 'The text changed, so this email stopped. Send a new test, then turn it back on.'],
  ea_jamais: ['Encore rien envoyé', 'Nothing sent yet'], ea_dernier: ['Dernier départ le {d} : {n} e-mails. En tout : {tot}.', 'Last sent {d}: {n} emails. In total: {tot}.'],
  ea_retour: ['Tous les envois', 'All emails'], ea_apercu: ['L’e-mail reçu', 'The email they get'], ea_essai: ['Recevoir un essai', 'Get a test'], ea_essai_non: ['Envoyez-vous un essai de ce texte. Ensuite, vous pourrez l’allumer.', 'Send yourself a test of this text. Then you can turn it on.'], ea_essai_oui: ['Essai envoyé le {d}. Vous pouvez l’allumer.', 'Test sent {d}. You can turn it on.'],
  ea_essai_ok: ['Essai envoyé à {a}. S’il vous convient, allumez l’envoi.', 'Test sent to {a}. If you like it, turn the email on.'], ea_essai_aide: ['L’e-mail arrive chez vous seul. Le sujet commence par [TEST].', 'Only you get this email. The subject starts with [TEST].'],
  ea_allumer: ['Allumer', 'Turn on'], ea_couper: ['Couper', 'Turn off'], ea_dit_on: ['Envoi automatique allumé.', 'Automatic email on.'], ea_dit_off: ['Envoi automatique coupé.', 'Automatic email off.'], ea_textes: ['Changer le texte ou les délais', 'Change the text or timing'],
  ea_sans_date: ['Aucun séjour n’a de date limite de solde. Ajoutez-la dans Réglages › Séjours.', 'No trip has a balance due date. Add it in Settings › Trips.'], ea_sejours: ['Ouvrir Réglages › Séjours', 'Open Settings › Trips'],
  ea_deja: ['Partaient déjà tout seuls', 'Already automatic'], ea_deja_s: ['Le même interrupteur que dans Réglages › E-mails : un changement ici se voit là-bas.', 'The same switch as in Settings › Emails: a change here shows there.'], ea_essai_avant: ['Envoyez-vous d’abord un essai, juste ici. Ensuite, vous pourrez l’allumer.', 'Send yourself a test first, right here. Then you can turn it on.'], ea_dit_ko: ['Changement pas enregistré. Réessayez.', 'Change not saved. Try again.'], ea_regler: ['Ouvrir Réglages › E-mails', 'Open Settings › Emails'],
  ea_a_ouverture: ['Les ventes ouvrent', 'Tickets on sale'], ea_a_ouverture_sejour: ['Un séjour ouvre', 'A trip opens'], ea_a_ouverture_rappel: ['Rappel à ceux qui n’ont pas acheté', 'Reminder to those who did not buy'], ea_a_attente: ['Une place se libère', 'A spot opens up'], ea_a_panier: ['Panier abandonné', 'Abandoned cart'], ea_a_groupe_rappel: ['Paiement à plusieurs, 24 h avant la fin', 'Group payment, 24 h before the end'], ea_a_fp_rappel: ['Paiement en plusieurs fois, 3 jours avant', 'Installments, 3 days before'], ea_a_soiree_veille: ['La veille de la soirée', 'The day before the party'], ea_a_soiree_jour: ['Le jour de la soirée', 'The day of the party'], ea_a_soiree_lendemain: ['Le lendemain, demande d’avis', 'The day after, review request'],
  ea_pret: ['Rien ne peut partir pour l’instant : la clé UNSUBSCRIBE_SECRET manque dans Netlify.', 'Nothing can go out yet: the UNSUBSCRIBE_SECRET key is missing in Netlify.'], ea_ko: ['Lecture impossible. Réessayez dans un instant.', 'Could not load. Try again in a moment.'], ea_e_essai_requis: ['Envoyez-vous d’abord un essai de ce texte.', 'Send yourself a test of this text first.'], ea_e_sans_date: ['Aucun séjour n’a de date limite de solde.', 'No trip has a balance due date.'],
});

const mots = e => Object.fromEntries(Object.entries(e.delai).map(([k, v]) => [k, v ?? '']));
const dernier = e => (e.dernier ? t('ea_dernier', { d: dateHeure(e.dernier.le), n: nombre(e.dernier.n), tot: nombre(e.dernier.total) }) : t('ea_jamais'));
const aller = hash => { fermerPanneau(); location.hash = hash; };

export async function ouvrirEnvoisAuto({ fonction, annoncer, signaler }) {
  const appeler = corps => fonction('admin-envois-auto', { methode: 'POST', corps });
  const dire = (texte, ton = 'ok') => annoncer?.(texte, { ton });
  const zone = el('div', { class: 'an ea', 'aria-busy': 'true' }, squelette(t('chargement'), 'court'));
  const montrer = (cle, titre, sous, ...x) => { zone.removeAttribute('aria-busy'); remplir(zone, ...x); ouvrirPanneau({ titre, sous, cle }, zone); };
  ouvrirPanneau({ titre: t('ea_titre'), sous: t('ea_sous'), cle: 'envois-auto' }, zone);
  let a;
  try { a = await fonction('admin-envois-auto', { frais: true }); } catch (e) { zone.removeAttribute('aria-busy'); remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('ea_ko') })); return signaler(e); }
  const alerte = () => (a.pret ? null : el('p', { class: 'mka-err', role: 'alert', texte: t('ea_pret') }));

  /* le nom ouvre l'envoi, l'interrupteur l'allume ou le coupe sur place */
  const ligne = ({ nom, sous, actif, faire, attrs, inter, surChange }) => {
    const textes = [el('b', { texte: nom }), sous ? el('small', { texte: sous }) : null];
    return el('div', { class: 'ea-ligne', ...attrs }, faire ? el('button', { type: 'button', class: 'ea-nom', onclick: faire }, ...textes) : el('div', { class: 'ea-nom' }, ...textes), interrupteur({ actif, nom, attrs: inter, surChange }));
  };
  /* envois déjà en place : le réglage de Réglages › E-mails, relu juste avant d'écrire pour ne rien écraser */
  async function regler(e, oui) {
    try {
      const r = await fonction('admin-site', { query: '?action=reglage&nom=emails', frais: true });
      await fonction('admin-site', { methode: 'POST', corps: { langue: 'en', action: 'reglage', nom: 'emails', contenu: { ...r.contenu, [e.cle]: { ...r.contenu[e.cle], actif: oui } }, version: r.version } });
      e.actif = oui; dire(t(oui ? 'ea_dit_on' : 'ea_dit_off')); return true;
    } catch (x) { console.error('envoi automatique', e.cle, x); dire(t('ea_dit_ko'), 'erreur'); return false; }
  }
  async function basculer(e, oui) {
    /* jamais allumé sans l'essai de ce texte : on ouvre l'essai */
    if (oui && (!a.pret || !e.essaye || e.sansDate)) { await detail(e.cle, !e.essaye); return false; }
    try { a = await appeler({ action: oui ? 'activer' : 'couper', cle: e.cle }); Object.assign(e, a.envois.find(x => x.cle === e.cle)); dire(t(oui ? 'ea_dit_on' : 'ea_dit_off')); return true; }
    catch (x) { console.error('envoi automatique', e.cle, x); dire(t('ea_dit_ko'), 'erreur'); return false; }
  }

  function liste(focus) {
    montrer('envois-auto', t('ea_titre'), t('ea_sous'), alerte(),
      el('section', {}, ...a.envois.map(e => ligne({ nom: t('ea_' + e.cle), sous: (e.change && !e.actif ? t('ea_arrete') + '. ' : '') + t(`ea_${e.cle}_x`, mots(e)), actif: e.actif, faire: () => detail(e.cle), attrs: { 'data-ea': e.cle }, inter: { 'data-ea-inter': e.cle }, surChange: oui => basculer(e, oui) }))),
      el('section', { 'data-ea-deja': true }, el('h3', { texte: t('ea_deja') }), el('p', { class: 'vz-s', texte: t('ea_deja_s') }), ...a.anciens.map(e => ligne({ nom: t('ea_a_' + e.cle), actif: e.actif, attrs: { 'data-ea-ancien': e.cle }, inter: { 'data-ea-inter': e.cle }, surChange: oui => regler(e, oui) })), bouton(t('ea_regler'), () => aller('#/reglages/emails'))));
    if (focus) zone.querySelector(`[data-ea="${focus}"] .ea-nom`)?.focus({ preventScroll: true });
  }

  async function detail(cle, avant = false) {
    const e = a.envois.find(x => x.cle === cle), cadre = el('iframe', { class: 'an-cadre', sandbox: '', title: t('ea_apercu'), 'data-ea-apercu': true }), sujet = el('p', { class: 'an-sujet' });
    const err = el('p', { class: 'mka-err', id: 'ea-err', role: 'alert' }), dit = el('div', { 'aria-live': 'polite' }), etat = el('p', { class: 'an-etat', 'data-ea-dit': true });
    const code = x => { const k = 'ea_e_' + x?.corps?.code; return t(k) === k ? t('ea_ko') : t(k); };
    const bascule = bouton('', async () => {
      bascule.disabled = true; err.textContent = '';
      const on = !e.actif;
      try { a = await appeler({ action: on ? 'activer' : 'couper', cle }); Object.assign(e, a.envois.find(x => x.cle === cle)); dire(t(on ? 'ea_dit_on' : 'ea_dit_off')); } catch (x) { err.textContent = code(x); }
      peindre();
    }, { 'data-ea-bascule': true });
    function peindre() {
      bascule.textContent = t(e.actif ? 'ea_couper' : 'ea_allumer'); bascule.classList.toggle('vz-bt--mal', !e.actif);
      bascule.disabled = !e.actif && (!a.pret || !e.essaye || e.sansDate);
      etat.dataset.caEssaye = e.actif || e.essaye ? 'oui' : 'non';
      etat.textContent = e.actif ? `${t('ea_on')}. ${dernier(e)}` : e.change && !e.essaye ? t('ea_change') : e.essaye ? t('ea_essai_oui', { d: dateHeure(e.essaye) }) : t('ea_essai_non');
    }
    const vue = vueMail(cadre);
    const essai = champEssai({ prefixe: 'ea', ok: 'ea_essai_ok', aide: 'ea_essai_aide', erreur: err, resultat: dit, annoncer: annoncer || (() => {}), avant: () => a.pret,
      envoyer: async adresse => { const r = await appeler({ action: 'essai', cle, test: adresse }); if (r.sent === 1) { a = r; Object.assign(e, a.envois.find(x => x.cle === cle)); peindre(); } return r; } });
    essai.bouton.classList.add('vz-bt', 'vz-bt--plein'); essai.bouton.classList.remove('mka-bt'); essai.bouton.disabled = !a.pret;
    peindre();
    montrer('envois-auto-' + cle, t('ea_' + cle), t(`ea_${cle}_x`, mots(e)), el('div', { class: 'ea-retour' }, bouton(t('ea_retour'), () => liste(cle), { 'data-ea-retour': true })), alerte(),
      e.sansDate ? el('div', {}, el('p', { class: 'mka-err', 'data-ea-sans-date': true, texte: t('ea_sans_date') }), bouton(t('ea_sejours'), () => aller('#/reglages/sejours'))) : null,
      el('div', { class: 'an-deux' },
        el('section', { class: 'an-fin ea-gauche' }, el('p', { class: 'vz-s', texte: [t('ea_heure', { h: e.delai.heure }), e.delai.pause ? t('ea_pause', { n: e.delai.pause }) : ''].filter(Boolean).join(' ') }), bouton(t('ea_textes'), () => aller('#/reglages/emails')), el('h3', { texte: t('ea_essai') }), etat, essai.champ, err, dit, el('div', { class: 'vz-actes' }, essai.bouton, bascule)),
        el('div', { class: 'an-vue' }, el('h3', { texte: t('ea_apercu') }), sujet, vue.boutons, cadre)));
    if (avant) { err.textContent = t('ea_essai_avant'); zone.querySelector('#ea-essai')?.focus(); }
    try { const v = await appeler({ action: 'apercu', cle }); vue.montrer(v.html); sujet.textContent = v.sujet; } catch (x) { err.textContent = code(x); }
  }
  liste();
}
