// Fonction planifiée (netlify.toml, chaque heure) de la liste d'attente : quand une place revient sur une soirée
// complète (remboursement, part de groupe non payée, stock augmenté dans l'admin…), chaque inscrit pas encore prévenu
// reçoit un e-mail avec le lien de la soirée. Un inscrit n'est prévenu qu'une fois ; un envoi raté repart à l'heure suivante.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { envoyerResend } = require('./lib/echeances');
const { BUDGET_MS } = require('./lib/envoi-lots');
const { getBaseUrl } = require('./lib/url-site');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { nomsSoirees, liensSoirees, pagesMail } = require('./lib/noms-soirees');
const { visuelPage } = require('./lib/annonce-mail');
const { getTicketDefinition, venteFermee } = require('./lib/ticket-catalog');
const mails = require('./lib/emails-site');
const { message } = require('./lib/groupes');
const { chargerBilletsSite } = require('./lib/site-tickets');

const PREFIXE = 'site:liste:attente:';

/** Soirée finie : le lendemain de sa dernière date (« June 5 - June 13, 2027 » → 13 juin) est passé. Date illisible : pas finie. */
function passee(billet, maintenant) {
    const date = String(getTicketDefinition(billet)?.date || '');
    const t = Date.parse(date.split(/\s+-\s+/).pop() + ' UTC');
    return Number.isFinite(t) && maintenant.getTime() > t + 2 * 864e5;
}

/** Inscrits pas encore prévenus, par billet : Map billet → [{ key, v }]. */
function enAttente(lignes) {
    const par = new Map();
    for (const l of lignes) {
        let v;
        try { v = JSON.parse(l.value); } catch { continue; }
        if (!v || typeof v.email !== 'string' || v.alerte) continue;
        const billet = String(l.key).slice(PREFIXE.length).split(':')[0];
        if (!billet) continue;
        if (!par.has(billet)) par.set(billet, []);
        par.get(billet).push({ key: l.key, v });
    }
    return par;
}

async function traiterAttente(supabase, {
    envoyer = envoyerResend,
    dispo = id => getAvailabilityForTicket(supabase, id),
    liens = () => liensSoirees(),
    noms = () => nomsSoirees(),
    fiches = () => pagesMail(),
    charger = () => chargerBilletsSite(), /* soirées de l'admin et dates limites des releases, avant de juger les places */
    maintenant = new Date(),
    budget = BUDGET_MS /* la fonction a 30 s au plus : la suite part au passage suivant */
} = {}) {
    const r = { envoyes: 0, erreurs: 0 }, fin = Date.now() + budget;
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
    const par = enAttente(lignes);
    if (!par.size) return r;
    if (await charger() === false) throw new Error('ticket settings unavailable, nobody alerted');
    const ouverts = [];
    for (const billet of par.keys()) {
        if (passee(billet, maintenant) || venteFermee(billet)) continue; /* retirée de la vente : ses places ne s'achètent pas */
        const d = await dispo(billet).catch(() => null);
        if (d && !d.soldOut && d.activeTier) ouverts.push(billet);
    }
    if (!ouverts.length) return r;
    await mails.chargerEmails().catch(() => false);
    if (mails.emails().attente.actif === false) return r; /* coupé dans l'Admin : personne n'est noté prévenu */
    const [carteLiens, carteNoms] = await Promise.all([liens(), noms()]);
    const base = getBaseUrl(null).replace(/\/$/, '');
    /* photo et prix de la soirée ; pages illisibles : l'e-mail part sans eux */
    const pages = await Promise.resolve().then(fiches).catch(e => { console.error('attente-alerte: pages', e.message); return []; });
    const iso = maintenant.toISOString();
    for (const billet of ouverts) {
        const lien = base + (carteLiens.get(billet) || '/');
        const event = carteNoms.get(billet) || getTicketDefinition(billet)?.name || 'your event';
        const f = pages.find(p => p.genre === 'evenement' && p.billets.includes(billet)) || null;
        const soiree = f ? null : pages.flatMap(p => p.soirees).find(x => x.billet === billet);
        const visuel = await visuelPage(f || { nom: event, genre: 'evenement', dates: soiree?.date || '', lieu: '', photos: [soiree?.photo], soirees: [], vend: true, billets: [billet] }, { theme: mails.emails().attente.theme, dispo, base });
        for (const { key, v } of par.get(billet)) {
            if (r.envoyes + r.erreurs && Date.now() >= fin) { r.reste = (r.reste || 0) + 1; continue; }
            try {
                await envoyer({ to: v.email, ...message('attente', { event }, lien, '', '', visuel), cle: `attente-${billet}-${key.split(':').pop()}` });
            } catch (e) {
                r.erreurs++;
                console.error('attente-alerte: not sent', billet, e && e.message);
                continue;
            }
            const { error } = await supabase.from('app_settings').upsert({ key, value: JSON.stringify({ ...v, alerte: iso }) }, { onConflict: 'key' });
            if (error) console.error('attente-alerte: not marked', key, error.message);
            r.envoyes++;
        }
    }
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('attente-alerte: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await traiterAttente(supabase);
        console.log('attente-alerte:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('attente-alerte: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

exports.traiterAttente = traiterAttente;
