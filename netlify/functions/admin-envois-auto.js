// Admin › Ventes › Clients › Inscrits › Envois automatiques. GET : chaque envoi, allumé ou non, son dernier départ.
// POST { action, cle } : apercu ; essai (à une adresse) ; activer (refusé tant que ce texte n'a pas eu son essai) ; couper.
const { noterApercu } = require('./lib/url-site');
const { requireRole } = require('./lib/admin-auth');
const mails = require('./lib/emails-site');
const { adresseValide } = require('./lib/envoi-lots');
const { lien, entetes } = require('./lib/desinscription');
const { Refus, lireLigne, ecrireLigne } = require('./lib/campagne');
const { TYPES, CLE_ACTIFS, CLE_JOURNAL, marqueDe, allume, exemple, sejoursDates } = require('./lib/envois-auto');
const { outils } = require('./envois-auto');

/* déjà en place avant ; leur interrupteur est celui de Réglages › E-mails (même réglage enregistré) */
const ANCIENS = ['ouverture', 'ouverture_sejour', 'ouverture_rappel', 'attente', 'panier', 'groupe_rappel', 'fp_rappel', 'soiree_veille', 'soiree_jour', 'soiree_lendemain'];
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

async function etat(supabase, env) {
    const [actifs, journal] = await Promise.all([lireLigne(supabase, CLE_ACTIFS, {}), lireLigne(supabase, CLE_JOURNAL, {})]), m = mails.emails();
    return {
        pret: !!lien('probe@makena.test', env),
        envois: TYPES.map(k => {
            const a = actifs[k] || {}, meme = a.marque === marqueDe(k);
            return { cle: k, actif: allume(actifs, k), essaye: meme ? a.essai || '' : '', change: a.actif === true && !meme, dernier: journal[k] || null, sujet: m[k].sujet,
                delai: { jours: m[k].jours, jours2: m[k].jours2, heures: m[k].heures, heure: m[k].heure, pause: k.startsWith('auto_') && k !== 'auto_solde' ? m.auto_pause : undefined }, sansDate: k === 'auto_solde' && !sejoursDates().length };
        }),
        anciens: ANCIENS.map(k => ({ cle: k, actif: m[k].actif !== false, reglable: typeof m[k].actif === 'boolean' })),
    };
}

const ACTIONS = {
    async apercu(supabase, k, p, d) { const m = await exemple(k, d); return { sujet: m.subject, html: m.html }; },
    async essai(supabase, k, p, d) {
        const a = String(p.test || '').trim();
        if (!adresseValide(a)) throw new Refus(400, 'adresse');
        const m = await exemple(k, d), marque = marqueDe(k);
        const [r] = await d.envoyer([{ from: d.env.TICKET_FROM_EMAIL, to: a, subject: '[TEST] ' + m.subject, html: m.html, headers: entetes(a, d.env) }], { idempotence: false });
        if (!r?.ok) return { sent: 0 };
        const actifs = await lireLigne(supabase, CLE_ACTIFS, {});
        /* un texte changé pendant que l'envoi était allumé : l'essai ne le rallume pas tout seul */
        await ecrireLigne(supabase, CLE_ACTIFS, { ...actifs, [k]: { ...actifs[k], actif: allume(actifs, k), marque, essai: d.maintenant.toISOString() } });
        return { sent: 1, ...await etat(supabase, d.env) };
    },
    async activer(supabase, k, p, d, admin) {
        const actifs = await lireLigne(supabase, CLE_ACTIFS, {}), a = actifs[k];
        if (!a?.essai || a.marque !== marqueDe(k)) throw new Refus(409, 'essai_requis');
        if (k === 'auto_solde' && !sejoursDates().length) throw new Refus(409, 'sans_date');
        await ecrireLigne(supabase, CLE_ACTIFS, { ...actifs, [k]: { ...a, actif: true, par: String(admin.username || ''), depuis: d.maintenant.toISOString() } });
        return etat(supabase, d.env);
    },
    async couper(supabase, k, p, d) {
        const actifs = await lireLigne(supabase, CLE_ACTIFS, {});
        await ecrireLigne(supabase, CLE_ACTIFS, { ...actifs, [k]: { ...actifs[k], actif: false } });
        return etat(supabase, d.env);
    },
};

async function traiter(event, { requireRole: exiger = requireRole, getSupabase = () => require('./lib/supabase').getSupabase(), ...o } = {}) {
    if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { error: 'Method not allowed' });
    const admin = await exiger(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    const d = outils(supabase, o);
    try {
        await d.charger();
        if (event.httpMethod === 'GET') return json(200, await etat(supabase, d.env));
        let p;
        try { p = JSON.parse(event.body || '{}'); } catch { throw new Refus(400, 'requete'); }
        if (!p || !Object.hasOwn(ACTIONS, String(p.action)) || !TYPES.includes(p.cle)) throw new Refus(400, 'action');
        if (['essai', 'activer'].includes(p.action)) {
            if (!d.env.RESEND_API_KEY || !d.env.TICKET_FROM_EMAIL) throw new Refus(500, 'email_non_configure');
            if (!lien('probe@makena.test', d.env)) throw new Refus(424, 'unsubscribe_not_configured');
        }
        return json(200, await ACTIONS[p.action](supabase, p.cle, p, d, admin));
    } catch (e) {
        if (e instanceof Refus) return json(e.statut, { error: e.code, code: e.code });
        console.error('admin-envois-auto :', e && e.message);
        return json(500, { error: 'Could not do this.', code: 'panne' });
    }
}
exports.traiter = traiter;
exports.handler = event => { noterApercu(event); return traiter(event); };
