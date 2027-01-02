// Ventes › Soirées, réservations de voyages (propriétaire) : une recherche, trois chiffres, la liste ; une réservation touchée s'ouvre
// dans le panneau (montants, voyageurs, lien du solde, confirmations, relance, suppression). Puis relances, colocations, liste d'intérêt.
// Appelle sans les changer admin-trip-bookings, admin-send-reminder,
// admin-trip-blast, admin-resend-confirmation, admin-resend-balance-confirmation, admin-trip-balance-request, admin-delete-trip-booking.
import { t, etendre } from './i18n.js';
import { el, dollars, telechargerCsv, remplir, squelette, pourChercher } from './dom.js';
import { champEssai } from './essai.js';
import { enAnglais, nombre, rang, vide, deux } from './ventes-pieces.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';

etendre({
  vo_filtrer: ['Filtrer', 'Filter'], vo_filtrer_n: ['Filtrer ({n})', 'Filter ({n})'], vo_plus: ['Voir {n} de plus', 'Show {n} more'],
  vo_n_resas: ['réservations', 'bookings'], vo_n_resas_1: ['réservation', 'booking'], vo_n_encaisse: ['encaissés', 'collected'], vo_n_reste: ['à encaisser', 'to collect'],
  vo_p_total: ['total', 'total'], vo_p_paye: ['payés', 'paid'], vo_p_reste: ['à payer', 'left to pay'], vo_p_sous: ['Réservation {r}, {d}', 'Booking {r}, {d}'],
  vo_titre: ['Réservations de voyages', 'Trip bookings'],
  vo_par_sejour_vide: ['Aucune réservation pour l’instant.', 'No booking yet.'],
  vo_sejour: ['Séjour', 'Trip'], vo_tous: ['Tous', 'All'], vo_statut: ['Statut', 'Status'],
  vo_f_paye: ['Acompte payé, solde dû', 'Deposit paid, balance due'], vo_f_solde: ['Tout payé', 'Fully paid'], vo_f_attente: ['Non payée', 'Unpaid'],
  vo_cherche: ['Rechercher', 'Search'], vo_cherche_aide: ['Référence, nom, e-mail, téléphone', 'Reference, name, email, phone'],
  vo_aucune: ['Aucune réservation ne correspond.', 'No booking matches.'],
  vo_csv: ['Exporter en CSV', 'Export CSV'],
  vo_reste: ['Reste {m}', '{m} left'], vo_solde_ok: ['Tout payé', 'Fully paid'], vo_non_payee: ['Non payée', 'Unpaid'], vo_rembourse: ['Remboursée', 'Refunded'], vo_d_rendu: ['Somme rendue', 'Amount refunded'],
  vo_d_tel: ['Téléphone', 'Phone'], vo_d_pays: ['Pays', 'Country'], vo_d_prix: ['Prix / personne', 'Price / person'],
  vo_d_acompte: ['Acompte payé', 'Deposit paid'], vo_d_solde: ['Solde payé', 'Balance paid'], vo_d_paye_le: ['Acompte payé le', 'Deposit paid on'],
  vo_chambre: ['Chambre', 'Room'], vo_d_coloc: ['Cherche un·e colocataire', 'Looking for a roommate'], vo_d_demandes: ['Demandes', 'Requests'],
  vo_ecrire: ['Écrire au client', 'Email the customer'], vo_oui: ['Oui', 'Yes'], vo_relancee: ['Relancée le', 'Reminded on'],
  vo_voyageurs: ['Voyageurs', 'Travellers'], vo_col_email: ['E-mail', 'Email'],
  vo_renvoyer_acompte: ['Renvoyer la confirmation d’acompte', 'Resend deposit confirmation'],
  vo_renvoyer_solde: ['Renvoyer la confirmation du solde', 'Resend balance confirmation'],
  vo_confirmer_renvoi: ['Renvoyer la confirmation à {e} et aux voyageurs ?', 'Resend the confirmation to {e} and the travellers?'],
  vo_ok_renvoi: ['Confirmation renvoyée à {e}.', 'Confirmation resent to {e}.'],
  vo_lien_titre: ['Demander le solde', 'Request the balance'], vo_montant: ['Montant ($)', 'Amount ($)'],
  vo_lien: ['Créer le lien de paiement', 'Create payment link'], vo_lien_aide: ['Le lien n’est pas envoyé : copiez-le et envoyez-le au client. Il marche 24 heures.', 'The link is not sent: copy it and send it to the customer. It works for 24 hours.'],
  vo_copier: ['Copier le lien', 'Copy link'], vo_copie: ['Lien copié.', 'Link copied.'], vo_err_montant: ['Montant refusé : plus de 0 $.', 'Amount refused: more than $0.'],
  vo_relancer: ['Envoyer une relance', 'Send a reminder'], vo_confirmer_relance: ['Envoyer un e-mail de relance à {e} ?', 'Send a reminder email to {e}?'],
  vo_ok_relance: ['Relance envoyée à {e}.', 'Reminder sent to {e}.'],
  vo_supprimer: ['Supprimer la réservation', 'Delete booking'],
  vo_confirmer_supprimer: ['Supprimer la réservation non payée {r} de {n} ? Impossible d’annuler.', 'Delete the unpaid booking {r} for {n}? This cannot be undone.'],
  vo_ok_supprime: ['Réservation {r} supprimée.', 'Booking {r} deleted.'],
  vo_relances: ['Relancer les réservations non payées', 'Remind unpaid bookings'],
  vo_relances_aide: ['Personnes à relancer : {n}. Réservation non payée depuis plus d’une heure, jamais relancée, séjour encore ouvert.', 'People to remind: {n}. Booking unpaid for over an hour, never reminded, trip still open.'],
  vo_relancer_tout: ['Envoyer les relances ({n})', 'Send the reminders ({n})'], vo_confirmer_relances: ['Envoyer un e-mail de relance à chaque réservation non payée ({n}) ?', 'Send a reminder email to each unpaid booking ({n})?'],
  vo_ok_relances: ['Relances envoyées : {s} sur {t}.', 'Reminders sent: {s} of {t}.'],
  vo_colocs: ['Colocations à organiser', 'Roommates to match'], vo_colocs_vide: ['Personne ne cherche de colocataire.', 'Nobody is looking for a roommate.'],
  vo_interet: ['Liste d’intérêt', 'Interest list'], vo_interet_aide: ['Personnes qui ont demandé à être prévenues : {n}. Ses textes se changent dans Réglages › E-mails › Annonce.', 'People who asked to be told: {n}. Its texts are changed in Settings › Emails › Announcement.'],
  vo_interet_envoyer: ['Envoyer l’e-mail ({n})', 'Send the email ({n})'],
  vo_confirmer_interet: ['Envoyer l’e-mail « We’re live » à la liste ({n}) ? Chacune le recevra, même si elle l’a déjà reçu.', 'Send the “We’re live” email to the list ({n})? Everyone gets it, even if they already did.'],
  vo_reessayer: ['Réessayer les échecs ({n})', 'Retry the failures ({n})'], vo_voir_contacts: ['Voir les contacts', 'See contacts'],
});

const CHAMBRES = { triple: 'Triple', double: 'Double', single: 'Single', shared: 'Shared', private: 'Private' };
const jour = iso => (iso ? new Date(iso).toLocaleDateString(enAnglais() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Montants d'une réservation (centimes) : même calcul que Ventes (lib/ventes-tableau.js). */
export function comptes(b) {
  const total = (b.price_per_person || 0) * (b.guest_count || 0), rendue = b.payment_status === 'refunded', entier = b.payment_type === 'full', rendu = b.rendu || 0;
  const acompte = (b.payment_status === 'paid' || rendue) && !entier ? b.deposit_total || 0 : 0;
  const note = b.balance_paid_total || (b.balance_payment_status === 'paid' ? b.balance_total || 0 : 0);
  /* payé en une fois : tout est payé (balance_paid_total ne contient que le prix moins l'acompte) */
  const solde = entier && (b.payment_status === 'paid' || rendue) ? Math.max(total, note) : note, verse = acompte + solde;
  return { total, acompte, solde, paye: Math.max(0, verse - rendu), reste: rendue ? 0 : Math.max(0, total - verse) };
}

const PAR_PAGE = 25;
const statutDe = b => (b.payment_status === 'refunded' ? 'rembourse' : b.payment_status !== 'paid' ? 'attente' : comptes(b).reste === 0 ? 'solde' : 'paye');
const nomDe = b => [b.primary_first_name, b.primary_last_name].filter(Boolean).join(' ') || b.primary_email || '—';
/** Nom du séjour, tel qu'il est écrit dans Réglages › Séjours ; son code s'il n'y est plus. */
const sejourDe = (ctx, b) => ctx.sejours[b.trip_id] || b.trip_id || '';
const quoi = (ctx, b) => [sejourDe(ctx, b), CHAMBRES[b.room_type] || b.room_type, b.guest_count ? t('vo_personnes', { n: b.guest_count }) : ''].filter(Boolean).join(', ');
const contient = (b, q) => !q || [b.booking_ref, b.primary_first_name, b.primary_last_name, b.primary_email, b.primary_phone, ...(b.guests || []).flatMap(g => [g.first_name, g.last_name, g.email])].some(v => pourChercher(v).includes(q));
const trio = (l, attrs) => el('dl', { class: 'vz-trio', ...attrs }, ...l.map(([v, k]) => el('div', {}, el('dt', { texte: t(k, { n: v }) }), el('dd', { texte: v }))));
/** Grands chiffres : sans « .00 ». */
const rond = c => dollars(c).replace(/\.00$/, '');
const bloc = (titre, attrs, ...corps) => el('section', { class: 'vz-sec vo-bloc', ...attrs }, el('h3', { texte: titre }), ...corps);
/** Bouton qui se bloque le temps de l'action. */
const bouton = (texte, faire, classe = '') => el('button', { type: 'button', class: 'vz-bt ' + classe, texte, onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await faire(b); } finally { b.disabled = false; } } });

function etiquette(b) {
  const s = statutDe(b), texte = s === 'rembourse' ? t('vo_rembourse') : s === 'attente' ? t('vo_non_payee') : s === 'solde' ? t('vo_solde_ok') : t('vo_reste', { m: dollars(comptes(b).reste) });
  return el('span', { class: 'vz-st vz-st--' + (s === 'paye' ? 'acompte' : s), texte });
}
const ligneResa = (ctx, b) => rang({ nom: nomDe(b), valeur: dollars(comptes(b).paye), sous: quoi(ctx, b), sousDroite: etiquette(b), faire: () => panneauResa(ctx, b), attrs: { 'data-resa': b.booking_ref } });

/** Lien de paiement du solde : créé ici, envoyé par vous. */
function blocLien(ctx, b, err) {
  const montant = el('input', { id: 'vo-montant', type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal', value: (comptes(b).reste / 100).toFixed(2) });
  const sortie = el('div', { role: 'status', class: 'vz-actes' });
  const creer = async () => {
    const v = Number(montant.value);
    if (!(v > 0)) { err.textContent = t('vo_err_montant'); montant.focus(); return; }
    try {
      const r = await ctx.fonction('admin-trip-balance-request', { methode: 'POST', corps: { bookingRef: b.booking_ref, customAmount: v } });
      const champ = el('input', { readonly: true, value: r.checkoutUrl, 'aria-label': t('vo_lien') });
      err.textContent = '';
      remplir(sortie, el('p', { class: 'vz-s', texte: `${r.balanceTotalFormatted}, ${r.email}` }), el('div', { class: 'mka-champ' }, champ),
        bouton(t('vo_copier'), async () => { try { await navigator.clipboard.writeText(r.checkoutUrl); ctx.annoncer(t('vo_copie'), { ton: 'ok' }); } catch { champ.select(); } }));
    } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
  };
  return el('section', { class: 'vo-lien' }, el('h3', { texte: t('vo_lien_titre') }), el('p', { class: 'vz-s', texte: t('vo_lien_aide') }),
    el('div', { class: 'mka-champ' }, el('label', { for: 'vo-montant', texte: t('vo_montant') }), montant), bouton(t('vo_lien'), creer, 'vz-bt--plein'), sortie);
}

function panneauResa(ctx, b) {
  const { fonction, annoncer } = ctx, c = comptes(b), paye = b.payment_status === 'paid', attend = statutDe(b) === 'attente', e = b.primary_email;
  const err = el('p', { class: 'mka-err', role: 'alert' });
  const info = (k, v) => (v ? rang({ nom: t(k), valeur: v }) : null);
  /* demande confirmée, puis envoyée ; un refus se lit dans le panneau */
  const agir = (texte, question, faire, classe) => bouton(texte, async () => {
    if (!window.confirm(question)) return;
    err.textContent = '';
    try { await faire(); } catch (x) { err.textContent = x.corps?.error || t('err_reseau'); }
  }, classe);
  const renvoyer = (cle, nom) => agir(t(cle), t('vo_confirmer_renvoi', { e }), async () => { await fonction(nom, { methode: 'POST', corps: { bookingId: b.id } }); annoncer(t('vo_ok_renvoi', { e }), { ton: 'ok' }); });
  const actions = [
    paye ? renvoyer('vo_renvoyer_acompte', 'admin-resend-confirmation') : null,
    paye && b.balance_payment_status === 'paid' ? renvoyer('vo_renvoyer_solde', 'admin-resend-balance-confirmation') : null,
    !attend ? null : agir(t('vo_relancer'), t('vo_confirmer_relance', { e }), async () => {
      const r = await fonction('admin-send-reminder', { methode: 'POST', corps: { bookingIds: [b.id] } });
      if (r.failed?.length) err.textContent = r.failed[0].error || t('err_reseau'); else annoncer(t('vo_ok_relance', { e }), { ton: 'ok' });
    }),
    e ? el('a', { class: 'vz-bt', href: 'mailto:' + encodeURIComponent(e).replace('%40', '@'), texte: t('vo_ecrire') }) : null,
    !attend ? null : agir(t('vo_supprimer'), t('vo_confirmer_supprimer', { r: b.booking_ref, n: nomDe(b) }), async () => {
      await fonction('admin-delete-trip-booking', { methode: 'DELETE', corps: { bookingId: b.id } });
      fermerPanneau(); await ctx.recharger(); annoncer(t('vo_ok_supprime', { r: b.booking_ref }), { ton: 'ok' });
    }, 'vz-bt--mal'),
  ];
  const voyageurs = b.guests || [];
  ouvrirPanneau({ titre: nomDe(b), sous: t('vo_p_sous', { r: b.booking_ref || '—', d: jour(b.created_at) }), cle: 'resa:' + b.id },
    trio([[rond(c.total), 'vo_p_total'], [rond(c.paye), 'vo_p_paye'], [rond(c.reste), 'vo_p_reste']]),
    el('section', { 'data-resa-fiche': b.booking_ref },
      rang({ nom: t('vo_statut'), valeur: etiquette(b) }), info('vo_sejour', sejourDe(ctx, b)), info('vo_chambre', CHAMBRES[b.room_type] || b.room_type), info('vo_d_prix', dollars(b.price_per_person)),
      c.acompte ? info('vo_d_acompte', dollars(c.acompte)) : null, c.solde ? info('vo_d_solde', dollars(c.solde)) : null, b.rendu ? info('vo_d_rendu', dollars(b.rendu)) : null, info('vo_d_paye_le', b.paid_at && jour(b.paid_at)),
      info('vo_col_email', e), info('vo_d_tel', b.primary_phone), info('vo_d_pays', b.primary_country), info('vo_d_coloc', b.needs_roommate && t('vo_oui')),
      info('vo_relancee', b.reminder_sent_at && jour(b.reminder_sent_at)), info('vo_d_demandes', b.special_requests)),
    voyageurs.length ? el('section', {}, el('h3', { texte: t('vo_voyageurs') }), el('ul', { class: 'vz-liste', role: 'list' }, ...voyageurs.map(g => el('li', {}, rang({ nom: [g.first_name, g.last_name].filter(Boolean).join(' ') || '—', valeur: g.country || '', sous: g.email || '', sousDroite: g.phone || '' }))))) : null,
    paye && c.reste > 0 ? blocLien(ctx, b, err) : null, err, el('div', { class: 'vz-actes' }, ...actions.filter(Boolean)));
}

/** Recherche, filtres repliés, trois chiffres, liste par 25 et export. Les choix restent après une suppression. */
function vueResas(ctx, resas) {
  const e = ctx.filtresVoyages ||= { q: '', sejour: '', statut: '' };
  let combien = PAR_PAGE;
  const q = el('input', { id: 'vo-cherche', type: 'search', class: 'vz-cherche', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('vo_cherche_aide'), 'aria-label': t('vo_cherche'), value: e.q });
  const choix = (cle, options) => {
    const s = el('select', { id: 'vo-' + cle }, el('option', { value: '', texte: t('vo_tous') }), ...options.map(([v, texte]) => el('option', { value: v, texte })));
    s.value = e[cle]; s.addEventListener('change', () => { e[cle] = s.value; combien = PAR_PAGE; dessiner(); });
    return el('div', { class: 'mka-champ' }, el('label', { for: s.id, texte: t('vo_' + cle) }), s);
  };
  const sejours = [...new Set(resas.map(b => b.trip_id).filter(Boolean))].sort();
  const resume = el('span'), pli = el('details', { class: 'vz-pli', 'data-vo-filtres': true, open: !!(e.sejour || e.statut) }, el('summary', {}, resume),
    el('div', { class: 'vz-pli-corps' }, el('div', { class: 'mka-filtres vz-champs', role: 'group', 'aria-label': t('vo_filtrer') },
      choix('statut', [['paye', t('vo_f_paye')], ['solde', t('vo_f_solde')], ['attente', t('vo_f_attente')], ['rembourse', t('vo_rembourse')]]), sejours.length > 1 ? choix('sejour', sejours.map(x => [x, ctx.sejours[x] || x])) : null)));
  const chiffres = el('div', { 'aria-live': 'polite' }), liste = el('div', { 'data-vo-liste': true });
  const csv = bouton(t('vo_csv'), () => exporter(resas)); csv.disabled = !resas.length;
  function dessiner() {
    const l = resas.filter(b => (!e.sejour || b.trip_id === e.sejour) && (!e.statut || statutDe(b) === e.statut) && contient(b, pourChercher(e.q.trim())));
    const n = [e.sejour, e.statut].filter(Boolean).length, somme = f => l.reduce((s, b) => s + f(b), 0), suite = Math.min(PAR_PAGE, l.length - combien);
    resume.textContent = n ? t('vo_filtrer_n', { n }) : t('vo_filtrer');
    remplir(chiffres, trio([[nombre(l.length), 'vo_n_resas'], [rond(somme(b => comptes(b).paye)), 'vo_n_encaisse'], [rond(somme(b => (b.payment_status === 'paid' ? comptes(b).reste : 0))), 'vo_n_reste']]));
    remplir(liste, ...(l.length ? [deux(...l.slice(0, combien).map(b => ligneResa(ctx, b))), suite > 0 ? bouton(t('vo_plus', { n: suite }), () => { combien += PAR_PAGE; dessiner(); }) : null] : [vide(t(resas.length ? 'vo_aucune' : 'vo_par_sejour_vide'))]));
  }
  q.addEventListener('input', () => { e.q = q.value; combien = PAR_PAGE; dessiner(); });
  dessiner();
  return el('div', { class: 'vo-resas' }, q, pli, chiffres, liste, csv);
}

function exporter(resas) {
  telechargerCsv(`reservations-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['ref', 'trip', 'room', 'status', 'balance_status', 'guest_number', 'first_name', 'last_name', 'email', 'phone', 'country', 'trip_total', 'paid', 'remaining', 'created_at'],
    ...resas.flatMap(b => { const c = comptes(b); const g = b.guests?.length ? b.guests : [{ guest_number: 1, first_name: b.primary_first_name, last_name: b.primary_last_name, email: b.primary_email, phone: b.primary_phone, country: b.primary_country }];
      return g.map(x => [b.booking_ref, b.trip_id, b.room_type, b.payment_status, b.balance_payment_status, x.guest_number, x.first_name, x.last_name, x.email, x.phone, x.country, c.total / 100, c.paye / 100, c.reste / 100, b.created_at]); }),
  ]);
}

/** Réservations commencées il y a plus d'une heure, jamais payées ni relancées : un e-mail à toutes. */
function blocRelances(ctx, attente) {
  /* relance : choisies par le serveur (une par personne, jamais quelqu'un qui a payé, séjour encore ouvert) */
  const { fonction, annoncer, signaler, recharger } = ctx, n = attente.filter(b => b.relance).length;
  if (!n) return null;
  return bloc(t('vo_relances'), {}, el('p', { class: 'vz-s', texte: t('vo_relances_aide', { n }) }), bouton(t('vo_relancer_tout', { n }), async () => {
    if (!window.confirm(t('vo_confirmer_relances', { n }))) return;
    try { const r = await fonction('admin-send-reminder', { methode: 'POST', corps: {} }); await recharger(); annoncer(t('vo_ok_relances', { s: r.sent, t: r.total }), { ton: r.failed?.length ? 'erreur' : 'ok' }); } catch (e) { signaler(e, recharger); }
  }, 'vz-bt--plein'));
}

const blocColocs = (ctx, l) => bloc(t('vo_colocs'), { 'data-vo-colocs': true }, l.length ? deux(...l.map(b => rang({ nom: nomDe(b), valeur: CHAMBRES[b.room_type] || b.room_type || '', sous: b.primary_email || '', sousDroite: sejourDe(ctx, b), faire: () => panneauResa(ctx, b) }))) : vide(t('vo_colocs_vide')));

/** Liste d'intérêt : contacts, essai à soi, envoi à tous, nouvel essai des seuls échecs. */
function blocInteret(ctx, contacts) {
  if (!contacts.length) return null;
  const { fonction, annoncer, signaler } = ctx;
  /* une personne inscrite plusieurs fois ne reçoit qu'un e-mail : le nombre annoncé compte les adresses */
  const adresses = new Set(contacts.map(x => String(x.email || '').toLowerCase().trim()).filter(Boolean)).size;
  const resultat = el('div', { role: 'status', class: 'vz-actes' });
  /* gardé si l'envoi n'a pas répondu : recliquer après une coupure n'écrit pas deux fois à la même personne */
  let envoi = crypto.randomUUID();
  async function envoyer(emails) {
    if (!window.confirm(t('vo_confirmer_interet', { n: emails ? emails.length : adresses }))) return;
    try {
      const r = await fonction('admin-trip-blast', { methode: 'POST', corps: { ...(emails ? { emails } : {}), envoi } }), echecs = (r.failed || []).map(f => f.email);
      envoi = crypto.randomUUID();
      remplir(resultat, el('p', { class: 'mka-note', texte: r.message || t('ve_envoye', { s: r.sent, t: r.total }) }), echecs.length ? bouton(t('vo_reessayer', { n: echecs.length }), () => envoyer(echecs)) : null);
    } catch (e) { signaler(e); }
  }
  const err = el('p', { class: 'mka-err', id: 'vo-essai-err', role: 'alert' }), resEssai = el('div', { role: 'status', 'data-vo-essai-resultat': true });
  const essai = champEssai({ prefixe: 'vo', erreur: err, resultat: resEssai, annoncer, envoyer: a => fonction('admin-trip-blast', { methode: 'POST', corps: { test: a } }) });
  essai.bouton.className = 'vz-bt';
  return bloc(t('vo_interet'), { 'data-vo-interet': true }, el('p', { class: 'vz-s', texte: t('vo_interet_aide', { n: contacts.length }) }),
    el('details', { class: 'vz-pli' }, el('summary', {}, el('span', { texte: t('vo_voir_contacts') })), el('div', { class: 'vz-pli-corps' }, deux(...contacts.map(x => rang({ nom: [x.first_name, x.last_name].filter(Boolean).join(' ') || '—', sous: x.email }))))),
    essai.champ, err, el('div', { class: 'vz-actes' }, essai.bouton, bouton(t('vo_interet_envoyer', { n: adresses }), () => { if (essai.fait()) envoyer(null); }, 'vz-bt--plein')), resEssai, resultat);
}

/** main : bloc replié de Ventes (son résumé porte le titre), ou section simple quand le tableau des ventes manque. */
export async function afficherVoyages(main, outils) {
  const { fonction, signaler } = outils, recharger = () => afficherVoyages(main, outils);
  main.setAttribute('aria-busy', 'true');
  remplir(main, squelette(t('chargement'), 'court'));
  let res, attente, interet;
  try {
    [res, attente, interet] = await Promise.all([fonction('admin-trip-bookings'), fonction('admin-send-reminder'), fonction('admin-trip-blast').catch(() => ({ contacts: [] }))]);
  } catch (e) { return signaler(e, recharger); } finally { main.removeAttribute('aria-busy'); }
  const ctx = Object.assign(outils, { recharger, sejours: res.sejours || {} }), resas = res.bookings || [];
  remplir(main, el('div', { class: 'vz vo' }, main.closest('details') ? null : el('h2', { texte: t('vo_titre') }),
    vueResas(ctx, resas), blocRelances(ctx, attente.bookings || []), blocColocs(ctx, resas.filter(b => b.payment_status === 'paid' && b.needs_roommate)), blocInteret(ctx, interet.contacts || [])));
}
