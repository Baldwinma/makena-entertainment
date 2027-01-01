const { simple, CODE } = require('./lib/polices-mail');
const { delai } = require('./lib/delais');
const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const mails = require('./lib/emails-site');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

const { echapper: escapeHtml } = require('./lib/html');

function generateReferralCode(firstName, lastName) {
    const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4).padEnd(4, 'X');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `MKNA-${clean(firstName)}${clean(lastName)}-${rand}`;
}

async function sendAdminNotification({ firstName, lastName, email, instagram, city, why, howHeard, referralCode }) {
    if (!process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) return;

    await mails.chargerEmails();
    const adminEmail = mails.destinataires('candidatures');

    const howHeardLabel = {
        instagram: 'Instagram',
        tiktok: 'TikTok',
        friend: 'A friend',
        attended: 'Attended a Makena event',
        flyer: 'Flyer / poster',
        other: 'Other'
    }[howHeard] || howHeard || '—';

    const html = simple('New Ambassador Application', `
            <p class="m-doux" style="margin:0 0 20px;color:#6b7280">Submitted via makenaevents.com/ambassador</p>
            <table style="width:100%;border-collapse:collapse">
                <tr class="m-carte" style="background-color:#f9fafb"><td class="m-trait" style="padding:10px 12px;font-weight:600;width:140px;border:1px solid #e5e7eb">Name</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb">${escapeHtml(firstName)} ${escapeHtml(lastName)}</td></tr>
                <tr><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb">Email</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
                <tr class="m-carte" style="background-color:#f9fafb"><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb">Instagram</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb">${instagram ? '@' + escapeHtml(instagram) : '—'}</td></tr>
                <tr><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb">City</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb">${escapeHtml(city)}</td></tr>
                <tr class="m-carte" style="background-color:#f9fafb"><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb">How they heard</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb">${escapeHtml(howHeardLabel)}</td></tr>
                <tr><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb;vertical-align:top">Why they want in</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb">${escapeHtml(why)}</td></tr>
                <tr class="m-carte" style="background-color:#f9fafb"><td class="m-trait" style="padding:10px 12px;font-weight:600;border:1px solid #e5e7eb">Referral code</td><td class="m-trait" style="padding:10px 12px;border:1px solid #e5e7eb;${CODE}">${escapeHtml(referralCode)}</td></tr>
            </table>
            <p class="m-doux" style="margin:20px 0 4px;font-size:13px;color:#6b7280">Review and approve at <a href="https://makenaevents.com/admin">makenaevents.com/admin</a> → Ambassadors tab.</p>
    `);

    const res = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            from: process.env.TICKET_FROM_EMAIL,
            to: adminEmail.length === 1 ? adminEmail[0] : adminEmail,
            subject: `New Ambassador Application — ${firstName} ${lastName}`,
            html
        })
    });
    if (!res.ok) throw new Error(`notification refused: HTTP ${res.status} ${await res.text().catch(() => '')}`.trim());
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }
    if (tropDEnvois(event, 'ambassadeur', 5)) return REPONSE_429;

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Database not configured.' });
    }

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch {
        return json(400, { error: 'Invalid request body.' });
    }

    const firstName = String(payload.firstName || '').trim();
    const lastName  = String(payload.lastName  || '').trim();
    const email     = String(payload.email     || '').trim().toLowerCase();
    const instagram = String(payload.instagram || '').trim().replace(/^@/, '');
    const city      = String(payload.city      || '').trim();
    const why       = String(payload.why       || '').trim();
    const howHeard  = String(payload.howHeard  || '').trim();

    const tropLong = champTropLong({ firstName, lastName, email, instagram, city, why, howHeard },
        { firstName: 100, lastName: 100, email: 254, instagram: 100, city: 100, why: 5000, howHeard: 500 });
    if (tropLong) return json(400, { error: `The ${tropLong} field is too long.` });
    if (!firstName)                     return json(400, { error: 'First name is required.' });
    if (!lastName)                      return json(400, { error: 'Last name is required.' });
    if (!email || !email.includes('@')) return json(400, { error: 'A valid email address is required.' });
    if (!city)                          return json(400, { error: 'City is required.' });
    if (!why || why.length < 20)        return json(400, { error: 'Please tell us a bit more about why you want to be an ambassador (at least 20 characters).' });

    const { data: existing } = await supabase
        .from('ambassador_applications')
        .select('id, status')
        .eq('email', email)
        .maybeSingle();

    if (existing) {
        if (existing.status === 'pending')  return json(409, { error: 'You have already applied. We will be in touch within 2–3 business days.' });
        if (existing.status === 'approved') return json(409, { error: 'You are already an approved Makena Ambassador!' });
        return json(409, { error: 'An application with this email already exists.' });
    }

    const referralCode = generateReferralCode(firstName, lastName);

    const { error } = await supabase
        .from('ambassador_applications')
        .insert({
            first_name: firstName,
            last_name: lastName,
            email,
            instagram_handle: instagram || null,
            city,
            why,
            how_heard: howHeard || null,
            referral_code: referralCode,
            status: 'pending',
            tier: 'scout',
            tickets_sold: 0,
            commission_earned_cents: 0
        });

    if (error) {
        console.error('ambassador apply error:', error);
        if (error.code === '23505') {
            return json(409, { error: 'An application with this email already exists.' });
        }
        return json(500, { error: 'Unable to submit application. Please try again.' });
    }

    // Prévenir l'équipe : attendu (une fonction arrêtée après la réponse perdrait l'e-mail), une erreur ne bloque pas
    await Promise.all([
        sendAdminNotification({ firstName, lastName, email, instagram, city, why, howHeard, referralCode })
            .catch(err => console.error('Ambassador admin notification error:', err)),
        push.prevenir('ambassadeur', dire.ambassadeur(), { supabase, max: push.MAX_COURT_MS })
    ]);

    return json(200, {
        ok: true,
        message: 'Application received! We will review it and reach out within 2–3 business days.'
    });
};
