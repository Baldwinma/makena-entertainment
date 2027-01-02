const crypto = require('crypto');
const { champTropLong } = require('./lib/champs');
const { nomSuspect } = require('./lib/noms');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { creerStripe } = require('./lib/stripe');
const { getSupabase } = require('./lib/supabase');
const { fetchRates, sanitize: sanitizeCurrency, convertCents, processingFee } = require('./lib/currency');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

const { getBaseUrl } = require('./lib/url-site');

/* ni espace ni « ? » ou « & » : l'adresse sert aussi de lien mailto: dans l'Admin */
const EMAIL = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/;
const { TRIP_CONFIGS, chargerSejours, sejourTermine, soldePasse } = require('./lib/trips');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const metaCapi = require('./lib/meta-capi');
const fenetre = require('./lib/fenetre-paiement');

async function repondre(event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'sejour', 10)) return REPONSE_429;
    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe not configured.' });
    if (!process.env.STRIPE_PUBLISHABLE_KEY) return json(500, { error: 'Stripe publishable key not configured.' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch {
        return json(400, { error: 'Invalid request body.' });
    }

    try {
        return await handleBooking(event, supabase, payload);
    } catch (err) {
        console.error('Unhandled trip-booking-checkout error:', err);
        return json(500, { error: 'Something went wrong. Please try again.' });
    }
}

/* une panne ici empêche de payer : le propriétaire est prévenu (surveillance) */
exports.handler = require('./lib/incidents').suivre('caisse', repondre);

async function handleBooking(event, supabase, payload) {

    const { tripId, roomType, guestCount: explicitGuestCount, guests, needsRoommate, paymentType, currency: rawCurrency, skiPasses: rawAddOn } = payload;
    const isFullPayment = paymentType === 'full';
    const currency = sanitizeCurrency(rawCurrency);
    const fxRates = await fetchRates();

    // Séjours : valeurs du code + écran « Séjours » de l'admin. Sans tripId : Punta Cana (anciennes pages).
    // Séjours illisibles et jamais lus : on ne facture pas un prix qui pourrait différer de la page.
    if (!(await chargerSejours())) return json(503, { error: 'Booking is briefly unavailable. Try again in a minute.' });
    const tripKey = tripId ? String(tripId) : 'PC2026';
    const tripConfig = Object.prototype.hasOwnProperty.call(TRIP_CONFIGS, tripKey) ? TRIP_CONFIGS[tripKey] : null;
    if (!tripConfig) return json(400, { error: 'Unknown trip.' });
    if (tripConfig.masque) return json(410, { error: 'Bookings are closed for this trip right now.' });
    if (sejourTermine(tripConfig)) return json(410, { error: 'This trip has ended and can no longer be booked.' });

    /* date du solde passée : la page ne propose plus que le paiement entier */
    if (!isFullPayment && soldePasse('', tripConfig)) return json(400, { error: 'The balance date has passed. Choose “Pay in full” to book this trip.' });

    const roomConfig = Object.prototype.hasOwnProperty.call(tripConfig.rooms, roomType) ? tripConfig.rooms[roomType] : null;
    if (!roomConfig) {
        const valid = Object.keys(tripConfig.rooms).join(', ');
        return json(400, { error: `Invalid room type for ${tripKey}. Must be: ${valid}.` });
    }

    // Nombre choisi par le client (ex. Snow Escape, 1 à N) ; sinon celui de la chambre, ou 1 en colocation.
    const wantsRoommate = tripConfig.roommate && !!needsRoommate;
    const effectiveGuestCount = tripConfig.guestChoice
        ? Math.max(1, Math.min(tripConfig.maxGuests, parseInt(explicitGuestCount) || 1))
        : (wantsRoommate ? 1 : (roomConfig.guestCount || 1));

    // Seul dans une chambre partagée : Makena cherche le colocataire, que la page l'ait demandé ou non.
    const chercheColocataire = !!tripConfig.roommate && effectiveGuestCount === 1 && roomConfig.guestCount !== 1;

    if (!Array.isArray(guests) || guests.length !== effectiveGuestCount) {
        return json(400, { error: `${effectiveGuestCount} guest(s) required for this booking.` });
    }

    for (const [i, g] of guests.entries()) {
        if (!String(g.firstName || '').trim()) return json(400, { error: `Guest ${i + 1}: first name is required.` });
        if (!EMAIL.test(String(g.email || '').trim())) return json(400, { error: `Guest ${i + 1}: valid email is required.` });
        if (nomSuspect(g.firstName) || nomSuspect(g.lastName)) return json(400, { error: `Guest ${i + 1}: use a name only, without links or symbols.` });
    }

    for (const [i, g] of guests.entries()) {
        const tropLong = champTropLong(g, { firstName: 100, lastName: 100, email: 254, phone: 40, country: 100 });
        if (tropLong) return json(400, { error: `Guest ${i + 1}: the ${tropLong} field is too long.` });
    }

    const primaryGuest = guests[0];
    if (!String(primaryGuest.phone || '').trim()) return json(400, { error: 'Primary guest phone is required.' });
    if (!String(primaryGuest.country || '').trim()) return json(400, { error: 'Primary guest country is required.' });

    // Option (forfait ski) : un entier de 0 au nombre de voyageurs, et seulement pour un séjour qui la propose.
    const addOnCount = rawAddOn == null || rawAddOn === '' ? 0 : Number(rawAddOn);
    if (!Number.isInteger(addOnCount) || addOnCount < 0 || addOnCount > effectiveGuestCount) {
        return json(400, { error: 'Ski passes: choose a number between 0 and the number of guests.' });
    }
    const addOn = addOnCount > 0 && tripConfig.addOnTicket ? getTicketDefinition(tripConfig.addOnTicket) : null;
    if (addOnCount > 0 && !addOn) return json(400, { error: 'Ski passes are not available with this trip.' });
    /* prix et places de l'option : ceux de l'Admin (Billets et prix), comme à la caisse */
    let addOnTier = null;
    if (addOn) {
        try { addOnTier = ((await getAvailabilityForTicket(supabase, tripConfig.addOnTicket)) || {}).activeTier; }
        catch (e) { console.error('Ski pass availability error:', e && e.message); return json(503, { error: 'Unable to check ski passes. Please try again.' }); }
        if (!addOnTier || !(addOnTier.amount > 0) || (addOnTier.remaining !== null && addOnTier.remaining < addOnCount)) {
            return json(409, { error: 'Not enough ski passes left. Choose fewer, or book without them.' });
        }
    }

    const depositAmountPerPerson = tripConfig.depositPerPerson;
    const depositTotal = depositAmountPerPerson * effectiveGuestCount;

    // Aléatoire (pas l'heure) : deux réservations simultanées n'ont jamais la même référence, et elle ne se devine pas.
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bookingRef = tripConfig.refPrefix + '-' + Array.from(crypto.randomBytes(8), o => ALPHABET[o % 32]).join('');

    const balanceTotal = roomConfig.pricePerPerson * effectiveGuestCount - depositTotal;

    const { data: booking, error: bookingError } = await supabase
        .from('trip_bookings')
        .insert({
            booking_ref: bookingRef,
            trip_id: tripKey,
            room_type: roomType,
            price_per_person: roomConfig.pricePerPerson,
            guest_count: effectiveGuestCount,
            deposit_per_person: depositAmountPerPerson,
            deposit_total: depositTotal,
            balance_total: isFullPayment ? 0 : balanceTotal,
            needs_roommate: chercheColocataire,
            payment_type: isFullPayment ? 'full' : 'deposit',
            payment_status: 'pending',
            primary_first_name: String(primaryGuest.firstName).trim(),
            primary_last_name: String(primaryGuest.lastName || '').trim() || null,
            primary_email: String(primaryGuest.email).trim().toLowerCase(),
            primary_phone: String(primaryGuest.phone).trim(),
            primary_country: String(primaryGuest.country).trim()
        })
        .select()
        .single();

    if (bookingError || !booking) {
        console.error('Trip booking insert error:', bookingError);
        return json(500, { error: 'Unable to create booking. Please try again.' });
    }

    const guestRows = guests.map((g, i) => ({
        booking_id: booking.id,
        guest_number: i + 1,
        first_name: String(g.firstName).trim(),
        last_name: String(g.lastName || '').trim() || null,
        email: String(g.email).trim().toLowerCase(),
        phone: String(g.phone || '').trim() || null,
        country: String(g.country || '').trim() || null
    }));

    const { error: guestError } = await supabase
        .from('trip_booking_guests')
        .insert(guestRows);

    if (guestError) {
        // Sans invités, pas d'e-mails ni de liste : on retire la réservation plutôt que d'encaisser une réservation incomplète.
        console.error('Trip guests insert error:', guestError);
        const { error: retrait } = await supabase.from('trip_bookings').delete().eq('id', booking.id);
        if (retrait) console.error('Trip booking cleanup error (booking left pending):', booking.id, retrait);
        return json(500, { error: 'Unable to create booking. Please try again.' });
    }

    const stripe = creerStripe(), reglage = await fenetre.lire(supabase);
    const baseUrl = getBaseUrl(event);

    try {
        const currencyLower = currency.toLowerCase();

        const fullPriceCents   = convertCents(roomConfig.pricePerPerson,     currency, fxRates);
        const depositCents     = convertCents(tripConfig.depositPerPerson,   currency, fxRates);
        const fullFeeCents     = processingFee(fullPriceCents,               currency);
        const depositFeeCents  = processingFee(depositCents,                 currency);

        const lineItems = isFullPayment
            ? [
                {
                    price_data: {
                        currency: currencyLower,
                        product_data: {
                            name: `${tripConfig.productName} — ${roomConfig.label}`,
                            description: `Full cost per person. No balance due after this payment.`
                        },
                        unit_amount: fullPriceCents
                    },
                    quantity: effectiveGuestCount
                },
                {
                    price_data: {
                        currency: currencyLower,
                        product_data: {
                            name: 'Processing fee',
                            description: `Card processing fee (2.9% + flat fee)`
                        },
                        unit_amount: fullFeeCents
                    },
                    quantity: effectiveGuestCount
                }
            ]
            : [
                {
                    price_data: {
                        currency: currencyLower,
                        product_data: {
                            name: `${tripConfig.productName} — ${roomConfig.label}`,
                            description: `Non-refundable deposit per person. Balance due as communicated by Makena Entertainment.`
                        },
                        unit_amount: depositCents
                    },
                    quantity: effectiveGuestCount
                },
                {
                    price_data: {
                        currency: currencyLower,
                        product_data: {
                            name: 'Processing fee',
                            description: `Card processing fee (2.9% + flat fee)`
                        },
                        unit_amount: depositFeeCents
                    },
                    quantity: effectiveGuestCount
                }
            ];

        if (addOn) {
            // Prix du catalogue, payé en entier ; les métadonnées du produit servent au webhook pour émettre les billets.
            const addOnCents = convertCents(addOnTier.amount, currency, fxRates);
            lineItems.push({
                price_data: {
                    currency: currencyLower,
                    product_data: {
                        name: addOn.name,
                        description: 'Paid in full with your booking.',
                        metadata: {
                            ticket_id: tripConfig.addOnTicket,
                            tier_id: addOnTier.id,
                            tier_name: addOnTier.name,
                            tier_amount: String(addOnTier.amount)
                        }
                    },
                    unit_amount: addOnCents
                },
                quantity: addOnCount
            }, {
                price_data: {
                    currency: currencyLower,
                    product_data: { name: 'Processing fee', description: `Card processing fee (2.9% + flat fee)` },
                    unit_amount: processingFee(addOnCents, currency)
                },
                quantity: addOnCount
            });
        }

        const { session, formulaire } = await fenetre.creerSession(stripe, {
            mode: 'payment',
            ui_mode: 'embedded',
            line_items: lineItems,
            return_url: `${baseUrl}/${tripConfig.returnPage}?booking=success&ref=${bookingRef}&session_id={CHECKOUT_SESSION_ID}`,
            metadata: {
                booking_type: 'trip',
                booking_id: booking.id,
                booking_ref: bookingRef,
                room_type: roomType,
                guest_count: String(effectiveGuestCount),
                needs_roommate: wantsRoommate ? 'true' : 'false',
                payment_type: isFullPayment ? 'full' : 'deposit',
                currency,
                ...(addOn ? { ski_passes: String(addOnCount) } : {}),
                /* pixel Meta accepté : la réservation payée partira aussi par le serveur (API Conversions) */
                ...metaCapi.versMeta(payload.meta, event.headers || {})
            }
        }, { theme: payload.theme, reglage });

        const { error: lienSession } = await supabase
            .from('trip_bookings')
            .update({ stripe_session_id: session.id, updated_at: new Date().toISOString() })
            .eq('id', booking.id);
        // Le paiement reste rattaché par booking_id dans les métadonnées Stripe : on continue, mais on le note.
        if (lienSession) console.error('Trip booking: session id not saved for', bookingRef, session.id, lienSession);

        return json(200, {
            clientSecret: session.client_secret,
            publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
            formulaire,
            liasse: reglage.liasse,
            bookingRef,
            bookingId: booking.id
        });
    } catch (err) {
        console.error('Stripe session error:', err);
        /* Aucune session de paiement : la réservation en attente ne pourra jamais être payée, on la retire avec ses invités. */
        const { error: retraitInvites } = await supabase.from('trip_booking_guests').delete().eq('booking_id', booking.id);
        const { error: retrait } = retraitInvites ? { error: retraitInvites } : await supabase.from('trip_bookings').delete().eq('id', booking.id).eq('payment_status', 'pending');
        if (retrait) console.error('Trip booking cleanup error (booking left pending):', booking.id, retrait);
        if (err.type === 'StripeAuthenticationError') {
            return json(500, { error: 'Stripe API key is invalid.' });
        }
        return json(500, { error: 'Unable to start checkout. Please try again.' });
    }
}
