// Envoi des e-mails proposés par les agents IA de Makena Business (fonction agent-envoi), appelé par agent-apply.
// Décision du propriétaire (19/12/2026) : les e-mails ne partent QU'AUX adresses de AGENT_TEST_EMAILS (le propriétaire),
// quel que soit le segment visé ; le segment sert seulement à indiquer combien de personnes la campagne toucherait.
// Accès : en-tête x-agent-token = SITE_AGENT_WRITE_TOKEN (distinct du jeton de lecture). Anti-doublon par proposition.
const crypto = require('crypto');
const { calculerSegments, segmentConnu, normaliser, valide } = require('./agent-segments');

const JETON_MIN = 24;
const HTML_MAX = 100000;
const SUJET_MAX = 120;
const ID = /^[0-9a-f-]{8,64}$/i;
const HOTES = new Set(['makenaevents.com', 'www.makenaevents.com', 'instagram.com', 'www.instagram.com', 'tiktok.com', 'www.tiktok.com', 'wa.me', 'chat.whatsapp.com']);
const ENTETES = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

const json = (statusCode, body) => ({ statusCode, headers: ENTETES, body: JSON.stringify(body) });
const empreinte = v => crypto.createHash('sha256').update(v).digest('hex').slice(0, 16);
const memeJeton = (a, b) => {
    const h = x => crypto.createHash('sha256').update(String(x)).digest();
    return crypto.timingSafeEqual(h(a), h(b));
};

/** HTML admis : ni script, ni iframe/objet, ni gestionnaire on*, ni javascript:, liens et images en https vers les hôtes MAKENA. */
function verifierHtml(html) {
    const s = String(html || '');
    if (/<\s*(script|iframe|object|embed|form|meta|link|base)\b/i.test(s)) return false;
    if (/[\s/"']on[a-z]+\s*=/i.test(s) || /\bsrcset\s*=|url\s*\(/i.test(s) || /javascript\s*:/i.test(s)) return false;
    for (const m of s.matchAll(/\b(?:href|src)\s*=\s*["']?([^"'\s>]+)/gi)) {
        let u;
        try { u = new URL(m[1]); } catch { return false; }
        if (u.protocol !== 'https:' || !HOTES.has(u.hostname)) return false;
    }
    return true;
}

const destinatairesTest = env => [...new Set(String(env.AGENT_TEST_EMAILS || '').split(',').map(normaliser).filter(valide))];

function pied(segment, n) {
    return `<hr style="margin:32px 0 12px;border:0;border-top:1px solid #e5e7eb"><p style="font-size:12px;color:#6b7280">` +
        `Draft from the MAKENA agents, sent to you only. Target: ${segment} (${n} people).</p>` +
        `<p style="font-size:12px;color:#6b7280">Les vrais envois porteront un lien de désinscription.</p>`;
}

/**
 * Requête → réponse. deps : env, lire() → { commandes, billets, listes, slugs, desinscrits },
 * envoyer({ to, subject, html, cle }) (lève si Resend refuse), etat.lire(id) / etat.ecrire(id, valeur).
 */
async function traiterEnvoi(event, { env = process.env, lire, envoyer, etat } = {}) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const attendu = String(env.SITE_AGENT_WRITE_TOKEN || '');
    /* configuration absente : 424, définitif (agent-apply ne réessaie pas un 4xx) */
    if (attendu.length < JETON_MIN) return json(424, { error: 'Agent access not configured.' });
    const entetes = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const recu = String(entetes['x-agent-token'] || '');
    if (!recu || !memeJeton(recu, attendu)) return json(401, { error: 'Unauthorized' });
    let b;
    try { b = JSON.parse(event.body || ''); } catch { return json(400, { error: 'json' }); }
    if (!b || typeof b !== 'object') return json(400, { error: 'json' });
    const pid = String(b.proposal_id || ''), segment = String(b.segment || ''), sujet = String(b.subject || '').trim(), html = String(b.html || '');
    if (!ID.test(pid)) return json(400, { error: 'proposal_id' });
    if (!sujet || sujet.length > SUJET_MAX) return json(400, { error: 'subject' });
    if (!html || html.length > HTML_MAX || !verifierHtml(html)) return json(400, { error: 'html' });
    const a = destinatairesTest(env);
    if (!a.length) return json(424, { error: 'test_emails_absent' });
    let donnees;
    try { donnees = await lire(); } catch (err) {
        console.error('agent-envoi : lecture impossible', err.message);
        return json(500, { error: 'read' });
    }
    if (!segmentConnu(segment, donnees.slugs || [])) return json(400, { error: 'segment' });
    const recipients = calculerSegments(donnees)[segment] ?? 0;
    const deja = (await etat.lire(pid)) || { envoyes: [] };
    const reste = a.filter(x => !deja.envoyes.includes(empreinte(x)));
    if (!reste.length) return json(200, { sent: 0, already: true, recipients });
    const envoyes = [...deja.envoyes];
    for (const to of reste) {
        try {
            await envoyer({ to, subject: `[Agents · ${segment} · ${recipients} personnes] ${sujet}`, html: html + pied(segment, recipients), cle: `agent:${pid}:${empreinte(to)}` });
        } catch (err) {
            console.error('agent-envoi : envoi refusé', err.message);
            if (envoyes.length > deja.envoyes.length) await etat.ecrire(pid, { envoyes, t: new Date().toISOString() });
            return json(502, { error: 'send' });
        }
        envoyes.push(empreinte(to));
    }
    await etat.ecrire(pid, { envoyes, t: new Date().toISOString() });
    return json(200, { sent: reste.length, already: false, recipients });
}

module.exports = { traiterEnvoi, verifierHtml, destinatairesTest };
