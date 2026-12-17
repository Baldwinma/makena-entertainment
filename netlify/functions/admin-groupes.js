// Admin Ventes → Groupes : paiements groupés (un lien par ami), plus récents d'abord, avec le statut de chaque part
// lu sur sa réservation (payée, en attente, remise en vente). Les jetons des liens ne sortent jamais d'ici.
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const G = require('./lib/groupes');
const { nomsSoirees } = require('./lib/noms-soirees');

const STATUT = { paid: 'paye', pending: 'attente', libre: 'libere' };
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

function lireGroupe(ligne) {
    try {
        const g = JSON.parse(ligne.value);
        return g && G.ID.test(String(g.id || '')) && Array.isArray(g.parts) ? g : null;
    } catch { return null; }
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (!(await requireRole(event, 'gestion'))) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${G.PREFIXE}%`).order('key', { ascending: true }));
        const noms = await nomsSoirees();
        const liste = lignes.map(lireGroupe).filter(Boolean).map(g => G.avecNomActuel(g, noms)).sort((a, b) => String(b.cree).localeCompare(String(a.cree)));
        const maintenant = new Date().toISOString();
        const groupes = await Promise.all(liste.map(async g => {
            const etats = await G.statuts(supabase, g, maintenant);
            const parts = g.parts.map((p, k) => ({ nom: p.nom, email: p.email, statut: STATUT[etats[k]] }));
            return { id: g.id, ticketId: g.ticketId, nomSoiree: g.nomSoiree, tierName: g.tierName, montant: g.montant, devise: g.devise,
                cree: g.cree, expire: g.expire, clos: !!g.clos, payees: parts.filter(p => p.statut === 'paye').length, parts };
        }));
        return json(200, { groupes });
    } catch (e) {
        console.error('admin-groupes : lecture impossible', e.message);
        return json(500, { error: 'Could not load the groups.' });
    }
};
