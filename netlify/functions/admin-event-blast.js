const mails = require('./lib/emails-site');
const { envoyerParLots, adresseValide, idEnvoi } = require('./lib/envoi-lots');
const { requireRole } = require('./lib/admin-auth');
const { chargerBilletsSite } = require('./lib/site-tickets');
/* chargé à l'usage : les tests injectent leur base et n'ont pas le client Supabase */
const getSupabase = () => require('./lib/supabase').getSupabase();
const { ensembleDesinscrits, cle, lien, entetes } = require('./lib/desinscription');
const { listTicketDefinitions, memeSoiree } = require('./lib/ticket-catalog');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

const { echapper: escapeHtml } = require('./lib/html');

function buildBlastEmailHtml({ name, subject, body, desinscription }) {
    const lines = body.split('\n').map(line => line.trim() === '' ? '<br>' : `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join('');
    return `
        <div style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:560px">
            <h2 style="margin-bottom:4px">${escapeHtml(subject)}</h2>
            <hr style="border:none;border-top:1px solid #e5e7eb;margin:12px 0 20px">
            ${lines}
            <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 12px">
            <p style="font-size:12px;color:#9ca3af;margin:0">You received this email because you purchased a ticket through Makena Events. Questions? Email ${escapeHtml(mails.emails().contact)}</p>
            <p style="font-size:12px;color:#9ca3af;margin:8px 0 0"><a href="${mails.echapper(desinscription)}" style="color:#9ca3af">Unsubscribe</a></p>
        </div>
    `;
}

async function getBuyers(supabase, ticketId) {
    const ticketDef = listTicketDefinitions().find(t => t.id === ticketId);
    if (!ticketDef) return [];

    const [{ data: tickets, error: errBillets }, { data: ebImports, error: errImports }] = await Promise.all([
        supabase
            .from('event_tickets')
            .select('holder_name, holder_email, ticket_code, ticket_tier_name, status, ticket_id, event_date')
            .eq('event_name', ticketDef.name)
            .eq('status', 'valid')
            .then(r => r.error ? r : { ...r, data: (r.data || []).filter(l => memeSoiree(l, ticketId)) }),
        supabase
            .from('eventbrite_imports')
            .select('holder_name, holder_email, event_id, quantity')
            .eq('event_id', ticketId)
    ]);
    /* une lecture en échec ne doit jamais ressembler à « aucun acheteur » */
    if (errBillets || errImports) throw (errBillets || errImports);

    const buyers = [];
    const seen = new Set();

    (tickets || []).forEach(t => {
        if (!t.holder_email) return;
        const key = t.holder_email.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        buyers.push({ name: t.holder_name || 'Guest', email: t.holder_email, source: 'makena', ticketCode: t.ticket_code });
    });

    (ebImports || []).forEach(row => {
        if (!row.holder_email) return;
        const key = row.holder_email.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        buyers.push({ name: row.holder_name || 'Guest', email: row.holder_email, source: 'eventbrite', ticketCode: null });
    });

    return buyers;
}

/** Requête → réponse. deps (tests) : env, charger(), requireRole, getSupabase, envoyer = envoyerParLots, lireDesinscrits = ensembleDesinscrits. */
async function traiter(event, {
    env = process.env, requireRole: exigerRole = requireRole, getSupabase: base = getSupabase,
    envoyer = envoyerParLots, lireDesinscrits = ensembleDesinscrits,
    charger = async () => { await chargerBilletsSite(); await mails.chargerEmails(); } // billets ajoutés dans l'admin (site:billets) et textes des e-mails, sans erreur si la base est en panne
} = {}) {
    await charger();
    const admin = await exigerRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = base();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    const params = new URLSearchParams(event.queryStringParameters || {});
    let corpsId = null;
    if (event.body) { try { corpsId = JSON.parse(event.body).eventId; } catch { return json(400, { error: 'Invalid JSON.' }); } }
    const ticketId = params.get('eventId') || corpsId;

    if (!ticketId) return json(400, { error: 'eventId is required.' });

    // GET — return buyer list
    if (event.httpMethod === 'GET') {
        let buyers;
        try { buyers = await getBuyers(supabase, ticketId); } catch (e) { console.error('admin-event-blast, acheteurs :', e.message); return json(500, { error: 'Failed to load buyers.' }); }
        return json(200, { buyers });
    }

    // POST — send blast email to all buyers
    if (event.httpMethod === 'POST') {
        if (!env.RESEND_API_KEY) return json(500, { error: 'RESEND_API_KEY is not set.' });
        if (!env.TICKET_FROM_EMAIL) return json(500, { error: 'TICKET_FROM_EMAIL is not set.' });

        let payload;
        try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON.' }); }

        const { subject, body } = payload;
        if (!subject || !body) return json(400, { error: 'subject and body are required.' });

        const essai = typeof payload.test === 'string' ? payload.test.trim() : null;
        if (essai !== null && !adresseValide(essai)) return json(400, { error: 'Invalid test email address.' });

        /* e-mail marketing : jamais sans lien de désinscription */
        if (!lien('probe@makena.test', env)) return json(424, { error: 'unsubscribe_not_configured' });
        let tous;
        try { tous = await getBuyers(supabase, ticketId); } catch (e) { console.error('admin-event-blast, acheteurs :', e.message); return json(500, { error: 'Failed to load buyers.' }); }
        /* essai : un seul e-mail à l'adresse donnée, rédigé comme pour le premier acheteur */
        const cibles = essai !== null ? [{ name: tous[0]?.name || 'Guest', email: essai }] : tous;
        if (!cibles.length) return json(200, { sent: 0, message: 'No buyers found for this event.' });

        /* jamais à un désinscrit : lecture impossible = aucun envoi */
        let desinscrits;
        try { desinscrits = await lireDesinscrits(); } catch (e) { console.error('admin-event-blast, désinscrits :', e.message); return json(500, { error: 'unsubscribe_read' }); }
        const buyers = cibles.filter(b => !desinscrits.has(cle(b.email)));
        const excluded = cibles.length - buyers.length;
        if (!buyers.length) return json(200, { sent: 0, failed: [], total: 0, excluded });

        const results = await envoyer(buyers.map(buyer => {
            // Personalise the body: replace {name} with their first name
            const firstName = (buyer.name || 'Guest').split(' ')[0];
            const personalBody = body.replace(/\{name\}/g, firstName);
            return {
                from: env.TICKET_FROM_EMAIL,
                to: buyer.email,
                subject: essai !== null ? '[TEST] ' + subject : subject,
                html: buildBlastEmailHtml({ name: firstName, subject, body: personalBody, desinscription: lien(buyer.email, env) }),
                headers: entetes(buyer.email, env)
            };
        }), { idempotence: essai === null && (idEnvoi(payload.envoi) || true) });

        const sent = results.filter(r => r.ok).length;
        const failed = results.filter(r => !r.ok);
        return json(200, { sent, failed, total: buyers.length, excluded, ...(essai !== null ? { test: true } : {}) });
    }

    return json(405, { error: 'Method not allowed' });
}

exports.traiter = traiter;
exports.handler = event => traiter(event);
