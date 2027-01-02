/* Retour de paiement et page billet : mêmes appels et mêmes messages que les anciennes pages,
   tout texte reçu est échappé avant affichage. */
(() => {
 const racine = document.querySelector('[data-commande]');
 if (!racine) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 /* réseau coupé (TypeError : « Load failed », « Failed to fetch ») : phrase claire ; sinon le message du serveur */
 const mot = (e, k, d) => (e instanceof TypeError ? T(k, d) : e.message);
 const type = racine.dataset.commande;
 const $ = s => racine.querySelector(s);
 const titre = $('[data-cmd-titre]'), sous = $('[data-cmd-sous]'), msg = $('[data-cmd-message]'), grille = $('[data-cmd-billets]');
 const params = new URLSearchParams(location.search);
 /* numéro de commande retiré de l'adresse dès le chargement (rendu.mjs) : gardé dans l'onglet */
 try { if (type === 'merci' && !params.has('session_id') && sessionStorage.getItem('mk-commande')) params.set('session_id', sessionStorage.getItem('mk-commande')); } catch (e) { /* stockage bloqué : l'adresse est restée entière */ }
 const AIDE = T('commande.aide', 'If you do not receive the QR code, write us a message: {contact}.', { contact: location.origin + '/contact' });
 const x = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
 const ligne = (k, v) => (v ? `<p><span class="mk-mono">${x(k)}</span>${x(v)}</p>` : '');
 /* Carte du billet (maquette QR B) : VIP en or (un QR pour toutes ses soirées), Elite en orange, 3X en cyan (un QR par soirée). */
 const GENRES = { vip: [], elite: ['commande.pass_elite', 'Elite Pass'], trois: ['commande.pass_trois', '3X Access'] };
 const genre = t => (Object.hasOwn(GENRES, t.genre || '') ? t.genre : '');
 const rangs = tickets => { const n = {}, i = {}; tickets.forEach(t => { const g = genre(t); if (g && g !== 'vip') n[g] = (n[g] || 0) + 1; }); return tickets.map(t => { const g = genre(t); if (!g || g === 'vip' || n[g] < 2) return ''; i[g] = (i[g] || 0) + 1; return i[g] + '/' + n[g]; }); };
 const carte = (t, qr, lien, rang = '') => { const g = genre(t), so = Array.isArray(t.soirees) ? t.soirees : []; return `<article class="cmd-b${g ? ' cmd-b--' + g : ''}">
  <div class="cmd-bt">${g && g !== 'vip' ? `<p class="cmd-pp-l"><span class="cmd-pp">${x(T(...GENRES[g]))}</span>${rang ? `<span>${x(rang)}</span>` : ''}</p>` : `<span class="mk-mono">${x(T('commande.billet', 'Makena ticket'))}</span>`}<h2>${x(t.eventName)}</h2><p class="cmd-nom">${x(t.holderName)}</p>${so.length ? `<p class="cmd-vip"><b>${x(T('commande.vip_soirees', '{n} parties · 1 QR code', { n: so.length }))}</b><span>${x(T('commande.vip_scan', 'scanned once at each party'))}</span></p><p class="cmd-vip-l">${so.map(z => x(z.name)).join(' · ')}</p>` : ''}${so.length ? '' : ligne(T('commande.palier', 'Tier'), t.tierName)}${ligne(T('commande.date', 'Date'), t.eventDate)}${ligne(T('commande.heure', 'Time'), t.eventTime)}${ligne(T('commande.lieu', 'Location'), t.eventLocation)}</div>
  <img class="cmd-qr" src="${x(qr)}" alt="${x(T('commande.qr', 'QR code for {code}', { code: t.code }))}" width="220" height="220">
  <p class="cmd-code" aria-label="${x(T('commande.code', 'Ticket code'))}">${x(t.code)}</p>
  <p class="cmd-etat">${x(t.status)}</p>
  ${lien ? `<a class="mk-btn mk-btn--line" href="${x(lien)}" target="_blank" rel="noopener">${x(T('commande.ouvrir', 'Open ticket page'))}</a>` : ''}
 </article>`; };

 async function merci() {
  const id = params.get('session_id');
  if (!id) {
   titre.textContent = T('commande.aucune', 'No order found'); sous.textContent = '';
   msg.textContent = T('commande.sans_session', 'No session ID found. If you completed a purchase, check your email for your tickets.') + ' ' + AIDE;
   return;
  }
  msg.textContent = T('commande.chargement', 'Loading your tickets…');
  /* squelette à la forme du billet pendant la lecture de la commande */
  const sq = document.createElement('div'); sq.className = 'cmd-sq'; sq.setAttribute('aria-hidden', 'true');
  sq.innerHTML = '<span class="cmd-sq-b cmd-sq-h"></span><span class="cmd-sq-b cmd-sq-t"></span><span class="cmd-sq-b cmd-sq-s"></span><span class="cmd-sq-b cmd-sq-q"></span>';
  msg.after(sq);
  /* propositions lues en parallèle : la page des billets ne les attend jamais */
  const suite = Promise.all([lireJson('/.netlify/functions/offres'), lireJson('/.netlify/functions/ticket-availability')]);
  try {
   const r = await fetch(`/.netlify/functions/get-checkout-session?session_id=${encodeURIComponent(id)}`);
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('commande.erreur_billets', 'Unable to load tickets.'));
   /* panier vidé seulement une fois le paiement confirmé par le serveur */
   const o = d.order || {}, tickets = d.tickets || [];
   viderPanier(id, o);
   if (o.rembourse) {
    titre.textContent = T('commande.rembourse', 'This order was refunded'); sous.textContent = '';
    msg.textContent = T('commande.rembourse_texte', 'Its tickets are no longer valid.') + ' ' + T('commande.rembourse_aide', 'A question? Write us a message: {contact}.', { contact: location.origin + '/contact' });
    return;
   }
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
   racine.__tickets = tickets; compact(tickets, o);
   const rg = rangs(tickets); grille.innerHTML = tickets.map((t, i) => carte(t, t.qrCode, t.ticketPageUrl, rg[i])).join('');
   suite.then(([offres, dispo]) => apres(o, offres, dispo, ecrire)).catch(() => apres(o, null, null, ecrire));
  } catch (e) {
   titre.textContent = T('commande.probleme', 'Something went wrong'); sous.textContent = '';
   msg.textContent = `${T('commande.bientot', '{error} — if you completed payment, your tickets will arrive by email shortly.', { error: mot(e, 'commande.coupure', 'Connection lost. Reload this page') })} ${AIDE}`;
  } finally { sq.remove(); }
 }

 /* une seule fois par commande (page rouverte plus tard : le nouveau panier reste) ; seules les lignes payées partent :
    part d'un groupe, achat direct, soirée ajoutée entre-temps dans un autre onglet. Liste inconnue : tout, si ce paiement est parti d'ici */
 function viderPanier(id, o) {
  try {
   const cle = 'mk_vide_' + String(id).slice(0, 80);
   if (localStorage.getItem(cle)) return;
   const pris = new Set((o.itemsPurchased || []).map(i => i && i.ticketId).filter(Boolean));
   if (pris.size) {
    const reste = (JSON.parse(localStorage.getItem('makena_cart') || '[]') || []).filter(l => l && !pris.has(l.ticketId));
    localStorage.setItem('makena_cart', JSON.stringify(reste));
   } else if (sessionStorage.getItem('mk-paiement') === id && sessionStorage.getItem('mk-paiement-direct') !== id) localStorage.removeItem('makena_cart');
   if (sessionStorage.getItem('mk-paiement') === id && sessionStorage.getItem('mk-paiement-direct') !== id) sessionStorage.removeItem('mk-code'); /* panier payé : son code promo part avec lui */
   localStorage.setItem(cle, '1');
   document.dispatchEvent(new CustomEvent('makena:cart')); /* la pastille de l'en-tête suit */
  } catch (e) { /* stockage interdit */ }
 }

 const lireJson = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
 const prix = (c, dev) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: String(dev || 'eur').toUpperCase(), minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100); } catch (e) { return String(c / 100); } };
 const QRI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v7M14 20h3"/></svg>';
 const CH = '<svg class="cmd-ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
 const PART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
 const AMIS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 1.8 6 5"/></svg>';

 const CALI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

 /* billet (maquette 4) : couverture, nom, 2 lignes d'infos sans coupe, QR codes à la demande, Calendar ; talon rempli ensuite */
 function compact(tickets, o) {
  const zone = $('[data-cmd-ticket]');
  if (!zone || !tickets.length) { grille.hidden = false; return; }
  const evs = [...new Set(tickets.map(t => t.eventName).filter(Boolean))];
  const ev = evs.length > 1 ? T('commande.et_autres', '{name} + {n} more', { name: evs[0], n: evs.length - 1 }) : evs[0] || o.itemsPurchasedSummary || '';
  const t0 = evs.length === 1 ? tickets[0] : {};
  const gens = [...new Set(tickets.map(t => t.holderName).filter(Boolean))];
  const noms = gens.length > 3 ? T('commande.et_autres', '{name} + {n} more', { name: gens.slice(0, 2).join(', '), n: gens.length - 2 }) : gens.join(', ');
  const n = tickets.length;
  const l1 = [t0.eventDate, t0.eventTime].filter(Boolean).join(' · ');
  const l2 = [t0.eventLocation, `${n} ${n === 1 ? T('commande.un_billet', 'ticket') : T('commande.plusieurs_billets', 'tickets')}`].filter(Boolean).join(' · ');
  const ics = calendrier(tickets, o);
  zone.innerHTML = `<div class="cmd-tk-h"><img class="cmd-tk-cv" alt="" width="300" height="100" hidden><div class="cmd-tk-i"><p class="cmd-tk-n">${x(ev)}</p>${l1 ? `<p class="cmd-tk-d" data-cmd-ligne>${x(l1)}</p>` : ''}<p class="cmd-tk-d">${x(l2)}</p>${noms ? `<p class="cmd-tk-d cmd-tk-p">${x(noms)}</p>` : ''}</div></div>
  <div class="cmd-tk-a"><button class="cmd-tk-b" type="button" data-cmd-qr aria-expanded="false" aria-controls="cmd-billets">${QRI}<span>${x(T('commande.qr_court', 'QR codes'))}</span></button>${ics ? `<button class="cmd-tk-b" type="button" data-cmd-cal>${CALI}<span>${x(T('commande.calendrier', 'Calendar'))}</span></button>` : ''}</div>
  <div class="cmd-tal" data-cmd-talon hidden></div>`;
  zone.hidden = false; if (window.mkEntre) window.mkEntre(zone);
  const b = zone.querySelector('[data-cmd-qr]'), lib = b.querySelector('span'), voir = lib.textContent;
  b.addEventListener('click', () => {
   const ouvert = b.getAttribute('aria-expanded') !== 'true';
   b.setAttribute('aria-expanded', String(ouvert)); if (window.mkMontrer) window.mkMontrer(grille, ouvert); else grille.hidden = !ouvert;
   lib.textContent = ouvert ? T('commande.masquer_qr', 'Hide QR codes') : voir;
   if (ouvert) grille.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  });
  const c = zone.querySelector('[data-cmd-cal]');
  if (c) c.addEventListener('click', () => {
   const a = document.createElement('a'), u = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
   a.href = u; a.download = 'makena-' + (String(ev).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event') + '.ics';
   document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
   if (window.mkMesure) window.mkMesure('calendar_add', {});
  });
 }

 /* .ics : une soirée par date achetée ; heure de début (et de fin) lue dans l'horaire du billet, sinon journée entière */
 function calendrier(tickets, o) {
  const items = (o.itemsPurchased || []).filter(i => /^\d{4}-\d{2}-\d{2}$/.test(i.date || ''));
  if (!items.length) return '';
  const esc = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const pad = v => String(v).padStart(2, '0');
  const heures = t => [...String(t || '').matchAll(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/gi)].map(m => ((Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2] || 0));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = items.map((i, k) => {
   const t = tickets.find(z => z.eventName === i.name) || (items.length === 1 ? tickets[0] : {}) || {};
   const j = i.date.replace(/-/g, ''), h = heures(t.eventTime);
   let quand;
   if (h.length) {
    const fin = h[1] != null ? h[1] : h[0] + 240, d2 = new Date(Date.UTC(+j.slice(0, 4), +j.slice(4, 6) - 1, +j.slice(6, 8) + (fin <= h[0] ? 1 : 0)));
    const jf = d2.getUTCFullYear() + pad(d2.getUTCMonth() + 1) + pad(d2.getUTCDate()), hm = m => pad(Math.floor(m / 60) % 24) + pad(m % 60) + '00';
    quand = `DTSTART:${j}T${hm(h[0])}\r\nDTEND:${jf}T${hm(fin)}`;
   } else quand = `DTSTART;VALUE=DATE:${j}`;
   return ['BEGIN:VEVENT', `UID:${esc((o.id || 'mk') + '-' + k)}@makenaevents.com`, `DTSTAMP:${stamp}`, quand, `SUMMARY:${esc(i.name || t.eventName)}`, t.eventLocation ? `LOCATION:${esc(t.eventLocation)}` : '', 'END:VEVENT'].filter(Boolean).join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Makena//Tickets//EN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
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
  if (!o.vip) offrir(liste, etat, vivant, groupe); /* VIP : toutes les soirées sont déjà à lui, rien d'autre à proposer */
  const cv = racine.querySelector('.cmd-tk-cv'), img = (miennes[0] || {}).image;
  if (cv && img) { cv.src = img; cv.hidden = false; }
  amis(groupe || (etat && etat.g) || '', o);
  talon(groupe, o, miennes[0] || {});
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
  if (g) { tout.href = g + '#programme'; tout.textContent = T('commande.voir_tout', 'See all'); tout.hidden = false; if (window.mkEntre) window.mkEntre(tout); }
  bloc.querySelector('[data-cmd-rail]').innerHTML = liste.map(s => {
   const p = prix(vivant(s), s.devise);
   return `<li class="cmd-c2"><a class="cmd-c2-l" href="${x(s.href)}" tabindex="-1" aria-hidden="true">${s.image ? `<img src="${x(s.image)}" alt="" width="320" height="180" loading="lazy" decoding="async">` : '<span class="cmd-c2-ph"></span>'}</a>
   <div class="cmd-c2-b"><a class="cmd-c2-n" href="${x(s.href)}">${x(s.nom)}</a><p class="cmd-c2-d">${x(s.quand || '')}</p>
   <button class="cmd-add" type="button" data-cmd-add="${x(s.id)}" aria-label="${x(T('commande.ajouter_aria', 'Add {name} to cart, {price}', { name: s.nom, price: p }))}">${x(T('commande.ajouter', '+ Add · {price}', { price: p }))}</button></div></li>`;
  }).join('');
  bloc.hidden = false; if (window.mkEntre) window.mkEntre(bloc);
  bloc.addEventListener('click', ev => {
   const b = ev.target.closest('[data-cmd-add]');
   if (!b || b.disabled) return;
   const s = liste.find(z => z.id === b.dataset.cmdAdd);
   if (!s || !window.MK || !window.MK.chargerPanier) return;
   b.disabled = true;
   const fin = window.mkCharge ? window.mkCharge(b) : () => {};
   window.MK.chargerPanier().then(c => {
    if (!c.add({ id: s.id, name: s.nom, price: vivant(s), currency: s.devise })) { b.disabled = false; fin(false); return; }
    b.textContent = T('commande.ajoute', 'Added'); b.classList.add('est-ajoute'); fin(true);
    if (window.mkMesure) window.mkMesure('confirmation_add', { ticket: s.id });
   }, () => { b.disabled = false; fin(false); });
  });
 }

 function amis(groupe, o) {
  const ul = $('[data-cmd-amis]');
  if (!ul || !groupe) return;
  ul.innerHTML = `<li><a href="${x(groupe + '#programme')}"><span class="cmd-ai">${AMIS}</span><span class="cmd-at"><b>${x(T('commande.groupe', 'Coming with friends?'))}</b><span>${x(T('commande.groupe_d', 'Book together: each friend pays their part'))}</span></span>${CH}</a></li>`;
  ul.hidden = false; if (window.mkEntre) window.mkEntre(ul);
 }

 /* Lien d'invitation (Réglages › Invitations) : billet cadeau, lien personnel à copier ou envoyer ; absent si coupé. */
 const GIFT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v10H4zM2 7h20v4H2zM12 7v14M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1"/></svg>';
 const COPIE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
 const ZOOM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
 const FERME = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
 const MELANGE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';
 const NOMS_C = { '#219c9a': 'Teal', '#e02c69': 'Pink', '#f58423': 'Orange', '#FBF7EF': 'Cream', '#151515': 'Black' };

 /* Talon du billet : carte « I'm going » (Admin › Pages › carte) fusionnée avec le lien d'invitation (Réglages › Invitations).
    La story porte le lien d'invitation ; carte coupée → talon d'invitation seul ; les deux coupés → pas de talon. */
 function talon(groupe, o, soiree) {
  const zone = $('[data-cmd-ticket]'), tal = $('[data-cmd-talon]');
  if (!zone || !tal) return;
  const v = o.invitation;
  const inv = zone.hasAttribute('data-cmd-invit-zone') && v && /^[a-z0-9]{8}$/.test(v.code || '');
  const S = window.MKStory, carte = zone.hasAttribute('data-cmd-carte') && S;
  if (!inv && !carte) return;
  const seuil = inv && Number.isInteger(v.seuil) && v.seuil > 1 ? v.seuil : 4, faites = inv ? Math.max(0, Math.min(seuil - 1, Number(v.faites) || 0)) : 0;
  const url = new URL((groupe || '/').split('#')[0], location.origin); if (inv) url.search = 'i=' + v.code;
  const lien = url.href, court = url.host + url.pathname.replace(/\/$/, '') + url.search;
  const titreT = inv ? T('commande.invit_titre', 'Bring {n}, party free', { n: seuil, free: Number(v.offertes) > 1 ? Number(v.offertes) : 1 }) : T('commande.story_titre', 'Show you’re going');
  const pts = inv ? `<span class="cmd-iv-pts" role="img" aria-label="${x(T('commande.invit_progres', '{done} of {n} nights booked by friends', { done: faites, n: seuil }))}">${Array.from({ length: seuil }, (_, i) => `<i class="cmd-iv-pt${i < faites ? ' on' : ''}"></i>`).join('')}<span aria-hidden="true">${x(T('commande.invit_progres_c', '{done} of {n} nights booked', { done: faites, n: seuil }))}</span></span>` : '';
  const bouton = carte ? `<button class="cmd-pl" type="button" data-cmd-story-partage>${PART}<span>${x(T('commande.story_partager', 'Share to story'))}</span></button>${zone.hasAttribute('data-cmd-carte-perso') ? `<button class="cmd-bo" type="button" data-cmd-story-ajouter>${x(T('commande.story_ajouter', 'Add my photo'))}</button><input type="file" accept="image/*" hidden tabindex="-1" aria-hidden="true"><p class="cmd-st-pv">${x(T('commande.story_prive', 'Your photo stays on your phone.'))}</p>` : ''}`
   : `<button class="cmd-pl" type="button" data-cmd-invit-partage aria-label="${x(T('commande.invit_envoyer', 'Send my link'))}">${PART}<span>${x(T('commande.invit_envoyer', 'Send my link'))}</span></button>`;
  tal.innerHTML = `<div class="cmd-cut" aria-hidden="true"></div><section class="cmd-tal-in"${inv ? ' data-cmd-invit' : ''} aria-labelledby="cmd-iv-t">
   ${carte ? `<button class="cmd-st-mini" type="button" data-cmd-story-mini aria-label="${x(T('commande.story_modifier', 'Edit my story card'))}"><canvas width="1080" height="1920"></canvas><span class="cmd-st-zm">${ZOOM}</span></button>` : ''}
   <div class="cmd-tal-t"><p class="cmd-iv-t" id="cmd-iv-t">${x(titreT)}</p>${pts}${bouton}</div></section>
   ${inv ? `<div class="cmd-iv-ln"><span data-cmd-invit-lien>${x(court)}</span><button type="button" data-cmd-invit-copier aria-label="${x(T('commande.invit_copier', 'Copy my link'))}">${COPIE}</button></div>` : ''}
   ${inv && v.ambassadeur ? `<a class="cmd-iv-amb" href="/ambassador" data-cmd-invit-amb>${x(T('commande.invit_ambassadeur', 'Become an ambassador'))}</a>` : ''}
   <p class="cmd-iv-etat" data-cmd-invit-etat role="status" aria-live="polite"></p>`;
  tal.hidden = false; if (window.mkEntre) window.mkEntre(tal);
  const etat = tal.querySelector('[data-cmd-invit-etat]');
  const copier = async () => { try { await navigator.clipboard.writeText(lien); etat.textContent = T('commande.copie', 'Link copied.'); } catch (e) { etat.textContent = lien; } };
  const cp = tal.querySelector('[data-cmd-invit-copier]'); if (cp) cp.addEventListener('click', copier);
  const env = tal.querySelector('[data-cmd-invit-partage]');
  if (env) env.addEventListener('click', async () => {
   if (window.mkMesure) window.mkMesure('invite_share', {});
   if (!navigator.share) return copier();
   try { await navigator.share({ title: titreT, url: lien }); } catch (e) { /* partage annulé */ }
  });
  if (carte) story(tal, o, soiree, lien, etat);
 }

 /* Carte « I'm going » : une image (canvas) pour la miniature, la fenêtre de réglages et le partage ; fichier préparé
    d'avance pour que le partage parte dans le geste de l'utilisateur (Safari). */
 function story(tal, o, soiree, lien, etat) {
  const S = window.MKStory, zone = $('[data-cmd-ticket]');
  let photos = []; try { photos = JSON.parse(zone.getAttribute('data-cmd-carte') || '[]').filter(p => typeof p === 'string'); } catch (e) { photos = []; }
  if (!photos.length) photos = ['/images/background-picture.jpg'];
  const t0 = (o.tickets || [])[0] || {};
  const tk = racine.__tickets || [];
  const t = tk[0] || t0;
  /* perso : photo du client (canvas réduit, gardé dans la page), cadre : sa position ; nomVu : prénom réglé à la main */
  const etatC = { nom: true, nomVu: false, couleur: '#e02c69', photo: Math.floor(Math.random() * photos.length), perso: null, cadre: null };
  const evNom = soiree.nom || t.eventName || ((o.itemsPurchased || [])[0] || {}).name || '';
  const donnees = () => ({ couverture: soiree.image || '', photo: photos[etatC.photo], perso: etatC.perso, cadre: etatC.cadre, logo: '/images/logo-makena-2026.png', event: evNom,
   infos: [t.eventDate, t.eventTime, t.eventLocation || soiree.ville].filter(Boolean).join(' · '),
   prenom: String(o.customerName || '').trim().split(/\s+/)[0], nom: etatC.nom, couleur: etatC.couleur,
   suite: T('commande.story_va', 'is going'), seul: T('commande.story_seul', 'I’m going') });
  const mini = tal.querySelector('[data-cmd-story-mini] canvas');
  let fichier = null, dlg = null, tour = 0, enCours = null;
  /* l'image prête n'est plus à jour dès qu'un réglage change : jamais d'ancienne carte partagée */
  const rendre = () => { fichier = null; return (enCours = dessinerTout().catch(() => { fichier = null; })); };
  const dessinerTout = async () => {
   const n = ++tour, cibles = [mini, dlg && dlg.querySelector('canvas')].filter(Boolean);
   cibles.forEach(c => { c.dataset.pret = '0'; });
   const d = donnees();
   for (const c of cibles) await S.dessiner(c, d);
   if (n !== tour) return;
   cibles.forEach(c => { c.dataset.pret = '1'; });
   let f = null; try { f = await S.fichier(mini, !!d.perso); } catch (e) { /* mémoire pleine : le lien seul est partagé */ }
   if (n === tour) fichier = f;
  };
  /* pendant le geste, seule la grande carte est redessinée, une fois par image */
  let trame = 0;
  const apercu = () => { if (!trame) trame = requestAnimationFrame(() => { trame = 0; if (dlg) S.dessiner(dlg.querySelector('canvas'), donnees()).catch(() => {}); }); };
  const nomPhoto = () => (etatC.perso ? T('commande.story_changer', 'Change my photo') : T('commande.story_ajouter', 'Add my photo'));
  const maj = () => {
   const at = tal.querySelector('[data-cmd-story-ajouter]'); if (at) at.textContent = nomPhoto();
   if (!dlg) return;
   const p = !!etatC.perso, z = dlg.querySelector('[data-cmd-story-zoom]'), a = dlg.querySelector('[data-cmd-story-ajouter]'), g = dlg.querySelector('canvas');
   dlg.querySelector('[data-cmd-story-nom]').setAttribute('aria-checked', String(etatC.nom));
   dlg.classList.toggle('perso', p);
   if (z) { z.closest('.cmd-dlg-z').hidden = !p; z.value = p ? etatC.cadre.z : 1; }
   if (a) a.textContent = nomPhoto();
   if (p) { g.tabIndex = 0; g.setAttribute('aria-label', T('commande.story_cadrer', 'Drag to move, pinch to zoom')); } else { g.removeAttribute('tabindex'); g.setAttribute('aria-label', T('commande.story_fenetre', 'Your story card')); }
   const im = dlg.querySelector('[data-cmd-story-image]'); if (im) { URL.revokeObjectURL(im.src); im.remove(); g.hidden = false; }
   dlg.querySelector('[data-cmd-story-etat]').textContent = '';
  };
  let choix = 0;
  const brancherPhoto = bloc => {
   const bt = bloc.querySelector('[data-cmd-story-ajouter]'), ch = bloc.querySelector('input[type=file]'); if (!bt || !ch) return;
   bt.addEventListener('click', () => { ch.value = ''; ch.click(); });
   ch.addEventListener('change', async () => {
    const f = ch.files && ch.files[0]; if (!f) return;
    const n = ++choix, dire = t => { etat.textContent = dlg && dlg.open ? '' : t; if (dlg) dlg.querySelector('[data-cmd-story-etat]').textContent = t; };
    dire(''); bt.setAttribute('aria-busy', 'true');
    try {
     const img = await S.lirePhoto(f); if (n !== choix) return;
     etatC.perso = img; etatC.cadre = S.cadrer(img, { cx: .5, cy: .45, z: 1 }); if (!etatC.nomVu) etatC.nom = false;
     if (window.mkMesure) window.mkMesure('story_photo', {});
     if (dlg && dlg.open && !dlg.classList.contains('mk-sort')) { maj(); rendre(); } else ouvrir();
    } catch (e) { if (n === choix) dire(T('commande.story_illisible', 'We can’t open this photo. Try another one, or take a screenshot of it.')); }
    finally { bt.removeAttribute('aria-busy'); }
   });
  };
  const texte = `${evNom} · ${lien}`;
  /* navigateur intégré d'une appli (Instagram, TikTok…) : pas d'enregistrement direct, l'image s'affiche pour être gardée en appuyant dessus */
  const integre = () => /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|; wv\)/i.test(navigator.userAgent);
  const montrer = f => {
   if (!dlg || !dlg.open) ouvrir(true); else maj();
   const g = dlg.querySelector('canvas'), im = new Image(); im.className = 'cmd-dlg-c'; im.alt = T('commande.story_fenetre', 'Your story card'); im.setAttribute('data-cmd-story-image', ''); im.src = URL.createObjectURL(f);
   g.hidden = true; g.before(im); dlg.querySelector('[data-cmd-story-etat]').textContent = T('commande.story_appuyer', 'Press and hold your card to save it.');
  };
  /* un seul partage à la fois ; un téléphone qui ne répond jamais ne bloque pas le bouton plus de 4 s */
  let partage = 0;
  const partager = async () => { if (Date.now() - partage < 4000) return; const t = partage = Date.now(); try { await envoyer(); } finally { if (partage === t) partage = 0; } };
  const envoyer = async () => {
   if (window.mkMesure) window.mkMesure('story_share', { photo: etatC.perso ? 'own' : 'site' });
   if (!fichier && enCours) {
    const bts = [tal, dlg].filter(Boolean).map(z => z.querySelector('[data-cmd-story-partage]')); bts.forEach(z => z.setAttribute('aria-busy', 'true'));
    await enCours; bts.forEach(z => z.removeAttribute('aria-busy'));
   }
   const f = fichier;
   let possible = false; try { possible = !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { /* partage de fichier refusé : on enregistre l'image */ }
   if (possible) {
    try { await navigator.share({ files: [f], text: texte, title: evNom }); return; } catch (e) { if (e && (e.name === 'AbortError' || e.name === 'InvalidStateError')) return; /* geste expiré : on enregistre l'image */ }
   }
   if (f && integre()) { montrer(f); return; }
   if (f) { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
   const n = tour; copie(f ? T('commande.story_enregistree', 'Image saved. Link copied: paste it on your story.') : T('commande.copie', 'Link copied.'), () => n === tour);
  };
  /* la copie du lien n'est pas attendue (certains téléphones ne répondent pas) ; un message arrivé après un autre réglage est oublié */
  const copie = (t, utile = () => true) => { let p; try { p = navigator.clipboard.writeText(lien); } catch (e) { p = Promise.reject(e); } p.then(() => { if (utile()) dit(t); }, () => { if (utile()) dit(lien); }); };
  const dit = t => { const o = dlg && dlg.open; etat.textContent = o ? '' : t; if (dlg) dlg.querySelector('[data-cmd-story-etat]').textContent = o ? t : ''; };
  tal.querySelector('[data-cmd-story-partage]').addEventListener('click', partager);
  const ouvrir = garder => {
   if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'cmd-dlg mk-glisse'; dlg.setAttribute('data-cmd-story', ''); dlg.setAttribute('aria-labelledby', 'cmd-dlg-t');
    dlg.innerHTML = `<div class="cmd-dlg-s"><div class="cmd-dlg-h"><p class="cmd-dlg-tt" id="cmd-dlg-t">${x(T('commande.story_fenetre', 'Your story card'))}</p><button class="cmd-dlg-x" type="button" data-cmd-story-fermer aria-label="${x(T('commande.fermer', 'Close'))}">${FERME}</button></div>
     <canvas class="cmd-dlg-c" width="1080" height="1920" role="img"></canvas>
     <p class="cmd-dlg-e" data-cmd-story-etat role="status" aria-live="polite"></p>
     ${zone.hasAttribute('data-cmd-carte-perso') ? `<label class="cmd-dlg-l cmd-dlg-z" hidden><span>${x(T('commande.story_zoom', 'Zoom'))}</span><input type="range" min="1" max="3" step="0.05" value="1" data-cmd-story-zoom></label>
     <div class="cmd-dlg-p"><button class="cmd-bo" type="button" data-cmd-story-ajouter></button><input type="file" accept="image/*" hidden tabindex="-1" aria-hidden="true"><p class="cmd-st-pv">${x(T('commande.story_prive', 'Your photo stays on your phone.'))}</p></div>` : ''}
     <div class="cmd-dlg-r"><div class="cmd-dlg-l"><span id="cmd-dlg-nom">${x(T('commande.story_nom', 'Show my name'))}</span><button class="cmd-sw" type="button" role="switch" aria-checked="true" aria-labelledby="cmd-dlg-nom" data-cmd-story-nom></button></div>
     <div class="cmd-dlg-l" role="group" aria-label="${x(T('commande.story_couleur', 'Colour'))}">${S.COULEURS.map(c => `<button class="cmd-pt" type="button" data-couleur="${c}" aria-pressed="${c === etatC.couleur}" aria-label="${x(NOMS_C[c] || c)}" style="--c:${c}"></button>`).join('')}<button class="cmd-dlg-ph" type="button" data-cmd-story-photo aria-label="${x(T('commande.story_photo', 'New photo'))}">${MELANGE}</button></div>
     </div><div class="cmd-dlg-b"><button class="cmd-bo" type="button" data-cmd-story-lien>${x(T('commande.story_lien', 'Copy event link'))}</button><button class="cmd-pl" type="button" data-cmd-story-partage>${PART}<span>${x(T('commande.story_partager', 'Share to story'))}</span></button></div></div>`;
    document.body.append(dlg);
    const sw = dlg.querySelector('[data-cmd-story-nom]');
    sw.addEventListener('click', () => { etatC.nom = !etatC.nom; etatC.nomVu = true; maj(); rendre(); });
    dlg.querySelectorAll('[data-couleur]').forEach(b => b.addEventListener('click', () => {
     etatC.couleur = b.dataset.couleur; dlg.querySelectorAll('[data-couleur]').forEach(z => z.setAttribute('aria-pressed', String(z === b))); maj(); rendre();
    }));
    dlg.querySelector('[data-cmd-story-photo]').addEventListener('click', () => {
     choix++; if (etatC.perso) { etatC.perso = etatC.cadre = null; if (!etatC.nomVu) etatC.nom = true; } else etatC.photo = (etatC.photo + 1) % photos.length;
     maj(); rendre();
    });
    brancherPhoto(dlg);
    const zm = dlg.querySelector('[data-cmd-story-zoom]'), voir = c => { etatC.cadre = c; fichier = null; if (zm) zm.value = c.z; apercu(); };
    if (zm) { zm.addEventListener('input', () => { if (etatC.perso) voir(S.cadrer(etatC.perso, etatC.cadre, 0, 0, zm.value)); }); zm.addEventListener('change', rendre); }
    S.gestes(dlg.querySelector('canvas'), { lire: () => (etatC.perso ? { img: etatC.perso, cadre: etatC.cadre } : null), ecrire: voir, fin: rendre });
    dlg.querySelector('[data-cmd-story-lien]').addEventListener('click', () => { const n = tour; copie(T('commande.copie', 'Link copied.'), () => n === tour); });
    dlg.querySelector('[data-cmd-story-partage]').addEventListener('click', partager);
    dlg.querySelector('[data-cmd-story-fermer]').addEventListener('click', () => window.MK.fermer(dlg));
    dlg.addEventListener('click', ev => { if (ev.target === dlg) window.MK.fermer(dlg); });
   }
   /* fenêtre en train de descendre : elle remonte dès qu'elle est fermée */
   if (dlg.open && dlg.classList.contains('mk-sort')) { dlg.addEventListener('close', () => ouvrir(garder), { once: true }); return; }
   maj(); if (!dlg.open) dlg.showModal(); if (garder !== true) rendre();
  };
  tal.querySelector('[data-cmd-story-mini]').addEventListener('click', () => ouvrir());
  brancherPhoto(tal);
  rendre();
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
  } catch (e) { msg.textContent = mot(e, 'commande.reseau', 'Check your connection and try again.'); }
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
  f.hidden = false; f.after(msg); if (window.mkEntre) window.mkEntre(f);
  const valide = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(champ.value.trim());
  champ.addEventListener('blur', () => { if (champ.value.trim() && !valide()) { champ.setAttribute('aria-invalid', 'true'); msg.textContent = T('commande.rt_invalide', 'Enter a valid email address.'); } });
  champ.addEventListener('input', () => { champ.removeAttribute('aria-invalid'); msg.textContent = ''; });
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   if (!valide()) { champ.setAttribute('aria-invalid', 'true'); msg.textContent = T('commande.rt_invalide', 'Enter a valid email address.'); champ.focus(); return; }
   btn.disabled = true; msg.textContent = T('commande.rt_envoi', 'Sending…');
   const fin = window.mkCharge ? window.mkCharge(btn) : () => {};
   let ok = false;
   try {
    const r = await fetch('/.netlify/functions/retrouver-billets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: champ.value.trim() }) });
    if (r.status === 429) throw new Error(T('commande.rt_trop', 'Too many tries. Wait a few minutes, then try again.'));
    if (!r.ok) throw new Error(T('commande.rt_erreur', 'We could not send the email. Try again.'));
    msg.textContent = T('commande.rt_ok', 'If tickets match {email}, they are in your inbox in a minute. Check your spam folder too.', { email: champ.value.trim() });
    ok = true;
   } catch (e) { msg.textContent = mot(e, 'commande.reseau', 'Check your connection and try again.'); } finally { btn.disabled = false; fin(ok); }
  });
 }

 (type === 'merci' ? merci : billet)();
})();
