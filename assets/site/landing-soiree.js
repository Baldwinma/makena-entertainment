// Landing d'une soirée : quantité dans la release ouverte (et la même dans la bande du bas), Checkout direct vers
// le paiement avec seulement ce que la personne a choisi ici (cette soirée + les soirées cochées dans « Make it a week »),
// releases à jour en direct (jamais de quantités restantes), partage du lien.
(() => {
  const c = document.querySelector('.ld-tt[data-ticket-id]');
  let X = {};
  try { X = JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { /* textes par défaut */ }
  const T = (k, d, v) => String(X['evenement.' + k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
  /* date limite d'une release (AAAA-MM-JJ) → « Jan 31 » */
  const jourFin = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const panier = () => (window.MK && window.MK.chargerPanier ? window.MK.chargerPanier() : Promise.resolve(window.MakenaCart));

  /* partage : feuille du téléphone, sinon lien copié */
  const sh = document.querySelector('.ld-share');
  const motPartage = sh && sh.lastChild.textContent; let retourMot = 0;
  if (sh) sh.addEventListener('click', () => {
    const url = location.href.split('#')[0];
    if (navigator.share) { navigator.share({ title: document.title, url }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => {
      const t = sh.lastChild; t.textContent = sh.dataset.copie || T('ld_copie', 'Link copied');
      clearTimeout(retourMot); retourMot = setTimeout(() => { t.textContent = motPartage; }, 2200);
    }).catch(() => {});
  });

  if (!c) return;
  const id = c.dataset.ticketId, cur = c.dataset.devise || 'eur', MAX = +c.dataset.max || 10;
  const fmt = a => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur.toUpperCase(), maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
  const sb = document.querySelector('.mk-sb.ld-sb');
  const steps = [...document.querySelectorAll('#tickets .ev-stp, .mk-sb.ld-sb .ev-stp')];
  const gos = [...document.querySelectorAll('#tickets .ev-co, .mk-sb.ld-sb .ld-go')];
  const lis = [...c.querySelectorAll('.ev-rl li')], buy = c.querySelector('.ld-buy');
  let prix = +c.dataset.prix, q = 0, complet = false;
  /* soirées de la semaine choisies sur cette page (identifiant → ligne) */
  const choix = new Map(), quand = new Map(), DELAI_OFFRE = 3000;
  const total = () => q * prix + [...choix.values()].reduce((t, l) => t + l.price * l.quantity, 0);

  function maj() {
    const n = total();
    steps.forEach(s => { s.querySelector('output').textContent = q; s.querySelector('.ev-mi').disabled = !q; s.querySelector('.ev-pl').disabled = complet || q >= MAX; });
    gos.forEach(b => { b.disabled = !n; b.textContent = n ? T('ld_payer', 'Checkout · {total}', { total: fmt(n) }) : T('payer', 'Checkout'); });
    c.classList.toggle('on', q > 0);
    if (sb) { const v = sb.querySelector('.ld-sbv'); if (v) v.textContent = n ? fmt(n) : T('ld_des', 'From') + ' ' + fmt(prix); lignes(); }
  }
  /* bande du bas : le détail de ce qui est choisi, une ligne par soirée (date, nom × quantité, prix, − + ✕),
     comme la barre de la destination ; le − + de la bande laisse alors la place aux lignes */
  const ul = sb && sb.querySelector('.ld-sbl');
  function lignes() {
    if (!ul) return;
    const ls = [...(q ? [{ ticketId: id, name: c.dataset.nom, price: prix, quantity: q, quand: c.dataset.quand, max: complet ? q : MAX }] : []),
      ...[...choix.values()].map(l => ({ ...l, quand: quand.get(l.ticketId), max: 10 }))];
    ul.textContent = '';
    ls.forEach(l => {
      const li = document.createElement('li'), dt = document.createElement('span'), nm = document.createElement('span'), x = document.createElement('span'), pr = document.createElement('b'), ed = document.createElement('span');
      dt.className = 'ld-sbd'; dt.textContent = l.quand || '';
      nm.className = 'ld-sbn2'; nm.textContent = l.name; x.className = 'ld-sbq'; x.textContent = '× ' + l.quantity;
      pr.textContent = fmt(l.price * l.quantity); ed.className = 'ld-sbe';
      const bt = (cls, txt, cle, def, off) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.dataset.id = l.ticketId; b.textContent = txt; b.setAttribute('aria-label', T(cle, def, { name: l.name })); b.disabled = !!off; ed.append(b); };
      bt('ld-qm', '−', 'ld_ligne_moins', 'One less for {name}', l.quantity <= 1);
      bt('ld-qp', '+', 'ld_ligne_plus', 'One more for {name}', l.quantity >= l.max);
      bt('ld-qx', '✕', 'ld_ligne_retirer', 'Remove {name}');
      li.append(dt, nm, x, pr, ed); ul.append(li);
    });
    ul.hidden = !ls.length; sb.classList.toggle('has-l', ls.length > 0);
    offre(ls);
    const billets = ls.reduce((t, l) => t + l.quantity, 0);
    sb.querySelector('.ld-sbc').textContent = ls.length ? (billets > 1 ? T('billets_n', '{n} tickets', { n: billets }) : T('billet_1', '1 ticket'))
      + ' · ' + (ls.length > 1 ? T('ld_soirees_n', '{n} parties', { n: ls.length }) : T('ld_soiree_1', '1 party')) : '';
  }
  /* proposition de pass (mêmes règles que la barre de la destination) : 2 soirées → le plus petit pass au-delà,
     4 et plus → le plus grand ; une soirée à plusieurs → le plus petit pass au choix qui couvre les places.
     Seulement quand le pass fait monter le total et revient moins cher par place ; elle arrive 3 s après le dernier changement.
     « Switch » ouvre la destination, qui reprend le pass avec ces soirées (même geste que depuis le panier). */
  const of = sb && sb.querySelector('.ld-of'), vif = new Map();
  let passes = null, minute = 0, cible = null;
  const chargerPasses = () => passes || (passes = fetch('/.netlify/functions/offres').then(r => (r.ok ? r.json() : null))
    .then(o => (o && Array.isArray(o.passes) ? o.passes : [])).catch(() => []));
  /* un pass déjà au panier : la reprise remplacerait ses soirées */
  const passAuPanier = ps => { try { return (JSON.parse(localStorage.getItem('makena_cart')) || []).some(l => l && ps.some(o => o.id === l.ticketId)); } catch (e) { return false; } };
  function offre(ls) {
    clearTimeout(minute);
    if (!of) return;
    const cacher = () => { cible = null; if (!of.hidden) (window.mkMontrer ? window.mkMontrer(of, false) : (of.hidden = true)); };
    if (!ls.length) { cacher(); return; }
    chargerPasses().then(ps => {
      const k = ls.length, places = ls.reduce((t, l) => t + l.quantity, 0), gens = Math.max(...ls.map(l => l.quantity));
      const tot = ls.reduce((t, l) => t + l.price * l.quantity, 0), unite = tot / places;
      const prixDe = o => vif.get(o.id) || o.prix;
      if (passAuPanier(ps)) { cacher(); return; }
      const ok = ps.filter(o => o.devise === cur && o.nombre > (o.choix ? places : k) && ls.every(l => o.soirees.includes(l.ticketId))).sort((a, b) => a.nombre - b.nombre);
      const c2 = k >= 2 ? (k >= 4 ? ok[ok.length - 1] : ok[0]) : places >= 2 ? ok.find(o => o.choix) : null;
      if (!c2) { cacher(); return; }
      const fois = c2.choix ? 1 : gens, prixP = prixDe(c2), cout = prixP * fois;
      if (cout <= tot || prixP / c2.nombre >= unite) { cacher(); return; }
      const max = Math.max(...ps.filter(o => o.groupe === c2.groupe).map(o => o.nombre)), reste = c2.nombre - (c2.choix ? places : k), plus = fmt(cout - tot);
      const tete = c2.nombre === max && k >= 4 ? T('ld_offre_tout', 'All {n} parties for {diff} more.', { n: c2.nombre, diff: plus })
        : reste === 1 ? T('ld_offre_1', 'One more party for {diff}.', { diff: plus }) : T('ld_offre_n', '{n} more parties for {diff}.', { n: reste, diff: plus });
      const avant = Math.round(unite * c2.nombre / 100) * 100, v = { name: c2.nom, n: c2.nombre, price: fmt(prixP), was: fmt(avant) };
      const p = of.querySelector('p'), b = document.createElement('b'); b.textContent = tete; p.textContent = '';
      const sp = document.createElement('span'); sp.textContent = avant > prixP ? T('ld_offre_detail', '{name}: {n} parties, {price} instead of {was}', v) : T('ld_offre_detail_court', '{name}: {n} parties, {price}', v);
      p.append(b, ' ', sp);
      of.querySelector('button').textContent = T('ld_offre_switch', 'Switch to pass');
      cible = { ps, o: c2, detail: { pass: c2.id, events: ls.flatMap(l => Array(l.quantity).fill(l.ticketId)), retirer: [], fois } };
      if (of.hidden) minute = setTimeout(() => (window.mkMontrer ? window.mkMontrer(of, true) : (of.hidden = false)), DELAI_OFFRE);
    });
  }
  if (of) of.querySelector('button').addEventListener('click', () => {
    if (!cible) return;
    if (passAuPanier(cible.ps)) { maj(); panier().then(k => k.open()).catch(() => {}); return; } /* pass ajouté dans un autre onglet : on le montre */
    try { sessionStorage.setItem('mk_switch', JSON.stringify(cible.detail)); } catch (e) { /* stockage refusé : la page des pass s'ouvre sans la reprise */ }
    location.href = cible.o.href;
  });
  if (ul) ul.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    const k = b.dataset.id, cls = b.className;
    if (k === id) { if (cls === 'ld-qp' && !complet && q < MAX) q++; else if (cls === 'ld-qm' && q > 1) q--; else if (cls === 'ld-qx') q = 0; }
    else if (choix.has(k)) {
      const l = choix.get(k);
      if (cls === 'ld-qp' && l.quantity < 10) l.quantity++; else if (cls === 'ld-qm' && l.quantity > 1) l.quantity--;
      else if (cls === 'ld-qx') { choix.delete(k); const li = document.querySelector(`#semaine li[data-ticket-id="${CSS.escape(k)}"]`); if (li) etat(li, false); }
    }
    maj();
    /* la liste est redessinée : le focus revient sur le même bouton, sinon sur Checkout */
    const m = ul.querySelector(`.${cls}[data-id="${CSS.escape(k)}"]:not(:disabled)`) || sb.querySelector('.ld-go');
    if (m) m.focus();
  });
  steps.forEach(s => {
    s.querySelector('.ev-pl').addEventListener('click', () => { if (complet || q >= MAX) return; panier().catch(() => {}); q++; maj(); });
    s.querySelector('.ev-mi').addEventListener('click', () => { if (q) { q--; maj(); } });
  });
  let enCours = false; /* script du panier en route : un second clic n'ouvre pas un second paiement */
  gos.forEach(b => b.addEventListener('click', () => {
    const l = [...(q ? [{ ticketId: id, name: c.dataset.nom, price: prix, currency: cur, quantity: q }] : []), ...choix.values()];
    if (!l.length || enCours) return;
    enCours = true;
    panier().then(cart => cart && cart.payer && cart.payer(l)).catch(() => window.MK && window.MK.panne && window.MK.panne()).finally(() => { enCours = false; });
  }));

  /* Make it a week : un clic choisit la soirée (payée avec celle-ci), un second la retire ; le panier n'est pas touché */
  function etat(li, pris) {
    const b = li.querySelector('.ld-add');
    b.setAttribute('aria-pressed', String(pris)); b.classList.toggle('on', pris);
    b.textContent = pris ? b.dataset.ajoute || T('ld_ajoute', 'Added') : b.dataset.lib;
  }
  document.querySelectorAll('#semaine li[data-ticket-id]').forEach(li => {
    const b = li.querySelector('.ld-add');
    b.dataset.lib = b.textContent; b.setAttribute('aria-pressed', 'false');
    quand.set(li.dataset.ticketId, li.dataset.quand);
    b.addEventListener('click', () => {
      const k = li.dataset.ticketId, pris = !choix.has(k);
      if (pris) choix.set(k, { ticketId: k, name: li.dataset.nom, price: +li.dataset.prix, currency: li.dataset.devise || cur, quantity: 1 });
      else choix.delete(k);
      etat(li, pris);
      maj();
    });
  });

  /* releases en direct : prix, release ouverte (la quantité la suit), épuisées */
  function releases(v) {
    const t = v.tiers || [];
    const etiq = (li, k) => { li.querySelector('.ld-et').textContent = k; };
    if (v.soldOut) {
      complet = true; q = 0; c.classList.add('is-out');
      lis.forEach(li => { li.className = 'done'; etiq(li, v.fini ? T('r_termine', 'Ended') : T('r_fini', 'Sold out')); });
      if (buy) buy.hidden = true;
      return;
    }
    const i = t.findIndex(x => x.active);
    if (i < 0) return;
    prix = t[i].amount;
    document.querySelectorAll('.ld .ev-tp, .ld-sb .ev-tp').forEach(x => { x.textContent = fmt(prix); });
    const j = Math.max(0, lis.findIndex(li => li.dataset.t === t[i].id));
    lis.forEach((li, k) => {
      const x = t.find(y => y.id === li.dataset.t);
      if (x) li.querySelector('.ld-p').textContent = fmt(x.amount);
      li.className = k === j ? 'now' : (k < j || (x && x.soldOut)) ? 'done' : '';
      etiq(li, k === j ? (x && x.fin ? T(x.finAuj ? 'r_fin_auj' : 'r_fin', x.finAuj ? 'Ends today' : 'Ends {date}', { date: jourFin(x.fin) }) : T('ld_ouvert', 'Now')) : k < j ? (x && x.termine ? T('r_termine', 'Ended') : T('r_fini', 'Sold out')) : k === lis.length - 1 ? T('r_der', 'Last') : T('r_suite', 'Next'));
    });
    if (buy && lis[j] && buy.parentElement !== lis[j]) lis[j].append(buy);
    const n = sb && sb.querySelector('.ld-sbn'); if (n && lis[j]) n.querySelector('.ld-sbr').firstChild.textContent = lis[j].querySelector('.ld-l b').textContent + ' · ';
  }
  maj();
  (window.MK && window.MK.dispo ? window.MK.dispo() : fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null))).then(j => {
    const v = j && (j.events || []).find(x => x.ticketId === id);
    if (v) { releases(v); maj(); }
    /* prix des pass à la release en cours, pour l'offre */
    (j && j.events || []).forEach(x => { const t = (x.tiers || []).find(y => y.active); if (t) vif.set(x.ticketId, t.amount); });
    /* soirée de la semaine complète : plus proposée */
    document.querySelectorAll('#semaine li[data-ticket-id]').forEach(li => { const w = j && (j.events || []).find(x => x.ticketId === li.dataset.ticketId); if (w && (w.soldOut || w.ferme)) { choix.delete(li.dataset.ticketId); li.remove(); return; }
      /* release en cours : son prix, pas celui de départ */
      const r = w && w.activeTier; if (!r || !Number.isFinite(r.amount) || r.amount === +li.dataset.prix) return;
      li.dataset.prix = r.amount; const b = li.querySelector('.ld-add'), l = choix.get(li.dataset.ticketId); if (l) l.price = r.amount;
      b.dataset.lib = T('ld_ajout', 'Add · {price}', { price: fmt(r.amount) }); if (!l) b.textContent = b.dataset.lib; });
    maj();
  }).catch(() => { /* hors ligne : prix de départ affichés par la page */ });
})();
