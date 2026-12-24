// Ventes du partenaire Afriskii dans l'Admin (Ventes › Voyages) : la fonction admin-afriskii-orders est appelée
// avec la session admin ; chiffres clés, ventes par billet, commandes, réservations Snow Escape, export CSV.
// (L'ancienne page publique /afriskii-partner est retirée : elle redirige vers /admin/.)
import { t, etendre } from './i18n.js';
import { el, dollars, tableau, telechargerCsv, remplir, squelette } from './dom.js';

etendre({
  af_titre: ['Partenaire Afriskii', 'Afriskii partner'],
  af_sous: ['Pennsylvania Snow Weekend · 4–7 février 2027 · Camelback Resort · Données du {d}', 'Pennsylvania Snow Weekend · February 4–7, 2027 · Camelback Resort · Data as of {d}'],
  af_chargement: ['Chargement des ventes Afriskii…', 'Loading Afriskii sales…'],
  af_actualiser: ['Actualiser', 'Refresh'], af_csv: ['Exporter en CSV', 'Export CSV'], af_csv_ok: ['CSV téléchargé.', 'CSV downloaded.'],
  af_s_commandes: ['Commandes de billets', 'Ticket orders'], af_s_billets: ['{n} billets vendus', '{n} tickets sold'],
  af_s_ca: ['Encaissé billets', 'Ticket revenue'], af_s_net: ['Environ {v} après frais Stripe', 'About {v} after Stripe fees'],
  af_s_sejours: ['Snow Escape', 'Snow Escape'], af_s_sejours_s: ['réservations · {v} d’acomptes', 'bookings · {v} deposits'],
  af_s_total: ['Encaissé total', 'Combined revenue'], af_s_total_s: ['Toutes les ventes Makena PA', 'All Makena PA sales'],
  af_par_billet: ['Encaissé par billet', 'Revenue by ticket'], af_ventes: ['Ventes de billets', 'Ticket sales'], af_resas: ['Réservations Snow Escape', 'Snow Escape bookings'],
  af_vide_ventes: ['Aucune vente pour l’instant.', 'No sales yet.'], af_vide_resas: ['Aucune réservation pour l’instant.', 'No bookings yet.'],
  af_c_billet: ['Billet', 'Ticket'], af_c_commandes: ['Commandes', 'Orders'], af_c_billets: ['Billets', 'Tickets'], af_c_ca: ['Encaissé', 'Revenue'], af_c_moyenne: ['Moyenne', 'Average'],
  af_c_date: ['Date', 'Date'], af_c_client: ['Client', 'Customer'], af_c_email: ['E-mail', 'Email'], af_c_qte: ['Qté', 'Qty'], af_c_montant: ['Montant', 'Amount'], af_c_statut: ['Statut', 'Status'],
  af_c_ref: ['Réf.', 'Ref'], af_c_invite: ['Voyageur', 'Guest'], af_c_chambre: ['Chambre', 'Room'], af_c_pers: ['Personnes', 'Guests'], af_c_acompte: ['Acompte', 'Deposit'], af_c_solde: ['Solde', 'Balance'],
  af_paye: ['Payé', 'Paid'],
});

const quand = iso => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const stat = (libelle, valeur, sous) => el('div', { class: 'mka-stat' },
  el('p', { class: 'mka-stat-l', texte: libelle }), el('p', { class: 'mka-stat-v', texte: valeur }), el('p', { class: 'mka-stat-s', texte: sous }));

/** Remplit `zone` (une section de l'écran Ventes) avec les ventes Afriskii. */
export async function afficherAfriskii(zone, { fonction, annoncer, signaler }) {
  const recharger = () => afficherAfriskii(zone, { fonction, annoncer, signaler });
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, el('h2', { texte: t('af_titre') }), squelette(t('af_chargement'), 'tuiles'));
  let d;
  try { d = await fonction('admin-afriskii-orders'); } catch (e) {
    zone.removeAttribute('aria-busy'); remplir(zone, el('h2', { texte: t('af_titre') })); return signaler(e, recharger);
  }
  zone.removeAttribute('aria-busy');
  const s = d.summary || {};
  const net = '$' + (parseFloat(s.totalEventRevenueUsd || 0) * 0.971 - (s.totalEventOrders || 0) * 0.3).toFixed(2);
  const commandes = d.eventOrders || [], sejours = d.snowEscapeBookings || [], types = d.byTicketType || [];
  const exporter = () => {
    const lignes = [['Date', 'Customer Name', 'Email', 'Ticket Type', 'Quantity', 'Amount (USD)', 'Status']];
    for (const o of commandes) lignes.push([o.purchased_at ? new Date(o.purchased_at).toISOString() : '', o.customer_name || '', o.customer_email || '', o.event_name || '', o.quantity, ((o.amount_total || 0) / 100).toFixed(2), o.payment_status || '']);
    telechargerCsv(`afriskii-makena-sales-${new Date().toISOString().slice(0, 10)}.csv`, lignes);
    annoncer(t('af_csv_ok'), { ton: 'ok' });
  };
  remplir(zone,
    el('div', { class: 'mka-titre mka-titre--actions' }, el('h2', { texte: t('af_titre') }),
      el('div', { class: 'mka-actions' },
        el('button', { type: 'button', class: 'mka-bt mka-bt--petit', texte: t('af_actualiser'), onclick: recharger }),
        el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-pa-csv': true, texte: t('af_csv'), onclick: exporter }))),
    el('p', { class: 'mka-sous', texte: t('af_sous', { d: quand(d.generatedAt) }) }),
    el('div', { class: 'mka-stats', 'data-pa-stats': true },
      stat(t('af_s_commandes'), String(s.totalEventOrders ?? 0), t('af_s_billets', { n: s.totalTicketsSold ?? 0 })),
      stat(t('af_s_ca'), `$${s.totalEventRevenueUsd ?? '0.00'}`, t('af_s_net', { v: net })),
      stat(t('af_s_sejours'), String(s.snowEscapeBookings ?? 0), t('af_s_sejours_s', { v: `$${s.snowEscapeRevenueUsd ?? '0.00'}` })),
      stat(t('af_s_total'), `$${s.combinedRevenueUsd ?? '0.00'}`, t('af_s_total_s'))),
    el('h3', { texte: t('af_par_billet') }),
    tableau([t('af_c_billet'), t('af_c_commandes'), t('af_c_billets'), t('af_c_ca'), t('af_c_moyenne')],
      types.map(x => [x.eventName, x.orderCount, x.ticketCount, dollars(x.revenueCents), x.ticketCount ? dollars(Math.round(x.revenueCents / x.ticketCount)) : '—']),
      { vide: t('af_vide_ventes') }),
    el('h3', { texte: t('af_ventes') }),
    tableau([t('af_c_date'), t('af_c_client'), t('af_c_email'), t('af_c_billet'), t('af_c_qte'), t('af_c_montant'), t('af_c_statut')],
      commandes.map(o => [quand(o.purchased_at), o.customer_name || '—', o.customer_email || '—', String(o.event_name || '').replace('Afriskii x Makena — ', ''), o.quantity, dollars(o.amount_total), o.payment_status === 'paid' ? t('af_paye') : (o.payment_status || '—')]),
      { vide: t('af_vide_ventes'), attrs: { 'data-pa-commandes': true } }),
    el('h3', { texte: t('af_resas') }),
    tableau([t('af_c_ref'), t('af_c_invite'), t('af_c_email'), t('af_c_chambre'), t('af_c_pers'), t('af_c_acompte'), t('af_c_solde'), t('af_c_statut')],
      sejours.map(x => [x.booking_ref, `${x.primary_first_name || ''} ${x.primary_last_name || ''}`.trim() || '—', x.primary_email || '—', x.room_type || '—', x.guest_count, x.deposit_total ? dollars(x.deposit_total) : '—', x.balance_total ? dollars(x.balance_total) : '—', x.payment_status || '—']),
      { vide: t('af_vide_resas'), attrs: { 'data-pa-sejours': true } }));
}
