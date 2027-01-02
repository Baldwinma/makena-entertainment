// Lieu et description changés dans l'Admin (event_content_overrides) pour la soirée d'un billet.
// Retrouvés par l'identifiant de la soirée : son nom peut avoir changé depuis l'achat, et deux soirées peuvent porter le même nom.
// Anciennes lignes sans identifiant : par le nom.
async function lire(supabase, ticket) {
    const champs = 'ticket_id, location, description';
    if (ticket.ticket_id) {
        const { data, error } = await supabase.from('event_content_overrides').select(champs).eq('ticket_id', ticket.ticket_id).maybeSingle();
        if (error) console.error('contenu-soiree:', error.message);
        if (data) return data;
    }
    const { data, error } = await supabase.from('event_content_overrides').select(champs).eq('event_name', ticket.event_name);
    if (error) console.error('contenu-soiree:', error.message);
    return (data || []).find(l => !l.ticket_id || !ticket.ticket_id) || null;
}

/** Billets avec le lieu choisi dans l'Admin (une lecture pour tous) ; illisible : le lieu d'origine. */
async function avecLieux(supabase, billets) {
    const ids = [...new Set((billets || []).map(b => b && b.ticket_id).filter(Boolean))];
    if (!ids.length) return billets || [];
    const lieux = await lieuxDe(supabase, ids);
    return billets.map(b => (lieux.get(b.ticket_id) ? { ...b, event_location: lieux.get(b.ticket_id) } : b));
}
async function lieuxDe(supabase, ids) {
    try {
        const { data, error } = await supabase.from('event_content_overrides').select('ticket_id, location').in('ticket_id', ids);
        if (error) throw error;
        return new Map((data || []).filter(l => l.location).map(l => [l.ticket_id, l.location]));
    } catch (e) { console.error('contenu-soiree:', e && e.message); return new Map(); }
}

module.exports = { lire, avecLieux, lieuxDe };
