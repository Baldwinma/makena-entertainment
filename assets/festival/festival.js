/* Page festival : compte à rebours, onglets par jour, apparitions. Sans ce script, tout reste lisible. */
(() => {
 const d = document, root = d.documentElement; root.classList.add('fs-js');
 const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const maintenant = () => window.__fsNow || Date.now(); /* __fsNow : date fixée par les tests */

 /* compte à rebours jours / heures / minutes ; disparaît une fois la date passée */
 const cd = d.querySelector('.fs-cd');
 if (cd) {
  const cible = new Date(cd.dataset.cible).getTime(), u = k => cd.querySelector('[data-u="' + k + '"]');
  /* le chiffre qui change tombe en place (rien en mouvement réduit) */
  const poser = (el, v) => { if (el.textContent === v) return; el.textContent = v; if (RM) return; el.classList.remove('fs-tic'); void el.offsetWidth; el.classList.add('fs-tic'); };
  const tic = () => {
   const reste = cible - maintenant();
   if (!(reste > 0)) { cd.hidden = true; return false; }
   const min = Math.floor(reste / 60000);
   poser(u('d'), String(Math.floor(min / 1440)));
   poser(u('h'), String(Math.floor(min / 60) % 24).padStart(2, '0'));
   poser(u('m'), String(min % 60).padStart(2, '0'));
   if (u('s')) poser(u('s'), String(Math.floor(reste / 1000) % 60).padStart(2, '0'));
   cd.hidden = false; return true;
  };
  if (tic()) setInterval(tic, u('s') ? 1000 : 30000);
 }

 /* onglets par jour (un jeu par section) : la bulle glisse sous le bouton choisi, les autres jours se masquent */
 d.querySelectorAll('.fs-seg').forEach(seg => {
  const zone = seg.closest('section') || d;
  const bulle = seg.querySelector('.fs-bb'), boutons = [...seg.querySelectorAll('button')], jours = [...zone.querySelectorAll('.fs-jour')];
  const actif = () => seg.querySelector('[aria-pressed="true"]');
  seg.hidden = false;
  const placer = b => { if (!bulle || !b || !b.offsetWidth) return; bulle.style.width = b.offsetWidth + 'px'; bulle.style.transform = 'translateX(' + b.offsetLeft + 'px)'; };
  const choisir = b => {
   boutons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
   jours.forEach(j => { j.hidden = !!b.dataset.j && j.dataset.j !== b.dataset.j; });
   placer(b);
  };
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(b); });
  addEventListener('resize', () => placer(actif()));
  const repli = seg.closest('details'); if (repli) repli.addEventListener('toggle', () => placer(actif()));
  requestAnimationFrame(() => placer(actif()));
  if (d.fonts) d.fonts.ready.then(() => placer(actif()));
 });

 /* « Last time » : un aperçu (data-apercu soirées), puis « See all » déplie le reste en douceur.
    Choisir un jour montre toutes les soirées de ce jour. */
 const rc = d.getElementById('recap'), tout = rc && rc.querySelector('.fs-tout');
 if (rc && tout) {
  const n = +rc.dataset.apercu || 4, evs = [...rc.querySelectorAll('.fs-ev')];
  if (evs.length > n) {
   evs.slice(n).forEach(e => e.classList.add('fs-x'));
   rc.querySelectorAll('.fs-jour').forEach(j => { if (!j.querySelector('.fs-ev:not(.fs-x)')) j.classList.add('fs-x'); });
   rc.classList.add('fs-court'); tout.hidden = false;
   const vue = rc.querySelector('.fs-vue');
   const deplier = anime => {
    if (!rc.classList.contains('fs-court')) return;
    const h0 = vue.offsetHeight; rc.classList.remove('fs-court'); tout.setAttribute('aria-expanded', 'true'); tout.hidden = true;
    if (anime && !RM && vue.animate) { vue.style.overflow = 'hidden'; vue.animate([{ height: h0 + 'px' }, { height: vue.offsetHeight + 'px' }], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' }).onfinish = () => { vue.style.overflow = ''; }; }
   };
   tout.addEventListener('click', () => { deplier(true); const s = rc.querySelector('.fs-ev.fs-x a, .fs-ev.fs-x'); if (s && s.focus) s.focus({ preventScroll: true }); });
   const seg = rc.querySelector('.fs-seg'); if (seg) seg.addEventListener('click', e => { if (e.target.closest('button[data-j]')) deplier(false); }, true);
  }
 }

 /* « The vibe » : la bande défile seule (une photo toutes les 3,2 s, retour au début à la fin) ; pause au survol,
    au toucher et au clavier, seulement à l'écran, jamais en mouvement réduit ; se fait glisser au doigt ou à la souris */
 const bande = d.querySelector('#gal .fs-strip');
 if (bande && !RM) {
  let vu = false, pause = 0;
  const arret = () => { pause = Date.now() + 6000; };
  ['pointerdown', 'wheel', 'touchstart', 'focusin'].forEach(t => bande.addEventListener(t, arret, { passive: true }));
  bande.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pause = Infinity; });
  /* à la souris : la bande se fait glisser comme au doigt (l'aimantation reprend au relâcher) */
  let gx = null, gl = 0;
  bande.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; gx = e.clientX; gl = bande.scrollLeft; bande.classList.add('is-glisse'); e.preventDefault(); });
  addEventListener('pointermove', e => { if (gx != null) bande.scrollLeft = gl - (e.clientX - gx); });
  addEventListener('pointerup', () => { if (gx == null) return; gx = null; bande.classList.remove('is-glisse'); pause = Date.now() + 6000; });
  bande.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pause = 0; });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { vu = es[0].isIntersecting; }, { threshold: .4 }).observe(bande); else vu = true;
  setInterval(() => {
   if (!vu || Date.now() < pause || d.hidden) return;
   const f = bande.querySelector('.fs-gp'); if (!f) return;
   const pas = f.getBoundingClientRect().width + (parseFloat(getComputedStyle(bande).columnGap) || 8);
   const fin = bande.scrollLeft + bande.clientWidth >= bande.scrollWidth - 4;
   bande.scrollTo({ left: fin ? 0 : bande.scrollLeft + pas, behavior: 'smooth' });
  }, 3200);
 }

 /* « Good to know » : bande de cartes à glisser à la souris (le doigt et le clavier défilent nativement) et barre de progression */
 const gl = d.querySelector('#know .fs-gl'), gb = d.querySelector('#know .fs-gb i');
 if (gl) {
  const barre = () => { if (gb) gb.style.width = Math.min(100, (gl.scrollLeft + gl.clientWidth) / gl.scrollWidth * 100) + '%'; };
  gl.addEventListener('scroll', barre, { passive: true }); addEventListener('resize', barre); barre();
  let gx = null, g0 = 0;
  gl.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; gx = e.clientX; g0 = gl.scrollLeft; gl.classList.add('is-glisse'); e.preventDefault(); });
  addEventListener('pointermove', e => { if (gx != null) gl.scrollLeft = g0 - (e.clientX - gx); });
  addEventListener('pointerup', () => { if (gx == null) return; gx = null; gl.classList.remove('is-glisse'); barre(); });
 }

 /* apparitions au défilement (aucune avec reduced-motion) */
 const blocs = [...d.querySelectorAll('.fs-rv')];
 if (RM || !('IntersectionObserver' in window)) blocs.forEach(b => b.classList.add('in'));
 else {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .1 });
  blocs.forEach(b => io.observe(b));
 }

 /* « Get tickets » d'une soirée sans page : la soirée va au panier (script du panier chargé au besoin), qui s'ouvre */
 d.querySelectorAll('button.fs-cmd').forEach(bt => bt.addEventListener('click', () => {
  const mk = window.MK && window.MK.chargerPanier;
  if (!mk) return;
  bt.disabled = true;
  mk().then(c => { if (c.add) c.add({ id: bt.dataset.ticketId, name: bt.dataset.nom, price: +bt.dataset.prix, currency: bt.dataset.devise }); })
   .catch(() => {}).finally(() => { bt.disabled = false; });
 }));
})();
