// Fonction planifiée (netlify.toml, chaque heure) du paiement groupé :
// - 24 h avant le délai, un rappel aux personnes qui n'ont pas payé (une fois) ;
// - au délai, le bilan à l'organisateur (qui a payé, qui n'a pas payé), une fois.
// Les places non payées sont remises en vente d'elles-mêmes (leur réservation expire au délai). Rien n'est remboursé.
const { getSupabase } = require('./lib/supabase');
const { soireeMail } = require('./lib/soiree-mail');
const { toutesLignes } = require('./lib/lignes');
const { envoyerResend } = require('./lib/echeances');
const { getBaseUrl } = require('./lib/url-site');
const mails = require('./lib/emails-site');
const G = require('./lib/groupes');
const push = require('./lib/push');
const dire = require('./lib/push-messages');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { venteFermee } = require('./lib/ticket-catalog');
const { premiereFin } = require('./lib/places-pass');

const RECENT_MS = 6 * 3600e3;    /* groupe créé la veille de la soirée : pas de rappel juste après l'invitation */
const ABANDON_MS = 72 * 3600e3;  /* bilan toujours refusé après ce temps : on arrête d'essayer */

/** Change le groupe tel qu'il est maintenant : un ami ajouté ou retiré pendant les envois n'est pas effacé. */
async function noter(supabase, g, plus) {
    await G.ecrire(supabase, { ...(await G.lire(supabase, g.id) || g), ...plus });
}

/** Rappel aux personnes qui n'ont pas payé. Une adresse refusée n'arrête pas les suivantes ; elle seule est réessayée. */
async function rappeler(supabase, g, etats, { envoyer, maintenant, base, r }) {
    const t = maintenant.getTime();
    if (g.rappel || mails.emails().groupe_rappel.actif === false || t < Date.parse(g.expire) - G.RAPPEL_H * 3600e3 || t < Date.parse(g.cree) + RECENT_MS) return;
    const fin = premiereFin(g.ticketId, g.packageEvents);
    if (venteFermee(g.ticketId) || (fin && fin <= maintenant)) return; /* soirée retirée de la vente ou finie : elle ne se paie plus */
    const deja = new Set(g.rappeles || []), ks = g.parts.map((_, k) => k).filter(k => etats[k] === 'pending' && !deja.has(k));
    const visuel = ks.length ? await soireeMail(g.ticketId) : {};
    let rates = 0;
    for (const k of ks) {
        try {
            await envoyer({ to: g.parts[k].email, ...G.message('groupe_rappel', G.valeurs(g, k), G.lienPart(base, g, k), '', '', visuel), cle: `groupe-rappel-${g.id}-${k}-${Date.parse(g.expire)}` });
            deja.add(k); r.rappels++;
        } catch (e) { rates++; console.error('groupes-echeances: reminder not sent', g.id, k, e && e.message); }
    }
    if (rates) r.erreurs++;
    await noter(supabase, g, rates ? { rappeles: [...deja] } : { rappel: true });
}

/** Délai passé : bilan à l'organisateur, puis groupe clos. */
async function cloturer(supabase, g, etats, { envoyer, maintenant, base, r }) {
    const payes = etats.filter(e => e === 'paid').length;
    const liste = `<ul style="margin:0;padding-left:20px;font-size:16px;line-height:1.7">${g.parts.map((p, k) => (p.retire ? '' : `<li>${mails.echapper(p.nom)} : ${etats[k] === 'paid' ? 'paid ✓' : 'not paid, spot back on sale'}</li>`)).join('')}</ul>`;
    try {
        await envoyer({ to: g.parts[0].email, ...G.message('groupe_fin', { ...G.valeurs(g, 0), paid: String(payes) }, G.lienPart(base, g, 0), liste, '', await soireeMail(g.ticketId)), cle: `groupe-fin-${g.id}` });
        r.bilans++;
    } catch (e) {
        if (maintenant.getTime() < Date.parse(g.expire) + ABANDON_MS) throw e;
        console.error('groupes-echeances: summary given up', g.id, e && e.message);
    }
    await noter(supabase, g, { clos: true });
    await push.prevenir('groupe', dire.groupeFini(g.nomSoiree || 'Makena', payes, G.actives(g).length), { id: 'fin-' + g.id, supabase });
}

async function traiterGroupes(supabase, { envoyer = envoyerResend, maintenant = new Date() } = {}) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', G.PREFIXE + '%').order('key'));
    await Promise.all([mails.chargerEmails().catch(() => false), chargerBilletsSite()]);
    const base = getBaseUrl(null);
    const iso = maintenant.toISOString();
    const r = { rappels: 0, bilans: 0, erreurs: 0 };
    for (const l of lignes) {
        let g;
        try { g = JSON.parse(l.value); } catch { continue; }
        if (!g || g.clos || !Array.isArray(g.parts)) continue;
        try {
            const etats = await G.statuts(supabase, g, iso);
            const avantDelai = iso < g.expire;
            if (avantDelai) await rappeler(supabase, g, etats, { envoyer, maintenant, base, r });
            else if (!etats.includes('pending')) await cloturer(supabase, g, etats, { envoyer, maintenant, base, r });
        } catch (e) {
            r.erreurs++;
            console.error('groupes-echeances:', g.id, e && e.message);
        }
    }
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('groupes-echeances: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await traiterGroupes(supabase);
        console.log('groupes-echeances:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('groupes-echeances: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

exports.traiterGroupes = traiterGroupes;
