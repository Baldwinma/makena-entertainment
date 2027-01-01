// Paiement groupé : l'organisateur (part 0) retire un ami qui n'a pas payé, ou annule tout le groupe.
// POST { g, t, ami? } : avec `ami` (index d'un ami), seule sa place repart en vente ; sans `ami`, toutes les places
// non payées repartent et le groupe est clos. Les parts payées gardent leur billet (l'argent encaissé reste encaissé).
// Les personnes dont la place repart (hors organisateur) reçoivent un e-mail. Rend la vue publique à jour.
const { getSupabase } = require('./lib/supabase');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getBaseUrl } = require('./lib/url-site');
const { envoyerResend } = require('./lib/echeances');
const mails = require('./lib/emails-site');
const G = require('./lib/groupes');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

/** Prévient les amis dont la place repart ; un e-mail refusé n'empêche jamais l'annulation. */
async function prevenir(g, ks, type, base) {
    await mails.chargerEmails().catch(() => false);
    for (const k of ks) {
        try { await exports.envoyer({ to: g.parts[k].email, ...G.message(type, G.valeurs(g, k), `${base}/`), cle: `${type}-${g.id}-${k}` }); }
        catch (e) { console.error('groupe-annuler: email not sent', g.id, k, e && e.message); }
    }
}

exports.envoyer = envoyerResend;

/** Annule tout le groupe : les places en attente repartent en vente, les parts payées gardent leur billet,
 *  le groupe est clos et marqué annulé ; les amis (hors organisateur) dont la place repart reçoivent un e-mail. */
async function annulerGroupe(supabase, g, base, etats) {
    const st = etats || await G.statuts(supabase, g);
    const maintenant = new Date().toISOString();
    const enAttente = st.map((s, k) => (s === 'pending' ? k : -1)).filter(k => k >= 0);
    const payees = await G.fermerPaiements(supabase, g, enAttente);
    const attente = enAttente.filter(k => !payees.includes(k));
    await G.liberer(supabase, g, attente, maintenant);
    const nouveau = { ...g, clos: true, annule: maintenant };
    await G.ecrire(supabase, nouveau);
    await prevenir(nouveau, attente.filter(k => k > 0), 'groupe_annule', base);
    return nouveau;
}
exports.annulerGroupe = annulerGroupe;

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'groupe-annuler', 10)) return REPONSE_429;
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        const g = await G.lire(supabase, p.g);
        const moi = g && G.JETON.test(String(p.t || '')) ? g.parts.findIndex(x => x.t === p.t) : -1;
        if (moi < 0) return json(404, { error: 'This group link doesn’t work. Ask your friend to send it again.' });
        if (moi !== 0) return json(403, { error: 'Only the person who set up the group can change it.' });
        if (g.annule) return json(409, { error: 'This group is already cancelled.' });

        const etats = await G.statuts(supabase, g);
        const maintenant = new Date().toISOString();
        const base = getBaseUrl(event);
        let nouveau;
        if (p.ami !== undefined && p.ami !== null) {
            const k = Number(p.ami);
            if (!Number.isInteger(k) || k < 1 || k >= g.parts.length) return json(400, { error: 'Choose a friend from the group.' });
            if (etats[k] === 'paid') return json(409, { error: 'This friend has already paid: their ticket stays valid.' });
            if ((await G.fermerPaiements(supabase, g, etats[k] === 'pending' ? [k] : [])).length) return json(409, { error: 'This friend has already paid: their ticket stays valid.' });
            await G.liberer(supabase, g, [k], maintenant);
            nouveau = { ...g, parts: g.parts.map((x, i) => (i === k ? { ...x, retire: true } : x)) };
            await G.ecrire(supabase, nouveau);
            if (etats[k] === 'pending') await prevenir(nouveau, [k], 'groupe_retire', base);
        } else {
            nouveau = await annulerGroupe(supabase, g, base, etats);
        }
        return json(200, G.vuePublique(nouveau, p.t, await G.statuts(supabase, nouveau)));
    } catch (e) {
        console.error('groupe-annuler:', e && e.message);
        return json(500, { error: 'We couldn’t update your group. Please try again.' });
    }
};
