// Écran « Ventes » (propriétaire) : d'abord la vue d'ensemble (chiffres clés, ventes par jour, classement des soirées,
// dernières commandes), puis le détail d'une soirée : commandes en liste compacte, remboursement déplié à la demande,
// e-mail aux acheteurs, export CSV.
// Appelle admin-sales-summary (vue d'ensemble) et, sans les changer, admin-event-content, admin-event-orders,
// admin-issue-refund, admin-event-blast.
import { t, etendre } from './i18n.js';
import { champEssai } from './essai.js';
import { el, dollars, telechargerCsv, remplir, squelette } from './dom.js';
import { tuiles, histogramme, classement } from './apercu.js';
import { tableauVentes } from './ventes-tableau.js';

etendre({
  ve_nouvelles: ['De nouvelles ventes sont arrivées.', 'New sales came in.'], ve_actualiser: ['Actualiser', 'Refresh'],
  ve_ancien: ['Chiffres de votre dernière visite : la mise à jour n’a pas abouti.', 'Figures from your last visit: the update failed.'],
  ve_change: ['Cette commande a déjà été remboursée de {m} entre-temps. Rien n’a été remboursé : vérifiez le montant.', 'This order was already refunded {m} in the meantime. Nothing was refunded: check the amount.'],
  ve_trace: ['{m} par {p}, le {d}', '{m} by {p}, {d}'],
  ve_ok_alerte: ['{m} remboursés à {n}, mais attention : {a}', '{m} refunded to {n}, but note: {a}'],
  ve_titre: ['Ventes', 'Sales'],
  ve_intro: ['Toutes les ventes, soirées, pass et group trips, puis le détail d’une soirée et les réservations de voyages.', 'All sales, events, passes and group trips, then one event in detail and the trip bookings.'],
  ve_apercu: ['Vue d’ensemble', 'Overview'],
  ve_apercu_err: ['Vue d’ensemble indisponible pour le moment.', 'Overview unavailable right now.'],
  ve_t_encaisse: ['Encaissé', 'Collected'], ve_t_commandes: ['Commandes', 'Orders'], ve_t_billets: ['Billets vendus', 'Tickets sold'],
  ve_t_panier: ['Panier moyen', 'Average order'], ve_t_acheteurs: ['Acheteurs', 'Buyers'],
  ve_t_30: ['30 j : {m}', '30 d: {m}'],
  ve_t_evol: ['{p} · 30 j : {m}', '{p} · 30 d: {m}'],
  ve_brut: ['Montants payés, avant remboursements. Les remboursements se lisent dans le détail d’une soirée.', 'Amounts paid, before refunds. Refunds show in an event’s detail.'],
  ve_histo: ['Encaissé par jour · 30 jours', 'Collected per day · 30 days'],
  ve_histo_resume: ['Encaissé par jour sur 30 jours : {m} au total, meilleur jour {j} avec {b}.', 'Collected per day over 30 days: {m} in total, best day {j} with {b}.'],
  ve_histo_vide: ['Encaissé par jour sur 30 jours : aucune vente.', 'Collected per day over 30 days: no sales.'],
  ve_histo_voir: ['Voir les chiffres par jour', 'See the daily figures'], ve_col_jour: ['Jour', 'Day'], ve_col_montant: ['Encaissé', 'Collected'],
  ve_classement: ['Par soirée', 'By event'], ve_classement_vide: ['Aucune vente pour l’instant.', 'No sales yet.'],
  ve_classement_d: ['{c} commandes · {b} billets', '{c} orders · {b} tickets'],
  ve_ouvrir_detail: ['Ouvrir le détail', 'Open the detail'],
  ve_recentes: ['Dernières commandes', 'Latest orders'],
  ve_detail: ['Détail d’une soirée', 'Event detail'], ve_o_soiree: ['Une soirée', 'One event'], ve_o_voyages: ['Voyages', 'Trips'], ve_o_listes: ['Listes', 'Lists'],
  ve_soiree: ['Soirée ou pass', 'Event or pass'], ve_choisir: ['Choisir', 'Choose'],
  ve_chargement: ['Chargement des commandes (lecture des remboursements chez Stripe)…', 'Loading orders (reading refunds from Stripe)…'],
  ve_commandes: ['Commandes payées', 'Paid orders'], ve_partielles: ['Pass complets : remboursement partiel', 'Full passes: partial refund'],
  ve_partielles_aide: ['Acheteurs d’un pass qui inclut cette soirée : le remboursement prévu est une partie du prix.', 'Buyers of a pass that includes this event: the planned refund is part of the price.'],
  ve_col_acheteur: ['Acheteur', 'Buyer'],
  ve_chercher: ['Chercher un acheteur', 'Find a buyer'], ve_aucun_resultat: ['Aucun acheteur ne correspond.', 'No buyer matches.'],
  ve_aucune: ['Aucune commande payée pour cette soirée.', 'No paid order for this event.'],
  ve_rembourser: ['Rembourser', 'Refund'], ve_rembourser_m: ['Rembourser ce montant', 'Refund this amount'], ve_montant: ['Montant à rembourser ($)', 'Amount to refund ($)'],
  ve_confirmer_remb: ['Rembourser {m} à {n} ? L’argent repart tout de suite sur sa carte. Impossible d’annuler.', 'Refund {m} to {n}? The money goes back to their card right away. This cannot be undone.'],
  ve_rembourse_tout: ['Remboursé', 'Refunded'], ve_rembourse_m: ['Remboursé {m}', 'Refunded {m}'],
  ve_inconnu: ['Stripe n’a pas répondu : rechargez avant de rembourser.', 'Stripe did not answer: reload before refunding.'], ve_sans_paiement: ['Pas de paiement Stripe', 'No Stripe payment'],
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
const langueEn = () => document.documentElement.lang === 'en';
const jour = iso => (iso ? new Date(iso).toLocaleDateString(langueEn() ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const jourJ = j => new Date(j + 'T12:00:00Z').toLocaleDateString(langueEn() ? 'en-US' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const nombre = n => Number(n || 0).toLocaleString(langueEn() ? 'en-US' : 'fr-FR');
const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Variation en % arrondie, signe compris ; null sans période de comparaison. */
function evolution(actuel, avant) {
  if (!avant) return null;
  const p = Math.round(((actuel - avant) / avant) * 100);
  return { texte: (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + ' %', ton: p > 0 ? 'hausse' : p < 0 ? 'baisse' : null };
}

/* Dernière vue des ventes, gardée en mémoire seulement (jamais sur l'appareil) et pour cette connexion :
   revenir sur l'écran l'affiche tout de suite, puis la mise à jour se fait derrière. */
let garde = null;

export async function afficherVentes(main, ctx, { aJour = false } = {}) {
  const { fonction, annoncer, signaler, session = '' } = ctx;
  main.className = 'ad-main ad-main--large';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('ve_titre') }), squelette(t('chargement'), 'tuiles'));
  if (garde?.session !== session) garde = null;
  const lire = () => Promise.allSettled([fonction('admin-event-content'), fonction('admin-sales-summary')]);
  const vus = garde?.lus;
  const [rSoirees, rResume] = vus || await lire();
  const reussi = l => l.every(r => r.status === 'fulfilled');
  if (!vus && reussi([rSoirees, rResume])) garde = { session, lus: [rSoirees, rResume] };
  main.removeAttribute('aria-busy');
  // Liste des soirées indisponible : on le signale, le reste de l'écran (ventes, voyages) s'affiche quand même
  if (rSoirees.status === 'rejected') signaler(rSoirees.reason, () => afficherVentes(main, { fonction, annoncer, signaler }));
  const soirees = rSoirees.status === 'fulfilled' ? rSoirees.value.events || [] : [];
  const choix = el('select', { id: 've-soiree' }, el('option', { value: '', texte: t('ve_choisir') }), ...soirees.map(s => el('option', { value: s.id, texte: [s.name, s.date].filter(Boolean).join(' · ') })));
  const zone = el('div', { 'data-ve-zone': true });
  const detail = el('section', { class: 'ad-ve-detail', id: 've-detail', 'aria-labelledby': 've-detail-t' },
    el('h2', { id: 've-detail-t', texte: t('ve_detail') }),
    el('div', { class: 'ad-champ ad-champ--court' }, el('label', { for: 've-soiree', texte: t('ve_soiree') }), choix), zone);
  choix.addEventListener('change', () => { if (choix.value) charger(choix.value); else zone.replaceChildren(); });
  let chercherApres = '';
  const ouvrir = (id, email = '') => {
    if (!id || ![...choix.options].some(x => x.value === id)) return;
    chercherApres = email;
    choix.value = id; charger(id);
    principal?.ouvrirOnglet?.('soiree');
    detail.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    choix.focus({ preventScroll: true });
  };
  const voyages = el('section', { class: 'ad-ve-voyages', id: 've-voyages', 'data-ve-voyages': true });
  /* ventes du partenaire Afriskii (ancienne page publique /afriskii-partner) : sous les voyages, même onglet */
  const afriskii = el('section', { class: 'ad-ve-voyages ad-ve-afriskii', id: 've-afriskii', 'data-ve-afriskii': true });
  const blocVoyages = el('div', { class: 'ad-ve-bloc-voyages' }, voyages, afriskii);
  const listes = el('section', { class: 'ad-ve-listes', id: 've-listes', 'data-ve-listes': true });
  const groupes = el('section', { class: 'ad-ve-listes ad-ve-groupes', id: 've-groupes', 'data-ve-groupes': true });
  /* Listes d'inscrits et paiements groupés : deux listes de personnes, un seul onglet (6 onglets ne tiennent pas sur téléphone) */
  const personnes = el('div', { class: 'ad-ve-personnes' }, listes, groupes);
  const versVoyages = () => voyages.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  /* Voyages et Listes : lus à l'ouverture de leur onglet, une seule fois */
  const outils = { fonction, annoncer, signaler };
  const nonCharge = noeud => e => { console.error('ventes : bloc non chargé', e); remplir(noeud, el('p', { class: 'ad-err', role: 'alert', texte: t('ecran_err') })); };
  const ouverts = {};
  const CONTENU = {
    voyages: () => Promise.all([
      import('./voyages.js').then(m => m.afficherVoyages(voyages, outils, { integre: true })).catch(nonCharge(voyages)),
      import('./partenaire.js').then(m => m.afficherAfriskii(afriskii, outils)).catch(nonCharge(afriskii))]),
    listes: () => Promise.all([
      import('./listes.js').then(m => m.afficherListes(listes, outils)).catch(nonCharge(listes)),
      import('./groupes.js').then(m => m.afficherGroupes(groupes, outils)).catch(nonCharge(groupes))]),
  };
  const remplirOnglet = cle => (CONTENU[cle] ? (ouverts[cle] ||= CONTENU[cle]()) : null);
  const vue = r => (r.tableau ? tableauVentes(r.tableau, { ouvrir, fonction, surOnglet: remplirOnglet, extras: [{ cle: 'soiree', nom: t('ve_o_soiree'), noeud: detail }, { cle: 'voyages', nom: t('ve_o_voyages'), noeud: blocVoyages }, { cle: 'listes', nom: t('ve_o_listes'), noeud: personnes }] }) : apercu(r, ouvrir));
  const principal = rResume.status === 'fulfilled' ? vue(rResume.value) : apercuErreur();
  /* le tableau de bord porte le détail d'une soirée et les voyages dans leurs onglets ; sinon ils suivent l'aperçu */
  remplir(main, el('h1', { texte: t('ve_titre') }), el('p', { class: 'ad-sous', texte: t('ve_intro') }),
    principal, principal.matches?.('[data-vt]') ? null : detail, principal.matches?.('[data-vt]') ? null : blocVoyages, principal.matches?.('[data-vt]') ? null : personnes);
  const surVoyages = location.hash.startsWith('#/voyages');
  if (principal.ouvrirOnglet) { if (surVoyages) principal.ouvrirOnglet('voyages'); } else {
    /* sans tableau de bord : pas d'onglets, tout est à la suite */
    remplirOnglet('listes');
    remplirOnglet('voyages').then(() => { if (surVoyages) versVoyages(); });
  }
  if (vus && !aJour) actualiser();

  /** Vue gardée affichée : relit les ventes. Écran remplacé s'il n'a pas servi, sinon un bouton le propose (rien n'est perdu). */
  async function actualiser() {
    let touche = false;
    const noter = () => { touche = true; };
    for (const e of ['pointerdown', 'keydown']) main.addEventListener(e, noter, { once: true });
    const neufs = await lire();
    for (const e of ['pointerdown', 'keydown']) main.removeEventListener(e, noter);
    if (!principal.isConnected) return;
    if (!reussi(neufs)) { garde = null; annoncer(t('ve_ancien'), { ton: 'erreur', action: { texte: t('recharger'), faire: () => afficherVentes(main, ctx) } }); return; }
    const pareil = JSON.stringify(neufs) === JSON.stringify(vus);
    garde = { session, lus: neufs };
    if (pareil) return;
    const refaire = () => { annoncer(''); garde = { session, lus: neufs }; afficherVentes(main, ctx, { aJour: true }); };
    if (touche || surVoyages) annoncer(t('ve_nouvelles'), { action: { texte: t('ve_actualiser'), faire: refaire } }); else refaire();
  }

  function apercuErreur() {
    const bloc = el('section', { class: 'ad-ve-apercu', 'data-ve-apercu': true },
      el('h2', { class: 'ad-cache', texte: t('ve_apercu') }),
      el('div', { class: 'ad-carte ad-ve-apercu-err' }, el('p', { class: 'ad-err', role: 'alert', texte: t('ve_apercu_err') }),
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('recharger'), onclick: async () => {
          bloc.setAttribute('aria-busy', 'true');
          try { bloc.replaceWith(vue(await fonction('admin-sales-summary'))); } catch (e) { bloc.removeAttribute('aria-busy'); signaler(e); }
        } })));
    return bloc;
  }

  async function charger(id) {
    zone.setAttribute('aria-busy', 'true');
    remplir(zone, squelette(t('ve_chargement'), 'tuiles'));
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
    const recherche = toutes.length > 5 ? champRecherche() : null;
    const listes = [liste(t('ve_commandes'), null, commandes.fullRefundOrders, majResume)];
    if (commandes.partialRefundOrders.length) listes.push(liste(t('ve_partielles'), t('ve_partielles_aide'), commandes.partialRefundOrders, majResume));
    if (recherche) recherche.relier(listes);
    remplir(zone,
      el('div', { class: 'ad-entete-section' }, resume, csv),
      recherche?.champ, ...listes.map(l => l.bloc),
      blocEmail(id, acheteurs.buyers || []));
    /* ouvert depuis une commande : la liste est filtrée sur son client */
    if (chercherApres && recherche) { const q = zone.querySelector('#ve-chercher'); q.value = chercherApres; q.dispatchEvent(new Event('input')); }
    chercherApres = '';
  }

  function champRecherche() {
    const entree = el('input', { id: 've-chercher', type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
    let cibles = [];
    entree.addEventListener('input', () => { const q = entree.value.trim().toLowerCase(); for (const l of cibles) l.filtrer(q); });
    return { champ: el('div', { class: 'ad-champ ad-champ--court ad-ve-chercher' }, el('label', { for: 've-chercher', texte: t('ve_chercher') }), entree), relier: l => { cibles = l; } };
  }

  function liste(titre, aide, commandes, majResume) {
    const items = commandes.map(o => ligne(o, majResume));
    const aucun = el('li', { class: 'ad-vide ad-cmd-vide', hidden: true, texte: t('ve_aucun_resultat') });
    const ul = el('ul', { class: 'ad-cmds', role: 'list' }, ...(items.length ? [...items, aucun] : [el('li', { class: 'ad-vide ad-cmd-vide', texte: t('ve_aucune') })]));
    const bloc = el('section', { class: 'ad-ve-liste' }, el('h3', { texte: `${titre} · ${commandes.length}` }), aide ? el('p', { class: 'ad-aide', texte: aide }) : null, ul);
    return { bloc, filtrer: q => {
      let n = 0;
      commandes.forEach((o, i) => { const ok = !q || `${o.customer_name || ''} ${o.customer_email || ''}`.toLowerCase().includes(q); items[i].hidden = !ok; if (ok) n++; });
      aucun.hidden = !items.length || n > 0;
    } };
  }

  function ligne(o, majResume) {
    const id = 've-' + String(o.id).replace(/[^a-z0-9]/gi, '');
    const etat = el('span', { class: 'ad-cmd-etat' });
    const action = el('div', { class: 'ad-cmd-action' });
    const panneau = el('div', { class: 'ad-cmd-remb', id: id + '-p', hidden: true });
    const err = el('p', { class: 'ad-err', id: id + '-err', role: 'alert' });
    let ouvert = false, operation = crypto.randomUUID();
    function dessiner() {
      etat.replaceChildren();
      if (o.refundStatusUnknown) etat.append(el('span', { class: 'ad-statut', texte: t('ve_rembourse_m', { m: '?' }) }), el('span', { class: 'ad-meta', texte: t('ve_inconnu') }));
      else if (!o.stripe_payment_intent_id) etat.append(el('span', { class: 'ad-meta', texte: t('ve_sans_paiement') }));
      else if (!remboursable(o)) etat.append(el('span', { class: 'ad-statut ad-statut--publie', texte: t('ve_rembourse_tout') }));
      else if (o.amountRefunded) etat.append(el('span', { class: 'ad-statut', texte: t('ve_rembourse_m', { m: dollars(o.amountRefunded) }) }));
      if (!o.stripe_payment_intent_id || o.refundStatusUnknown || !remboursable(o)) { ouvert = false; action.replaceChildren(); panneau.hidden = true; panneau.replaceChildren(); return; }
      const bascule = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-ve-ouvrir': o.id, 'aria-expanded': String(ouvert), 'aria-controls': id + '-p', texte: t('ve_rembourser'),
        onclick: () => { ouvert = !ouvert; bascule.setAttribute('aria-expanded', String(ouvert)); panneau.hidden = !ouvert; if (ouvert) panneau.querySelector('input')?.focus(); } });
      remplir(action, bascule);
      const montant = el('input', { id: id + '-m', type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal', max: (remboursable(o) / 100).toFixed(2), value: (prevu(o) / 100).toFixed(2), 'aria-describedby': id + '-err' });
      montant.addEventListener('input', () => { err.textContent = ''; });
      const bt = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-ve-rembourser': o.id, texte: t('ve_rembourser_m'), onclick: async () => {
        const c = Math.round(Number(montant.value) * 100);
        if (!Number.isInteger(c) || c < 1 || c > remboursable(o)) { err.textContent = t('ve_err_montant', { m: dollars(remboursable(o)) }); montant.focus(); return; }
        const nom = o.customer_name || o.customer_email || t('ve_col_acheteur');
        const annule = c >= prevu(o); // montant prévu rendu en entier : les billets de la soirée sont annulés
        if (!window.confirm(t('ve_confirmer_remb', { m: dollars(c), n: nom }) + (annule ? t('ve_confirmer_billets') : ''))) return;
        bt.disabled = true;
        try {
          const r = await fonction('admin-issue-refund', { methode: 'POST', corps: { paymentIntentId: o.stripe_payment_intent_id, amount: c, deja: o.amountRefunded || 0, operation, ...(annule ? { ticketId: choix.value } : {}) } });
          operation = crypto.randomUUID();
          garde = null;
          o.amountRefunded = (o.amountRefunded || 0) + (r.amount || c);
          if (r.trace) { o.remboursements = [...(o.remboursements || []), r.trace]; dessinerTraces(); }
          if (r.warning) annoncer(t('ve_ok_alerte', { m: dollars(r.amount || c), n: nom, a: r.warning }), { ton: 'erreur' });
          else annoncer(t('ve_ok_remb', { m: dollars(r.amount || c), n: nom }), { ton: 'ok' });
          dessiner(); majResume();
          (action.querySelector('button') || etat).focus?.();
        } catch (e) {
          bt.disabled = false;
          /* réponse reçue : le prochain essai est une autre opération ; réseau coupé : la même, Stripe ne la fait qu'une fois */
          if (e.statut) operation = crypto.randomUUID();
          if (e.statut === 409 && Number.isInteger(e.corps?.dejaRembourse)) {
            o.amountRefunded = e.corps.dejaRembourse;
            dessiner(); majResume();
            annoncer(t('ve_change', { m: dollars(o.amountRefunded) }), { ton: 'erreur' });
            return;
          }
          err.textContent = e.corps?.error || t('err_reseau');
        }
      } });
      remplir(panneau, el('div', { class: 'ad-champ' }, el('label', { for: id + '-m', texte: t('ve_montant') }), el('div', { class: 'ad-actions' }, montant, bt)), err);
      panneau.hidden = !ouvert;
    }
    const traces = el('div');
    const dessinerTraces = () => remplir(traces, ...(o.remboursements || []).map(r => el('p', { class: 'ad-cmd-sous', 'data-ve-trace': true, texte: t('ve_rembourse_tout') + ' : ' + t('ve_trace', { m: dollars(r.montant), p: r.par, d: jour(r.le) }) })));
    dessiner(); dessinerTraces();
    const billets = [o.packageName || o.ticket_tier_summary, o.quantity ? '× ' + o.quantity : null].filter(Boolean).join(' ');
    return el('li', { class: 'ad-cmd', 'data-commande': o.id },
      el('div', { class: 'ad-cmd-l' },
        el('p', { class: 'ad-cmd-nom' }, el('span', { texte: o.customer_name || '—' }), el('span', { class: 'ad-cmd-mail', texte: o.customer_email || '' })),
        el('p', { class: 'ad-cmd-sous', texte: [billets, jour(o.purchased_at)].filter(Boolean).join(' · ') }),
        traces),
      el('div', { class: 'ad-cmd-r' }, el('p', { class: 'ad-cmd-montant', texte: dollars(o.amount_total) }), etat),
      action, panneau);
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
    return el('section', { class: 'ad-section ad-carte ad-form-court ad-form-large' }, el('h3', { texte: t('ve_email') }),
      el('p', { class: 'ad-meta', 'data-ve-dest': true, texte: acheteurs.length ? t('ve_dest', { n: acheteurs.length }) : t('ve_aucun_dest') }), acheteurs.length ? liste : null,
      el('div', { class: 'ad-champ' }, el('label', { for: 've-objet', texte: t('ve_objet') }), objet),
      el('div', { class: 'ad-champ' }, el('label', { for: 've-message', texte: t('ve_message') }), message, el('p', { class: 'ad-aide', id: 've-message-aide', texte: t('ve_message_aide') })),
      essai.champ,
      err, el('div', { class: 'ad-actions' }, essai.bouton, envoyer), res);
  }
}

/* Vue d'ensemble : tuiles, ventes par jour, classement des soirées, dernières commandes. */
function apercu(r, ouvrir) {
  const { totaux, tendance, parJour, parSoiree, recentes } = r;
  const evo = evolution(tendance.revenu30, tendance.revenuPrec);
  const jours = parJour.map(j => ({ jour: j.jour, valeur: j.revenu }));
  const total30 = jours.reduce((s, j) => s + j.valeur, 0);
  const meilleur = jours.reduce((a, j) => (j.valeur > (a?.valeur || 0) ? j : a), null);
  return el('section', { class: 'ad-ve-apercu', 'data-ve-apercu': true, 'aria-labelledby': 've-apercu-t' },
    el('h2', { id: 've-apercu-t', class: 'ad-cache', texte: t('ve_apercu') }),
    tuiles([
      { cle: 'encaisse', libelle: t('ve_t_encaisse'), valeur: dollars(totaux.revenu), sous: evo ? t('ve_t_evol', { m: dollars(tendance.revenu30), p: evo.texte }) : t('ve_t_30', { m: dollars(tendance.revenu30) }), ton: evo?.ton },
      { cle: 'commandes', libelle: t('ve_t_commandes'), valeur: nombre(totaux.commandes) },
      { cle: 'billets', libelle: t('ve_t_billets'), valeur: nombre(totaux.billets) },
      { cle: 'panier', libelle: t('ve_t_panier'), valeur: dollars(totaux.panier) },
      { cle: 'acheteurs', libelle: t('ve_t_acheteurs'), valeur: nombre(totaux.acheteurs) },
    ]),
    el('p', { class: 'ad-aide ad-ve-brut', texte: t('ve_brut') }),
    el('div', { class: 'ad-apercu-grille' },
      el('div', { class: 'ad-apercu-col' }, histogramme(jours, { format: dollars, titre: t('ve_histo'), aujourdhui: aujourdhui(),
        resume: meilleur ? t('ve_histo_resume', { m: dollars(total30), j: jourJ(meilleur.jour), b: dollars(meilleur.valeur) }) : t('ve_histo_vide'),
        colonne: { voir: t('ve_histo_voir'), jour: t('ve_col_jour'), valeur: t('ve_col_montant') } }), recentesBloc(recentes, ouvrir)),
      classement(parSoiree.map(s => ({ cle: s.id, nom: s.nom, valeur: s.revenu, detail: t('ve_classement_d', { c: nombre(s.commandes), b: nombre(s.billets) }) })),
        { titre: t('ve_classement'), format: dollars, vide: t('ve_classement_vide'), action: l => ouvrir(l.cle), libelleAction: t('ve_ouvrir_detail') })));
}

function recentesBloc(recentes, ouvrir) {
  return recentes.length ? el('section', { class: 'ad-carte ad-ve-recentes', 'data-ve-recentes': true }, el('h2', { texte: t('ve_recentes') }),
      el('ul', { class: 'ad-recentes', role: 'list' }, ...recentes.map(c => {
        const corps = [el('span', { class: 'ad-recentes-n' }, el('span', { class: 'ad-recentes-nom', texte: c.nom || c.email || '—' }), el('span', { class: 'ad-recentes-d', texte: [c.soiree, c.billets ? '× ' + c.billets : null, jour(c.date)].filter(Boolean).join(' · ') })),
          el('span', { class: 'ad-recentes-v', texte: dollars(c.montant) })];
        return el('li', {}, c.id_soiree ? el('button', { type: 'button', class: 'ad-recentes-bt', 'data-recente': c.id, 'aria-label': `${t('ve_ouvrir_detail')} : ${c.soiree} · ${c.nom || c.email}`, onclick: () => ouvrir(c.id_soiree) }, ...corps) : el('div', { class: 'ad-recentes-bt ad-recentes-bt--fixe' }, ...corps));
      }))) : null;
}
