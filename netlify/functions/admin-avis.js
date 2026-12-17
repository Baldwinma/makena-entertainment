// Modération des avis (AU6, propriétaire). GET → tous les avis ; POST { cle, statut: publie | attente | masque }.
const { requireAdmin, aLeDroit } = require('./lib/admin-auth');
const avis = require('./lib/avis');
const { nomsSoirees } = require('./lib/noms-soirees');
const { listTicketDefinitions } = require('./lib/ticket-catalog');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async function(event) {
    const admin = requireAdmin(event);
    if (!admin) return json(401, { error: 'Unauthorized' });
    try {
        if (!(await aLeDroit(admin, 'gestion'))) return json(403, { error: 'Forbidden' });
        if (event.httpMethod === 'GET') {
            const [liste, noms] = await Promise.all([avis.tous(), nomsSoirees()]);
            let defs = []; try { defs = listTicketDefinitions(); } catch (e) { console.error('admin-avis : catalogue illisible', e.message); }
            return json(200, { avis: avis.nommer(liste, noms, defs) });
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
        await avis.changerStatut(b.cle, b.statut);
        return json(200, { ok: true });
    } catch (e) {
        if (e && (e.code === 400 || e.code === 404)) return json(e.code, { error: e.message });
        console.error('admin-avis:', e && e.message);
        return json(503, { error: 'Try again.' });
    }
};
