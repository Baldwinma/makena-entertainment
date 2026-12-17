const QRCode = require('qrcode');
const { getSupabase } = require('./lib/supabase');
const { estCodeVip, codeVip, couleurQr } = require('./lib/code-pass');

function cleanCode(code) {
    return String(code || '').trim().toUpperCase();
}

const { getBaseUrl } = require('./lib/url-site');

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') {
        return {
            statusCode: 405,
            body: 'Method not allowed'
        };
    }

    const supabase = getSupabase();
    if (!supabase) {
        return {
            statusCode: 500,
            body: 'Supabase is not configured.'
        };
    }

    const ticketCode = cleanCode(event.queryStringParameters && event.queryStringParameters.ticket);
    if (!ticketCode) {
        return {
            statusCode: 400,
            body: 'Missing ticket code.'
        };
    }

    /* QR VIP (…-V) : valable tant qu'une soirée du pass l'est */
    const { data: ticket, error } = estCodeVip(ticketCode)
        ? await supabase.from('event_tickets').select('ticket_code, status').like('ticket_code', ticketCode + '%').then(r => ({
            error: r.error,
            data: (r.data || []).some(t => codeVip(t.ticket_code) === ticketCode && t.status === 'valid') ? { ticket_code: ticketCode, status: 'valid' } : null
        }))
        : await supabase
            .from('event_tickets')
            .select('ticket_code, status')
            .eq('ticket_code', ticketCode)
            .maybeSingle();

    if (error) {
        console.error('Ticket QR lookup error:', error);
        return {
            statusCode: 500,
            body: 'Unable to load ticket.'
        };
    }

    if (!ticket || ticket.status !== 'valid') {
        return {
            statusCode: 404,
            body: 'Ticket not found.'
        };
    }

    const checkInUrl = `${getBaseUrl(event)}/admin?ticket=${encodeURIComponent(ticket.ticket_code)}`;
    const png = await QRCode.toBuffer(checkInUrl, {
        margin: 1,
        width: 320,
        color: { dark: couleurQr(ticket.ticket_code), light: '#FFFFFF' } /* or (VIP), orange (Elite), cyan (3X), noir sinon */
    });

    return {
        statusCode: 200,
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'private, max-age=300'
        },
        isBase64Encoded: true,
        body: png.toString('base64')
    };
};
