// Admin Ventes → Inscrits → Écrire : annonce à une liste (ventes ouvertes, release, dernière chance, voyage, message libre).
// GET : modèles, pages, listes possibles, thèmes, annonces passées. POST { action, contenu, cible } :
// - apercu : le sujet et l'e-mail tels qu'ils partiront ; compte : combien de personnes, et qui est laissé de côté ;
// - essai : à une adresse, autant de fois que voulu ; envoi : refusé tant que CE contenu n'a pas eu son essai (409 essai_requis).
// Jamais à un désinscrit, jamais deux fois la même annonce à la même personne. Un envoi long rend « reste » : l'écran relance la suite.
const { requireRole } = require('./lib/admin-auth');
const mails = require('./lib/emails-site');
const { envoyerParLots, adresseValide, idEnvoi, TAILLE } = require('./lib/envoi-lots');
const { ensembleDesinscrits, cle, lien, entetes } = require('./lib/desinscription');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { achatsDe, lireListes } = require('./lib/inscrits');
const { lireSuivis, noterEnvoi, normaliser } = require('./lib/suivi');
const { THEMES } = require('./lib/affiche-mail');
const { rediger, visuelPage, lienSuivi, empreinte } = require('./lib/annonce-mail');
const { pagesMail } = require('./lib/noms-soirees');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { getBaseUrl } = require('./lib/url-site');
const getSupabase = () => require('./lib/supabase').getSupabase();

const MODELES = ['ouverture', 'release', 'derniere', 'voyage', 'libre'];
const CLE_ESSAIS = 'site:campagne:essais', CLE_HISTORIQUE = 'site:campagnes';
const ESSAIS_MAX = 40, HISTORIQUE_MAX = 50, RECENT_MS = 7 * 86400e3, BUDGET_MS = 7000;
const TAILLES = { etiquette: 40, sujet: 200, titre: 160, intro: 1500, bouton: 60 };
const MOTS = new Set(['name', 'city', 'dates', 'contact', 'year']);

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
class Refus extends Error { constructor(statut, code, plus = {}) { super(code); Object.assign(this, { statut, code, plus }); } }

async function lireLigne(supabase, key, defaut) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    try { return (data && JSON.parse(data.value)) || defaut; } catch { return defaut; }
}
async function ecrireLigne(supabase, key, valeur) {
    const { error } = await supabase.from('app_settings').upsert({ key, value: JSON.stringify(valeur) }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}

/** Contenu reçu → contenu propre (seules ces clés comptent dans l'empreinte), ou Refus. */
function contenuPropre(c) {
    if (!c || typeof c !== 'object' || !MODELES.includes(c.modele)) throw new Refus(400, 'contenu');
    const r = { modele: c.modele, page: String(c.page || ''), theme: Object.hasOwn(THEMES, String(c.theme)) ? c.theme : 'auto', photo: String(c.photo || '').slice(0, 500), lien: String(c.lien || '').trim().slice(0, 300), prix: c.prix !== false, soirees: c.soirees !== false };
    for (const [k, max] of Object.entries(TAILLES)) r[k] = String(c[k] || '').trim().slice(0, max);
    if (!r.sujet || !r.titre || !r.intro) throw new Refus(400, 'texte_manquant');
    if (r.lien && !/^(\/(?!\/)|https:\/\/)[^\s<>"']*$/i.test(r.lien)) throw new Refus(400, 'lien');
    const mots = [r.etiquette, r.sujet, r.titre, r.intro, r.bouton].join(' ').match(/\{(\w+)\}/g) || [];
    const inconnu = mots.map(m => m.slice(1, -1)).find(m => !MOTS.has(m) || (!r.page && ['city', 'dates'].includes(m)));
    if (inconnu) throw new Refus(400, MOTS.has(inconnu) ? 'mot_sans_page' : 'mot_inconnu', { mot: `{${inconnu}}` });
    return r;
}

/** Fabrique de messages : (email, prénom) → { subject, html }. La page n'est lue qu'une fois. */
async function redacteur(c, { env, lirePages, dispo }) {
    const base = getBaseUrl(null).replace(/\/$/, ''), campagne = `${c.modele}-${c.page || 'makena'}`;
    const [f = null] = c.page ? await lirePages({ slugs: new Set([c.page]) }) : [];
    if (c.page && !f) throw new Refus(409, 'page_absente');
    const visuel = await visuelPage(f, { theme: c.theme, photo: c.photo, prix: c.prix, soirees: c.soirees, dispo, base, campagne });
    const chemin = c.lien || f?.chemin || '/';
    return (email, prenom) => {
        const v = { name: prenom || 'there', city: f?.nom || '', dates: f?.dates || '' }, l = lien(email, env);
        const pied = mails.html(mails.emails().camp_pied, v, 'color:inherit') + (l ? ` <a href="${mails.echapper(l)}" style="color:inherit">Unsubscribe</a>` : '');
        return rediger(c, v, { visuel, lien: c.bouton ? lienSuivi(base, chemin, campagne) : '', pied });
    };
}

/** Les destinataires d'une cible : une personne par adresse, et combien sont laissées de côté, pourquoi. */
async function destinataires(supabase, cible, marque, { lireDesinscrits, maintenant }) {
    const listes = await lireListes(supabase), voulue = String(cible?.liste || '');
    if (voulue !== 'toutes' && !listes.some(l => l.liste === voulue)) throw new Refus(400, 'liste');
    const par = new Map();
    for (const l of listes) for (const i of voulue === 'toutes' || l.liste === voulue ? l.inscrits : []) {
        const email = normaliser(i.email), deja = par.get(email);
        if (adresseValide(email)) par.set(email, { email, prenom: deja?.prenom || String(i.prenom || '').trim() });
    }
    const [suivis, desinscrits, achats] = await Promise.all([lireSuivis(supabase), lireDesinscrits(), cible.pas ? achatsDe(supabase, new Set(par.keys())) : {}]);
    if (!achats) throw new Refus(503, 'achats_illisibles');
    const n = { total: par.size, desinscrits: 0, deja: 0, acheteurs: 0, recents: 0 }, gardes = [];
    for (const p of par.values()) {
        const s = suivis.get(p.email);
        if (desinscrits.has(cle(p.email))) n.desinscrits++;
        else if (s?.envois.includes(marque)) n.deja++;
        else if (cible.pas && Object.hasOwn(achats, p.email)) n.acheteurs++;
        else if (cible.recents && s?.contacte && maintenant.getTime() - Date.parse(s.contacte) < RECENT_MS) n.recents++;
        else gardes.push(p);
    }
    return { gardes, suivis, compte: { ...n, envoyer: gardes.length } };
}

async function noterHistorique(supabase, plus) {
    const l = await lireLigne(supabase, CLE_HISTORIQUE, []), liste = Array.isArray(l) ? l : [], avant = liste.find(x => x.id === plus.id);
    const n = avant ? { ...avant, envoyes: avant.envoyes + plus.envoyes, refuses: avant.refuses + plus.refuses } : plus;
    await ecrireLigne(supabase, CLE_HISTORIQUE, [n, ...liste.filter(x => x.id !== plus.id)].slice(0, HISTORIQUE_MAX));
}

async function envoyerATous(supabase, c, p, admin, d) {
    const { env, envoyer, maintenant } = d, marque = empreinte(c), id = idEnvoi(p.envoi);
    if (!id) throw new Refus(400, 'envoi');
    const essais = await lireLigne(supabase, CLE_ESSAIS, {});
    if (!Object.hasOwn(essais, marque)) throw new Refus(409, 'essai_requis');
    const message = await redacteur(c, d), { gardes, suivis } = await destinataires(supabase, p.cible, marque, d);
    const par = String(admin.username || ''), debut = Date.now(), r = { envoyes: 0, refuses: 0 };
    let i = 0, panne = false, note = true;
    while (i < gardes.length && note && !panne && (i === 0 || Date.now() - debut < d.budget)) {
        const lot = gardes.slice(i, i + TAILLE);
        const res = await envoyer(lot.map(x => ({ from: env.TICKET_FROM_EMAIL, to: x.email, ...message(x.email, x.prenom), headers: entetes(x.email, env) })), { idempotence: `${id}-${marque}` });
        const ok = res.filter(x => x.ok).map(x => x.email), non = res.filter(x => !x.ok).map(x => x.email);
        /* lot entier refusé : panne chez l'expéditeur, on s'arrête et personne n'est marqué */
        if (!ok.length) { panne = true; break; }
        note = await noterEnvoi(supabase, suivis, ok, { empreinte: marque, le: maintenant.toISOString(), par });
        if (non.length) note = (await noterEnvoi(supabase, suivis, non, { empreinte: marque })) && note;
        r.envoyes += ok.length; r.refuses += non.length; i += lot.length;
    }
    if (r.envoyes || r.refuses) await noterHistorique(supabase, { id, t: maintenant.toISOString(), par, modele: c.modele, page: c.page, sujet: message('preview@makenaevents.com', '').subject, liste: p.cible.liste, ...r }).catch(e => { console.error('admin-campagne : historique', e.message); });
    const reste = gardes.length - i;
    if (panne) return json(502, { error: 'Sending stopped.', code: 'panne', ...r, reste });
    if (!note) return json(500, { error: 'Sending stopped: progress not saved.', code: 'suivi', ...r, reste });
    return json(200, { ...r, reste });
}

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
    envoi: envoyerATous,
};

async function accueil(supabase, { env, lirePages }) {
    const [pages, historique] = await Promise.all([lirePages({}), lireLigne(supabase, CLE_HISTORIQUE, [])]), m = mails.emails();
    return json(200, {
        pret: !!lien('probe@makena.test', env), historique: Array.isArray(historique) ? historique : [],
        modeles: MODELES.map(k => ({ cle: k, ...Object.fromEntries(['theme', ...Object.keys(TAILLES)].map(x => [x, m['camp_' + k][x] || ''])) })),
        pages: pages.map(({ slug, genre, chemin, nom, dates, photos, vend }) => ({ slug, genre, chemin, nom, dates, photos, vend })),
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
        if (['essai', 'envoi'].includes(p.action)) {
            if (!env.RESEND_API_KEY || !env.TICKET_FROM_EMAIL) throw new Refus(500, 'email_non_configure');
            /* e-mail marketing : jamais sans lien de désinscription */
            if (!lien('probe@makena.test', env)) throw new Refus(424, 'unsubscribe_not_configured');
        }
        return await ACTIONS[p.action](supabase, contenuPropre(p.contenu), p, admin, d);
    } catch (e) {
        if (e instanceof Refus) return json(e.statut, { error: e.code, code: e.code, ...e.plus });
        console.error('admin-campagne :', e.message);
        return json(500, { error: 'Could not do this.', code: 'panne' });
    }
}

exports.traiter = traiter;
exports.handler = event => traiter(event);
