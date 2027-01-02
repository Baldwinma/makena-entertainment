/* MAKENA socle — en-tête, menu, pied de page, barre collante, toast. Autonome : ne dépend pas de script.js. */
(() => {
 const d = document, root = d.documentElement; root.classList.add('mk-js');
 const MOI = (d.currentScript && d.currentScript.dataset) || {}, ACHAT = MOI.achat || '/assets/site/achat.css', PANIER = MOI.panier || '/assets/site/panier.js';
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const T = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 /* source des pubs : la dernière source vue (utm_*, sinon fbclid / ttclid / gclid) est gardée 30 jours pour le paiement */
 try {
  const q = new URLSearchParams(location.search), propre = v => String(v || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, 60);
  const source = propre(q.get('utm_source')) || (q.get('fbclid') ? 'meta' : q.get('ttclid') ? 'tiktok' : q.get('gclid') ? 'google' : '');
  if (source) localStorage.setItem('mk-src', JSON.stringify({ source, medium: propre(q.get('utm_medium')), campagne: propre(q.get('utm_campaign')), t: Date.now() }));
  /* lien d'invitation d'un ami (?i=<code>) : le dernier lien valide vu est gardé 30 jours pour le paiement */
  const invit = String(q.get('i') || '').trim().toLowerCase();
  if (/^[a-z0-9]{8}$/.test(invit)) localStorage.setItem('mk-invit', JSON.stringify({ c: invit, t: Date.now() }));
 } catch (e) { /* stockage refusé : pas de source */ }
 const track = (name, props) => { try { if (typeof window.plausible === 'function') window.plausible(name, props ? { props } : undefined); if (window.mkMesure) window.mkMesure(name, props); } catch (e) { /* analytics never breaks the page */ } };
 /* titres sur une ligne : un titre trop long pour sa largeur est réduit jusqu'à tenir (12 px au plus petit).
    Recalculé quand sa largeur change (rotation, onglet affiché, police chargée). */
 const UNE_LIGNE = 'h1,h2,h3,h4,[data-1l]', largeurs = new WeakMap();
 const ajuster = e => {
  const w = e.clientWidth; if (!w || largeurs.get(e) === w) return; largeurs.set(e, w);
  e.style.fontSize = '';
  for (let i = 0; i < 4 && e.scrollWidth > w + 1; i++) {
   const fs = parseFloat(getComputedStyle(e).fontSize), n = Math.max(12, Math.floor(fs * (w / e.scrollWidth) * 0.98 * 10) / 10);
   if (n >= fs) break; e.style.fontSize = n + 'px';
  }
 };
 const ro = 'ResizeObserver' in window ? new ResizeObserver(l => l.forEach(x => ajuster(x.target))) : null;
 const suivre = (racine = d) => racine.querySelectorAll(UNE_LIGNE).forEach(e => { if (ro) ro.observe(e); else ajuster(e); });
 suivre();
 if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => d.querySelectorAll(UNE_LIGNE).forEach(e => { largeurs.delete(e); ajuster(e); }));
 /* titres ajoutés plus tard par les scripts des pages (listes, onglets) */
 if ('MutationObserver' in window) new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches(UNE_LIGNE) && ro) ro.observe(n); suivre(n); } }))).observe(d.body, { childList: true, subtree: true });

 /* code ambassadeur d'un lien partagé (?ref=CODE) : gardé 30 jours, repris au paiement et dans les liens partagés */
 try { const r = new URLSearchParams(location.search).get('ref'); if (r && /^[A-Za-z0-9_-]{2,30}$/.test(r)) localStorage.setItem('makena_ref', JSON.stringify({ code: r.toUpperCase(), t: Date.now() })); } catch (e) { /* stockage indisponible */ }
 d.addEventListener('click', e => { const a = e.target.closest('[data-mk-ev]'); if (a) track(a.dataset.mkEv, a.dataset.s ? { s: a.dataset.s } : undefined); });

 /* en-tête : fond après 30 px, caché en descendant après 300 px, revient en remontant */
 const top = d.getElementById('mk-top'), menu = d.getElementById('mk-menu'), mb = d.getElementById('mk-mb');
 if (top) {
  let ly = scrollY, tk = 0;
  const onScroll = () => { tk = 0; if (root.classList.contains('mk-menu-fix')) return; const y = scrollY; top.classList.toggle('sc', y > 30); top.classList.toggle('hid', y > ly && y > 300 && !(menu && menu.classList.contains('on')) && !top.contains(d.activeElement)); ly = y; };
  addEventListener('scroll', () => { if (!tk) { tk = 1; requestAnimationFrame(onScroll); } }, { passive: true });
  top.addEventListener('focusin', () => top.classList.remove('hid')); /* clavier : l'en-tête revient dès qu'un de ses liens a le focus */
  onScroll();
 }
 /* panier : pastille de l'en-tête lue dans localStorage ; le script du panier (panier.js + achat.css) n'est chargé
    qu'au besoin (panier non vide, ou toucher le bouton). Sur les pages voyage il est déjà là : on le réutilise. */
 const cartBtn = d.getElementById('mk-cart'), mcart = d.getElementById('mk-mcart');
 const lirePanier = () => { try { const c = JSON.parse(localStorage.getItem('makena_cart')); return Array.isArray(c) ? c.filter(l => l && l.ticketId) : []; } catch (e) { return []; } };
 const nbBillets = () => lirePanier().reduce((n, x) => n + (+x.quantity || 0), 0);
 let dernierNb = -1;
 const majPastille = () => { if (!cartBtn) return; const n = nbBillets(), b = cartBtn.querySelector('.mk-cart-n');
  b.textContent = n; b.hidden = !n; cartBtn.setAttribute('aria-label', n ? T('commun.panier_n', 'Cart, {n} tickets', { n }) : T('commun.panier', 'Cart'));
  if (dernierNb >= 0 && n > dernierNb && !RM) { cartBtn.classList.remove('mk-cart--pop'); void cartBtn.offsetWidth; cartBtn.classList.add('mk-cart--pop'); }
  dernierNb = n; };
 /* réseau coupé pendant un clic d'achat : dit en clair, jamais un bouton qui ne fait rien */
 let bulle = null, bulleT = 0;
 const panne = () => {
  if (!bulle) { bulle = d.createElement('p'); bulle.className = 'mk-toast'; bulle.setAttribute('role', 'status'); d.body.append(bulle); void bulle.offsetWidth; }
  bulle.textContent = T('commun.reseau', 'Check your connection and try again.'); bulle.classList.add('on');
  clearTimeout(bulleT); bulleT = setTimeout(() => bulle.classList.remove('on'), 4000);
 };
 let chargement = null;
 const chargerPanier = () => window.MakenaCart ? Promise.resolve(window.MakenaCart) : (chargement = chargement || new Promise((ok, ko) => {
  if (!d.querySelector('link[href^="/assets/site/achat.css"]')) { const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = ACHAT; d.head.appendChild(l); }
  let sc = d.querySelector('script[src^="/assets/site/panier.js"]');
  if (!sc) { sc = d.createElement('script'); sc.src = PANIER; sc.async = true; d.head.appendChild(sc); }
  /* échec : la balise part aussi, sinon l'essai suivant attendrait pour toujours un script déjà mort */
  const rate = () => { chargement = null; sc.remove(); ko(new Error('panier indisponible')); };
  sc.addEventListener('load', () => window.MakenaCart ? ok(window.MakenaCart) : rate());
  sc.addEventListener('error', rate);
 }));
 /* releases en direct : une seule lecture pour toute la page (programme, pass, panier), relue après 30 s ; null si injoignable */
 let dispoP = null, dispoT = 0;
 const dispo = neuf => { if (neuf === true || !dispoP || Date.now() - dispoT > 3e4) { dispoT = Date.now(); dispoP = fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => { if (!j) dispoP = null; return j; }); } return dispoP; };
 if (cartBtn) {
  majPastille();
  /* panier changé dans un autre onglet, ou page rendue par le bouton retour : tout se relit (pastille, barre, panier ouvert) */
  const relire = () => { d.dispatchEvent(new CustomEvent('makena:cart')); if (window.MakenaCart) window.MakenaCart.sync(); };
  addEventListener('storage', e => { if (e.key === 'makena_cart' || e.key === null) relire(); });
  addEventListener('pageshow', e => { if (e.persisted) relire(); });
  d.addEventListener('makena:cart', majPastille);
  cartBtn.addEventListener('click', () => { track('header_cart', { n: String(nbBillets()) }); chargerPanier().then(c => c.open(), () => location.assign('/#events')); });

  /* lien de l'e-mail de relance (/#panier) : le panier gardé sur cet appareil s'ouvre ; vide, la page reste telle quelle */
  if (location.hash === '#panier' && nbBillets()) chargerPanier().then(c => c.open(), () => {});
 }
 /* fenêtres qui glissent (mk-glisse) : elles redescendent avant de se fermer, Échap compris ; sans glissement en mouvement réduit */
 const fermer = dlg => {
  if (!dlg || !dlg.open || dlg.classList.contains('mk-sort')) return;
  if (!dlg.classList.contains('mk-glisse') || matchMedia('(prefers-reduced-motion: reduce)').matches) { dlg.close(); return; }
  dlg.classList.add('mk-sort');
  let fini = false;
  const fin = () => { if (fini) return; fini = true; dlg.classList.remove('mk-sort'); dlg.close(); };
  dlg.addEventListener('animationend', ev => { if (ev.target === dlg) fin(); });
  setTimeout(fin, 500);
 };
 d.addEventListener('cancel', ev => { const t = ev.target; if (t.classList && t.classList.contains('mk-glisse')) { ev.preventDefault(); fermer(t); } }, true);
 /* toucher le voile ferme une fenêtre ; un texte sélectionné jusque sur le voile ne la ferme pas (l'appui a commencé dedans) */
 let appui = null;
 d.addEventListener('pointerdown', ev => { appui = ev.target; }, true);
 d.addEventListener('click', ev => { const t = ev.target; if (t.tagName === 'DIALOG' && appui && appui !== t && t.contains(appui)) ev.stopImmediatePropagation(); appui = null; }, true);
 window.MK = Object.assign(window.MK || {}, { chargerPanier, nbBillets, fermer, dispo, panne });
 /* soirée du programme : son affiche porte le même nom que celle de sa page, le navigateur fait le trajet entre les deux */
 d.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('.fs-ev a[href]'), im = a && !a.getAttribute('href').startsWith('#') && a.closest('.fs-ev').querySelector('.fs-th');
  if (im && !ev.defaultPrevented) im.style.viewTransitionName = 'mk-affiche'; });
 addEventListener('pageshow', () => d.querySelectorAll('.fs-th[style*=view-transition]').forEach(i => { i.style.viewTransitionName = ''; }));
 /* fenêtre de sortie : une fois par visite, après quelques secondes ; souris vers le haut (PC) ou remontée rapide (mobile).
    Panier rempli : rappel du panier ; panier vide : suggestions (rien à proposer : rien ne s'ouvre). */
 const ex = d.querySelector('.mk-exit');
 if (ex && typeof ex.showModal === 'function') {
  const t0 = Date.now(), DELAI = 6000;
  let fait = false; try { fait = sessionStorage.getItem('mk_exit') === '1'; } catch (e) { /* stockage interdit */ }
  const montrer = source => {
   if (fait || Date.now() - t0 < DELAI || root.classList.contains('mk-menu-on') || d.querySelector('dialog[open], .cart-panel--open, .checkout-modal--open')) return;
   const n = nbBillets(), pn = ex.querySelector('.mk-exit-panier'), vd = ex.querySelector('.mk-exit-vide');
   if (!n && !vd.querySelector('.mk-exit-s')) return;
   fait = true; try { sessionStorage.setItem('mk_exit', '1'); } catch (e) { /* stockage interdit */ }
   pn.hidden = !n; vd.hidden = !!n;
   const nb = ex.querySelector('.mk-exit-n'); if (nb) nb.textContent = n;
   ex.setAttribute('aria-labelledby', n ? 'mk-exit-tp' : 'mk-exit-tv');
   ex.showModal(); track('exit_intent', { panier: n ? 'oui' : 'non', source });
  };
  d.addEventListener('mouseout', ev => { if (!ev.relatedTarget && ev.clientY <= 0) montrer('souris'); });
  const mobile = matchMedia('(hover: none), (max-width: 899.98px)');
  let my = scrollY; const vu = []; /* positions des 500 dernières ms : une remontée de 60 % d'écran dans ce laps = départ probable */
  addEventListener('scroll', () => { const y = scrollY, t = Date.now(); my = Math.max(my, y);
   vu.push([t, y]); while (vu.length && t - vu[0][0] > 500) vu.shift();
   if (mobile.matches && my > innerHeight * 1.5 && Math.max(...vu.map(v => v[1])) - y > innerHeight * 0.6) montrer('remontee'); }, { passive: true });
  ex.querySelector('.mk-exit-x').addEventListener('click', () => fermer(ex));
  ex.addEventListener('click', ev => { if (ev.target === ex) fermer(ex); });
  ex.querySelector('.mk-exit-go').addEventListener('click', () => { fermer(ex); track('exit_checkout'); chargerPanier().then(c => c.open(), () => location.assign('/#events')); });
 }
 /* menu : la page (#mk-page) devient une carte qui glisse à gauche, le panneau du menu apparaît à droite.
    La page est figée à sa position de lecture (position fixe + scrollTop), rendue inerte, puis restituée à la fermeture. */
 if (menu && mb) {
  const pg = d.getElementById('mk-page'), carte = pg && !RM;
  let y = 0, tm = 0;
  menu.querySelectorAll('nav a').forEach(a => { const u = new URL(a.href, location.href); if (u.origin === location.origin && !u.hash && u.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) a.setAttribute('aria-current', 'page'); });
  if (!pg) menu.classList.add('mk-menu--seul'); /* page sans enveloppe : le panneau passe au-dessus */
  let cible = null; /* ancre de la même page choisie dans le menu : on y va une fois la page restituée */
  /* page restituée sans transition : une transformation encore en cours ferait de la page le repère de l'en-tête fixe (saut de l'en-tête) */
  const liberer = () => { if (root.classList.contains('mk-cart-on')) return; /* le panier a pris la suite : la page reste figée */
   pg.style.transition = 'none'; root.classList.remove('mk-menu-fix'); pg.scrollTop = 0; scrollTo({ top: y, behavior: 'instant' }); void pg.offsetWidth; pg.style.transition = ''; if (cible) { cible.scrollIntoView({ behavior: 'instant' }); cible = null; } };
  const set = open => {
   if (open === menu.classList.contains('on')) return;
   menu.classList.toggle('on', open); mb.setAttribute('aria-expanded', open); mb.textContent = open ? T('commun.fermer', 'Close') : T('commun.menu', 'Menu');
   if (pg) pg.inert = open;
   if (carte) {
    clearTimeout(tm);
    if (open && !root.classList.contains('mk-menu-fix')) { y = scrollY; root.style.setProperty('--mk-y', y + 'px'); root.classList.add('mk-menu-fix'); pg.scrollTop = y; void pg.offsetWidth; }
    if (!open) tm = setTimeout(liberer, 600);
   }
   root.classList.toggle('mk-menu-on', open);
   if (open && mcart) { mcart.hidden = !nbBillets(); if (!mcart.hidden) chargerPanier().then(c => c.sync(), () => { mcart.hidden = true; }); }
   /* focus sur le premier lien seulement au clavier : au toucher, Safari y dessinerait un contour */
   if (open) (clavier ? menu.querySelector('nav a, nav summary') : menu).focus({ preventScroll: true });
  };
  const fermer = () => { set(false); mb.focus({ preventScroll: true }); };
  if (mcart) mcart.querySelector('.mk-mcart-go').addEventListener('click', () => { track('menu_checkout'); set(false); chargerPanier().then(c => c.checkout(), panne); });
  let clavier = false;
  mb.addEventListener('click', e => { e.preventDefault(); clavier = e.detail === 0; set(!menu.classList.contains('on')); });
  d.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('on')) fermer(); });
  menu.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; if (a.classList.contains('mk-menu-x')) { e.preventDefault(); fermer(); return; }
   const u = new URL(a.href, location.href), el = u.hash && u.origin === location.origin && u.pathname === location.pathname && d.getElementById(decodeURIComponent(u.hash.slice(1)));
   /* page figée pendant le menu : le saut natif vers l'ancre serait perdu à la restitution */
   if (el && carte) { e.preventDefault(); cible = el; history.pushState(null, '', u.hash); }
   set(false); });
  /* toucher la carte (ou le fond) ferme le menu */
  d.addEventListener('click', e => { if (menu.classList.contains('on') && !e.target.closest('#mk-menu,#mk-mb')) fermer(); });
  /* garde le focus dans le menu tant qu'il est ouvert */
  d.addEventListener('keydown', e => { if (e.key !== 'Tab' || !menu.classList.contains('on')) return;
   const f = [...(pg ? [] : [mb]), ...menu.querySelectorAll('a, summary, button')].filter(x => x.offsetParent !== null || x.tagName === 'SUMMARY'), i = f.indexOf(d.activeElement);
   if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); } });
 }
 /* panier : même geste que le menu (la page figée devient une carte qui recule à gauche), le panneau du panier
    garde ses couleurs. Sans enveloppe de page ou en mouvement réduit : simple classe, le panneau glisse seul. */
 const pgc = d.getElementById('mk-page');
 let cy = 0, ct = 0;
 window.MK.pousser = open => {
  clearTimeout(ct);
  if (pgc && !RM) {
   if (open && !root.classList.contains('mk-menu-fix')) { cy = scrollY; root.style.setProperty('--mk-y', cy + 'px'); root.classList.add('mk-menu-fix'); pgc.scrollTop = cy; void pgc.offsetWidth; }
   else if (open) cy = parseFloat(root.style.getPropertyValue('--mk-y')) || 0;
   if (!open) ct = setTimeout(() => { if (root.classList.contains('mk-menu-on') || root.classList.contains('mk-cart-on')) return;
    pgc.style.transition = 'none'; root.classList.remove('mk-menu-fix'); pgc.scrollTop = 0; scrollTo({ top: cy, behavior: 'instant' }); void pgc.offsetWidth; pgc.style.transition = ''; }, 600);
  }
  root.classList.toggle('mk-cart-on', open);
 };
 /* tous les <details> du site (menu, Quick answers, FAQ, programme passé…) : la hauteur du bloc s'anime à l'ouverture
    comme à la fermeture ; natif sans JS, immédiat en mouvement réduit. aria-expanded suit l'état. */
 const anims = new WeakMap();
 d.querySelectorAll('details > summary').forEach(sm => sm.setAttribute('aria-expanded', sm.parentElement.open));
 d.addEventListener('toggle', e => { const g = e.target; if (g.tagName === 'DETAILS' && !anims.has(g)) { const sm = g.querySelector(':scope > summary'); if (sm) sm.setAttribute('aria-expanded', g.open); } }, true);
 d.addEventListener('click', e => {
  const sm = e.target.closest('summary'), g = sm && sm.parentElement;
  if (!g || g.tagName !== 'DETAILS' || g.querySelector(':scope > summary') !== sm || g.hasAttribute('data-mk-sec')) return;
  const en = anims.get(g), ouvrir = en ? !en.ouvre : !g.open;
  sm.setAttribute('aria-expanded', ouvrir);
  if (RM || !g.animate) return; /* comportement natif */
  e.preventDefault();
  const de = g.getBoundingClientRect().height;
  if (en) en.cancel();
  g.open = false; const bas = g.getBoundingClientRect().height; g.open = true; const plein = g.getBoundingClientRect().height;
  g.style.overflow = 'hidden';
  const an = g.animate([{ height: de + 'px' }, { height: (ouvrir ? plein : bas) + 'px' }], { duration: Math.min(480, 220 + Math.abs(plein - bas) * .4), easing: 'cubic-bezier(.22,1,.36,1)' });
  an.ouvre = ouvrir; anims.set(g, an);
  const fin = () => { if (anims.get(g) !== an) return; anims.delete(g); g.style.overflow = ''; if (!ouvrir) g.open = false; };
  an.onfinish = fin; an.oncancel = () => { if (anims.get(g) === an) { anims.delete(g); g.style.overflow = ''; } };
 });

 /* barre collante : visible une fois la zone des prix sortie de l'écran (trip, destination, événement),
    sinon après 60 % d'écran ; jamais si la page la pilote elle-même (data-mk-manual) */
 const sb = d.querySelector('.mk-sb'), zp = d.querySelector('#prix, #passes, #tickets');
 if (sb && !sb.hasAttribute('data-mk-manual')) { const show = () => { if (!root.classList.contains('mk-menu-fix')) sb.classList.toggle('on', zp ? zp.getBoundingClientRect().bottom < 0 : scrollY > innerHeight * .6); }; addEventListener('scroll', show, { passive: true }); show(); }

 /* pied de page « le vinyle » */
 const ft = d.getElementById('vyrc');
 if (ft) {
  const q = s => ft.querySelector(s), qa = s => [...ft.querySelectorAll(s)];
  /* marge du bas quand la barre collante est visible ; ne fait que grandir, la page ne saute jamais */
  let pb = 0;
  const pad = () => { if (!sb || !sb.classList.contains('on')) return; const h = sb.offsetHeight + 8;
   if (h <= pb || ft.getBoundingClientRect().top > innerHeight + 200) return;
   const atBottom = scrollY + innerHeight >= d.documentElement.scrollHeight - 2;
   pb = h; ft.style.setProperty('--vy-pb', pb + 'px'); if (atBottom) scrollTo({ top: d.documentElement.scrollHeight, behavior: 'instant' }); };
  let tk = 0; addEventListener('scroll', () => { if (!tk) { tk = 1; requestAnimationFrame(() => { tk = 0; pad(); }); } }, { passive: true }); addEventListener('resize', pad);
  /* le bras suit le morceau pointé ; le disque tourne seulement à l'écran */
  const arm = q('#vyarm'), npt = q('#vynpt'), nps = q('#vynps'), REST = -26; let cur = null;
  const play = a => { if (arm) arm.style.transform = 'rotate(' + (a ? +a.dataset.a : REST) + 'deg)'; qa('.vy-cur').forEach(x => x.classList.remove('vy-cur'));
   if (a) { a.classList.add('vy-cur'); if (npt) npt.textContent = (a.querySelector('b') || a).textContent; if (nps) nps.textContent = a.dataset.sub || ''; } };
  const home = () => play(cur);
  qa('#vytrk a,.vy-sb2 a').forEach(a => { a.addEventListener('pointerenter', () => play(a)); a.addEventListener('focus', () => play(a)); a.addEventListener('pointerleave', home); a.addEventListener('blur', home);
   a.addEventListener('click', () => track('footer_track', { k: a.dataset.k || (a.querySelector('b') || a).textContent.trim() })); });
  new IntersectionObserver(es => es.forEach(e => { ft.classList.toggle('vy-on', e.isIntersecting); pad(); if (e.isIntersecting && !cur) { cur = q('#vytrk a'); setTimeout(() => play(cur), RM ? 0 : 350); } }), { threshold: .25 }).observe(ft);
  /* liste d'invités : contrôle à la sortie du champ et à l'envoi, effacé pendant la saisie, puis suite sur sign-up.html */
  const f = q('#vyglform');
  if (f) {
   const m = q('#vyglm'), er = q('#vygle'), box = q('#vyglf');
   const bad = v => !v.trim() ? T('commun.liste_vide', 'Enter your email to get the code.') : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? T('commun.liste_invalide', 'Check the email: it looks incomplete.') : '';
   const show = msg => { er.textContent = msg; if (msg) { m.setAttribute('aria-invalid', 'true'); box.dataset.bad = ''; } else { m.removeAttribute('aria-invalid'); delete box.dataset.bad; } };
   m.addEventListener('blur', () => { if (m.value) show(bad(m.value)); });
   m.addEventListener('input', () => { if (m.getAttribute('aria-invalid')) show(''); });
   f.addEventListener('submit', e => { e.preventDefault(); const msg = bad(m.value); show(msg); if (msg) { m.focus(); return; }
    try { sessionStorage.setItem('mk-gl-email', m.value.trim()); } catch (err) { /* stockage refusé : sign-up redemandera l'e-mail */ }
    track('footer_signup'); location.assign('/sign-up'); });
  }
 }
})();

/* Thème : Auto (suit l'appareil), Light ou Dark ; le choix est gardé sous la même clé que assets/socle/theme-init.js. */
(() => {
 const h = document.documentElement, K = 'makena-theme';
 let v = null; try { v = localStorage.getItem(K); } catch (err) { /* stockage refusé : on suit l'appareil */ }
 const cur = v === 'dark' || v === 'light' ? v : 'auto';
 document.querySelectorAll('.mk-theme input').forEach(i => {
  i.checked = i.value === cur;
  i.addEventListener('change', () => {
   if (!i.checked) return;
   try { if (i.value === 'auto') localStorage.removeItem(K); else localStorage.setItem(K, i.value); } catch (err) { /* le choix vaut pour cette page seulement */ }
   if (i.value === 'auto') h.removeAttribute('data-theme'); else h.setAttribute('data-theme', i.value);
  });
 });
})();

/* Vidéos courtes et muettes des galeries ([data-muet]) : lues seulement à l'écran et onglet visible, jamais en mouvement réduit ;
   en cas d'échec de chargement, la vidéo s'efface et la photo dessous reste. */
(() => {
 const vs = [...document.querySelectorAll('video[data-muet]')];
 if (!vs.length) return;
 vs.forEach(v => { v.muted = true; v.addEventListener('error', () => { v.hidden = true; }); });
 if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
 const vues = new Set();
 const jouer = v => { if (vues.has(v) && !document.hidden) v.play().catch(() => {}); else v.pause(); };
 const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) vues.add(e.target); else vues.delete(e.target); jouer(e.target); }), { threshold: .25 });
 vs.forEach(v => io.observe(v));
 document.addEventListener('visibilitychange', () => vs.forEach(jouer));
})();

/* Bloc « Questions » : la liste repliable devient une discussion ; la liste des questions défile en hauteur,
   une flèche animée invite à descendre tant qu'il en reste dessous. */
(() => {
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const suivre = (nom, props) => { try { if (typeof window.plausible === 'function') window.plausible(nom, { props }); if (window.mkMesure) window.mkMesure(nom, props); } catch (e) { /* la mesure ne casse jamais la page */ } };
 document.querySelectorAll('[data-mk-chat]').forEach(c => {
  const m = c.querySelector('.mk-chat-m'), l = c.querySelector('.mk-chat-l'), q = c.querySelector('.mk-chat-q'), dn = c.querySelector('.mk-chat-dn');
  const QA = [...c.querySelectorAll('.mk-chat-qa details')].map(x => [x.querySelector('summary').textContent, x.querySelector('p').innerHTML]);
  if (!QA.length || !m || !l || !q || !dn) return;
  QA.forEach((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = x[0]; q.append(b); });
  l.hidden = false; c.classList.add('on');
  const fleche = () => { dn.hidden = q.scrollHeight - q.scrollTop - q.clientHeight < 8; };
  q.addEventListener('scroll', fleche, { passive: true }); addEventListener('resize', fleche); addEventListener('load', fleche); fleche();
  q.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; b.disabled = true; const x = QA[+b.dataset.i];
   const u = document.createElement('div'); u.className = 'mk-bub u'; u.textContent = x[0]; m.append(u);
   const t = document.createElement('div'); t.className = 'mk-bub b t'; t.innerHTML = '<i></i><i></i><i></i>'; m.append(t); m.scrollTop = m.scrollHeight;
   /* la réponse vient du HTML déjà échappé par le serveur */
   setTimeout(() => { t.className = 'mk-bub b'; t.innerHTML = x[1]; m.scrollTop = m.scrollHeight; }, RM ? 0 : 900);
   suivre(c.closest('.ac') ? 'home_faq' : 'faq', { s: 'q' + (+b.dataset.i + 1) }); });
 });
})();
/* Bouton qui charge (maquette « P2 Ressort + billet en bulle ») : window.mkCharge(bouton) → fin(reussi).
   Rien de visible avant 100 ms ; ensuite le bouton se resserre en petit billet qu'une ligne de scan lit.
   Le texte du bouton (« Sending… », réglable dans Admin) reste celui que lit le lecteur d'écran.
   fin(true) : petit saut + éclat, sans changer de couleur ; fin(false) : le bouton dit non (secousse). */
(() => {
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const DECOR = '<i class="mkc-b" aria-hidden="true"></i><i class="mkc-s" aria-hidden="true"></i>';
 const ote = b => b.querySelectorAll(':scope>.mkc-b,:scope>.mkc-s').forEach(i => i.remove());
 /* Le même billet, seul, pour une zone qui charge (fenêtre de paiement) : à placer avant le texte d'attente. */
 window.mkChargeVisuel = () => (RM ? '' : '<span class="mkc-seul" aria-hidden="true">' + DECOR.replace(/ aria-hidden="true"/g, '') + '</span>');
 window.mkCharge = (b, attente) => {
  if (!b || b.dataset.mkc === '1') return () => {};
  b.dataset.mkc = '1'; b.setAttribute('aria-busy', 'true'); b.classList.remove('mkc-ok', 'mkc-non', 'mkc-fin');
  /* Le texte d'attente (« Checking… ») ne s'écrit qu'au moment où le billet paraît, la taille du bouton étant prise :
     rien ne bouge sous 100 ms, et la ligne autour (champ voisin) garde sa place. */
  let vu = false, w = 0;
  const t = setTimeout(() => {
   if (!b.isConnected) return;
   vu = true;
   if (attente) b.textContent = attente;
   if (RM) { b.classList.add('mkc-rm'); return; }
   const cs = getComputedStyle(b);
   b.style.setProperty('--mkc-t', cs.color); b.style.setProperty('--mkc-f', cs.backgroundColor);
   /* largeur et marges d'avant : le billet se resserre au centre de la même place (les marges comblent), rien autour ne bouge */
   const x = Math.max(0, (w - 88) / 2);
   b.style.setProperty('--mkc-ml', (parseFloat(cs.marginLeft) || 0) + x + 'px'); b.style.setProperty('--mkc-mr', (parseFloat(cs.marginRight) || 0) + x + 'px');
   b.style.width = w + 'px'; void b.offsetWidth;
   b.insertAdjacentHTML('beforeend', DECOR); b.classList.add('mkc');
  }, 100);
  w = b.offsetWidth;
  return reussi => {
   clearTimeout(t); delete b.dataset.mkc; b.removeAttribute('aria-busy');
   if (!b.isConnected) return;
   ote(b);
   if (vu && !RM) {
    /* le bouton reprend sa place en ressort, puis la largeur de son nouveau texte (« Remove »…) sans à-coup */
    b.classList.add('mkc-fin'); b.classList.remove('mkc');
    setTimeout(() => {
     if (!b.isConnected || b.dataset.mkc) return;
     const avant = b.offsetWidth; b.style.width = ''; const n = b.offsetWidth;
     if (Math.abs(n - avant) < 2) { b.classList.remove('mkc-fin'); return; }
     b.style.width = avant + 'px'; void b.offsetWidth; b.style.width = n + 'px';
     setTimeout(() => { if (b.dataset.mkc) return; b.style.width = ''; b.classList.remove('mkc-fin'); }, 320);
    }, 450);
   } else { b.classList.remove('mkc', 'mkc-rm'); b.style.width = ''; }
   if (reussi === undefined || RM) return;
   const c = reussi ? 'mkc-ok' : 'mkc-non';
   b.classList.add(c); setTimeout(() => b.classList.remove(c), reussi ? 700 : 450);
  };
 };
})();
/* Apparition préparée : window.mkMontrer(el, oui, suivre) remplace « el.hidden = !oui ».
   L'élément s'ouvre en hauteur (la place se fait d'abord), puis son contenu monte en fondu ; il se referme pareil.
   suivre() est rappelé à chaque image pendant le mouvement (ex. hauteur d'une barre collante). Mouvement réduit : immédiat. */
(() => {
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const E = 'cubic-bezier(.22,1,.36,1)';
 /* Contenu qui arrive sur place (après un chargement, un changement d'état) : fondu qui monte, en cascade. */
 window.mkEntre = (...els) => els.filter(Boolean).forEach((el, i) => {
  if (RM || el.hidden) return;
  el.classList.remove('mk-entre'); void el.offsetWidth; el.style.setProperty('--mk-i', i); el.classList.add('mk-entre');
  el.addEventListener('animationend', () => el.classList.remove('mk-entre'), { once: true });
 });
 /* classe mk-entre posée directement dans le HTML (lignes du panier…) : retirée une fois l'entrée jouée */
 document.addEventListener('animationend', e => { if (e.animationName === 'mk-entre') e.target.classList.remove('mk-entre'); });
 window.mkMontrer = (el, oui, suivre) => {
  if (!el) return;
  const fin = () => { if (suivre) suivre(); };
  if (!oui && el.mkSort && el.mkAnim) return;
  if (el.mkAnim) { el.mkAnim.cancel(); el.mkAnim = null; }
  if (oui === !el.hidden && !el.mkSort) { fin(); return; }
  if (RM || !el.animate) { el.hidden = !oui; el.mkSort = false; fin(); return; }
  el.hidden = false; el.mkSort = !oui;
  const cs = getComputedStyle(el), h = el.offsetHeight, mt = cs.marginTop, mb = cs.marginBottom, pt = cs.paddingTop, pb = cs.paddingBottom;
  const ferme = { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(10px) scale(.98)' };
  const ouvert = { height: h + 'px', marginTop: mt, marginBottom: mb, paddingTop: pt, paddingBottom: pb, opacity: 1, transform: 'none' };
  const debord = el.style.overflow; el.style.overflow = 'hidden';
  const a = el.animate(oui ? [ferme, { ...ouvert, opacity: .4, offset: .55 }, ouvert] : [ouvert, ferme], { duration: oui ? 520 : 320, easing: oui ? E : 'cubic-bezier(.5,0,.9,.4)' });
  el.mkAnim = a;
  let vivant = true; const boucle = () => { if (!vivant) return; fin(); requestAnimationFrame(boucle); }; requestAnimationFrame(boucle);
  const stop = () => { vivant = false; el.style.overflow = debord; el.mkAnim = null; };
  a.onfinish = () => { stop(); if (!oui) el.hidden = true; el.mkSort = false; fin(); };
  a.oncancel = stop;
 };
})();
