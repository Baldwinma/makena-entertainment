// Fonction planifiée (netlify.toml, chaque jour) : e-mails automatiques autour d'une soirée (AU6).
// Veille : « See you tomorrow », jour J : « tonight » (heure, lieu), lendemain : « How was it? » avec le lien d'avis
// (5 étoiles cliquables). Un e-mail par client et par soirée, même avec plusieurs billets ; jamais renvoyé
// (marque app_settings « site:rappel:<étape>:<billet>:<empreinte> ») ; un envoi raté repart au passage suivant.
// Chaque e-mail se coupe et se réécrit dans l'admin (Réglages › E-mails). Les pass (plusieurs dates) n'ont pas de date
// unique : chaque soirée choisie a son propre billet, rappelé à sa date.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { envoyerResend } = require('./lib/echeances');
const { getBaseUrl } = require('./lib/url-site');
const { listTicketDefinitions } = require('./lib/ticket-catalog');
const { nomsSoirees, liensSoirees } = require('./lib/noms-soirees');
const mails = require('./lib/emails-site');
const avis = require('./lib/avis');

const MARQUE = 'site:rappel:';
const JOUR = 864e5;
const ETAPES = { 1: 'soiree_veille', 0: 'soiree_jour', [-1]: 'soiree_lendemain' };
const COURT = { soiree_veille: 'veille', soiree_jour: 'jour', soiree_lendemain: 'lendemain' };

/** Jour (minuit UTC) d'une date « June 5, 2027 » ; null pour une plage (« June 5 - June 13, 2027 ») ou une date illisible. */
function jourDe(date) {
    const d = String(date || '');
    if (/\s[-–]\s/.test(d)) return null;
    const t = Date.parse(d + ' UTC');
    return Number.isFinite(t) ? Math.floor(t / JOUR) : null;
}

const G = 'color:inherit';
function corps(m, v, lien, etoiles) {
    const details = [v.date, v.time, v.venue].filter(Boolean).map(mails.echapper).join(' · ');
    const notes = etoiles ? `<p style="margin:20px 0 4px;font-size:26px;letter-spacing:6px">${[1, 2, 3, 4, 5].map(n =>
        `<a href="${mails.echapper(etoiles(n))}" style="color:#f59e0b;text-decoration:none" aria-label="${n} star${n > 1 ? 's' : ''}">★</a>`).join('')}</p>` : '';
    const html = `
        <div style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:600px;margin:0 auto">
            <h1 style="margin-bottom:8px">${mails.html(m.titre, v, G)}</h1>
            ${details ? `<p style="margin:0 0 8px;font-weight:700">${details}</p>` : ''}
            <p style="margin-top:0">${mails.html(m.intro, v, G)}</p>${notes}
            <p style="margin:24px 0"><a href="${mails.echapper(lien)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:#111827;color:#fff;text-decoration:none;font-weight:700">${mails.html(m.bouton, v, G)}</a></p>
        </div>`;
    return { subject: mails.texte(m.sujet, v), html };
}

async function traiterRappels(supabase, {
    envoyer = envoyerResend,
    definitions = listTicketDefinitions,
    liens = () => liensSoirees(),
    noms = () => nomsSoirees(),
    charger = () => mails.chargerEmails(),
    maintenant = new Date()
} = {}) {
    const r = { envoyes: 0, erreurs: 0 };
    const aujourdhui = Math.floor(maintenant.getTime() / JOUR);
    const etapeDe = new Map();
    for (const d of definitions()) {
        const j = jourDe(d.date);
        if (j === null) continue;
        const type = ETAPES[j - aujourdhui];
        if (type) etapeDe.set(d.id, { type, def: d });
    }
    if (!etapeDe.size) return r;
    await Promise.resolve(charger()).catch(() => false);
    const modeles = mails.emails();
    const actifs = [...etapeDe].filter(([, e]) => modeles[e.type] && modeles[e.type].actif !== false);
    if (!actifs.length) return r;
    const ids = actifs.map(([id]) => id);
    const billets = await toutesLignes(() => supabase.from('event_tickets').select('ticket_code, ticket_id, holder_email, holder_name, status')
        .in('ticket_id', ids).eq('status', 'valid').order('ticket_code'));
    /* un envoi par (soirée, e-mail) */
    const envois = new Map();
    for (const t of billets) {
        const email = String(t.holder_email || '').trim().toLowerCase();
        if (!email.includes('@') || !etapeDe.has(t.ticket_id)) continue;
        const { type } = etapeDe.get(t.ticket_id);
        const cle = MARQUE + COURT[type] + ':' + t.ticket_id + ':' + avis.empreinte(email);
        if (!envois.has(cle)) envois.set(cle, { cle, email, billet: t.ticket_id, type, nom: String(t.holder_name || '').trim().split(/\s+/)[0] });
    }
    if (!envois.size) return r;
    const cles = [...envois.keys()];
    const deja = new Set();
    for (let i = 0; i < cles.length; i += 200) {
        const { data, error } = await supabase.from('app_settings').select('key').in('key', cles.slice(i, i + 200));
        if (error) throw error;
        for (const l of data || []) deja.add(l.key);
    }
    const [carteLiens, carteNoms] = await Promise.all([liens(), noms()]);
    const base = getBaseUrl(null).replace(/\/$/, '');
    for (const e of envois.values()) {
        if (deja.has(e.cle)) continue;
        const { def } = etapeDe.get(e.billet);
        const chemin = carteLiens.get(e.billet) || '/';
        const v = { event: carteNoms.get(e.billet) || def.name || 'your night', name: e.nom || 'there', date: def.date || '', time: def.time || '', venue: def.location || '' };
        let m;
        if (e.type === 'soiree_lendemain') {
            const page = base + chemin.split('#')[0];
            const c = encodeURIComponent(avis.jeton(e.billet, e.email));
            const etoiles = n => `${page}?avis=${c}&n=${n}#avis`;
            m = corps(modeles[e.type], { ...v, date: '', time: '', venue: '' }, etoiles(5), etoiles);
        } else {
            m = corps(modeles[e.type], v, base + chemin);
        }
        try {
            await envoyer({ to: e.email, ...m, cle: e.cle.slice(MARQUE.length).replace(/:/g, '-') });
        } catch (err) {
            r.erreurs++;
            console.error('rappels-soirees: not sent', e.billet, err && err.message);
            continue;
        }
        const { error } = await supabase.from('app_settings').upsert({ key: e.cle, value: JSON.stringify({ envoye: maintenant.toISOString() }) }, { onConflict: 'key' });
        if (error) console.error('rappels-soirees: not marked', e.cle, error.message);
        r.envoyes++;
    }
    return r;
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('rappels-soirees: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await traiterRappels(supabase);
        console.log('rappels-soirees:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('rappels-soirees: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

exports.traiterRappels = traiterRappels;
