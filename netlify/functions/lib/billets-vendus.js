// Billets valables de ces soirées : retrouvés par leur identifiant, donc aussi ceux vendus avant un changement de nom ;
// les anciens billets sans identifiant, par le nom du catalogue (memeSoiree décide ensuite de quelle soirée il s'agit).
const { toutesLignes } = require('./lignes');

async function billetsVendus(supabase, { colonnes, ids, noms, tri = 'id' }) {
    const lire = filtre => toutesLignes(() => filtre(supabase.from('event_tickets').select(colonnes)).eq('status', 'valid').order(tri));
    return (await Promise.all([
        lire(q => q.in('ticket_id', ids)),
        lire(q => q.in('event_name', noms).is('ticket_id', null)),
    ])).flat();
}

module.exports = { billetsVendus };
