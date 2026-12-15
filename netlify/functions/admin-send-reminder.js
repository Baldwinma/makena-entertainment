const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { messageRelance } = require('./lib/trip-emails');
const { envoyerParLots, idEnvoi } = require('./lib/envoi-lots');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

exports.handler = async function(event) {
    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    // GET — list all pending bookings older than 1 hour
    if (event.httpMethod === 'GET') {
        const { data: bookings, error } = await supabase
            .from('trip_bookings')
            .select('*')
            .eq('payment_status', 'pending')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('admin-send-reminder: fetch error:', error);
            return json(500, { error: 'Unable to load pending bookings.' });
        }

        return json(200, { bookings: bookings || [] });
    }

    // POST — send reminders
    if (event.httpMethod === 'POST') {
        let payload;
        try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON.' }); }

        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

        let bookingsToSend;

        if (payload.bookingIds && Array.isArray(payload.bookingIds) && payload.bookingIds.length > 0) {
            // Send only to specified bookings
            const { data, error } = await supabase
                .from('trip_bookings')
                .select('*')
                .in('id', payload.bookingIds)
                .eq('payment_status', 'pending');

            if (error) {
                console.error('admin-send-reminder: fetch error:', error);
                return json(500, { error: 'Unable to load specified bookings.' });
            }
            bookingsToSend = data || [];
        } else {
            // Send to all eligible: pending, older than 1 hour, reminder not yet sent
            const { data, error } = await supabase
                .from('trip_bookings')
                .select('*')
                .eq('payment_status', 'pending')
                .lt('created_at', oneHourAgo)
                .is('reminder_sent_at', null)
                .order('created_at', { ascending: false });

            if (error) {
                console.error('admin-send-reminder: fetch error:', error);
                return json(500, { error: 'Unable to load eligible bookings.' });
            }
            bookingsToSend = data || [];
        }

        // E-mails préparés un par un (une réservation mal formée n'arrête pas les autres), puis envoyés par lots de 100.
        const failed = [];
        const prets = [];
        for (const booking of bookingsToSend) {
            try { prets.push({ booking, message: await messageRelance(booking) }); } catch (err) {
                console.error('admin-send-reminder: reminder not prepared for', booking.id, err);
                failed.push({ id: booking.id, email: booking.primary_email, error: err.message });
            }
        }
        const resultats = prets.length ? await envoyerParLots(prets.map(p => p.message), { idempotence: idEnvoi(payload.envoiId) || true }) : [];
        const envoyees = [];
        resultats.forEach((r, i) => {
            const { booking } = prets[i];
            if (r.ok) envoyees.push(booking.id);
            else failed.push({ id: booking.id, email: booking.primary_email, error: r.error });
        });
        if (envoyees.length) {
            const { error: marque } = await supabase
                .from('trip_bookings')
                .update({ reminder_sent_at: new Date().toISOString() })
                .in('id', envoyees);
            if (marque) console.error('admin-send-reminder: reminders sent but not recorded for', envoyees, marque);
        }
        const sent = envoyees.length;

        return json(200, { sent, failed, total: bookingsToSend.length });
    }

    return json(405, { error: 'Method not allowed' });
};
