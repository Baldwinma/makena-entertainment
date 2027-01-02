/* MAKENA panier — panier et paiement Stripe intégré des pages voyage (extrait de l'ancien script.js, sans thème, devise ni préchargements tiers). */
(() => {
if (window.MakenaCart) return; /* déjà chargé (page voyage + chargement à la demande par l'en-tête) */
// Sold-out/completed ticket notice
const ticketModal = document.getElementById('ticketModal');
const ticketModalTitle = document.getElementById('ticketModalTitle');
const ticketModalMessage = document.getElementById('ticketModalMessage');
const unavailableTicketLinks = document.querySelectorAll('.unavailable-ticket');

function openTicketModal(title, message) {
    if (!ticketModal) {
        return;
    }

    if (ticketModalTitle && title) {
        ticketModalTitle.textContent = title;
    }

    if (ticketModalMessage && message) {
        ticketModalMessage.textContent = message;
    }

    ticketModal.classList.add('is-open');
    ticketModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
}

function closeTicketModal() {
    if (!ticketModal) {
        return;
    }

    ticketModal.classList.remove('is-open');
    ticketModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
}

unavailableTicketLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        openTicketModal(link.dataset.modalTitle, link.dataset.modalMessage);
    });
});

document.querySelectorAll('[data-close-ticket-modal]').forEach(closeControl => {
    closeControl.addEventListener('click', closeTicketModal);
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ticketModal && ticketModal.classList.contains('is-open')) {
        closeTicketModal();
    }
});

// Makena cart and embedded Stripe checkout
(function () {

    // ── Ticket catalog (mirrors backend) ─────────────────────────────────────
    var TICKETS = {
        flex_trio_pass:           { name: '3X ACCESS PASS | The Flex Trio', price: 8000, currency: 'eur' },
        five_elite_pass:          { name: 'FIVE ELITE PASS',                price: 12000, currency: 'eur' },
        weekend_pulse_pass:       { name: 'WEEK-END PULSE',                 price: 14000, currency: 'eur' },
        vip_infinite_pass:        { name: 'VIP INFINITE PASS',              price: 30000, currency: 'eur' },
        welcome_party:            { name: 'Welcome Party',                  price: 3000, currency: 'usd' },
        wet_dreams_pool_party:    { name: 'Wet Dreams Pool Party',          price: 2500, currency: 'usd' },
        french_connection:        { name: 'French Connection',              price: 2500, currency: 'usd' },
        festival_kick_off:        { name: 'Festival Kick Off',              price: 2500, currency: 'usd' },
        makena_boat_party:        { name: 'Makena Boat Party',              price: 7000, currency: 'usd' },
        all_white_party:          { name: 'All White Party',                price: 5000, currency: 'usd' },
        rep_your_flag:            { name: 'SEXIEST PRE GAME',                  price: 2500, currency: 'usd' },
        afro_beats_vs_amapiano:   { name: 'Afro Beats vs Amapiano',        price: 2500, currency: 'usd' },
        rnb_old_school_day_party: { name: 'RnB & Old School Day Party',    price: 2500, currency: 'usd' },
        caribbean_energy:         { name: 'Soca × Reggaeton × Kompa',      price: 2500, currency: 'usd' },
        where_tall_people_meet:   { name: 'Where Tall People Meet',        price: 2500, currency: 'usd' },
        red_flag_party:           { name: 'Red Flag Party',                 price: 2500, currency: 'usd' },
        all_orange_day_party:     { name: 'All Orange Day Party',           price: 2500, currency: 'usd' },
        closing_party_in_style:         { name: 'Closing Party in Style',                    price: 2500, currency: 'usd' },
        dc_trio_pass:                   { name: 'AfroPlusFest DC - Trio Pass',                price: 5000,  currency: 'usd' },
        dc_five_event_pass:             { name: 'AfroPlusFest DC - 5-Event Pass',             price: 7500,  currency: 'usd' },
        dc_full_fest_pass:              { name: 'AfroPlusFest DC - Full Fest Pass',          price: 17900, currency: 'usd' },
        dc_party_pass:                  { name: 'AfroPlusFest DC - Party Pass',               price: 11900, currency: 'usd' },
        dc_welcome_party:               { name: 'AfroPlusFest DC - Welcome Party',            price: 2000, currency: 'usd' },
        dc_rnb_day_party:               { name: 'AfroPlusFest DC - R&B Day Party',            price: 1500, currency: 'usd' },
        dc_amapiano_vs_afrobeat:        { name: 'AfroPlusFest DC - Amapiano vs Afrobeat',     price: 2000, currency: 'usd' },
        dc_brunch_day_party:            { name: 'AfroPlusFest DC - Brunch Day Party',         price: 1500, currency: 'usd' },
        dc_dancehall_soca_party:        { name: 'AfroPlusFest DC - Dancehall Soca Kompa',     price: 2000, currency: 'usd' },
        dc_group_chat_linkup:           { name: 'AfroPlusFest DC - Group Chat Link Up',       price: 1500, currency: 'usd' },
        dc_last_last_after_party:       { name: 'AfroPlusFest DC - Last Last After Party',    price: 2000, currency: 'usd' },
        dc_all_white_boat_party:        { name: 'AfroPlusFest DC - All White Boat Party',     price: 6500, currency: 'usd' },
        dc_all_white_closing_party:     { name: 'AfroPlusFest DC - All White Closing Party',  price: 2000, currency: 'usd' }
    };
    var ticketAvailability = {};
    var TX = {};
    try { TX = JSON.parse(document.getElementById('mk-textes').textContent) || {}; } catch (e) { /* textes par défaut */ }
    function T(k, d, v) { return String(TX['panier.' + k] || d).replace(/\{([a-z]+)\}/g, function (m, x) { return v && Object.prototype.hasOwnProperty.call(v, x) ? v[x] : m; }); }

    /* Apparition préparée (socle) : la place s'ouvre puis la ligne arrive en fondu ; sans socle, immédiat. */
    function voir(el, oui) { if (!el) return; if (window.mkMontrer) window.mkMontrer(el, oui); else el.hidden = !oui; }

    /* Paiement groupé : cette ligne (2 billets ou plus) payée par chacun avec son propre lien. */
    /* carte « paiement en groupe » dans une ligne de 2 billets ou plus : chacun paie sa part avec son lien */
    function htmlGroupe(item, t) {
        var n = Math.min(item.quantity, 10);
        var vars = { price: fmtRond(t.price, t.currency), count: n };
        return '<div class="cart-item__groupe">' +
            '<span class="cart-item__groupe-h"><span class="cart-item__groupe-av" aria-hidden="true"><i>' + escapeHtml(T('groupe_moi', 'Y')) + '</i><i>+</i><i>+</i></span>' +
            '<span class="cart-item__groupe-t">' + escapeHtml(T('groupe_t', 'Coming with friends?')) + '</span></span>' +
            '<span class="cart-item__groupe-p">' + escapeHtml(T('groupe_p', 'Each pays {price} with their own link.', vars)) + '</span>' +
            '<a class="cart-item__split" href="' + escapeHtml(lienGroupe(item)) + '">' + escapeHtml(T('groupe_b', 'Split it {count} ways →', vars)) + '</a>' +
        '</div>';
    }

    function lienGroupe(item) {
        var pe = Array.isArray(item.events) && item.events.length ? item.events : null;
        if (!pe) { try { pe = JSON.parse(sessionStorage.getItem('makena_pkg_events_' + item.ticketId) || 'null'); } catch (e) { pe = null; } }
        return '/groupe?nouveau=' + encodeURIComponent(item.ticketId) + '&n=' + Math.min(Number(item.quantity) || 2, 10) + (Array.isArray(pe) && pe.length ? '&pe=' + encodeURIComponent(pe.join(',')) : '');
    }

    /* prix rond sans « .00 » (cartes de proposition) */
    function fmtRond(cents, currency) {
        var t = fmt(cents, currency);
        return cents % 100 ? t : t.replace(/[.,]00(?=\D*$)/, '');
    }

    function fmt(cents, currency) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: (currency || 'usd').toUpperCase()
        }).format(cents / 100);
    }

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, function (char) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[char];
        });
    }

    // ── Package ticket IDs (mirrors backend isPackageTicket logic) ───────────
    var PACKAGE_IDS = new Set([
        'flex_trio_pass', 'five_elite_pass', 'weekend_pulse_pass', 'vip_infinite_pass',
        'dc_trio_pass', 'dc_five_event_pass', 'dc_party_pass', 'dc_full_fest_pass',
        'pt27_pass_3', 'pt27_pass_5', 'pt27_pass_all'
    ]);

    // ── Cart state (localStorage) ─────────────────────────────────────────────
    var CART_KEY = 'makena_cart';

    function getCart() {
        if (memoire) return memoire;
        try { var c = JSON.parse(localStorage.getItem(CART_KEY)); return Array.isArray(c) ? c.filter(function (l) { return l && l.ticketId; }) : []; } catch (e) { return []; }
    }

    var memoire = null; /* stockage refusé (navigation privée stricte) : panier gardé en mémoire */
    /* billets ajoutés sur une autre page : nom, prix et devise gardés dans le panier (le serveur recalcule le prix au paiement) */
    /* prix changé par un autre onglet : le total affiché est celui qui sera payé */
    addEventListener('storage', function (e) {
        if (e.key !== CART_KEY || !e.newValue) return;
        try {
            var avant = JSON.parse(e.oldValue || '[]') || [];
            (JSON.parse(e.newValue) || []).forEach(function (l) {
                var a = avant.find(function (x) { return x && l && x.ticketId === l.ticketId; });
                if (l && TICKETS[l.ticketId] && Number(l.price) > 0 && (!a || a.price !== l.price)) { TICKETS[l.ticketId].price = Number(l.price); if (typeof l.currency === 'string') TICKETS[l.ticketId].currency = l.currency; }
            });
            syncCartUI();
        } catch (err) { /* panier illisible : rien ne change */ }
    });
    function connaitre() { getCart().forEach(function (i) {
        if (i && !TICKETS[i.ticketId] && typeof i.name === 'string' && Number(i.price) > 0) {
            TICKETS[i.ticketId] = { name: i.name.slice(0, 120), price: Number(i.price), currency: typeof i.currency === 'string' ? i.currency : 'usd' };
        }
    }); }
    connaitre();
    function saveCart(cart) {
        try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); memoire = null; } catch (e) { memoire = cart; }
        syncCartUI();
        document.dispatchEvent(new CustomEvent('makena:cart'));
    }

    /* tunnel d'achat (PostHog) : prix des billets en centimes, envoyés en unités de la devise */
    function mesurer(nom, props) { try { if (window.mkMesure) window.mkMesure(nom, props); } catch (e) { /* la mesure ne casse jamais le panier */ } }
    function mesurerAjout(id, n, t) {
        mesurer('add_to_cart', { ticket: id, quantity: n, value: t && t.price ? Math.round(t.price * n) / 100 : 0, currency: (t && t.currency) || 'eur' });
    }

    var dernierAjout = null;
    function addToCart(ticketId, n, discret) {
        n = Math.max(1, Math.min(Number(n) || 1, 10));
        if (ticketAvailability[ticketId] && ticketAvailability[ticketId].soldOut) {
            alert('This event is sold out.');
            return;
        }

        var cart = getCart();
        var ticket = TICKETS[ticketId];
        var cartCurrency = getCartCurrency(cart);
        if (ticket && cartCurrency && ticket.currency !== cartCurrency) {
            alert('Please checkout tickets in one currency at a time.');
            return;
        }

        var existing = cart.find(function (i) { return i.ticketId === ticketId; });
        dernierAjout = ticketId;
        if (existing) { existing.quantity = Math.min(existing.quantity + n, 10); }
        else { cart.push(ticket ? { ticketId: ticketId, quantity: n, name: ticket.name, price: ticket.price, currency: ticket.currency } : { ticketId: ticketId, quantity: n }); }
        saveCart(cart);
        mesurerAjout(ticketId, n, ticket);
        if (!discret) openCartPanel(); /* discret : la page montre sa propre barre (programme d'une destination) */
        return true;
    }

    /* billet d'une soirée posé par la page (catalogue du serveur) : nom, prix et devise connus avant l'ajout */
    function addTicket(p) {
        if (!p || !p.id) return;
        if (!TICKETS[p.id]) TICKETS[p.id] = { name: String(p.name || p.id).slice(0, 120), price: Number(p.price) || 0, currency: p.currency || 'eur' };
        return addToCart(p.id, p.quantity, p.ouvrir === false);
    }

    /* paiement direct depuis la page d'une soirée, avec la quantité choisie */
    function buyTicket(id, n, p) {
        if (!id) return;
        if (p && !TICKETS[id]) TICKETS[id] = { name: String(p.name || id).slice(0, 120), price: Number(p.price) || 0, currency: p.currency || 'eur' };
        if (ticketAvailability[id] && ticketAvailability[id].soldOut) return;
        openCheckout(id, Math.max(1, Math.min(Number(n) || 1, 10)), null);
    }

    /* pass d'une page destination : nom, prix de la release en cours, et pour un pass au choix les soirées choisies
       (gardées dans la ligne du panier ; le serveur ne garde que les soirées du pass, dans sa limite) */
    function addPass(p) {
        if (!p || !p.id) return false;
        if (ticketAvailability[p.id] && ticketAvailability[p.id].soldOut) return false;
        var cart = getCart();
        var cartCurrency = getCartCurrency(cart.filter(function (i) { return i.ticketId !== p.id; }));
        if (cartCurrency && p.currency !== cartCurrency) { alert(p.erreurDevise || 'Please checkout tickets in one currency at a time.'); return false; }
        TICKETS[p.id] = { name: String(p.name).slice(0, 120), price: Number(p.price) || 0, currency: p.currency || 'eur' };
        PACKAGE_IDS.add(p.id);
        var existing = cart.find(function (i) { return i.ticketId === p.id; });
        var line = existing || { ticketId: p.id, quantity: 0 };
        line.name = TICKETS[p.id].name; line.price = TICKETS[p.id].price; line.currency = TICKETS[p.id].currency;
        if (Array.isArray(p.events)) {
            line.events = p.events.filter(function (x) { return typeof x === 'string'; }).slice(0, 20);
            line.detail = String(p.detail || '').slice(0, 200);
            line.quantity = Math.max(line.quantity, 1);
        } else {
            line.quantity = Math.min(line.quantity + 1, 10);
        }
        if (!existing) cart.push(line);
        saveCart(cart);
        mesurerAjout(p.id, 1, TICKETS[p.id]);
        openCartPanel();
        return true;
    }

    function setQty(ticketId, delta) {
        var cart = getCart();
        var item = cart.find(function (i) { return i.ticketId === ticketId; });
        if (!item) return;
        item.quantity = Math.max(1, Math.min(item.quantity + delta, 10));
        saveCart(cart);
    }

    function removeItem(ticketId) {
        saveCart(getCart().filter(function (i) { return i.ticketId !== ticketId; }));
    }

    function cartCount() {
        return getCart().reduce(function (s, i) { return s + i.quantity; }, 0);
    }

    function cartTotal() {
        return getCart().reduce(function (s, i) {
            var t = TICKETS[i.ticketId];
            return s + (t ? t.price * i.quantity : 0);
        }, 0);
    }

    function calcProcessingFee(subtotalCents) {
        if (!subtotalCents) return 0;
        return Math.ceil((subtotalCents + 30) / (1 - 0.029)) - subtotalCents;
    }

    function getCartCurrency(cart) {
        cart = cart || getCart();
        var firstTicket = cart.map(function (item) { return TICKETS[item.ticketId]; }).find(Boolean);
        return firstTicket ? firstTicket.currency : null;
    }

    function updateTicketPrice(ticketId, amount, currency) {
        if (TICKETS[ticketId] && Number.isFinite(amount)) {
            TICKETS[ticketId].price = amount;
            if (currency) TICKETS[ticketId].currency = currency;
        }
    }

    // ── Cart UI ───────────────────────────────────────────────────────────────
    function syncCartUI() {
        connaitre(); /* ajouté dans un autre onglet, ou page revenue par le bouton retour */
        var badge = document.getElementById('makena-cart-badge');
        if (badge) { var n = cartCount(); badge.textContent = n; badge.hidden = n === 0; }
        renderCartItems();
        renderMenuCart();
    }

    /* section panier en tête du menu (socle) : lignes, total ; masquée quand le panier est vide */
    function renderMenuCart() {
        var sec = document.getElementById('mk-mcart');
        if (!sec) return;
        var cart = getCart().filter(function (item) { return TICKETS[item.ticketId]; });
        sec.hidden = cart.length === 0;
        if (!cart.length) return;
        sec.querySelector('.mk-mcart-l').innerHTML = cart.map(function (item) {
            var t = TICKETS[item.ticketId];
            return '<li><span class="mk-mcart-nm" title="' + escapeHtml(t.name) + '">' + escapeHtml(t.name) + '</span><span class="mk-mcart-mt"><small>' + item.quantity + ' × ' + fmt(t.price, t.currency) + '</small><b>' + fmt(t.price * item.quantity, t.currency) + '</b></span></li>';
        }).join('');
        var n = cart.reduce(function (s, item) { return s + item.quantity; }, 0), nb = sec.querySelector('.mk-mcart-nb');
        if (nb) nb.textContent = T(n > 1 ? 'n_billets' : 'n_billet', n > 1 ? '{n} tickets' : '{n} ticket').replace('{n}', n);
        var sub = cartTotal();
        var applique = codeApplique(cart);
        sec.querySelector('.mk-mcart-tot b').textContent = fmt(applique ? applique.total : sub + calcProcessingFee(sub), getCartCurrency(cart));
    }

    /* propositions du panier : soirées en vente et pass des destinations (lus une fois, à la première ouverture) */
    var offres = null, offresP = null, ofVu = '', suggVu = '';
    function chargerOffres() {
        if (!offresP) offresP = fetch('/.netlify/functions/offres').then(function (r) { return r.ok ? r.json() : null; })
            .then(function (o) { if (!o || !Array.isArray(o.soirees)) throw new Error('offres'); offres = o; nomsActuels(); })
            .catch(function () { offres = { soirees: [], passes: [] }; offresP = null; /* relu à la prochaine ouverture */ });
        return offresP;
    }
    /* soirée ou pass renommés après l'ajout : la ligne du panier prend le nom actuel du site */
    function nomsActuels() {
        var nomDe = {};
        offres.soirees.concat(offres.passes || []).forEach(function (o) { if (o && o.id && o.nom) nomDe[o.id] = String(o.nom).slice(0, 120); });
        var cart = getCart(), change = false;
        cart.forEach(function (l) {
            var n = l && nomDe[l.ticketId];
            if (n && l.name !== n) { l.name = n; change = true; }
            if (n && TICKETS[l.ticketId]) TICKETS[l.ticketId].name = n;
        });
        if (change) saveCart(cart);
    }
    /* prix de la release en cours quand il est connu, sinon celui du catalogue */
    function prixVivant(o) {
        var a = ticketAvailability[o.id];
        return a && a.activeTier && Number.isFinite(a.activeTier.amount) ? a.activeTier.amount : o.prix;
    }
    function complet(id) { return !!(ticketAvailability[id] && ticketAvailability[id].soldOut); }

    /* Offre de pass (mêmes règles que la barre du programme) : plusieurs soirées d'une destination, 2 → le plus petit pass
       au-delà, 4 et plus → le plus grand ; une soirée à plusieurs → le plus petit pass au choix qui couvre les places.
       Proposé seulement quand le pass fait monter le panier et revient moins cher par place. */
    function offrePass(cart, g, soireeDe, devise) {
        var ls = cart.filter(function (i) { return soireeDe[i.ticketId] && soireeDe[i.ticketId].groupe === g; });
        if (!ls.length) return null;
        var k = ls.length, places = 0, gens = 0, total = 0;
        ls.forEach(function (i) { var q = Number(i.quantity) || 1; places += q; gens = Math.max(gens, q);
            total += (Number(i.price) || prixVivant(soireeDe[i.ticketId])) * q; });
        var ok = offres.passes.filter(function (o) {
            return o.groupe === g && !complet(o.id) && (!devise || o.devise === devise) && o.nombre > (o.choix ? places : k)
                && ls.every(function (i) { return o.soirees.indexOf(i.ticketId) >= 0; });
        }).sort(function (a, b) { return a.nombre - b.nombre; });
        var cible = k >= 2 ? (k >= 4 ? ok[ok.length - 1] : ok[0]) : places >= 2 ? ok.filter(function (o) { return o.choix; })[0] : null;
        if (!cible) return null;
        var prix = prixVivant(cible), fois = cible.choix ? 1 : gens, cout = prix * fois, unite = total / places;
        if (cout <= total || prix / cible.nombre >= unite) return null;
        var max = Math.max.apply(null, offres.passes.filter(function (o) { return o.groupe === g; }).map(function (o) { return o.nombre; }));
        return { o: cible, prix: prix, fois: fois, plus: cout - total, reste: cible.nombre - (cible.choix ? places : k), tout: cible.nombre === max && k >= 4,
            avant: Math.round(unite * cible.nombre / 100) * 100,
            events: [].concat.apply([], ls.map(function (i) { return Array(Number(i.quantity) || 1).fill(i.ticketId); })),
            retirer: ls.map(function (i) { return i.ticketId; }) };
    }

    /* Switch depuis le panier : sur la page du pass, même geste que la barre (feuille de choix ou ajout direct) ;
       ailleurs, la page du pass le reprend à l'arrivée. */
    var offreCourante = null;
    function basculer() {
        var r = offreCourante; if (!r) return;
        var detail = { pass: r.o.id, events: r.events, retirer: r.retirer, fois: r.fois };
        if (document.querySelector('#passes .pk-c[data-pass="' + r.o.id + '"]')) {
            closeCartPanel();
            document.dispatchEvent(new CustomEvent('mk:pass-switch', { detail: detail, cancelable: true }));
            return;
        }
        try { sessionStorage.setItem('mk_switch', JSON.stringify(detail)); } catch (e) { /* stockage refusé : la page des pass s'ouvre sans la reprise */ }
        location.href = r.o.href;
    }

    /* Ce qui va avec le panier : soirées de la même destination et de la même devise, jamais déjà dans le panier
       ni couvertes par un pass du panier ; panier vide : les prochaines soirées en vente. À partir de 2 soirées
       d'une destination sans pass, le pass de cette destination qui les couvre. */
    function propositions(cart) {
        if (!offres) return { soirees: [], pass: null, vide: !cart.length };
        var ids = {}, couvertes = {}, groupes = {}, nb = {}, avecPass = {};
        var devise = getCartCurrency(cart);
        var soireeDe = {}; offres.soirees.forEach(function (o) { soireeDe[o.id] = o; });
        var passDe = {}; offres.passes.forEach(function (o) { passDe[o.id] = o; });
        cart.forEach(function (i) {
            ids[i.ticketId] = 1;
            var pa = passDe[i.ticketId];
            if (pa) {
                groupes[pa.groupe] = 1; avecPass[pa.groupe] = 1;
                (pa.choix ? (Array.isArray(i.events) ? i.events : []) : pa.soirees).forEach(function (x) { couvertes[x] = 1; });
            }
            var so = soireeDe[i.ticketId];
            if (so && so.groupe) { groupes[so.groupe] = 1; nb[so.groupe] = (nb[so.groupe] || 0) + 1; }
        });
        var vide = !cart.length;
        var liste = offres.soirees.filter(function (o) {
            return !ids[o.id] && !couvertes[o.id] && !complet(o.id) && (vide || (groupes[o.groupe] && (!devise || o.devise === devise)));
        }).slice(0, vide ? 4 : 3);
        var pass = null;
        Object.keys(nb).forEach(function (g) { if (!pass && !avecPass[g]) pass = offrePass(cart, g, soireeDe, devise); });
        return { soirees: liste, pass: pass, vide: vide };
    }

    function ajoutRapide(id) {
        var o = offres && offres.soirees.find(function (x) { return x.id === id; });
        if (!o) return;
        addTicket({ id: o.id, name: o.nom, price: prixVivant(o), currency: o.devise });
    }

    function htmlPropositions(cart) {
        var r = propositions(cart);
        var out = '';
        offreCourante = r.pass;
        if (r.pass) {
            var x = r.pass, f = function (c) { return fmtRond(c, x.o.devise); };
            var tete = x.tout ? T('offre_tout', 'All {n} parties for {diff} more.', { n: x.o.nombre, diff: f(x.plus) })
                : x.reste === 1 ? T('offre_1', 'One more party for {diff}.', { diff: f(x.plus) }) : T('offre_n', '{n} more parties for {diff}.', { n: x.reste, diff: f(x.plus) });
            var v = { name: x.o.nom, n: x.o.nombre, price: f(x.prix), was: f(x.avant) };
            /* nouvelle proposition : elle arrive en fondu (une fois, pas à chaque mise à jour du panier) */
            var ofNeuf = x.o.id !== ofVu; ofVu = x.o.id;
            out += '<div class="cart-of' + (ofNeuf ? ' mk-entre' : '') + '"><p><b>' + escapeHtml(tete) + '</b> ' + escapeHtml(x.avant > x.prix ? T('offre_detail', '{name}: {n} parties, {price} instead of {was}', v) : T('offre_detail_court', '{name}: {n} parties, {price}', v)) + '</p>' +
                '<button type="button" class="cart-of__b" data-mk-ev="cart_switch">' + escapeHtml(T('offre_switch', 'Switch to pass')) + '</button></div>';
        }
        if (!r.pass) ofVu = '';
        var suggCle = r.soirees.map(function (o) { return o.id; }).join(' '), suggNeuf = suggCle !== suggVu; suggVu = suggCle;
        if (r.soirees.length) {
            out += '<section class="cart-sugg" aria-labelledby="cart-sugg-t"><h3 id="cart-sugg-t">' + escapeHtml(r.vide ? T('sugg_vide', 'Lock in today’s price') : T('sugg', 'Complete your week')) + '</h3><ul>' +
                r.soirees.map(function (o, k) {
                    return '<li class="cart-s' + (suggNeuf ? ' mk-entre" style="--mk-i:' + (k + 1) : '') + '"><a class="cart-s__l" href="' + escapeHtml(o.href) + '">' +
                        (o.image ? '<img src="' + escapeHtml(o.image) + '" alt="" width="400" height="200" loading="lazy" decoding="async">' : '<span class="cart-s__ph" aria-hidden="true"></span>') +
                        '<span class="cart-s__t"><b>' + escapeHtml(o.nom) + '</b><small>' + escapeHtml(o.quand) + ' · ' + escapeHtml(fmt(prixVivant(o), o.devise)) + '</small></span></a>' +
                        '<button type="button" class="cart-s__add" data-add="' + escapeHtml(o.id) + '" aria-label="' + escapeHtml(T('ajouter', 'Add {name} to cart', { name: o.nom })) + '"><span aria-hidden="true">+</span></button></li>';
                }).join('') + '</ul></section>';
        }
        return out;
    }

    function renderCartItems() {
        var list = document.getElementById('makena-cart-items');
        var footer = document.getElementById('makena-cart-footer');
        if (!list) return;
        /* la liste est redessinée : au clavier, le focus revient sur le même bouton de la même ligne */
        var actif = document.activeElement, tenu = !actif || !list.contains(actif) ? null : actif.dataset.add ? { id: actif.dataset.add, action: 'inc' } : actif.dataset.id ? { id: actif.dataset.id, action: actif.dataset.action } : null;
        var refocus = function () {
            if (!tenu) return;
            var memes = Array.prototype.filter.call(list.querySelectorAll('button[data-id]'), function (x) { return x.dataset.id === tenu.id && x.dataset.action === tenu.action; });
            var vers = memes[0] || list.querySelector('.cart-item__remove, .cart-panel__voir');
            if (vers) vers.focus({ preventScroll: true });
        };
        var cart = getCart();
        var compte = document.getElementById('makena-cart-count');
        var nombre = cart.reduce(function (n, i) { return n + (Number(i.quantity) || 0); }, 0);
        if (compte) compte.textContent = nombre ? T(nombre > 1 ? 'n_articles' : 'un_article', nombre > 1 ? '{n} items' : '1 item', { n: nombre }) : '';

        if (cart.length === 0) {
            list.innerHTML = htmlAvisRetrait() + '<p class="cart-panel__empty">' + escapeHtml(T('vide', 'Your night starts here.')) + '<br>' + escapeHtml(T('vide_texte', 'Each release sells out, and the next one costs more.')) + '</p>' +
                htmlPropositions(cart) +
                '<a class="btn btn-primary cart-panel__checkout-btn cart-panel__voir" href="/#events">' + escapeHtml(T('voir', 'See events on sale')) + '</a>';
            if (footer) footer.hidden = true;
            refocus();
            return;
        }
        if (footer) footer.hidden = false;

        list.innerHTML = htmlAvisRetrait() + cart.map(function (item) {
            var t = TICKETS[item.ticketId];
            var id = escapeHtml(item.ticketId);
            /* billet retiré de la vente ou inconnu : la ligne reste visible pour pouvoir l'enlever, elle ne compte pas dans le total */
            if (!t) return '<div class="cart-item cart-item--absent" data-id="' + id + '">' +
                '<div class="cart-item__info"><span class="cart-item__name">' + escapeHtml(T('absent', 'This ticket is no longer available')) + '</span>' +
                '<span class="cart-item__price">' + escapeHtml(T('absent_texte', 'Remove it to continue.')) + '</span></div>' +
                '<button class="cart-item__remove" data-id="' + id + '" aria-label="' + escapeHtml(T('retirer_absent', 'Remove unavailable ticket')) + '">×</button></div>';
            return '<div class="cart-item' + (item.ticketId === dernierAjout ? ' cart-item--new' : '') + '" data-id="' + id + '">' +
                '<div class="cart-item__info">' +
                    '<span class="cart-item__name" title="' + escapeHtml(t.name) + '">' + escapeHtml(t.name) + '</span>' +
                    (item.detail ? '<span class="cart-item__detail">' + escapeHtml(item.detail) + '</span>' : '') +
                    '<span class="cart-item__price">' + escapeHtml(T('chacun', '{price} each', { price: fmt(t.price, t.currency) })) + '</span>' +
                '</div>' +
                '<button class="cart-item__remove" data-id="' + id + '" aria-label="' + escapeHtml(T('retirer', 'Remove {name}', { name: t.name })) + '">×</button>' +
                '<div class="cart-item__controls">' +
                    '<button class="cart-item__qty-btn" data-action="dec" data-id="' + id + '" aria-label="' + escapeHtml(T('moins', 'Decrease')) + '">−</button>' +
                    '<span class="cart-item__qty">' + item.quantity + '</span>' +
                    '<button class="cart-item__qty-btn" data-action="inc" data-id="' + id + '" aria-label="' + escapeHtml(T('plus', 'Increase')) + '">+</button>' +
                '</div>' +
                '<span class="cart-item__total">' + fmt(t.price * item.quantity, t.currency) + '</span>' +
                (item.quantity >= 2 ? htmlGroupe(item, t) : '') +
            '</div>';
        }).join('') + htmlPropositions(cart);
        dernierAjout = null;
        refocus();

        var subtotal = cartTotal();
        var currency = getCartCurrency(cart);
        var applique = codeApplique(cart);
        var fee = applique ? applique.frais : calcProcessingFee(subtotal);
        var montant = applique ? applique.total : subtotal + fee;
        var totalEl = document.getElementById('makena-cart-total');
        if (totalEl) totalEl.textContent = fmt(montant, currency);
        var feeEl = document.getElementById('makena-cart-fee');
        if (feeEl) feeEl.textContent = fmt(fee, currency);
        var remEl = document.getElementById('makena-cart-remise');
        if (remEl) {
            var avecRemise = !!(applique && applique.remise > 0);
            voir(remEl, avecRemise);
            if (avecRemise) {
                document.getElementById('makena-cart-remise-l').textContent = T('code_ligne', 'Code {code}', { code: applique.code });
                document.getElementById('makena-cart-remise-v').textContent = '−' + fmt(applique.remise, currency);
            }
        }
        if (codeOk && !applique && cart.length && codeOk.demande !== cleCode(cart)) appliquerCode(codeOk.code);
        codeDuLien(cart);

        /* panier « satisfaisant » (deux billets ou plus, ou un pass) : le bouton de paiement s'anime et se glisse */
        var pret = nombre >= 2 || cart.some(function (item) { return PACKAGE_IDS.has(item.ticketId); });
        var go = document.getElementById('makena-cart-checkout');
        if (go) {
            go.classList.toggle('cart-go--ready', pret);
            var l = go.querySelector('.cart-go__l');
            if (l) l.textContent = T('payer_total', 'Checkout · {total}', { total: fmt(montant, currency) });
        }
        var aide = document.getElementById('makena-cart-aide');
        voir(aide, pret);

        demanderFois(cart);

    }

    /* Paiement en plusieurs fois : proposé seulement si chaque billet du panier l'a (réglé dans l'admin, Billets et prix).
       Le serveur calcule l'échéancier ; « Pay in full » reste choisi par défaut. */
    var fois = { cle: '', plan: null, minuterie: 0, voulu: false };
    function demanderFois(cart) {
        /* code accepté : l'échéancier part du total remisé, celui du paiement */
        var applique = codeApplique(cart), total = applique ? applique.total : 0;
        var cle = JSON.stringify([total, cart.map(function (i) { return [i.ticketId, i.quantity]; })]);
        if (cle === fois.cle) { afficherFois(); return; }
        fois.voulu = fois.voulu || foisChoisi(); /* « Pay in N » choisi : il le reste quand l'échéancier change */
        fois.cle = cle; fois.plan = null; afficherFois();
        clearTimeout(fois.minuterie);
        if (!cart.length) return;
        fois.minuterie = setTimeout(function () {
            fetch('/.netlify/functions/paiement-fois-apercu', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: cart.map(function (i) { return { ticketId: i.ticketId, quantity: i.quantity }; }), total: total || undefined }) })
                .then(function (r) { if (!r.ok) throw new Error('apercu'); return r.json(); })
                .then(function (d) {
                    if (fois.cle !== cle) return;
                    fois.plan = d && d.offert ? d : null;
                    var r = fois.plan && fois.voulu && document.querySelector('#makena-cart-fois input[value="1"]');
                    if (r) r.checked = true;
                    fois.voulu = false; afficherFois();
                })
                .catch(function () { if (fois.cle === cle) fois.cle = ''; /* redemandé au prochain affichage du panier */ });
        }, 250);
    }
    function dateCourte(iso) {
        try { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); } catch (e) { return iso; }
    }
    function foisChoisi() {
        var r = document.querySelector('#makena-cart-fois input[value="1"]');
        return !!(fois.plan && r && r.checked);
    }
    function afficherFois() {
        var bloc = document.getElementById('makena-cart-fois');
        if (!bloc) return;
        var plan = fois.plan;
        voir(bloc, !!plan);
        if (!plan) { var plein = bloc.querySelector('input[value="0"]'); if (plein) plein.checked = true; return; }
        document.getElementById('makena-fois-plein').textContent = fmt(plan.total, plan.devise);
        document.getElementById('makena-fois-n').textContent = T('fois_n', 'Pay in {n}', { n: plan.fois });
        document.getElementById('makena-fois-auj').textContent = T('fois_auj', '{amount} today', { amount: fmt(plan.acompte, plan.devise) });
        var ech = document.getElementById('makena-fois-ech');
        ech.innerHTML = '<li><span>' + escapeHtml(T('fois_aujourdhui', 'Today')) + '</span><b>' + escapeHtml(fmt(plan.acompte, plan.devise)) + '</b></li>' +
            plan.echeances.map(function (e) { return '<li><span>' + escapeHtml(dateCourte(e.date)) + '</span><b>' + escapeHtml(fmt(e.montant, plan.devise)) + '</b></li>'; }).join('');
        voir(ech, foisChoisi());
        var go = document.getElementById('makena-cart-checkout');
        var l = go && go.querySelector('.cart-go__l');
        if (l) l.textContent = foisChoisi() ? T('payer_total', 'Checkout · {total}', { total: fmt(plan.acompte, plan.devise) }) : T('payer_total', 'Checkout · {total}', { total: fmt(plan.total, plan.devise) });
    }

    function renderTicketTierSummary(button, availability) {
        var actions = button.closest('.ticket-actions');
        if (!actions || actions.querySelector('.ticket-tier-summary')) return;

        var summary = document.createElement('div');
        summary.className = 'ticket-tier-summary';
        actions.parentNode.insertBefore(summary, actions);

        summary.innerHTML = availability.tiers.map(function (tier) {
            var status = '';
            if (tier.soldOut) status = '<span class="ticket-tier-summary__status">' + (tier.termine ? 'Ended' : 'Sold out') + '</span>';
            else if (tier.lowInventory) status = '<span class="ticket-tier-summary__status ticket-tier-summary__status--low">Almost sold out</span>';
            else if (tier.active) status = '<span class="ticket-tier-summary__status ticket-tier-summary__status--active">Available now</span>';

            return '<div class="ticket-tier-summary__row' + (tier.soldOut ? ' is-sold-out' : '') + (tier.active ? ' is-active' : '') + '">' +
                '<span>' + escapeHtml(tier.name) + '</span>' +
                '<strong>' + fmt(tier.amount, tier.currency) + '</strong>' +
                status +
            '</div>';
        }).join('');
    }

    function applyAvailabilityToButtons() {
        document.querySelectorAll('.stripe-ticket-button').forEach(function (button) {
            var ticketId = button.dataset.ticketId;
            var availability = ticketAvailability[ticketId];
            if (!availability) return;

            if (availability.activeTier) {
                updateTicketPrice(ticketId, availability.activeTier.amount, availability.activeTier.currency);
                button.textContent = (button.dataset.libelle || 'Buy Now') + ' · ' + fmt(availability.activeTier.amount, availability.activeTier.currency);
            }

            if (availability.soldOut) {
                button.disabled = true;
                button.textContent = availability.fini ? 'Ended' : 'Sold Out';
                var addBtn = button.parentNode.querySelector('.btn-cart');
                if (addBtn) addBtn.disabled = true;
            }

            renderTicketTierSummary(button, availability);
        });
        syncCartUI();
    }

    async function loadTicketAvailability(neuf) {
        try {
            var data = window.MK && window.MK.dispo ? await window.MK.dispo(neuf === true) : await fetch('/.netlify/functions/ticket-availability').then(function (r) { return r.ok ? r.json() : null; });
            if (!data) throw new Error('Unable to load ticket availability.');

            ticketAvailability = {};
            (data.events || []).forEach(function (eventAvailability) {
                ticketAvailability[eventAvailability.ticketId] = eventAvailability;
            });
            prixActuels();
            applyAvailabilityToButtons();
            retirerComplets();
        } catch (error) {
            console.warn('Ticket availability unavailable:', error.message || error);
        }
    }

    /* release changée depuis l'ajout : la ligne prend le prix d'aujourd'hui, celui que Stripe demandera */
    function prixActuels() {
        var cart = getCart(), change = false;
        cart.forEach(function (l) {
            var a = l && ticketAvailability[l.ticketId], r = a && a.activeTier;
            if (!r || !Number.isFinite(r.amount)) return;
            updateTicketPrice(l.ticketId, r.amount, r.currency);
            if (l.price === r.amount && (!r.currency || l.currency === r.currency)) return;
            l.price = r.amount; if (r.currency) l.currency = r.currency; change = true;
        });
        if (change) saveCart(cart);
    }

    /* Billet complet, ou qui ne se vend plus (page fermée) : retiré du panier tout seul, et le panier dit lequel (message lu jusqu'à sa fermeture). */
    var avisRetrait = '';
    function retirerComplets() {
        var cart = getCart();
        var ferme = function (i) { var a = ticketAvailability[i.ticketId]; return !!(a && (a.ferme || a.fini)); };
        var plein = function (i) { return !ferme(i) && complet(i.ticketId); };
        var restants = cart.filter(function (i) { return !ferme(i) && !plein(i); });
        if (restants.length === cart.length) return;
        var noms = function (f) { return cart.filter(f).map(function (i) { return (TICKETS[i.ticketId] && TICKETS[i.ticketId].name) || i.name || i.ticketId; }).join(', '); };
        avisRetrait = [noms(plein) && T('retire_complet', '{names} sold out and was removed from your cart.', { names: noms(plein) }),
            noms(ferme) && T('retire_ferme', '{names} is no longer on sale and was removed from your cart.', { names: noms(ferme) })].filter(Boolean).join(' ');
        saveCart(restants);
        renderCartItems();
    }
    function htmlAvisRetrait() {
        return avisRetrait ? '<p class="cart-panel__retire" role="status" data-panier-retire>' + escapeHtml(avisRetrait) + '</p>' : '';
    }

    function buildCartPanel() {
        var panel = document.createElement('div');
        panel.id = 'makena-cart-panel';
        panel.className = 'cart-panel';
        panel.innerHTML =
            '<div class="cart-panel__header">' +
                '<h2 class="cart-panel__title">' + escapeHtml(T('titre', 'Your cart')) + '</h2>' +
                '<span class="cart-panel__count" id="makena-cart-count"></span>' +
                '<button class="cart-panel__close" id="makena-cart-close" aria-label="' + escapeHtml(T('fermer', 'Close cart')) + '">×</button>' +
            '</div>' +
            '<div class="cart-panel__items" id="makena-cart-items"></div>' +
            '<div class="cart-panel__footer" id="makena-cart-footer" hidden>' +
                '<div class="cart-panel__total-row cart-panel__total-row--frais"><span>' + escapeHtml(T('frais', 'Processing fee')) + '</span><span id="makena-cart-fee">—</span></div>' +
                '<div class="cart-panel__total-row cart-panel__total-row--frais cart-panel__total-row--remise" id="makena-cart-remise" hidden><span id="makena-cart-remise-l"></span><span id="makena-cart-remise-v"></span></div>' +
                '<div class="cart-panel__total-row"><span>' + escapeHtml(T('total', 'Total')) + '</span><span id="makena-cart-total">$0.00</span></div>' +
                '<fieldset class="cart-fois" id="makena-cart-fois" hidden>' +
                    '<legend class="cart-panel__referral-label">' + escapeHtml(T('fois_titre', 'How do you want to pay?')) + '</legend>' +
                    '<label class="cart-fois__o"><input type="radio" name="makena-fois" value="0" checked><span>' + escapeHtml(T('fois_plein', 'Pay in full')) + '</span><b id="makena-fois-plein"></b></label>' +
                    '<label class="cart-fois__o"><input type="radio" name="makena-fois" value="1"><span id="makena-fois-n"></span><b id="makena-fois-auj"></b></label>' +
                    '<ol class="cart-fois__ech" id="makena-fois-ech" hidden></ol>' +
                '</fieldset>' +
                '<div class="cart-panel__referral" id="makena-referral-section">' +
                    '<label class="cart-panel__referral-label" for="makena-referral-code">' + escapeHtml(T('code_promo', 'Promo or referral code')) + '</label>' +
                    '<div class="cart-code">' +
                        '<input type="text" id="makena-referral-code" class="cart-panel__referral-input" placeholder="' + escapeHtml(T('code_option', 'Optional')) + '" maxlength="50" autocapitalize="characters" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-describedby="makena-promo-err makena-code-ok">' +
                        '<button type="button" class="cart-code__b" id="makena-code-appliquer">' + escapeHtml(T('code_appliquer', 'Apply')) + '</button>' +
                    '</div>' +
                    '<p class="cart-panel__referral-ok" id="makena-code-ok" role="status" hidden></p>' +
                    '<p class="cart-panel__referral-err" id="makena-promo-err" role="alert" hidden></p>' +
                '</div>' +
                '<label class="cart-actus" for="makena-sans-actus"><input type="checkbox" id="makena-sans-actus"><span>' + escapeHtml(T('sans_actus', "I don't want MAKENA news by e-mail")) + '</span></label>' +
                '<button type="button" class="btn btn-primary cart-panel__checkout-btn" id="makena-cart-checkout"><span class="cart-go__l">' + escapeHtml(T('payer', 'Checkout')) + '</span><span class="cart-go__f" aria-hidden="true">→</span></button>' +
                '<p class="cart-go__aide" id="makena-cart-aide" hidden>' + escapeHtml(T('glisser', 'Slide right or tap to pay')) + '</p>' +
            '</div>';
        document.body.appendChild(panel);

        var overlay = document.createElement('div');
        overlay.id = 'makena-cart-overlay';
        overlay.className = 'cart-overlay';
        document.body.appendChild(overlay);

        document.getElementById('makena-cart-close').addEventListener('click', closeCartPanel);
        var champCode = document.getElementById('makena-referral-code');
        champCode.addEventListener('input', function () { montrerErreurCode(''); });
        champCode.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (!codeOk) appliquerCode(champCode.value); } });
        document.getElementById('makena-code-appliquer').addEventListener('click', function () { if (codeOk) retirerCode(); else appliquerCode(champCode.value); });
        document.getElementById('makena-cart-fois').addEventListener('change', afficherFois);
        overlay.addEventListener('click', closeCartPanel);

        panel.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-action]');
            if (btn) {
                if (btn.dataset.action === 'inc') setQty(btn.dataset.id, 1);
                if (btn.dataset.action === 'dec') setQty(btn.dataset.id, -1);
            }
            var rem = e.target.closest('.cart-item__remove');
            if (rem) removeItem(rem.dataset.id);
            if (e.target.closest('.cart-of__b')) basculer();
            var plus = e.target.closest('[data-add]');
            if (plus) ajoutRapide(plus.dataset.add);
        });

        var go = document.getElementById('makena-cart-checkout'), gx = null, glisse = 0;
        function payer() { var items = getCart(); if (!items.length) return; closeCartPanel(); openCheckout(null, null, items); }
        go.addEventListener('click', function () { if (Date.now() - glisse < 500) return; payer(); });
        /* glisser le bouton de gauche à droite valide, comme un clic ; relâché trop tôt, il revient */
        go.addEventListener('pointerdown', function (e) { gx = e.clientX; go.style.transition = 'none'; });
        go.addEventListener('pointermove', function (e) { if (gx === null) return; var dx = Math.max(0, e.clientX - gx); go.style.setProperty('--gx', Math.min(dx, go.offsetWidth * .45) + 'px'); });
        function lacher(e) { if (gx === null) return; var dx = e.clientX - gx; gx = null; go.style.transition = ''; go.style.setProperty('--gx', '0px');
            if (dx > 60) { glisse = Date.now(); payer(); } }
        go.addEventListener('pointerup', lacher);
        go.addEventListener('pointercancel', function () { gx = null; go.style.transition = ''; go.style.setProperty('--gx', '0px'); });
        go.addEventListener('dragstart', function (e) { e.preventDefault(); });
    }

    /* panneau et fenêtre de paiement : dialogue modal (page inerte, focus dedans, rendu au bouton d'origine) */
    var retourFocus = null, couches = 0;
    function ouvrirCouche(el, etiquette, boutonFermer) {
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', etiquette);
        if (!couches && !retourFocus) retourFocus = document.activeElement;
        couches++;
        var page = document.getElementById('mk-page');
        if (page) page.inert = true;
        if (boutonFermer) boutonFermer.focus({ preventScroll: true });
    }
    function fermerCouche() {
        couches = Math.max(0, couches - 1);
        if (couches) return;
        var page = document.getElementById('mk-page');
        if (page) page.inert = false;
        if (retourFocus && document.contains(retourFocus)) retourFocus.focus({ preventScroll: true });
        retourFocus = null;
    }

    function openCartPanel() {
        if (!document.getElementById('makena-cart-panel')) buildCartPanel();
        renderCartItems();
        var panel = document.getElementById('makena-cart-panel');
        if (panel.classList.contains('cart-panel--open')) return;
        if (window.MK && window.MK.pousser) window.MK.pousser(true);
        panel.classList.add('cart-panel--open');
        document.getElementById('makena-cart-overlay').classList.add('cart-overlay--open');
        chargerOffres().then(function () { if (panel.classList.contains('cart-panel--open')) renderCartItems(); });
        document.body.classList.add('checkout-modal-open');
        ouvrirCouche(panel, 'Your cart', document.getElementById('makena-cart-close'));
    }

    function closeCartPanel() {
        avisRetrait = '';
        var p = document.getElementById('makena-cart-panel');
        var o = document.getElementById('makena-cart-overlay');
        if (!p || !p.classList.contains('cart-panel--open')) return;
        p.classList.remove('cart-panel--open');
        if (o) o.classList.remove('cart-overlay--open');
        if (window.MK && window.MK.pousser) window.MK.pousser(false);
        document.body.classList.remove('checkout-modal-open');
        fermerCouche();
    }

    // ── Navbar cart icon ──────────────────────────────────────────────────────
    var navLinks = document.querySelector('.nav-links');
    if (navLinks) {
        var li = document.createElement('li');
        li.innerHTML =
            '<button class="cart-nav-btn" id="makena-cart-nav-btn" aria-label="View cart">' +
                '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/>' +
                    '<line x1="3" y1="6" x2="21" y2="6"/>' +
                    '<path d="M16 10a4 4 0 01-8 0"/>' +
                '</svg>' +
                '<span class="cart-badge" id="makena-cart-badge" hidden>0</span>' +
            '</button>';
        navLinks.appendChild(li);
        li.querySelector('#makena-cart-nav-btn').addEventListener('click', openCartPanel);
    }

    // ── Embedded Stripe checkout modal ────────────────────────────────────────
    var stripeInstance = null;
    var embeddedCheckout = null;

    function buildCheckoutModal() {
        var modal = document.createElement('div');
        modal.id = 'makena-checkout-modal';
        modal.className = 'checkout-modal';
        modal.innerHTML =
            '<div class="checkout-modal__backdrop"></div>' +
            '<div class="checkout-modal__dialog"><div class="bp">' +
                '<div data-bp-sous></div>' +
                '<button type="button" class="checkout-modal__close bp-x" aria-label="' + escapeHtml(T('billet_fermer', 'Close checkout')) + '">×</button>' +
                '<div class="bp-tout"><div class="bp-haut"></div>' +
                    '<div class="bp-corps"><div id="makena-checkout-container" class="checkout-modal__container"></div></div>' +
                    '<div class="bp-bas"></div></div>' +
            '</div></div>';
        document.body.appendChild(modal);
        /* le second clic d'un double-clic sur « Buy Now » tombe sur le fond : on l'ignore juste après l'ouverture */
        modal.addEventListener('click', function (e) {
            if (!e.target.matches('.checkout-modal__backdrop, .checkout-modal__dialog, .bp') || Date.now() - checkoutOpenedAt < 600) return;
            closeCheckoutModal();
        });
        modal.querySelector('.checkout-modal__close').addEventListener('click', closeCheckoutModal);
    }

    /* ── Le billet : la fenêtre entière (affiches, formulaire, talon) dit ce qu'on achète ──
       Tout vient du panier et des offres du site ; offres injoignables : billet sans affiche, le paiement s'ouvre pareil. */
    function themeActuel() {
        var t = document.documentElement.getAttribute('data-theme');
        return t === 'dark' || t === 'light' ? t : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    function lireSession(cle) { try { return JSON.parse(sessionStorage.getItem(cle) || 'null'); } catch (e) { return null; } }
    function groupeDuPass(item) { var g = lireSession('makena_pkg_group_' + item.ticketId); return g && g.group_mode ? g : null; }
    function soireesDuPass(item) {
        var l = Array.isArray(item.events) && item.events.length ? item.events : lireSession('makena_pkg_events_' + item.ticketId);
        return Array.isArray(l) ? l : [];
    }
    function resumeBillet(lignes) {
        var o = offres || {}, sDe = {}, pDe = {};
        (o.soirees || []).forEach(function (x) { sDe[x.id] = x; });
        (o.passes || []).forEach(function (x) { pDe[x.id] = x; });
        var ids = [], entrees = 0, codes = 0, passes = [], or = false, inconnu = false;
        lignes.forEach(function (l) {
            var n = Math.max(1, Number(l.quantity) || 1), p = pDe[l.ticketId];
            if (!p && !PACKAGE_IDS.has(l.ticketId)) { ids.push(l.ticketId); entrees += n; codes += n; return; }
            var g = groupeDuPass(l), tout = p && !p.choix, liste = g && g.group_event_id ? [g.group_event_id] : tout ? p.soirees : soireesDuPass(l);
            passes.push((TICKETS[l.ticketId] || l).name || (p && p.nom) || '');
            ids = ids.concat(liste);
            codes += tout ? n : 2;
            if (tout) or = true;
            if (!liste.length) inconnu = true;
        });
        ids = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
        var soirees = ids.map(function (id) { return sDe[id]; }).filter(Boolean).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
        var groupes = soirees.map(function (x) { return x.groupe; }).filter(function (x, i, t) { return t.indexOf(x) === i; });
        var lieux = groupes.map(function (g) { return (o.lieux || []).find(function (x) { return x.groupe === g; }); }).filter(Boolean);
        return { soirees: soirees, passes: passes, or: or, codes: codes, distinctes: ids.length,
            nombre: passes.length ? (inconnu ? '' : T(ids.length === 1 ? 'n_billet' : 'billet_soirees', ids.length === 1 ? '{n} ticket' : '{n} parties', { n: ids.length })) : T(entrees === 1 ? 'n_billet' : 'n_billets', entrees === 1 ? '{n} ticket' : '{n} tickets', { n: entrees }),
            nom: (passes.length ? passes : lignes.map(function (l) { return (TICKETS[l.ticketId] || l).name || ''; })).filter(Boolean).slice(0, 3).join(' + '),
            quand: !soirees.length ? '' : soirees[0].quand === soirees[soirees.length - 1].quand ? soirees[0].quand : soirees[0].quand + ' ' + T('billet_au', 'to') + ' ' + soirees[soirees.length - 1].quand,
            ou: lieux.map(function (x) { return lieux.length === 1 && x.pays ? x.ville + ', ' + x.pays : x.ville; }).join(' + ') || (soirees[0] && soirees[0].ville) || '',
            photo: lieux[0] && lieux[0].photo || '',
            garde: passes.length ? T('billet_garde_pass', 'Your spots are held for 30 minutes.') : entrees === 1 ? T('billet_garde', 'Your ticket is held for 30 minutes.') : T('billet_gardes', 'Your {n} tickets are held for 30 minutes.', { n: entrees }) };
    }
    /* affiche chargée dans l'admin : servie à 800 px ; service d'images absent : l'original */
    function imageAffiche(s) {
        var i = document.createElement('img');
        i.alt = s.nom; i.width = 900; i.height = 300; i.decoding = 'async';
        i.onerror = function () { if (i.src !== s.image && /\.netlify\/images/.test(i.src)) i.src = s.image; else i.remove(); };
        i.src = /^https:\/\//.test(s.image) && !/\.(svg|gif)$/i.test(s.image) ? '/.netlify/images?url=' + encodeURIComponent(s.image) + '&w=800' : s.image;
        return i;
    }
    function balise(nom, classe, texte) { var e = document.createElement(nom); if (classe) e.className = classe; if (texte) e.textContent = texte; return e; }
    function dessinerBillet(lignes, attente) {
        var modal = document.getElementById('makena-checkout-modal'), bp = modal.querySelector('.bp'), r = resumeBillet(lignes), reg = (offres && offres.fenetre) || {};
        bp.classList.toggle('bp--or', r.or);
        var sous = modal.querySelector('[data-bp-sous]'), nb = reg.liasse === false ? 0 : Math.min(3, Math.max(1, r.distinctes - 1));
        sous.replaceChildren.apply(sous, Array.from({ length: nb }, function (_, i) { var e = balise('i', 'bp-sous'); e.style.setProperty('--i', i + 1); return e; }));
        var affiches = reg.affiches === false ? [] : r.soirees.filter(function (s) { return s.image; }), haut = modal.querySelector('.bp-haut'), morceaux = [];
        if (r.passes.length || (!affiches.length && !attente)) {
            var tete = balise('div', 'bp-tete'); tete.append(balise('span', '', r.quand), balise('b', 'bp-titre', r.nom)); morceaux.push(tete);
        }
        if (affiches.length || attente) {
            var rail = balise('div', 'bp-rail' + (affiches.length > 4 ? ' bp-rail--deux' : '') + (affiches.length === 1 || attente ? ' bp-rail--une' : ''));
            if (attente) rail.append(balise('span', 'bp-att'));
            else { rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', T('billet_affiches', 'Your parties')); rail.append.apply(rail, affiches.map(imageAffiche)); }
            morceaux.push(rail);
        }
        var photo = balise('div', 'bp-photo' + (affiches.length || attente ? '' : ' bp-photo--seule'));
        if (r.photo) photo.style.backgroundImage = 'url("' + encodeURI(decodeURI(r.photo)).replace(/"/g, '%22') + '")'; else photo.classList.add('bp-photo--vide');
        var infos = balise('div', 'bp-infos'), g = balise('div'), seule = !r.passes.length && r.distinctes === 1;
        g.append(balise('b', '', seule && affiches.length ? r.nom : r.ou || r.nom));
        [r.passes.length || !affiches.length ? '' : r.quand, seule && affiches.length ? r.ou : '', r.codes > 1 ? T('billet_qrs', 'QR codes sent by email') : T('billet_qr', 'QR code sent by email')].filter(Boolean).forEach(function (x) { g.append(balise('span', '', x)); });
        infos.append(g);
        morceaux.push(photo, infos);
        haut.replaceChildren.apply(haut, morceaux);
        var bas = modal.querySelector('.bp-bas'), pret = !!bas.querySelector('.bp-garde--oui'), cb = balise('span', 'bp-cb'); cb.setAttribute('aria-hidden', 'true');
        bas.replaceChildren(cb, balise('b', 'bp-n', r.nombre || r.nom), balise('p', 'bp-garde' + (pret ? ' bp-garde--oui' : ''), r.garde));
    }
    function ouvrirBillet(lignes) {
        var garde = document.querySelector('.bp-garde'); if (garde) garde.classList.remove('bp-garde--oui');
        document.querySelector('.bp-corps').removeAttribute('data-forme');
        dessinerBillet(lignes, !offres);
        if (!offres) chargerOffres().then(function () { dessinerBillet(lignes, false); });
    }

    var sortie = 0;
    var essai = 0, essaiGarde = 0; /* numéro du paiement affiché : une réponse arrivée après une fermeture ou un nouvel essai est ignorée */
    function closeCheckoutModal() {
        var modal = document.getElementById('makena-checkout-modal');
        if (!modal || !modal.classList.contains('checkout-modal--open') || modal.classList.contains('checkout-modal--sort')) return;
        /* la fenêtre redescend avant de disparaître (tout de suite en mouvement réduit) */
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) modal.classList.remove('checkout-modal--open');
        else {
            modal.classList.add('checkout-modal--sort');
            sortie = setTimeout(function () { modal.classList.remove('checkout-modal--open', 'checkout-modal--sort'); sortie = 0; }, 340);
        }
        essai++;
        fermerCouche();
        document.body.classList.remove('checkout-modal-open');
        if (embeddedCheckout) { embeddedCheckout.destroy(); embeddedCheckout = null; }
        var c = document.getElementById('makena-checkout-container');
        if (c) c.innerHTML = '';
    }

    function loadStripeJs() {
        return new Promise(function (resolve, reject) {
            if (window.Stripe) { resolve(); return; }
            var s = document.createElement('script');
            s.src = 'https://js.stripe.com/v3/';
            s.onload = resolve;
            s.onerror = function () { reject(new Error('Could not load Stripe.')); };
            document.head.appendChild(s);
        });
    }

    // ticketId+quantity for Buy Now, items[] for cart checkout
    var checkoutOpenedAt = 0;

    /* Bouton Apply : le serveur vérifie le code avec les règles du paiement (admin, FREE, ambassadeur, pass compris)
       et rend la remise et le total avec les frais. Le panier change → le code est revérifié. */
    var codeOk = null, codeJeton = 0, lienTente = false;
    /* code accepté gardé pour l'onglet : sur la page suivante il est revérifié, pas perdu */
    var CLE_CODE = 'mk-code';
    function codeGarde() { try { return sessionStorage.getItem(CLE_CODE) || ''; } catch (e) { return ''; } }
    function garderCode(code) { try { if (code) sessionStorage.setItem(CLE_CODE, code); else sessionStorage.removeItem(CLE_CODE); } catch (e) { /* stockage bloqué */ } }
    /* venu par le lien d'un ambassadeur (?ref=) : code pré-rempli et appliqué une fois, la remise se voit avant le paiement */
    function codeDuLien(cart) {
        var champ = document.getElementById('makena-referral-code');
        if (lienTente || codeOk || !cart.length || !champ || champ.value.trim()) return;
        var garde = codeGarde();
        if (garde) { lienTente = true; champ.value = garde; appliquerCode(garde); return; }
        var ref = null;
        try { ref = JSON.parse(localStorage.getItem('makena_ref') || 'null'); } catch (e) {}
        if (!ref || !ref.code || !(Date.now() - ref.t < 2592e6)) return;
        lienTente = true;
        champ.value = String(ref.code).slice(0, 30).toUpperCase();
        appliquerCode(champ.value, true);
    }
    function cleCode(cart) { return JSON.stringify(cart.map(function (i) { return [i.ticketId, i.quantity]; })); }
    function codeApplique(cart) { return codeOk && codeOk.cle === cleCode(cart) ? codeOk : null; }
    function majCode() {
        var champ = document.getElementById('makena-referral-code'), b = document.getElementById('makena-code-appliquer'), ok = document.getElementById('makena-code-ok');
        if (!champ || !b) return;
        champ.readOnly = !!codeOk;
        b.disabled = false;
        b.textContent = codeOk ? T('code_retirer', 'Remove') : T('code_appliquer', 'Apply');
        if (codeOk) b.setAttribute('aria-label', T('code_retirer_aria', 'Remove code {code}', { code: codeOk.code })); else b.removeAttribute('aria-label');
        if (ok) {
            /* remise visible dans les totaux : message seulement pour un code sans remise */
            var msg = codeOk && !(codeOk.remise > 0) ? T('code_parrain', 'Referral code added. Your ambassador gets the credit.') : '';
            var etaitCache = ok.hidden; ok.textContent = msg; ok.hidden = !msg; if (msg && etaitCache && window.mkEntre) window.mkEntre(ok);
        }
    }
    function appliquerCode(saisie, duLien) {
        var code = String(saisie || '').trim().toUpperCase();
        var b = document.getElementById('makena-code-appliquer');
        if (!code) { montrerErreurCode(T('code_vide', 'Enter a promo code.')); return; }
        var cart = getCart().filter(function (i) { return TICKETS[i.ticketId]; });
        if (!cart.length) return;
        var cle = cleCode(cart), jeton = ++codeJeton;
        if (codeOk) codeOk.demande = cle;
        if (b) b.disabled = true;
        var champCode = document.getElementById('makena-referral-code'); if (champCode) champCode.readOnly = true; /* le code vérifié est celui qui part au paiement */
        var finCharge = b && window.mkCharge ? window.mkCharge(b, T('code_verif', 'Checking…')) : null;
        if (b && !finCharge) b.textContent = T('code_verif', 'Checking…');
        montrerErreurCode('');
        var fin = function (ok, d, statut) {
            if (finCharge) { finCharge(duLien ? undefined : ok); finCharge = null; }
            if (jeton !== codeJeton) return;
            /* refusé : oublié ; panne ou trop d'essais : gardé */
            if (ok) garderCode(duLien ? '' : d.code); else if (statut >= 400 && statut < 500 && statut !== 429) garderCode('');
            if (ok) codeOk = { code: d.code, type: d.type, remise: d.remise, frais: d.frais, total: d.total, cle: cle, demande: cle };
            /* code du lien refusé : le client ne l'a pas tapé, pas de message ; il part quand même au paiement pour le crédit */
            else if (duLien) { codeOk = null; var ch = document.getElementById('makena-referral-code'); if (ch) ch.value = ''; }
            else { codeOk = null; montrerErreurCode((d && d.error) || T('code_panne', 'We couldn’t check this code. Please try again.')); }
            majCode();
            renderCartItems();
            renderMenuCart();
        };
        fetch('/.netlify/functions/verifier-code', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code, items: cart.map(function (i) { return { ticketId: i.ticketId, quantity: i.quantity }; }) }) })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { fin(r.ok, d, r.status); }); })
            .catch(function () { fin(false, null); });
    }
    function retirerCode() {
        /* retiré par le client : le code du lien ne revient pas au paiement */
        try { var ref = JSON.parse(localStorage.getItem('makena_ref') || 'null'); if (ref && codeOk && String(ref.code).toUpperCase() === codeOk.code) localStorage.removeItem('makena_ref'); } catch (e) {}
        codeOk = null; codeJeton++; garderCode('');
        var champ = document.getElementById('makena-referral-code');
        if (champ) champ.value = '';
        montrerErreurCode('');
        majCode();
        renderCartItems();
        renderMenuCart();
        if (champ) champ.focus();
    }

    function montrerErreurCode(message) {
        var err = document.getElementById('makena-promo-err');
        var champ = document.getElementById('makena-referral-code');
        if (!err || !champ) return;
        err.textContent = message || '';
        var errCache = err.hidden; err.hidden = !message;
        if (message && errCache && window.mkEntre) window.mkEntre(err);
        if (message) champ.setAttribute('aria-invalid', 'true'); else champ.removeAttribute('aria-invalid');
    }

    /* direct : achat depuis la page d'une soirée, le panier n'est pas payé (la page de confirmation ne le vide pas) */
    async function openCheckout(ticketId, quantity, items, direct) {
        var moi = ++essai;
        direct = direct || !items;
        if (!document.getElementById('makena-checkout-modal')) buildCheckoutModal();
        checkoutOpenedAt = Date.now();
        var modalEl = document.getElementById('makena-checkout-modal');
        if (sortie) { clearTimeout(sortie); sortie = 0; modalEl.classList.remove('checkout-modal--open', 'checkout-modal--sort'); }
        if (!modalEl.classList.contains('checkout-modal--open')) {
            modalEl.classList.add('checkout-modal--open');
            ouvrirCouche(modalEl.querySelector('.checkout-modal__dialog'), T('billet_fenetre', 'Secure checkout'), modalEl.querySelector('.checkout-modal__close'));
        }
        document.body.classList.add('checkout-modal-open');
        var container = document.getElementById('makena-checkout-container');
        var lignes = items || [{ ticketId: ticketId, quantity: quantity }];
        try { ouvrirBillet(lignes); } catch (e) { console.error('billet de paiement', e); /* l'habillage n'empêche jamais de payer */ }
        container.innerHTML = '<p class="checkout-modal__loading" role="status">' + (window.mkChargeVisuel ? window.mkChargeVisuel() : '') + escapeHtml(T('paiement_chargement', 'Loading secure checkout…')) + '</p>';

        try {
            var body = items ? { items: items } : { ticketId: ticketId, quantity: quantity };
            body.theme = themeActuel(); /* le formulaire Stripe prend les couleurs du thème */
            try { var _tz = Intl && Intl.DateTimeFormat && Intl.DateTimeFormat().resolvedOptions().timeZone; if (_tz && _tz.startsWith('America/')) body.pays_client = 'US'; } catch (e) {}
            /* achat direct depuis la page d'une soirée : les choix faits dans le panier ne le concernent pas */
            if (items && !direct && foisChoisi()) body.plusieursFois = true;
            /* case « pas d'actus » : envoyée seulement si cochée (décochée par défaut) */
            var sansActus = document.getElementById('makena-sans-actus');
            if (sansActus && sansActus.checked) body.sansActus = true;

            // Include referral code from cart panel input (package purchases only)
            var referralInput = document.getElementById('makena-referral-code');
            if (referralInput && referralInput.value.trim()) {
                body.referralCode = referralInput.value.trim().toUpperCase();
                if (!direct) body.codeSaisi = true; /* direct : un code qui ne vaut pas pour cette soirée est ignoré, jamais bloquant */
            }
            /* paiement depuis la barre, panier pas encore ouvert sur cette page : le code accepté avant compte aussi */
            if (!body.referralCode && !direct && codeGarde()) { body.referralCode = codeGarde(); body.codeSaisi = true; }
            /* sinon le code d'un lien d'ambassadeur (gardé 30 jours) : remise d'office sur les billets seuls */
            if (!body.referralCode) {
                try { var ref = JSON.parse(localStorage.getItem('makena_ref') || 'null'); if (ref && ref.code && Date.now() - ref.t < 2592e6) body.referralCode = String(ref.code).slice(0, 30); } catch (e) {}
            }

            // Include group mode metadata from sessionStorage
            if (items) {
                var packageMeta = {};
                var packageEvents = {};
                items.forEach(function (item) {
                    var groupData = groupeDuPass(item), eventsData = soireesDuPass(item);
                    if (groupData) packageMeta[item.ticketId] = groupData;
                    if (eventsData.length) packageEvents[item.ticketId] = eventsData;
                });
                if (Object.keys(packageMeta).length) body.packageMeta = packageMeta;
                if (Object.keys(packageEvents).length) body.packageEvents = packageEvents;
            }

            /* source des pubs gardée par le socle (30 jours au plus) */
            try {
                var src = JSON.parse(localStorage.getItem('mk-src') || 'null');
                if (src && src.source && Date.now() - Number(src.t) < 30 * 864e5) body.source = { source: src.source, medium: src.medium || '', campagne: src.campagne || '' };
            } catch (e) { /* source illisible : paiement sans source */ }
            /* pixel Meta accepté : le serveur pourra envoyer l'achat à Meta (API Conversions) avec les cookies du pixel */
            try {
                var corpsMeta = window.mkMetaCorps && window.mkMetaCorps();
                if (corpsMeta) body.meta = corpsMeta;
            } catch (e) { /* sans accord lisible : rien n'est envoyé à Meta */ }
            try {
                var inv = JSON.parse(localStorage.getItem('mk-invit') || 'null');
                if (inv && /^[a-z0-9]{8}$/.test(inv.c || '') && Date.now() - Number(inv.t) < 30 * 864e5) body.invit = inv.c;
            } catch (e) { /* lien illisible : paiement sans parrain */ }

            /* paiement quitté puis rouvert : le serveur libère l'ancien (un code à usages limités n'est pas pris deux fois) */
            try { var avant = sessionStorage.getItem('mk-paiement'); if (avant) body.precedente = avant; } catch (e) { /* stockage bloqué */ }

            var response = await fetch('/.netlify/functions/create-checkout-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            /* une panne (page HTML 502/504) ne doit pas montrer une erreur d'analyse JSON */
            var data = await response.json().catch(function () { return {}; });
            if (data.clientSecret && moi > essaiGarde) {
                essaiGarde = moi;
                try {
                    var idPaiement = String(data.clientSecret).split('_secret_')[0];
                    sessionStorage.setItem('mk-paiement', idPaiement);
                    if (direct) sessionStorage.setItem('mk-paiement-direct', idPaiement); else sessionStorage.removeItem('mk-paiement-direct');
                } catch (e) { /* stockage bloqué */ }
            }
            if (moi !== essai) return;
            if (data.champ === 'promo') { if (response.status === 400) garderCode(''); montrerErreurCode(data.error); }
            /* refus explicite (4xx : soirée complète, code expiré…) : le message du serveur ; panne (5xx, réponse vide) : message générique */
            if (response.status >= 400 && response.status < 500 && data.error) { var refus = new Error(data.error); refus.refus = true; throw refus; }
            if (!response.ok || !data.clientSecret) throw new Error('panne');
            mesurer('checkout_start', {
                tickets: lignes.reduce(function (t, l) { return t + (Number(l.quantity) || 1); }, 0),
                value: Math.round(lignes.reduce(function (t, l) { var x = TICKETS[l.ticketId] || l; return t + (Number(x.price) || 0) * (Number(l.quantity) || 1); }, 0)) / 100,
                currency: (TICKETS[lignes[0].ticketId] || lignes[0]).currency || 'eur',
                ids: lignes.map(function (l) { return String(l.ticketId); }),
                installments: !!body.plusieursFois
            });

            await loadStripeJs();
            /* fenêtre refermée (ou paiement relancé) pendant le chargement : ne rien monter */
            if (moi !== essai) return;
            if (!stripeInstance) stripeInstance = window.Stripe(data.publishableKey);
            if (embeddedCheckout) { embeddedCheckout.destroy(); embeddedCheckout = null; }
            container.innerHTML = '';
            /* le tour du formulaire prend sa couleur ; les places sont gardées à partir d'ici */
            document.querySelector('.bp-corps').setAttribute('data-forme', data.formulaire === 'clair' || data.formulaire === 'sombre' ? data.formulaire : 'blanc');
            var garde = document.querySelector('.bp-garde'); if (garde) garde.classList.add('bp-garde--oui');
            var formulaire = await stripeInstance.initEmbeddedCheckout({ clientSecret: data.clientSecret });
            if (moi !== essai) { formulaire.destroy(); return; }
            embeddedCheckout = formulaire;
            embeddedCheckout.mount('#makena-checkout-container');
        } catch (error) {
            if (moi !== essai) return;
            document.querySelector('.bp-corps').removeAttribute('data-forme');
            var gardeNon = document.querySelector('.bp-garde'); if (gardeNon) gardeNon.classList.remove('bp-garde--oui');
            montrerEchecPaiement(container, error && error.refus ? error.message : '', function () { openCheckout(ticketId, quantity, items, direct); });
        }
    }

    /* Échec du paiement : le panier reste tel quel. Refus → message du serveur + retour au panier ;
       panne (serveur, réseau, Stripe injoignable) → message clair + « Try again » qui relance le même paiement. */
    function montrerEchecPaiement(container, refus, relancer) {
        container.innerHTML = '';
        var boite = document.createElement('div');
        boite.className = 'checkout-modal__error';
        boite.setAttribute('role', 'alert');
        var texte = document.createElement('p');
        texte.textContent = refus || "We couldn't start the payment. Your cart is saved, nothing was charged.";
        var bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'checkout-modal__retry';
        if (refus) {
            bouton.textContent = 'Back to cart';
            bouton.setAttribute('data-checkout-panier', '');
            bouton.addEventListener('click', function () { closeCheckoutModal(); openCartPanel(); loadTicketAvailability(true); }); /* complet entre-temps : retiré du panier rouvert */
        } else {
            bouton.textContent = 'Try again';
            bouton.setAttribute('data-checkout-reessayer', '');
            bouton.addEventListener('click', relancer);
        }
        boite.append(texte, bouton);
        container.appendChild(boite);
        bouton.focus();
    }

    // ── Global Escape handler ─────────────────────────────────────────────────
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var checkoutModal = document.getElementById('makena-checkout-modal');
        if (checkoutModal && checkoutModal.classList.contains('checkout-modal--open')) {
            closeCheckoutModal();
        } else {
            closeCartPanel();
        }
    });

    // ── Wire up event card buttons ────────────────────────────────────────────
    document.querySelectorAll('.stripe-ticket-button').forEach(function (button) {
        var ticketId = button.dataset.ticketId;
        if (!ticketId) return;
        /* billet absent du catalogue du script : nom, prix et devise posés par la page (catalogue du serveur) */
        if (!TICKETS[ticketId]) {
            var carte = button.closest('.vo-carte, .vo-px, article, li');
            var titre = carte && carte.querySelector('h3');
            TICKETS[ticketId] = {
                name: button.dataset.nom || (titre && titre.textContent.trim()) || ticketId,
                price: Number(button.dataset.prix) || 0,
                currency: button.dataset.devise || 'usd'
            };
        }

        /* libellé posé par la page (choisi dans l'admin) ; le prix du palier s'y ajoute ensuite */
        button.dataset.libelle = button.textContent.trim() || 'Buy Now';

        var addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn btn-cart btn-small';
        addBtn.textContent = 'Add to Cart';
        button.parentNode.insertBefore(addBtn, button);

        addBtn.addEventListener('click', function () { addToCart(ticketId); });
        button.addEventListener('click', function () { openCheckout(ticketId, 1, null); });
    });

    // ── Init badge ────────────────────────────────────────────────────────────
    syncCartUI();
    loadTicketAvailability();

    /* utilisé par l'en-tête et le menu du socle (bouton panier, « Checkout » du menu, intention de sortie) */
    var apercuEnCours = false; /* double clic sur Checkout : un seul paiement ouvert */
    window.MakenaCart = {
        open: openCartPanel,
        addPass: addPass,
        remove: removeItem,
        /* + ou − sur une ligne (1 à 10) */
        quantite: setQty,
        add: addTicket,
        buy: buyTicket,
        /* paiement direct de lignes choisies sur la page (landing d'une soirée) : le panier n'est ni lu ni complété */
        payer: function (lignes) {
            var items = (lignes || []).filter(function (l) { return l && l.ticketId && !(ticketAvailability[l.ticketId] && ticketAvailability[l.ticketId].soldOut); })
                .map(function (l) {
                    if (!TICKETS[l.ticketId]) TICKETS[l.ticketId] = { name: String(l.name || l.ticketId).slice(0, 120), price: Number(l.price) || 0, currency: l.currency || 'eur' };
                    return { ticketId: l.ticketId, quantity: Math.max(1, Math.min(Number(l.quantity) || 1, 10)), name: l.name, price: Number(l.price) || 0, currency: l.currency || 'eur' };
                });
            if (items.length) openCheckout(null, null, items, true);
        },
        sync: syncCartUI,
        count: cartCount,
        /* lignes du panier (copie) : la barre du programme s'en sert pour ses totaux */
        items: function () { return getCart().map(function (i) { return { ticketId: i.ticketId, quantity: i.quantity, price: i.price, name: i.name }; }); },
        /* barre de paiement : si le panier a droit au paiement en plusieurs fois, le panier s'ouvre pour laisser choisir */
        checkout: function () {
            var items = getCart();
            if (!items.length) { openCartPanel(); return; }
            if (apercuEnCours) return;
            apercuEnCours = true;
            var fini = false, depart = essai;
            /* entre-temps, paiement lancé ailleurs ou panier ouvert : la personne a pris la main ; sinon le panier du moment */
            var suite = function (offert) {
                fini = true; apercuEnCours = false;
                var p = document.getElementById('makena-cart-panel');
                if (essai !== depart || (p && p.classList.contains('cart-panel--open'))) return;
                var lignes = getCart();
                if (offert || !lignes.length) openCartPanel(); else openCheckout(null, null, lignes);
            };
            var direct = setTimeout(function () { if (!fini) suite(false); }, 2500);
            fetch('/.netlify/functions/paiement-fois-apercu', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: items.map(function (i) { return { ticketId: i.ticketId, quantity: i.quantity }; }) }) })
                .then(function (r) { return r.ok ? r.json() : null; })
                .catch(function () { return null; })
                .then(function (d) {
                    if (fini) return; clearTimeout(direct);
                    suite(!!(d && d.offert));
                });
        }
    };

    // ── Bundle nudge (individual DC event pages only) ─────────────────────────
    var DC_INDIVIDUAL_IDS = new Set([
        'dc_welcome_party', 'dc_rnb_day_party', 'dc_amapiano_vs_afrobeat',
        'dc_brunch_day_party', 'dc_dancehall_soca_party', 'dc_group_chat_linkup',
        'dc_last_last_after_party', 'dc_all_white_boat_party', 'dc_all_white_closing_party'
    ]);

    var pageBillet = document.querySelector('.stripe-ticket-button, .ev-tt[data-ticket-id]');
    var pageTicketId = pageBillet && pageBillet.dataset.ticketId;

    if (pageTicketId && DC_INDIVIDUAL_IDS.has(pageTicketId) && !sessionStorage.getItem('bundleNudgeDismissed')) {
        var nudge = document.createElement('div');
        nudge.id = 'bundle-nudge';
        nudge.innerHTML =
            '<div class="bundle-nudge__inner">' +
            '<span class="bundle-nudge__icon">🎉</span>' +
            '<div class="bundle-nudge__text">' +
            '<strong>Save up to $20 — bundle your events!</strong>' +
            '<span>Trio Pass saves $10 · 5-Event Pass saves $20 · Full Week Pass saves even more</span>' +
            '</div>' +
            '<a href="/afro-plus-dc" class="bundle-nudge__cta">See Packages</a>' +
            '<button class="bundle-nudge__close" aria-label="Dismiss">✕</button>' +
            '</div>';
        document.body.appendChild(nudge);

        setTimeout(function () { nudge.classList.add('bundle-nudge--visible'); }, 1200);

        nudge.querySelector('.bundle-nudge__close').addEventListener('click', function () {
            nudge.classList.remove('bundle-nudge--visible');
            sessionStorage.setItem('bundleNudgeDismissed', '1');
        });
    }

}());
})();
