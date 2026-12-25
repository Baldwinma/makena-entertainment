/* Listes courtes, sans quitter la page. Tout élément [data-liste] ouvre :
   « notif:<page> » = Get notified, le billet rendu par le serveur (<template id="ls-billet">, festival.mjs) : e-mail d'abord,
   puis choix, ami à inviter, prénom et WhatsApp, tous facultatifs ;
   « attente:<billet> » = feuille de la liste d'attente d'une soirée complète, avec le seul champ e-mail.
   Sans script, un lien Get notified mène à la page Sign up comme avant. */
(() => {
 if (typeof HTMLDialogElement !== 'function') return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d) => String(TX[k] || d);
 const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
 const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, TEL = /^\+[0-9]{7,19}$/;
 let feuille = null, billet = null, liste = '';
 const mesurer = nom => { try { if (window.mkMesure) window.mkMesure(nom, {}); } catch (e) { /* la mesure ne casse jamais la page */ } };

 const fermer = d => (window.MK && window.MK.fermer ? window.MK.fermer(d) : d.close());
 const debloquer = () => document.documentElement.classList.remove('nt-bloque');
 const ouvrir = d => { document.documentElement.classList.add('nt-bloque'); d.showModal(); };
 async function poster(corps) {
  const r = await fetch('/.netlify/functions/liste-courte', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  if (!r.ok) throw new Error('liste ' + r.status);
 }
 /* message d'erreur sous un champ */
 const alerte = (champ, err) => m => { err.textContent = m; err.hidden = !m; champ.setAttribute('aria-invalid', m ? 'true' : 'false'); };
 /* bouton occupé pendant l'envoi ; rend vrai si c'est enregistré */
 async function envoyer(b, corps, echec) {
  const nom = b.textContent;
  b.disabled = true;
  const fin = window.mkCharge ? window.mkCharge(b, T('liste.envoi', 'Sending…')) : (b.textContent = T('liste.envoi', 'Sending…'), () => {});
  let ok = false;
  try { await poster(corps); ok = true; } catch (e) { echec(); }
  b.disabled = false; b.textContent = nom; fin(ok);
  return ok;
 }
 /* champ e-mail : vérifié en le quittant et à l'envoi */
 function formulaireEmail(f, err, corps, reussi) {
  const champ = f.querySelector('input'), montrer = alerte(champ, err), faux = () => montrer(T('liste.invalide', 'Enter a valid email address.'));
  champ.addEventListener('blur', () => { if (champ.value.trim() && !EMAIL.test(champ.value.trim())) faux(); });
  champ.addEventListener('input', () => montrer(''));
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   const email = champ.value.trim();
   if (!EMAIL.test(email)) { faux(); champ.focus(); return; }
   montrer('');
   if (await envoyer(f.querySelector('button'), corps(email), () => montrer(T('liste.erreur', 'We could not save your email. Please try again.')))) reussi(email);
  });
 }

 function creerFeuille() {
  const d = document.createElement('dialog');
  d.className = 'nt-sh ls-sh mk-glisse';
  d.setAttribute('aria-labelledby', 'ls-h');
  d.innerHTML = `<div class="nt-in"><div class="nt-hd"><span class="nt-grip" aria-hidden="true"></span><button type="button" class="nt-x" aria-label="${T('commun.fermer', 'Close')}">${X}</button></div>`
   + `<div class="nt-bd"><h2 id="ls-h" class="ls-h"></h2><p class="ls-p"></p>`
   + `<form class="ls-f" novalidate><label class="ls-l" for="ls-e">${T('liste.email', 'Email')}</label>`
   + `<input id="ls-e" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" enterkeyhint="send" maxlength="254" required aria-describedby="ls-err">`
   + `<p class="ls-err" id="ls-err" role="alert" hidden></p>`
   + `<button type="submit" class="mk-btn mk-btn--org ls-b">${T('liste.envoyer', 'Notify me')}</button></form>`
   + `<p class="ls-ok" role="status" hidden>${T('liste.ok', 'You’re on the list.')}</p></div></div>`;
  document.body.append(d);
  d.querySelector('.nt-x').addEventListener('click', () => fermer(d));
  d.addEventListener('click', ev => { if (ev.target === d) fermer(d); });
  d.addEventListener('close', debloquer);
  const f = d.querySelector('form'), ok = d.querySelector('.ls-ok');
  formulaireEmail(f, d.querySelector('.ls-err'), email => ({ email, liste }), () => { if (liste.startsWith('notif:')) mesurer('notif_sent'); f.hidden = true; ok.hidden = false; if (window.mkEntre) window.mkEntre(ok); });
  return d;
 }

 function creerBillet(modele) {
  const d = document.createElement('dialog'), $ = s => d.querySelector(s), quoi = liste;
  d.className = 'lb-sh mk-glisse';
  d.setAttribute('aria-labelledby', 'lb-h');
  d.append(modele.content.cloneNode(true));
  document.body.append(d);
  let inscrit = '', attend = 0;
  const un = Boolean($('[data-lb-un]')); /* séjour : une seule chambre */
  const choix = () => [...d.querySelectorAll('[data-lb-choix][aria-pressed="true"]')].map(b => b.dataset.lbChoix);
  /* accueil : chaque ville choisie est aussi une liste (« notif:<ville> »), prévenue à l'ouverture de ses ventes */
  const villes = () => [...d.querySelectorAll('[data-lb-ville][aria-pressed="true"]')].map(b => b.dataset.lbVille);
  const garder = () => { if (d.dataset.fin) d.querySelectorAll('[data-lb-ville][aria-pressed="true"]').forEach(b => b.setAttribute('aria-disabled', 'true')); };
  const corps = plus => ({ email: inscrit, liste: quoi, ...(choix().length ? { choix: choix() } : {}), ...(villes().length ? { villes: villes() } : {}), ...plus });
  const talon = () => { if (choix().length) $('[data-lb-pris]').textContent = choix().join(', '); };
  $('.lb-x').addEventListener('click', () => fermer(d));
  d.addEventListener('click', ev => { if (!ev.target.closest('.lb')) fermer(d); }); /* toucher à côté du billet ferme */
  d.addEventListener('close', debloquer);

  formulaireEmail($('.lb-f'), $('#lb-err'), email => { inscrit = email; return corps(); }, () => {
   mesurer('notif_sent');
   d.querySelectorAll('[data-lb-avant]').forEach(x => { x.hidden = true; });
   d.querySelectorAll('[data-lb-apres]').forEach(x => { x.hidden = false; });
   const q = $('.lb-q'); if (q && choix().length) q.hidden = true;
   talon(); d.dataset.fin = '1'; garder(); d.scrollTop = 0; $('#lb-h').focus({ preventScroll: true });
   if (window.mkEntre) window.mkEntre($('.lb-fin'));
  });
  /* choix touchés après l'envoi : gardés tout seuls, un instant après le dernier toucher */
  d.querySelectorAll('[data-lb-choix]').forEach(b => b.addEventListener('click', () => {
   if (b.getAttribute('aria-disabled') === 'true') return; /* ville déjà inscrite */
   const mis = b.getAttribute('aria-pressed') !== 'true';
   if (un) d.querySelectorAll('[data-lb-choix]').forEach(x => x.setAttribute('aria-pressed', 'false'));
   b.setAttribute('aria-pressed', mis);
   if (!d.dataset.fin) return;
   talon(); clearTimeout(attend);
   attend = setTimeout(() => poster({ ...corps(), choix: choix() }).then(garder).catch(e => console.warn('Get notified : choix non gardé', e.message)), 700);
  }));

  $('[data-lb-inviter]').addEventListener('click', async ev => {
   const b = ev.currentTarget, url = location.origin + location.pathname;
   if (navigator.share) { try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
   try { await navigator.clipboard.writeText(url); const nom = T('liste.billet_inviter', 'Invite a friend'); b.textContent = T('liste.billet_lien', 'Link copied'); setTimeout(() => { b.textContent = nom; }, 2400); } catch (e) { window.prompt(T('liste.billet_inviter', 'Invite a friend'), url); }
  });

  const f = $('[data-lb-plus]'), prenom = f.elements.prenom, tel = f.elements.tel, montrer = alerte(tel, $('#lb-err2'));
  tel.addEventListener('input', () => montrer(''));
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   const n = tel.value.replace(/[\s().-]/g, '').replace(/^00/, '+'), p = prenom.value.trim();
   if (n && !TEL.test(n)) { montrer(T('liste.billet_tel_err', 'Start with your country code, like +33 or +1.')); tel.focus(); return; }
   if (!n && !p) { prenom.focus(); return; }
   montrer('');
   if (!await envoyer(f.querySelector('button'), corps({ ...(p ? { prenom: p } : {}), ...(n ? { tel: n } : {}) }), () => montrer(T('liste.billet_plus_err', 'We could not save this. Please try again.')))) return;
   $('details').hidden = true; $('.lb-garde').hidden = false;
  });
  return d;
 }

 /* /paris#get-notified (lien d'une soirée, d'un guide, d'une story) : le billet s'ouvre tout seul */
 const parAdresse = () => { if (location.hash === '#get-notified') { const b = document.querySelector('[data-liste^="notif:"]'); if (b) b.click(); } };
 window.addEventListener('hashchange', parAdresse);
 window.addEventListener('load', parAdresse, { once: true });

 document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('[data-liste]');
  if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  liste = a.dataset.liste;
  const attente = liste.startsWith('attente:'), modele = document.getElementById('ls-billet');
  if (!attente) mesurer('notif_open');
  if (!attente && modele) {
   billet = billet || creerBillet(modele);
   ouvrir(billet); billet.scrollTop = 0;
   /* « Hold this room » : la chambre touchée est déjà choisie */
   const depuis = a.dataset.lbDepuis && document.querySelector(a.dataset.lbDepuis); /* accueil : villes déjà touchées dans la page */
   const voulus = depuis ? [...depuis.querySelectorAll('[aria-pressed="true"]')].map(b => b.textContent.trim()) : [a.dataset.lbChoisi];
   billet.querySelectorAll('[data-lb-choix]').forEach(b => { if (voulus.includes(b.dataset.lbChoix) && b.getAttribute('aria-pressed') !== 'true') b.click(); });
   /* au doigt : le clavier ne cache pas le billet, il s'ouvre quand on touche le champ */
   const champ = billet.querySelector('#lb-e');
   (!billet.dataset.fin && window.matchMedia('(pointer: fine)').matches ? champ : billet.querySelector('#lb-h')).focus({ preventScroll: true });
   return;
  }
  const d = feuille = feuille || creerFeuille();
  d.querySelector('.ls-h').textContent = attente ? T('liste.attente', 'Join the waitlist') : T('liste.notif_t', 'Get notified');
  d.querySelector('.ls-p').textContent = attente ? T('liste.attente_p', 'This party is sold out. Leave your email: if places open up, you hear first.') : T('liste.notif_p', 'Leave your email. You hear first when tickets go on sale.');
  d.querySelector('form').hidden = false; d.querySelector('.ls-ok').hidden = true; d.querySelector('.ls-err').hidden = true;
  ouvrir(d);
  d.querySelector('input').focus();
 });
})();
