// Réservation de séjour : choix de chambre et du nombre de personnes, invités, récapitulatif, paiement Stripe intégré.
// Envoie à trip-booking-checkout exactement les mêmes champs que l'ancienne page ; montants lus dans data-sejour
// (calculés côté serveur depuis lib/trips.js). Aucun texte saisi n'est inséré en HTML.
(function () {
  var porteur = document.querySelector('[data-sejour]');
  if (!porteur) return;
  var cfg = JSON.parse(porteur.getAttribute('data-sejour'));
  var TX = (function () { try { return JSON.parse(document.getElementById('mk-textes').textContent); } catch (e) { return {}; } })();
  var T = function (k, d, v) { return String(TX[k] || d).replace(/\{([a-z]+)\}/g, function (m, x) { return v && Object.prototype.hasOwnProperty.call(v, x) ? v[x] : m; }); };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var usd = function (c) { return '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  /* parcours d'achat : paiement ouvert, puis réservation (une seule fois, même si la page est rechargée) */
  function mesurer(nom, props) { try { if (window.mkMesure) window.mkMesure(nom, props); } catch (e) { /* la mesure ne casse jamais la page */ } }
  function reserve(ref) {
    try { var k = 'mk_achat_' + String(ref).slice(0, 80); if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); mesurer('trip_purchase', { trip: cfg.trip }); } catch (e) { /* idem */ }
  }
  var dlg = $('[data-sj-dialogue]');
  var bouton = $('[data-sj-reserver]');
  var choixNombre = $('[data-sj-nombre]');
  var chambre = null, nombre = 0, paiement = null, forfaits = 0, places = 3;
  var usd0 = function (c) { return c % 100 ? usd(c) : '$' + (c / 100).toLocaleString('en-US'); };
  var suite = $('[data-sj-suite]'), crew = $('[data-sj-crew]'), blocSki = $('[data-sj-ski]');
  /* compteurs (places du groupe, forfaits) : pas des champs, le navigateur ne les remet pas ; gardés pour l'onglet */
  var CLE = 'mk-sj:' + location.pathname + location.search, garde = {}, revenu = false;
  try { revenu = /^(back_forward|reload)$/.test((performance.getEntriesByType('navigation')[0] || {}).type); garde = (revenu && JSON.parse(sessionStorage.getItem(CLE))) || {}; } catch (e) { /* stockage bloqué */ }
  function garder() { try { sessionStorage.setItem(CLE, JSON.stringify({ p: places, f: forfaits })); } catch (e) { /* idem */ } }
  var mode = function () { return ($('input[name="sj-mode"]:checked') || {}).value === 'full' ? 'full' : 'deposit'; };
  /* montants en centimes : séjour (acompte ou prix entier), forfaits ski payés en entier, frais de carte */
  function montants(type) {
    var c = cfg.chambres[chambre], n = compte(), k = cfg.ski ? forfaits : 0, complet = (type || mode()) === 'full';
    var sejour = (complet ? c.prix : c.acompte) * n, ski = k ? cfg.ski.prix * k : 0;
    var frais = (complet ? c.fraisComplet : c.fraisAcompte) * n + (k ? cfg.ski.frais * k : 0);
    return { n: n, k: k, complet: complet, sejour: sejour, ski: ski, frais: frais, du: sejour + ski + frais, solde: complet ? 0 : c.solde * n };
  }
  function rangee(parent, gauche, droite) { var p = document.createElement('p'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = gauche; b.textContent = droite; p.appendChild(a); p.appendChild(b); parent.appendChild(p); }
  /* apparition préparée (socle) : la place s'ouvre puis le bloc arrive en fondu */
  /* état posé au chargement (lien ?room=…) : direct ; ensuite chaque bloc qui s'ouvre ou se ferme est animé */
  var anime = false;
  function voir(el, oui) { if (!el) return; if (anime && window.mkMontrer) window.mkMontrer(el, oui); else el.hidden = !oui; }
  function majTotal() {
    var c = cfg.chambres[chambre], pret = !!c && (c.fixe || nombre > 0);
    voir(suite, pret);
    if (!pret) return;
    var max = compte();
    if (forfaits > max) forfaits = max;
    if (blocSki) { $('[data-sj-forfaits]', blocSki).textContent = String(forfaits); $('[data-sj-moins]', blocSki).disabled = forfaits <= 0; $('[data-sj-plus]', blocSki).disabled = forfaits >= max; }
    if (crew) { $('[data-sj-places]', crew).textContent = String(places); $('[data-sj-moins]', crew).disabled = places <= 3; $('[data-sj-plus]', crew).disabled = places >= c.equipe; }
    var m = montants(), l = $('[data-sj-lignes]');
    if (!l) return;
    l.replaceChildren();
    rangee(l, T('reservation.ligne_sejour', '{n} × {amount}', { n: m.n, amount: usd0(c.prix) }), usd0(c.prix * m.n));
    if (m.k) rangee(l, T('reservation.ligne_ski', 'Ski day pass × {n}', { n: m.k }), usd0(m.ski));
    rangee(l, T('reservation.ligne_frais', 'Card fee'), usd(m.frais));
    if (!m.complet) rangee(l, T('reservation.ligne_solde', 'Balance by {date}', { date: cfg.solde }), usd0(m.solde));
    $('[data-sj-du]').textContent = usd(m.du);
  }

  function ligne(parent, texte, fort) { var p = document.createElement('p'); if (fort) { var b = document.createElement('b'); b.textContent = texte; p.appendChild(b); } else p.textContent = texte; parent.appendChild(p); return p; }

  function majBouton() {
    var c = cfg.chambres[chambre];
    if (!c) { bouton.disabled = true; bouton.textContent = T('reservation.choisir_dabord', 'Choose a room first'); return; }
    if (!c.fixe && !nombre) { bouton.disabled = true; bouton.textContent = T('reservation.combien_court', 'How many people?'); return; }
    var m = montants();
    bouton.disabled = false;
    var simple = !m.complet && !m.k, cle = (m.n === 1 ? 'reservation.reserver_un' : 'reservation.reserver_plus') + (simple ? '' : '_total');
    bouton.textContent = T(cle, 'Reserve {n} spot' + (m.n === 1 ? '' : 's') + ' · {amount} ' + (simple ? 'deposit' : 'today'), { n: m.n, amount: usd(m.du) });
  }
  var majBoutonSeul = majBouton;
  majBouton = function () { majTotal(); majBoutonSeul(); garder(); };

  function choisirChambre(type) {
    chambre = type; nombre = 0; forfaits = 0;
    voir(crew, false);
    var c = cfg.chambres[type];
    $$('input[name="sj-nombre"]').forEach(function (i) { i.checked = false; i.closest('label').hidden = !c ? false : i.value === 'crew' ? c.equipe < 3 : Number(i.value) > c.max; });
    voir(choixNombre, !!c && !c.fixe);
    var solde = $('[data-sj-solde]');
    if (solde && c) solde.textContent = T('reservation.solde_du', '{amount}/person due by {date}', { amount: usd(c.solde), date: cfg.solde });
    majBouton();
  }

  $$('input[name="sj-chambre"]').forEach(function (i) { i.addEventListener('change', function () { choisirChambre(i.value); }); });
  function choisirNombre(v) { var equipe = v === 'crew'; voir(crew, equipe); nombre = equipe ? places : Number(v); majBouton(); }
  $$('input[name="sj-nombre"]').forEach(function (i) { i.addEventListener('change', function () { choisirNombre(i.value); }); });
  $$('input[name="sj-mode"]').forEach(function (i) { i.addEventListener('change', majBouton); });
  function pas(bloc, lire, ecrire) {
    if (!bloc) return;
    $('[data-sj-moins]', bloc).addEventListener('click', function () { ecrire(lire() - 1); majBouton(); });
    $('[data-sj-plus]', bloc).addEventListener('click', function () { ecrire(lire() + 1); majBouton(); });
  }
  /* retour arrière ou rechargement : le navigateur remet les boutons cochés après ce script ; on relit tout (chambre, personnes, façon de payer) */
  addEventListener('pageshow', function (ev) {
    var c = $('input[name="sj-chambre"]:checked'), n = $('input[name="sj-nombre"]:checked'), v = n && n.value;
    if (ev.persisted || !revenu || !c || !cfg.chambres[c.value]) return;
    choisirChambre(c.value);
    n = v && $$('input[name="sj-nombre"]').filter(function (i) { return i.value === v && !i.closest('label').hidden; })[0];
    if (n) { if (v === 'crew' && garde.p) places = Math.max(3, Math.min(garde.p, cfg.chambres[c.value].equipe)); n.checked = true; choisirNombre(v); }
    if (cfg.ski && garde.f > 0) forfaits = Math.min(garde.f, compte());
    majBouton();
  });
  pas(crew, function () { return places; }, function (v) { var c = cfg.chambres[chambre]; places = Math.max(3, Math.min(c ? c.equipe : 3, v)); nombre = places; });
  pas(blocSki, function () { return forfaits; }, function (v) { forfaits = Math.max(0, Math.min(compte(), v)); });

  if (!dlg) {
    /* page du séjour : pas de fenêtre ici, la page de réservation reprend les choix et ouvre la saisie des voyageurs */
    bouton.addEventListener('click', function () {
      if (bouton.disabled) return;
      var m = montants();
      location.href = cfg.vers + '?room=' + encodeURIComponent(chambre) + '&guests=' + m.n + '&ski=' + m.k + '&pay=' + (m.complet ? 'full' : 'deposit') + '&go=1';
    });
    var pre = $('input[name="sj-chambre"]:checked');
    if (pre) choisirChambre(pre.value);
    return;
  }

  function compte() { var c = cfg.chambres[chambre]; return c && c.fixe ? c.max : nombre; }

  /* thème affiché : le formulaire Stripe prend ses couleurs */
  function theme() { var t = document.documentElement.getAttribute('data-theme'); return t === 'dark' || t === 'light' ? t : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
  function etape(n) {
    dlg.classList.toggle('sj-dlg--billet', n === 4); /* au paiement, la fenêtre devient le billet */
    $$('[data-sj-etape]', dlg).forEach(function (s) { s.hidden = Number(s.getAttribute('data-sj-etape')) !== n; if (!s.hidden && window.mkEntre) window.mkEntre(s); });
    $$('.sj-pts li', dlg).forEach(function (p, i) { p.classList.toggle('is-on', i + 1 === Math.min(n, 4)); });
    var t = $('[data-sj-etape="' + n + '"] h3', dlg); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: n === 4 }); }
    if (n === 4) dlg.scrollTop = 0; /* le billet se voit depuis le haut, croix comprise */
  }

  function resume() {
    var c = cfg.chambres[chambre], n = compte(), r = $('[data-sj-resume]');
    r.replaceChildren();
    ligne(r, c.label, true);
    ligne(r, cfg.lieu + ' · ' + cfg.dates + (cfg.age ? ' · ' + cfg.age + '+' : ''));
    ligne(r, (c.fixe ? '' : n + (n === 1 ? ' person · ' : ' people · ')) + usd(c.prix * n) + ' trip cost');
    var m = montants();
    if (m.k) ligne(r, T('reservation.recap_ski', 'Ski day pass × {n}: {amount}', { n: m.k, amount: usd0(m.ski) }));
    ligne(r, m.complet ? T('reservation.aujourdhui_complet', 'Charged today: {today} · No balance due', { today: usd(m.du) })
      : T('reservation.aujourdhui', 'Charged today: {today} · Balance: about {balance} (+ processing fee when due)', { today: usd(m.du), balance: usd(m.solde) }));
  }

  function invites() {
    var n = compte(), boite = $('[data-sj-invites]'), modele = $('template[data-sj-invite]');
    if (boite.children.length === n) return;
    while (boite.children.length > n) boite.lastElementChild.remove(); /* les noms déjà saisis restent */
    $('[data-sj-invites-sous]').textContent = n === 1 ? T('reservation.invites_un', '{n} person: fill in details for each guest', { n: n }) : T('reservation.invites_plus', '{n} people: fill in details for each guest', { n: n });
    for (var i = boite.children.length; i < n; i++) {
      var html = modele.innerHTML.replace(/\{i\}/g, String(i));
      var tmp = document.createElement('template'); tmp.innerHTML = html;
      var f = tmp.content.firstElementChild;
      f.querySelector('legend').textContent = i === 0 ? T('reservation.invite_principal', 'Guest {n} (primary contact)', { n: 1 }) : T('reservation.invite', 'Guest {n}', { n: i + 1 });
      if (i > 0) { var pr = f.querySelector('[data-sj-principal]'); pr.parentNode.removeChild(pr); }
      boite.appendChild(f);
    }
  }

  function lire() {
    var l = [];
    for (var i = 0; i < compte(); i++) {
      var v = function (c) { var x = $('#sj-' + i + '-' + c); return x ? x.value.trim() : ''; };
      if (!v('firstName') || v('email').indexOf('@') < 1) return { erreur: T('reservation.erreur_invite', 'Guest {n}: enter a first name and a valid email.', { n: i + 1 }) };
      if (i === 0 && (!v('phone') || !v('country'))) return { erreur: T('reservation.erreur_tel', 'Guest 1: enter a phone number and a country.') };
      l.push({ firstName: v('firstName'), lastName: v('lastName'), email: v('email'), phone: v('phone'), country: v('country') });
    }
    return { invites: l };
  }

  function recap(g) {
    var c = cfg.chambres[chambre], n = compte(), r = $('[data-sj-recap]');
    r.replaceChildren();
    ligne(r, c.label, true);
    ligne(r, (n > 1 ? n + ' people · ' : '') + cfg.dates + ' · ' + cfg.lieu);
    ligne(r, T('reservation.principal', 'Primary: {name} · {email}', { name: (g[0].firstName + ' ' + g[0].lastName).trim(), email: g[0].email }));
    var acompte = $('[data-sj-prix-acompte]'); if (acompte) acompte.textContent = usd(montants('deposit').du); /* absent une fois la date du solde passée */
    $('[data-sj-prix-complet]').textContent = usd(montants('full').du);
    var choisi = $('input[name="sj-paiement"][value="' + mode() + '"]'); if (choisi) choisi.checked = true;
  }

  function ouvrir() { if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); } }
  var essai = 0; /* fenêtre fermée pendant l'attente : la réponse de cet essai est ignorée */
  function fermer() { essai++; if (paiement) { paiement.destroy(); paiement = null; } if (window.MK && window.MK.fermer && dlg.open) window.MK.fermer(dlg); else if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); bouton.focus(); }

  bouton.addEventListener('click', function () {
    if (bouton.disabled) return;
    resume(); invites(); etape(1); ouvrir();
  });
  $('[data-sj-fermer]').addEventListener('click', fermer);
  dlg.addEventListener('click', function (ev) { if (ev.target === dlg) fermer(); }); /* toucher le voile ferme ; la saisie reste */
  dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); fermer(); });

  $$('[data-sj-aller]', dlg).forEach(function (b) {
    b.addEventListener('click', function () {
      var n = Number(b.getAttribute('data-sj-aller'));
      if (n === 3) {
        var r = lire();
        $('#sj-err-2').textContent = r.erreur || '';
        if (r.erreur) return;
        recap(r.invites);
      }
      etape(n);
    });
  });
  /* délégué : les champs des invités sont créés plus tard depuis un <template> */
  dlg.addEventListener('input', function (ev) { if (ev.target.closest('[data-sj-invites]')) $('#sj-err-2').textContent = ''; });
  $$('input[name="sj-paiement"]').forEach(function (i) { i.addEventListener('change', function () { var x = $('input[name="sj-mode"][value="' + i.value + '"]'); if (x) { x.checked = true; majBouton(); } }); });
  $('#sj-conditions').addEventListener('change', function () { $('#sj-err-3').textContent = ''; });

  function erreur3(m) { $('#sj-err-3').textContent = m; etape(3); }

  $('[data-sj-payer]').addEventListener('click', function () {
    var b = this;
    if (!$('#sj-conditions').checked) { $('#sj-err-3').textContent = T('reservation.erreur_conditions', 'Accept the deposit terms to continue.'); $('#sj-conditions').focus(); return; }
    var r = lire(); if (r.erreur) { $('#sj-err-2').textContent = r.erreur; etape(2); return; }
    var n = compte();
    var type = ($('input[name="sj-paiement"]:checked') || {}).value || 'deposit';
    var m = montants(type);
    $('[data-sj-paie-sous]').textContent = type === 'deposit'
      ? T('reservation.paie_acompte', 'Paying {amount} deposit + {fee} processing fee', { amount: usd(m.sejour + m.ski), fee: usd(m.frais) })
      : T('reservation.paie_complet', 'Paying {amount} in full + {fee} processing fee', { amount: usd(m.sejour + m.ski), fee: usd(m.frais) });
    var envoi = { tripId: cfg.trip, roomType: chambre, guestCount: n, guests: r.invites, paymentType: type, needsRoommate: false, currency: window.MakenaCurrency ? window.MakenaCurrency.get() : 'USD', theme: theme() };
    if (m.k) envoi.skiPasses = m.k;
    /* pixel Meta accepté : le serveur enverra la réservation payée à Meta */
    try { var corpsMeta = window.mkMetaCorps && window.mkMetaCorps(); if (corpsMeta) envoi.meta = corpsMeta; } catch (e) { /* sans accord lisible : rien */ }
    var moi = ++essai;
    b.disabled = true;
    var fin = window.mkCharge ? window.mkCharge(b, T('reservation.chargement', 'Loading…')) : (b.textContent = T('reservation.chargement', 'Loading…'), function () {});
    fetch('/.netlify/functions/trip-booking-checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(envoi)
    }).then(function (rep) {
      return rep.json().catch(function () { throw new Error(T('reservation.erreur_serveur', 'Server error ({status}). Try again.', { status: rep.status })); });
    }).then(function (d) {
      b.disabled = false; b.textContent = T('reservation.payer', 'Proceed to payment'); fin(moi !== essai ? undefined : !d.error);
      if (moi !== essai) return;
      if (d.error) return erreur3(d.error);
      mesurer('trip_checkout_start', { trip: cfg.trip });
      $('[data-sj-corps]').setAttribute('data-forme', d.formulaire === 'clair' || d.formulaire === 'sombre' ? d.formulaire : 'blanc');
      $('[data-sj-liasse]').hidden = d.liasse === false;
      $('[data-sj-b-chambre]').textContent = cfg.chambres[chambre].label;
      $('[data-sj-b-n]').textContent = n === 1 ? T('reservation.billet_un', '{n} guest', { n: n }) : T('reservation.billet_plus', '{n} guests', { n: n });
      etape(4); stripe(d.publishableKey, d.clientSecret, moi);
    }).catch(function (e) {
      b.disabled = false; b.textContent = T('reservation.payer', 'Proceed to payment'); fin(moi !== essai ? undefined : false);
      if (moi !== essai) return;
      /* réseau coupé (TypeError : « Load failed », « Failed to fetch ») : phrase claire ; sinon le message du serveur */
      erreur3(e && e.message && !(e instanceof TypeError) ? e.message : T('reservation.erreur_connexion', 'Connection error. Try again.'));
    });
  });

  function stripe(cle, secret, moi) {
    var boite = $('[data-sj-stripe]');
    $('#sj-err-4').textContent = ''; /* l'erreur d'un essai précédent */
    /* le même paiement est rouvert : aucune seconde réservation */
    function rate(m) {
      $('#sj-err-4').textContent = m;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mk-btn mk-btn--org'; b.setAttribute('data-sj-stripe-encore', ''); b.textContent = T('reservation.stripe_encore', 'Try again');
      b.addEventListener('click', function () { stripe(cle, secret, moi); }); boite.replaceChildren(b);
    }
    boite.textContent = T('reservation.stripe_chargement', 'Loading payment form…');
    if (window.mkChargeVisuel) boite.insertAdjacentHTML('afterbegin', window.mkChargeVisuel());
    function monter() {
      if (moi !== essai) return;
      if (paiement) { paiement.destroy(); paiement = null; }
      window.Stripe(cle).initEmbeddedCheckout({ clientSecret: secret }).then(function (co) {
        if (moi !== essai) { co.destroy(); return; } /* fermée pendant le chargement */
        paiement = co; boite.replaceChildren(); co.mount(boite);
      }).catch(function (e) { console.error('formulaire de paiement', e); if (moi === essai) rate(T('reservation.stripe_erreur', 'The payment form did not load. Try again.')); });
    }
    if (window.Stripe) return monter();
    var s = document.createElement('script'); s.src = 'https://js.stripe.com/v3/'; s.onload = monter;
    s.onerror = function () { s.remove(); if (moi === essai) rate(T('reservation.stripe_reseau', 'The payment form did not load. Check your connection and try again.')); };
    document.head.appendChild(s);
  }

  var q = new URLSearchParams(location.search);
  var demande = q.get('room');
  /* même format que les codes de chambre du serveur (lettres, chiffres, _) */
  var radio = demande && /^[a-z0-9_]{1,30}$/.test(demande) && $('input[name="sj-chambre"][value="' + demande + '"]');
  if (radio) {
    radio.checked = true; choisirChambre(radio.value);
    /* choix déjà faits sur la page du séjour : personnes, forfaits ski, façon de payer */
    var c0 = cfg.chambres[radio.value], g = parseInt(q.get('guests'), 10);
    if (c0 && !c0.fixe && g >= 1) {
      var v = g >= 3 && c0.equipe >= 3 ? 'crew' : String(Math.min(g, c0.max));
      var r0 = $('input[name="sj-nombre"][value="' + v + '"]');
      if (r0) { if (v === 'crew') places = Math.min(g, c0.equipe); r0.checked = true; choisirNombre(v); }
    }
    var k0 = parseInt(q.get('ski'), 10);
    if (cfg.ski && k0 > 0 && compte() > 0) forfaits = Math.min(k0, compte());
    var m0 = q.get('pay') === 'full' && $('input[name="sj-mode"][value="full"]'); if (m0) m0.checked = true;
    majBouton();
  }
  anime = true;
  if (q.get('go') === '1' && !revenu && !bouton.disabled) bouton.click();
  if (q.get('booking') === 'success' && q.get('ref')) { $('[data-sj-ref]').textContent = q.get('ref'); etape(5); ouvrir(); reserve(q.get('ref')); }
})();
