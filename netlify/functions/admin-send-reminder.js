const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { messageRelance } = require('./lib/trip-emails');
const { envoyerParLots, idEnvoi } = require('./lib/envoi-lots');
const { ensembleDesinscrits, cle: cleDesinscrit } = require('./lib/desinscription');
const { toutesLignes } = require('./lib/lignes');
const { chargerSejours } = require('./lib/trips');
const { lirePayees, aRelancer } = require('./lib/relances-sejour');

const AGE_MIN = 60 * 60 * 1000;
/** Réservations à relancer en une fois. Lève si une lecture échoue : dans le doute, aucun envoi. */
async function choisir(supabase, enAttente) {
    const [payees, desinscrits] = await Promise.all([lirePayees(supabase), ensembleDesinscrits(), chargerSejours()]);
    return aRelancer(enAttente, { payees, desinscrits, ageMin: AGE_MIN, maintenant: Date.now() });
}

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
        let bookings;
        try {
            bookings = await toutesLignes(() => supabase.from('trip_bookings').select('*').eq('payment_status', 'pending').order('created_at', { ascending: false }).order('id'));
        } catch (error) {
            console.error('admin-send-reminder: fetch error:', error);
            return json(500, { error: 'Unable to load pending bookings.' });
        }

        /* relance : ce que le bouton « à tous » enverrait ; illisible : aucune */
        const choisies = new Set((await choisir(supabase, bookings || []).catch(e => { console.error('admin-send-reminder: eligible bookings not read:', e.message); return []; })).map(b => b.id));
        return json(200, { bookings: (bookings || []).map(b => ({ ...b, relance: choisies.has(b.id) })) });
    }

    // POST — send reminders
    if (event.httpMethod === 'POST') {
        let payload;
        try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON.' }); }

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
            // À tous : les seules réservations que l'envoi automatique relancerait aussi
            try {
                const enAttente = await toutesLignes(() => supabase.from('trip_bookings').select('*').eq('payment_status', 'pending').order('id'));
                bookingsToSend = await choisir(supabase, enAttente);
            } catch (error) {
                console.error('admin-send-reminder: fetch error:', error.message);
                return json(500, { error: 'Unable to load eligible bookings.' });
            }
        }

        // E-mails préparés un par un (une réservation mal formée n'arrête pas les autres), puis envoyés par lots de 100.
        const failed = [];
        const prets = [];
        /* désinscrit : jamais relancé, même depuis sa fiche (dans le doute, aucun envoi) */
        let desinscrits;
        try { desinscrits = await ensembleDesinscrits(); } catch (error) {
            console.error('admin-send-reminder: unsubscribe list not read:', error.message);
            return json(500, { error: 'Unable to check unsubscribed contacts. Nothing was sent.' });
        }
        for (const booking of bookingsToSend) {
            if (desinscrits.has(cleDesinscrit(booking.primary_email))) { failed.push({ id: booking.id, email: booking.primary_email, error: 'This person unsubscribed.' }); continue; }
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
