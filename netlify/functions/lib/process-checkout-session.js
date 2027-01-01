const { chargerBilletsSite } = require('./site-tickets'); // billets ajoutés dans l'admin du site
const sourcePub = require('./source-pub');
const { getSupabase } = require('./supabase');
const { noterUsage } = require('./codes-promo');
const metaCapi = require('./meta-capi');
const { sendTicketEmail, sendBundleTicketEmail } = require('../send-ticket-email');
const { nomsSoirees, avecNomsAffiches } = require('./noms-soirees');
const {
    choixDuPass,
    getTicketDefinition,
    getTicketDefinitionByName,
    getTierDefinition,
    getPackageEventDefinitions,
    isPackageTicket
} = require('./ticket-catalog');
const codePass = require('./code-pass');
const { depuisMeta } = require('./paiement-fois');

/* Ancien format (déductible de la session Stripe) : encore reconnu pour les commandes déjà enregistrées. */
function legacyTicketCode(sessionId, index) {
    const suffix = sessionId.slice(-8).toUpperCase();
    return `MKN-${suffix}-${String(index + 1).padStart(2, '0')}`;
}

/* Code impossible à deviner sans le secret serveur, mais stable : le webhook et la page de succès
   écrivent les mêmes billets (upsert sur ticket_code). Alphabet sans 0/O, 1/I/L ni U. */
const ALPHABET_CODE = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
function buildTicketCode(sessionId, index) {
    const secret = process.env.TICKET_CODE_SECRET || process.env.STRIPE_SECRET_KEY;
    if (!secret) return legacyTicketCode(sessionId, index);
    const octets = require('crypto').createHmac('sha256', secret).update(`${sessionId}:${index}`).digest();
    let corps = '';
    for (let i = 0; i < 10; i++) corps += ALPHABET_CODE[octets[i] % ALPHABET_CODE.length];
    return `MKN-${corps}-${String(index + 1).padStart(2, '0')}`;
}

/** Ligne de frais de paiement ajoutée par le site : ce n'est jamais un billet. */
const isProcessingFee = li => /^processing\s+fee$/i.test((li.description || '').trim());

/** Paiement groupé : la place bloquée de cette part (« grp_<groupe>_<n> », dans les métadonnées) passe à « paid ». Rejouable. */
async function marquerPartGroupe(supabase, session) {
    const id = session && session.metadata && session.metadata.groupe_resa;
    if (!id || !/^grp_[a-f0-9]{12}_\d{1,2}$/.test(id)) return;
    const { error } = await supabase.from('event_ticket_reservations').update({ status: 'paid', updated_at: new Date().toISOString() })
        .eq('stripe_session_id', id).neq('status', 'refunded');
    if (error) throw error;
}

async function saveTicketsToSupabase(session, lineItems) {
    await chargerBilletsSite();
    const supabase = getSupabase();
    if (!supabase) return { stored: false, reason: 'Supabase is not configured.' };

    const realLineItems = lineItems.filter(li => !isProcessingFee(li));

    const totalQuantity = realLineItems.reduce((s, li) => s + li.quantity, 0);
    const orderPayload = {
        stripe_session_id: session.id,
        stripe_payment_intent_id: typeof session.payment_intent === 'string'
            ? session.payment_intent
            : (session.payment_intent && session.payment_intent.id),
        customer_name: session.customer_details && session.customer_details.name,
        customer_email: session.customer_details && session.customer_details.email,
        amount_total: session.amount_total,
        currency: session.currency,
        payment_status: session.payment_status,
        quantity: totalQuantity,
        purchased_at: new Date(session.created * 1000).toISOString(),
        updated_at: new Date().toISOString()
    };

    const purchasedItems = realLineItems.map(lineItem => {
        const product = lineItem.price && lineItem.price.product && typeof lineItem.price.product === 'object'
            ? lineItem.price.product : null;
        const metadata = product && product.metadata ? product.metadata : {};
        const ticketDefinition = getTicketDefinition(metadata.ticket_id) || getTicketDefinitionByName(lineItem.description);
        const tierDefinition = metadata.tier_id ? getTierDefinition(metadata.ticket_id, metadata.tier_id) : null;
        const eventName = (ticketDefinition && ticketDefinition.name) || lineItem.description || 'Event';
        const tierName = metadata.tier_name || (tierDefinition && tierDefinition.name) || 'General Admission';
        return [{
            ticketId: metadata.ticket_id || (ticketDefinition && ticketDefinition.id) || null,
            name: eventName,
            tierName,
            tierId: metadata.tier_id || (tierDefinition && tierDefinition.id) || null,
            tierAmount: Number(
                metadata.tier_amount ||
                (tierDefinition && tierDefinition.amount) ||
                lineItem.amount_subtotal / lineItem.quantity
            ),
            quantity: lineItem.quantity,
            date: (ticketDefinition && ticketDefinition.date) || null,
            time: (ticketDefinition && ticketDefinition.time) || null,
            location: (ticketDefinition && ticketDefinition.location) || null
        }];
    }).flat();

    orderPayload.event_name = purchasedItems.map(item => item.name).join(', ');
    orderPayload.ticket_tier_summary = purchasedItems
        .map(item => `${item.name} ${item.tierName} x${item.quantity}`)
        .join(', ');

    const { data: order, error: orderError } = await supabase
        .from('event_orders')
        .upsert(orderPayload, { onConflict: 'stripe_session_id' })
        .select('id, customer_email, customer_name, ticket_email_sent_at')
        .single();

    if (orderError) throw orderError;

    let ticketIndex = 0;
    /* Pass (maquette QR B) : codes d'une personne liés par la lettre du pass (V, E, X) ; billet simple : code habituel. */
    const codesDuPass = passId => {
        const lettre = codePass.lettrePass(getTicketDefinition(passId));
        if (!lettre) return () => buildTicketCode(session.id, ticketIndex++);
        const suivant = codePass.unite(session.id, ticketIndex, lettre);
        return () => { ticketIndex++; return suivant(); };
    };
    const holderName = (session.customer_details && session.customer_details.name) || 'Guest';
    const holderEmail = session.customer_details && session.customer_details.email;

    const ticketPayloads = realLineItems.flatMap(lineItem => (() => {
        const product = lineItem.price && lineItem.price.product && typeof lineItem.price.product === 'object'
            ? lineItem.price.product : null;
        const metadata = product && product.metadata ? product.metadata : {};
        const ticketDefinition = getTicketDefinition(metadata.ticket_id) || getTicketDefinitionByName(lineItem.description);
        const tierDefinition = metadata.tier_id ? getTierDefinition(metadata.ticket_id, metadata.tier_id) : null;
        const tierName = metadata.tier_name || (tierDefinition && tierDefinition.name) || 'General Admission';
        const tierAmount = Number(
            metadata.tier_amount ||
            (tierDefinition && tierDefinition.amount) ||
            lineItem.amount_subtotal / lineItem.quantity
        );
        const ticketId = metadata.ticket_id;

        // Group mode: N people all attend the same single event
        // Ces métadonnées viennent du navigateur : honorées seulement pour un pass « au choix » du catalogue,
        // pour une de ses soirées et dans sa limite (jamais plus de personnes ni d'autres soirées que payées).
        const choix = ticketId ? choixDuPass(ticketId) : null;
        const groupModeKey = `group_mode_${ticketId}`;
        const groupEventId = session.metadata && session.metadata[`group_event_${ticketId}`];
        if (choix && session.metadata && session.metadata[groupModeKey] === 'true' && choix.soirees.includes(groupEventId)) {
            const groupCount = Math.min(Math.max(parseInt(session.metadata[`group_count_${ticketId}`], 10) || 1, 1), choix.nombre * lineItem.quantity);
            const groupEventDef = groupEventId ? getTicketDefinition(groupEventId) : null;
            const prochain = codesDuPass(ticketId);
            return Array.from({ length: groupCount }, () => ({
                order_id: order.id,
                ticket_code: prochain(),
                event_name: (groupEventDef && groupEventDef.name) || groupEventId || 'Event',
                event_date: (groupEventDef && groupEventDef.date) || null,
                event_time: (groupEventDef && groupEventDef.time) || null,
                event_location: (groupEventDef && groupEventDef.location) || null,
                ticket_id: groupEventId || ticketId,
                ticket_tier_id: metadata.tier_id || null,
                ticket_tier_name: tierName,
                ticket_tier_amount: tierAmount,
                holder_name: holderName,
                holder_email: holderEmail,
                status: 'valid',
                updated_at: new Date().toISOString()
            }));
        }

        // Solo mode: use the events the buyer actually selected in the picker
        const pkgEventsKey = `pkg_events_${String(ticketId).slice(0, 30)}`;
        if (choix && session.metadata && session.metadata[pkgEventsKey]) {
            try {
                const brut = JSON.parse(session.metadata[pkgEventsKey]);
                // une soirée peut revenir plusieurs fois (venir à plusieurs) : jamais plus de billets que le pass n’en compte
                const selectedIds = (Array.isArray(brut) ? brut : []).filter(id => choix.soirees.includes(id)).slice(0, choix.nombre);
                if (Array.isArray(selectedIds) && selectedIds.length > 0) {
                    const selectedEventDefs = selectedIds
                        .map(id => ({ id, ...getTicketDefinition(id) }))
                        .filter(def => def && def.name);
                    if (selectedEventDefs.length > 0) {
                        return Array.from({ length: lineItem.quantity }).flatMap(() => {
                            const prochain = codesDuPass(ticketId);
                            return selectedEventDefs.map(eventDef => ({
                                order_id: order.id,
                                ticket_code: prochain(),
                                event_name: eventDef.name,
                                event_date: eventDef.date || null,
                                event_time: eventDef.time || null,
                                event_location: eventDef.location || null,
                                ticket_id: eventDef.id,
                                ticket_tier_id: metadata.tier_id || null,
                                ticket_tier_name: tierName,
                                ticket_tier_amount: tierAmount,
                                holder_name: holderName,
                                holder_email: holderEmail,
                                status: 'valid',
                                updated_at: new Date().toISOString()
                            }));
                        });
                    }
                }
            } catch (e) {}
        }

        const packageEvents = ticketId ? getPackageEventDefinitions(ticketId) : null;

        if (packageEvents && packageEvents.length > 0) {
            return Array.from({ length: lineItem.quantity }).flatMap(() => {
                const prochain = codesDuPass(ticketId);
                return packageEvents.map(eventDef => ({
                    order_id: order.id,
                    ticket_code: prochain(),
                    event_name: eventDef.name,
                    event_date: eventDef.date || null,
                    event_time: eventDef.time || null,
                    event_location: eventDef.location || null,
                    ticket_id: eventDef.id,
                    ticket_tier_id: metadata.tier_id || null,
                    ticket_tier_name: tierName,
                    ticket_tier_amount: tierAmount,
                    holder_name: holderName,
                    holder_email: holderEmail,
                    status: 'valid',
                    updated_at: new Date().toISOString()
                }));
            });
        }

        return Array.from({ length: lineItem.quantity }, () => ({
            order_id: order.id,
            ticket_code: buildTicketCode(session.id, ticketIndex++),
            event_name: (ticketDefinition && ticketDefinition.name) || lineItem.description || 'Event',
            event_date: (ticketDefinition && ticketDefinition.date) || null,
            event_time: (ticketDefinition && ticketDefinition.time) || null,
            event_location: (ticketDefinition && ticketDefinition.location) || null,
            ticket_id: metadata.ticket_id || null,
            ticket_tier_id: metadata.tier_id || null,
            ticket_tier_name: tierName,
            ticket_tier_amount: tierAmount,
            holder_name: holderName,
            holder_email: holderEmail,
            status: 'valid',
            updated_at: new Date().toISOString()
        }));
    })());

    /* Commande déjà enregistrée : ses billets ont été écrits d'un seul coup, on n'en ajoute aucun. Sans cela, une soirée ajoutée
       depuis au programme décalerait les codes et créerait des billets valables en plus (lib/vip-soirees.js ajoute les nouvelles soirées). */
    const { data: dejaLa, error: dejaLaErreur } = await supabase.from('event_tickets').select('ticket_code').eq('order_id', order.id).limit(1);
    if (dejaLaErreur) throw dejaLaErreur;
    const enregistree = (dejaLa || []).length > 0;

    /* Un billet remboursé ou annulé ne redevient jamais valable (Stripe renvoie le webhook, la page de succès repasse ici).
       Commande déjà enregistrée avec l'ancien format de code : on garde ces billets (pas de doublon). */
    const anciens = ticketPayloads.map((t, i) => legacyTicketCode(session.id, i));
    /* pass enregistré avant les codes de pass (…-V01, -E01, -X01) : ses codes d'alors sont gardés */
    const davant = ticketPayloads.map((t, i) => buildTicketCode(session.id, i));
    const { data: existants, error: existantsErreur } = await supabase
        .from('event_tickets')
        .select('ticket_code, status')
        .in('ticket_code', [...new Set(ticketPayloads.map(t => t.ticket_code).concat(anciens, davant))]);
    if (existantsErreur) throw existantsErreur;
    const dejaAncien = new Set((existants || []).map(t => t.ticket_code));
    ticketPayloads.forEach((t, i) => {
        if (dejaAncien.has(t.ticket_code)) return;
        if (dejaAncien.has(davant[i])) t.ticket_code = davant[i];
        else if (dejaAncien.has(anciens[i])) t.ticket_code = anciens[i];
    });
    const figes = new Set((existants || []).filter(t => t.status && t.status !== 'valid').map(t => t.ticket_code));
    const aEcrire = ticketPayloads.filter(t => !figes.has(t.ticket_code));

    if (!enregistree && aEcrire.length) {
        const { error: ticketsError } = await supabase
            .from('event_tickets')
            .upsert(aEcrire, { onConflict: 'ticket_code' });

        if (ticketsError) throw ticketsError;
    }

    // Places réservées non passées à « payé » : elles expireraient et seraient revendues → erreur (Stripe réessaie, écritures idempotentes).
    const { error: placesErreur } = await supabase
        .from('event_ticket_reservations')
        .update({ status: 'paid', updated_at: new Date().toISOString() })
        .eq('stripe_session_id', session.id)
        .neq('status', 'refunded');
    if (placesErreur) throw placesErreur;
    await marquerPartGroupe(supabase, session);
    await sourcePub.noter(supabase, session); /* source de la pub (UTM) : jamais bloquante */

    const { data: tickets, error: readError } = await supabase
        .from('event_tickets')
        .select('ticket_code, ticket_id, event_name, event_date, event_time, event_location, ticket_tier_name, ticket_tier_amount, holder_name, holder_email, status, checked_in, checked_in_at')
        .eq('order_id', order.id)
        .order('ticket_code', { ascending: true });

    if (readError) throw readError;

    /* lien d'invitation (Réglages › Invitations) : lien de l'acheteur + soirées comptées pour l'ami qui l'a invité.
       Jamais bloquant : une panne ici ne doit ni empêcher les billets ni faire rejouer le webhook. */
    try {
        const { envoyerResend } = require('./echeances');
        const { getBaseUrl } = require('./url-site');
        const billetsValides = (tickets || []).filter(t => !t.status || t.status === 'valid');
        await require('./invitations').apresPaiement(supabase, session, billetsValides.length, { envoyer: envoyerResend, base: getBaseUrl({ headers: {} }), billets: billetsValides.map(t => t.ticket_id).filter(Boolean) });
    } catch (e) {
        console.error('invitations : vente non notée pour', session.id, e.message);
    }

    /* case « pas d'actus » cochée au paiement : désinscription ; date de début du consentement écrite une fois. Ne lève jamais. */
    await require('./desinscription').apresPaiement(session);

    /* pixel Meta accepté par l'acheteur : achat envoyé aussi par le serveur (API Conversions). Jamais bloquant, ne lève jamais. */
    {
        const valides = (tickets || []).filter(t => !t.status || t.status === 'valid');
        /* forfaits payés avec un séjour : le webhook du séjour envoie l'achat entier, une seule fois */
        if (!(session.metadata && session.metadata.booking_type === 'trip')) await metaCapi.envoyerAchat(session, { quantite: valides.length, ids: valides.map(t => t.ticket_id).filter(Boolean) });
    }

    return { stored: true, order, tickets, purchasedItems };
}

async function markOrderEmailStatus(orderId, values) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase
        .from('event_orders')
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq('id', orderId);
    if (error) throw new Error('Unable to update the order email status: ' + (error.message || error));
}

const ENVOI_DEFINITIF = statut => statut >= 400 && statut < 500 && statut !== 408 && statut !== 409 && statut !== 429;

/** Réserve l'envoi des billets d'une commande : une seule des requêtes simultanées (webhook, page de succès) l'obtient. */
async function reserverEnvoi(orderId) {
    const supabase = getSupabase();
    if (!supabase) return true;
    const { data, error } = await supabase
        .from('event_orders')
        .update({ ticket_email_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .is('ticket_email_sent_at', null)
        .select('id');
    if (error) throw new Error('Unable to reserve the ticket email: ' + (error.message || error));
    return Boolean(data && data.length);
}

async function sendTicketsAutomatically(netlifyEvent, order, billets) {
    const noms = await nomsSoirees();
    const tickets = avecNomsAffiches(billets, noms); // nom affiché sur le site, pas celui du catalogue
    if (!order || !order.id) {
        return { sent: false, reason: 'Ticket records are not available for automatic delivery.' };
    }
    if (!order.customer_email) {
        return { sent: false, reason: 'No customer email available for automatic delivery.' };
    }
    if (order.ticket_email_sent_at) {
        return { sent: true, reason: 'Tickets were already emailed.' };
    }

    if (!(await reserverEnvoi(order.id))) {
        return { sent: true, reason: 'Tickets were already emailed.' };
    }

    const uniqueEvents = new Set(tickets.map(t => t.event_name));
    const isPackage = uniqueEvents.size > 1;

    try {
        if (isPackage) {
            await sendBundleTicketEmail({ event: netlifyEvent, tickets, to: order.customer_email, cle: 'pass-' + order.id, noms });
        } else {
            for (const ticket of tickets) {
                await sendTicketEmail({ event: netlifyEvent, ticket, to: order.customer_email, cle: 'billet-' + ticket.ticket_code });
            }
        }
    } catch (err) {
        /* refus définitif du service d'envoi (adresse invalide…) : réessayer ne changera rien */
        err.definitif = ENVOI_DEFINITIF(err.status);
        // Envoi raté : on libère la réservation pour qu'un nouvel essai (Stripe, page de succès) puisse renvoyer.
        try { await markOrderEmailStatus(order.id, { ticket_email_sent_at: null, ticket_email_error: err.message || 'Unable to send ticket email.' }); }
        catch (e) { console.error('ticket email: could not release the send reservation for order', order.id, e.message); }
        throw err;
    }

    await markOrderEmailStatus(order.id, { ticket_email_error: null });

    return { sent: true };
}

/** Motif ilike qui n'accepte que le code exact (casse ignorée) : % et _ venus du client ne sont pas des jokers. */
const motifExact = code => String(code).replace(/[\\%_]/g, c => '\\' + c);

/** Un ambassadeur qui achète avec son propre code : pas de commission. */
function propreAchat(ambassador, session) {
    const m = v => String(v || '').trim().toLowerCase();
    const acheteur = m(session.customer_details && session.customer_details.email);
    return Boolean(acheteur) && acheteur === m(ambassador.email);
}

/** Prix entier d'une commande payée en plusieurs fois (échéancier gardé sur le premier paiement), en centimes. */
async function prixEnFois(stripe, session) {
    const pi = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : await stripe.paymentIntents.retrieve(session.payment_intent);
    const plan = depuisMeta(pi && pi.metadata && pi.metadata.fp_plan);
    return plan ? plan.acompte + plan.echeances.reduce((t, e) => t + (Number(e.montant) || 0), 0) : session.amount_total || 0;
}

async function recordAmbassadorSale(stripe, session, storage) {
    const supabase = getSupabase();
    if (!supabase) return;
    /* code promo de l'admin : usage compté (une clé par session) ; pas d'ambassadeur derrière */
    if (session.metadata && session.metadata.promo_code) return noterUsage(supabase, session);

    const discountList = (
        session.total_details &&
        session.total_details.breakdown &&
        session.total_details.breakdown.discounts
    ) || [];

    // Path 1: Stripe promotion code was applied (standard ambassador discount)
    if (discountList.length) {
        const firstDiscount = discountList[0];
        const promoRef = firstDiscount && firstDiscount.discount && firstDiscount.discount.promotion_code;
        /* plusieurs fois : la remise de l'ambassadeur est dans le coupon de l'échéancier, son code est noté à part */
        const enFois = !promoRef && session.metadata && session.metadata.fp_fois ? session.metadata.referral_code : '';
        if (!promoRef && !enFois) return;

        let codeString;
        if (enFois) {
            codeString = enFois;
        } else if (typeof promoRef === 'object' && promoRef.code) {
            codeString = promoRef.code;
        } else if (typeof promoRef === 'string') {
            const promoCode = await stripe.promotionCodes.retrieve(promoRef);
            codeString = promoCode.code;
        }
        if (!codeString) return;

        const { data: ambassador, error: rechercheErreur } = await supabase
            .from('ambassador_applications')
            .select('id, email')
            .eq('status', 'approved')
            .ilike('discount_code', motifExact(codeString))
            .maybeSingle();
        if (rechercheErreur) throw new Error('Unable to look up the ambassador for ' + session.id + ': ' + (rechercheErreur.message || rechercheErreur));

        if (!ambassador || propreAchat(ambassador, session)) return;

        const ticketsCount = (storage.tickets || []).length || 1;
        /* plusieurs fois : prix entier de la commande (premier paiement + échéances), pas le seul premier paiement */
        const amountBeforeDiscount = (session.amount_total || 0) + discountList.reduce((s, d) => s + (d.amount || 0), 0);
        const amountPaid = enFois ? await prixEnFois(stripe, session) : session.amount_total || 0;
        const discountAmount = amountBeforeDiscount - amountPaid;
        const eventNames = [...new Set((storage.tickets || []).map(t => t.event_name).filter(Boolean))].join(', ');

        const { error: venteErreur } = await supabase
            .from('ambassador_sales')
            .upsert({
                ambassador_id: ambassador.id,
                discount_code: codeString.toUpperCase(),
                stripe_session_id: session.id,
                customer_email: session.customer_details && session.customer_details.email,
                customer_name: session.customer_details && session.customer_details.name,
                event_names: eventNames,
                tickets_count: ticketsCount,
                amount_paid_cents: amountPaid,
                amount_before_discount_cents: amountBeforeDiscount,
                discount_amount_cents: discountAmount,
                purchased_at: new Date(session.created * 1000).toISOString()
            }, { onConflict: 'stripe_session_id,discount_code' });
        if (venteErreur) throw new Error('Unable to record the ambassador sale for ' + session.id + ': ' + (venteErreur.message || venteErreur));
        return;
    }

    // Path 2: Package purchase with a referral code (no Stripe discount applied)
    const referralCode = session.metadata && session.metadata.referral_code;
    if (!referralCode) return;

    const { data: ambassador, error: rechercheErreur } = await supabase
        .from('ambassador_applications')
        .select('id, email')
        .eq('status', 'approved')
        .ilike('discount_code', motifExact(referralCode))
        .maybeSingle();
    if (rechercheErreur) throw new Error('Unable to look up the ambassador for ' + session.id + ': ' + (rechercheErreur.message || rechercheErreur));

    if (!ambassador || propreAchat(ambassador, session)) return;

    const ticketsCount = (storage.tickets || []).length || 1;
    const amountPaid = session.amount_total || 0;
    const eventNames = [...new Set((storage.tickets || []).map(t => t.event_name).filter(Boolean))].join(', ');

    const { error: venteErreur } = await supabase
        .from('ambassador_sales')
        .upsert({
            ambassador_id: ambassador.id,
            discount_code: referralCode.toUpperCase(),
            stripe_session_id: session.id,
            customer_email: session.customer_details && session.customer_details.email,
            customer_name: session.customer_details && session.customer_details.name,
            event_names: eventNames,
            tickets_count: ticketsCount,
            amount_paid_cents: amountPaid,
            amount_before_discount_cents: amountPaid,
            discount_amount_cents: 0,
            purchased_at: new Date(session.created * 1000).toISOString()
        }, { onConflict: 'stripe_session_id,discount_code' });
    if (venteErreur) throw new Error('Unable to record the ambassador sale for ' + session.id + ': ' + (venteErreur.message || venteErreur));
}

module.exports = {
    buildTicketCode,
    legacyTicketCode,
    isProcessingFee,
    saveTicketsToSupabase,
    markOrderEmailStatus,
    sendTicketsAutomatically,
    recordAmbassadorSale,
    marquerPartGroupe
};
