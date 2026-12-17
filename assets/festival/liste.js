/* Listes courtes : tout élément [data-liste] ouvre une feuille avec le seul champ e-mail.
   « notif:<page> » = Get notified (page réglée « e-mail seul ») ; « attente:<billet> » = liste d'attente d'une soirée complète.
   Sans script, un lien Get notified mène à la page Sign up comme avant. */
(() => {
 if (typeof HTMLDialogElement !== 'function') return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d) => String(TX[k] || d);
 const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
 const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
 let d = null, liste = '';

 function creer() {
  d = document.createElement('dialog');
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
  const fermer = () => (window.MK && window.MK.fermer ? window.MK.fermer(d) : d.close());
  d.querySelector('.nt-x').addEventListener('click', fermer);
  d.addEventListener('click', ev => { if (ev.target === d) fermer(); });
  d.addEventListener('close', () => document.documentElement.classList.remove('nt-bloque'));
  const f = d.querySelector('form'), champ = f.querySelector('input'), err = f.querySelector('.ls-err'), b = f.querySelector('button');
  const montrer = m => { err.textContent = m; err.hidden = !m; champ.setAttribute('aria-invalid', m ? 'true' : 'false'); };
  champ.addEventListener('blur', () => { if (champ.value.trim() && !EMAIL.test(champ.value.trim())) montrer(T('liste.invalide', 'Enter a valid email address.')); });
  champ.addEventListener('input', () => montrer(''));
  f.addEventListener('submit', async ev => {
   ev.preventDefault();
   const email = champ.value.trim();
   if (!EMAIL.test(email)) { montrer(T('liste.invalide', 'Enter a valid email address.')); champ.focus(); return; }
   montrer(''); b.disabled = true;
   const fin = window.mkCharge ? window.mkCharge(b, T('liste.envoi', 'Sending…')) : (b.textContent = T('liste.envoi', 'Sending…'), () => {});
   let reussi = false;
   try {
    const r = await fetch('/.netlify/functions/liste-courte', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, liste }) });
    if (!r.ok) throw new Error('liste ' + r.status);
    f.hidden = true; const okL = d.querySelector('.ls-ok'); okL.hidden = false; if (window.mkEntre) window.mkEntre(okL); reussi = true;
   } catch (e) {
    montrer(T('liste.erreur', 'We could not save your email. Please try again.'));
   } finally { b.disabled = false; b.textContent = T('liste.envoyer', 'Notify me'); fin(reussi); }
  });
 }

 document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('[data-liste]');
  if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  if (!d) creer();
  liste = a.dataset.liste;
  const attente = liste.startsWith('attente:');
  d.querySelector('.ls-h').textContent = attente ? T('liste.attente', 'Join the waitlist') : T('liste.notif_t', 'Get notified');
  d.querySelector('.ls-p').textContent = attente ? T('liste.attente_p', 'This party is sold out. Leave your email: if places open up, you hear first.') : T('liste.notif_p', 'Leave your email. You hear first when tickets go on sale.');
  d.querySelector('form').hidden = false; d.querySelector('.ls-ok').hidden = true; d.querySelector('.ls-err').hidden = true;
  document.documentElement.classList.add('nt-bloque');
  d.showModal();
  d.querySelector('input').focus();
 });
})();
