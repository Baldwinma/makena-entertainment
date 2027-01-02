// Ventes : le détail d'une soirée. Commandes payées avec remboursement (montant confirmé, une seule opération par clic),
// export CSV, puis e-mail aux acheteurs (essai avant l'envoi). Sert au panneau d'une soirée et à la vue simple de secours.
// Appelle sans les changer admin-event-orders, admin-issue-refund et admin-event-blast.
import { t, etendre, nomme, langue } from './i18n.js';
import { champEssai } from './essai.js';
import { resteSoiree } from './ventes-dash-calc.js';
import { el, dollars, telechargerCsv, remplir, squelette, pourChercher } from './dom.js';

etendre({
  ve_change: ['Cette commande a déjà été remboursée de {m} entre-temps. Rien n’a été remboursé : vérifiez le montant.', 'This order was already refunded {m} in the meantime. Nothing was refunded: check the amount.'],
  ve_trace: ['{m} par {p}, le {d}', '{m} by {p}, {d}'],
  ve_ok_alerte: ['{m} remboursés à {n}, mais attention : {a}', '{m} refunded to {n}, but note: {a}'],
  ve_chargement: ['Chargement des commandes (lecture des remboursements chez Stripe)…', 'Loading orders (reading refunds from Stripe)…'],
  ve_commandes: ['Commandes payées', 'Paid orders'],
  ve_partielles: ['Pass et paniers de plusieurs soirées : remboursement partiel', 'Passes and multi-event orders: partial refund'],
  ve_partielles_aide: ['Ils ont payé cette soirée avec d’autres : le montant prévu est seulement sa part du prix.', 'They paid for this event along with others: the planned refund is only its share of the price.'],
  ve_col_acheteur: ['Acheteur', 'Buyer'],
  ve_chercher: ['Chercher un acheteur', 'Find a buyer'],
  ve_aucun_resultat: ['Aucun acheteur ne correspond.', 'No buyer matches.'],
  ve_aucune: ['Aucune commande payée pour cette soirée.', 'No paid order for this event.'],
  ve_rembourser: ['Rembourser', 'Refund'],
  ve_rembourser_m: ['Rembourser ce montant', 'Refund this amount'],
  ve_montant: ['Montant à rembourser ({d})', 'Amount to refund ({d})'],
  ve_confirmer_remb: ['Rembourser {m} à {n} ? L’argent repart tout de suite sur sa carte. Impossible d’annuler.', 'Refund {m} to {n}? The money goes back to their card right away. This cannot be undone.'],
  ve_rembourse_tout: ['Remboursé', 'Refunded'],
  ve_rembourse_m: ['Remboursé {m}', 'Refunded {m}'],
  ve_inconnu: ['Stripe n’a pas répondu : rechargez avant de rembourser.', 'Stripe did not answer: reload before refunding.'],
  ve_fois_suite: ['Payée en plusieurs fois : il restera {m} à rendre dans Stripe, sur un autre paiement de ce client.', 'Paid in installments: {m} will still be owed, to refund in Stripe on another payment from this customer.'],
  ve_sans_paiement: ['Pas de paiement Stripe', 'No Stripe payment'],
  ve_err_montant: ['Montant refusé : entre 0,01 et {m}.', 'Amount refused: between 0.01 and {m}.'],
  ve_confirmer_billets: [' Ses billets pour cette soirée ne seront plus valables.', ' Their tickets for this event will no longer be valid.'],
  ve_ok_remb: ['{m} remboursés à {n}.', '{m} refunded to {n}.'],
  ve_resume: ['Commandes : {n} · encaissé : {p} · remboursé : {r}', 'Orders: {n} · collected: {p} · refunded: {r}'],
  ve_csv: ['Exporter en CSV', 'Export CSV'],
  ve_email: ['E-mail aux acheteurs', 'Email the buyers'],
  ve_dest: ['Destinataires : {n} (un e-mail par adresse)', 'Recipients: {n} (one email per address)'],
  ve_voir: ['Voir les destinataires', 'See recipients'],
  ve_copier: ['Copier les adresses', 'Copy addresses'],
  ve_copie: ['Adresses copiées.', 'Addresses copied.'],
  ve_objet: ['Objet', 'Subject'],
  ve_message: ['Message', 'Message'],
  ve_message_aide: ['Texte simple. {name} est remplacé par le prénom de chaque acheteur.', 'Plain text. {name} is replaced by each buyer’s first name.'],
  ve_envoyer: ['Envoyer aux acheteurs', 'Send to the buyers'],
  ve_confirmer_envoi: ['Envoyer cet e-mail à {n} personnes ? Impossible d’annuler.', 'Send this email to {n} people? This cannot be undone.'],
  ve_err_email: ['Écrivez un objet et un message.', 'Write a subject and a message.'],
  ve_envoye: ['Envoyé à {s} sur {t}.', 'Sent to {s} of {t}.'],
  ve_echecs: ['Pas envoyé à : {l}', 'Not sent to: {l}'],
  ve_aucun_dest: ['Aucun acheteur avec une adresse e-mail.', 'No buyer with an email address.'],
});

const remboursable = o => Math.max(0, (o.amount_total || 0) - (o.amountRefunded || 0));
const jour = iso => (iso ? new Date(iso).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
/* montant dans la monnaie payée (dollar par défaut) */
const montant2 = (c, devise) => (String(devise || 'usd').toLowerCase() === 'eur' ? (Number(c || 0) / 100).toLocaleString(langue === 'en' ? 'en-US' : 'fr-FR', { style: 'currency', currency: 'EUR' }) : dollars(c));
/* somme par monnaie : une soirée peut avoir été payée en euros et en dollars */
function sommeDe(commandes, champ) {
  const s = {};
  for (const o of commandes) { const d = String(o.currency || 'usd').toLowerCase(); s[d] = (s[d] || 0) + (o[champ] || 0); }
  const l = Object.entries(s).filter(([, v]) => v);
  return l.length ? l.map(([d, v]) => montant2(v, d)).join(' + ') : montant2(0, commandes[0]?.currency);
}

/** Deux blocs indépendants : commandes(zone, id, email) et email(zone, id). surChangement : prévenu après un remboursement. */
export function detailSoiree({ fonction, annoncer, signaler, surChangement = () => {} }) {
  /* lit et remplit une zone ; une réponse arrivée après un autre choix est ignorée */
  async function lire(zone, id, nom, montrer) {
    zone.dataset.veId = id;
    zone.setAttribute('aria-busy', 'true');
    remplir(zone, squelette(t('ve_chargement'), 'court'));
    let r;
    try { r = await fonction(nom, { query: '?eventId=' + encodeURIComponent(id) }); } catch (e) {
      if (zone.dataset.veId !== id) return;
      zone.removeAttribute('aria-busy'); zone.replaceChildren();
      signaler(e, () => lire(zone, id, nom, montrer));
      return;
    }
    if (zone.dataset.veId !== id) return;
    zone.removeAttribute('aria-busy');
    montrer(r);
  }

  const commandes = (zone, id, chercher = '') => lire(zone, id, 'admin-event-orders', r => {
    const completes = r.fullRefundOrders || [], partielles = r.partialRefundOrders || [], toutes = [...completes, ...partielles];
    const resume = el('p', { class: 'mka-meta-ligne', 'data-ve-resume': true });
    const majResume = () => { resume.textContent = t('ve_resume', { n: completes.length, p: sommeDe(completes, 'amount_total'), r: sommeDe(toutes, 'amountRefunded') }); };
    majResume();
    const csv = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('ve_csv'), onclick: () => telechargerCsv(`ventes-${id}.csv`, [
      ['order', 'name', 'email', 'tickets', 'quantity', 'paid', 'refunded', 'purchased_at', 'type'],
      ...toutes.map(o => [o.id, o.customer_name, o.customer_email, o.ticket_tier_summary || o.packageName || '', o.quantity, (o.amount_total || 0) / 100, o.refundStatusUnknown ? '?' : (o.amountRefunded || 0) / 100, o.purchased_at, o.refundType]),
    ]) });
    const recherche = toutes.length > 5 ? champRecherche() : null;
    const listes = [liste(id, t('ve_commandes'), null, completes, majResume)];
    if (partielles.length) listes.push(liste(id, t('ve_partielles'), t('ve_partielles_aide'), partielles, majResume));
    if (recherche) recherche.relier(listes);
    remplir(zone, el('div', { class: 'mka-entete-section' }, resume, csv), recherche?.champ, ...listes.map(l => l.bloc));
    /* ouvert depuis une commande : la liste est filtrée sur son client */
    if (chercher && recherche) { const q = zone.querySelector('#ve-chercher'); q.value = chercher; q.dispatchEvent(new Event('input')); }
  });

  const email = (zone, id) => lire(zone, id, 'admin-event-blast', r => remplir(zone, blocEmail(id, r.buyers || [])));

  function champRecherche() {
    const entree = el('input', { id: 've-chercher', type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
    let cibles = [];
    entree.addEventListener('input', () => { const q = pourChercher(entree.value.trim()); for (const l of cibles) l.filtrer(q); });
    return { champ: el('div', { class: 'mka-champ mka-champ--court mka-ve-chercher' }, el('label', { for: 've-chercher', texte: t('ve_chercher') }), entree), relier: l => { cibles = l; } };
  }

  function liste(id_soiree, titre, aide, commandes, majResume) {
    const items = commandes.map(o => ligne(o, majResume, id_soiree));
    const aucun = el('li', { class: 'mka-vide mka-cmd-vide', hidden: true, texte: t('ve_aucun_resultat') });
    const ul = el('ul', { class: 'mka-cmds', role: 'list' }, ...(items.length ? [...items, aucun] : [el('li', { class: 'mka-vide mka-cmd-vide', texte: t('ve_aucune') })]));
    const bloc = el('section', { class: 'mka-ve-liste' }, el('h3', { texte: `${titre} · ${commandes.length}` }), aide ? el('p', { class: 'mka-aide', texte: aide }) : null, ul);
    return { bloc, filtrer: q => {
      let n = 0;
      commandes.forEach((o, i) => { const ok = !q || pourChercher(`${o.customer_name || ''} ${o.customer_email || ''}`).includes(q); items[i].hidden = !ok; if (ok) n++; });
      aucun.hidden = !items.length || n > 0;
    } };
  }

  function ligne(o, majResume, id_soiree) {
    const symbole = String(o.currency || 'usd').toLowerCase() === 'eur' ? '€' : '$';
    const prix = c => montant2(c, o.currency);
    const id = 've-' + String(o.id).replace(/[^a-z0-9]/gi, '');
    const etat = el('span', { class: 'mka-cmd-etat' });
    const action = el('div', { class: 'mka-cmd-action' });
    const panneau = el('div', { class: 'mka-cmd-remb', id: id + '-p', hidden: true });
    const err = el('p', { class: 'mka-err', id: id + '-err', role: 'alert' });
    let ouvert = false, operation = crypto.randomUUID();
    function dessiner() {
      etat.replaceChildren();
      if (o.refundStatusUnknown) etat.append(el('span', { class: 'mka-statut', texte: t('ve_rembourse_m', { m: '?' }) }), el('span', { class: 'mka-meta', texte: t('ve_inconnu') }));
      else if (!o.stripe_payment_intent_id) etat.append(el('span', { class: 'mka-meta', texte: t('ve_sans_paiement') }));
      else if (!remboursable(o)) etat.append(el('span', { class: 'mka-statut mka-statut--publie', texte: t('ve_rembourse_tout') }));
      else if (o.amountRefunded) etat.append(el('span', { class: 'mka-statut', texte: t('ve_rembourse_m', { m: prix(o.amountRefunded) }) }));
      if (!o.stripe_payment_intent_id || o.refundStatusUnknown || !remboursable(o)) { ouvert = false; action.replaceChildren(); panneau.hidden = true; panneau.replaceChildren(); return; }
      const bascule = el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-ve-ouvrir': o.id, 'aria-expanded': String(ouvert), 'aria-controls': id + '-p', texte: t('ve_rembourser'),
        onclick: () => { ouvert = !ouvert; bascule.setAttribute('aria-expanded', String(ouvert)); panneau.hidden = !ouvert; if (ouvert) panneau.querySelector('input')?.focus(); } });
      remplir(action, bascule);
      const montant = el('input', { id: id + '-m', type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal', max: (remboursable(o) / 100).toFixed(2), value: (resteSoiree(o, id_soiree) / 100).toFixed(2), 'aria-describedby': id + '-err' });
      montant.addEventListener('input', () => { err.textContent = ''; });
      const bt = el('button', { type: 'button', class: 'mka-bt mka-bt--petit mka-bt--danger', 'data-ve-rembourser': o.id, texte: t('ve_rembourser_m'), onclick: async () => {
        const c = Math.round(Number(montant.value) * 100);
        if (!Number.isInteger(c) || c < 1 || c > remboursable(o)) { err.textContent = t('ve_err_montant', { m: prix(remboursable(o)) }); montant.focus(); return; }
        const nom = o.customer_name || o.customer_email || t('ve_col_acheteur');
        const annule = c >= resteSoiree(o, id_soiree); // montant prévu rendu en entier : les billets de la soirée sont annulés
        if (!window.confirm(t('ve_confirmer_remb', { m: prix(c), n: nom }) + (annule ? t('ve_confirmer_billets') : ''))) return;
        bt.disabled = true;
        try {
          const r = await fonction('admin-issue-refund', { methode: 'POST', corps: { paymentIntentId: o.stripe_payment_intent_id, amount: c, deja: o.amountRefunded || 0, operation, ...(annule ? { ticketId: id_soiree } : {}) } });
          operation = crypto.randomUUID();
          surChangement();
          o.amountRefunded = (o.amountRefunded || 0) + (r.amount || c);
          if (r.trace) { o.remboursements = [...(o.remboursements || []), r.trace]; dessinerTraces(); }
          if (r.warning) annoncer(t('ve_ok_alerte', { m: prix(r.amount || c), n: nom, a: r.warning }), { ton: 'erreur' });
          else annoncer(t('ve_ok_remb', { m: prix(r.amount || c), n: nom }), { ton: 'ok' });
          dessiner(); majResume();
          (action.querySelector('button') || etat).focus?.();
        } catch (e) {
          bt.disabled = false;
          /* réponse reçue : le prochain essai est une autre opération ; réseau coupé : la même, Stripe ne la fait qu'une fois */
          if (e.statut) operation = crypto.randomUUID();
          if (e.statut === 409 && Number.isInteger(e.corps?.dejaRembourse)) {
            o.amountRefunded = e.corps.dejaRembourse;
            dessiner(); majResume();
            annoncer(t('ve_change', { m: prix(o.amountRefunded) }), { ton: 'erreur' });
            return;
          }
          err.textContent = e.corps?.error || t('err_reseau');
        }
      } });
      remplir(panneau, el('div', { class: 'mka-champ' }, el('label', { for: id + '-m', texte: t('ve_montant', { d: symbole }) }), el('div', { class: 'mka-actions' }, montant, bt)), o.foisSuite ? el('p', { class: 'mka-aide', 'data-ve-fois': true, texte: t('ve_fois_suite', { m: prix(o.foisSuite) }) }) : null, err);
      panneau.hidden = !ouvert;
    }
    const traces = el('div');
    const dessinerTraces = () => remplir(traces, ...(o.remboursements || []).map(r => el('p', { class: 'mka-cmd-sous', 'data-ve-trace': true, texte: nomme(t('ve_rembourse_tout'), t('ve_trace', { m: prix(r.montant), p: r.par, d: jour(r.le) })) })));
    dessiner(); dessinerTraces();
    const billets = [o.packageName || o.ticket_tier_summary, o.quantity ? '× ' + o.quantity : null].filter(Boolean).join(' ');
    return el('li', { class: 'mka-cmd', 'data-commande': o.id },
      el('div', { class: 'mka-cmd-l' },
        el('p', { class: 'mka-cmd-nom' }, el('span', { texte: o.customer_name || '—' }), el('span', { class: 'mka-cmd-mail', texte: o.customer_email || '' })),
        el('p', { class: 'mka-cmd-sous', texte: [billets, jour(o.purchased_at)].filter(Boolean).join(' · ') }),
        traces),
      el('div', { class: 'mka-cmd-r' }, el('p', { class: 'mka-cmd-montant', texte: prix(o.amount_total) }), etat),
      action, panneau);
  }

  function blocEmail(id, acheteurs) {
    const res = el('div', { 'data-ve-resultat': true, role: 'status' });
    const err = el('p', { class: 'mka-err', id: 've-email-err', role: 'alert' });
    const objet = el('input', { id: 've-objet', maxlength: 200, 'aria-describedby': 've-email-err' });
    const message = el('textarea', { id: 've-message', rows: 8, 'aria-describedby': 've-message-aide ve-email-err' });
    for (const x of [objet, message]) x.addEventListener('input', () => { err.textContent = ''; });
    const essai = champEssai({ prefixe: 've', erreur: err, resultat: res, annoncer, contenu: () => objet.value.trim() + '\n' + message.value,
      avant: () => { if (objet.value.trim() && message.value.trim()) return true; err.textContent = t('ve_err_email'); (objet.value.trim() ? message : objet).focus(); return false; },
      envoyer: a => fonction('admin-event-blast', { methode: 'POST', query: '?eventId=' + encodeURIComponent(id), corps: { eventId: id, subject: objet.value.trim(), body: message.value, test: a } }) });
    const liste = el('details', { class: 'mka-details' }, el('summary', { texte: t('ve_voir') }),
      el('ul', { class: 'mka-sc-liste' }, ...acheteurs.map(a => el('li', {}, el('span', { texte: a.name || '—' }), el('span', { class: 'mka-meta', texte: a.email })))),
      el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('ve_copier'), onclick: async () => { try { await navigator.clipboard.writeText(acheteurs.map(a => a.email).join(', ')); annoncer(t('ve_copie'), { ton: 'ok' }); } catch { annoncer(t('err_reseau'), { ton: 'erreur' }); } } }));
    /* même identifiant tant que l'envoi n'est pas entièrement passé : recliquer après une coupure n'écrit pas deux fois à la même personne */
    let envoi = crypto.randomUUID();
    const envoyer = el('button', { type: 'button', class: 'mka-bt mka-bt--principal', 'data-ve-envoyer': true, disabled: !acheteurs.length, texte: t('ve_envoyer'), onclick: async () => {
      if (!objet.value.trim() || !message.value.trim()) { err.textContent = t('ve_err_email'); (objet.value.trim() ? message : objet).focus(); return; }
      if (!essai.fait()) return;
      if (!window.confirm(t('ve_confirmer_envoi', { n: acheteurs.length }))) return;
      envoyer.disabled = true;
      try {
        const r = await fonction('admin-event-blast', { methode: 'POST', query: '?eventId=' + encodeURIComponent(id), corps: { eventId: id, subject: objet.value.trim(), body: message.value, envoi } });
        if (!r.failed?.length) envoi = crypto.randomUUID();
        remplir(res, el('p', { class: 'mka-note', texte: r.message || t('ve_envoye', { s: r.sent, t: r.total }) }), r.failed?.length ? el('p', { class: 'mka-err', texte: t('ve_echecs', { l: r.failed.map(f => f.email).join(', ') }) }) : null);
        annoncer(t('ve_envoye', { s: r.sent ?? 0, t: r.total ?? 0 }), { ton: r.failed?.length ? 'erreur' : 'ok' });
      } catch (e) { err.textContent = e.corps?.error || t('err_reseau'); } finally { envoyer.disabled = !acheteurs.length; }
    } });
    return el('section', { class: 'mka-section mka-carte mka-form-court mka-form-large' }, el('h3', { texte: t('ve_email') }),
      el('p', { class: 'mka-meta', 'data-ve-dest': true, texte: acheteurs.length ? t('ve_dest', { n: acheteurs.length }) : t('ve_aucun_dest') }), acheteurs.length ? liste : null,
      el('div', { class: 'mka-champ' }, el('label', { for: 've-objet', texte: t('ve_objet') }), objet),
      el('div', { class: 'mka-champ' }, el('label', { for: 've-message', texte: t('ve_message') }), message, el('p', { class: 'mka-aide', id: 've-message-aide', texte: t('ve_message_aide') })),
      essai.champ,
      err, el('div', { class: 'mka-actions' }, essai.bouton, envoyer), res);
  }

  return { commandes, email };
}
