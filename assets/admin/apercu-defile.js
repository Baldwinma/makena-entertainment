// Chargé dans l'aperçu en direct (iframe isolée) : reprend la position de lecture du rendu précédent, la renvoie à
// l'admin quand on fait défiler, et entoure la zone en cours de modification (textes envoyés par l'éditeur).
// Un texte ou une photo touchés sont envoyés à l'admin, qui ouvre leur champ.
(function () {
  var m = document.querySelector('meta[name="mk-defile"]');
  var y = m ? Number(m.getAttribute('content')) || 0 : 0, t = null, avant = null;
  function aller() { if (y > 0) window.scrollTo(0, y); }
  function net(s) { return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function visible(e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  /* plus petit élément qui porte ce texte ou cette image */
  function trouver(texte) {
    var x, n, i, images;
    if (/^(\/|https?:)/.test(texte)) {
      images = document.querySelectorAll('img, video, source');
      for (i = 0; i < images.length; i++) if (((images[i].getAttribute('src') || '') + (images[i].getAttribute('srcset') || '')).indexOf(texte) >= 0) { n = images[i].closest('picture') || images[i]; if (visible(n)) return n; }
      return null;
    }
    texte = net(texte);
    x = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    var mieux = null;
    while ((n = x.nextNode())) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.tagName) || mieux && !mieux.contains(n)) continue;
      if (net(n.textContent).indexOf(texte) >= 0 && visible(n)) mieux = n;
    }
    return mieux;
  }
  function bloc(e) {
    var s = e.closest('section, article, header, footer, nav');
    return s && s.getBoundingClientRect().height < window.innerHeight * 3 ? s : e;
  }
  /* en-tête du site collé en haut : la zone montrée commence dessous */
  function enTete() {
    var h = document.querySelector('header'), p = h && getComputedStyle(h).position;
    return p === 'sticky' || p === 'fixed' ? h.getBoundingClientRect().height : 0;
  }
  function viser(liste, bouger) {
    var i, e = null;
    if (avant) { avant.style.outline = ''; avant.style.outlineOffset = ''; avant = null; }
    for (i = 0; i < liste.length && !e; i++) e = trouver(liste[i]);
    if (!e) return;
    avant = bloc(e);
    avant.style.outline = '3px solid #E0337A'; avant.style.outlineOffset = '-3px';
    if (bouger) {
      var r = avant.getBoundingClientRect(), p = e.getBoundingClientRect();
      /* bloc plus haut que la vue : on montre d'abord l'élément lui-même */
      var haut = (r.height > window.innerHeight - enTete() ? p.top - 40 : r.top) + window.scrollY - enTete() - 6;
      window.scrollTo({ top: Math.max(0, haut), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  /* ce qu'on touche : son texte, puis celui des éléments qui l'entourent (3 au plus) ; les images sous le doigt */
  function adresses(e) {
    var l = [], i, m = e.tagName === 'PICTURE' ? e.querySelectorAll('img, source') : [e];
    for (i = 0; i < m.length; i++) l.push((m[i].getAttribute('src') || '') + ' ' + (m[i].getAttribute('srcset') || '') + ' ' + (m[i].getAttribute('poster') || ''));
    return l;
  }
  function toucher(ev) {
    var c = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement;
    if (!c) return;
    var a = c.closest('a[href]'), textes = [], images = [], e, i, sous, s;
    if (a && (a.getAttribute('href') || '').charAt(0) !== '#' || c.closest('[type=submit]')) ev.preventDefault();
    for (e = c, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) { s = String(e.textContent || '').replace(/\s+/g, ' ').trim(); if (s && s.length <= 600 && textes.indexOf(s) < 0) textes.push(s); }
    sous = document.elementsFromPoint(ev.clientX, ev.clientY);
    for (i = 0; i < sous.length; i++) if (/^(IMG|VIDEO|PICTURE)$/.test(sous[i].tagName)) images = images.concat(adresses(sous[i]));
    parent.postMessage({ mkTouche: { textes: textes, images: images, photo: /^(IMG|VIDEO|PICTURE)$/.test(c.tagName) } }, '*');
  }
  document.addEventListener('click', toucher, true);
  function pret() { document.documentElement.setAttribute('data-mk-pret', ''); aller(); parent.postMessage({ mkPret: true }, '*'); }
  if (document.readyState === 'complete') pret(); else window.addEventListener('load', pret);
  aller();
  window.addEventListener('message', function (ev) { if (ev.source === parent && ev.data && Array.isArray(ev.data.mkViser)) viser(ev.data.mkViser, ev.data.mkBouger); });
  window.addEventListener('scroll', function () {
    clearTimeout(t);
    t = setTimeout(function () { parent.postMessage({ mkDefile: window.scrollY }, '*'); }, 120);
  }, { passive: true });
})();
