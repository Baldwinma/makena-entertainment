/* Packages d'une page destination : prix de la release en cours, sélecteur de soirées (quantités dans la limite du pass), panier. */
(() => {
  const d = document, sec = d.getElementById('passes');
  if (!sec) return;
  let X = {}; try { X = JSON.parse(d.getElementById('mk-textes').textContent); } catch (e) { /* textes d'origine */ }
  const T = (k, def, v) => String(X['passes.' + k] || def).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
  const fmt = (a, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: (c || 'eur').toUpperCase(), maximumFractionDigits: 0 }).format(a / 100);
  /* date limite de la release en cours, écrite en entier : « January 31 » */
  const jourFin = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const cartes = [...sec.querySelectorAll('.pk-c')];
  const sh = d.getElementById('pk-sheet');
  const fermer = () => (window.MK && window.MK.fermer ? window.MK.fermer(sh) : sh.close());
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const g = sec.querySelector('.pk-g'), top = sec.querySelector('.pk-top');
  if (g && top && g.scrollWidth > g.clientWidth) g.scrollLeft = top.offsetLeft - (g.clientWidth - top.offsetWidth) / 2;
  const SEL = {}; /* soirées choisies par pass (identifiants, répétés pour plusieurs billets) */
  const PRIX = {}; /* prix de la release en cours par pass */
  let dispo = {};

  const opts = () => (sh ? [...sh.querySelectorAll('.pk-o')] : []);
  const prixSeul = id => { const v = dispo[id]; if (v && v.activeTier) return v.activeTier.amount; const o = sh && sh.querySelector(`.pk-o[data-e="${id}"]`); return o ? +o.dataset.prix : 0; };
  const nomDe = id => { const o = sh && sh.querySelector(`.pk-o[data-e="${id}"]`); return o ? o.dataset.nom : id; };
  /* soirée passée ou complète : le paiement la refuserait, elle ne se choisit plus */
  const epuisee = id => !!(dispo[id] && dispo[id].soldOut);
  const resume = s => { const n = {}; s.forEach(id => { n[id] = (n[id] || 0) + 1; }); return Object.keys(n).map(id => nomDe(id) + (n[id] > 1 ? ' ×' + n[id] : '')).join(' · '); };

  /* prix : release en cours, échelle des releases, urgence, comparaison aux billets seuls */
  function prix(c) {
    const id = c.dataset.pass, v = dispo[id], cur = c.dataset.devise, n = +c.dataset.nombre;
    const ids = c.dataset.soirees.split(' ').filter(Boolean);
    const rel = c.querySelector('.pk-rel'), add = c.querySelector('.pk-add, .pk-ch');
    if (v && v.soldOut) { rel.textContent = v.fini ? T('termine', 'Ended') : T('complet', 'Sold out'); c.classList.add('is-out'); if (add) add.disabled = true; c.querySelectorAll('.pk-bk').forEach(x => { x.disabled = true; }); return; }
    const a = v && v.activeTier ? v.activeTier : null;
    const p = a ? a.amount : +c.dataset.prix;
    PRIX[id] = p; c.dataset.prixVif = p; /* lu par le bandeau pass de la barre de paiement */
    /* urgence sous les releases : « a few left » à la fin ; sinon la date limite de la release (Admin › Billetterie) ; part restante arrondie (≤ 80 %) seulement si la case est cochée dans l'Admin ; jamais de quantités */
    const part = a && a.reste != null ? a.reste : 100; /* arrondie à 5 % par le serveur */
    rel.textContent = a && a.lowInventory ? T('peu', 'A few tickets left at this price') : a && a.fin ? T(a.finAuj ? 'fin_auj' : 'fin', a.finAuj ? '{release} ends today' : '{release} ends {date}', { release: a.name, date: jourFin(a.fin) }) : 'reste' in sec.dataset && part <= 80 ? T('pct', '{pct}% left at this price', { pct: Math.max(5, Math.round(part / 5) * 5) }) : '';
    c.querySelector('.pk-px b').textContent = fmt(p, cur);
    /* prix par entrée (sans frais), arrondi à l'unité comme le serveur */
    const pe = c.querySelector('.pk-pe'), ne = n || ids.length;
    if (pe && ne) pe.textContent = T('par_entree', '{price} per party', { price: fmt(Math.round(p / ne / 100) * 100, cur) });
    /* échelle : toutes les releases passées, l'en-cours, les deux suivantes, puis « More to come » s'il en reste plus */
    const t = v && v.tiers ? v.tiers : [], i = t.findIndex(x => x.active);
    const lis = [...c.querySelectorAll('.pk-ph li[data-t]')], ph = c.querySelector('.pk-ph'), mtc = c.querySelector('.pk-mtc');
    const j = Math.max(0, lis.findIndex(li => t[i] && li.dataset.t === t[i].id));
    lis.forEach((li, m) => {
      li.hidden = m > j + 2;
      const k = t.findIndex(x => x.id === li.dataset.t), x = t[k];
      /* sans release active connue, on garde le marquage du serveur (la première release, celle du prix affiché) */
      if (i >= 0) li.className = m === j ? 'now' : (m < j || (x && x.soldOut)) ? 'done' : '';
      if (x) li.querySelector('b').textContent = fmt(x.amount, x.currency || cur);
      li.dataset.so = x && x.termine ? T('termine', 'Ended') : T('complet', 'Sold out');
    });
    if (mtc) mtc.hidden = lis.length - 1 - j <= 2;
    /* la release en cours visible, la précédente juste avant elle */
    const now = lis[j];
    if (ph && now && j > 0) ph.scrollLeft = Math.max(0, lis[j - 1].offsetLeft - ph.offsetLeft);
    /* comparaison aux mêmes soirées en billets seuls, sur la ligne du prix */
    const seuls = ids.map(prixSeul).filter(x => x > 0);
    const valeur = n ? Math.round(seuls.reduce((s, x) => s + x, 0) / Math.max(seuls.length, 1)) * n : seuls.reduce((s, x) => s + x, 0);
    const cmp = c.querySelector('.pk-cmp');
    if (cmp) { const etait = cmp.hidden; cmp.hidden = valeur - p < 100; cmp.querySelector('s').textContent = fmt(valeur, cur); if (etait && !cmp.hidden && window.mkEntre) window.mkEntre(cmp); }
  }

  function carteChoix(c) {
    const s = SEL[c.dataset.pass] || [], n = +c.dataset.nombre;
    if (!n) return;
    c.querySelector('.pk-k').textContent = s.length;
    c.querySelectorAll('.pk-sl i').forEach((i, k) => { i.className = s[k] ? 'on ' + ((sh.querySelector(`.pk-o[data-e="${s[k]}"]`) || {}).dataset || {}).type : ''; });
    c.querySelector('.pk-sn').textContent = s.length ? resume(s) : T('aucun', 'No party picked yet');
    /* tout est choisi : liste numérotée des soirées, « Ready », « Book your spot » en premier, changer ses choix juste dessous */
    const plein = s.length >= n, bk = c.querySelector('.pk-bk'), ch = c.querySelector('.pk-ch'), pl = c.querySelector('.pk-pl');
    const change = c.classList.contains('pk-plein') !== plein;
    c.classList.toggle('pk-plein', plein);
    [c.querySelector('.pk-sl'), c.querySelector('.pk-sn'), c.querySelector('.pk-ctr')].forEach(x => { if (x) x.hidden = plein; });
    c.querySelector('.pk-pret').hidden = !plein; pl.hidden = !plein; bk.hidden = !plein;
    c.querySelector('.pk-cl').textContent = plein ? T('vos_n', 'Your {n} parties', { n }) : T('vos', 'Your parties');
    pl.replaceChildren(...(plein ? s.map(id => { const li = d.createElement('li'), o = sh.querySelector(`.pk-o[data-e="${id}"]`), pt = d.createElement('i');
      pt.className = 'pk-pt ' + ((o && o.dataset.type) || ''); pt.setAttribute('aria-hidden', 'true'); li.append(pt, nomDe(id)); return li; }) : []));
    /* l'état change (tout choisi ↔ choix en cours) : le nouveau contenu arrive en cascade, pas d'un coup */
    if (change && window.mkEntre) window.mkEntre(...(plein ? [c.querySelector('.pk-pret'), pl, bk] : [c.querySelector('.pk-sl'), c.querySelector('.pk-sn'), c.querySelector('.pk-ctr')]));
    bk.textContent = T('reserver', 'Book your spot') + ' · ' + fmt(PRIX[c.dataset.pass] || +c.dataset.prix, c.dataset.devise);
    ch.classList.toggle('pk-ton', plein);
    ch.innerHTML = plein ? SWAP : ''; ch.append(s.length ? T('changer', 'Change my picks') : T('choisir', 'Choose your {n} parties', { n }));
  }

  const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>';
  /* feuille de choix */
  let C = null;
  function sync(msg) {
    const id = C.dataset.pass, n = +C.dataset.nombre, s = SEL[id], plein = s.length >= n;
    opts().forEach(o => {
      if (o.hidden) return;
      const k = s.filter(x => x === o.dataset.e).length;
      o.classList.toggle('on', k > 0);
      if (k) o.dataset.q = Math.min(k, 4); else delete o.dataset.q;
      o.querySelector('output').textContent = k;
      o.querySelector('.pk-mi').disabled = !k;
      const pl = o.querySelector('.pk-pl'), v = dispo[o.dataset.e], hors = epuisee(o.dataset.e);
      pl.setAttribute('aria-disabled', String(plein)); pl.disabled = hors; o.classList.toggle('is-out', hors);
      let et = o.querySelector('.pk-fin');
      if (hors && !et) { et = d.createElement('em'); et.className = 'pk-fin'; o.querySelector('.pk-ot').append(et); }
      if (et) et.textContent = hors ? (v.fini ? T('termine', 'Ended') : T('complet', 'Sold out')) : '';
    });
    sh.querySelector('.pk-n').textContent = s.length + ' / ' + n;
    sh.querySelectorAll('.pk-prog i').forEach((b, i) => b.classList.toggle('on', i < s.length));
    const st = sh.querySelector('.pk-st'); st.classList.toggle('wn', Boolean(msg));
    const sv = s.reduce((t, x) => t + prixSeul(x), 0) - (PRIX[id] || +C.dataset.prix);
    st.textContent = msg || (s.length < n ? T('reste', '{n} left to place', { n: n - s.length }) : sv >= 100 ? T('epargne', 'Save {price} vs single tickets', { price: fmt(sv, C.dataset.devise) }) : T('pret', 'All set'));
    const ok = sh.querySelector('.pk-ok'); ok.disabled = !plein;
    ok.textContent = T('valider', 'Add to cart') + ' · ' + fmt(PRIX[id] || +C.dataset.prix, C.dataset.devise);
  }
  /* « + » : autant de billets que de places pour cette soirée volent du bouton jusqu'au nom, qui rebondit à l'arrivée */
  function voler(b, o, k) {
    if (RM() || !b.animate) return;
    const nom = o.querySelector('.pk-ot b'), a = b.getBoundingClientRect(), z = nom.getBoundingClientRect();
    const dx = z.left + 12 - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2), nb = Math.min(k, 4);
    for (let i = 0; i < nb; i++) {
      const v = d.createElement('i'); v.className = 'pk-vol'; v.setAttribute('aria-hidden', 'true');
      v.style.left = (a.left + a.width / 2) + 'px'; v.style.top = (a.top + a.height / 2) + 'px';
      sh.append(v);
      const an = v.animate([
        { transform: 'translate(-50%,-50%) rotate(0) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.5}px),calc(-50% + ${dy * 0.5 - 36 - i * 6}px)) rotate(-14deg) scale(1.15)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) rotate(-24deg) scale(.5)`, opacity: 0 },
      ], { duration: 560, delay: i * 80, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' });
      an.onfinish = () => v.remove(); an.oncancel = () => v.remove();
    }
    nom.animate([{ transform: 'none' }, { transform: 'scale(1.07)' }, { transform: 'none' }], { duration: 300, delay: 480 + (nb - 1) * 80, easing: 'ease-out' });
  }
  function ouvrir(c) {
    C = c; const id = c.dataset.pass, n = +c.dataset.nombre, ok = new Set(c.dataset.soirees.split(' '));
    SEL[id] = SEL[id] || [];
    ['pk-bleu', 'pk-orange'].forEach(k => sh.classList.toggle(k, c.classList.contains(k))); /* la feuille prend la couleur du pass */
    opts().forEach(o => { o.hidden = !ok.has(o.dataset.e); });
    sh.querySelectorAll('.pk-j').forEach(j => { j.hidden = !j.querySelector('.pk-o:not([hidden])'); });
    sh.querySelector('.pk-k2').textContent = c.dataset.titre + ' · ' + fmt(PRIX[id] || +c.dataset.prix, c.dataset.devise);
    sh.querySelector('#pk-t').textContent = T('feuille', 'Choose {n} parties', { n });
    sh.querySelector('.pk-prog').innerHTML = '<i></i>'.repeat(n);
    sync();
    sh.showModal();
  }
  if (sh) {
    sh.addEventListener('click', ev => {
      if (ev.target === sh) { fermer(); return; } /* toucher le voile ferme */
      if (ev.target.closest('.pk-x')) { fermer(); return; }
      const b = ev.target.closest('.pk-mi, .pk-pl'); if (!b || !C) return;
      const id = b.closest('.pk-o').dataset.e, s = SEL[C.dataset.pass], n = +C.dataset.nombre;
      if (b.classList.contains('pk-mi')) { const k = s.lastIndexOf(id); if (k >= 0) s.splice(k, 1); }
      else if (s.length >= n) { sync(T('plein', 'All {n} placed. Remove one to swap it.', { n })); return; }
      else { s.push(id); voler(b, b.closest('.pk-o'), s.filter(x => x === id).length); }
      const ordre = opts().map(o => o.dataset.e); s.sort((x, y) => ordre.indexOf(x) - ordre.indexOf(y));
      sync(); carteChoix(C);
    });
    sh.addEventListener('close', () => { ECH = null; if (C) { carteChoix(C); const b = C.querySelector('.pk-ch'); if (b) b.focus(); } });
    sh.querySelector('.pk-ok').addEventListener('click', () => {
      const c = C, s = SEL[c.dataset.pass].slice();
      ajouter(c, s).then(fait => { if (!fait) return; if (ECH && ECH.pass === c.dataset.pass) retirer(ECH.retirer); fermer(); });
    });
  }

  /* « Switch » depuis la barre du programme : le pass remplace les billets seuls du panier.
     Pass au choix : ses places sont déjà remplies avec les soirées du panier, la feuille s'ouvre pour compléter,
     les billets seuls ne partent qu'à la validation. Pass à soirées fixes : ajouté tout de suite (une fois par personne). */
  let ECH = null;
  const retirer = ids => { const mk = window.MK && window.MK.chargerPanier; if (mk) mk().then(cart => { if (cart.remove) ids.forEach(id => cart.remove(id)); }, () => {}); };
  d.addEventListener('mk:pass-switch', ev => {
    const x = ev.detail || {}, c = cartes.find(k => k.dataset.pass === x.pass);
    if (!c || c.classList.contains('is-out')) return;
    const n = +c.dataset.nombre;
    if (n) {
      if (!sh) return;
      ev.preventDefault();
      const ok = new Set(c.dataset.soirees.split(' '));
      SEL[x.pass] = (x.events || []).filter(e => ok.has(e) && !epuisee(e)).slice(0, n);
      carteChoix(c); ouvrir(c); ECH = { pass: x.pass, retirer: x.retirer || [] };
      return;
    }
    ev.preventDefault();
    let suite = Promise.resolve(true);
    for (let i = 0; i < Math.min(10, Math.max(1, x.fois || 1)); i++) suite = suite.then(fait => fait && ajouter(c, null));
    suite.then(fait => { if (fait) retirer(x.retirer || []); });
  });
  /* Switch lancé depuis le panier d'une autre page : repris ici, une seule fois */
  try {
    const rep = JSON.parse(sessionStorage.getItem('mk_switch') || 'null');
    if (rep && rep.pass) { sessionStorage.removeItem('mk_switch'); setTimeout(() => d.dispatchEvent(new CustomEvent('mk:pass-switch', { detail: rep, cancelable: true })), 0); }
  } catch (e) { /* stockage indisponible : rien à reprendre */ }

  let enAjout = false; /* script du panier en route : un second clic n'ajoute pas un second pass */
  function ajouter(c, events) {
    if (enAjout) return Promise.resolve(false);
    const p = { id: c.dataset.pass, name: c.dataset.nom, price: PRIX[c.dataset.pass] || +c.dataset.prix, currency: c.dataset.devise, erreurDevise: T('devise', 'Please checkout tickets in one currency at a time.') };
    if (events) { p.events = events; p.detail = resume(events); }
    const mk = window.MK && window.MK.chargerPanier;
    if (!mk) return Promise.resolve(false);
    enAjout = true;
    return mk().then(cart => cart.addPass ? cart.addPass(p) : false).catch(() => false).finally(() => { enAjout = false; });
  }

  /* un seul bouton animé : téléphone, celui de la carte au centre ; PC, celui de la carte survolée ou au clavier, sinon le favori.
     Carte hors de l'écran : aucun. */
  if (g && 'IntersectionObserver' in window) {
    const vus = new Set(); let main = null, prevu = 0;
    const auCentre = () => { const m = g.scrollLeft + g.clientWidth / 2; return cartes.reduce((a, c) => { const x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - m); return !a || x < a.x ? { c, x } : a; }, null).c; };
    const maj = () => { prevu = 0; const c = g.scrollWidth > g.clientWidth + 1 ? auCentre() : main || top || cartes[0]; cartes.forEach(x => x.classList.toggle('pk-vue', x === c && vus.has(x))); };
    const plusTard = () => { if (!prevu) prevu = requestAnimationFrame(maj); };
    const io = new IntersectionObserver(l => { l.forEach(x => vus[x.isIntersecting ? 'add' : 'delete'](x.target.closest('.pk-c'))); plusTard(); }, { threshold: .5 });
    cartes.forEach(c => { const st = c.querySelector('.pk-stub'); if (st) io.observe(st); });
    g.addEventListener('scroll', plusTard, { passive: true });
    ['pointerover', 'focusin'].forEach(t => g.addEventListener(t, ev => { const c = ev.target.closest('.pk-c'); if (c) { main = c; plusTard(); } }));
    ['pointerleave', 'focusout'].forEach(t => g.addEventListener(t, () => { main = null; plusTard(); }));
  }

  /* encoches du talon : à la hauteur de la ligne pointillée, recalculées quand la carte change de taille */
  const encoche = c => { const st = c.querySelector('.pk-stub'); if (st) c.style.setProperty('--cut', st.offsetTop + 'px'); };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(l => l.forEach(x => encoche(x.target))) : null;
  cartes.forEach(c => { encoche(c); if (ro) ro.observe(c); });
  cartes.forEach(c => {
    const ch = c.querySelector('.pk-ch'), add = c.querySelector('.pk-add');
    if (ch) ch.addEventListener('click', () => { if (sh) ouvrir(c); });
    const bk = c.querySelector('.pk-bk'); /* le pass et ses soirées partent au panier, qui s'ouvre */
    if (bk) bk.addEventListener('click', () => { ajouter(c, (SEL[c.dataset.pass] || []).slice()); });
    if (add) add.addEventListener('click', () => { ajouter(c, null); });
    prix(c);
  });
  /* panier déjà rempli : le choix enregistré réapparaît sur la carte */
  try { (JSON.parse(localStorage.getItem('makena_cart')) || []).forEach(l => { const c = cartes.find(x => x.dataset.pass === l.ticketId); if (c && Array.isArray(l.events)) { SEL[l.ticketId] = l.events.filter(x => opts().some(o => o.dataset.e === x)); carteChoix(c); } }); } catch (e) { /* panier illisible : rien à reprendre */ }

  (window.MK && window.MK.dispo ? window.MK.dispo() : fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null))).then(j => {
    if (!j) return;
    (j.events || []).forEach(v => { dispo[v.ticketId] = v; });
    Object.keys(SEL).forEach(k => { SEL[k] = (SEL[k] || []).filter(x => !epuisee(x)); }); /* choix gardé d'avant */
    if (C && sh && sh.open) sync();
    cartes.forEach(c => { prix(c); carteChoix(c); });
  }).catch(() => { /* hors ligne : prix de départ affichés par la page */ });
})();
