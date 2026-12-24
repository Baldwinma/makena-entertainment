// Écran « Voyages » (propriétaire) : réservations de séjours, liens de paiement du solde, confirmations, relances,
// colocations, e-mail à la liste d'intérêt, export CSV. Appelle sans les changer admin-trip-bookings, admin-send-reminder,
// admin-trip-blast, admin-resend-confirmation, admin-resend-balance-confirmation, admin-trip-balance-request, admin-delete-trip-booking.
import { t, etendre, nomme } from './i18n.js';
import { el, dollars, telechargerCsv, remplir, squelette } from './dom.js';
import { champEssai } from './essai.js';
import { blocApercu, nombre } from './apercu.js';

etendre({
  voyages: ['Voyages', 'Trips'],
  vo_titre: ['Réservations de voyages', 'Trip bookings'],
  vo_intro: ['Acomptes, soldes, relances et voyageurs de chaque séjour.', 'Deposits, balances, reminders and travellers for each trip.'],
  vo_s_total: ['Réservations', 'Bookings'], vo_s_payees: ['Acompte payé', 'Deposit paid'], vo_s_attente: ['Non payées', 'Unpaid'],
  vo_s_acomptes: ['Acomptes encaissés', 'Deposits collected'], vo_s_encaisse: ['Total encaissé', 'Total collected'],
  vo_paiements: ['Paiements par séjour', 'Payments by trip'], vo_encaisses: ['encaissés', 'collected'], vo_a_encaisser: ['à encaisser', 'to collect'],
  vo_reste_m: ['{m} à encaisser', '{m} to collect'], vo_np_1: ['{n} non payée', '{n} unpaid'], vo_np_n: ['{n} non payées', '{n} unpaid'],
  vo_par_sejour_d: ['{r} réservations · {p} pers.', '{r} bookings · {p} ppl'], vo_par_sejour_d1: ['1 réservation · {p} pers.', '1 booking · {p} ppl'],
  vo_par_sejour_vide: ['Aucune réservation pour l’instant.', 'No booking yet.'], vo_voir_sejour: ['Voir les réservations', 'See the bookings'],
  vo_sejour: ['Séjour', 'Trip'], vo_tous: ['Tous', 'All'], vo_statut: ['Statut', 'Status'],
  vo_f_paye: ['Acompte payé, solde dû', 'Deposit paid, balance due'], vo_f_solde: ['Tout payé', 'Fully paid'], vo_f_attente: ['Non payée', 'Unpaid'],
  vo_cherche: ['Rechercher', 'Search'], vo_cherche_aide: ['Référence, nom, e-mail, téléphone', 'Reference, name, email, phone'],
  vo_aucune: ['Aucune réservation ne correspond.', 'No booking matches.'],
  vo_csv: ['Exporter en CSV', 'Export CSV'],
  vo_reste: ['Reste {m}', '{m} left'], vo_solde_ok: ['Tout payé', 'Fully paid'], vo_non_payee: ['Non payée', 'Unpaid'],
  vo_d_tel: ['Téléphone', 'Phone'], vo_d_pays: ['Pays', 'Country'], vo_d_prix: ['Prix / personne', 'Price / person'], vo_d_total: ['Total du séjour', 'Trip total'],
  vo_d_acompte: ['Acompte payé', 'Deposit paid'], vo_d_solde: ['Solde payé', 'Balance paid'], vo_d_cree: ['Commencée le', 'Started on'], vo_d_paye_le: ['Acompte payé le', 'Deposit paid on'],
  vo_chambre: ['Chambre', 'Room'], vo_d_coloc: ['Cherche un·e colocataire', 'Looking for a roommate'], vo_d_demandes: ['Demandes', 'Requests'],
  vo_voyageurs: ['Voyageurs', 'Travellers'], vo_col_nom: ['Nom', 'Name'], vo_col_email: ['E-mail', 'Email'], vo_col_tel: ['Téléphone', 'Phone'], vo_col_pays: ['Pays', 'Country'],
  vo_renvoyer_acompte: ['Renvoyer la confirmation d’acompte', 'Resend deposit confirmation'],
  vo_renvoyer_solde: ['Renvoyer la confirmation du solde', 'Resend balance confirmation'],
  vo_confirmer_renvoi: ['Renvoyer la confirmation à {e} et aux voyageurs ?', 'Resend the confirmation to {e} and the travellers?'],
  vo_ok_renvoi: ['Confirmation renvoyée à {e}.', 'Confirmation resent to {e}.'],
  vo_lien_titre: ['Demander le solde', 'Request the balance'], vo_montant: ['Montant ($)', 'Amount ($)'],
  vo_lien: ['Créer le lien de paiement', 'Create payment link'], vo_lien_aide: ['Le lien n’est pas envoyé : copiez-le et envoyez-le au client.', 'The link is not sent: copy it and send it to the customer.'],
  vo_copier: ['Copier le lien', 'Copy link'], vo_copie: ['Lien copié.', 'Link copied.'], vo_err_montant: ['Montant refusé : plus de 0 $.', 'Amount refused: more than $0.'],
  vo_relancer: ['Envoyer une relance', 'Send a reminder'], vo_confirmer_relance: ['Envoyer un e-mail de relance à {e} ?', 'Send a reminder email to {e}?'],
  vo_ok_relance: ['Relance envoyée à {e}.', 'Reminder sent to {e}.'], vo_relance_le: ['Relancé le {d}', 'Reminded on {d}'],
  vo_supprimer: ['Supprimer la réservation', 'Delete booking'],
  vo_confirmer_supprimer: ['Supprimer la réservation non payée {r} de {n} ? Impossible d’annuler.', 'Delete the unpaid booking {r} for {n}? This cannot be undone.'],
  vo_ok_supprime: ['Réservation {r} supprimée.', 'Booking {r} deleted.'],
  vo_relances: ['Relancer les réservations non payées', 'Remind unpaid bookings'],
  vo_relances_aide: ['Réservations commencées il y a plus d’une heure et jamais relancées : {n}.', 'Bookings started over an hour ago and never reminded: {n}.'],
  vo_relancer_tout: ['Envoyer les relances ({n})', 'Send the reminders ({n})'], vo_confirmer_relances: ['Envoyer un e-mail de relance à chaque réservation non payée ({n}) ?', 'Send a reminder email to each unpaid booking ({n})?'],
  vo_ok_relances: ['Relances envoyées : {s} sur {t}.', 'Reminders sent: {s} of {t}.'],
  vo_colocs: ['Colocations à organiser', 'Roommates to match'], vo_colocs_vide: ['Personne ne cherche de colocataire.', 'Nobody is looking for a roommate.'],
  vo_interet: ['Liste d’intérêt', 'Interest list'], vo_interet_aide: ['Personnes qui ont demandé à être prévenues : {n}. Ses textes se changent dans Réglages › E-mails › Annonce.', 'People who asked to be told: {n}. Its texts are changed in Settings › Emails › Announcement.'],
  vo_interet_envoyer: ['Envoyer l’e-mail ({n})', 'Send the email ({n})'],
  vo_confirmer_interet: ['Envoyer l’e-mail « We’re live » à la liste ({n}) ? Chacune le recevra, même si elle l’a déjà reçu.', 'Send the “We’re live” email to the list ({n})? Everyone gets it, even if they already did.'],
  vo_reessayer: ['Réessayer les échecs ({n})', 'Retry the failures ({n})'], vo_voir_contacts: ['Voir les contacts', 'See contacts'],
});

const SEJOURS = { PC2026: 'Punta Cana 2026', AS2027: 'Afriskii 2027' };
const CHAMBRES = { triple: 'Triple', double: 'Double', single: 'Single', shared: 'Shared', private: 'Private' };
const jour = iso => (iso ? new Date(iso).toLocaleDateString('en-CA') : '—');

/** Montants d'une réservation (centimes). */
export function comptes(b) {
  const total = (b.price_per_person || 0) * (b.guest_count || 0);
  // Paiement complet : balance_paid_total contient déjà tout (acompte compris), pas d'acompte séparé.
  const acompte = b.payment_status === 'paid' && b.payment_type !== 'full' ? b.deposit_total || 0 : 0;
  const solde = b.balance_payment_status === 'paid' ? b.balance_paid_total || b.balance_total || 0 : b.balance_paid_total || 0;
  return { total, acompte, solde, paye: acompte + solde, reste: Math.max(0, total - acompte - solde) };
}

export async function afficherVoyages(main, ctx, { integre = false } = {}) {
  const { fonction, annoncer, signaler } = ctx;
  const recharger = () => afficherVoyages(main, ctx, { integre });
  const titre = integre ? 'h2' : 'h1'; // dans l'écran Ventes : une section, pas une page
  if (!integre) main.className = 'mka-main mka-main--large';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el(titre, { texte: t('vo_titre') }), squelette(t('chargement')));
  let res, attente, interet;
  try {
    [res, attente, interet] = await Promise.all([fonction('admin-trip-bookings'), fonction('admin-send-reminder'), fonction('admin-trip-blast').catch(() => ({ contacts: [] }))]);
  } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  main.removeAttribute('aria-busy');
  const resas = res.bookings || [];

  const action = (texte, faire, classe = '') => el('button', { type: 'button', class: 'mka-bt mka-bt--petit ' + classe, texte, onclick: async ev => { const bt = ev.currentTarget; bt.disabled = true; try { await faire(bt); } finally { bt.disabled = false; } } });

  const payees = resas.filter(b => b.payment_status === 'paid');

  /* Filtres */
  const sejours = [...new Set(resas.map(b => b.trip_id).filter(Boolean))].sort();
  const fSejour = el('select', { id: 'vo-sejour' }, el('option', { value: '', texte: t('vo_tous') }), ...sejours.map(s => el('option', { value: s, texte: SEJOURS[s] || s })));
  const fStatut = el('select', { id: 'vo-statut' }, el('option', { value: '', texte: t('vo_tous') }), ...[['paye', 'vo_f_paye'], ['solde', 'vo_f_solde'], ['attente', 'vo_f_attente']].map(([v, k]) => el('option', { value: v, texte: t(k) })));
  const fCherche = el('input', { id: 'vo-cherche', type: 'search', autocomplete: 'off', placeholder: t('vo_cherche_aide') });
  const liste = el('div', { class: 'mka-cadre mka-resas', 'data-vo-liste': true });

  function statut(b) {
    if (b.payment_status !== 'paid') return 'attente';
    return comptes(b).reste === 0 ? 'solde' : 'paye';
  }
  function filtrer() {
    const q = fCherche.value.trim().toLowerCase();
    const l = resas.filter(b => (!fSejour.value || b.trip_id === fSejour.value) && (!fStatut.value || statut(b) === fStatut.value)
      && (!q || [b.booking_ref, b.primary_first_name, b.primary_last_name, b.primary_email, b.primary_phone, ...(b.guests || []).flatMap(g => [g.first_name, g.last_name, g.email])].some(v => String(v || '').toLowerCase().includes(q))));
    remplir(liste, ...(l.length ? l.map(carte) : [el('p', { class: 'mka-vide', texte: t('vo_aucune') })]));
  }
  for (const x of [fSejour, fStatut]) x.addEventListener('change', filtrer);
  fCherche.addEventListener('input', filtrer);

  function carte(b) {
    const c = comptes(b), s = statut(b);
    const nom = [b.primary_first_name, b.primary_last_name].filter(Boolean).join(' ') || b.primary_email || '—';
    const etat = s === 'attente' ? t('vo_non_payee') : s === 'solde' ? t('vo_solde_ok') : t('vo_reste', { m: dollars(c.reste) });
    const err = el('p', { class: 'mka-err', role: 'alert' });
    const actions = [];
    if (b.payment_status === 'paid') actions.push(action(t('vo_renvoyer_acompte'), async () => {
      if (!window.confirm(t('vo_confirmer_renvoi', { e: b.primary_email }))) return;
      try { await fonction('admin-resend-confirmation', { methode: 'POST', corps: { bookingId: b.id } }); annoncer(t('vo_ok_renvoi', { e: b.primary_email }), { ton: 'ok' }); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
    }));
    if (b.balance_payment_status === 'paid') actions.push(action(t('vo_renvoyer_solde'), async () => {
      if (!window.confirm(t('vo_confirmer_renvoi', { e: b.primary_email }))) return;
      try { await fonction('admin-resend-balance-confirmation', { methode: 'POST', corps: { bookingId: b.id } }); annoncer(t('vo_ok_renvoi', { e: b.primary_email }), { ton: 'ok' }); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
    }));
    if (b.payment_status !== 'paid') {
      actions.push(action(t('vo_relancer'), async () => {
        if (!window.confirm(t('vo_confirmer_relance', { e: b.primary_email }))) return;
        try { const r = await fonction('admin-send-reminder', { methode: 'POST', corps: { bookingIds: [b.id] } }); if (r.failed?.length) err.textContent = r.failed[0].error || t('err_reseau'); else annoncer(t('vo_ok_relance', { e: b.primary_email }), { ton: 'ok' }); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
      }));
      actions.push(action(t('vo_supprimer'), async () => {
        if (!window.confirm(t('vo_confirmer_supprimer', { r: b.booking_ref, n: nom }))) return;
        try { await fonction('admin-delete-trip-booking', { methode: 'DELETE', corps: { bookingId: b.id } }); await recharger(); annoncer(t('vo_ok_supprime', { r: b.booking_ref }), { ton: 'ok' }); } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
      }, 'mka-bt--danger'));
    }
    let lien = null;
    if (b.payment_status === 'paid' && c.reste > 0) {
      const id = 'vo-m-' + String(b.id).replace(/[^a-z0-9]/gi, '');
      const montant = el('input', { id, type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal', value: (c.reste / 100).toFixed(2) });
      const sortie = el('div', { class: 'mka-lien-paiement', role: 'status' });
      lien = el('div', { class: 'mka-sous-bloc' }, el('h3', { texte: t('vo_lien_titre') }), el('p', { class: 'mka-aide', texte: t('vo_lien_aide') }),
        el('div', { class: 'mka-actions' }, el('label', { class: 'mka-cache', for: id, texte: t('vo_montant') }), montant,
          action(t('vo_lien'), async () => {
            const v = Number(montant.value);
            if (!(v > 0)) { err.textContent = t('vo_err_montant'); montant.focus(); return; }
            try {
              const r = await fonction('admin-trip-balance-request', { methode: 'POST', corps: { bookingRef: b.booking_ref, customAmount: v } });
              const champ = el('input', { readonly: true, value: r.checkoutUrl, 'aria-label': t('vo_lien'), class: 'mka-mono' });
              remplir(sortie, el('p', { class: 'mka-meta', texte: `${r.balanceTotalFormatted} · ${r.email}` }), el('div', { class: 'mka-actions' }, champ,
                el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('vo_copier'), onclick: async () => { try { await navigator.clipboard.writeText(r.checkoutUrl); annoncer(t('vo_copie'), { ton: 'ok' }); } catch { champ.select(); } } })));
            } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
          })), sortie);
    }
    const info = (k, v) => (v ? [el('dt', { texte: t(k) }), el('dd', { texte: v })] : []);
    const voyageurs = (b.guests || []);
    return el('details', { class: 'mka-resa', 'data-resa': b.booking_ref },
      el('summary', {},
        el('span', { class: 'mka-resa-t' }, el('b', { class: 'mka-mono', texte: b.booking_ref || '—' }), el('span', { texte: nom })),
        el('span', { class: 'mka-meta', texte: [SEJOURS[b.trip_id] || b.trip_id, CHAMBRES[b.room_type] || b.room_type, t('vo_personnes', { n: b.guest_count })].filter(Boolean).join(' · ') }),
        el('span', { class: 'mka-statut mka-statut--' + (s === 'attente' ? 'archive' : s === 'solde' ? 'publie' : 'brouillon'), texte: etat })),
      el('div', { class: 'mka-resa-corps' },
        el('dl', { class: 'mka-infos' }, ...info('vo_col_email', b.primary_email), ...info('vo_d_tel', b.primary_phone), ...info('vo_d_pays', b.primary_country),
          ...info('vo_d_prix', dollars(b.price_per_person)), ...info('vo_d_total', dollars(c.total)), ...info('vo_d_acompte', dollars(c.acompte)), ...info('vo_d_solde', dollars(c.solde)),
          ...info('vo_d_cree', jour(b.created_at)), ...info('vo_d_paye_le', b.paid_at ? jour(b.paid_at) : null), ...info('vo_d_coloc', b.needs_roommate ? '✓' : null),
          ...info('vo_d_demandes', b.special_requests), ...info('vo_relance_le', b.reminder_sent_at ? jour(b.reminder_sent_at) : null).slice(0, 0), b.reminder_sent_at ? [el('dt', { texte: t('vo_relancer') }), el('dd', { texte: t('vo_relance_le', { d: jour(b.reminder_sent_at) }) })] : []),
        voyageurs.length ? el('div', { class: 'mka-cadre' }, el('table', { class: 'mka-table mka-table--donnees mka-table--empile' }, el('caption', { class: 'mka-cache', texte: t('vo_voyageurs') }),
          el('thead', {}, el('tr', {}, ...['#', t('vo_col_nom'), t('vo_col_email'), t('vo_col_tel'), t('vo_col_pays')].map(h => el('th', { scope: 'col', texte: h })))),
          el('tbody', {}, ...voyageurs.map(g => el('tr', {}, el('td', { texte: String(g.guest_number ?? '') }), el('th', { scope: 'row', texte: [g.first_name, g.last_name].filter(Boolean).join(' ') }),
            el('td', { 'data-libelle': t('vo_col_email'), texte: g.email || '—' }), el('td', { 'data-libelle': t('vo_col_tel'), texte: g.phone || '—' }), el('td', { 'data-libelle': t('vo_col_pays'), texte: g.country || '—' })))))) : null,
        lien, actions.length ? el('div', { class: 'mka-actions' }, ...actions) : null, err));
  }

  /* Relances groupées */
  const uneHeure = Date.now() - 3600 * 1000;
  const eligibles = (attente.bookings || []).filter(b => !b.reminder_sent_at && Date.parse(b.created_at) < uneHeure);
  const relances = eligibles.length ? el('section', { class: 'mka-section mka-carte mka-form-court' }, el('h2', { texte: t('vo_relances') }), el('p', { class: 'mka-aide', texte: t('vo_relances_aide', { n: eligibles.length }) }),
    action(t('vo_relancer_tout', { n: eligibles.length }), async () => {
      if (!window.confirm(t('vo_confirmer_relances', { n: eligibles.length }))) return;
      try { const r = await fonction('admin-send-reminder', { methode: 'POST', corps: {} }); await recharger(); annoncer(t('vo_ok_relances', { s: r.sent, t: r.total }), { ton: r.failed?.length ? 'erreur' : 'ok' }); } catch (e) { signaler(e, recharger); }
    }, 'mka-bt--principal')) : null;

  /* Colocations */
  const colocs = payees.filter(b => b.needs_roommate);
  const sectionColocs = el('section', { class: 'mka-section' }, el('h2', { texte: t('vo_colocs') }),
    colocs.length ? el('div', { class: 'mka-cadre' }, el('table', { class: 'mka-table mka-table--donnees mka-table--empile' },
      el('thead', {}, el('tr', {}, ...[t('vo_col_nom'), t('vo_sejour'), t('vo_chambre'), t('vo_col_email'), t('vo_col_tel'), t('vo_d_pays')].map(h => el('th', { scope: 'col', texte: h })))),
      el('tbody', {}, ...colocs.map(b => el('tr', {}, el('th', { scope: 'row', texte: [b.primary_first_name, b.primary_last_name].filter(Boolean).join(' ') }),
        el('td', { 'data-libelle': t('vo_sejour'), texte: SEJOURS[b.trip_id] || b.trip_id || '—' }), el('td', { 'data-libelle': t('vo_chambre'), texte: CHAMBRES[b.room_type] || b.room_type }),
        el('td', { 'data-libelle': t('vo_col_email'), texte: b.primary_email }), el('td', { 'data-libelle': t('vo_col_tel'), texte: b.primary_phone || '—' }), el('td', { 'data-libelle': t('vo_d_pays'), texte: b.primary_country || '—' })))))) : el('p', { class: 'mka-meta', texte: t('vo_colocs_vide') }));

  /* Liste d'intérêt */
  const contacts = interet.contacts || [];
  /* une personne inscrite plusieurs fois ne reçoit qu'un e-mail : le nombre annoncé compte les adresses */
  const adresses = new Set(contacts.map(x => String(x.email || '').toLowerCase().trim()).filter(Boolean)).size;
  const resInteret = el('div', { role: 'status' });
  async function envoyerInteret(emails) {
    const n = emails ? emails.length : adresses;
    if (!window.confirm(t('vo_confirmer_interet', { n }))) return;
    try {
      const r = await fonction('admin-trip-blast', { methode: 'POST', corps: { ...(emails ? { emails } : {}), envoi: crypto.randomUUID() } });
      const echecs = (r.failed || []).map(f => f.email);
      remplir(resInteret, el('p', { class: 'mka-note', texte: r.message || t('ve_envoye', { s: r.sent, t: r.total }) }),
        echecs.length ? action(t('vo_reessayer', { n: echecs.length }), () => envoyerInteret(echecs)) : null);
    } catch (e) { signaler(e); }
  }
  const errEssai = el('p', { class: 'mka-err', id: 'vo-essai-err', role: 'alert' });
  const resEssai = el('div', { role: 'status', 'data-vo-essai-resultat': true });
  const essai = champEssai({ prefixe: 'vo', erreur: errEssai, resultat: resEssai, annoncer, envoyer: a => fonction('admin-trip-blast', { methode: 'POST', corps: { test: a } }) });
  const sectionInteret = contacts.length ? el('section', { class: 'mka-section mka-carte mka-form-court mka-form-large' }, el('h2', { texte: t('vo_interet') }), el('p', { class: 'mka-aide', texte: t('vo_interet_aide', { n: contacts.length }) }),
    el('details', { class: 'mka-details' }, el('summary', { texte: t('vo_voir_contacts') }), el('ul', { class: 'mka-sc-liste' }, ...contacts.map(x => el('li', {}, el('span', { texte: [x.first_name, x.last_name].filter(Boolean).join(' ') || '—' }), el('span', { class: 'mka-meta', texte: x.email }))))),
    essai.champ, errEssai,
    el('div', { class: 'mka-actions' }, essai.bouton, action(t('vo_interet_envoyer', { n: adresses }), () => envoyerInteret(null), 'mka-bt--principal')), resEssai, resInteret) : null;

  const csv = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('vo_csv'), onclick: () => telechargerCsv(`reservations-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['ref', 'trip', 'room', 'status', 'balance_status', 'guest_number', 'first_name', 'last_name', 'email', 'phone', 'country', 'trip_total', 'paid', 'remaining', 'created_at'],
    ...resas.flatMap(b => { const c = comptes(b); const g = b.guests?.length ? b.guests : [{ guest_number: 1, first_name: b.primary_first_name, last_name: b.primary_last_name, email: b.primary_email, phone: b.primary_phone, country: b.primary_country }];
      return g.map(x => [b.booking_ref, b.trip_id, b.room_type, b.payment_status, b.balance_payment_status, x.guest_number, x.first_name, x.last_name, x.email, x.phone, x.country, c.total / 100, c.paye / 100, c.reste / 100, b.created_at]); }),
  ]) });

  remplir(main, el(titre, { texte: t('vo_titre') }), el('p', { class: 'mka-sous', texte: t('vo_intro') }),
    integre ? null : apercu(resas, id => {
      if (![...fSejour.options].some(o => o.value === id)) return;
      fSejour.value = id; filtrer();
      liste.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }),
    el('div', { class: 'mka-filtres' },
      el('div', { class: 'mka-champ' }, el('label', { for: 'vo-cherche', texte: t('vo_cherche') }), fCherche),
      sejours.length > 1 ? el('div', { class: 'mka-champ' }, el('label', { for: 'vo-sejour', texte: t('vo_sejour') }), fSejour) : null,
      el('div', { class: 'mka-champ' }, el('label', { for: 'vo-statut', texte: t('vo_statut') }), fStatut), csv),
    liste, relances, sectionColocs, sectionInteret);
  filtrer();
}

/** Tête de l'écran : l'argent. Une ligne de total (encaissé, à encaisser, non payées), puis par séjour une barre
 *  encaissé / à encaisser ; un séjour touché filtre la liste. Rien sans réservation. */
function apercu(resas, voirSejour) {
  if (!resas.length) return null;
  const somme = (l, f) => l.reduce((s, b) => s + f(b), 0);
  const aEncaisser = l => somme(l.filter(b => b.payment_status === 'paid'), b => comptes(b).reste);
  const nonPayees = resas.filter(b => b.payment_status !== 'paid').length;
  const parSejour = [...new Set(resas.map(b => b.trip_id).filter(Boolean))].map(id => {
    const l = resas.filter(b => b.trip_id === id);
    return { id, nom: SEJOURS[id] || id, l, paye: somme(l, b => comptes(b).paye), reste: aEncaisser(l), pers: somme(l, b => b.guest_count || 0) };
  }).sort((a, b) => b.paye + b.reste - (a.paye + a.reste));
  const ligne = s => {
    const part = s.paye + s.reste ? Math.round((s.paye / (s.paye + s.reste)) * 100) : 0;
    return el('li', {}, el('button', { type: 'button', class: 'mka-paie-bt', 'data-sejour': s.id, 'aria-label': nomme(t('vo_voir_sejour'), s.nom), onclick: () => voirSejour(s.id) },
      el('span', { class: 'mka-paie-n' }, el('span', { class: 'mka-paie-nom', texte: s.nom }),
        el('span', { class: 'mka-meta', texte: t(s.l.length === 1 ? 'vo_par_sejour_d1' : 'vo_par_sejour_d', { r: nombre(s.l.length), p: nombre(s.pers) }) })),
      el('span', { class: 'mka-paie-v' }, el('strong', { texte: dollars(s.paye) }), el('span', { class: 'mka-meta', texte: t('vo_reste_m', { m: dollars(s.reste) }) })),
      el('span', { class: 'mka-paie-barre', 'aria-hidden': 'true' }, el('i', { style: `width:${part}%` }))));
  };
  return blocApercu('voyages', el('section', { class: 'mka-carte mka-paie' },
    el('h2', { texte: t('vo_paiements') }),
    el('p', { class: 'mka-paie-total', 'data-vo-total': true },
      el('span', {}, el('strong', { texte: dollars(somme(resas, b => comptes(b).paye)) }), ' ', t('vo_encaisses')),
      el('span', {}, el('strong', { texte: dollars(aEncaisser(resas)) }), ' ', t('vo_a_encaisser')),
      nonPayees ? el('span', { class: 'mka-paie-alerte', texte: t(nonPayees === 1 ? 'vo_np_1' : 'vo_np_n', { n: nombre(nonPayees) }) }) : null),
    el('ul', { class: 'mka-paie-l', role: 'list' }, ...parSejour.map(ligne))));
}
