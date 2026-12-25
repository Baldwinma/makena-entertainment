// Fonction planifiée (netlify.toml, chaque heure) de « Get notified » : quand les ventes d'une destination ouvrent, chaque
// inscrit pas encore prévenu reçoit un seul e-mail avec le lien de la page. Il part seulement si la page vend aujourd'hui
// et qu'au moins un billet s'achète vraiment. Textes, heure et interrupteur : Admin › Réglages › E-mails.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { getBaseUrl } = require('./lib/url-site');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { destinationsEnVente } = require('./lib/noms-soirees');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { venteFermee } = require('./lib/ticket-catalog');
const { envoyerParLots } = require('./lib/envoi-lots');
const { ensembleDesinscrits, cle, lien, entetes } = require('./lib/desinscription');
const mails = require('./lib/emails-site');
const { message } = require('./lib/groupes');

const PREFIXE = 'site:liste:notif:';
const HEURE_DEFAUT = 9;

const heureParis = d => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).format(d));

/** Inscrits pas encore prévenus, par destination : Map slug → [{ key, v }]. */
function enAttente(lignes) {
    const par = new Map();
    for (const l of lignes) {
        let v;
        try { v = JSON.parse(l.value); } catch { continue; }
        if (!v || typeof v.email !== 'string' || v.alerte) continue;
        const slug = String(l.key).slice(PREFIXE.length).split(':')[0];
        if (!slug) continue;
        if (!par.has(slug)) par.set(slug, []);
        par.get(slug).push({ key: l.key, v });
    }
    return par;
}

/** Un billet de la destination s'achète maintenant. */
async function unBilletLibre(billets, dispo, fermee) {
    for (const id of billets) {
        if (fermee(id)) continue;
        const d = await dispo(id).catch(e => { console.error('ouverture-alerte: availability', id, e.message); return null; });
        if (d && !d.soldOut && d.activeTier) return true;
    }
    return false;
}

function rediger(v, d, slug, base, env, periode) {
    const valeurs = { city: d.ville, dates: periode(d.debut, d.fin), name: v.prenom || 'there' };
    const m = message('ouverture', valeurs, `${base}${d.chemin}?utm_source=get_notified&utm_medium=email&utm_campaign=${encodeURIComponent(slug)}`);
    const pied = `<p style="font-family:Arial,sans-serif;font-size:12px;color:#6b7280;max-width:600px;margin:24px auto 0">${mails.html(mails.emails().ouverture.pied, valeurs, 'color:inherit')} <a href="${mails.echapper(lien(v.email, env))}" style="color:#6b7280">Unsubscribe</a></p>`;
    return { from: env.TICKET_FROM_EMAIL, to: v.email, subject: m.subject, html: m.html + pied, headers: entetes(v.email, env) };
}

async function traiterOuvertures(supabase, {
    env = process.env,
    envoyer = envoyerParLots,
    lireDesinscrits = ensembleDesinscrits,
    ouvertes = destinationsEnVente,
    dispo = id => getAvailabilityForTicket(supabase, id),
    fermee = venteFermee,
    charger = async () => { await chargerBilletsSite(); if (!await mails.chargerEmails()) throw new Error('emails settings unavailable'); },
    maintenant = new Date()
} = {}) {
    const r = { envoyes: 0, erreurs: 0, exclus: 0 };
    const par = enAttente(await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key')));
    if (!par.size) return r;
    await charger(); /* réglages illisibles : on ne sait pas si l'e-mail est coupé, donc aucun envoi */
    const reglage = mails.emails().ouverture;
    const heure = Number.isInteger(reglage.heure) && reglage.heure >= 0 && reglage.heure <= 23 ? reglage.heure : HEURE_DEFAUT;
    if (reglage.actif === false || heureParis(maintenant) < heure) return r;
    const iso = maintenant.toISOString();
    const pages = await ouvertes(new Set(par.keys()), iso.slice(0, 10));
    const prets = [];
    for (const [slug, d] of pages) if (par.has(slug) && await unBilletLibre(d.billets, dispo, fermee)) prets.push([slug, d]);
    if (!prets.length) return r;
    if (!env.RESEND_API_KEY || !env.TICKET_FROM_EMAIL) throw new Error('email sending is not configured');
    if (!lien('probe@makena.test', env)) throw new Error('unsubscribe link is not configured');
    const desinscrits = await lireDesinscrits(); /* illisible : lève, aucun envoi */
    const { periode } = await import('./lib/site/format.mjs');
    const base = getBaseUrl(null).replace(/\/$/, '');
    for (const [slug, d] of prets) {
        const cibles = par.get(slug).filter(x => !desinscrits.has(cle(x.v.email)));
        r.exclus += par.get(slug).length - cibles.length;
        if (!cibles.length) continue;
        /* identifiant fixe : le même lot rejoué après une coupure ne part pas deux fois */
        const resultats = await envoyer(cibles.map(x => rediger(x.v, d, slug, base, env, periode)), { idempotence: `ouverture-${slug}-${d.debut}` });
        const partis = cibles.filter((_, i) => resultats[i] && resultats[i].ok);
        r.envoyes += partis.length;
        r.erreurs += cibles.length - partis.length;
        for (let i = 0; i < partis.length; i += 500) {
            const { error } = await supabase.from('app_settings').upsert(partis.slice(i, i + 500).map(x => ({ key: x.key, value: JSON.stringify({ ...x.v, alerte: iso }) })), { onConflict: 'key' });
            if (error) console.error('ouverture-alerte: not marked', slug, error.message);
        }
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

exports.traiterOuvertures = traiterOuvertures;
