/* Liste d'intérêt d'un voyage : vérifie chaque champ quand on le quitte, envoie à trip-interest les mêmes champs que l'ancien formulaire. */
(() => {
 /* prix : sur téléphone, le carrousel s'ouvre centré sur la chambre mise en avant */
 const g = document.querySelector('.vo-pxs'), top = g && g.querySelector('.is-top');
 if (g && top && g.scrollWidth > g.clientWidth) g.scrollLeft = top.offsetLeft - (g.clientWidth - top.offsetWidth) / 2;
 const f = document.querySelector('[data-voyage-interet]');
 if (!f) return;
 /* « Hold this room » : la chambre est cochée dans le formulaire, puis le lien descend jusqu'à lui */
 document.querySelectorAll('.vo-garder[data-room]').forEach(a => a.addEventListener('click', () => {
  const r = f.querySelector(`[name="roomPreference"][value="${CSS.escape(a.dataset.room)}"]`);
  if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
 }));
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const ok = document.querySelector('[data-voyage-ok]'), errG = f.querySelector('[data-voyage-err]'), btn = f.querySelector('button[type="submit"]');
 const REGLES = {
  firstName: v => (v ? '' : T('formulaires.erreur_prenom', 'Enter your first name.')),
  email: v => (!v ? T('formulaires.erreur_email_vide', 'Enter your email.') : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : T('formulaires.erreur_email', 'Enter an email like name@example.com.')),
  phone: v => (v.replace(/\D/g, '').length >= 6 ? '' : T('voyage.erreur_tel', 'Enter a phone number we can reach you on.')),
  country: v => (v ? '' : T('voyage.erreur_pays', 'Choose your country.')),
 };
 const val = n => (f.elements[n] ? String(f.elements[n].value || '').trim() : '');
 const montrer = (n, msg) => {
  const c = f.elements[n], p = document.getElementById('vi-' + n + '-err');
  if (!c || !p) return;
  p.textContent = msg; c.setAttribute('aria-invalid', msg ? 'true' : 'false');
 };
 Object.keys(REGLES).forEach(n => {
  const c = f.elements[n]; if (!c) return;
  c.addEventListener('blur', () => { if (val(n) || c.dataset.touche) montrer(n, REGLES[n](val(n))); c.dataset.touche = '1'; });
  c.addEventListener('input', () => montrer(n, ''));
  c.addEventListener('change', () => { if (c.tagName === 'SELECT') montrer(n, REGLES[n](val(n))); });
 });
 f.addEventListener('submit', async ev => {
  ev.preventDefault();
  errG.textContent = '';
  const fautes = Object.keys(REGLES).map(n => [n, REGLES[n](val(n))]).filter(x => x[1]);
  fautes.forEach(([n, m]) => montrer(n, m));
  if (fautes.length) { f.elements[fautes[0][0]].focus(); return; }
  const piece = f.querySelector('[name="roomPreference"]:checked');
  const corps = { firstName: val('firstName'), lastName: val('lastName'), email: val('email'), phone: val('phone'), country: val('country'), guests: val('guests') || '1', trip: f.dataset.trip };
  if (piece) corps.roomPreference = piece.value;
  const texte = btn.textContent; btn.disabled = true;
  const fin = window.mkCharge ? window.mkCharge(btn, T('formulaires.envoi', 'Sending…')) : (btn.textContent = T('formulaires.envoi', 'Sending…'), () => {});
  try {
   const r = await fetch('/.netlify/functions/trip-interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
   const d = await r.json().catch(() => ({}));
   if (!r.ok || d.error) throw Object.assign(new Error('send'), { refus: r.status < 500 ? d.error : '' });
   fin(true); f.hidden = true; ok.hidden = false; if (window.mkEntre) window.mkEntre(ok); ok.focus();
   try { if (typeof window.plausible === 'function') window.plausible('trip_interest_sent', { props: { trip: f.dataset.trip } }); if (window.mkMesure) window.mkMesure('trip_interest_sent', { trip: f.dataset.trip }); } catch (e) { /* les statistiques ne bloquent jamais */ }
  } catch (e) {
   errG.textContent = (e && e.refus) || T('voyage.erreur_envoi', 'We could not save your details. Check your connection and try again.');
   btn.disabled = false; btn.textContent = texte; fin(false);
  }
 });
})();
