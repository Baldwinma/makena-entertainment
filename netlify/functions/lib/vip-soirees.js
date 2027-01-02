// Pass VIP (toutes les soirées) : une soirée ajoutée au pass après l'achat est ouverte aussi aux VIP déjà vendus.
// Chaque VIP valable reçoit la ligne manquante (même code VIP, numéro suivant : …-V14), donc son QR doré marche
// à la nouvelle soirée sans rien lui renvoyer. Fait au scan (tout de suite) et chaque heure (stocks, pages, e-mails).
const { getSupabase } = require('./supabase');
const { toutesLignes } = require('./lignes');
const { chargerBilletsSite } = require('./site-tickets');
const { listTicketDefinitions, getPackageEventDefinitions } = require('./ticket-catalog');
const { codeVip, estCodeVip } = require('./code-pass');

const CHAMPS = 'ticket_code, ticket_id, status, order_id, holder_name, holder_email, ticket_tier_id, ticket_tier_name, ticket_tier_amount';

/** Soirées actuelles du pass VIP qui couvre le plus de soirées déjà détenues ; null si aucun pass VIP ne les couvre. */
function soireesDuVip(detenues) {
    let meilleur = null, score = 0;
    for (const d of listTicketDefinitions()) {
        if (!d.toutes) continue;
        const soirees = getPackageEventDefinitions(d.id) || [];
        const n = soirees.filter(s => detenues.has(s.id)).length;
        if (n > score) { meilleur = soirees; score = n; }
    }
    return meilleur;
}

/** Lignes manquantes d'un VIP (lignes déjà lues) ; [] si le pass n'est plus valable ou déjà complet. */
function manquantes(code, lignes) {
    const valables = lignes.filter(l => l.status === 'valid');
    if (!valables.length) return [];
    const soirees = soireesDuVip(new Set(lignes.map(l => l.ticket_id)));
    if (!soirees) return [];
    const detenues = new Set(lignes.map(l => l.ticket_id));
    let n = Math.max(0, ...lignes.map(l => Number(/(\d+)$/.exec(l.ticket_code)?.[1]) || 0));
    const m = valables[0], iso = new Date().toISOString();
    return soirees.filter(s => !detenues.has(s.id)).map(s => ({
        order_id: m.order_id ?? null, ticket_code: `${code}${String(++n).padStart(2, '0')}`,
        event_name: s.name || s.id, event_date: s.date || null, event_time: s.time || null, event_location: s.location || null,
        ticket_id: s.id, ticket_tier_id: m.ticket_tier_id ?? null, ticket_tier_name: m.ticket_tier_name ?? null,
        ticket_tier_amount: m.ticket_tier_amount ?? null, holder_name: m.holder_name ?? null, holder_email: m.holder_email ?? null,
        status: 'valid', checked_in: false, updated_at: iso
    }));
}

async function ajouter(supabase, lignes) {
    if (!lignes.length) return 0;
    const { error } = await supabase.from('event_tickets').insert(lignes);
    if (error && error.code !== '23505') throw error; /* déjà ajoutées par un autre passage : rien à faire */
    return error ? 0 : lignes.length;
}

/** Complète un code VIP (…-V). Renvoie le nombre de lignes ajoutées. */
async function completerVip(supabase, code) {
    if (!estCodeVip(code)) return 0;
    supabase = supabase || getSupabase();
    await chargerBilletsSite().catch(() => false); /* soirées ajoutées dans l'admin */
    const { data, error } = await supabase.from('event_tickets').select(CHAMPS).like('ticket_code', code + '%');
    if (error) throw error;
    return ajouter(supabase, manquantes(code, (data || []).filter(l => codeVip(l.ticket_code) === code)));
}

/** Complète tous les VIP vendus. Renvoie { vip, ajoutees }. */
async function completerTousLesVip(supabase) {
    supabase = supabase || getSupabase();
    await chargerBilletsSite().catch(() => false);
    const lignes = await toutesLignes(() => supabase.from('event_tickets').select(CHAMPS).like('ticket_code', 'MKN-%-V%').order('ticket_code'));
    const par = new Map();
    for (const l of lignes) { const c = codeVip(l.ticket_code); if (c) (par.get(c) || par.set(c, []).get(c)).push(l); }
    let ajoutees = 0;
    for (const [code, ls] of par) {
        try { ajoutees += await ajouter(supabase, manquantes(code, ls)); }
        catch (e) { console.error('vip-soirees: not completed', code, e && e.message); } /* un VIP en erreur n'arrête pas les autres ; repris au passage suivant */
    }
    return { vip: par.size, ajoutees };
}

module.exports = { completerVip, completerTousLesVip };
