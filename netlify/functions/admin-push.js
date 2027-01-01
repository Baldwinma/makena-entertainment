// Notifications push de l'Admin (propriétaire). GET → { cle, evenements, seuil, seuils, telephones } ;
// POST { action: activer { abonnement, langue, appareil } | renouveler { id, … } | choix { id, choix } | seuil { seuil } | essai { id } | retirer { id } }.
// L'abonnement d'un téléphone n'est jamais rendu : seulement son numéro court, son nom et ses choix.
const { requireAdmin, aLeDroit } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { memeNom, jetonToujoursValable } = require('./lib/comptes');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const ID = /^[0-9a-f]{24}$/;
const visible = a => ({ id: a.id, appareil: a.appareil || '', compte: a.nom, choix: push.choixPropres(a.choix), le: a.le });

/** activer : nouveau téléphone. renouveler : téléphone connu (b.id, son ancien numéro) qui rouvre l'Admin ; retiré entre-temps, il le reste. */
async function activer(supabase, admin, b, renouveler) {
    const sub = push.abonnementValide(b.abonnement);
    if (!sub) return json(400, { erreur: 'abonnement' });
    const id = push.empreinte(sub.endpoint), tous = await push.telephones(supabase), avant = tous.find(a => a.id === id) || (renouveler && tous.find(a => a.id === b.id));
    if (renouveler && !avant) return json(404, { erreur: 'retire' });
    if (!avant && tous.filter(a => !a.mort).length >= push.TELEPHONES_MAX) return json(400, { erreur: 'trop' });
    const a = { nom: admin.username, src: admin.src === 'compte' ? 'compte' : 'env', conn: admin.conn || admin.iat || 0, ...(admin.marque ? { marque: admin.marque } : {}), sub, langue: b.langue === 'en' ? 'en' : 'fr',
        appareil: String(b.appareil || '').replace(/[^\p{L}\p{N} .,()-]/gu, '').slice(0, 40), le: avant?.le || new Date().toISOString(),
        choix: avant ? push.choixPropres(avant.choix) : push.EVENEMENTS }; /* téléphone déjà connu : ses choix restent */
    await push.cles(supabase);
    await push.ecrire(supabase, push.ABO + id, JSON.stringify(a));
    if (avant && avant.id !== id) await push.retirer(supabase, avant.id);
    push.oublier();
    return json(200, { ok: true, telephone: visible({ id, ...a }) });
}
async function agir(supabase, admin, b) {
    if (b.action === 'activer' || b.action === 'renouveler') return activer(supabase, admin, b, b.action === 'renouveler');
    if (b.action === 'seuil') {
        if (!push.SEUILS.includes(b.seuil)) return json(400, { erreur: 'seuil' });
        await push.ecrire(supabase, push.SEUIL, String(b.seuil));
        return json(200, { ok: true });
    }
    if (!['choix', 'essai', 'retirer'].includes(b.action) || !ID.test(String(b.id || ''))) return json(400, { erreur: 'action' });
    const a = (await push.telephones(supabase)).find(x => x.id === b.id);
    if (b.action === 'retirer') {
        await push.retirer(supabase, b.id);
        return json(200, { ok: true });
    }
    if (!a || !memeNom(a.nom, admin.username)) return json(404, { erreur: 'introuvable' });
    if (b.action === 'essai') {
        const parti = await push.envoyerA(supabase, a, dire.essai(), await push.cles(supabase));
        return parti ? json(200, { ok: true }) : json(502, { erreur: 'envoi' });
    }
    if (!Array.isArray(b.choix)) return json(400, { erreur: 'choix' });
    const { id, ...reste } = a;
    await push.ecrire(supabase, push.ABO + id, JSON.stringify({ ...reste, choix: push.choixPropres(b.choix) }));
    return json(200, { ok: true });
}

exports.handler = async function (event) {
    const admin = requireAdmin(event);
    if (!admin) return json(401, { error: 'Unauthorized' });
    try {
        if (!(await jetonToujoursValable(admin))) return json(401, { error: 'Unauthorized' });
        if (!(await aLeDroit(admin, 'reglages'))) return json(403, { erreur: 'droits' });
        const supabase = getSupabase();
        if (!supabase) return json(503, { erreur: 'base' });
        if (event.httpMethod === 'GET') {
            const [c, seuil, tous] = await Promise.all([push.cles(supabase), push.seuil(supabase), push.telephones(supabase)]);
            return json(200, { cle: c.publicKey, evenements: push.EVENEMENTS, seuil, seuils: push.SEUILS, telephones: tous.filter(a => !a.mort).map(visible) });
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { b = null; }
        if (!b || typeof b !== 'object') return json(400, { erreur: 'json' });
        return await agir(supabase, admin, b);
    } catch (e) {
        console.error('admin-push:', e && e.message);
        return json(503, { erreur: 'base' });
    }
};
