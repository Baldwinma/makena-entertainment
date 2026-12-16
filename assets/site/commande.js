/* Retour de paiement et page billet : mêmes appels et mêmes messages que les anciennes pages,
   tout texte reçu est échappé avant affichage. */
(() => {
 const racine = document.querySelector('[data-commande]');
 if (!racine) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const type = racine.dataset.commande;
 const $ = s => racine.querySelector(s);
 const titre = $('[data-cmd-titre]'), sous = $('[data-cmd-sous]'), msg = $('[data-cmd-message]'), grille = $('[data-cmd-billets]');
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
  /* propositions lues en parallèle : la page des billets ne les attend jamais */
  const suite = Promise.all([lireJson('/.netlify/functions/offres'), lireJson('/.netlify/functions/ticket-availability')]);
  try {
   const r = await fetch(`/.netlify/functions/get-checkout-session?session_id=${encodeURIComponent(id)}`);
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('commande.erreur_billets', 'Unable to load tickets.'));
   /* panier vidé seulement une fois le paiement confirmé par le serveur */
   try { localStorage.removeItem('makena_cart'); } catch (e) { /* stockage interdit */ }
   const o = d.order || {}, tickets = d.tickets || [];
   achat(o, id);
   const prenom = String(o.customerName || '').trim().split(/\s+/)[0];
   titre.textContent = prenom ? T('commande.merci_nom', 'Thank you, {name}!', { name: prenom }) : T('commande.merci_sans', 'Thank you!');
   const n = tickets.length || Number(o.quantity) || 0;
   const ecrire = ville => {
    sous.textContent = [ville ? T('commande.en_route', 'You’re going to {city}.', { city: ville }) : T('commande.reserve', 'Your night is booked.'),
     n === 1 ? T('commande.pret_un', 'Your ticket is ready.') : T('commande.prets', 'Your {n} tickets are ready.', { n }),
     o.emailDelivery && o.emailDelivery.sent && o.customerEmail ? T('commande.envoye_a', 'Also sent to {email}.', { email: o.customerEmail }) : ''].filter(Boolean).join(' ');
   };
   ecrire('');
   msg.textContent = o.emailDelivery && !o.emailDelivery.sent ? [o.emailDelivery.reason, AIDE].filter(Boolean).join(' ') : '';
   compact(tickets, o);
   grille.innerHTML = tickets.map(t => carte(t, t.qrCode, t.ticketPageUrl)).join('');
   suite.then(([offres, dispo]) => apres(o, offres, dispo, ecrire)).catch(() => apres(o, null, null, ecrire));
  } catch (e) {
   titre.textContent = T('commande.probleme', 'Something went wrong'); sous.textContent = '';
   msg.textContent = `${T('commande.bientot', '{error} — if you completed payment, your tickets will arrive by email shortly.', { error: e.message })} ${AIDE}`;
  }
 }

 const lireJson = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
 const prix = (c, dev) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: String(dev || 'eur').toUpperCase(), minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100); } catch (e) { return String(c / 100); } };
 const QRI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v7M14 20h3"/></svg>';
 const CH = '<svg class="cmd-ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
 const PART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
 const AMIS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 1.8 6 5"/></svg>';

 /* billet compact : 1er QR en vignette, soirée et porteurs ; les QR complets se déplient à la demande */
 function compact(tickets, o) {
  const zone = $('[data-cmd-ticket]');
  if (!zone || !tickets.length) { grille.hidden = false; return; }
  const evs = [...new Set(tickets.map(t => t.eventName).filter(Boolean))];
  const ev = evs.length > 1 ? T('commande.et_autres', '{name} + {n} more', { name: evs[0], n: evs.length - 1 }) : evs[0] || o.itemsPurchasedSummary || '';
  const date = evs.length === 1 ? tickets[0].eventDate : '';
  const gens = [...new Set(tickets.map(t => t.holderName).filter(Boolean))];
  const noms = gens.length > 3 ? T('commande.et_autres', '{name} + {n} more', { name: gens.slice(0, 2).join(', '), n: gens.length - 2 }) : gens.join(', ');
  const n = tickets.length;
  zone.innerHTML = `<div class="cmd-tk-h"><img class="cmd-tk-q" src="${x(tickets[0].qrCode)}" alt="" width="68" height="68"><div class="cmd-tk-i"><p class="mk-mono cmd-tk-k" data-cmd-ligne>${x([ev, date].filter(Boolean).join(' · '))}</p><b>${x(`${n} ${n === 1 ? T('commande.un_billet', 'ticket') : T('commande.plusieurs_billets', 'tickets')}`)}${noms ? ' · ' + x(noms) : ''}</b></div></div>
  <button class="cmd-tk-b" type="button" data-cmd-qr aria-expanded="false" aria-controls="cmd-billets">${QRI}<span>${x(n === 1 ? T('commande.voir_qr_un', 'Show QR code') : T('commande.voir_qr', 'Show QR codes'))}</span>${CH}</button>`;
  zone.hidden = false;
  const b = zone.querySelector('[data-cmd-qr]'), lib = b.querySelector('span'), voir = lib.textContent;
  b.addEventListener('click', () => {
   const ouvert = b.getAttribute('aria-expanded') !== 'true';
   b.setAttribute('aria-expanded', String(ouvert)); grille.hidden = !ouvert;
   lib.textContent = ouvert ? T('commande.masquer_qr', 'Hide QR codes') : voir;
   if (ouvert) grille.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  });
 }

 /* Après l'achat : destination de la commande, puis ce qu'on y ajoute (sinon la destination suivante) avec le message
    qui colle à l'état du site : release presque partie > soirée la plus vendue > jours avant le départ > semaine à compléter. */
 function apres(o, offres, dispo, ecrire) {
  const soirees = (offres && Array.isArray(offres.soirees) ? offres.soirees : []);
  const passes = (offres && Array.isArray(offres.passes) ? offres.passes : []);
  const parId = {}; ((dispo && dispo.events) || []).forEach(v => { if (v && v.ticketId) parId[v.ticketId] = v; });
  const achetes = (o.itemsPurchased || []).map(i => i.ticketId).filter(Boolean);
  const noms = (o.itemsPurchased || []).map(i => String(i.name || '').toLowerCase());
  const miennes = soirees.filter(s => achetes.includes(s.id) || noms.includes(String(s.nom).toLowerCase()));
  const groupe = (miennes[0] || {}).groupe || (passes.find(p => achetes.includes(p.id)) || {}).groupe || '';
  const villeDe = g => (soirees.find(s => s.groupe === g && s.ville) || {}).ville || '';
  const ville = villeDe(groupe);
  if (ville) ecrire(ville);
  const ouverte = s => !(parId[s.id] && parId[s.id].soldOut) && !achetes.includes(s.id) && !miennes.includes(s);
  const devise = (miennes[0] || {}).devise;
  let liste = groupe ? soirees.filter(s => s.groupe === groupe && ouverte(s) && (!devise || s.devise === devise)) : [];
  let etat = null;
  if (!liste.length) {
   const autre = soirees.find(s => s.groupe && s.groupe !== groupe && ouverte(s));
   if (autre) { liste = soirees.filter(s => s.groupe === autre.groupe && ouverte(s)); etat = { g: autre.groupe, titre: T('commande.o_suivant', 'Your next stop: {city}', { city: villeDe(autre.groupe) || autre.nom }), fl: T('commande.o_suivant_fl', 'Tickets are on sale now.') }; }
  }
  const vivant = s => { const a = parId[s.id] && parId[s.id].activeTier; return a && Number.isFinite(a.amount) ? a.amount : s.prix; };
  if (!etat && liste.length) etat = fomo(liste, parId, miennes, o, ville || villeDe(groupe), vivant) || { titre: T('commande.o_semaine', 'Complete your {city} week', { city: ville || liste[0].nom }), fl: T('commande.o_semaine_fl', 'Lock today’s price before the next release.') };
  offrir(liste, etat, vivant, groupe);
  amis(groupe || (etat && etat.g) || '', o);
  invit(groupe || (etat && etat.g) || '', o);
 }

 function fomo(liste, parId, miennes, o, ville, vivant) {
  for (const s of liste) {
   const v = parId[s.id], a = v && v.activeTier;
   if (!a || !(a.reste <= 25)) continue;
   const suivant = (v.tiers || []).find(t => Number(t.amount) > Number(a.amount) && !t.soldOut);
   const now = prix(vivant(s), s.devise);
   return { s, point: 1, titre: T('commande.o_release', '{release} is almost gone', { release: a.name || s.nom }),
    fl: suivant ? T('commande.o_release_fl', 'Next release: {next} a night. Lock {now} now.', { next: prix(suivant.amount, s.devise), now }) : T('commande.o_release_fl_court', 'Lock {now} before it goes.', { now }) };
  }
  const vite = liste.filter(s => parId[s.id] && parId[s.id].rang).sort((a, b) => parId[a.id].rang - parId[b.id].rang)[0];
  if (vite && parId[vite.id].rang <= 3) return { s: vite, point: 1, titre: T('commande.o_vite', '{name} is selling fast', { name: vite.nom }), fl: T('commande.o_vite_fl', 'Add it before it sells out.') };
  const dates = miennes.map(s => s.date).concat((o.itemsPurchased || []).map(i => i.date)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || '')).sort();
  if (dates.length && ville) {
   const jours = Math.round((Date.parse(dates[0] + 'T12:00:00Z') - Date.now()) / 864e5);
   if (jours >= 1 && jours <= 14) return { titre: jours === 1 ? T('commande.o_demain', '{city} starts tomorrow', { city: ville }) : T('commande.o_jours', '{city} starts in {n} days', { city: ville, n: jours }), fl: T('commande.o_jours_fl', 'Book your other nights before the week starts.') };
  }
  return null;
 }

 function offrir(liste, etat, vivant, groupe) {
  const bloc = $('[data-cmd-offres]');
  if (!bloc || !liste.length || !etat) return;
  if (etat.s) liste = [etat.s].concat(liste.filter(s => s !== etat.s));
  liste = liste.slice(0, 8);
  bloc.querySelector('[data-cmd-offre-titre]').textContent = etat.titre;
  bloc.querySelector('[data-cmd-offre-fomo]').innerHTML = (etat.point ? '<i class="cmd-dot" aria-hidden="true"></i>' : '') + `<span>${x(etat.fl)}</span>`;
  const tout = bloc.querySelector('[data-cmd-tout]'), g = etat.g || groupe;
  if (g) { tout.href = g + '#programme'; tout.textContent = T('commande.voir_tout', 'See all'); tout.hidden = false; }
  bloc.querySelector('[data-cmd-rail]').innerHTML = liste.map(s => {
   const p = prix(vivant(s), s.devise);
   return `<li class="cmd-c2"><a class="cmd-c2-l" href="${x(s.href)}" tabindex="-1" aria-hidden="true">${s.image ? `<img src="${x(s.image)}" alt="" width="320" height="180" loading="lazy" decoding="async">` : '<span class="cmd-c2-ph"></span>'}</a>
   <div class="cmd-c2-b"><a class="cmd-c2-n" href="${x(s.href)}">${x(s.nom)}</a><p class="cmd-c2-d">${x(s.quand || '')}</p>
   <button class="cmd-add" type="button" data-cmd-add="${x(s.id)}" aria-label="${x(T('commande.ajouter_aria', 'Add {name} to cart, {price}', { name: s.nom, price: p }))}">${x(T('commande.ajouter', '+ Add · {price}', { price: p }))}</button></div></li>`;
  }).join('');
  bloc.hidden = false;
  bloc.addEventListener('click', ev => {
   const b = ev.target.closest('[data-cmd-add]');
   if (!b || b.disabled) return;
   const s = liste.find(z => z.id === b.dataset.cmdAdd);
   if (!s || !window.MK || !window.MK.chargerPanier) return;
   b.disabled = true;
   window.MK.chargerPanier().then(c => {
    c.add({ id: s.id, name: s.nom, price: vivant(s), currency: s.devise });
    b.textContent = T('commande.ajoute', 'Added'); b.classList.add('est-ajoute');
    if (window.mkMesure) window.mkMesure('confirmation_add', { ticket: s.id });
   }, () => { b.disabled = false; });
  });
 }

 function amis(groupe, o) {
  const ul = $('[data-cmd-amis]');
  if (!ul) return;
  const nom = ((o.itemsPurchased || [])[0] || {}).name || o.itemsPurchasedSummary || '';
  const lien = location.origin + (groupe || '/');
  ul.innerHTML = `<li><button type="button" data-cmd-partage><span class="cmd-ai">${PART}</span><span class="cmd-at"><b>${x(T('commande.partager', 'Share the event'))}</b><span>${x(T('commande.partager_d', 'Send {name} to your friends', { name: nom }))}</span></span>${CH}</button></li>`
   + (groupe ? `<li><a href="${x(groupe + '#programme')}"><span class="cmd-ai">${AMIS}</span><span class="cmd-at"><b>${x(T('commande.groupe', 'Coming with friends?'))}</b><span>${x(T('commande.groupe_d', 'Book together: each friend pays their part'))}</span></span>${CH}</a></li>` : '');
  ul.hidden = false;
  ul.querySelector('[data-cmd-partage]').addEventListener('click', async () => {
   try {
    if (navigator.share) { await navigator.share({ title: nom, url: lien }); return; }
    await navigator.clipboard.writeText(lien); msg.textContent = T('commande.copie', 'Link copied.');
   } catch (e) { /* partage annulé : rien à signaler */ }
  });
 }

 /* Lien d'invitation (Réglages › Invitations) : billet cadeau, lien personnel à copier ou envoyer ; absent si coupé. */
 const GIFT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v10H4zM2 7h20v4H2zM12 7v14M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1"/></svg>';
 const COPIE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
 function invit(groupe, o) {
  const zone = $('[data-cmd-invit-zone]'), v = o.invitation;
  if (!zone || !v || !/^[a-z0-9]{8}$/.test(v.code || '')) return;
  const seuil = Number.isInteger(v.seuil) && v.seuil > 1 ? v.seuil : 4, faites = Math.max(0, Math.min(seuil - 1, Number(v.faites) || 0));
  const url = new URL((groupe || '/').split('#')[0], location.origin); url.search = 'i=' + v.code;
  const lien = url.href, court = url.host + url.pathname.replace(/\/$/, '') + url.search;
  const pts = Array.from({ length: seuil }, (_, i) => `<i class="cmd-iv-pt${i < faites ? ' on' : ''}${i === seuil - 1 ? ' g' : ''}">${i === seuil - 1 ? GIFT : ''}</i>`).join('');
  zone.innerHTML = `<section class="cmd-iv" data-cmd-invit aria-labelledby="cmd-iv-t"><div class="cmd-iv-l">
   <p class="mk-mono cmd-iv-k">${x(T('commande.invit_k', 'Your invite link'))}</p>
   <h2 id="cmd-iv-t">${x(T('commande.invit_titre', 'Bring {n}, party free', { n: seuil }))}</h2>
   <p class="cmd-iv-s">${x(T('commande.invit_texte', 'Friends book {n} nights with your link: your next night is on us.', { n: seuil }))}</p>
   <span class="cmd-iv-pts" role="img" aria-label="${x(T('commande.invit_progres', '{done} of {n} nights booked by friends', { done: faites, n: seuil }))}">${pts}</span>
   <div class="cmd-iv-rg"><div class="cmd-iv-ln"><span data-cmd-invit-lien>${x(court)}</span><button type="button" data-cmd-invit-copier aria-label="${x(T('commande.invit_copier', 'Copy my link'))}">${COPIE}</button></div>
   <button class="cmd-iv-b" type="button" data-cmd-invit-partage aria-label="${x(T('commande.invit_envoyer', 'Send my link'))}">${PART}<span>${x(T('commande.invit_envoyer', 'Send my link'))}</span></button></div>
   <p class="cmd-iv-etat" data-cmd-invit-etat role="status" aria-live="polite"></p>
  </div><div class="cmd-iv-r" aria-hidden="true"><b>${x(T('commande.invit_talon', '1 free night'))}</b></div></section>`;
  const etat = zone.querySelector('[data-cmd-invit-etat]');
  const copier = async () => { try { await navigator.clipboard.writeText(lien); etat.textContent = T('commande.copie', 'Link copied.'); } catch (e) { etat.textContent = lien; } };
  zone.querySelector('[data-cmd-invit-copier]').addEventListener('click', copier);
  zone.querySelector('[data-cmd-invit-partage]').addEventListener('click', async () => {
   if (window.mkMesure) window.mkMesure('invite_share', {});
   if (!navigator.share) return copier();
   try { await navigator.share({ title: T('commande.invit_titre', 'Bring {n}, party free', { n: seuil }), url: lien }); } catch (e) { /* partage annulé */ }
  });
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
  if (!code) { retrouver(); return; }
  try {
   const r = await fetch(`/.netlify/functions/public-ticket?ticket=${encodeURIComponent(code)}`);
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('commande.erreur_billet', 'Unable to load ticket.'));
   grille.innerHTML = carte(d.ticket, d.ticket.qrImageUrl, null);
  } catch (e) { msg.textContent = e.message; }
 }

 /* Find my tickets : /ticket sans code → formulaire e-mail ; la réponse ne dit jamais si l'e-mail a des billets. */
 function retrouver() {
  const f = $('[data-cmd-retrouver]');
  if (!f) { msg.textContent = T('commande.sans_code', 'Missing ticket code.'); return; }
  titre.textContent = T('commande.rt_titre', 'Find my tickets');
  sous.textContent = T('commande.rt_sous', 'Lost the email with your tickets? We send it again.');
  f.querySelector('[data-rt-label]').textContent = T('commande.rt_label', 'Your email');
  f.querySelector('[data-rt-aide]').textContent = T('commande.rt_aide', 'We send a link to each of your upcoming tickets to the email used at checkout.');
  const champ = f.querySelector('input'), btn = f.querySelector('[data-rt-bouton]');
  btn.textContent = T('commande.rt_bouton', 'Email me my tickets');
  f.hidden = false; f.after(msg);
  const valide = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(champ.value.trim());
  champ.addEventListener('blur', () => { if (champ.value.trim() && !valide()) { champ.setAttribute('aria-invalid', 'true'); msg.textContent = T('commande.rt_invalide', 'Enter a valid email address.'); } });
  champ.addEventListener('input', () => { champ.removeAttribute('aria-invalid'); msg.textContent = ''; });
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   if (!valide()) { champ.setAttribute('aria-invalid', 'true'); msg.textContent = T('commande.rt_invalide', 'Enter a valid email address.'); champ.focus(); return; }
   btn.disabled = true; msg.textContent = T('commande.rt_envoi', 'Sending…');
   try {
    const r = await fetch('/.netlify/functions/retrouver-billets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: champ.value.trim() }) });
    if (r.status === 429) throw new Error(T('commande.rt_trop', 'Too many tries. Wait a few minutes, then try again.'));
    if (!r.ok) throw new Error(T('commande.rt_erreur', 'We could not send the email. Try again.'));
    msg.textContent = T('commande.rt_ok', 'If tickets match {email}, they are in your inbox in a minute. Check your spam folder too.', { email: champ.value.trim() });
   } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
  });
 }

 (type === 'merci' ? merci : billet)();
})();
