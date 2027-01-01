const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { TRIP_CONFIGS } = require('./lib/trips');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }
    if (tropDEnvois(event, 'interet', 10)) return REPONSE_429;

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
    const lastName = String(payload.lastName || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const phone = String(payload.phone || '').trim();
    const country = String(payload.country || '').trim();
    const guests = String(payload.guests || '1').trim();
    const trip = String(payload.trip || 'punta-cana').trim();
    const roomPreference = String(payload.roomPreference || '').trim();

    const tropLong = champTropLong({ firstName, lastName, email, phone, country, guests, trip, roomPreference },
        { firstName: 100, lastName: 100, email: 254, phone: 40, country: 100, guests: 10, trip: 100, roomPreference: 200 });
    if (tropLong) return json(400, { error: `The ${tropLong} field is too long.` });

    if (!firstName || !email || !phone || !country) {
        return json(400, { error: 'First name, email, phone, and country are required.' });
    }

    if (!email.includes('@')) {
        return json(400, { error: 'Enter a valid email address.' });
    }

    const { error } = await supabase
        .from('trip_interests')
        .insert({
            first_name: firstName,
            last_name: lastName || null,
            email,
            phone,
            country,
            guests,
            trip,
            room_preference: roomPreference || null,
            submitted_at: new Date().toISOString()
        });

    if (error) {
        console.error('Trip interest insert error:', error);
        return json(500, { error: 'Unable to save your interest. Please try again.' });
    }

    await push.prevenir('inscrit', dire.inscrit('sejour', Object.hasOwn(TRIP_CONFIGS, trip) ? trip : ''), { id: `sejour:${push.empreinte(trip + email)}`, supabase, max: push.MAX_COURT_MS });
    return json(200, { message: 'Interest recorded.' });
};
