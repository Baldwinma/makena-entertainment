// Fonction planifiée (netlify.toml, chaque heure) de « Get notified » : quand une destination, une soirée ou un séjour ouvre ses ventes, chaque
// inscrit pas encore prévenu reçoit un seul e-mail avec le lien de la page. Il part seulement si la page vend aujourd'hui
// et qu'au moins un billet s'achète vraiment. Textes, heure et interrupteur : Admin › Réglages › E-mails.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { getBaseUrl } = require('./lib/url-site');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { pagesEnVente, pagesMail } = require('./lib/noms-soirees');
const { visuelPage, lienSuivi } = require('./lib/annonce-mail');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { venteFermee } = require('./lib/ticket-catalog');
const { envoyerParLots, envoyerEtNoter, BUDGET_MS } = require('./lib/envoi-lots');
const { ensembleDesinscrits, joignables, lireProd, lien, entetes } = require('./lib/desinscription');
const mails = require('./lib/emails-site');
const { message } = require('./lib/groupes');
const { heureParis } = require('./lib/heure-paris');

const PREFIXE = 'site:liste:notif:';
const HEURE_DEFAUT = 9;

const pasPrevenu = v => !v.alerte;

/** Inscrits retenus par `garder` (défaut : pas encore prévenus), par page : Map slug → [{ key, v }]. */
function enAttente(lignes, garder = pasPrevenu) {
    const par = new Map();
    for (const l of lignes) {
        let v;
        try { v = JSON.parse(l.value); } catch { continue; }
        if (!v || typeof v.email !== 'string' || !garder(v)) continue;
        const slug = String(l.key).slice(PREFIXE.length).split(':')[0];
        if (!slug) continue;
        if (!par.has(slug)) par.set(slug, []);
        par.get(slug).push({ key: l.key, v });
    }
    return par;
}

/** Un billet de la page s'achète maintenant. */
async function unBilletLibre(billets, dispo, fermee) {
    for (const id of billets) {
        if (fermee(id)) continue;
        const d = await dispo(id).catch(e => { console.error('ouverture-alerte: availability', id, e.message); return null; });
        if (d && !d.soldOut && d.activeTier) return true;
    }
    return false;
}

/** Un séjour a son propre e-mail : réservations, pas billets. */
const typeDe = d => (d.genre === 'voyage' ? 'ouverture_sejour' : 'ouverture');
/** E-mail allumé et heure atteinte. */
function permis(type, maintenant) {
    const g = mails.emails()[type];
    const heure = Number.isInteger(g.heure) && g.heure >= 0 && g.heure <= 23 ? g.heure : HEURE_DEFAUT;
    return g.actif !== false && heureParis(maintenant) >= heure;
}

function rediger(type, v, d, slug, { base, env, periode, campagne = slug, visuel }) {
    const valeurs = { city: d.ville, dates: periode(d.debut, d.fin), name: v.prenom || 'there' };
    const doux = 'color:inherit';
    const pied = `${mails.html(mails.emails()[type].pied, valeurs, doux)} <a href="${mails.echapper(lien(v.email, env))}" style="${doux}">Unsubscribe</a>`;
    const m = message(type, valeurs, lienSuivi(base, d.chemin, campagne, 'get_notified'), '', pied, visuel);
    return { from: env.TICKET_FROM_EMAIL, to: v.email, subject: m.subject, html: m.html, headers: entetes(v.email, env) };
}

/** Photo, dates, prix et soirées de la page, pour l'affiche. Illisible : l'e-mail part avec ses couleurs, sans ces blocs. */
async function visuelDe(type, slug, { fiches, dispo, base, campagne = slug }) {
    const [f = null] = await fiches(new Set([slug])).catch(e => { console.error('e-mail : page illisible', slug, e.message); return []; });
    return visuelPage(f, { theme: mails.emails()[type].theme, dispo, base, campagne, source: 'get_notified' });
}

/** Ce dont un envoi a besoin ; tout se remplace dans les tests. */
const outils = (supabase, o = {}) => ({
    env: process.env,
    envoyer: envoyerParLots,
    lireDesinscrits: ensembleDesinscrits, lireMarque: lireProd,
    ouvertes: pagesEnVente,
    fiches: o.ouvertes ? async () => [] : slugs => pagesMail({ slugs }),
    dispo: id => getAvailabilityForTicket(supabase, id),
    fermee: venteFermee,
    charger: async () => { await chargerBilletsSite(); if (!await mails.chargerEmails()) throw new Error('emails settings unavailable'); },
    maintenant: new Date(),
    budget: BUDGET_MS,
    ...o
});
const lireInscrits = supabase => toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
function verifierEnvoi(env) {
    if (!env.RESEND_API_KEY || !env.TICKET_FROM_EMAIL) throw new Error('email sending is not configured');
    if (!lien('probe@makena.test', env)) throw new Error('unsubscribe link is not configured');
}
/** Ajoute `plus` à chaque ligne d'inscrit. */
async function marquer(supabase, lignes, plus, quoi) {
    for (let i = 0; i < lignes.length; i += 500) {
        const { error } = await supabase.from('app_settings').upsert(lignes.slice(i, i + 500).map(x => ({ key: x.key, value: JSON.stringify({ ...x.v, ...plus }) })), { onConflict: 'key' });
        if (error) console.error(quoi, 'not marked', error.message);
    }
}

async function traiterOuvertures(supabase, o) {
    const { env, envoyer, lireDesinscrits, lireMarque, ouvertes, fiches, dispo, fermee, charger, maintenant, budget } = outils(supabase, o), fin = Date.now() + budget;
    const r = { envoyes: 0, erreurs: 0, exclus: 0 };
    const par = enAttente(await lireInscrits(supabase));
    if (!par.size) return r;
    await charger(); /* réglages illisibles : on ne sait pas si l'e-mail est coupé, donc aucun envoi */
    const iso = maintenant.toISOString();
    const pages = await ouvertes(new Set(par.keys()), iso.slice(0, 10));
    const prets = [];
    for (const [slug, d] of pages) if (par.has(slug) && permis(typeDe(d), maintenant) && (d.libre || await unBilletLibre(d.billets, dispo, fermee))) prets.push([slug, d]);
    if (!prets.length) return r;
    verifierEnvoi(env);
    const desinscrits = await lireDesinscrits(); /* illisible : lève, aucun envoi */
    const { periode } = await import('./lib/site/format.mjs');
    const base = getBaseUrl(null).replace(/\/$/, '');
    const prevenir = (slug, lignes) => marquer(supabase, lignes, { alerte: iso }, 'ouverture-alerte: ' + slug);
    /* destinations d'abord : inscrit à la ville et à une de ses soirées, on reçoit un seul e-mail, celui de la ville */
    prets.sort((a, b) => (a[1].genre === 'evenement') - (b[1].genre === 'evenement'));
    const prevenus = new Map();
    for (const [n, [slug, d]] of prets.entries()) {
        if (n && Date.now() >= fin) break; /* la suite au passage suivant */
        const deja = prevenus.get(d.parent) || new Set();
        const abonnes = await joignables(par.get(slug), desinscrits, { lire: lireMarque });
        r.exclus += par.get(slug).length - abonnes.length;
        const cibles = abonnes.filter(x => !deja.has(x.v.email));
        if (!cibles.length) continue;
        /* identifiant fixe : le même lot rejoué après une coupure ne part pas deux fois */
        const visuel = await visuelDe(typeDe(d), slug, { fiches, dispo, base });
        const recus = new Set(); prevenus.set(d.chemin, recus);
        const noter = async partis => {
            partis.forEach(x => recus.add(x.v.email));
            await prevenir(slug, partis);
            /* les soirées de cette ville : mêmes personnes marquées tout de suite, pas de second e-mail si le temps manque */
            for (const [s, x] of prets) if (x.parent === d.chemin) await prevenir(s, par.get(s).filter(l => partis.some(p => p.v.email === l.v.email)));
        };
        const e = await envoyerEtNoter(cibles, { rediger: x => rediger(typeDe(d), x.v, d, slug, { base, env, periode, visuel }), noter, envoyer, fin, idempotence: `ouverture-${slug}-${d.debut}` });
        r.envoyes += e.envoyes;
        r.erreurs += e.erreurs;
    }
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('ouverture-alerte: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await traiterOuvertures(supabase);
        console.log('ouverture-alerte:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('ouverture-alerte: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

Object.assign(exports, { traiterOuvertures, outils, lireInscrits, enAttente, unBilletLibre, permis, rediger, visuelDe, verifierEnvoi, marquer });
