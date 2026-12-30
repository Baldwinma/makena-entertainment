// Admin Ventes → Inscrits → Écrire : annonce à une liste (ventes ouvertes, release, dernière chance, voyage, message libre).
// GET : modèles, pages, listes possibles, thèmes, annonces passées. POST { action, contenu, cible } :
// - apercu : le sujet et l'e-mail tels qu'ils partiront ; compte : combien de personnes, et qui est laissé de côté ;
// - essai : à une adresse, autant de fois que voulu ; envoi : refusé tant que CE contenu n'a pas eu son essai (409 essai_requis).
// - programmer : même essai exigé, part à l'heure dite (heure de Paris, fonction envois-auto) ; annuler : retire un envoi programmé.
// Jamais à un désinscrit, jamais deux fois la même annonce à la même personne. Un envoi long rend « reste » : l'écran relance la suite.
const { noterApercu } = require('./lib/url-site');
const { requireRole } = require('./lib/admin-auth');
const mails = require('./lib/emails-site');
const { envoyerParLots, adresseValide, idEnvoi } = require('./lib/envoi-lots');
const { ensembleDesinscrits, lien, entetes } = require('./lib/desinscription');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { THEMES, BLOCS } = require('./lib/affiche-mail');
const { empreinte } = require('./lib/annonce-mail');
const { pagesMail } = require('./lib/noms-soirees');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { MODELES, TAILLES, PHOTOS_MAX, CLE_ESSAIS, CLE_HISTORIQUE, ESSAIS_MAX, Refus, lireLigne, ecrireLigne, contenuPropre, redacteur, destinataires, envoyerAnnonce } = require('./lib/campagne');
const { prevues, programmer, retirer, MAX: PREVUES_MAX } = require('./lib/campagnes-prevues');
const { depuisParis, texteParis } = require('./lib/heure-paris');
const getSupabase = () => require('./lib/supabase').getSupabase();

const BUDGET_MS = 7000, AVANCE_MIN = 5 * 60e3, AVANCE_MAX = 120 * 86400e3;
const SANS_CONTENU = new Set(['annuler']);

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

async function exigerEssai(supabase, marque) {
    if (!Object.hasOwn(await lireLigne(supabase, CLE_ESSAIS, {}), marque)) throw new Refus(409, 'essai_requis');
}
const PANNES = { panne: [502, 'Sending stopped.'], suivi: [500, 'Sending stopped: progress not saved.'] };
async function envoyerMaintenant(supabase, c, p, admin, d) {
    const id = idEnvoi(p.envoi);
    if (!id) throw new Refus(400, 'envoi');
    await exigerEssai(supabase, empreinte(c));
    const { code, ...r } = await envoyerAnnonce(supabase, c, { cible: p.cible, id, par: String(admin.username || '') }, d);
    return code ? json(PANNES[code][0], { error: PANNES[code][1], code, ...r }) : json(200, r);
}

/* ce que l'écran montre d'une annonce programmée : jamais une adresse */
const publique = p => ({ id: p.id, quand: p.quand, sujet: p.sujet || p.contenu.sujet, liste: p.cible.liste, par: p.par, statut: p.statut, raison: p.raison || '', envoyes: p.envoyes });
const cibleSure = c => ({ liste: String(c?.liste || ''), pas: !!c?.pas, recents: !!c?.recents });

const ACTIONS = {
    async apercu(supabase, c, p, admin, d) {
        const m = (await redacteur(c, d))('preview@makenaevents.com', '');
        const essais = await lireLigne(supabase, CLE_ESSAIS, {}), marque = empreinte(c);
        return json(200, { sujet: m.subject, html: m.html, essaye: Object.hasOwn(essais, marque) ? essais[marque] : null });
    },
    async compte(supabase, c, p, admin, d) { return json(200, (await destinataires(supabase, p.cible, empreinte(c), d)).compte); },
    async essai(supabase, c, p, admin, d) {
        const a = String(p.test || '').trim();
        if (!adresseValide(a)) throw new Refus(400, 'adresse');
        const m = (await redacteur(c, d))(a, '');
        const [r] = await d.envoyer([{ from: d.env.TICKET_FROM_EMAIL, to: a, subject: '[TEST] ' + m.subject, html: m.html, headers: entetes(a, d.env) }], { idempotence: false });
        if (!r?.ok) return json(200, { sent: 0 });
        const essais = await lireLigne(supabase, CLE_ESSAIS, {}), { [empreinte(c)]: _, ...autres } = essais;
        await ecrireLigne(supabase, CLE_ESSAIS, Object.fromEntries([[empreinte(c), d.maintenant.toISOString()], ...Object.entries(autres)].slice(0, ESSAIS_MAX)));
        return json(200, { sent: 1 });
    },
    envoi: envoyerMaintenant,
    /* même règle que l'envoi : ce contenu exact a eu son essai */
    async programmer(supabase, c, p, admin, d) {
        const id = idEnvoi(p.envoi), quand = depuisParis(p.quand), marque = empreinte(c), cible = cibleSure(p.cible);
        if (!id) throw new Refus(400, 'envoi');
        if (!quand) throw new Refus(400, 'date');
        const avance = quand - d.maintenant;
        if (avance < AVANCE_MIN || avance > AVANCE_MAX) throw new Refus(400, avance < AVANCE_MIN ? 'date_passee' : 'date_loin');
        await exigerEssai(supabase, marque);
        const sujet = (await redacteur(c, d))('preview@makenaevents.com', '').subject;
        await destinataires(supabase, cible, marque, d); /* page ou liste disparue : dit tout de suite */
        if ((await prevues(supabase)).filter(x => x.id !== id).length >= PREVUES_MAX) throw new Refus(409, 'trop_prevues');
        await programmer(supabase, { id, quand: quand.toISOString(), contenu: c, sujet, cible, marque, par: String(admin.username || ''), cree: d.maintenant.toISOString() });
        return json(200, { prevues: (await prevues(supabase)).map(publique) });
    },
    async annuler(supabase, c, p) {
        const id = idEnvoi(p.id);
        if (!id) throw new Refus(400, 'envoi');
        await retirer(supabase, id);
        return json(200, { prevues: (await prevues(supabase)).map(publique) });
    },
};

async function accueil(supabase, { env, lirePages, maintenant }) {
    const [pages, historique, programmees] = await Promise.all([lirePages({}), lireLigne(supabase, CLE_HISTORIQUE, []), prevues(supabase)]), m = mails.emails();
    return json(200, {
        pret: !!lien('probe@makena.test', env), historique: Array.isArray(historique) ? historique : [], prevues: programmees.map(publique), blocs: BLOCS, photosMax: PHOTOS_MAX, ici: texteParis(maintenant),
        modeles: MODELES.map(k => ({ cle: k, ...Object.fromEntries(['theme', ...Object.keys(TAILLES)].map(x => [x, m['camp_' + k][x] || ''])) })),
        pages: pages.map(({ slug, genre, chemin, nom, dates, photos, vend, soirees }) => ({ slug, genre, chemin, nom, dates, photos, vend, soirees: genre === 'festival' ? soirees.map(s => ({ id: s.id, nom: s.nom, date: s.date })) : [] })),
        themes: Object.entries(THEMES).map(([k, t]) => ({ cle: k, nom: t.nom, fond: t.fond, papier: t.papier, bande: t.bande, accent: t.accent })),
    });
}

/** Requête → réponse. deps (tests) : env, requireRole, getSupabase, envoyer, lireDesinscrits, lirePages, dispo, charger, maintenant, budget. */
async function traiter(event, {
    env = process.env, requireRole: exigerRole = requireRole, getSupabase: base = getSupabase, envoyer = envoyerParLots, lireDesinscrits = ensembleDesinscrits,
    lirePages = o => pagesMail(o), dispo = null, charger = async () => { await Promise.all([chargerBilletsSite(), mails.chargerEmails()]); }, maintenant = new Date(), budget = BUDGET_MS
} = {}) {
    if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const admin = await exigerRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });
    const supabase = base();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    const d = { env, envoyer, lireDesinscrits, lirePages, dispo: dispo || (id => getAvailabilityForTicket(supabase, id)), maintenant, budget };
    try {
        await charger();
        if (event.httpMethod === 'GET') return await accueil(supabase, d);
        let p;
        try { p = JSON.parse(event.body || '{}'); } catch { throw new Refus(400, 'requete'); }
        if (!p || !Object.hasOwn(ACTIONS, String(p.action))) throw new Refus(400, 'action');
        if (['essai', 'envoi', 'programmer'].includes(p.action)) {
            if (!env.RESEND_API_KEY || !env.TICKET_FROM_EMAIL) throw new Refus(500, 'email_non_configure');
            /* e-mail marketing : jamais sans lien de désinscription */
            if (!lien('probe@makena.test', env)) throw new Refus(424, 'unsubscribe_not_configured');
        }
        return await ACTIONS[p.action](supabase, SANS_CONTENU.has(p.action) ? null : contenuPropre(p.contenu), p, admin, d);
    } catch (e) {
        if (e instanceof Refus) return json(e.statut, { error: e.code, code: e.code, ...e.plus });
        console.error('admin-campagne :', e.message);
        return json(500, { error: 'Could not do this.', code: 'panne' });
    }
}

exports.traiter = traiter;
exports.handler = event => { noterApercu(event); return traiter(event); };
