/* Formulaires (liste d'invités, candidature ambassadeur) : vérifie chaque champ quand on le quitte,
   efface l'erreur dès qu'on corrige, puis envoie exactement le même contenu que les anciennes pages. */
(() => {
 const f = document.querySelector('[data-formulaire]');
 if (!f) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const type = f.dataset.formulaire;
 const ok = document.querySelector('[data-formulaire-ok]'), errG = f.querySelector('[data-formulaire-err]'), btn = f.querySelector('button[type="submit"]');
 const val = n => (f.elements[n] ? String(f.elements[n].value || '').trim() : '');
 const courriel = v => (!v ? T('formulaires.erreur_email_vide', 'Enter your email.') : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : T('formulaires.erreur_email', 'Enter an email like name@example.com.'));
 const REGLES = {
  firstName: v => (v ? '' : T('formulaires.erreur_prenom', 'Enter your first name.')),
  lastName: v => (v ? '' : T('formulaires.erreur_nom', 'Enter your last name.')),
  email: courriel,
 };
 if (type === 'inscription') {
  REGLES.phone = v => (/^[0-9]{6,15}$/.test(v.replace(/[\s.-]/g, '')) ? '' : T('formulaires.erreur_tel', 'Enter 6 to 15 digits, without the country code.'));
  REGLES.customCountryCode = v => (f.elements.countryCode.value !== 'other' || /^\+[0-9]{1,4}$/.test(v) ? '' : T('formulaires.erreur_indicatif', 'Enter your country code, like +212.'));
 } else if (type === 'contact') {
  REGLES.name = v => (v ? '' : T('formulaires.erreur_nom_complet', 'Enter your name.'));
  REGLES.message = v => (v.length >= 10 ? '' : T('formulaires.erreur_message', 'Write at least 10 characters.'));
 } else {
  REGLES.city = v => (v ? '' : T('formulaires.erreur_ville', 'Enter your city.'));
  REGLES.why = v => (v.length >= 20 ? '' : T('formulaires.erreur_pourquoi', 'Tell us a bit more: 20 characters minimum.'));
 }
 const montrer = (n, msg) => {
  const c = f.elements[n], p = document.getElementById(n + '-err');
  if (!c || !p) return;
  p.textContent = msg; c.setAttribute('aria-invalid', msg ? 'true' : 'false');
 };
 Object.keys(REGLES).forEach(n => {
  const c = f.elements[n]; if (!c) return;
  const boite = c.closest('.vo-ch'), cocher = () => { if (boite) boite.classList.toggle('is-ok', !!val(n) && !REGLES[n](val(n))); };
  c.addEventListener('blur', () => { if (val(n) || c.dataset.touche) montrer(n, REGLES[n](val(n))); c.dataset.touche = '1'; cocher(); });
  c.addEventListener('input', () => { montrer(n, ''); errG.textContent = ''; if (boite && (!val(n) || boite.classList.contains('is-ok'))) cocher(); });
 });

 /* Contact en conversation : une question à la fois ; la réponse validée devient une bulle qu'un toucher rouvre. Sans script, tout le formulaire reste affiché. */
 const cv = f.querySelector('[data-conversation]');
 if (cv) {
  const barre = cv.querySelector('.fo-cv-bar'), etapes = [...cv.querySelectorAll('[data-etape]')], puces = cv.querySelector('.fo-cv-ch'), nomQ = cv.querySelector('[data-cv-nom]');
  const champDe = et => f.elements[et.dataset.etape];
  const viser = et => { const c = champDe(et); (c.tagName === 'SELECT' ? puces.querySelector('button') : c).focus(); };
  const avancer = () => { const n = etapes.filter(x => x.classList.contains('is-fait')).length; barre.setAttribute('aria-valuenow', n); barre.style.setProperty('--p', n / etapes.length); };
  const valider = et => {
   const n = et.dataset.etape, c = champDe(et), msg = REGLES[n] ? REGLES[n](val(n)) : '';
   if (msg) { montrer(n, msg); c.focus(); return; }
   const a = et.querySelector('.fo-cv-a'), texte = c.tagName === 'SELECT' ? c.options[c.selectedIndex].text : val(n);
   a.textContent = texte; a.setAttribute('aria-label', T('formulaires.cv_modifier', 'Change this answer') + ': ' + texte); a.hidden = false; if (window.mkEntre) window.mkEntre(a);
   et.classList.add('is-fait');
   if (n === 'name' && nomQ) nomQ.textContent = ', ' + val(n).split(/\s+/)[0];
   const suite = etapes.find(x => !x.classList.contains('is-fait'));
   suite.hidden = false; if (suite === etapes[etapes.length - 1]) btn.hidden = false; if (window.mkEntre) window.mkEntre(suite, ...(btn.hidden ? [] : [btn]));
   avancer(); viser(suite);
  };
  cv.classList.add('is-js'); puces.hidden = false; btn.hidden = true;
  etapes.forEach((et, i) => {
   if (i) et.hidden = true;
   const c = champDe(et), suivant = et.querySelector('.fo-cv-ok');
   if (suivant) suivant.addEventListener('click', () => valider(et));
   if (c.tagName === 'INPUT') c.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); valider(et); } });
   et.querySelector('.fo-cv-a').addEventListener('click', () => { et.classList.remove('is-fait'); et.querySelector('.fo-cv-a').hidden = true; avancer(); viser(et); });
  });
  puces.addEventListener('click', ev => { const b = ev.target.closest('button[data-v]'); if (!b) return; f.elements.topic.value = b.dataset.v; valider(b.closest('[data-etape]')); });
 }

 if (type === 'inscription') {
  /* L'e-mail tapé dans la liste d'invités (accueil, pied de page) est repris puis effacé du stockage. */
  try {
   const m = sessionStorage.getItem('mk-gl-email');
   if (m && !f.elements.email.value) f.elements.email.value = m.toLowerCase();
   sessionStorage.removeItem('mk-gl-email');
  } catch (e) { /* stockage interdit : le champ reste vide */ }
  /* Carte de membre : le nom tapé s'y écrit en direct. */
  const carte = document.querySelector('.fo-mc-n');
  if (carte) {
   const ecrire = () => { const n = (val('firstName') + ' ' + val('lastName')).trim(); carte.textContent = n || carte.dataset.vide; carte.classList.toggle('is-vide', !n); };
   ['firstName', 'lastName'].forEach(n => f.elements[n].addEventListener('input', ecrire));
   ecrire();
  }
  const code = f.elements.countryCode, autre = f.elements.customCountryCode;
  code.addEventListener('change', () => { const oui = code.value === 'other'; if (window.mkMontrer) window.mkMontrer(autre, oui); else autre.hidden = !oui; if (!oui) { autre.value = ''; montrer('customCountryCode', ''); } else autre.focus(); });
 }

 const empreinte = async m => {
  try {
   const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m));
   return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return ''; }
 };
 const lire = () => { try { return JSON.parse(localStorage.getItem('makenaSubmittedHashes') || '[]'); } catch (e) { return []; } };

 async function envoyer() {
  if (type === 'inscription') {
   const email = val('email').toLowerCase();
   const h = await empreinte(email);
   if (h && lire().includes(h)) throw new Error(T('formulaires.deja_inscrit', 'This email is already on the list. Use another email to sign up a friend.'));
   const indicatif = f.elements.countryCode.value === 'other' ? val('customCountryCode') : f.elements.countryCode.value;
   const corps = { liste: 'membres:site', firstName: val('firstName'), lastName: val('lastName'), email, phone: indicatif + val('phone').replace(/[\s.-]/g, '') };
   const r = await fetch('/.netlify/functions/liste-courte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('formulaires.erreur_inscription', 'We could not sign you up. Try again in a minute.'));
   try {
    localStorage.setItem('makenaSignedUp', 'true');
    if (h) localStorage.setItem('makenaSubmittedHashes', JSON.stringify([...lire(), h]));
   } catch (e) { /* stockage interdit : l'inscription est faite quand même */ }
   return;
  }
  if (type === 'contact') {
   const corps = { name: val('name'), email: val('email').toLowerCase(), topic: val('topic'), message: val('message'), website: f.elements.website ? f.elements.website.value : '' };
   const r = await fetch('/.netlify/functions/contact-message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
   const d = await r.json().catch(() => ({}));
   if (!r.ok) throw new Error(d.error || T('formulaires.erreur_message_envoi', 'We could not send your message. Try again in a minute.'));
   return;
  }
  const corps = { firstName: val('firstName'), lastName: val('lastName'), email: val('email'), instagram: val('instagram'), city: val('city'), howHeard: val('howHeard'), why: val('why') };
  const r = await fetch('/.netlify/functions/ambassador-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || T('formulaires.erreur_candidature', 'We could not send your application. Try again in a minute.'));
 }

 f.addEventListener('submit', async ev => {
  ev.preventDefault();
  errG.textContent = '';
  const fautes = Object.keys(REGLES).filter(n => f.elements[n]).map(n => [n, REGLES[n](val(n))]).filter(x => x[1]);
  fautes.forEach(([n, m]) => montrer(n, m));
  if (fautes.length) { f.elements[fautes[0][0]].focus(); return; }
  const texte = btn.textContent; btn.disabled = true;
  const fin = window.mkCharge ? window.mkCharge(btn, T('formulaires.envoi', 'Sending…')) : (btn.textContent = T('formulaires.envoi', 'Sending…'), () => {});
  try {
   await envoyer();
   fin(true); f.hidden = true; ok.hidden = false; if (window.mkEntre) window.mkEntre(ok); ok.focus();
   try { const nom = type === 'inscription' ? 'signup_sent' : type === 'contact' ? 'contact_sent' : 'ambassador_sent'; if (typeof window.plausible === 'function') window.plausible(nom, { props: { page: f.dataset.s } }); if (window.mkMesure) window.mkMesure(nom, { page: f.dataset.s }); } catch (e) { /* les statistiques ne bloquent jamais */ }
  } catch (e) {
   errG.textContent = e && e.message && !/fetch|network/i.test(e.message) ? e.message : T('formulaires.erreur_reseau', 'We could not send this. Check your connection and try again.');
   btn.disabled = false; btn.textContent = texte; fin(false);
  }
 });
})();

/* Mur de photos : chaque carte montre à son tour la photo suivante (en pause hors écran, onglet caché ou mouvement réduit) ;
   un clic ou un toucher sur une carte montre sa photo suivante, un glissé vers la droite la précédente. */
(() => {
 const mur = document.querySelector('.fo-mur');
 if (!mur) return;
 const cartes = [...mur.querySelectorAll('.fo-ph')].filter(c => c.querySelectorAll('img,video').length > 1);
 if (!cartes.length) return;
 const suivante = (c, pas = 1) => { const l = [...c.querySelectorAll('img,video')], i = l.findIndex(x => x.classList.contains('is-on'));
  l[i].classList.remove('is-on'); l[(i + pas + l.length) % l.length].classList.add('is-on'); };
 let visible = true, tour = 0, pause = 0, x0 = null;
 cartes.forEach(c => {
  c.addEventListener('pointerdown', e => { x0 = e.clientX; });
  c.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; pause = Date.now() + 6000; suivante(c, dx > 40 ? -1 : 1); });
  c.addEventListener('pointercancel', () => { x0 = null; });
 });
 if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
 if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(mur);
 setInterval(() => { if (visible && !document.hidden && Date.now() >= pause) suivante(cartes[tour++ % cartes.length]); }, 2800);
})();
