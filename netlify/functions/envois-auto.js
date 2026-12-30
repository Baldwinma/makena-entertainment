// Fonction planifiée (netlify.toml, toutes les 10 minutes) : annonces programmées dans Admin, puis, une fois par heure, les envois
// automatiques allumés (lib/envois-auto.js). Une annonce programmée qui ne peut pas partir est dite au propriétaire (surveillance).
const { getSupabase } = require('./lib/supabase');
const mails = require('./lib/emails-site');
const { envoyerParLots } = require('./lib/envoi-lots');
const { ensembleDesinscrits, lien } = require('./lib/desinscription');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { chargerSejours } = require('./lib/trips');
const { pagesEnVente, pagesMail } = require('./lib/noms-soirees');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { venteFermee } = require('./lib/ticket-catalog');
const { envoyerPrevues } = require('./lib/campagnes-prevues');
const { lancerAutomatiques } = require('./lib/envois-auto');
const incidents = require('./lib/incidents');
const { lireInscrits, enAttente, unBilletLibre, visuelDe } = require('./ouverture-alerte');
const { achats } = require('./rappel-ouverture');

const DUREE_MS = 20000; /* Netlify coupe une fonction planifiée à 30 s : ce qui reste part au passage suivant */

/** Ce dont les envois ont besoin ; tout se remplace dans les tests. */
const outils = (supabase, o = {}) => ({
    env: process.env, envoyer: envoyerParLots, lireDesinscrits: ensembleDesinscrits, maintenant: new Date(), budget: DUREE_MS / 2, fin: Date.now() + DUREE_MS,
    lirePages: x => pagesMail(x), fiches: slugs => pagesMail(slugs ? { slugs } : {}), ouvertes: pagesEnVente, visuelDe, achats,
    dispo: id => getAvailabilityForTicket(supabase, id), libre: (billets, dispo) => unBilletLibre(billets, dispo, venteFermee),
    inscrits: async s => enAttente(await lireInscrits(s), () => true),
    messageRelance: b => require('./lib/trip-emails').messageRelance(b),
    /* réglages illisibles : on ne sait pas ce qui est coupé, donc aucun envoi */
    charger: async () => { await Promise.all([chargerBilletsSite(), chargerSejours()]); if (!await mails.chargerEmails()) throw new Error('emails settings unavailable'); },
    ...o
});

async function passer(supabase, o) {
    const d = outils(supabase, o), r = { prevues: { envoyes: 0, ratees: [] }, auto: {} };
    const pret = d.env.RESEND_API_KEY && d.env.TICKET_FROM_EMAIL && lien('probe@makena.test', d.env);
    try {
        r.prevues = await envoyerPrevues(supabase, pret ? d : { ...d, charger: async () => { throw new Error('email sending is not configured'); } });
        if (r.prevues.ratees.length) await incidents.noter(supabase, 'annonce', r.prevues.ratees, d.maintenant);
    } catch (e) { console.error('envois-auto: scheduled announcements:', e && e.message); r.prevues.erreur = true; }
    if (d.maintenant.getUTCMinutes() < 10) r.auto = await lancerAutomatiques(supabase, d);
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('envois-auto: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await passer(supabase);
        console.log('envois-auto:', JSON.stringify({ prevues: r.prevues.envoyes, ratees: r.prevues.ratees.length, auto: r.auto }));
        return { statusCode: 200, body: 'ok' };
    } catch (e) {
        console.error('envois-auto: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};
Object.assign(exports, { passer, outils });
