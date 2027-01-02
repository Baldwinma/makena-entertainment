/* Pixel Meta (réglé dans Admin › Réglages › Meta) : chargé seulement après « Accept » dans le bandeau #mk-cookies.
   Choix gardé 6 mois dans localStorage « mk-cookies » ({ c: 'oui' | 'non', t }). Un lien href="#mk-cookies" rouvre le bandeau.
   Relaie le tunnel d'achat (window.mkRelais, rempli par mesure.js) : add_to_cart → AddToCart, checkout_start → InitiateCheckout,
   purchase → Purchase (eventID = commande Stripe, le même que l'envoi du serveur : Meta ne la compte qu'une fois),
   signup_sent → CompleteRegistration, contact / ambassadeur / intérêt voyage → Lead. Ne casse jamais la page. */
(() => {
 const s = document.currentScript, px = s && s.dataset.pixel;
 if (!px) return;
 const CLE = 'mk-cookies', DUREE = 182 * 864e5, MAX_ATTENTE = 20;
 const lire = () => { try { const v = JSON.parse(localStorage.getItem(CLE) || 'null'); return v && (v.c === 'oui' || v.c === 'non') && Date.now() - Number(v.t) < DUREE ? v.c : null; } catch (e) { return null; } };
 const ecrire = c => { try { localStorage.setItem(CLE, JSON.stringify({ c, t: Date.now() })); } catch (e) { /* navigation privée : choix pour cette page seulement */ } };
 let choix = lire(), pret = false;
 const attente = [];
 /** Accord du visiteur, lu par le panier : l'achat n'est envoyé par le serveur qu'avec cet accord. */
 window.mkMetaAccord = () => choix === 'oui';
 /* corps joint aux paiements (panier, part de groupe, séjour) : le serveur enverra l'achat à Meta. null sans accord */
 window.mkMetaCorps = () => {
  if (choix !== 'oui') return null;
  const ck = n => { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]{1,200})')); return m ? decodeURIComponent(m[1]) : ''; };
  return { accord: true, fbp: ck('_fbp'), fbc: ck('_fbc'), page: (location.origin + location.pathname).slice(0, 300) };
 };

 const devise = c => String(c || 'eur').toUpperCase().slice(0, 3);
 const montant = v => Math.round((Number(v) || 0) * 100) / 100;
 const ids = v => [].concat(v || []).map(String).filter(Boolean).slice(0, 20);
 function traduire(nom, p) {
  switch (nom) {
   case 'add_to_cart': return ['AddToCart', { content_ids: ids(p.ticket), content_type: 'product', contents: [{ id: String(p.ticket), quantity: Number(p.quantity) || 1 }], value: montant(p.value), currency: devise(p.currency) }];
   case 'checkout_start': return ['InitiateCheckout', { content_ids: ids(p.ids), content_type: 'product', num_items: Number(p.tickets) || 1, value: montant(p.value), currency: devise(p.currency) }];
   case 'purchase': return p.order ? ['Purchase', { content_type: 'product', num_items: Number(p.quantity) || 1, value: montant(p.value), currency: devise(p.currency) }, { eventID: String(p.order) }] : null;
   case 'signup_sent': return ['CompleteRegistration', {}];
   case 'contact_sent': case 'ambassador_sent': case 'trip_interest_sent': return ['Lead', {}];
   default: return null;
  }
 }
 function envoyer(ev) {
  try { if (pret) window.fbq('track', ...ev); else if (attente.length < MAX_ATTENTE) attente.push(ev); } catch (e) { /* idem */ }
 }
 (window.mkRelais = window.mkRelais || []).push((nom, props) => {
  if (choix === 'non') return;
  const ev = traduire(nom, props || {});
  if (ev) envoyer(ev);
 });

 function charger() {
  if (pret || window.mkPrive) return; /* adresse avec un lien personnel : Meta n'est pas chargé */
  try {
   /* code de base de Meta (fbevents.js), sans <noscript> : rien ne part sans accord */
   !function (f, b, e, v, n, t, x) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; x = b.getElementsByTagName(e)[0]; x.parentNode.insertBefore(t, x); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
   window.fbq('init', px);
   window.fbq('track', 'PageView');
   if (s.dataset.vue) window.fbq('track', 'ViewContent', { content_ids: [s.dataset.vue], content_name: s.dataset.vueNom || '', content_type: 'product' });
   pret = true;
   attente.splice(0).forEach(envoyer);
  } catch (e) { /* idem */ }
 }

 const bandeau = document.getElementById('mk-cookies');
 /* La bande se pose au-dessus de la barre du bas (billets, paiement) dès qu'elle est là : aucune ne cache l'autre. */
 const BARRES = '.mk-sb,.fs-cb';
 const poser = () => {
  const hauteurs = [...document.querySelectorAll(BARRES)].map(b => { const s = getComputedStyle(b);
   return s.display === 'none' || s.visibility === 'hidden' || (b.matches('.mk-sb') && !b.classList.contains('on')) ? 0 : b.offsetHeight + (parseFloat(s.bottom) || 0); });
  bandeau.style.setProperty('--mk-ck-b', `${Math.max(0, ...hauteurs)}px`);
 };
 const suivi = new MutationObserver(poser), tailles = 'ResizeObserver' in window ? new ResizeObserver(poser) : null;
 const suivre = () => {
  suivi.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
  document.querySelectorAll(BARRES).forEach(b => { suivi.observe(b, { attributes: true, attributeFilter: ['class', 'hidden'] }); if (tailles) tailles.observe(b); });
  poser();
 };
 const montrer = () => { if (!bandeau) return; bandeau.hidden = false; suivre(); };
 const cacher = () => { if (!bandeau || bandeau.hidden) return; const fin = () => { bandeau.hidden = true; suivi.disconnect(); if (tailles) tailles.disconnect(); };
  if (!bandeau.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return fin();
  bandeau.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(24px)' }], { duration: 220, easing: 'ease-in' }).onfinish = fin; };
 function effacerCookiesMeta() {
  const domaines = ['', '; domain=' + location.hostname, '; domain=.' + location.hostname.replace(/^www\./, '')];
  document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_fb[pc]$/.test(n))
   .forEach(n => domaines.forEach(d => { document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`; }));
 }
 if (bandeau) bandeau.addEventListener('click', ev => {
  const b = ev.target.closest('[data-mk-ck]');
  if (!b) return;
  const avant = choix;
  choix = b.dataset.mkCk === 'oui' ? 'oui' : 'non';
  ecrire(choix);
  cacher();
  if (choix === 'oui') charger();
  else {
   attente.length = 0;
   effacerCookiesMeta();
   /* le pixel déjà chargé ne s'arrête pas : la page repart sans lui */
   if (avant === 'oui' && pret) location.reload();
  }
 });
 document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[href="#mk-cookies"]');
  if (!a || !bandeau) return;
  ev.preventDefault();
  montrer();
  const premier = bandeau.querySelector('button');
  if (premier) premier.focus();
 });

 if (choix === 'oui') {
  const plusTard = () => ('requestIdleCallback' in window ? requestIdleCallback(charger, { timeout: 3000 }) : setTimeout(charger, 1500));
  if (document.readyState === 'complete') plusTard(); else addEventListener('load', plusTard, { once: true });
 } else if (choix === null) montrer();
})();
