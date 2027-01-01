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

async function traiterGroupes(supabase, { envoyer = envoyerResend, maintenant = new Date() } = {}) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', G.PREFIXE + '%').order('key'));
    await mails.chargerEmails().catch(() => false);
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
            if (avantDelai && !g.rappel && mails.emails().groupe_rappel.actif !== false && maintenant.getTime() >= Date.parse(g.expire) - G.RAPPEL_H * 3600e3) {
                const visuel = await soireeMail(g.ticketId);
                for (let k = 0; k < g.parts.length; k++) {
                    if (etats[k] !== 'pending') continue;
                    await envoyer({ to: g.parts[k].email, ...G.message('groupe_rappel', G.valeurs(g, k), G.lienPart(base, g, k), '', '', visuel), cle: `groupe-rappel-${g.id}-${k}-${Date.parse(g.expire)}` });
                    r.rappels++;
                }
                await G.ecrire(supabase, { ...g, rappel: true });
            } else if (!avantDelai && !etats.includes('pending')) {
                const payes = etats.filter(e => e === 'paid').length;
                const liste = `<ul style="margin:0;padding-left:20px;font-size:16px;line-height:1.7">${g.parts.map((p, k) => `<li>${mails.echapper(p.nom)} : ${etats[k] === 'paid' ? 'paid ✓' : 'not paid, spot back on sale'}</li>`).join('')}</ul>`;
                const v = { ...G.valeurs(g, 0), paid: String(payes) };
                await envoyer({ to: g.parts[0].email, ...G.message('groupe_fin', v, G.lienPart(base, g, 0), liste, '', await soireeMail(g.ticketId)), cle: `groupe-fin-${g.id}` });
                await G.ecrire(supabase, { ...g, clos: true });
                r.bilans++;
                await push.prevenir('groupe', dire.groupeFini(g.nomSoiree || 'Makena', payes, g.parts.filter(p => !p.retire).length), { id: 'fin-' + g.id, supabase });
            }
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
