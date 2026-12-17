// Find my tickets (/ticket sans code) : l'acheteur tape son e-mail, on lui renvoie chacun de ses billets à venir (QR, code, bouton, QR en pièce jointe).
// Réponse toujours identique, que l'e-mail ait acheté ou non : la page ne révèle jamais qui a un billet.
// L'e-mail part seulement à l'adresse des billets, donc un tiers ne peut rien lire.
const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { delai } = require('./lib/delais');
const { getBaseUrl } = require('./lib/url-site');
const { nomsSoirees, nomAffiche, nomRelease } = require('./lib/noms-soirees');
const QRCode = require('qrcode');
const mails = require('./lib/emails-site');
const codePass = require('./lib/code-pass');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BILLETS = 50;
/* même QR que l'e-mail d'achat (send-ticket-email) : on le scanne à la porte */
const urlScan = (base, code) => `${base}/admin?ticket=${encodeURIComponent(code)}`;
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
        const code = mails.echapper(b.ticket_code);
        const lien = mails.echapper(`${base}/ticket?ticket=${encodeURIComponent(b.ticket_code)}`);
        const qr = mails.echapper(`${base}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(b.ticket_code)}`);
        const quand = [b.event_date, b.event_time].filter(Boolean).join(' · ');
        return `<div style="border:1px solid #e5e7eb;border-radius:12px;padding:18px;margin:0 0 20px;background:#ffffff;color:#111827">`
            + `<p style="margin:0 0 4px;font-size:17px;font-weight:700">${mails.echapper(b.nom)}</p>`
            + `<p style="margin:0 0 12px;font-size:13px;color:#6b7280">${mails.echapper([quand, b.ticket_tier_name].filter(Boolean).join(' · '))}</p>`
            + `<img src="${qr}" alt="QR code ${code}" width="180" height="180" style="display:block;width:180px;height:180px;border:1px solid #e5e7eb;border-radius:8px;margin:0 0 10px;background:#ffffff">`
            + `<p style="margin:0 0 14px;font-size:14px">${mails.echapper(mails.texte(m.code, v))}: <strong style="font-family:monospace;letter-spacing:1px">${code}</strong></p>`
            + `<a href="${lien}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">${mails.echapper(mails.texte(m.bouton, v))}</a>`
            + `</div>`;
    }).join('');
    const html = `
        <div style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:600px;margin:0 auto">
            <h1 style="margin-bottom:8px;font-size:22px">${mails.html(m.titre, v, G)}</h1>
            <p style="margin-top:0">${mails.html(m.intro, v, G)}</p>
            <div style="margin:20px 0">${lignes}</div>
            <p style="font-size:12px;color:#6b7280">${mails.html(m.fin, v, G)}</p>
        </div>`;
    return { subject: mails.texte(m.sujet, v), html };
}

/* QR en pièce jointe : visible même si la messagerie bloque les images */
async function piecesJointes(billets, base) {
    return Promise.all(billets.map(async b => ({
        filename: `${b.ticket_code}.png`,
        content: (await QRCode.toBuffer(urlScan(base, b.ticket_code), { margin: 1, width: 280, color: { dark: codePass.couleurQr(b.ticket_code), light: '#FFFFFF' } })).toString('base64'),
    })));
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
        const base = getBaseUrl(event);
        /* VIP : un seul QR pour toutes ses soirées (code …-V) */
        const montres = codePass.regrouper(billets, codePass.nomVip(noms)).map(b => b.soirees
            ? { ...b, nom: b.event_name, ticket_tier_name: b.soirees.length + ' parties' }
            : { ...b, nom: nomAffiche(noms, b.ticket_id, b.event_name), ticket_tier_name: nomRelease(b.ticket_id, b.ticket_tier_id, b.ticket_tier_name) });
        const m = message(montres, base);
        const attachments = await piecesJointes(montres, base);
        const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: delai(),
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to: [email], subject: m.subject, html: m.html, attachments }),
        });
        if (!r.ok) throw new Error('Resend ' + r.status);
    } catch (err) {
        /* même réponse qu'un e-mail sans billet : un échec d'envoi ne doit pas révéler que l'adresse a acheté */
        console.error('retrouver-billets : e-mail non envoyé', err.message);
    }
    return json(200, REPONSE);
};
