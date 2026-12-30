// Inscrits des listes courtes (Get notified, Sign up, listes d'attente) et leurs achats : lus par Ventes › Inscrits et par les e-mails d'annonce.
const { toutesLignes } = require('./lignes');
const { getTicketDefinition } = require('./ticket-catalog');
const { chargerSejours, nomsSejours } = require('./trips');

const PREFIXE = 'site:liste:';
const PERDUS = new Set(['refunded', 'cancelled']);

function regrouper(lignes) {
    const parListe = new Map();
    for (const l of lignes) {
        let v;
        try { v = JSON.parse(l.value); } catch { continue; }
        if (!v || typeof v.email !== 'string' || typeof v.liste !== 'string') continue;
        if (!parListe.has(v.liste)) parListe.set(v.liste, []);
        const i = { email: v.email, t: String(v.t || '') };
        for (const k of ['prenom', 'nom', 'tel', 'alerte']) if (typeof v[k] === 'string') i[k] = v[k];
        if (Array.isArray(v.choix) && v.choix.length) i.choix = v.choix.filter(c => typeof c === 'string');
        parListe.get(v.liste).push(i);
    }
    return [...parListe].map(([liste, inscrits]) => {
        const [type, id] = liste.split(':');
        const nom = type === 'attente' ? (getTicketDefinition(id)?.name || id) : type === 'membres' ? 'Sign up' : id === 'site' ? 'Home page' : id;
        return { liste, type, id, nom, inscrits: inscrits.sort((a, b) => b.t.localeCompare(a.t)) };
    }).sort((a, b) => (b.inscrits[0]?.t || '').localeCompare(a.inscrits[0]?.t || ''));
}

/** Achats payés des inscrits : { email: [{ nom, t }] }, le plus récent d'abord. Aucun montant. null si la lecture échoue : l'écran
 *  ne dit alors rien, plutôt que « pas encore acheté » à tort. */
async function achatsDe(supabase, emails) {
    try {
        const [commandes, billets, sejours] = await Promise.all([
            toutesLignes(() => supabase.from('event_orders').select('id, customer_email, event_name, purchased_at').eq('payment_status', 'paid').order('id', { ascending: true })),
            toutesLignes(() => supabase.from('event_tickets').select('id, order_id, status').order('id', { ascending: true })),
            toutesLignes(() => supabase.from('trip_bookings').select('id, primary_email, trip_id, paid_at, created_at').eq('payment_status', 'paid').order('id', { ascending: true })),
            chargerSejours().catch(() => false)
        ]);
        /* commande dont tous les billets sont remboursés ou annulés : ce n'est plus un achat */
        const rendus = new Set(billets.filter(b => PERDUS.has(b.status)).map(b => b.order_id));
        for (const b of billets) if (!PERDUS.has(b.status)) rendus.delete(b.order_id);
        const noms = nomsSejours(), r = {};
        for (const [email, nom, t] of [...commandes.filter(c => !rendus.has(c.id)).map(c => [c.customer_email, c.event_name, c.purchased_at]), ...sejours.map(b => [b.primary_email, noms[b.trip_id] || b.trip_id, b.paid_at || b.created_at])]) {
            const e = String(email || '').trim().toLowerCase();
            if (emails.has(e)) (Object.hasOwn(r, e) ? r[e] : (r[e] = [])).push({ nom: String(nom || ''), t: String(t || '') });
        }
        for (const l of Object.values(r)) l.sort((a, b) => b.t.localeCompare(a.t));
        return r;
    } catch (e) {
        console.error('admin-listes : achats non lus', e.message);
        return null;
    }
}

/** Listes regroupées. Lève si la lecture échoue. */
const lireListes = async supabase => regrouper(await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${PREFIXE}%`).order('key', { ascending: true })));

module.exports = { regrouper, achatsDe, lireListes };
