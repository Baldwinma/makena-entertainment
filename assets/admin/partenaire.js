// Tableau des ventes du partenaire Afriskii (/afriskii-partner) : code d'accès envoyé en en-tête à la fonction existante
// admin-afriskii-orders, chiffres clés, ventes par billet, commandes, réservations Snow Escape, export CSV.
import { el, dollars, tableau, telechargerCsv, remplir } from './dom.js';

const CLE = 'makena_partner_code';
const main = document.getElementById('ad-main');
const etat = document.querySelector('[data-ad-etat]');
const quand = iso => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
let code = null, donnees = null;

async function charger(c) {
  const r = await fetch('/.netlify/functions/admin-afriskii-orders', { headers: { 'x-partner-token': c } });
  if (r.status === 401 || r.status === 403) return 'refuse';
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

function connexion(message = '') {
  const err = el('p', { class: 'ad-err', id: 'pa-code-err', role: 'alert', texte: message });
  const champ = el('input', { id: 'pa-code', type: 'password', autocomplete: 'off', required: true, 'aria-describedby': 'pa-code-err' });
  const bt = el('button', { type: 'submit', class: 'ad-bt ad-bt--principal ad-bt--plein', 'data-pa-entrer': true, texte: 'View sales' });
  const form = el('form', { class: 'ad-carte ad-login', novalidate: true },
    el('p', { class: 'ad-logo ad-logo--grand' }, el('span', { texte: 'Makena' }), el('span', { class: 'ad-logo-s', texte: 'Afriskii partner' })),
    el('h1', { texte: 'Partner sales' }),
    el('p', { class: 'ad-sous', texte: 'Enter the access code Makena gave you to see ticket and Snow Escape sales.' }),
    el('div', { class: 'ad-champ' }, el('label', { for: 'pa-code', texte: 'Access code' }), champ), err, bt);
  champ.addEventListener('input', () => { err.textContent = ''; });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!champ.value.trim()) { err.textContent = 'Enter your access code.'; champ.focus(); return; }
    bt.disabled = true;
    try { await entrer(champ.value.trim()); } finally { bt.disabled = false; }
  });
  main.className = 'ad-main ad-main--centre';
  remplir(main, form);
  champ.focus();
}

async function entrer(c) {
  let d;
  try { d = await charger(c); } catch { return connexion('The server is not responding. Check your connection and try again.'); }
  if (d === 'refuse') {
    try { sessionStorage.removeItem(CLE); } catch { /* rien */ }
    return connexion('That code does not work. Check it and try again.');
  }
  code = c; donnees = d;
  try { sessionStorage.setItem(CLE, c); } catch { /* rien */ }
  tableauDeBord();
}

const stat = (libelle, valeur, sous) => el('div', { class: 'ad-stat' },
  el('p', { class: 'ad-stat-l', texte: libelle }), el('p', { class: 'ad-stat-v', texte: valeur }), el('p', { class: 'ad-stat-s', texte: sous }));

function tableauDeBord() {
  const d = donnees, s = d.summary || {};
  const net = (parseFloat(s.totalEventRevenueUsd || 0) * 0.971 - (s.totalEventOrders || 0) * 0.3).toFixed(2);
  const commandes = d.eventOrders || [], sejours = d.snowEscapeBookings || [], types = d.byTicketType || [];
  main.className = 'ad-main';
  remplir(main, 
    el('div', { class: 'ad-titre ad-titre--actions' }, el('h1', { texte: 'Afriskii x Makena · Sales' }),
      el('div', { class: 'ad-actions' },
        el('button', { type: 'button', class: 'ad-bt', texte: 'Refresh', onclick: async ev => { ev.currentTarget.disabled = true; await entrer(code); } }),
        el('button', { type: 'button', class: 'ad-bt', 'data-pa-csv': true, texte: 'Export CSV', onclick: exporter }))),
    el('p', { class: 'ad-sous', texte: `Pennsylvania Snow Weekend · February 4–7, 2027 · Camelback Resort · Data as of ${quand(d.generatedAt)}` }),
    el('div', { class: 'ad-stats', 'data-pa-stats': true },
      stat('Ticket orders', String(s.totalEventOrders ?? 0), `${s.totalTicketsSold ?? 0} tickets sold`),
      stat('Ticket revenue', `$${s.totalEventRevenueUsd ?? '0.00'}`, `About $${net} after Stripe fees`),
      stat('Snow Escape', String(s.snowEscapeBookings ?? 0), `bookings · $${s.snowEscapeRevenueUsd ?? '0.00'} deposits`),
      stat('Combined revenue', `$${s.combinedRevenueUsd ?? '0.00'}`, 'All Makena PA sales')),
    el('section', { class: 'ad-section' }, el('h2', { texte: 'Revenue by ticket' }),
      tableau(['Ticket', 'Orders', 'Tickets', 'Revenue', 'Average'],
        types.map(t => [t.eventName, t.orderCount, t.ticketCount, dollars(t.revenueCents), t.ticketCount ? dollars(Math.round(t.revenueCents / t.ticketCount)) : '—']),
        { vide: 'No sales yet.' })),
    el('section', { class: 'ad-section' }, el('h2', { texte: 'Ticket sales' }),
      tableau(['Date', 'Customer', 'Email', 'Ticket', 'Qty', 'Amount', 'Status'],
        commandes.map(o => [quand(o.purchased_at), o.customer_name || '—', o.customer_email || '—', String(o.event_name || '').replace('Afriskii x Makena — ', ''), o.quantity, dollars(o.amount_total), o.payment_status === 'paid' ? 'Paid' : (o.payment_status || '—')]),
        { vide: 'No ticket sales yet.', attrs: { 'data-pa-commandes': true } })),
    el('section', { class: 'ad-section' }, el('h2', { texte: 'Snow Escape bookings' }),
      tableau(['Ref', 'Guest', 'Email', 'Room', 'Guests', 'Deposit', 'Balance', 'Status'],
        sejours.map(b => [b.booking_ref, `${b.primary_first_name || ''} ${b.primary_last_name || ''}`.trim() || '—', b.primary_email || '—', b.room_type || '—', b.guest_count, b.deposit_total ? dollars(b.deposit_total) : '—', b.balance_total ? dollars(b.balance_total) : '—', b.payment_status || '—']),
        { vide: 'No bookings yet.', attrs: { 'data-pa-sejours': true } })),
  );
}

function exporter() {
  const lignes = [['Date', 'Customer Name', 'Email', 'Ticket Type', 'Quantity', 'Amount (USD)', 'Status']];
  for (const o of donnees?.eventOrders || []) {
    lignes.push([o.purchased_at ? new Date(o.purchased_at).toISOString() : '', o.customer_name || '', o.customer_email || '', o.event_name || '', o.quantity, (o.amount_total / 100).toFixed(2), o.payment_status || '']);
  }
  telechargerCsv(`afriskii-makena-sales-${new Date().toISOString().slice(0, 10)}.csv`, lignes);
  etat.className = 'ad-etat ad-etat--ok';
  etat.textContent = 'CSV downloaded.';
}

/* Lien direct ?t=… (déjà envoyé au partenaire) : accepté une fois, puis retiré de la barre d'adresse. */
const u = new URL(location.href);
const lien = u.searchParams.get('t');
if (lien) { u.searchParams.delete('t'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
let garde = null;
try { garde = sessionStorage.getItem(CLE); } catch { /* rien */ }
if (lien || garde) entrer(lien || garde); else connexion();
