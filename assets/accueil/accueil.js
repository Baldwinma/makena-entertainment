/* MAKENA accueil — animations et interactions de la page d'accueil (porté de maquettes/accueil). Autonome. */
(() => {
 const d = document, root = d.documentElement, main = d.querySelector('main.ac');
 if (!main) return;
 const TX = (() => { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
 const tx = (k, d, v) => String(TX[k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
 const $ = (s, r = d) => r.querySelector(s), $$ = (s, r = d) => [...r.querySelectorAll(s)];
 const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ez = x => x * x * (3 - 2 * x);
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const now = () => (typeof window.__acNow === 'number' ? window.__acNow : Date.now());
 const track = (name, props) => { try { if (typeof window.plausible === 'function') window.plausible(name, props ? { props } : undefined); if (window.mkMesure) window.mkMesure(name, props); } catch (e) { /* analytics never breaks the page */ } };
 if (!RM) root.classList.add('ac-js');

 /* comptes à rebours vers le prochain événement (date posée par la page : data-cible) */
 const cible = $('#ac-cd'), T = cible ? new Date(cible.dataset.cible).getTime() : 0, p2 = n => String(n).padStart(2, '0');
 const tick = () => {
  let q = Math.max(0, Math.floor((T - now()) / 1000));
  const v = { d: Math.floor(q / 86400) }; q -= v.d * 86400; v.h = Math.floor(q / 3600); q -= v.h * 3600; v.m = Math.floor(q / 60); v.s = q - v.m * 60;
  $$('#ac-cd [data-u], #ac-cd2 [data-u]').forEach(b => { const u = b.dataset.u, t = String(u === 'd' ? v.d : p2(v[u]));
   if (b.textContent === t) return; b.textContent = t;
   /* tuile qui bascule quand sa valeur change (haut de page) */
   const tu = b.closest('#ac-cd > span'); if (tu && !RM) { tu.classList.remove('tic'); void tu.offsetWidth; tu.classList.add('tic'); } });
 };
 tick(); if (!RM) setInterval(() => { if (!d.hidden) tick(); }, 1000); /* onglet caché : rien à réécrire */
 d.addEventListener('visibilitychange', () => { if (!d.hidden) tick(); });

 /* photos de fond posées en approchant de l'écran (data-bg → background-image, data-bgi → --bgi, data-poster → affiche des vidéos) */
 const poser = el => { if (el.dataset.bg) el.style.backgroundImage = el.dataset.bg; if (el.dataset.bgi) el.style.setProperty('--bgi', el.dataset.bgi); if (el.dataset.src) el.src = el.dataset.src; if (el.dataset.poster) el.poster = el.dataset.poster; delete el.dataset.poster; delete el.dataset.bg; delete el.dataset.bgi; delete el.dataset.src; };
 /* on observe la section : ses blocs rognés (galeries, panneaux épinglés) ne croisent jamais l'écran eux-mêmes */
 const SEL = '[data-bg], [data-bgi], img[data-src], video[data-poster]';
 const fonds = $$(SEL);
 if ('IntersectionObserver' in window) {
  const guetter = () => {
   const lz = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { [e.target, ...$$(SEL, e.target)].forEach(poser); lz.unobserve(e.target); } }), { rootMargin: '600px 0px' });
   new Set(fonds.map(f => f.closest('section') || f)).forEach(s => lz.observe(s));
  };
  /* haut de page : posé tout de suite ; les photos d'en dessous laissent passer celle du haut (fin du chargement, 4 s au plus, ou premier geste) */
  fonds.filter(f => f.closest('.hero') && f.getClientRects().length).forEach(poser); /* une vignette masquée dans l'Admin ne se charge pas */
  const GESTES = ['scroll', 'touchstart', 'pointerdown', 'wheel', 'keydown'];
  let parti = false;
  const suite = () => { if (parti) return; parti = true; GESTES.forEach(g => removeEventListener(g, suite, true)); guetter(); };
  if (d.readyState === 'complete') suite();
  else { GESTES.forEach(g => addEventListener(g, suite, { capture: true, passive: true })); addEventListener('load', suite); setTimeout(suite, 4000); }
 } else fonds.forEach(poser);

 /* révélations au défilement */
 const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .1 });
 $$('.rv', main).forEach(r => io.observe(r));
 main.addEventListener('focusin', e => { const r = e.target.closest('.rv'); if (r) r.classList.add('in'); }); /* clavier : un bloc apparaît dès qu'un de ses éléments a le focus */

 /* billets « On sale » : points de position, talon à déchirer */
 const tks = $('#ac-tks');
 if (tks) {
  tks.addEventListener('scroll', () => { const w = tks.firstElementChild.offsetWidth + 14, i = clamp(Math.round(tks.scrollLeft / w), 0, tks.children.length - 1); $$('.dts i', main).forEach((x, k) => x.classList.toggle('on', k === i)); }, { passive: true });
  /* le nom d'un voyage tient sur sa ligne à côté de la date : il rétrécit s'il est trop long */
  const noms = () => $$('.pm h3', tks).forEach(h => { h.style.fontSize = ''; let f = parseFloat(getComputedStyle(h).fontSize); while (h.scrollWidth > h.clientWidth + 1 && f > 14) h.style.fontSize = --f + 'px'; });
  noms(); addEventListener('resize', noms); if (d.fonts) d.fonts.ready.then(noms);
  $$('.pass', tks).forEach(pass => {
   const ps = $('.ps', pass); if (!ps) return;
   /* retour sur la page (cache du navigateur) : le talon arraché reprend sa place */
   addEventListener('pageshow', () => { if (!pass.classList.contains('torn')) return; pass.classList.remove('torn'); ps.classList.remove('gone'); ps.style.transition = RM ? 'none' : 'transform .6s var(--e),opacity .4s'; ps.style.transform = ''; ps.style.opacity = ''; });
   let g = null, glisse = false;
   const go = () => { if (ps.hasAttribute('data-ac-reserve')) track('home_reserve', { s: 'tear' }); location.assign(ps.getAttribute('href')); };
   const tear = () => { ps.classList.add('gone'); pass.classList.add('torn'); ps.style.transition = 'transform .9s cubic-bezier(.5,0,.9,.4),opacity .9s'; ps.style.transform = 'translate(60vw,160px) rotate(40deg)'; ps.style.opacity = '0'; setTimeout(go, RM ? 0 : 500); };
   ps.addEventListener('pointerdown', e => { g = { x: e.clientX, id: e.pointerId, m: false }; glisse = false; });
   ps.addEventListener('pointermove', e => { if (!g) return; const dx = e.clientX - g.x; if (!g.m) { if (Math.abs(dx) < 8) return; g.m = true; ps.setPointerCapture(g.id); } const x = Math.max(0, dx); ps.style.transition = 'none'; ps.style.transform = `translateX(${x * .6}px) rotate(${x / 22}deg)`; ps.style.opacity = 1 - clamp(x / 360, 0, .4); });
   const end = e => { if (!g) return; const dx = e.clientX - g.x, m = g.m; g = null; if (!m) return; glisse = true; if (dx > 130) tear(); else { ps.style.transition = 'transform .6s var(--e),opacity .4s'; ps.style.transform = ''; ps.style.opacity = 1; } };
   ps.addEventListener('pointerup', end); ps.addEventListener('pointercancel', end);
   ps.addEventListener('dragstart', e => e.preventDefault()); /* pas de glisser natif du lien : il annulerait le geste */
   ps.addEventListener('click', e => { if (glisse) { e.preventDefault(); glisse = false; } }); /* un glissé ne vaut pas un clic ; un simple clic suit le lien */
  });
 }

 /* barre du bas : reprend l'événement ouvert dans « Coming up » */
 const barre = row => { const sb = d.querySelector('.mk-sb[data-mk-manual]'), a = row && $('a.bk2', row); if (!sb || !a) return;
  const m = $('.mk-mono', sb), t = $('b', sb), k = $('a', sb), ville = $('.ev-ct', row).textContent.replace('Washington D.C.', 'D.C.');
  if (m) m.textContent = $('.ev-dt', row).textContent; if (t) t.textContent = ville + ' · ' + $('.ev-sb', row).textContent.trim();
  if (k) { k.setAttribute('href', a.getAttribute('href')); ['data-liste', 'data-lb-choisi'].forEach(n => (a.hasAttribute(n) ? k.setAttribute(n, a.getAttribute(n)) : k.removeAttribute(n))); k.textContent = $('.go', a).textContent.replace('→', '').trim(); } };

 /* Coming up : hauteur de la liste (une carte et le haut de la suivante), fondu au défilement */
 const board = $('#ac-board'), cscr = $('#ac-cscr');
 if (board && cscr) {
  const rows = $$('.rowb', board);
  /* fondu : aussi grand que ce qui reste à faire défiler de chaque côté (0 quand tout est visible) */
  const fondu = () => { const reste = cscr.scrollHeight - cscr.clientHeight - cscr.scrollTop; cscr.style.setProperty('--ft', Math.max(0, Math.min(34, cscr.scrollTop)) + 'px'); cscr.style.setProperty('--fb', Math.max(0, Math.min(34, reste)) + 'px'); };
  const size = () => { if (!rows.length) return; const cs = getComputedStyle(cscr); let h = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + rows[0].offsetHeight; if (rows[1]) h += parseFloat(getComputedStyle(rows[0]).marginBottom) + Math.round(rows[1].offsetHeight * .45); cscr.style.setProperty('--ch', Math.ceil(h) + 'px'); fondu(); };
  /* un clic ouvre la page : la carte se presse un court instant, puis on part (sans attente si mouvements réduits) */
  board.addEventListener('click', e => { const a = e.target.closest('a.bk2'); if (!a || a.dataset.liste || RM || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
   e.preventDefault(); a.closest('.rowb').classList.add('part'); setTimeout(() => { location.href = a.href; }, 190); });
  addEventListener('pageshow', () => rows.forEach(r => r.classList.remove('part')));
  cscr.addEventListener('scroll', fondu, { passive: true });
  size(); addEventListener('resize', size); if (d.fonts) d.fonts.ready.then(size);
  /* la liste change de hauteur (polices, photos) : le fondu se recale tout seul */
  if (window.ResizeObserver) { const ro = new ResizeObserver(fondu); ro.observe(cscr); const bd0 = $('#ac-board'); if (bd0) ro.observe(bd0); }
  /* adresse /#ev-ville : ouvre la ligne (sans la refermer), y amène la vue et le focus */
  const openRow = (id, now) => { const row = id && d.getElementById(id); if (!row || !board.contains(row)) return false;
   const b = $('.bk2', row); barre(row);
   row.scrollIntoView({ behavior: RM || now ? 'auto' : 'smooth', block: 'nearest' }); b.focus({ preventScroll: true }); return true; };
  if (/^#ev-[a-z]+$/.test(location.hash)) { const id = location.hash.slice(1); openRow(id, true); /* les hauteurs bougent au chargement des polices : on recale */ (d.fonts ? d.fonts.ready : Promise.resolve()).then(() => openRow(id, true)); 
   /* le navigateur saute aussi à l'ancre de son côté et peut retirer le focus après nous : on le rend une fois la page chargée */
   const rendre = () => requestAnimationFrame(() => { const b = $('.bk2', d.getElementById(id)); if (b && d.activeElement === d.body) b.focus({ preventScroll: true }); });
   if (d.readyState === 'complete') rendre(); else addEventListener('load', rendre, { once: true }); }
 }

 /* bandeau des genres : défile, accélère avec le défilement de la page */
 const bands = $$('.bt2', main);
 if (bands.length && !RM) {
  bands.forEach(b => { b.x = -Math.random() * 200; });
  let lastY = scrollY, sv = 0, vu = false, rq = 0;
  const f = () => { rq = 0; if (!vu) return; const dy = scrollY - lastY; lastY = scrollY; sv += (dy - sv) * .12;
   bands.forEach(b => { const s = +b.dataset.s; b.x -= s * .7 + sv * .5 * s; const w = b.scrollWidth / 4; if (b.x < -w) b.x += w; if (b.x > 0) b.x -= w; b.style.transform = `translate3d(${b.x}px,0,0)`; });
   rq = requestAnimationFrame(f); };
  new IntersectionObserver(es => { vu = es.some(e => e.isIntersecting); lastY = scrollY; if (vu && !rq) rq = requestAnimationFrame(f); }).observe(bands[0].closest('.bandw') || bands[0]); /* pause hors de l'écran */
  /* pendant le défilement : au hasard, un genre devient une ville (puis revient), un point devient une icône (puis revient). Les quatre tours changent ensemble : la boucle reste sans saut. */
  const bd = $('#band'), piste = bands[0], villes = bd && (bd.dataset.villes || '').split('|').filter(Boolean);
  if (bd && villes.length) {
   /* icônes de soirée : grille 24, trait 1,75 (billet, vinyle, casque, micro, cocktail, palmier, avion, soleil, étincelle, boule à facettes, note) */
   const ICO = ['<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 6.5v1.6M14.5 11.2v1.6M14.5 15.9v1.6"/>',
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 11.6v.8"/><path d="M6.6 9.6a6 6 0 0 1 3-3M17.4 14.4a6 6 0 0 1-3 3"/>',
    '<path d="M4 15.5V12a8 8 0 0 1 16 0v3.5"/><rect x="3" y="13.5" width="4.5" height="7" rx="2"/><rect x="16.5" y="13.5" width="4.5" height="7" rx="2"/>',
    '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5M9 21h6"/>',
    '<path d="M4.5 4h15L12 12.5z"/><path d="M12 12.5V20M8.5 20.5h7M7.2 7h9.6"/><circle cx="18" cy="4" r="2"/>',
    '<path d="M12.4 8c.4 4.6-.4 9.3-2.6 13.5"/><path d="M12.4 8c3-2.2 7.2-1.6 9.1 2.2-1.6-.9-3.3-1.3-5-1.2"/><path d="M12.4 8C9.4 5.8 5.2 6.4 3.3 10.2c1.6-.9 3.3-1.3 5-1.2"/><path d="M12.4 8c.4-3 2.8-5 5.9-5.1-1.5.8-2.7 1.9-3.4 3.3"/><path d="M12.4 8c-.6-3-3.2-4.8-6.3-4.6 1.6.7 2.8 1.8 3.6 3.2"/><path d="M5 21.5h12.5"/>',
    '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    '<path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    '<path d="M12 2v4"/><circle cx="12" cy="13.5" r="7.5"/><path d="M4.5 13.5h15M5.6 9.6h12.8M5.6 17.4h12.8M12 6c-2.6 2.2-2.6 12.8 0 15M12 6c2.6 2.2 2.6 12.8 0 15"/>',
    '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M9 9.5l11-2"/>'];
   const n = piste.children.length / 4, tour = (k, sel) => [0, 1, 2, 3].map(t => $(sel, piste.children[t * n + k])), genre = [...Array(n)].map((_, k) => $('.bw', piste.children[k]).textContent);
   const etatMot = Array(n).fill(''), etatIco = Array(n).fill(-1), hasard = m => Math.floor(Math.random() * m);
   /* chaque mot garde une largeur fixe : celle du plus long entre son genre et les villes ; plus de redimensionnement */
   const fixer = () => { for (let k = 0; k < n; k++) { const el = $('.bw', piste.children[k]), fs = parseFloat(getComputedStyle(el).fontSize) || 16, txt = el.textContent;
     el.style.width = 'auto'; let w = 0; for (const t of [genre[k], ...villes]) { el.textContent = t; w = Math.max(w, el.getBoundingClientRect().width); } el.textContent = txt;
     tour(k, '.bw').forEach(x => { x.style.width = (w / fs + .06).toFixed(3) + 'em'; }); } };
   fixer(); if (d.fonts) d.fonts.ready.then(fixer);
   /* lettres qui défilent puis se posent une à une, de gauche à droite (comme un panneau d'affichage) */
   const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
   const defile = (k, txt) => { const els = tour(k, '.bw'), L = txt.length, t0 = performance.now(), PAS = 55, TOURS = 6;
     els.forEach(el => { el.dataset.m = txt; el.classList.add('fl'); });
     const f = now => { const i = Math.floor((now - t0) / PAS); let out = '';
       for (let j = 0; j < L; j++) { const c = txt[j]; if (i >= j + TOURS || c === ' ') out += c; else { const r = ABC[hasard(26)]; out += c === c.toLowerCase() ? r.toLowerCase() : r; } }
       els.forEach(el => { el.textContent = out; });
       if (i < L + TOURS) requestAnimationFrame(f); else els.forEach(el => { el.textContent = txt; el.classList.remove('fl'); delete el.dataset.m; }); };
     requestAnimationFrame(f); };
   const mot = k => { const va = !etatMot[k], libres = villes.filter(v => !etatMot.includes(v)), txt = va ? libres[hasard(libres.length)] : genre[k]; if (!txt) return; etatMot[k] = va ? txt : '';
    tour(k, '.bw').forEach(el => el.classList.toggle('v', va)); defile(k, txt); };
   const ico = k => { const va = etatIco[k] < 0 || Math.random() < .6; etatIco[k] = va ? hasard(ICO.length) : -1; tour(k, '.bi').forEach(el => { el.innerHTML = va ? `<svg viewBox="0 0 24 24">${ICO[etatIco[k]]}</svg>` : ''; }); };
   /* le fond change parfois de couleur : base, couleur, base, autre couleur… (l'ordre des couleurs suit le thème, voir accueil.css) */
   let teinte = 0, pas = 0; setInterval(() => { if (!vu || d.hidden) return; pas++; teinte = pas % 2 ? 1 + ((pas - 1) / 2) % 3 : 0; bd.dataset.c = teinte; }, 5500);
   let tic = 0; setInterval(() => { if (!vu || d.hidden) return; tic++; if (tic % 2) { /* au plus la moitié des mots en ville à la fois */ const k = hasard(n); if (etatMot[k] || etatMot.filter(Boolean).length < Math.ceil(n / 2)) mot(k); else mot(etatMot.findIndex(Boolean)); } else ico(hasard(n)); }, 900);
  }
 }

 /* chiffres : compteurs et petites visualisations, rejouables au toucher */
 const VZ = {
  c1: k => { $('.viz', k).innerHTML = Array.from({ length: 13 }, (_, i) => `<i style="--i:${i}"></i>`).join(''); },
  c2: k => { $('.eq', k).innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="--h:${8 + Math.round(Math.random() * 24)}px;--d:${(i * .07).toFixed(2)}s"></i>`).join(''); },
  c3: k => { $('.viz', k).innerHTML = [8, 28, 47, 68, 89].map((x, i) => `<span class="pin" style="left:${x}%;--i:${i};--c:${['#FF2E93', '#FF8A1F', '#10B5B0', '#07788A', 'currentColor'][i]};bottom:${i % 2 ? 9 : 1}px"><u></u><s></s></span>`).join(''); },
  c4: k => { const P = 'M11 0 L3 -1.8 L-1.5 -9 L-4.5 -9 L-2.5 -1.6 L-8 -1.6 L-9.5 -4.4 L-12 -4.4 L-10.5 0 L-12 4.4 L-9.5 4.4 L-8 1.6 L-2.5 1.6 L-4.5 9 L-1.5 9 L3 1.8Z';
   const pl = RM ? `<path transform="translate(75 9)" d="${P}" fill="#FF8A1F"/>` : `<path d="${P}" fill="#FF8A1F"><animateMotion begin="indefinite" dur="3.8s" repeatCount="indefinite" rotate="auto"><mpath href="#ac-fp"/></animateMotion></path>`;
   $('.viz', k).innerHTML = `<svg viewBox="0 0 150 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path id="ac-fp" d="M8 34 Q75 -16 142 34" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1.8" stroke-dasharray="3 5"/>${pl}</svg>`; }
 };
 const kid = k => [...k.classList].find(c => /^c\d$/.test(c));
 /* l'avion part avec les compteurs : lancé ici, pas par l'horloge SVG (Safari démarre tard une animation insérée) */
 const run = k => { const b = $('.num', k), n = +b.dataset.n, s = b.dataset.s; VZ[kid(k)](k); const av = $('animateMotion', k); if (av && av.beginElement) av.beginElement();
  $$('.cl2 span,.tl2 span', k).forEach((c, i) => { c.classList.remove('hl'); setTimeout(() => c.classList.add('hl'), RM ? 0 : i * 200); });
  if (RM) { b.textContent = n + s; return; }
  let t0; const st = t => { t0 ??= t; const q = Math.min(1, (t - t0) / 1300); b.textContent = Math.round(n * (1 - Math.pow(1 - q, 3))) + (q > .98 ? s : ''); if (q < 1) requestAnimationFrame(st); }; requestAnimationFrame(st); };
 const rcs = $$('.rc', main).filter(k => VZ[kid(k)]);
 rcs.forEach(k => VZ[kid(k)](k));
 /* les quatre cartes partent ensemble, dès que la grille est en vue */
 const rg = $('#rg', main);
 if (rg && rcs.length) new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); rcs.forEach(run); } }, { threshold: .2 }).observe(rg);
 rcs.forEach(k => k.addEventListener('click', () => { run(k); k.classList.remove('pop'); void k.offsetWidth; k.classList.add('pop'); }));

 /* décor animé hors de l'écran : en pause (classe .dort, et l'avion SVG), il reprend juste avant d'être revu */
 if (!RM && 'IntersectionObserver' in window) {
  const veille = new IntersectionObserver(es => es.forEach(({ target: t, isIntersecting: v }) => { t.classList.toggle('dort', !v); $$('svg', t).forEach(g => v ? g.unpauseAnimations?.() : g.pauseAnimations?.()); }), { rootMargin: '120px' });
  [rg, ...$$('.nx,.kick,.sun', main)].forEach(x => x && veille.observe(x));
 }

 /* événements passés : défilement intérieur, rail et apparitions */
 const pb = $('#pb'), ps2 = $('#ps2');
 if (pb && ps2) {
  const secs = $$('.pg2', ps2), rf = $('#rlf'), cab = $('#cab'), nds = $$('#rail .nd'), cols = secs.map(s => getComputedStyle(s).getPropertyValue('--ac').trim());
  const scene = $('.pbs', pb), HAUT = parseFloat(getComputedStyle(scene).top) || 0;
  let tk = 0, vu0 = 0;
  const size = () => { const bh = ps2.clientHeight; pb.style.setProperty('--bh', bh + 'px'); const gh = bh * 1.9, mx = Math.max(1, secs.length * gh - bh); nds.forEach((n, i) => { n.style.top = (i * gh / mx * 100) + '%'; }); };
  const upd = () => { tk = 0; if (RM) return;
   /* la page fait avancer les éditions : la scène colle à l'écran, sa position dans le bloc donne l'avancement */
   const cadre = pb.getBoundingClientRect(), course = cadre.height - scene.offsetHeight;
   if (course > 1) ps2.scrollTop = clamp((HAUT - cadre.top) / course, 0, 1) * (ps2.scrollHeight - ps2.clientHeight);
   const s = ps2.scrollTop, bh = ps2.clientHeight, gh = bh * 1.9, mx = Math.max(1, ps2.scrollHeight - bh), p = clamp(s / mx, 0, 1);
   /* première édition : se dévoile pendant que la frise entre à l'écran (puis reste pleine) */
   const r = pb.getBoundingClientRect(), entree = clamp((innerHeight * .92 - r.top) / (innerHeight * .55), 0, 1); vu0 = Math.max(vu0, entree);
   secs.forEach((sc, g) => { const t = g ? clamp((s - g * gh) / (gh - bh), 0, 1) : vu0, dd = ez(clamp((t - .05) / (g ? .3 : .95), 0, 1)), dys = $$('.dy', sc), n = dys.length;
    const dt = $('.dt', sc); if (dt) dt.style.setProperty('--d', dd.toFixed(3));
    dys.forEach((y, j) => y.style.setProperty('--v', clamp(dd * (n + 1) - j, 0, 1).toFixed(3)));
    $$('.cnt b', sc).forEach(b => { b.textContent = Math.round(+b.dataset.v * dd); }); });
   if (rf) rf.style.transform = 'scaleY(' + p.toFixed(3) + ')';
   if (cab) { cab.style.top = (p * 100) + '%'; cab.style.background = cols[clamp(Math.floor((s + bh * .5) / gh), 0, secs.length - 1)] || ''; }
   nds.forEach((n, i) => n.classList.toggle('on', s >= i * gh - 4)); };
  ps2.addEventListener('scroll', () => { if (!tk) tk = requestAnimationFrame(upd); }, { passive: true });
  addEventListener('scroll', () => { if (!tk) tk = requestAnimationFrame(upd); }, { passive: true });
  addEventListener('resize', () => { size(); upd(); }); size(); upd();
 }

 /* phrase « More than entertainment. A community. » : les mots s'allument au défilement */
 const stm = $('#stm');
 const words = () => $$('.w', stm);
 if (stm && stm.dataset.t) {
  stm.innerHTML = stm.dataset.t.split(/(<i>.*?<\/i>)/).map(x => x.startsWith('<i>') ? x.slice(3, -4).split(' ').map(w => `<span class="w it">${w}</span>`).join(' ') : x.trim().split(' ').filter(Boolean).map(w => `<span class="w">${w}</span>`).join(' ')).join(' ');
  const w0 = words(); w0.forEach(w => { if (w.textContent === 'entertainment.') w.classList.add('sx'); }); w0[w0.length - 1].classList.add('mv');
  const wa = w0.find(w => w.textContent === 'A'); if (wa) wa.before(d.createElement('br'));
 }
 const wr = () => { if (!stm) return; const r = stm.getBoundingClientRect(), p = clamp((innerHeight * .85 - r.top) / (innerHeight * .5 + r.height), 0, 1), ws = words();
  ws.forEach((w, i) => w.classList.toggle('on', RM || i <= p * ws.length * 1.05)); const x = $('.sx', stm), m = $('.mv', stm); if (x && m) x.classList.toggle('dead', m.classList.contains('on')); };
 const mo = $('#mo');
 const specs = () => { if (!mo) return; const r = mo.getBoundingClientRect(), p = clamp((innerHeight * .88 - r.top) / (innerHeight * .5), 0, 1); [...mo.children].forEach((li, k) => li.classList.toggle('on', RM || p > k / 3 + .04)); };
 const k20 = $('#k20');
 if (k20 && !RM) { const N = +k20.dataset.n || 0, S = k20.dataset.s || ''; const set = v => { k20.textContent = v + S; }; set(0);
  new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); const t0 = performance.now();
   (function f(t) { const q = Math.min(1, (t - t0) / 1600); set(Math.round(N * (1 - Math.pow(1 - q, 3)))); if (q < 1) requestAnimationFrame(f); })(t0); }, { threshold: .6 }).observe(k20); }

 /* titre de l'accueil : une ligne à la fois, la lumière suit */
 const hero = $('#hero'), hb = $('#hb');
 if (hero && hb) {
  const L = $$('.ln', hero), AC = ['255,46,147', '255,138,31', '16,181,176'];
  let x = .5, y = .6, tx = .5, ty = .6, idx = 0, manual = 0, vis = true, rq = 0, tp = 0, reveil = () => {};
  L.forEach((l, i) => l.style.setProperty('--ac', 'rgb(' + AC[i] + ')'));
  const pos = i => { const hr = hero.getBoundingClientRect(), r = L[i].getBoundingClientRect(); return [(r.left + r.width * (i === 1 ? .62 : .38) - hr.left) / hr.width, ((r.top + r.height / 2 - hr.top) / hr.height) * .62 + .2]; };
  const light = i => { idx = i; L.forEach((l, k) => l.classList.toggle('on', k === i)); hb.style.setProperty('--acr', AC[i]); reveil(); };
  light(0);
  if (RM) { L.forEach(l => l.classList.add('on')); const q = pos(0); hb.style.setProperty('--x', q[0] * 100); hb.style.setProperty('--y', q[1] * 100); }
  else {
   setInterval(() => { if (vis && performance.now() > manual) light((idx + 1) % 3); }, 2800);
   /* la lumière glisse (au temps écoulé, même allure sur tout écran) et s'arrête une fois arrivée : plus aucun redessin */
   const f = t => { rq = 0; if (!vis) return; const libre = performance.now() > manual; if (libre) [tx, ty] = pos(idx);
    const k = 1 - Math.pow(.94, Math.min(100, t - tp) / 16.7); tp = t; x += (tx - x) * k; y += (ty - y) * k;
    hb.style.setProperty('--x', (x * 100).toFixed(2)); hb.style.setProperty('--y', (y * 100).toFixed(2));
    if (!libre || Math.abs(tx - x) > .002 || Math.abs(ty - y) > .002) rq = requestAnimationFrame(f); };
   reveil = () => { if (!rq && vis) { tp = performance.now(); rq = requestAnimationFrame(f); } };
   reveil(); addEventListener('resize', reveil, { passive: true });
   const mv = e => { if (e.target.closest('a,button')) return; const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; manual = performance.now() + 3500;
    let b = 0, bd = 1e9; L.forEach((l, i) => { const q = l.getBoundingClientRect(), dd = Math.abs(e.clientY - (q.top + q.height / 2)); if (dd < bd) { bd = dd; b = i; } }); if (b !== idx) light(b); reveil(); };
   hero.addEventListener('pointermove', mv); hero.addEventListener('pointerdown', mv);
   new IntersectionObserver(es => { vis = es[0].isIntersecting; reveil(); }).observe(hero); /* pause hors de l'écran */
  }
 }

 /* haut de page : fondu entre les photos, posées après le chargement, en pause hors écran */
 const hs = hb ? $$('.hs', hb).filter(h => !h.dataset.f || matchMedia(h.dataset.f === 'mobile' ? '(max-width:767.98px)' : '(min-width:768px)').matches) : []; /* photos du format de l'écran */
 if (hs.length > 1 && !RM) {
  let k = 0, vu = true, tm = 0;
  const pas = () => { tm = 0; if (!vu) return; hs[k].classList.remove('on'); k = (k + 1) % hs.length; hs[k].classList.add('on'); tm = setTimeout(pas, window.__acFade || 6000); };
  const go = () => { hs.forEach(h => { if (h.dataset.p) h.style.setProperty('--img', 'var(--p-' + h.dataset.p + ')'); }); tm = setTimeout(pas, window.__acFade || 6000);
   new IntersectionObserver(es => { vu = es[0].isIntersecting; if (vu && !tm) tm = setTimeout(pas, window.__acFade || 6000); }).observe(hero); };
  if (d.readyState === 'complete') go(); else addEventListener('load', go);
 }

 /* barre collante : après l'accueil, cachée sur les billets, les événements passés et le formulaire */
 const sb = d.querySelector('.mk-sb[data-mk-manual]'), join = $('#join');
 const onS = () => {
  if (sb && hero) { const q = pb && pb.getBoundingClientRect(), pw = q && q.top < innerHeight * .9 && q.bottom > innerHeight * .1, jn = join && join.getBoundingClientRect().top < innerHeight * .8, pr = tks && tks.getBoundingClientRect();
   sb.classList.toggle('on', scrollY > hero.offsetHeight * .7 && !jn && !pw && !(pr && pr.top < innerHeight * .7 && pr.bottom > innerHeight * .2)); }
  wr(); specs();
 };
 /* une mesure par image au plus, quel que soit le nombre d'événements scroll */
 let tkS = 0; addEventListener('scroll', () => { if (!tkS) tkS = requestAnimationFrame(() => { tkS = 0; onS(); }); }, { passive: true }); onS();

 /* « Get your spot » : glisser le bouton ouvre la page, comme un clic */
 const kick = $('.abx .kick');
 if (kick) { let kx = null;
  kick.addEventListener('pointerdown', e => { kx = e.clientX; });
  addEventListener('pointerup', e => { if (kx != null && Math.abs(e.clientX - kx) > 40) location.href = kick.href; kx = null; });
  addEventListener('pointercancel', () => { kx = null; });
  kick.addEventListener('dragstart', e => e.preventDefault()); }

 /* « Get on the list » : contrôle à la sortie du champ et à l'envoi, effacé pendant la saisie, puis suite sur sign-up */
 const jf = $('#ac-jf'), je = $('#ac-je'), jm = $('#ac-jm');
 if (jf && je && jm) {
  const bad = v => !v.trim() ? tx('accueil.liste_vide', 'Enter your email to get on the list.') : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? tx('commun.liste_invalide', 'Check the email: it looks incomplete.') : '';
  const show = msg => { jm.textContent = msg; if (msg) je.setAttribute('aria-invalid', 'true'); else je.removeAttribute('aria-invalid'); };
  je.addEventListener('blur', () => { if (je.value) show(bad(je.value)); });
  je.addEventListener('input', () => { if (je.getAttribute('aria-invalid')) show(''); });
  jf.addEventListener('submit', e => { e.preventDefault(); const msg = bad(je.value); show(msg); if (msg) { je.focus(); return; }
   try { sessionStorage.setItem('mk-gl-email', je.value.trim()); } catch (err) { /* stockage refusé : sign-up redemandera l'e-mail */ }
   const s = $$('#ac-chips button[aria-pressed="true"]').map(b => b.textContent.trim().slice(0, 40)).filter(Boolean).join(', '); /* libellés des puces écrits dans l'admin, jamais une saisie du visiteur */
   track('home_signup', s ? { s } : undefined); location.assign('/sign-up'); });
 }

 /* galerie 3D des contenus passés : la photo active droite, les voisines inclinées en perspective ; pas de flèches */
 const cf = $('#ac-cf');
 if (cf) {
  const cs = $$('.cf-c', cf), n = cs.length;
  let a = 0, verrou = 0, pause = 0, vu = false, bouge = false;
  const placer = () => { const w = cs[0].offsetWidth || 300;
   cs.forEach((c, i) => { let r = i - a; if (r > n / 2) r -= n; if (r < -n / 2) r += n; const x = Math.abs(r), vis = x <= 2;
    c.style.transform = `translate(-50%,-50%) translateX(${(r * w * .6).toFixed(1)}px) translateZ(${-x * 240}px) rotateY(${-r * 12}deg) rotateZ(${r * 8}deg) scale(${Math.max(.4, 1 - x * .16)})`;
    c.style.opacity = vis ? 1 : 0; c.style.zIndex = 10 - x; c.style.setProperty('--dim', r ? .4 : 0); c.style.pointerEvents = vis ? '' : 'none';
    c.setAttribute('aria-current', String(!r)); c.tabIndex = r ? -1 : 0; c.setAttribute('aria-hidden', String(!vis)); }); };
  /* pendant qu'une photo se déplace, les clics sur les cartes attendent (pas d'à-coups) ; clavier et glisser passent toujours */
  const aller = (i, force) => { const t = performance.now(); if (!force && t < verrou) return; verrou = t + (RM ? 0 : 450); a = ((i % n) + n) % n; placer(); };
  const main = () => { if (pause !== Infinity) pause = Date.now() + 6000; };
  cf.classList.add('on'); placer(); addEventListener('resize', placer);
  cs.forEach((c, i) => c.addEventListener('click', () => { if (bouge) return; main(); aller(i === a ? a + 1 : i); }));
  cf.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); main(); aller(a + (e.key === 'ArrowRight' ? 1 : -1), true); } });
  cf.addEventListener('focusin', main);
  /* survol à la souris : la galerie attend (on regarde) ; elle repart en sortant */
  cf.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pause = Infinity; });
  cf.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pause = Date.now() + 1500; });
  /* glisser au doigt ou à la souris : un geste horizontal franc change de photo, le défilement vertical reste au navigateur */
  let x0 = null, y0 = 0;
  cf.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; bouge = false; main(); });
  cf.addEventListener('pointermove', e => { if (x0 != null && Math.abs(e.clientX - x0) > 10) bouge = true; });
  addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; main(); if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) aller(a + (dx < 0 ? 1 : -1), true); setTimeout(() => { bouge = false; }, 0); });
  cf.addEventListener('pointercancel', () => { x0 = null; bouge = false; });
  /* défile seul : seulement à l'écran, onglet visible, jamais en mouvement réduit ; 6 s de répit après un geste */
  if (!RM) {
   if ('IntersectionObserver' in window) new IntersectionObserver(es => { vu = es[0].isIntersecting; }, { threshold: .4 }).observe(cf); else vu = true;
   /* une photo reste 2 s ; une vidéo est lue jusqu'au bout (retour au début ou fin), 30 s au plus */
   let vue = -1, debut = 0, avant = 0;
   setInterval(() => { if (!vu || document.hidden || x0 != null) { debut = Date.now(); return; }
    const v = $('video', cs[a]), t = Date.now();
    if (vue !== a) { vue = a; debut = t; avant = 0; if (v && !v.hidden) { try { v.currentTime = 0; } catch (e) {} } return; }
    if (t < pause) { debut = t; return; }
    if (v && !v.hidden && !v.error && !v.paused && t - debut < 30000) { const c = v.currentTime, fini = v.ended || c < avant - .05; avant = c; if (!fini) return; }
    else if (t - debut < 2000) return;
    aller(a + 1, true); }, 100);
  }
 }

 /* puces du formulaire */
 const chips = $('#ac-chips');
 if (chips) chips.addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
})();
