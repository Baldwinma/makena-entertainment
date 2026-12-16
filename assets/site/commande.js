/* Retour de paiement et page billet : mêmes appels et mêmes messages que les anciennes pages,
   tout texte reçu est échappé avant affichage. */
(() => {
 const racine = document.querySelector('[data-commande]');
 if (!racine) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const type = racine.dataset.commande;
 const $ = s => racine.querySelector(s);
 const titre = $('[data-cmd-titre]'), sous = $('[data-cmd-sous]'), msg = $('[data-cmd-message]'), resume = $('[data-cmd-resume]'), grille = $('[data-cmd-billets]');
 const params = new URLSearchParams(location.search);
 const AIDE = T('commande.aide', 'If you do not receive the QR code, write us a message: {contact}.', { contact: location.origin + '/contact' });
 const x = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const ligne = (k, v) => (v ? `<p><span class="mk-mono">${x(k)}</span>${x(v)}</p>` : '');
 const carte = (t, qr, lien) => `<article class="cmd-b">
  <div class="cmd-bt"><span class="mk-mono">${x(T('commande.billet', 'Makena ticket'))}</span><h2>${x(t.eventName)}</h2><p class="cmd-nom">${x(t.holderName)}</p>${ligne(T('commande.palier', 'Tier'), t.tierName)}${ligne(T('commande.date', 'Date'), t.eventDate)}${ligne(T('commande.heure', 'Time'), t.eventTime)}${ligne(T('commande.lieu', 'Location'), t.eventLocation)}</div>
  <img class="cmd-qr" src="${x(qr)}" alt="${x(T('commande.qr', 'QR code for {code}', { code: t.code }))}" width="220" height="220">
  <p class="cmd-code" aria-label="${x(T('commande.code', 'Ticket code'))}">${x(t.code)}</p>
  <p class="cmd-etat">${x(t.status)}</p>
  ${lien ? `<a class="mk-btn mk-btn--line" href="${x(lien)}" target="_blank" rel="noopener">${x(T('commande.ouvrir', 'Open ticket page'))}</a>` : ''}
 </article>`;

 async function merci() {
  const id = params.get('session_id');
  if (!id) {
   titre.textContent = T('commande.aucune', 'No order found'); sous.textContent = '';
   msg.textContent = T('commande.sans_session', 'No session ID found. If you completed a purchase, check your email for your tickets.') + ' ' + AIDE;
   return;
  }
  msg.textContent = T('commande.chargement', 'Loading your tickets…');
  try {
   const r = await fetch(`/.netlify/functions/get-checkout-session?session_id=${encodeURIComponent(id)}`);
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('commande.erreur_billets', 'Unable to load tickets.'));
   /* panier vidé seulement une fois le paiement confirmé par le serveur */
   try { localStorage.removeItem('makena_cart'); } catch (e) { /* stockage interdit */ }
   titre.textContent = T('commande.reussi', 'Payment successful');
   sous.textContent = T('commande.pret', 'Your tickets are ready. See you at the event!');
   const o = d.order || {};
   achat(o, id);
   resume.innerHTML = ligne(T('commande.evenement', 'Event'), o.itemsPurchasedSummary || 'Makena Event') + ligne(T('commande.nom', 'Name'), o.customerName || T('commande.invite', 'Guest')) + ligne(T('commande.email', 'Email'), o.customerEmail || '-') + ligne(T('commande.montant', 'Amount paid'), o.amountPaid) + ligne(T('commande.billets', 'Tickets'), o.quantity);
   resume.hidden = false;
   grille.innerHTML = (d.tickets || []).map(t => carte(t, t.qrCode, t.ticketPageUrl)).join('');
   grille.hidden = false;
   const n = Number(o.quantity || 0);
   const achats = o.itemsPurchasedSummary || `${n} ${n === 1 ? T('commande.un_billet', 'ticket') : T('commande.plusieurs_billets', 'tickets')}`;
   let texte = T('commande.merci', 'Thanks for your purchase of {items}. Please check your email for your ticket information.', { items: achats });
   if (o.emailDelivery && o.emailDelivery.sent) texte += ' ' + T('commande.envoye', 'Your ticket email has been sent automatically.');
   else if (o.emailDelivery && o.emailDelivery.reason) texte += ` ${o.emailDelivery.reason}`;
   texte += ` ${AIDE}`;
   msg.textContent = texte;
  } catch (e) {
   titre.textContent = T('commande.probleme', 'Something went wrong'); sous.textContent = '';
   msg.textContent = `${T('commande.bientot', '{error} — if you completed payment, your tickets will arrive by email shortly.', { error: e.message })} ${AIDE}`;
  }
 }

 /* tunnel d'achat (PostHog) : un seul événement « purchase » par commande, même si la page est rechargée */
 function achat(o, id) {
  try {
   const cle = 'mk_achat_' + String(o.id || id).slice(0, 80);
   if (!window.mkMesure || localStorage.getItem(cle)) return;
   localStorage.setItem(cle, '1');
   window.mkMesure('purchase', { order: String(o.id || id), value: Math.round(Number(o.amountTotal) || 0) / 100, currency: String(o.currency || 'eur').toLowerCase(), quantity: Number(o.quantity) || 0 });
  } catch (e) { /* la mesure ne casse jamais la page */ }
 }

 async function billet() {
  const code = params.get('ticket');
  if (!code) { msg.textContent = T('commande.sans_code', 'Missing ticket code.'); return; }
  try {
   const r = await fetch(`/.netlify/functions/public-ticket?ticket=${encodeURIComponent(code)}`);
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('commande.erreur_billet', 'Unable to load ticket.'));
   grille.innerHTML = carte(d.ticket, d.ticket.qrImageUrl, null);
  } catch (e) { msg.textContent = e.message; }
 }

 (type === 'merci' ? merci : billet)();
})();
