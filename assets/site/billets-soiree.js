// Billets d'une soirée choisis sur la page : releases (épuisées, en cours, suivantes), % vendu dès 80 %,
// compteur − / +, total, ajout au panier ou paiement direct. Jamais de quantités restantes affichées.
(() => {
  const c = document.querySelector('.ev-tt');
  if (!c) return;
  let X = {};
  try { X = JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { /* textes par défaut */ }
  const T = (k, d, v) => String(X['evenement.' + k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
  /* date limite d'une release (AAAA-MM-JJ) → « Jan 31 » */
  const jourFin = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const id = c.dataset.ticketId, cur = c.dataset.devise || 'eur', MAX = +c.dataset.max || 10, VU = 80;
  const fmt = a => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur.toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
  const sec = c.closest('section'), out = c.querySelector('output'), mi = c.querySelector('.ev-mi'), pl = c.querySelector('.ev-pl');
  const tot = sec.querySelector('.ev-tot b'), nb = sec.querySelector('.ev-tot small'), co = sec.querySelector('.ev-co'), aj = sec.querySelector('.ev-ajout');
  const lv = c.querySelector('.ev-lv'), lis = [...c.querySelectorAll('.ev-rl li')];
  const barre = document.querySelector('.mk-sb .ev-sbb');
  const boite = sec.querySelector('.ev-tot'), rl = c.querySelector('.ev-rl');
  let prix = +c.dataset.prix, q = 0, complet = false;
  /* intensité du fond du total : 20 % au premier billet, plus forte à chaque billet (90 % à 10) */
  const K = n => (n ? 0.2 + 0.7 * (n - 1) / (MAX - 1) : 0);
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* compteur et boutons : tout de suite */
  function maj() {
    out.textContent = q;
    mi.disabled = !q;
    pl.disabled = complet;
    pl.setAttribute('aria-disabled', String(q >= MAX));
    c.classList.toggle('on', q > 0);
    co.disabled = aj.disabled = !q || complet;
    if (barre) barre.textContent = q ? T('payer', 'Checkout') + ' · ' + fmt(q * prix) : barre.dataset.libelle;
  }
  /* niveau de la release en cours : se vide selon le nombre choisi (jamais selon le stock) */
  const niveau = () => { if (rl) rl.style.setProperty('--lv', 1 - q / MAX); };
  /* total : somme, nombre et couleur de fond */
  function total() {
    tot.textContent = fmt(q * prix);
    nb.textContent = q ? T(q > 1 ? 'billets_n' : 'billet_1', q > 1 ? '{n} tickets' : '1 ticket', { n: q }) : T('vide', 'Add a ticket to start');
    boite.style.setProperty('--k', K(q));
    boite.classList.toggle('on', q > 0);
    boite.classList.toggle('fort', K(q) > 0.5);
  }
  const tout = () => { maj(); niveau(); total(); };

  const rejouer = cl => { const now = c.querySelector('.ev-rl li.now'); if (!now) return; now.classList.remove('give', 'take'); void now.offsetWidth; now.classList.add(cl); };
  const coul = k => `color-mix(in srgb,var(--acf) ${Math.min(100, k * 100)}%,var(--paper))`;
  /* onde dans le total depuis le point de chute : la nouvelle couleur s'étend ; au retour, l'ancienne se retire */
  function onde(x, y, sortie, kAvant, kApres) {
    const r = boite.getBoundingClientRect(), o = document.createElement('i');
    const cx = x - r.left, cy = y - r.top, R = Math.hypot(Math.max(cx, r.width - cx), Math.max(cy, r.height - cy));
    o.className = 'ev-sp';
    Object.assign(o.style, { left: cx - R + 'px', top: cy - R + 'px', width: 2 * R + 'px', height: 2 * R + 'px' });
    boite.append(o);
    const k = sortie ? kAvant : kApres, fin = coul(k), fort = coul(k + 0.3);
    const im = sortie ? [{ transform: 'scale(1)', background: fin }, { transform: 'scale(0)', background: fort }]
      : [{ transform: 'scale(0)', background: fort }, { transform: 'scale(1)', background: fort, offset: 0.7 }, { transform: 'scale(1)', background: fin, boxShadow: '0 0 0 0 transparent' }];
    o.animate(im, { duration: sortie ? 650 : 900, easing: sortie ? 'cubic-bezier(.6,0,.8,.4)' : 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' })
      .onfinish = () => { if (!sortie) total(); o.remove(); };
    if (sortie) total();
  }
  function billet(x, y) { const el = document.createElement('i'); el.className = 'ev-fly'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i></i>'; el.style.left = x + 'px'; el.style.top = y + 'px'; document.body.append(el); return el; }
  const points = () => {
    const now = c.querySelector('.ev-rl li.now') || pl, a = now.getBoundingClientRect(), z = boite.getBoundingClientRect();
    return { xa: a.left + a.width / 2, ya: a.top + a.height / 2, xt: z.left + z.width * 0.28, yt: z.top + z.height * 0.55 };
  };
  /* + : le billet naît dans la release, vole, se pose sur le total ; posé, il lance la couleur puis s'y fond */
  function aller() {
    const { xa, ya, xt, yt } = points(), dx = xt - xa, dy = yt - ya, el = billet(xa, ya);
    rejouer('give'); niveau();
    const pose = `translate(${dx}px,${dy}px) rotate(-22deg)`;
    el.animate([
      { transform: 'scale(.15)', opacity: 0, filter: 'blur(4px)', borderRadius: '50%' },
      { transform: 'scale(1)', opacity: 1, filter: 'blur(0)', borderRadius: '5px', offset: 0.22 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) rotate(-14deg) scale(1.15)`, opacity: 1, filter: 'blur(0)', borderRadius: '5px', offset: 0.6 },
      { transform: pose + ' scale(.85)', opacity: 1, filter: 'blur(0)', borderRadius: '6px' },
    ], { duration: 800, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'forwards' }).onfinish = () => {
      el.animate([{ transform: pose + ' scale(.85)', opacity: 1, filter: 'blur(0)' }, { transform: pose + ' scale(1.25)', opacity: 0.85, filter: 'blur(1px)', offset: 0.35 }, { transform: pose + ' scale(1.6)', opacity: 0, filter: 'blur(8px)' }],
        { duration: 520, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
      onde(xt, yt, false, K(q - 1), K(q));
    };
  }
  /* − : le billet ressort du total, revole et se fond dans la release qui se remplit */
  function retour() {
    const { xa, ya, xt, yt } = points(), dx = xa - xt, dy = ya - yt, el = billet(xt, yt);
    onde(xt, yt, true, K(q + 1), K(q));
    el.animate([
      { transform: 'scale(.15)', opacity: 0, filter: 'blur(6px)', borderRadius: '50%' },
      { transform: 'scale(1)', opacity: 1, filter: 'blur(0)', borderRadius: '5px', offset: 0.25 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 50}px) rotate(12deg) scale(1.1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx}px,${dy}px) rotate(0) scale(.15)`, opacity: 0, filter: 'blur(4px)', borderRadius: '50%' },
    ], { duration: 850, easing: 'cubic-bezier(.4,.1,.3,1)' }).onfinish = () => { el.remove(); rejouer('take'); niveau(); };
  }
  if (barre) {
    barre.dataset.libelle = barre.textContent;
    barre.addEventListener('click', ev => { if (q) { ev.preventDefault(); co.click(); } });
  }

  let bulle = null;
  function dire(m) {
    if (!bulle) { bulle = document.createElement('p'); bulle.className = 'ev-msg'; bulle.setAttribute('role', 'status'); c.appendChild(bulle); }
    bulle.textContent = m;
  }
  const panier = () => (window.MK && window.MK.chargerPanier ? window.MK.chargerPanier() : Promise.resolve(window.MakenaCart));
  pl.addEventListener('click', () => {
    if (complet) return;
    panier().catch(() => {}); /* premier choix : le panier se charge pendant que la personne choisit, l'ajout sera immédiat */
    if (q >= MAX) { dire(T('max', '{max} max per order', { max: MAX })); return; }
    q++; maj();
    if (RM()) { niveau(); total(); } else aller();
  });
  mi.addEventListener('click', () => {
    if (!q) return;
    q--; maj();
    if (RM()) { niveau(); total(); } else retour();
  });

  let enCours = false; /* script du panier en route : un second clic ne compte pas */
  const unique = faire => { if (!q || enCours) return; enCours = true; panier().then(faire).catch(() => window.MK && window.MK.panne && window.MK.panne()).finally(() => { enCours = false; }); };
  aj.addEventListener('click', () => {
    unique(cart => { cart.add({ id, name: c.dataset.nom, price: prix, currency: cur, quantity: q }); q = 0; tout(); });
  });
  co.addEventListener('click', () => {
    unique(cart => cart.buy(id, q, { name: c.dataset.nom, price: prix, currency: cur }));
  });

  /* releases : la dernière épuisée, l'en-cours, les deux suivantes */
  function releases(v) {
    const t = v.tiers || [];
    if (v.soldOut) {
      complet = true; c.classList.add('is-out');
      lis.forEach((li, k) => { li.className = 'done'; li.querySelector('small').textContent = v.fini ? T('r_termine', 'Ended') : T('r_fini', 'Sold out'); li.hidden = k < lis.length - 4; });
      return;
    }
    const i = t.findIndex(x => x.active);
    if (i < 0) return;
    const a = t[i];
    prix = a.amount;
    c.querySelector('.ev-tp').textContent = fmt(prix);
    const j = Math.max(0, lis.findIndex(li => li.dataset.t === a.id));
    const debut = Math.max(0, Math.min(j - 1, lis.length - 4));
    lis.forEach((li, k) => {
      const x = t.find(y => y.id === li.dataset.t);
      if (x) li.querySelector('b').textContent = fmt(x.amount);
      li.hidden = k < debut || k > debut + 3;
      li.className = k === j ? 'now' : (k < j || (x && x.soldOut)) ? 'done' : '';
      li.querySelector('small').textContent = k === j ? (x && x.fin ? T(x.finAuj ? 'r_fin_auj' : 'r_fin', x.finAuj ? 'Ends today' : 'Ends {date}', { date: jourFin(x.fin) }) : T('r_vente', 'On sale')) : k < j ? (x && x.termine ? T('r_termine', 'Ended') : T('r_fini', 'Sold out')) : k === lis.length - 1 ? T('r_der', 'Last') : T('r_suite', 'Next');
    });
    /* % vendu de la release en cours, arrondi, seulement à partir de 80 % */
    const vendu = a.reste != null ? 100 - a.reste : 0; /* part restante arrondie à 5 % par le serveur */
    const suivante = lis[j + 1] ? lis[j + 1].querySelector('span').textContent : '';
    if (vendu >= VU || a.lowInventory) {
      lv.querySelector('u').style.setProperty('--w', Math.min(vendu, 99) + '%');
      lv.querySelector('.ev-lt').innerHTML = '';
      const fort = document.createElement('b');
      fort.textContent = vendu >= VU ? T('vendu', '{pct}% sold', { pct: Math.min(vendu, 99) }) : T('peu', 'A few left at this price');
      lv.querySelector('.ev-lt').append(fort, suivante ? T('ensuite', ' · {name} next', { name: suivante }) : '');
      lv.hidden = false; if (window.mkEntre) window.mkEntre(lv);
    }
  }
  tout();
  (window.MK && window.MK.dispo ? window.MK.dispo() : fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null))).then(j => {
    const v = j && (j.events || []).find(x => x.ticketId === id);
    if (v) { releases(v); tout(); }
  }).catch(() => { /* hors ligne : prix de départ affichés par la page */ });
  /* barre « % vendu » qui se remplit à l'arrivée */
  if ('IntersectionObserver' in window) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); sec.classList.add('go'); } }, { threshold: 0.2 }).observe(c);
  else sec.classList.add('go');
})();
