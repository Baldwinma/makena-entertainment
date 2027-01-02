// Tableau de bord des ventes : met en forme les lignes de la base pour assets/admin/ventes-calc.js.
const { parSession } = require('./source-pub');
const { repartir } = require('./agent-ventes');
const { decouper, passDuBillet, valeurDuBillet, nomsDe } = require('./commande-multiple');
const { recuSejour } = require('./recu-sejour');
// Destination d'une soirée = page destination publiée qui la vend (billet, autres billets, packages) ; sinon « autres ».
const ANNULE = new Set(['refunded', 'cancelled']); /* un remboursement marque ses billets « refunded » (lib/remboursement.js) */
const MOIS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** « June 5, 2027 » → « 2027-06-05 » ; '' si illisible. */
function dateIso(texte) {
    const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(String(texte || '').trim());
    const i = m ? MOIS.indexOf(m[1].toLowerCase()) : -1;
    return i < 0 ? '' : `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const sansAccents = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Pages destination et soirée publiées : l'index de la base (ou celui du dépôt s'il n'y en a pas),
 * le contenu de la base s'il existe, sinon celui du dépôt (page jamais modifiée dans l'admin).
 */
function fusionnerPages({ index, contenus = new Map(), INDEX = [], DEFAUTS = {} } = {}) {
    const liste = Array.isArray(index) && index.length ? index : INDEX;
    return liste
        .filter(p => p && (p.modele === 'festival' || p.modele === 'evenement') && p.statut === 'publie' && /^[a-z0-9_-]{1,80}$/.test(p.id))
        .map(p => {
            const c = contenus.get(p.id) || DEFAUTS[p.id];
            return c && typeof c === 'object' ? { _id: p.id, _modele: p.modele, ...c } : null;
        })
        .filter(Boolean);
}

function billetsDePage(p) {
    const id = x => (x && typeof x.billet_id === 'string' && x.billet_id ? x.billet_id : '');
    const evs = Array.isArray(p.evenements) ? p.evenements : [];
    const soirees = evs.flatMap(ev => [id(ev), ...(Array.isArray(ev && ev.autres_billets) ? ev.autres_billets.map(id) : [])]).filter(Boolean);
    const pass = (p.packages && Array.isArray(p.packages.liste) ? p.packages.liste.map(id) : []).filter(Boolean);
    return { soirees: id(p) ? [id(p), ...soirees] : soirees, pass };
}

/** (nom, date d'achat) → identifiant du billet de ce nom. Plusieurs soirées du même nom (éditions 2026 et 2027, deux
 *  brunchs) : la première encore à venir le jour de l'achat, sinon la dernière jouée. */
function billetParNom(definitions) {
    const parNom = new Map();
    for (const d of definitions) parNom.set(d.name, [...(parNom.get(d.name) || []), d]);
    for (const l of parNom.values()) l.sort((a, b) => dateIso(a.date).localeCompare(dateIso(b.date)));
    return (nom, achat) => {
        const l = parNom.get(nom);
        if (!l) return undefined;
        const jour = String(achat || '').slice(0, 10);
        return (l.find(d => dateIso(d.date) >= jour) || l[l.length - 1]).id;
    };
}

function normaliser({ definitions = [], pages = [], commandes = [], billets = [], ventesAmb = [], ambassadeurs = [], reservations = [], sejours = {}, promoUsages = [], codesPromo = [], sources = [], rendusSejours = new Map(), remboursements = new Map(), noms = new Map() } = {}) {
    /* nom actuel (soirée ou pass renommés dans l'admin) ; le nom du catalogue reste la clé des commandes */
    const nomDe = d => (d && noms.get(d.id)) || (d && d.name) || '';
    const destinations = [], destDe = new Map(), passIds = new Set(), parVille = new Map();
    const cleVille = v => sansAccents(v).trim();
    /* une page de soirée (modèle evenement) n'est pas une destination : elle se range sous sa ville */
    const estSoiree = p => p._modele === 'evenement' || (!p._modele && !Array.isArray(p.evenements) && !(p.packages && Array.isArray(p.packages.liste)));
    const valides = pages.filter(p => p && typeof p === 'object' && String(p._id || p.id || ''));
    for (const p of valides.filter(x => !estSoiree(x))) {
        const did = String(p._id || p.id);
        const { soirees, pass } = billetsDePage(p);
        if (!soirees.length && !pass.length) continue;
        destinations.push({ id: did, nom: p.ville || p.titre || did });
        if (p.ville && !parVille.has(cleVille(p.ville))) parVille.set(cleVille(p.ville), did);
        for (const b of [...soirees, ...pass]) if (!destDe.has(b)) destDe.set(b, did);
        pass.forEach(b => passIds.add(b));
    }
    for (const p of valides.filter(estSoiree)) {
        const { soirees } = billetsDePage(p);
        const libres = soirees.filter(b => !destDe.has(b));
        if (!libres.length) continue;
        const ville = cleVille(p.ville);
        let did = ville && parVille.get(ville);
        if (!did) {
            did = ville ? 'ville:' + ville : String(p._id || p.id);
            destinations.push({ id: did, nom: p.ville || p.titre || did });
            if (ville) parVille.set(ville, did);
        }
        libres.forEach(b => destDe.set(b, did));
    }
    /* billet vendu par aucune page (anciennes éditions) : le groupe de la ville citée dans son lieu, sa description ou son nom */
    const villes = [...parVille.entries()].filter(([v]) => v.length >= 3);
    for (const d of definitions) {
        if (destDe.has(d.id)) continue;
        const texte = ` ${sansAccents([d.location, d.description, d.name].join(' ')).replace(/[^a-z0-9]+/g, ' ')} `;
        const v = villes.find(([cle]) => texte.includes(` ${cle.replace(/[^a-z0-9]+/g, ' ').trim()} `));
        if (v) destDe.set(d.id, v[1]);
    }
    const defs = new Map(definitions.map(d => [d.id, d]));
    const idParNom = billetParNom(definitions);
    const evenements = definitions.map(d => ({
        id: d.id, nom: nomDe(d), date: dateIso(d.date), annee: (/\b(20\d\d)\b/.exec(String(d.date || '')) || [])[1] || '', devise: d.currency || 'usd',
        destination: destDe.get(d.id) || 'autres',
        type: passIds.has(d.id) || (Array.isArray(d.includedEventIds) && d.includedEventIds.length) ? 'pass' : 'soiree',
        prix: (d.tiers || []).map(t => ({ nom: t.name, montant: Number(t.amount) || 0, capacite: Number.isFinite(t.capacity) ? t.capacity : null })),
    }));
    if (evenements.some(e => e.destination === 'autres')) destinations.push({ id: 'autres', nom: 'Autres' });

    /* Billet émis par un pass (même soirée, prix du pass) : il vaut sa part du pass, pas le prix entier. */
    const nomsCommande = new Map(commandes.map(o => [o.id, nomsDe(o)]));
    const partDuBillet = b => valeurDuBillet(b, nomsCommande.has(b.order_id) ? passDuBillet(b, nomsCommande.get(b.order_id), definitions) : null);
    const nomActuelDe = (b) => (b.ticket_tier_id && (defs.get(b.ticket_id)?.tiers || []).find(t => t.id === b.ticket_tier_id)?.name) || b.ticket_tier_name;
    const billetsDe = new Map();
    for (const b of billets) billetsDe.set(b.order_id, [...(billetsDe.get(b.order_id) || []), b]);
    const emis = new Map();
    for (const b of billets) {
        const e = emis.get(b.order_id) || { n: 0, ticket: b.ticket_id, releases: new Map(), rendues: new Map(), soirees: new Map(), scannes: 0, annules: 0, rembourse: 0, valeur: 0 };
        e.n += 1; e.valeur += partDuBillet(b);
        /* release renommée dans Billets et prix : son nom actuel (par identifiant), sinon le nom gardé sur le billet */
        const rel = nomActuelDe(b);
        if (rel) e.releases.set(rel, (e.releases.get(rel) || 0) + 1);
        if (rel && ANNULE.has(b.status)) e.rendues.set(rel, (e.rendues.get(rel) || 0) + 1);
        if (b.checked_in) e.scannes += 1;
        if (b.ticket_id) {
            const so = e.soirees.get(b.ticket_id) || { n: 0, scannes: 0 };
            so.n += 1; if (b.checked_in) so.scannes += 1;
            e.soirees.set(b.ticket_id, so);
        }
        if (ANNULE.has(b.status)) { e.annules += 1; e.rembourse += partDuBillet(b); }
        emis.set(b.order_id, e);
    }
    const remises = new Map(ventesAmb.filter(v => v.stripe_session_id).map(v => [v.stripe_session_id, v]));
    /* codes promo de l'admin : une clé par paiement (lib/codes-promo.js noterUsage) */
    for (const u of promoUsages) {
        let v; try { v = JSON.parse(u && u.value); } catch { continue; }
        if (v && v.session && v.code && !remises.has(v.session)) remises.set(v.session, { discount_code: v.code, discount_amount_cents: Number(v.remise) || 0 });
    }
    /** Argent rendu, jamais plus que l'argent reçu. Tout annulé : tout ; remboursement fait depuis l'admin : la somme gardée
     *  (même sans billet annulé) ; sinon la part des billets annulés dans ce que le client a payé (remise et frais compris).
     *  En plusieurs fois : la somme notée par Stripe ; sinon, billets annulés faute de paiement : rien ;
     *  premier paiement rendu : au plus ce premier paiement, jamais le prix entier des billets. */
    const rendu = o => {
        const billets = emis.get(o.id)?.rembourse || 0;
        if (!o.fois) {
            const e = emis.get(o.id), recu = Number(o.amount_total) || 0;
            if (e && e.annules === e.n) return recu;
            const traces = (remboursements.get(o.stripe_payment_intent_id) || []).reduce((s, r) => s + (Number(r.montant) || 0), 0);
            return Math.min(recu, traces || (e && e.valeur ? Math.round(recu * billets / e.valeur) : 0));
        }
        if (Number.isFinite(o.fois.rendu)) return o.fois.rendu;
        return o.fois.etat === 'echoue' ? 0 : Math.min(billets, Math.max(0, (Number(o.amount_total) || 0) - (Number(o.fois.suite) || 0)));
    };
    /** Panier de plusieurs soirées : la part de chacune (billets, argent, remboursé), sinon rien. */
    const partsDe = (o, remise) => {
        const parts = decouper(o, billetsDe.get(o.id), definitions);
        if (!parts || parts.length < 2) return null;
        const annules = parts.map(p => p.billets.filter(b => ANNULE.has(b.status))), perdu = annules.map(l => l.reduce((a, b) => a + b.valeur, 0));
        const rembourses = repartir(rendu(o), perdu.some(Boolean) ? perdu : parts.map(p => p.montant)), remises = repartir(remise, parts.map(p => p.montant));
        return parts.map((p, i) => {
            const rel = new Map();
            for (const b of p.billets) { const nom = nomActuelDe(b); if (!nom) continue; const r = rel.get(nom) || { nom, n: 0 }; r.n += 1; if (ANNULE.has(b.status)) r.rendus = (r.rendus || 0) + 1; rel.set(nom, r); }
            return { evenement: p.evenement, quantite: p.quantite, reelle: p.billets.length, montant: p.montant, remise: remises[i], rembourse: rembourses[i], annules: annules[i].length,
                scannes: p.billets.filter(b => b.checked_in).length, releases: [...rel.values()] };
        });
    };
    const srcs = parSession(sources);
    const lignes = commandes.map(o => {
        /* le billet émis dit quelle soirée, quand plusieurs portent ce nom ; un pass garde son propre identifiant */
        const emise = emis.get(o.id)?.ticket, connu = idParNom(o.event_name, o.purchased_at);
        const evenement = (emise && defs.get(emise)?.name === o.event_name ? emise : connu) || emise || '';
        const def = defs.get(evenement);
        const q = Number(o.quantity) || 0;
        const vente = remises.get(o.stripe_session_id), remise = Number(vente?.discount_amount_cents) || 0, parts = partsDe(o, remise);
        return {
            id: o.id, date: o.purchased_at, nom: o.customer_name || '', email: o.customer_email || '',
            montant: Number(o.amount_total) || 0, devise: String(o.currency || 'usd').toLowerCase(), quantite: q,
            reelle: emis.get(o.id)?.n || q * (def?.includedEventIds?.length || 1),
            evenement, soiree: (connu ? nomDe(def) : o.event_name) || def?.name || '',
            code: vente?.discount_code ? String(vente.discount_code).toUpperCase() : '',
            remise, ...(parts ? { parts } : {}),
            releases: [...(emis.get(o.id)?.releases || [])].map(([nom, n]) => { const rendus = emis.get(o.id).rendues.get(nom); return { nom, n, ...(rendus ? { rendus } : {}) }; }),
            scannes: emis.get(o.id)?.scannes || 0, annules: emis.get(o.id)?.annules || 0,
            rembourse: rendu(o),
            ...(o.fois ? { fois: { etat: o.fois.etat, payes: o.fois.payes, fois: o.fois.fois }, reste: o.fois.reste } : {}),
            paiement: o.stripe_payment_intent_id || '',
            source: srcs.get(o.stripe_session_id)?.source || '', campagne: srcs.get(o.stripe_session_id)?.campagne || '',
            /* soirées de la commande (billets émis) : celles qu'un pass a choisies, dans l'ordre du programme */
            soirees: [...(emis.get(o.id)?.soirees || [])].map(([id, v]) => ({ id, nom: nomDe(defs.get(id)) || id, date: dateIso(defs.get(id)?.date), n: v.n, scannes: v.scannes }))
                .sort((a, z) => (a.date || '9').localeCompare(z.date || '9')),
        };
    });
    const codes = ambassadeurs.filter(a => a.discount_code).map(a => ({ code: String(a.discount_code).toUpperCase(), ambassadeur: [a.first_name, a.last_name].filter(Boolean).join(' '), source: 'ambassadeur' }));
    for (const c of codesPromo) {
        const code = String((c && c.code) || '').toUpperCase();
        if (code && !codes.some(x => x.code === code)) {
            codes.push({ code, ambassadeur: '', source: 'admin', type: c.type || '', valeur: Number(c.valeur) || 0,
                max: Number.isInteger(c.max) && c.max > 0 ? c.max : null, fin: c.fin || '', actif: c.actif !== false });
        }
    }

    const voyages = reservations.map(b => {
        const { total, paye, reste, rendue, payee } = recuSejour(b, rendusSejours.get(String(b.id)) || 0);
        return {
            id: b.id, ref: b.booking_ref || '', sejour: b.trip_id || '', nomSejour: sejours[b.trip_id] || b.trip_id || '',
            nom: b.payment_status === 'paid' || paye ? [b.primary_first_name, b.primary_last_name].filter(Boolean).join(' ') : '',
            email: b.primary_email || '', date: b.paid_at || b.created_at, personnes: Number(b.guest_count) || 0,
            total, paye, reste, devise: 'usd', statut: rendue ? 'rendu' : paye > 0 || payee ? 'paye' : 'attente',
        };
    });
    return { destinations, evenements, commandes: lignes, voyages, codes };
}

module.exports = { fusionnerPages, normaliser, dateIso, billetsDePage, billetParNom };
