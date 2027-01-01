const { simple } = require('./lib/polices-mail');
const { delai } = require('./lib/delais');
// Page Contact : le message du visiteur part par e-mail vers l'adresse réglée dans l'admin (jamais affichée sur le site).
// « Répondre » dans la boîte de réception écrit directement au visiteur.
const { champTropLong } = require('./lib/champs');
const mails = require('./lib/emails-site');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

const SUJETS = { tickets: 'Tickets', trips: 'Group trips', refunds: 'Refunds', partnership: 'Partnership / press', other: 'Other' };
const MAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const MESSAGE_MIN = 10;

function json(statusCode, body) {
    return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/** Une seule ligne : retours à la ligne et caractères de contrôle remplacés par une espace (le nom va dans l'objet de l'e-mail). */
const sansControle = v => String(v || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim();

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'contact', 5)) return REPONSE_429;
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    if (!p || typeof p !== 'object') return json(400, { error: 'Invalid request body.' });

    // Champ invisible rempli : un robot. On répond comme si tout allait bien, sans rien envoyer.
    if (String(p.website || '').trim()) return json(200, { ok: true });

    const v = {
        name: sansControle(p.name),
        email: String(p.email || '').trim().toLowerCase(),
        topic: String(p.topic || 'other'),
        message: String(p.message || '').trim(),
    };
    const long = champTropLong(v, { name: 80, email: 160, topic: 20, message: 3000 });
    if (long) return json(400, { error: `The ${long} field is too long.` });
    if (!v.name) return json(400, { error: 'Enter your name.' });
    if (!MAIL.test(v.email)) return json(400, { error: 'Enter a valid email, like name@example.com.' });
    if (!Object.hasOwn(SUJETS, v.topic)) return json(400, { error: 'Choose a topic.' });
    if (v.message.length < MESSAGE_MIN) return json(400, { error: `Write at least ${MESSAGE_MIN} characters.` });

    if (!process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) {
        console.error('[contact-message] email service not configured');
        return json(503, { error: 'Messages are unavailable right now. Try again later or reach us on Instagram.' });
    }

    await mails.chargerEmails();
    const qui = mails.destinataires('messages'), to = qui.length === 1 ? qui[0] : qui;
    const x = mails.echapper;
    const html = simple('New message from the website', `
        <p class="m-doux" style="margin:0 0 16px;color:#6b7280">Topic: ${x(SUJETS[v.topic])} · Reply to this email to answer ${x(v.name)}.</p>
        <p style="margin:0 0 4px"><strong>${x(v.name)}</strong> &lt;${x(v.email)}&gt;</p>
        <div class="m-carte m-trait" style="padding:14px 16px;border:1px solid #e5e7eb;border-radius:10px;background-color:#f9fafb">${x(v.message).replace(/\r?\n/g, '<br>')}</div>`);
    try {
        const r = await fetch('https://api.resend.com/emails', {
        signal: delai(),
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to, reply_to: v.email, subject: `[Contact · ${SUJETS[v.topic]}] ${v.name}`, html }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text().catch(() => '')}`.trim());
    } catch (e) {
        console.error('[contact-message] send failed:', e.message);
        return json(502, { error: 'We could not send your message. Try again in a minute.' });
    }
    await push.prevenir('message', dire.contact(v.topic), { max: push.MAX_COURT_MS });
    return json(200, { ok: true });
};
