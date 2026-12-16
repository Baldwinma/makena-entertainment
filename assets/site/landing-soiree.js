// Landing d'une soirée : quantité dans la release ouverte (et la même dans la bande du bas), Checkout direct vers
// le paiement avec seulement ce que la personne a choisi ici (cette soirée + les soirées cochées dans « Make it a week »),
// releases à jour en direct (jamais de quantités restantes), partage du lien.
(() => {
  const c = document.querySelector('.ld-tt[data-ticket-id]');
  let X = {};
  try { X = JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { /* textes par défaut */ }
  const T = (k, d, v) => String(X['evenement.' + k] || d).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
  const panier = () => (window.MK && window.MK.chargerPanier ? window.MK.chargerPanier() : Promise.resolve(window.MakenaCart));

  /* partage : feuille du téléphone, sinon lien copié */
  const sh = document.querySelector('.ld-share');
  if (sh) sh.addEventListener('click', () => {
    const url = location.href.split('#')[0];
    if (navigator.share) { navigator.share({ title: document.title, url }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => {
      const t = sh.lastChild; const avant = t.textContent; t.textContent = sh.dataset.copie || T('ld_copie', 'Link copied');
      setTimeout(() => { t.textContent = avant; }, 2200);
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
  const choix = new Map();
  const total = () => q * prix + [...choix.values()].reduce((t, l) => t + l.price * l.quantity, 0);

  function maj() {
    const n = total();
    steps.forEach(s => { s.querySelector('output').textContent = q; s.querySelector('.ev-mi').disabled = !q; s.querySelector('.ev-pl').disabled = complet || q >= MAX; });
    gos.forEach(b => { b.disabled = !n; b.textContent = n ? T('ld_payer', 'Checkout · {total}', { total: fmt(n) }) : T('payer', 'Checkout'); });
    c.classList.toggle('on', q > 0);
    if (sb) { const v = sb.querySelector('.ld-sbv'); if (v) v.textContent = n ? fmt(n) : T('ld_des', 'From') + ' ' + fmt(prix); }
  }
  steps.forEach(s => {
    s.querySelector('.ev-pl').addEventListener('click', () => { if (complet || q >= MAX) return; panier().catch(() => {}); q++; maj(); });
    s.querySelector('.ev-mi').addEventListener('click', () => { if (q) { q--; maj(); } });
  });
  gos.forEach(b => b.addEventListener('click', () => {
    const l = [...(q ? [{ ticketId: id, name: c.dataset.nom, price: prix, currency: cur, quantity: q }] : []), ...choix.values()];
    if (!l.length) return;
    panier().then(cart => cart && cart.payer && cart.payer(l)).catch(() => {});
  }));

  /* Make it a week : un clic choisit la soirée (payée avec celle-ci), un second la retire ; le panier n'est pas touché */
  document.querySelectorAll('#semaine li[data-ticket-id]').forEach(li => {
    const b = li.querySelector('.ld-add'), lib = b.textContent;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      const k = li.dataset.ticketId, pris = !choix.has(k);
      if (pris) choix.set(k, { ticketId: k, name: li.dataset.nom, price: +li.dataset.prix, currency: li.dataset.devise || cur, quantity: 1 });
      else choix.delete(k);
      b.setAttribute('aria-pressed', String(pris)); b.classList.toggle('on', pris);
      b.textContent = pris ? b.dataset.ajoute || T('ld_ajoute', 'Added') : lib;
      maj();
    });
  });

  /* releases en direct : prix, release ouverte (la quantité la suit), épuisées */
  function releases(v) {
    const t = v.tiers || [];
    const etiq = (li, k) => { li.querySelector('.ld-et').textContent = k; };
    if (v.soldOut) {
      complet = true; q = 0; c.classList.add('is-out');
      lis.forEach(li => { li.className = 'done'; etiq(li, T('r_fini', 'Sold out')); });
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
      etiq(li, k === j ? T('ld_ouvert', 'Now') : k < j ? T('r_fini', 'Sold out') : k === lis.length - 1 ? T('r_der', 'Last') : T('r_suite', 'Next'));
    });
    if (buy && lis[j] && buy.parentElement !== lis[j]) lis[j].append(buy);
    const n = sb && sb.querySelector('.ld-sbn'); if (n && lis[j]) n.firstChild.textContent = lis[j].querySelector('.ld-l b').textContent + ' · ';
  }
  maj();
  fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null)).then(j => {
    const v = j && (j.events || []).find(x => x.ticketId === id);
    if (v) { releases(v); maj(); }
    /* soirée de la semaine complète : plus proposée */
    document.querySelectorAll('#semaine li[data-ticket-id]').forEach(li => { const w = j && (j.events || []).find(x => x.ticketId === li.dataset.ticketId); if (w && w.soldOut) { choix.delete(li.dataset.ticketId); li.remove(); } });
    maj();
  }).catch(() => { /* hors ligne : prix de départ affichés par la page */ });
})();
