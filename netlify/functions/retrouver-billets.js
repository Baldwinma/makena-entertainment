// Find my tickets (/ticket sans code) : l'acheteur tape son e-mail, on lui envoie un lien vers chacun de ses billets à venir.
// Réponse toujours identique, que l'e-mail ait acheté ou non : la page ne révèle jamais qui a un billet.
// L'e-mail part seulement à l'adresse des billets, donc un tiers ne peut rien lire.
const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { delai } = require('./lib/delais');
const { getBaseUrl } = require('./lib/url-site');
const { nomsSoirees, nomAffiche, nomRelease } = require('./lib/noms-soirees');
const mails = require('./lib/emails-site');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BILLETS = 50;
const REPONSE = { ok: true };

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const hier = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);
/* ilike : % et _ tapés sont des lettres, pas des jokers */
const motif = email => email.replace(/[\\%_]/g, c => '\\' + c);

function message(billets, base) {
    const m = mails.emails().retrouver;
    const v = { count: billets.length };
    const G = 'color:inherit';
    const lignes = billets.map(b => {
        const lien = `${base}/ticket?ticket=${encodeURIComponent(b.ticket_code)}`;
        const quand = [b.event_date, b.event_time].filter(Boolean).join(' · ');
        return `<li style="margin:0 0 12px"><a href="${mails.echapper(lien)}" style="color:#111827;font-weight:600">${mails.echapper(b.nom)}</a>`
            + `<br><span style="font-size:13px;color:#6b7280">${mails.echapper([quand, b.ticket_tier_name].filter(Boolean).join(' · '))}</span></li>`;
    }).join('');
    const html = `
        <div style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:600px;margin:0 auto">
            <h1 style="margin-bottom:8px;font-size:22px">${mails.html(m.titre, v, G)}</h1>
            <p style="margin-top:0">${mails.html(m.intro, v, G)}</p>
            <ul style="padding-left:18px;margin:20px 0">${lignes}</ul>
            <p style="font-size:12px;color:#6b7280">${mails.html(m.fin, v, G)}</p>
        </div>`;
    return { subject: mails.texte(m.sujet, v), html };
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'retrouver', 5)) return REPONSE_429;

    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Enter a valid email address.' }); }
    const email = String(payload.email || '').trim().toLowerCase();
    if (champTropLong({ email }, { email: 254 }) || !EMAIL.test(email)) return json(400, { error: 'Enter a valid email address.' });

    const supabase = getSupabase();
    if (!supabase || !process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) {
        console.error('retrouver-billets : base ou envoi d’e-mails non configuré');
        return json(500, { error: 'We could not send the email. Please try again.' });
    }

    const { data, error } = await supabase.from('event_tickets')
        .select('ticket_code, ticket_id, event_name, event_date, event_time, ticket_tier_id, ticket_tier_name, holder_email, status')
        .ilike('holder_email', motif(email)).eq('status', 'valid').limit(MAX_BILLETS);
    if (error) {
        console.error('retrouver-billets : lecture impossible', error.message);
        return json(500, { error: 'We could not send the email. Please try again.' });
    }
    const depuis = hier();
    const billets = (data || [])
        .filter(b => !b.event_date || String(b.event_date) >= depuis)
        .sort((a, b) => String(a.event_date || '').localeCompare(String(b.event_date || '')));
    if (!billets.length) return json(200, REPONSE);

    try {
        await mails.chargerEmails();
        const noms = await nomsSoirees();
        const m = message(billets.map(b => ({ ...b, nom: nomAffiche(noms, b.ticket_id, b.event_name), ticket_tier_name: nomRelease(b.ticket_id, b.ticket_tier_id, b.ticket_tier_name) })), getBaseUrl(event));
        const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: delai(),
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to: [email], subject: m.subject, html: m.html }),
        });
        if (!r.ok) throw new Error('Resend ' + r.status);
    } catch (err) {
        /* même réponse qu'un e-mail sans billet : un échec d'envoi ne doit pas révéler que l'adresse a acheté */
        console.error('retrouver-billets : e-mail non envoyé', err.message);
    }
    return json(200, REPONSE);
};
