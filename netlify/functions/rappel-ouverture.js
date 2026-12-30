// Fonction planifiée (netlify.toml, chaque heure) de « Get notified » : quelques jours après l'e-mail d'ouverture, un seul rappel
// à l'inscrit qui n'a rien acheté depuis son inscription. Délai, textes et interrupteur : Admin › Réglages › E-mails.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { getBaseUrl } = require('./lib/url-site');
const { cle, normaliser } = require('./lib/desinscription');
const mails = require('./lib/emails-site');
const { outils, lireInscrits, enAttente, unBilletLibre, permis, rediger, visuelDe, verifierEnvoi, marquer } = require('./ouverture-alerte');

const TYPE = 'ouverture_rappel';
const JOUR_MS = 864e5;
const JOURS_DEFAUT = 3;
const RETARD_MAX = 14; /* jours : rappel rallumé après une longue coupure, les vieux inscrits ne reçoivent rien */

/** Adresse → date de son dernier achat (billets ou séjour payé). Lève si la base ne répond pas : dans le doute, aucun rappel. */
async function achats(supabase) {
    const [commandes, sejours] = await Promise.all([
        toutesLignes(() => supabase.from('event_orders').select('id, customer_email, purchased_at').order('id')),
        toutesLignes(() => supabase.from('trip_bookings').select('id, primary_email, paid_at').eq('payment_status', 'paid').order('id'))
    ]);
    const dernier = new Map();
    for (const [email, le] of [...commandes.map(c => [c.customer_email, c.purchased_at]), ...sejours.map(s => [s.primary_email, s.paid_at])]) {
        const k = normaliser(email), t = Date.parse(le) || 0;
        if (k) dernier.set(k, Math.max(dernier.get(k) || 0, t));
    }
    return dernier;
}

async function traiterRappels(supabase, o) {
    const { env, envoyer, lireDesinscrits, ouvertes, fiches, dispo, fermee, charger, maintenant } = outils(supabase, o);
    const r = { envoyes: 0, erreurs: 0, acheteurs: 0 };
    const prevenus = enAttente(await lireInscrits(supabase), v => v.alerte && !v.rappel);
    if (!prevenus.size) return r;
    await charger(); /* réglages illisibles : on ne sait pas si le rappel est coupé, donc aucun envoi */
    if (!permis(TYPE, maintenant)) return r;
    const n = mails.emails()[TYPE].jours, delai = Number.isFinite(n) && n >= 1 ? n : JOURS_DEFAUT;
    const age = v => (maintenant - Date.parse(v.alerte)) / JOUR_MS;
    const par = new Map([...prevenus].map(([slug, l]) => [slug, l.filter(x => age(x.v) >= delai && age(x.v) < delai + RETARD_MAX)]).filter(([, l]) => l.length));
    if (!par.size) return r;
    const pages = await ouvertes(new Set(par.keys()), maintenant.toISOString().slice(0, 10));
    const prets = [];
    for (const [slug, d] of pages) if (par.has(slug) && (d.libre || await unBilletLibre(d.billets, dispo, fermee))) prets.push([slug, d]);
    if (!prets.length) return r;
    verifierEnvoi(env);
    const [desinscrits, dernier] = await Promise.all([lireDesinscrits(), achats(supabase)]);
    const aAchete = v => (dernier.get(normaliser(v.email)) ?? -1) >= (Date.parse(v.t) || 0);
    const { periode } = await import('./lib/site/format.mjs');
    const contexte = { base: getBaseUrl(null).replace(/\/$/, ''), env, periode };
    /* destinations d'abord ; une personne inscrite à plusieurs pages reçoit un seul e-mail par passage */
    prets.sort((a, b) => (a[1].genre === 'evenement') - (b[1].genre === 'evenement'));
    const servis = new Set();
    for (const [slug, d] of prets) {
        const abonnes = par.get(slug).filter(x => !desinscrits.has(cle(x.v.email)));
        r.acheteurs += abonnes.filter(x => aAchete(x.v)).length;
        const restants = abonnes.filter(x => !aAchete(x.v)), noter = l => marquer(supabase, l, { rappel: maintenant.toISOString() }, 'rappel-ouverture: ' + slug);
        await noter(restants.filter(x => servis.has(normaliser(x.v.email))));
        const cibles = restants.filter(x => !servis.has(normaliser(x.v.email)));
        if (!cibles.length) continue;
        const campagne = slug + '-rappel', visuel = await visuelDe(TYPE, slug, { fiches, dispo, base: contexte.base, campagne });
        const resultats = await envoyer(cibles.map(x => rediger(TYPE, x.v, d, slug, { ...contexte, campagne, visuel })), { idempotence: `rappel-${slug}-${d.debut}` });
        const partis = cibles.filter((_, i) => resultats[i] && resultats[i].ok);
        r.envoyes += partis.length;
        r.erreurs += cibles.length - partis.length;
        partis.forEach(x => servis.add(normaliser(x.v.email)));
        await noter(partis);
    }
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('rappel-ouverture: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await traiterRappels(supabase);
        console.log('rappel-ouverture:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('rappel-ouverture: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

Object.assign(exports, { traiterRappels, achats });
