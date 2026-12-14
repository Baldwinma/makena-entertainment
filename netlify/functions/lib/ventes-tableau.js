// Tableau de bord des ventes : met en forme les lignes de la base pour assets/admin/ventes-calc.js.
// Destination d'une soirée = page destination publiée qui la vend (billet, autres billets, packages) ; sinon « autres ».
const MOIS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** « June 5, 2027 » → « 2027-06-05 » ; '' si illisible. */
function dateIso(texte) {
    const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(String(texte || '').trim());
    const i = m ? MOIS.indexOf(m[1].toLowerCase()) : -1;
    return i < 0 ? '' : `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

function billetsDePage(p) {
    const id = x => (x && typeof x.billet_id === 'string' && x.billet_id ? x.billet_id : '');
    const evs = Array.isArray(p.evenements) ? p.evenements : [];
    const soirees = evs.flatMap(ev => [id(ev), ...(Array.isArray(ev && ev.autres_billets) ? ev.autres_billets.map(id) : [])]).filter(Boolean);
    const pass = (p.packages && Array.isArray(p.packages.liste) ? p.packages.liste.map(id) : []).filter(Boolean);
    return { soirees: id(p) ? [id(p), ...soirees] : soirees, pass };
}

function normaliser({ definitions = [], pages = [], commandes = [], billets = [], ventesAmb = [], ambassadeurs = [], reservations = [], sejours = {}, promoUsages = [], codesPromo = [] } = {}) {
    const destinations = [], destDe = new Map(), passIds = new Set(), parVille = new Map();
    const cleVille = v => String(v || '').trim().toLowerCase();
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
    const defs = new Map(definitions.map(d => [d.id, d]));
    const parNom = new Map(definitions.map(d => [d.name, d.id]));
    const evenements = definitions.map(d => ({
        id: d.id, nom: d.name, date: dateIso(d.date), devise: d.currency || 'usd',
        destination: destDe.get(d.id) || 'autres',
        type: passIds.has(d.id) || (Array.isArray(d.includedEventIds) && d.includedEventIds.length) ? 'pass' : 'soiree',
        prix: (d.tiers || []).map(t => ({ nom: t.name, montant: Number(t.amount) || 0, capacite: Number.isFinite(t.capacity) ? t.capacity : null })),
    }));
    if (evenements.some(e => e.destination === 'autres')) destinations.push({ id: 'autres', nom: 'Autres' });

    const emis = new Map();
    for (const b of billets) {
        const e = emis.get(b.order_id) || { n: 0, ticket: b.ticket_id };
        e.n += 1;
        emis.set(b.order_id, e);
    }
    const remises = new Map(ventesAmb.filter(v => v.stripe_session_id).map(v => [v.stripe_session_id, v]));
    /* codes promo de l'admin : une clé par paiement (lib/codes-promo.js noterUsage) */
    for (const u of promoUsages) {
        let v; try { v = JSON.parse(u && u.value); } catch { continue; }
        if (v && v.session && v.code && !remises.has(v.session)) remises.set(v.session, { discount_code: v.code, discount_amount_cents: Number(v.remise) || 0 });
    }
    const lignes = commandes.map(o => {
        const evenement = parNom.get(o.event_name) || emis.get(o.id)?.ticket || '';
        const def = defs.get(evenement);
        const q = Number(o.quantity) || 0;
        const vente = remises.get(o.stripe_session_id);
        return {
            id: o.id, date: o.purchased_at, nom: o.customer_name || '', email: o.customer_email || '',
            montant: Number(o.amount_total) || 0, devise: String(o.currency || 'usd').toLowerCase(), quantite: q,
            reelle: emis.get(o.id)?.n || q * (def?.includedEventIds?.length || 1),
            evenement, soiree: o.event_name || def?.name || '',
            code: vente?.discount_code ? String(vente.discount_code).toUpperCase() : '',
            remise: Number(vente?.discount_amount_cents) || 0,
        };
    });
    const codes = ambassadeurs.filter(a => a.discount_code).map(a => ({ code: String(a.discount_code).toUpperCase(), ambassadeur: [a.first_name, a.last_name].filter(Boolean).join(' ') }));
    for (const c of codesPromo) {
        const code = String((c && c.code) || '').toUpperCase();
        if (code && !codes.some(x => x.code === code)) codes.push({ code, ambassadeur: '' });
    }

    const voyages = reservations.map(b => {
        const total = (Number(b.price_per_person) || 0) * (Number(b.guest_count) || 0);
        const acompte = b.payment_status === 'paid' && b.payment_type !== 'full' ? Number(b.deposit_total) || 0 : 0;
        const solde = b.balance_payment_status === 'paid' ? Number(b.balance_paid_total || b.balance_total) || 0 : Number(b.balance_paid_total) || 0;
        const paye = acompte + solde;
        return {
            id: b.id, ref: b.booking_ref || '', sejour: b.trip_id || '', nomSejour: sejours[b.trip_id] || b.trip_id || '',
            nom: b.payment_status === 'paid' || paye ? [b.primary_first_name, b.primary_last_name].filter(Boolean).join(' ') : '',
            email: b.primary_email || '', date: b.paid_at || b.created_at, personnes: Number(b.guest_count) || 0,
            total, paye, devise: 'usd', statut: paye > 0 || b.payment_status === 'paid' ? 'paye' : 'attente',
        };
    });
    return { destinations, evenements, commandes: lignes, voyages, codes };
}

module.exports = { normaliser, dateIso, billetsDePage };
