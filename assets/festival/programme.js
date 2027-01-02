/* Programme d'une destination (maquette W4 + date) : tiroir de billets toujours ouvert sous chaque soirée
   (releases, − quantité +, Add to cart) et barre de paiement pliable en bas de l'écran, qui arrive repliée au premier
   ajout. Le panier (panier.js, chargé à la demande) reste la seule source : la barre et les boutons le relisent.
   Jamais de quantité en stock affichée. Rien ne bouge en mouvement réduit. */
(() => {
  const d = document, tiroirs = [...d.querySelectorAll('.fs-dr:not(.fs-dr--ap)')];
  let X = {};
  try { X = JSON.parse(d.getElementById('mk-textes').textContent); } catch (e) { /* textes par défaut */ }
  const T = (k, def, v) => String(X[k] || def).replace(/\{([a-z]+)\}/g, (m, x) => (v && Object.hasOwn(v, x) ? v[x] : m));
  /* date limite d'une release (AAAA-MM-JJ) → « Jan 31 » */
  const jourFin = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── partage (maquette S3) : le lien #soiree-… ouvre le programme sur le jour de la soirée et la montre ── */
  let bulle = null, minuterie = 0;
  const annoncer = txt => {
    if (!bulle) { bulle = d.createElement('p'); bulle.className = 'fs-toast'; bulle.setAttribute('role', 'status'); d.body.append(bulle); }
    bulle.textContent = txt; bulle.classList.add('on'); clearTimeout(minuterie);
    minuterie = setTimeout(() => bulle.classList.remove('on'), 2600);
  };
  const copier = url => (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject(new Error('presse-papiers')))
    .catch(() => { const z = d.createElement('textarea'); z.value = url; z.setAttribute('readonly', ''); z.style.cssText = 'position:fixed;opacity:0'; d.body.append(z); z.select(); const ok = d.execCommand && d.execCommand('copy'); z.remove(); if (!ok) throw new Error('copie'); });
  /* code ambassadeur gardé depuis un lien (?ref=, 30 jours) : il suit les liens partagés */
  const ref = () => { try { const r = JSON.parse(localStorage.getItem('makena_ref')); return r && Date.now() - r.t < 2592e6 ? r.code : ''; } catch (e) { return ''; } };
  d.addEventListener('click', ev => {
    const b = ev.target.closest('.fs-sh'); if (!b) return;
    const a = b.closest('.fs-ev'), code = ref(), q = code ? '?ref=' + encodeURIComponent(code) : '';
    /* landing ouverte : son adresse (aperçu de la soirée) ; sinon sa place dans le programme */
    const url = /^\/[\w\/-]*$/.test(a.dataset.partage || '') ? location.origin + a.dataset.partage + q : location.origin + location.pathname + q + '#' + a.id;
    const parCopie = () => copier(url).then(() => annoncer(T('festival.copie', 'Link copied')), () => annoncer(T('festival.copie_ko', 'Copy this link: {url}', { url })));
    /* téléphone : sa propre feuille de partage (Messages, WhatsApp…) ; annulée = rien, autre échec = copie */
    if (navigator.share) navigator.share({ title: a.querySelector('h4').textContent, url }).catch(er => { if (!er || er.name !== 'AbortError') parCopie(); });
    else parCopie();
  });
  function allerA() {
    const m = /^#soiree-([\w-]+)$/.exec(location.hash); if (!m) return;
    const a = d.getElementById('soiree-' + m[1]); if (!a) return;
    const j = a.closest('.fs-jour'), zone = a.closest('section');
    const bt = j && zone && zone.querySelector(`.fs-seg button[data-j="${j.dataset.j}"]`);
    if (bt && bt.getAttribute('aria-pressed') !== 'true') bt.click();
    const repli = a.closest('details'); if (repli) repli.open = true;
    requestAnimationFrame(() => {
      a.scrollIntoView({ block: 'start', behavior: RM() ? 'auto' : 'smooth' });
      a.classList.remove('is-cible'); void a.offsetWidth; a.classList.add('is-cible'); setTimeout(() => a.classList.remove('is-cible'), 2000);
    });
  }
  allerA(); addEventListener('hashchange', allerA);

  if (!tiroirs.length) return;
  const cur = (tiroirs[0].dataset.devise || 'eur').toUpperCase();
  const fmt = a => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: a % 100 ? 2 : 0 }).format(a / 100);
  const parId = new Map(tiroirs.map(t => [t.dataset.ticketId, t]));
  const panne = () => { if (window.MK && window.MK.panne) window.MK.panne(); };
  const charger = () => (window.MK && window.MK.chargerPanier ? window.MK.chargerPanier() : Promise.resolve(window.MakenaCart));
  let panier = null;

  /* ── tiroirs : quantité 1 à 10, ajout discret (la barre remplace l'ouverture du panier) ── */
  tiroirs.forEach(t => {
    const MAX = +t.dataset.max || 10, out = t.querySelector('output'), mi = t.querySelector('.fs-qm'), pl = t.querySelector('.fs-qp'), aj = t.querySelector('.fs-add');
    let q = 1;
    const maj = () => { out.textContent = q; mi.disabled = q <= 1; pl.setAttribute('aria-disabled', String(q >= MAX)); };
    /* déjà au panier : changer la quantité propose d'en ajouter (« Add more ») */
    const plus = () => { if (aj.classList.contains('is-in')) aj.textContent = T('festival.ajouter_plus', 'Add more'); };
    mi.addEventListener('click', () => { if (q > 1) { q--; maj(); plus(); } });
    pl.addEventListener('click', () => { if (q < MAX) { q++; maj(); plus(); } charger().catch(() => {}); });
    aj.addEventListener('click', () => {
      if (t.classList.contains('is-out')) return;
      aj.disabled = true;
      charger().then(c => {
        panier = c;
        c.add({ id: t.dataset.ticketId, name: t.dataset.nom, price: +t.dataset.prix, currency: t.dataset.devise, quantity: q, ouvrir: false });
        q = 1; maj(); suivre();
      }).catch(panne).finally(() => { aj.disabled = false; });
    });
    const bn = t.querySelector('.fs-buy');
    if (bn) bn.addEventListener('click', () => {
      if (t.classList.contains('is-out')) return;
      bn.disabled = true;
      charger().then(c => {
        c.buy(t.dataset.ticketId, q, { name: t.dataset.nom, price: +t.dataset.prix, currency: t.dataset.devise });
      }).catch(panne).finally(() => { bn.disabled = false; });
    });
    maj();
  });

  /* ── barre de paiement (créée au premier besoin) ── */
  let barre = null, ouvert = false;
  function creer() {
    barre = d.createElement('div');
    barre.className = 'fs-cb'; barre.hidden = true; barre.dataset.ouvert = 'false';
    barre.setAttribute('role', 'region'); barre.setAttribute('aria-label', T('festival.barre', 'Your tickets'));
    barre.innerHTML = '<div class="fs-cb-in"><button class="fs-cb-tg" type="button" aria-expanded="false" aria-controls="fs-cb-ls"></button>'
      + '<div class="fs-cb-lw"><ul class="fs-cb-ls" id="fs-cb-ls" hidden></ul></div>'
      + '<div class="fs-cb-of" hidden><p></p><button class="fs-cb-ofb" type="button" data-mk-ev="fest_switch"></button></div>'
      + '<p class="fs-cb-up" hidden></p>'
      + '<div class="fs-cb-r"><p class="fs-cb-t"><small></small><b></b></p><button class="mk-btn fs-cb-go" type="button" data-mk-ev="fest_checkout"></button></div></div>';
    barre.querySelector('.fs-cb-go').textContent = T('evenement.payer', 'Checkout');
    barre.querySelector('.fs-cb-tg').addEventListener('click', basculer);
    barre.querySelector('.fs-cb-go').addEventListener('click', () => charger().then(c => c.checkout()).catch(panne));
    /* « Switch » : passes.js remplace les billets seuls par le pass (soirées déjà placées) ; sans lui, on montre le pass */
    barre.querySelector('.fs-cb-ofb').addEventListener('click', ev => {
      const id = ev.currentTarget.dataset.pass, ls = lignesDuPanier().filter(i => i && parId.has(i.ticketId) && i.quantity > 0);
      const detail = { pass: id, events: ls.flatMap(i => Array(i.quantity).fill(i.ticketId)), retirer: ls.map(i => i.ticketId), fois: Math.max(1, ...ls.map(i => i.quantity)) };
      if (!d.dispatchEvent(new CustomEvent('mk:pass-switch', { detail, cancelable: true }))) return;
      const c = d.querySelector(`#passes .pk-c[data-pass="${id}"]`); if (!c) return;
      const g = c.closest('.pk-g');
      c.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' });
      if (g && g.scrollWidth > g.clientWidth) g.scrollTo({ left: c.offsetLeft - (g.clientWidth - c.offsetWidth) / 2, behavior: RM() ? 'auto' : 'smooth' });
      c.classList.remove('is-cible'); void c.offsetWidth; c.classList.add('is-cible'); setTimeout(() => c.classList.remove('is-cible'), 2000);
    });
    d.body.append(barre);
    /* toucher le vide de la page replie le détail ; un bouton ou un lien de la page (ajouter un billet) le laisse ouvert */
    let vide = false;
    d.addEventListener('pointerdown', e => { vide = ouvert && !barre.contains(e.target) && !e.target.closest('a,button,input,select,textarea,label,summary,dialog,[role=button],.cart-panel,.cart-overlay,.checkout-modal'); }, true);
    d.addEventListener('click', () => { if (vide && ouvert) basculer(); vide = false; });
    libelle();
  }
  const libelle = () => { const b = barre.querySelector('.fs-cb-tg'); b.textContent = ouvert ? T('festival.masquer', 'Hide details') + ' ▾' : T('festival.details', 'Details') + ' ▴'; b.setAttribute('aria-expanded', String(ouvert)); };
  function montrer() {
    if (!barre) creer();
    if (depart) { depart.onfinish = null; depart.cancel(); depart = null; }
    if (!barre.hidden) return;
    barre.hidden = false; d.body.classList.add('fs-cb-on');
    hauteur();
    if (!RM()) barre.animate([{ transform: 'translateY(110%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  let depart = null; /* la barre redescend avant de disparaître ; un billet remis entre-temps la garde */
  function cacher() {
    if (!barre || barre.hidden || depart) return;
    const fin = () => { depart = null; barre.hidden = true; d.body.classList.remove('fs-cb-on'); };
    if (RM()) { fin(); return; }
    depart = barre.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(110%)', opacity: 0 }], { duration: 260, easing: 'ease-in' });
    depart.onfinish = fin;
  }
  const hauteur = () => d.body.style.setProperty('--fs-cb-h', barre.offsetHeight + 'px');
  /* apparition préparée (socle) : la place s'ouvre puis le contenu arrive ; la barre suit sa hauteur à chaque image */
  const apparait = (el, oui) => (window.mkMontrer ? window.mkMontrer(el, oui, hauteur) : (el.hidden = !oui, hauteur()));
  /* déplier / replier : la liste grandit ou se referme en hauteur (rien en mouvement réduit) */
  /* nom trop long pour la ligne : texte réduit d'un cran (13 → 12 px) avant de couper le nom */
  const serrer = () => { const ls = barre && barre.querySelector('.fs-cb-ls'); if (!ls || ls.hidden) return;
    ls.querySelectorAll('li').forEach(li => { li.classList.remove('is-serre'); const n = li.querySelector('.fs-cb-n'); if (n && n.scrollWidth > n.clientWidth + 1) li.classList.add('is-serre'); }); };
  function basculer() {
    const w = barre.querySelector('.fs-cb-lw'), ls = barre.querySelector('.fs-cb-ls');
    ouvert = !ouvert; barre.dataset.ouvert = String(ouvert); libelle();
    if (ouvert) {
      ls.hidden = false; serrer();
      if (!RM()) { const h = ls.offsetHeight; w.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      hauteur();
    } else if (RM()) { ls.hidden = true; hauteur(); }
    else {
      const h = ls.offsetHeight;
      w.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: 'ease-in' }).onfinish = () => { if (!ouvert) { ls.hidden = true; hauteur(); } };
    }
  }

  /* ── tout relire depuis le panier : boutons « ✓ In cart · n », lignes datées, totaux ── */
  function lignesDuPanier() {
    if (panier && panier.items) return panier.items();
    try { const c = JSON.parse(localStorage.getItem('makena_cart')); return Array.isArray(c) ? c : []; } catch (e) { return []; }
  }
  function suivre() {
    const ls = lignesDuPanier().filter(i => i && parId.has(i.ticketId) && i.quantity > 0);
    const n = new Map(ls.map(i => [i.ticketId, i.quantity]));
    tiroirs.forEach(t => {
      if (t.classList.contains('is-out')) return; /* complète ou passée : son bouton garde « Sold out » / « Ended » */
      const aj = t.querySelector('.fs-add'), k = n.get(t.dataset.ticketId) || 0;
      aj.textContent = k ? T('festival.au_panier', '✓ In cart · {n}', { n: k }) : T('evenement.ajouter', 'Add to cart');
      aj.classList.toggle('is-in', k > 0);
    });
    if (!ls.length) { cacher(); return; }
    if (!barre) creer();
    const ul = barre.querySelector('.fs-cb-ls'); ul.textContent = '';
    let billets = 0, total = 0;
    const soirees = new Set(ls.map(i => parId.get(i.ticketId).dataset.ev)).size;
    /* pass ou billet d'une autre page : « Checkout » paie tout le panier, la barre compte tout */
    const autres = lignesDuPanier().filter(i => i && !parId.has(i.ticketId) && i.quantity > 0 && Number(i.price) > 0 && String(i.currency || cur).toUpperCase() === cur);
    ls.forEach((i, k) => {
      const t = parId.get(i.ticketId), prix = (Number(i.price) || +t.dataset.prix) * i.quantity;
      billets += i.quantity; total += prix;
      const li = d.createElement('li'), q = d.createElement('span'), nm = d.createElement('span'), p = d.createElement('b');
      q.className = 'fs-cb-d' + (k % 2 ? ' fs-cb-d2' : ''); q.textContent = t.dataset.quand;
      const n = d.createElement('span'), x2 = d.createElement('span'); n.className = 'fs-cb-n'; x2.className = 'fs-cb-q';
      n.textContent = t.dataset.soiree; x2.textContent = `\u00a0× ${i.quantity}`; nm.append(n, x2); p.textContent = fmt(prix);
      /* corriger une erreur : − et + (1 à 10), ✕ retire la ligne */
      const ed = d.createElement('span'); ed.className = 'fs-cb-ed';
      const bouton = (cls, txt, label, off) => { const x = d.createElement('button'); x.type = 'button'; x.className = cls; x.dataset.id = i.ticketId; x.textContent = txt; x.setAttribute('aria-label', label); x.disabled = !!off; ed.append(x); };
      bouton('fs-cb-qm', '−', T('festival.ligne_moins', 'One less for {name}', { name: t.dataset.soiree }), i.quantity <= 1);
      bouton('fs-cb-qp', '+', T('festival.ligne_plus', 'One more for {name}', { name: t.dataset.soiree }), i.quantity >= (+t.dataset.max || 10));
      bouton('fs-cb-x', '✕', T('festival.ligne_retirer', 'Remove {name}', { name: t.dataset.soiree }));
      li.append(q, ' ', nm, ' ', p, ed); ul.append(li);
    });
    serrer();
    const seuls = total;
    autres.forEach(i => { billets += i.quantity; total += Number(i.price) * i.quantity; });
    barre.querySelector('.fs-cb-t small').textContent = (billets > 1 ? T('evenement.billets_n', '{n} tickets', { n: billets }) : T('evenement.billet_1', '1 ticket'))
      + (autres.length ? '' : ' · ' + (soirees > 1 ? T('festival.soirees_n', '{n} parties', { n: soirees }) : T('festival.soiree_1', '1 party')));
    barre.querySelector('.fs-cb-t b').textContent = fmt(total);
    offre(ls, seuls);
    hausse(ls);
    montrer(); hauteur();
  }
  /* ── bandeau pass au-dessus du total (maquette U1) : seulement quand le pass fait monter le panier et revient
     moins cher par place. 2 soirées → le plus petit pass au-delà, 3 → le suivant, 4 et plus → le plus grand (VIP).
     Pass « au choix » : chaque place = une personne à une soirée (2 personnes × 2 soirées = 4 places). ── */
  const passes = () => [...d.querySelectorAll('#passes .pk-c')].filter(c => !c.classList.contains('is-out')).map(c => {
    const soirees = (c.dataset.soirees || '').split(' ').filter(Boolean), choix = +c.dataset.nombre > 0;
    return { c, id: c.dataset.pass, choix, n: +c.dataset.nombre || soirees.length, soirees, prix: +(c.dataset.prixVif || c.dataset.prix) || 0, or: c.classList.contains('pk-or') };
  }).filter(p => p.n > 0 && p.prix > 0).sort((a, b) => a.n - b.n);
  /* la proposition arrive 3 s après le dernier changement du panier, jamais en même temps que la ligne ajoutée */
  const DELAI_OFFRE = 3000; let minuteOffre = 0;
  function offre(ls, total) {
    clearTimeout(minuteOffre);
    const of = barre.querySelector('.fs-cb-of'), k = new Set(ls.map(i => parId.get(i.ticketId).dataset.ev)).size;
    const places = ls.reduce((s, i) => s + i.quantity, 0), gens = Math.max(...ls.map(i => i.quantity));
    const besoin = p => (p.choix ? places : k);
    const ok = passes().filter(p => p.n > besoin(p) && ls.every(i => p.soirees.includes(i.ticketId)));
    /* plusieurs soirées : 2 → le plus petit pass, 4 et plus → le plus grand ; une soirée à plusieurs : le plus petit pass au choix qui couvre les places */
    /* un pass est déjà au panier : en prendre un autre effacerait ses soirées, le panier propose la suite */
    const dejaPass = lignesDuPanier().some(i => i && d.querySelector(`#passes .pk-c[data-pass="${CSS.escape(String(i.ticketId))}"]`));
    const cible = dejaPass ? null : k >= 2 ? (k >= 4 ? ok[ok.length - 1] : ok[0]) : places >= 2 ? ok.find(p => p.choix) : null;
    const fois = cible && !cible.choix ? gens : 1, cout = cible ? cible.prix * fois : 0, unite = total / places;
    if (!cible || cout <= total || cible.prix / cible.n >= unite) { if (!of.hidden) apparait(of, false); return; }
    const plus = fmt(cout - total), tout = cible.n === Math.max(...passes().map(p => p.n)) && k >= 4, reste = cible.n - besoin(cible);
    const tete = tout ? T('festival.offre_tout', 'All {n} parties for {diff} more.', { n: cible.n, diff: plus })
      : reste === 1 ? T('festival.offre_1', 'One more party for {diff}.', { diff: plus }) : T('festival.offre_n', '{n} more parties for {diff}.', { n: reste, diff: plus });
    /* économie : les mêmes places au prix moyen du panier ; affichée seulement quand elle existe */
    const avant = Math.round(unite * cible.n / 100) * 100, v = { name: cible.c.dataset.titre, n: cible.n, price: fmt(cible.prix), was: fmt(avant) };
    const p = of.querySelector('p'), b = d.createElement('b');
    b.textContent = tete; p.textContent = '';
    p.append(b, ' ' + (avant > cible.prix ? T('festival.offre_detail', '{name}: {n} parties, {price} instead of {was}', v) : T('festival.offre_detail_court', '{name}: {n} parties, {price}', v)));
    const bt = of.querySelector('button'); bt.textContent = T('festival.offre_switch', 'Switch to pass'); bt.dataset.pass = cible.id;
    of.classList.toggle('vip', cible.or);
    if (of.hidden) minuteOffre = setTimeout(() => apparait(of, true), DELAI_OFFRE);
  }
  /* ── urgence : la release en cours d'un billet du panier est suivie d'une plus chère (jamais de stock affiché) ── */
  const montantDe = li => parseFloat(((li && li.querySelector('b')) || {}).textContent.replace(/[^\d.]/g, '')) || 0;
  function hausse(ls) {
    const up = barre.querySelector('.fs-cb-up');
    const oui = ls.some(i => {
      const lis = [...parId.get(i.ticketId).querySelectorAll('.fs-rl li')], j = lis.findIndex(li => li.classList.contains('now'));
      return j >= 0 && lis.slice(j + 1).some(li => !li.classList.contains('done') && montantDe(li) > montantDe(lis[j]));
    });
    up.textContent = oui ? T('festival.hausse', 'Today’s release price. The next release costs more.') : '';
    if (up.hidden === oui) apparait(up, oui);
  }
  /* ── « Most popular » : les 3 soirées les plus vendues de la page (ventes > 0), sans jamais montrer de chiffre ── */
  function populaires(evs) {
    /* rang donné par le serveur (1 = le plus vendu) : le meilleur billet de chaque soirée compte */
    const rangs = new Map();
    evs.forEach(v => { const t = parId.get(v.ticketId); if (!t || v.soldOut || !v.rang) return; const ev = t.dataset.ev; rangs.set(ev, Math.min(rangs.get(ev) || Infinity, v.rang)); });
    const top = new Set([...rangs].sort((a, b) => a[1] - b[1]).slice(0, 3).map(([ev]) => ev));
    d.querySelectorAll('#programme .fs-pop').forEach(x => x.remove());
    top.forEach(ev => { const a = d.getElementById('soiree-' + ev); if (!a) return; const s = d.createElement('span'); s.className = 'fs-pop'; s.textContent = T('festival.populaire', 'Most popular'); a.append(s); if (window.mkEntre) window.mkEntre(s); });
  }

  d.addEventListener('makena:cart', suivre);
  d.addEventListener('click', e => {
    const x = e.target.closest('.fs-cb-ed button'); if (!x || x.disabled) return;
    charger().then(c => { panier = c;
      if (x.classList.contains('fs-cb-x')) c.remove(x.dataset.id); else c.quantite(x.dataset.id, x.classList.contains('fs-cb-qp') ? 1 : -1);
      suivre();
      /* la liste est redessinée : le focus revient sur le même bouton de la même ligne (ou sur Details si la ligne est partie) */
      const m = barre && (barre.querySelector(`.fs-cb-ed .${x.classList[0]}[data-id="${CSS.escape(x.dataset.id)}"]:not(:disabled)`) || barre.querySelector('.fs-cb-tg'));
      if (m && !barre.hidden) m.focus(); }).catch(panne);
  });
  addEventListener('resize', () => { if (barre && !barre.hidden) { serrer(); hauteur(); } });
  suivre();
  /* panier déjà rempli sur une autre visite : le charger pour que la barre suive ses changements */
  if (lignesDuPanier().some(i => i && parId.has(i.ticketId))) charger().then(c => { panier = c; suivre(); }).catch(() => {});

  /* ── releases en direct : prix de la release en cours, épuisées, soirée complète ── */
  (window.MK && window.MK.dispo ? window.MK.dispo() : fetch('/.netlify/functions/ticket-availability').then(r => (r.ok ? r.json() : null))).then(j => {
    populaires(j && j.events || []);
    (j && j.events || []).forEach(v => {
      const t = parId.get(v.ticketId); if (!t) return;
      const lis = [...t.querySelectorAll('.fs-rl li')], tiers = v.tiers || [];
      if (v.soldOut) {
        t.classList.add('is-out');
        const aj = t.querySelector('.fs-add'); aj.disabled = true; t.querySelectorAll('.fs-qm, .fs-qp').forEach(x => { x.disabled = true; }); const mot = v.fini ? T('evenement.r_termine', 'Ended') : T('evenement.r_fini', 'Sold out'); aj.textContent = mot;
        const bn = t.querySelector('.fs-buy'); if (bn) bn.disabled = true;
        /* liste d'attente : l'e-mail seul, dans la feuille de liste.js ; jamais pour une soirée passée */
        const zone = aj.closest('.fs-dab') || aj.parentNode;
        if (!v.fini && !zone.querySelector('.fs-att')) {
          const w = document.createElement('button'); w.type = 'button'; w.className = 'mk-btn mk-btn--org fs-att';
          w.dataset.liste = 'attente:' + v.ticketId; w.textContent = T('liste.attente', 'Join the waitlist'); zone.append(w);
        }
        lis.forEach(li => { li.className = 'done'; li.querySelector('small').textContent = mot; });
        return;
      }
      const i = tiers.findIndex(x => x.active); if (i < 0) return;
      t.dataset.prix = tiers[i].amount;
      const j0 = Math.max(0, lis.findIndex(li => li.dataset.t === tiers[i].id)), debut = Math.max(0, Math.min(j0, lis.length - 4));
      lis.forEach((li, k) => {
        const x = tiers.find(y => y.id === li.dataset.t);
        if (x) li.querySelector('b').textContent = fmt(x.amount);
        li.hidden = k < debut || k > debut + 3;
        li.className = k === j0 ? 'now' : k < j0 || (x && x.soldOut) ? 'done' : '';
        li.querySelector('small').textContent = k === j0 ? (x && x.fin ? T(x.finAuj ? 'evenement.r_fin_auj' : 'evenement.r_fin', x.finAuj ? 'Ends today' : 'Ends {date}', { date: jourFin(x.fin) }) : T('evenement.r_vente', 'On sale')) : k < j0 ? (x && x.termine ? T('evenement.r_termine', 'Ended') : T('evenement.r_fini', 'Sold out')) : k === lis.length - 1 ? T('evenement.r_der', 'Last') : T('evenement.r_suite', 'Next');
      });
    });
    suivre(); /* releases à jour : l'urgence de la barre suit */
  }).catch(() => { /* hors ligne : prix de départ posés par la page */ });
})();
