// Écran « Ventes » (propriétaire) : par soirée, commandes payées, remboursements Stripe, e-mail aux acheteurs, export CSV.
// Appelle sans les changer admin-event-content (liste des soirées), admin-event-orders, admin-issue-refund, admin-event-blast.
import { t, etendre } from './i18n.js';
import { champEssai } from './essai.js';
import { el, dollars, telechargerCsv, remplir } from './dom.js';

etendre({
  ventes: ['Ventes', 'Sales'],
  ve_titre: ['Ventes', 'Sales'],
  ve_intro: ['Choisissez une soirée : ses commandes, les remboursements et un e-mail à ses acheteurs.', 'Choose an event: its orders, refunds and an email to its buyers.'],
  ve_soiree: ['Soirée ou pass', 'Event or pass'], ve_choisir: ['Choisir', 'Choose'],
  ve_chargement: ['Chargement des commandes (lecture des remboursements chez Stripe)…', 'Loading orders (reading refunds from Stripe)…'],
  ve_commandes: ['Commandes payées', 'Paid orders'], ve_partielles: ['Pass complets : remboursement partiel', 'Full passes: partial refund'],
  ve_partielles_aide: ['Acheteurs d’un pass qui inclut cette soirée : le remboursement prévu est une partie du prix.', 'Buyers of a pass that includes this event: the planned refund is part of the price.'],
  ve_col_acheteur: ['Acheteur', 'Buyer'], ve_col_billets: ['Billets', 'Tickets'], ve_col_paye: ['Payé', 'Paid'], ve_col_rembourse: ['Remboursé', 'Refunded'], ve_col_date: ['Date', 'Date'], ve_col_action: ['Action', 'Action'],
  ve_aucune: ['Aucune commande payée pour cette soirée.', 'No paid order for this event.'],
  ve_rembourser: ['Rembourser', 'Refund'], ve_montant: ['Montant à rembourser ($)', 'Amount to refund ($)'],
  ve_confirmer_remb: ['Rembourser {m} à {n} ? L’argent repart tout de suite sur sa carte. Impossible d’annuler.', 'Refund {m} to {n}? The money goes back to their card right away. This cannot be undone.'],
  ve_rembourse_tout: ['Remboursé', 'Refunded'],
  ve_inconnu: ['Stripe n’a pas répondu : rechargez avant de rembourser.', 'Stripe did not answer: reload before refunding.'], ve_inconnu_court: ['?', '?'], ve_sans_paiement: ['Pas de paiement Stripe', 'No Stripe payment'],
  ve_err_montant: ['Montant refusé : entre 0,01 et {m}.', 'Amount refused: between 0.01 and {m}.'],
  ve_confirmer_billets: [' Ses billets pour cette soirée ne seront plus valables.', ' Their tickets for this event will no longer be valid.'],
  ve_ok_remb: ['{m} remboursés à {n}.', '{m} refunded to {n}.'],
  ve_resume: ['Commandes : {n} · encaissé : {p} · remboursé : {r}', 'Orders: {n} · collected: {p} · refunded: {r}'],
  ve_csv: ['Exporter en CSV', 'Export CSV'],
  ve_email: ['E-mail aux acheteurs', 'Email the buyers'],
  ve_dest: ['Destinataires : {n} (un e-mail par adresse)', 'Recipients: {n} (one email per address)'], ve_voir: ['Voir les destinataires', 'See recipients'],
  ve_copier: ['Copier les adresses', 'Copy addresses'], ve_copie: ['Adresses copiées.', 'Addresses copied.'],
  ve_objet: ['Objet', 'Subject'], ve_message: ['Message', 'Message'],
  ve_message_aide: ['Texte simple. {name} est remplacé par le prénom de chaque acheteur.', 'Plain text. {name} is replaced by each buyer’s first name.'],
  ve_envoyer: ['Envoyer aux acheteurs', 'Send to the buyers'],
  ve_confirmer_envoi: ['Envoyer cet e-mail à {n} personnes ? Impossible d’annuler.', 'Send this email to {n} people? This cannot be undone.'],
  ve_err_email: ['Écrivez un objet et un message.', 'Write a subject and a message.'],
  ve_envoye: ['Envoyé à {s} sur {t}.', 'Sent to {s} of {t}.'], ve_echecs: ['Pas envoyé à : {l}', 'Not sent to: {l}'],
  ve_aucun_dest: ['Aucun acheteur avec une adresse e-mail.', 'No buyer with an email address.'],
});

const remboursable = o => Math.max(0, (o.amount_total || 0) - (o.amountRefunded || 0));
const prevu = o => Math.max(0, Math.min(remboursable(o), (o.refundAmount ?? o.amount_total ?? 0) - (o.amountRefunded || 0)));
const jour = iso => (iso ? new Date(iso).toLocaleDateString('en-CA') : '');

export async function afficherVentes(main, { fonction, annoncer, signaler }) {
  main.className = 'ad-main ad-main--large';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('ve_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let soirees;
  try { soirees = (await fonction('admin-event-content')).events; } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, () => afficherVentes(main, { fonction, annoncer, signaler })); }
  main.removeAttribute('aria-busy');
  const choix = el('select', { id: 've-soiree' }, el('option', { value: '', texte: t('ve_choisir') }), ...soirees.map(s => el('option', { value: s.id, texte: [s.name, s.date].filter(Boolean).join(' · ') })));
  const zone = el('div', { 'data-ve-zone': true });
  choix.addEventListener('change', () => { if (choix.value) charger(choix.value); else zone.replaceChildren(); });
  remplir(main, el('h1', { texte: t('ve_titre') }), el('p', { class: 'ad-sous', texte: t('ve_intro') }),
    el('div', { class: 'ad-champ ad-champ--court' }, el('label', { for: 've-soiree', texte: t('ve_soiree') }), choix), zone);

  async function charger(id) {
    zone.setAttribute('aria-busy', 'true');
    remplir(zone, el('p', { class: 'ad-sous', texte: t('ve_chargement') }));
    let commandes, acheteurs;
    try {
      [commandes, acheteurs] = await Promise.all([fonction('admin-event-orders', { query: '?eventId=' + encodeURIComponent(id) }), fonction('admin-event-blast', { query: '?eventId=' + encodeURIComponent(id) })]);
    } catch (e) { if (choix.value !== id) return; zone.removeAttribute('aria-busy'); zone.replaceChildren(); return signaler(e, () => charger(id)); }
    zone.removeAttribute('aria-busy');
    if (choix.value !== id) return;
    const toutes = [...commandes.fullRefundOrders, ...commandes.partialRefundOrders];
    const resume = el('p', { class: 'ad-meta-ligne', 'data-ve-resume': true });
    const majResume = () => { resume.textContent = t('ve_resume', { n: commandes.fullRefundOrders.length, p: dollars(commandes.fullRefundOrders.reduce((s, o) => s + (o.amount_total || 0), 0)), r: dollars(toutes.reduce((s, o) => s + (o.amountRefunded || 0), 0)) }); };
    majResume();
    const csv = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('ve_csv'), onclick: () => telechargerCsv(`ventes-${id}.csv`, [
      ['order', 'name', 'email', 'tickets', 'quantity', 'paid', 'refunded', 'purchased_at', 'type'],
      ...toutes.map(o => [o.id, o.customer_name, o.customer_email, o.ticket_tier_summary || o.packageName || '', o.quantity, (o.amount_total || 0) / 100, o.refundStatusUnknown ? '?' : (o.amountRefunded || 0) / 100, o.purchased_at, o.refundType]),
    ]) });
    remplir(zone, 
      el('div', { class: 'ad-entete-section' }, resume, csv),
      section(t('ve_commandes'), null, commandes.fullRefundOrders, majResume),
      commandes.partialRefundOrders.length ? section(t('ve_partielles'), t('ve_partielles_aide'), commandes.partialRefundOrders, majResume) : null,
      blocEmail(id, acheteurs.buyers || []));
  }

  function section(titre, aide, commandes, majResume) {
    const lignes = commandes.map(o => ligne(o, majResume));
    return el('section', { class: 'ad-section' }, el('h2', { texte: titre }), aide ? el('p', { class: 'ad-aide', texte: aide }) : null,
      el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--donnees ad-table--empile' },
        el('thead', {}, el('tr', {}, ...['ve_col_acheteur', 've_col_billets', 've_col_paye', 've_col_rembourse', 've_col_date', 've_col_action'].map(k => el('th', { scope: 'col', texte: t(k) })))),
        el('tbody', {}, ...(lignes.length ? lignes : [el('tr', {}, el('td', { class: 'ad-vide', colspan: 6, texte: t('ve_aucune') }))])))));
  }

  function ligne(o, majResume) {
    const id = 've-' + String(o.id).replace(/[^a-z0-9]/gi, '');
    const rembourse = el('td', { 'data-libelle': t('ve_col_rembourse') });
    const action = el('td', {});
    const err = el('p', { class: 'ad-err', id: id + '-err', role: 'alert' });
    function dessiner() {
      rembourse.textContent = o.refundStatusUnknown ? t('ve_inconnu_court') : o.amountRefunded ? dollars(o.amountRefunded) : '—';
      if (!o.stripe_payment_intent_id) return remplir(action, el('span', { class: 'ad-meta', texte: t('ve_sans_paiement') }));
      if (o.refundStatusUnknown) return remplir(action, el('span', { class: 'ad-meta', texte: t('ve_inconnu') }));
      if (!remboursable(o)) return remplir(action, el('span', { class: 'ad-statut ad-statut--publie', texte: t('ve_rembourse_tout') }));
      const montant = el('input', { id: id + '-m', type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal', max: (remboursable(o) / 100).toFixed(2), value: (prevu(o) / 100).toFixed(2), 'aria-describedby': id + '-err' });
      montant.addEventListener('input', () => { err.textContent = ''; });
      const bt = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-ve-rembourser': o.id, texte: t('ve_rembourser'), onclick: async () => {
        const c = Math.round(Number(montant.value) * 100);
        if (!Number.isInteger(c) || c < 1 || c > remboursable(o)) { err.textContent = t('ve_err_montant', { m: dollars(remboursable(o)) }); montant.focus(); return; }
        const nom = o.customer_name || o.customer_email || t('ve_col_acheteur');
        const annule = c >= prevu(o); // montant prévu rendu en entier : les billets de la soirée sont annulés
        if (!window.confirm(t('ve_confirmer_remb', { m: dollars(c), n: nom }) + (annule ? t('ve_confirmer_billets') : ''))) return;
        bt.disabled = true;
        try {
          const r = await fonction('admin-issue-refund', { methode: 'POST', corps: { paymentIntentId: o.stripe_payment_intent_id, amount: c, ...(annule ? { ticketId: choix.value } : {}) } });
          o.amountRefunded = (o.amountRefunded || 0) + (r.amount || c);
          annoncer(t('ve_ok_remb', { m: dollars(r.amount || c), n: nom }), { ton: 'ok' });
          dessiner(); majResume();
        } catch (e) { bt.disabled = false; err.textContent = e.corps?.error || t('err_reseau'); }
      } });
      remplir(action, el('div', { class: 'ad-actions' }, el('label', { class: 'ad-cache', for: id + '-m', texte: t('ve_montant') }), montant, bt), err);
    }
    dessiner();
    return el('tr', { 'data-commande': o.id },
      el('th', { scope: 'row' }, el('span', { texte: o.customer_name || '—' }), el('span', { class: 'ad-ligne-sous ad-ligne-sous--toujours', texte: o.customer_email || '' })),
      el('td', { 'data-libelle': t('ve_col_billets'), texte: [o.packageName || o.ticket_tier_summary, o.quantity ? '× ' + o.quantity : null].filter(Boolean).join(' ') }),
      el('td', { 'data-libelle': t('ve_col_paye'), texte: dollars(o.amount_total) }),
      rembourse,
      el('td', { 'data-libelle': t('ve_col_date'), texte: jour(o.purchased_at) }),
      action);
  }

  function blocEmail(id, acheteurs) {
    const res = el('div', { 'data-ve-resultat': true, role: 'status' });
    const err = el('p', { class: 'ad-err', id: 've-email-err', role: 'alert' });
    const objet = el('input', { id: 've-objet', maxlength: 200, 'aria-describedby': 've-email-err' });
    const message = el('textarea', { id: 've-message', rows: 8, 'aria-describedby': 've-message-aide ve-email-err' });
    for (const x of [objet, message]) x.addEventListener('input', () => { err.textContent = ''; });
    const essai = champEssai({ prefixe: 've', erreur: err, resultat: res, annoncer,
      avant: () => { if (objet.value.trim() && message.value.trim()) return true; err.textContent = t('ve_err_email'); (objet.value.trim() ? message : objet).focus(); return false; },
      envoyer: a => fonction('admin-event-blast', { methode: 'POST', query: '?eventId=' + encodeURIComponent(id), corps: { eventId: id, subject: objet.value.trim(), body: message.value, test: a } }) });
    const liste = el('details', { class: 'ad-details' }, el('summary', { texte: t('ve_voir') }),
      el('ul', { class: 'ad-sc-liste' }, ...acheteurs.map(a => el('li', {}, el('span', { texte: a.name || '—' }), el('span', { class: 'ad-meta', texte: a.email })))),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('ve_copier'), onclick: async () => { try { await navigator.clipboard.writeText(acheteurs.map(a => a.email).join(', ')); annoncer(t('ve_copie'), { ton: 'ok' }); } catch { annoncer(t('err_reseau'), { ton: 'erreur' }); } } }));
    const envoyer = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ve-envoyer': true, disabled: !acheteurs.length, texte: t('ve_envoyer'), onclick: async () => {
      if (!objet.value.trim() || !message.value.trim()) { err.textContent = t('ve_err_email'); (objet.value.trim() ? message : objet).focus(); return; }
      if (!window.confirm(t('ve_confirmer_envoi', { n: acheteurs.length }))) return;
      envoyer.disabled = true;
      try {
        const r = await fonction('admin-event-blast', { methode: 'POST', query: '?eventId=' + encodeURIComponent(id), corps: { eventId: id, subject: objet.value.trim(), body: message.value, envoi: crypto.randomUUID() } });
        remplir(res, el('p', { class: 'ad-note', texte: r.message || t('ve_envoye', { s: r.sent, t: r.total }) }), r.failed?.length ? el('p', { class: 'ad-err', texte: t('ve_echecs', { l: r.failed.map(f => f.email).join(', ') }) }) : null);
        annoncer(t('ve_envoye', { s: r.sent ?? 0, t: r.total ?? 0 }), { ton: r.failed?.length ? 'erreur' : 'ok' });
      } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); } finally { envoyer.disabled = !acheteurs.length; }
    } });
    return el('section', { class: 'ad-section ad-carte ad-form-court ad-form-large' }, el('h2', { texte: t('ve_email') }),
      el('p', { class: 'ad-meta', 'data-ve-dest': true, texte: acheteurs.length ? t('ve_dest', { n: acheteurs.length }) : t('ve_aucun_dest') }), acheteurs.length ? liste : null,
      el('div', { class: 'ad-champ' }, el('label', { for: 've-objet', texte: t('ve_objet') }), objet),
      el('div', { class: 'ad-champ' }, el('label', { for: 've-message', texte: t('ve_message') }), message, el('p', { class: 'ad-aide', id: 've-message-aide', texte: t('ve_message_aide') })),
      essai.champ,
      err, el('div', { class: 'ad-actions' }, essai.bouton, envoyer), res);
  }
}
