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

module.exports = { lire };
