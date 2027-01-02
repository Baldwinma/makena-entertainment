const { creerStripe } = require('./lib/stripe');
const { chargerBilletsSite } = require('./lib/site-tickets');
const QRCode = require('qrcode');
const codePass = require('./lib/code-pass');
const { summarizePurchasedItems } = require('./lib/ticket-catalog');
const {
    buildTicketCode,
    isProcessingFee,
    saveTicketsToSupabase,
    markOrderEmailStatus,
    sendTicketsAutomatically,
    recordAmbassadorSale
} = require('./lib/process-checkout-session');
const { nomsSoirees, avecNomsAffiches } = require('./lib/noms-soirees');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify(body)
    };
}

function formatAmount(amount, currency) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency.toUpperCase()
    }).format(amount / 100);
}

const { getBaseUrl } = require('./lib/url-site');

exports.handler = async function(event) {
    await chargerBilletsSite(); // billets ajoutés dans l'admin (site:billets), sans erreur si la base est en panne
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe is not configured.' });

    const sessionId = event.queryStringParameters && event.queryStringParameters.session_id;
    if (!sessionId || !sessionId.startsWith('cs_')) return json(400, { error: 'Missing checkout session.' });

    const stripe = creerStripe();

    try {
        const session = await stripe.checkout.sessions.retrieve(sessionId, {
            expand: [
                'line_items.data.price.product',
                'payment_intent',
                'total_details.breakdown'
            ]
        });

        // Un paiement de séjour n'est pas une commande de billets : jamais de billets créés à partir de lui.
        const type = session.metadata && session.metadata.booking_type;
        if (type === 'trip' || type === 'trip_balance') {
            return json(404, { error: 'This is not a ticket order.' });
        }

        if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') { /* gratuite : code promo à 100 % */
            return json(402, { error: 'Payment is not complete yet.' });
        }

        const lineItems = session.line_items.data;
        const storage = await saveTicketsToSupabase(session, lineItems);

        try { await recordAmbassadorSale(stripe, session, storage); } catch (e) {
            console.error('Ambassador sale record error:', e);
        }

        const baseUrl = getBaseUrl(event);
        const order = storage.order || {
            customer_email: session.customer_details && session.customer_details.email,
            ticket_email_sent_at: null
        };

        let fallbackIndex = 0;
        const sourceTickets = storage.stored ? storage.tickets : lineItems.filter(li => !isProcessingFee(li)).flatMap(lineItem =>
            Array.from({ length: lineItem.quantity }, () => ({
                ticket_code: buildTicketCode(session.id, fallbackIndex++),
                holder_name: (session.customer_details && session.customer_details.name) || 'Guest',
                holder_email: session.customer_details && session.customer_details.email,
                event_name: lineItem.description || (session.metadata && session.metadata.ticketName) || 'Event',
                event_date: null,
                event_time: null,
                event_location: null,
                ticket_tier_name: (session.metadata && session.metadata.tierName) || 'General Admission',
                ticket_tier_amount: null,
                status: 'valid',
                checked_in: false
            }))
        );

        /* billets remboursés : plus valables, donc ni QR ni e-mail */
        const valables = sourceTickets.filter(t => !t.status || t.status === 'valid');
        const rembourse = sourceTickets.length > 0 && !valables.length;

        let emailDelivery = { sent: false };
        try {
            if (!rembourse) emailDelivery = await sendTicketsAutomatically(event, order, valables);
        } catch (emailError) {
            console.error('Automatic ticket email error:', emailError);
            if (order.id) {
                await markOrderEmailStatus(order.id, {
                    ticket_email_error: emailError.message || 'Unable to send ticket email.'
                });
            }
            emailDelivery = { sent: false, reason: emailError.message || 'Unable to send ticket email.' };
        }

        const noms = await nomsSoirees();
        /* VIP : un seul billet et un QR (or) pour toutes ses soirées ; Elite / 3X : un QR par soirée (orange / cyan) */
        const affiches = codePass.regrouper(await require('./lib/contenu-soiree').avecLieux(require('./lib/supabase').getSupabase(), avecNomsAffiches(valables, noms)), codePass.nomVip(noms));
        const tickets = await Promise.all(affiches.map(async ticket => {
            const checkInUrl = `${baseUrl}/admin?ticket=${encodeURIComponent(ticket.ticket_code)}`;
            const ticketPageUrl = `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`;
            return {
                code: ticket.ticket_code,
                holderName: ticket.holder_name || 'Guest',
                holderEmail: ticket.holder_email,
                eventName: ticket.event_name,
                eventDate: ticket.event_date,
                eventTime: ticket.event_time,
                eventLocation: ticket.event_location,
                tierName: ticket.ticket_tier_name,
                tierAmount: ticket.ticket_tier_amount,
                status: ticket.checked_in ? 'Already Checked In' : 'Valid',
                checkInUrl,
                ticketPageUrl,
                genre: ticket.genre || null,
                ...(ticket.soirees ? { soirees: ticket.soirees.map(x => ({ name: x.event_name, date: x.event_date })) } : {}),
                qrCode: await QRCode.toDataURL(checkInUrl, { margin: 1, width: 220, color: { dark: codePass.couleurQr(ticket.ticket_code), light: '#FFFFFF' } })
            };
        }));

        let invitation = null;
        try {
            const supabase = require('./lib/supabase').getSupabase();
            if (supabase) invitation = await require('./lib/invitations').pourCommande(supabase, session.customer_details && session.customer_details.email);
        } catch (e) {
            console.error('invitations : lien non lu pour', session.id, e.message); /* jamais bloquant : la page reste sans bloc */
        }

        return json(200, {
            order: {
                id: session.id,
                paymentStatus: session.payment_status,
                customerName: session.customer_details && session.customer_details.name,
                customerEmail: session.customer_details && session.customer_details.email,
                amountPaid: formatAmount(session.amount_total, session.currency),
                amountTotal: session.amount_total,
                currency: session.currency,
                quantity: tickets.length, /* billets réellement émis : jamais la ligne de frais */
                vip: tickets.some(t => t.genre === 'vip'), /* VIP : toutes les soirées déjà à lui, la page ne propose pas d'autres soirées */
                ...(rembourse ? { rembourse: true } : {}),
                purchasedAt: new Date(session.created * 1000).toISOString(),
                storedInSupabase: storage.stored,
                storageNote: storage.reason,
                emailDelivery,
                itemsPurchased: storage.purchasedItems || [],
                itemsPurchasedSummary: summarizePurchasedItems(storage.purchasedItems || []),
                ...(invitation ? { invitation } : {})
            },
            tickets
        });
    } catch (error) {
        console.error('Stripe session lookup error:', error);
        if (error.type === 'StripeAuthenticationError') {
            return json(500, { error: 'Stripe rejected the API key.' });
        }
        return json(500, { error: 'Unable to load ticket information.' });
    }
};
