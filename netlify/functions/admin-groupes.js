// Admin Ventes → Groupes : paiements groupés (un lien par ami), plus récents d'abord, avec le statut de chaque part
// lu sur sa réservation (payée, en attente, remise en vente). Les jetons des liens ne sortent jamais d'ici.
const { requireRole } = require('./lib/admin-auth');
const { soireeMail } = require('./lib/soiree-mail');
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const G = require('./lib/groupes');
const { nomsSoirees } = require('./lib/noms-soirees');
const { getBaseUrl } = require('./lib/url-site');
const annulation = require('./groupe-annuler');
const mails = require('./lib/emails-site');
const { envoyerResend } = require('./lib/echeances');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { chargerBilletsSite } = require('./lib/site-tickets');

const PAUSE_MIN = 10; // deux e-mails à la même personne : jamais à moins de 10 minutes

const STATUT = { paid: 'paye', pending: 'attente', libre: 'libere' };
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

function lireGroupe(ligne) {
    try {
        const g = JSON.parse(ligne.value);
        return g && G.ID.test(String(g.id || '')) && Array.isArray(g.parts) ? g : null;
    } catch { return null; }
}

const encoreEnAttente = (g, etats) => g.parts.map((_, k) => k).filter(k => etats[k] === 'pending' && !g.parts[k].retire);

/** Envoie à chacun son propre lien de paiement (modèle « rappel »). Rend les parts servies ; un refus est journalisé et compté. */
async function ecrireAux(g, ks, base, cle) {
    await mails.chargerEmails().catch(() => false);
    const partis = [], visuel = await soireeMail(g.ticketId);
    for (const k of ks) {
        try { await exports.envoyer({ to: g.parts[k].email, ...G.message('groupe_rappel', G.valeurs(g, k), G.lienPart(base, g, k), '', '', visuel), cle: `${cle}-${g.id}-${k}-${Math.floor(Date.now() / (PAUSE_MIN * 60e3))}` }); partis.push(k); }
        catch (e) { console.error('admin-groupes : e-mail refusé', g.id, k, e && e.message); }
    }
    return partis;
}
const avecRelances = (g, ks) => ({ ...g, relances: { ...g.relances, ...Object.fromEntries(ks.map(k => [k, new Date().toISOString()])) } });

/** Note les relances sur le groupe relu : un ami ajouté ou retiré pendant l'envoi des e-mails n'est pas effacé. */
async function noter(supabase, g, ks) {
    const frais = await G.lire(supabase, g.id);
    if (frais) await G.ecrire(supabase, avecRelances(frais, ks));
}

/** { id, action: 'relancer', k? } : renvoie son lien à un ami, ou à tous ceux qui manquent. */
async function relancer(supabase, g, p, base) {
    const attente = encoreEnAttente(g, await G.statuts(supabase, g)), voulus = p.k == null ? attente : attente.filter(k => k === p.k);
    if (!voulus.length) return json(409, { error: 'Nobody left to remind.', code: 'personne' });
    const recent = k => Date.now() - Date.parse(g.relances?.[k] || 0) < PAUSE_MIN * 60e3, ks = voulus.filter(k => !recent(k));
    if (!ks.length) return json(429, { error: 'Already reminded a few minutes ago.', code: 'recent' });
    const partis = await ecrireAux(g, ks, base, 'groupe-relance');
    if (!partis.length) return json(502, { error: 'The email was not sent.', code: 'refuse' });
    await noter(supabase, g, partis);
    return json(200, { id: g.id, envoyes: partis.length, refuses: ks.length - partis.length });
}

/** { id, action: 'prolonger' } : 24 h de plus, places gardées, et chacun de ceux qui manquent reçoit le nouveau délai. */
async function prolonger(supabase, g, p, base) {
    const attente = encoreEnAttente(g, await G.statuts(supabase, g));
    if (!attente.length || new Date().toISOString() >= g.expire) return json(409, { error: 'This group is no longer open.', code: 'ferme' });
    await chargerBilletsSite();
    const expire = G.delaiProlonge(g, getTicketDefinition(g.ticketId)?.date);
    if (!expire) return json(409, { error: 'This deadline cannot go further.', code: 'maximum' });
    const n = await G.prolonger(supabase, g, expire);
    const partis = await ecrireAux(n, attente, base, 'groupe-delai');
    if (partis.length) await noter(supabase, n, partis);
    return json(200, { id: g.id, expire, envoyes: partis.length, refuses: attente.length - partis.length });
}

/** { id } : l'équipe annule un groupe (même effet que le bouton de l'organisateur sur sa page). */
async function annuler(supabase, g, p, base) {
    const n = await annulation.annulerGroupe(supabase, g, base);
    return json(200, { id: n.id, annule: n.annule });
}
const ACTIONS = { annuler, relancer, prolonger };

async function agir(supabase, event) {
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const action = p.action ?? 'annuler';
    if (!Object.hasOwn(ACTIONS, action)) return json(400, { error: 'Unknown action.' });
    const g = await G.lire(supabase, p.id);
    if (!g) return json(404, { error: 'Group not found.' });
    if (g.annule) return json(409, { error: 'This group is already cancelled.' });
    return ACTIONS[action](supabase, g, p, getBaseUrl(event));
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (!(await requireRole(event, 'gestion'))) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    if (event.httpMethod === 'POST') {
        try { return await agir(supabase, event); } catch (e) {
            console.error('admin-groupes : action impossible', e.message);
            return json(500, { error: 'Could not update the group.' });
        }
    }
    try {
        const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${G.PREFIXE}%`).order('key', { ascending: true }));
        const noms = await nomsSoirees();
        const liste = lignes.map(lireGroupe).filter(Boolean).map(g => G.avecNomActuel(g, noms)).sort((a, b) => String(b.cree).localeCompare(String(a.cree)));
        const maintenant = new Date().toISOString();
        const tous = await G.statutsDe(supabase, liste, maintenant);
        const groupes = liste.map(g => {
            const etats = tous.get(g.id);
            const parts = g.parts.map((p, k) => ({ nom: p.nom, email: p.email, statut: STATUT[etats[k]], ...(p.retire ? { retire: true } : {}), ...(g.relances?.[k] ? { relance: g.relances[k] } : {}) }));
            return { id: g.id, ticketId: g.ticketId, nomSoiree: g.nomSoiree, tierName: g.tierName, montant: g.montant, devise: g.devise,
                cree: g.cree, expire: g.expire, clos: !!g.clos, ...(g.annule ? { annule: g.annule } : {}), payees: parts.filter(p => p.statut === 'paye').length, parts };
        });
        return json(200, { groupes });
    } catch (e) {
        console.error('admin-groupes : lecture impossible', e.message);
        return json(500, { error: 'Could not load the groups.' });
    }
};

exports.envoyer = envoyerResend; // remplacé dans les tests
