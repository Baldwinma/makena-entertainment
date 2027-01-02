// Find my tickets (/ticket sans code) : l'acheteur tape son e-mail, on lui renvoie chacun de ses billets à venir (QR, code, bouton, QR en pièce jointe).
// Réponse toujours identique, que l'e-mail ait acheté ou non : la page ne révèle jamais qui a un billet.
// L'e-mail part seulement à l'adresse des billets, donc un tiers ne peut rien lire.
const { getSupabase } = require('./lib/supabase');
const { fichesSoirees, photoSoiree } = require('./lib/soiree-mail');
const { champTropLong, motifExact } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { delai } = require('./lib/delais');
const { getBaseUrl } = require('./lib/url-site');
const { nomsSoirees, nomAffiche, nomRelease, quandActuel } = require('./lib/noms-soirees');
const { chargerBilletsSite } = require('./lib/site-tickets');
const QRCode = require('qrcode');
const mails = require('./lib/emails-site');
const gab = require('./lib/gabarit-mail');
const codePass = require('./lib/code-pass');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BILLETS = 50; /* QR dans un e-mail ; un pass VIP n'en fait qu'un */
/* même QR que l'e-mail d'achat (send-ticket-email) : on le scanne à la porte */
const urlScan = (base, code) => `${base}/admin?ticket=${encodeURIComponent(code)}`;
const REPONSE = { ok: true };

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const hier = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);
/** Jours (AAAA-MM-JJ) d'une date de billet : « June 5, 2027 », « June 5 - June 13, 2027 » (pass) ou déjà ISO. null si illisible : le billet reste montré. */
function joursDe(date) {
    const d = String(date || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(d)) return { debut: d.slice(0, 10), fin: d.slice(0, 10) };
    const [a, b = a] = d.split(/\s+[-–]\s+/), annee = /\b\d{4}\b/.exec(d)?.[0];
    const jour = x => { const t = annee && Date.parse(`${/\d{4}/.test(x) ? x : x + ', ' + annee} UTC`); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };
    const debut = jour(a), fin = jour(b);
    return debut && fin ? { debut, fin } : null;
}

function message(billets, base) {
    const m = mails.emails().retrouver;
    const v = { count: billets.length };
    const G = 'color:inherit';
    const cartes = billets.map(b => {
        const lien = `${base}/ticket?ticket=${encodeURIComponent(b.ticket_code)}`;
        const qr = `${base}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(b.ticket_code)}`;
        const quand = [b.event_date, b.event_time].filter(Boolean).map(mails.echapper).join('<br>');
        return gab.rangee(gab.carte((b.photo && m.photo ? gab.image(b.photo, true) : '') + `<p style="margin:0;${gab.TITRE};font-weight:700;font-size:19px;line-height:1.25">${mails.echapper(b.nom)}</p>`
            + (quand ? `<p style="margin:10px 0 0;font-size:16px;line-height:1.5">${quand}</p>` : '')
            + (b.ticket_tier_name ? `<p style="margin:10px 0 0;font-size:14px;color:${gab.C.clair}">${mails.echapper(b.ticket_tier_name)}</p>` : '')
            + gab.qr(qr, 'QR code ' + b.ticket_code, b.ticket_code)), '0 22px 12px')
            + gab.rangee(gab.bouton(lien, mails.echapper(mails.texte(m.bouton, v))), '0 22px 28px');
    });
    const html = gab.page({ titre: mails.html(m.titre, v, G), rangees: [gab.texte(mails.html(m.intro, v, G)), ...cartes], pied: mails.html(m.fin, v, G) });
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
        .ilike('holder_email', motifExact(email)).eq('status', 'valid').order('created_at', { ascending: false }).limit(1000);
    if (error) {
        console.error('retrouver-billets : lecture impossible', error.message);
        return json(500, { error: 'We could not send the email. Please try again.' });
    }
    const depuis = hier();
    await chargerBilletsSite(); /* soirée reportée dans l'Admin : sa nouvelle date compte */
    const billets = (data || []).map(quandActuel)
        .map(b => ({ b, j: joursDe(b.event_date) }))
        .filter(({ j }) => !j || j.fin >= depuis)
        .sort((x, y) => (x.j?.debut || '9').localeCompare(y.j?.debut || '9'))
        .map(({ b }) => b);
    if (!billets.length) return json(200, REPONSE);

    try {
        await mails.chargerEmails();
        const noms = await nomsSoirees();
        const base = getBaseUrl(event);
        /* VIP : un seul QR pour toutes ses soirées (code …-V) */
        const montres = codePass.regrouper(billets, codePass.nomVip(noms)).slice(0, MAX_BILLETS).map(b => b.soirees
            ? { ...b, nom: b.event_name, ticket_tier_name: b.soirees.length + ' parties' }
            : { ...b, nom: nomAffiche(noms, b.ticket_id, b.event_name), ticket_tier_name: nomRelease(b.ticket_id, b.ticket_tier_id, b.ticket_tier_name) });
        const fiches = await fichesSoirees();
        const m = message(await Promise.all(montres.map(async b => ({ ...b, photo: b.soirees ? '' : await photoSoiree(fiches.get(b.ticket_id)) }))), base);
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
exports.message = message;
