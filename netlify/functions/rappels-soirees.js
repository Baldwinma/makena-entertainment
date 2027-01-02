// Fonction planifiée (netlify.toml, chaque jour) : e-mails automatiques autour d'une soirée (AU6).
// Veille : « See you tomorrow », jour J : « tonight » (heure, lieu), lendemain : « How was it? » avec le lien d'avis
// (5 étoiles cliquables). Un e-mail par client et par soirée, même avec plusieurs billets ; jamais renvoyé
// (marque app_settings « site:rappel:<étape>:<billet>:<empreinte> ») ; un envoi raté repart au passage suivant.
// Chaque e-mail se coupe et se réécrit dans l'admin (Réglages › E-mails). Les pass (plusieurs dates) n'ont pas de date
// unique : chaque soirée choisie a son propre billet, rappelé à sa date.
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { envoyerEtNoter, envoyerParLots, BUDGET_MS } = require('./lib/envoi-lots');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { getBaseUrl } = require('./lib/url-site');
const { listTicketDefinitions } = require('./lib/ticket-catalog');
const { nomsSoirees, liensSoirees } = require('./lib/noms-soirees');
const mails = require('./lib/emails-site');
const avis = require('./lib/avis');
const gab = require('./lib/gabarit-mail');
const { fichesSoirees, photoSoiree, lignesSoiree } = require('./lib/soiree-mail');

const MARQUE = 'site:rappel:';
/* soirée reportée : ce qui est parti pour l'ancienne date ne compte pas (marque sans date : ancienne, déjà envoyé) */
const memeDate = (marque, date) => { try { const d = JSON.parse(marque).date; return !d || d === date; } catch { return true; } };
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
/** soiree : { photo, fiche } ; sans elle, les détails du billet suffisent. */
function corps(m, v, lien, etoiles, { photo = '', fiche = null } = {}) {
    const details = etoiles ? [] : lignesSoiree(fiche, v), conseils = etoiles || !m.conseils_voir ? [] : String(m.conseils || '').split('\n').map(x => x.trim()).filter(Boolean);
    const notes = etoiles ? `<p style="margin:0;font-size:38px;line-height:1.2;text-align:center">${[1, 2, 3, 4, 5].map(n =>
        `<a href="${mails.echapper(etoiles(n))}" style="display:inline-block;padding:0 6px;color:#E05A1B;text-decoration:none" aria-label="${n} star${n > 1 ? 's' : ''}">★</a>`).join('')}</p>` : '';
    return { subject: mails.texte(m.sujet, v), html: gab.page({ titre: mails.html(m.titre, v, G), photo: m.photo ? photo : '', lien, rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        details.length && gab.tableau(mails.echapper(v.event), details),
        conseils.length && gab.liste(mails.html(m.conseils_titre, v, G), conseils.map(x => mails.html(x, v, G))),
        notes && gab.rangee(notes),
        gab.rangee(gab.bouton(lien, mails.html(m.bouton, v, G))),
    ], pied: mails.html(mails.emails().pied, v, G) }) };
}

async function traiterRappels(supabase, {
    envoyer = envoyerParLots,
    /* billets ajoutés dans l'Admin : lus d'abord, sinon leurs acheteurs ne reçoivent rien */
    definitions = async () => { await chargerBilletsSite(); return listTicketDefinitions(); },
    liens = () => liensSoirees(),
    noms = () => nomsSoirees(),
    fiches = () => fichesSoirees(),
    lireImage = undefined,
    charger = () => mails.chargerEmails(),
    budget = BUDGET_MS,
    maintenant = new Date()
} = {}) {
    const fin = Date.now() + budget;
    const r = { envoyes: 0, erreurs: 0 };
    const aujourdhui = Math.floor(maintenant.getTime() / JOUR);
    const etapeDe = new Map();
    for (const d of await definitions()) {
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
        const { data, error } = await supabase.from('app_settings').select('key, value').in('key', cles.slice(i, i + 200));
        if (error) throw error;
        for (const l of data || []) if (memeDate(l.value, etapeDe.get(envois.get(l.key).billet).def.date)) deja.add(l.key);
    }
    const [carteLiens, carteNoms, carteFiches, lieux] = await Promise.all([liens(), noms(), fiches(), require('./lib/contenu-soiree').lieuxDe(supabase, ids)]);
    const photos = new Map(await Promise.all(ids.map(async id => [id, await photoSoiree(carteFiches.get(id), lireImage)])));
    const base = getBaseUrl(null).replace(/\/$/, '');
    const rediger = e => {
        const { def } = etapeDe.get(e.billet);
        const chemin = carteLiens.get(e.billet) || '/';
        const v = { event: carteNoms.get(e.billet) || def.name || 'your night', name: e.nom || 'there', date: def.date || '', time: def.time || '', venue: lieux.get(e.billet) || def.location || '' };
        let m;
        if (e.type === 'soiree_lendemain') {
            const page = base + chemin.split('#')[0];
            const c = encodeURIComponent(avis.jeton(e.billet, e.email));
            const etoiles = n => `${page}?avis=${c}&n=${n}#avis`;
            m = corps(modeles[e.type], { ...v, date: '', time: '', venue: '' }, etoiles(5), etoiles, { photo: photos.get(e.billet) });
        } else {
            m = corps(modeles[e.type], v, base + chemin, null, { photo: photos.get(e.billet), fiche: carteFiches.get(e.billet) });
        }
        return { from: process.env.TICKET_FROM_EMAIL, to: e.email, ...m };
    };
    const noter = async partis => {
        const { error } = await supabase.from('app_settings').upsert(partis.map(e => ({ key: e.cle, value: JSON.stringify({ envoye: maintenant.toISOString(), date: etapeDe.get(e.billet).def.date }) })), { onConflict: 'key' });
        if (error) console.error('rappels-soirees: not marked', error.message);
    };
    /* identifiant du jour : le même lot rejoué après une coupure ne part pas deux fois */
    const { envoyes, erreurs, reste } = await envoyerEtNoter([...envois.values()].filter(e => !deja.has(e.cle)), { rediger, noter, envoyer, fin, idempotence: 'soirees-' + maintenant.toISOString().slice(0, 10) });
    if (reste) console.log('rappels-soirees: left for the next run', reste);
    return { envoyes, erreurs };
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
exports.corps = corps;
