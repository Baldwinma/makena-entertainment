const { chargerBilletsSite } = require('./lib/site-tickets'); // billets ajoutés dans l'admin du site
const { creerStripe } = require('./lib/stripe');
const { getTicketDefinition, choixDuPass, estPass, soireesIncluses, venteFermee } = require('./lib/ticket-catalog');
const { getSupabase } = require('./lib/supabase');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const codesPromo = require('./lib/codes-promo');
const paiementFois = require('./lib/paiement-fois');
const desinscription = require('./lib/desinscription');
const { fetchRates } = require('./lib/currency');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { placesParSoiree, choixManquant, soireeManquante } = require('./lib/places-pass');

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    };
}

const { getBaseUrl } = require('./lib/url-site');
const { versMeta } = require('./lib/source-pub');
const metaCapi = require('./lib/meta-capi');
const invitations = require('./lib/invitations');

const fenetre = require('./lib/fenetre-paiement');
const { tropDEnvois, limiteEchecs, REPONSE_429 } = require('./lib/limite');
const { REFUS_CODE, FORMAT_STRIPE, codeAdmin, promoStripe, parrainConnu } = require('./lib/verifier-code');

/** Soirées choisies pour un pass « au choix » → métadonnées Stripe (500 caractères par valeur).
 *  Jamais coupé : une liste tronquée serait illisible et donnerait les billets de toutes les soirées. */
function metaPacks(packageEvents) {
    const meta = {};
    if (!packageEvents || typeof packageEvents !== 'object') return { meta };
    for (const [ticketId, eventIds] of Object.entries(packageEvents)) {
        if (!Array.isArray(eventIds)) continue;
        const ids = eventIds.filter(x => typeof x === 'string' && x);
        if (!ids.length) continue;
        const valeur = JSON.stringify(ids);
        if (valeur.length > 500) return { erreur: 'Too many events selected for one pass. Please choose fewer events.' };
        meta[`pkg_events_${String(ticketId).slice(0, 30)}`] = valeur;
    }
    return { meta };
}

async function repondre(event) {
    await chargerBilletsSite();
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
        return json(500, { error: 'Stripe is not configured. Add STRIPE_SECRET_KEY to your environment.' });
    }

    if (!process.env.STRIPE_PUBLISHABLE_KEY) {
        return json(500, { error: 'Stripe publishable key is not configured. Add STRIPE_PUBLISHABLE_KEY to your environment.' });
    }

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch (error) {
        return json(400, { error: 'Invalid request body.' });
    }
    if (!payload || typeof payload !== 'object' || (Array.isArray(payload.items) && payload.items.some(i => !i || typeof i !== 'object'))) {
        return json(400, { error: 'Invalid request body.' });
    }
    /* codes promo essayés au hasard : même frein que le bouton Apply du panier */
    if (payload.codeSaisi === true && codesFaux.bloque(event)) return REPONSE_429;

    const stripe = creerStripe();
    const baseUrl = getBaseUrl(event);
    const supabase = getSupabase();

    if (!supabase) {
        return json(500, { error: 'Supabase is not configured. Ticket tiers require Supabase.' });
    }

    let lineItems;
    let sessionMetadata;
    let validatedItems;

    /* places d'un billet lues une seule fois par paiement ; relues après la réservation, plus bas */
    const dispos = new Map();
    const lireDispo = id => {
        if (!dispos.has(id)) { const p = getAvailabilityForTicket(supabase, id); p.catch(() => {}); dispos.set(id, p); }
        return dispos.get(id);
    };

    async function validateCheckoutItem(ticketId, quantity) {
        const ticket = getTicketDefinition(ticketId);
        if (!ticket) {
            return { error: `Unknown ticket: ${ticketId}` };
        }
        if (venteFermee(ticketId)) {
            return { error: `${ticket.name} is not on sale yet.` };
        }

        const availability = await lireDispo(ticketId);
        if (!availability || !availability.activeTier) {
            return { error: availability && availability.passee ? `${ticket.name} is over.` : `${ticket.name} is sold out.` };
        }

        const activeTier = availability.activeTier;
        if (activeTier.remaining !== null && quantity > activeTier.remaining) {
            return {
                /* jamais le nombre de places restantes (règle du propriétaire) */
                error: `Not enough ${ticket.name} tickets left at this price. Choose fewer and try again.`
            };
        }

        return {
            ticketId,
            ticket,
            tier: activeTier,
            quantity
        };
    }

    /* paiement quitté puis rouvert dans le même onglet : ses places sont rendues avant de chercher celles du nouveau */
    await fermerPrecedent(supabase, stripe, payload.precedente);

    if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
        // Cart checkout — multiple ticket types
        // Un même billet réparti sur plusieurs lignes : les places restantes sont vérifiées sur le total.
        const parBillet = new Map();
        for (const item of payload.items) {
            const qty = Number.parseInt(item && item.quantity, 10);
            const id = item && item.ticketId;
            if (Number.isInteger(qty) && qty > 0) parBillet.set(id, (parBillet.get(id) || 0) + qty);
        }
        for (const id of parBillet.keys()) if (getTicketDefinition(id) && !venteFermee(id)) lireDispo(id); /* toutes en même temps, jugées dans l'ordre */
        for (const [id, total] of parBillet) {
            if (total > 10) return json(400, { error: `Invalid quantity for ${id}.` });
            const verif = await validateCheckoutItem(id, total);
            if (verif.error) return json(409, { error: verif.error });
        }
        const validated = [];
        for (const item of payload.items) {
            const qty = Number.parseInt(item.quantity, 10);
            if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
                return json(400, { error: `Invalid quantity for ${item.ticketId}.` });
            }

            const validatedItem = await validateCheckoutItem(item.ticketId, qty);
            if (validatedItem.error) {
                return json(409, { error: validatedItem.error });
            }
            validated.push(validatedItem);
        }
        validatedItems = validated;
        const noms = await nomsSoirees(); // nom affiché sur le site (renommé dans l'admin), pas celui du catalogue
        lineItems = validated.map(({ ticketId, ticket, tier, quantity }) => ({
            price_data: {
                currency: tier.currency || ticket.currency,
                product_data: {
                    name: nomAffiche(noms, ticketId, ticket.name),
                    description: `${ticket.description} - ${tier.name}`,
                    metadata: {
                        ticket_id: ticketId,
                        tier_id: tier.id,
                        tier_name: tier.name,
                        tier_amount: String(tier.amount)
                    }
                },
                unit_amount: tier.amount
            },
            quantity
        }));
        sessionMetadata = {
            cart: 'true',
            quantity: String(validated.reduce((s, { quantity }) => s + quantity, 0))
        };

        // Attach group mode metadata for picker passes
        if (payload.packageMeta && typeof payload.packageMeta === 'object') {
            for (const [ticketId, groupData] of Object.entries(payload.packageMeta)) {
                if (groupData && groupData.group_mode && groupData.group_event_id) {
                    const safeId = String(ticketId).slice(0, 40);
                    sessionMetadata[`group_mode_${safeId}`] = 'true';
                    sessionMetadata[`group_event_${safeId}`] = String(groupData.group_event_id).slice(0, 60);
                    sessionMetadata[`group_count_${safeId}`] = String(Number.parseInt(groupData.group_count, 10) || 1);
                }
            }
        }

        // Attach solo mode selected events for picker passes
        const packs = metaPacks(payload.packageEvents);
        if (packs.erreur) return json(400, { error: packs.erreur });
        Object.assign(sessionMetadata, packs.meta);
    } else {
        // Buy Now — single ticket
        const quantity = Number.parseInt(payload.quantity, 10);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
            return json(400, { error: 'Quantity must be between 1 and 10.' });
        }

        const validatedItem = await validateCheckoutItem(payload.ticketId, quantity);
        if (validatedItem.error) {
            return json(409, { error: validatedItem.error });
        }

        const { ticket, tier } = validatedItem;
        validatedItems = [validatedItem];
        const noms = await nomsSoirees();
        lineItems = [{
            price_data: {
                currency: tier.currency || ticket.currency,
                product_data: {
                    name: nomAffiche(noms, payload.ticketId, ticket.name),
                    description: `${ticket.description} - ${tier.name}`,
                    metadata: {
                        ticket_id: payload.ticketId,
                        tier_id: tier.id,
                        tier_name: tier.name,
                        tier_amount: String(tier.amount)
                    }
                },
                unit_amount: tier.amount
            },
            quantity
        }];
        sessionMetadata = {
            ticketId: payload.ticketId,
            ticketName: ticket.name,
            tierId: tier.id,
            tierName: tier.name,
            quantity: String(quantity)
        };
    }

    const sansChoix = choixManquant(validatedItems, payload);
    if (sansChoix) return json(400, { error: `Pick your ${sansChoix.nombre} parties for ${nomAffiche(await nomsSoirees(), sansChoix.ticketId, getTicketDefinition(sansChoix.ticketId).name)} first, then pay.` });

    /* Un pass crée un billet par soirée choisie : chaque soirée doit encore avoir la place
       (billets simples du panier + billets des pass), sinon le paiement est refusé avant Stripe. */
    const besoins = placesParSoiree(validatedItems, { packageEvents: payload.packageEvents, packageMeta: payload.packageMeta });
    const manque = await soireeManquante(supabase, besoins);
    if (manque) {
        const nom = nomAffiche(await nomsSoirees(), manque.id, getTicketDefinition(manque.id).name);
        const etat = manque.passee ? 'is over' : 'is sold out';
        /* pass « toutes les soirées » : rien à choisir, il ne se vend plus */
        const entier = validatedItems.find(x => !choixDuPass(x.ticketId) && (soireesIncluses(x.ticketId) || []).includes(manque.id));
        if (entier && manque.reste === 0) return json(409, { error: `${entier.ticket.name} is no longer on sale: ${nom} ${etat}.` });
        return json(409, { error: manque.reste > 0
            ? `Not enough places left for ${nom}. Choose fewer or pick another party.`
            : `${nom} ${etat}. Pick another party for your pass.` });
    }

    const reglageFenetre = fenetre.lire(supabase); /* lu pendant la suite : aucune attente de plus */
    const hasPackage = validatedItems.some(({ ticketId }) => estPass(ticketId));

    /* Code promo créé dans l'admin : prioritaire sur les codes d'ambassadeur. Tapé par le client → refus expliqué ;
       venu d'un lien gardé dans le navigateur → ignoré, le paiement continue sans remise. */
    const codeClient = typeof payload.referralCode === 'string' ? payload.referralCode.trim().toUpperCase() : '';
    const saisi = payload.codeSaisi === true;
    let promoAdmin = null;
    try {
        const r = await codeAdmin(supabase, codeClient, validatedItems);
        if (r.refus && saisi) return json(400, { error: r.refus, champ: 'promo' });
        if (r.promo) promoAdmin = r.promo;
    } catch (error) {
        console.error('Promo code check failed:', error.message);
        if (saisi) return json(503, { error: 'We couldn’t check this promo code. Please try again.', champ: 'promo' });
    }

    // Code d'ambassadeur noté pour la commission (crédité même sans code promo Stripe)
    if (hasPackage && payload.referralCode && typeof payload.referralCode === 'string') {
        sessionMetadata.referral_code = payload.referralCode.toUpperCase().slice(0, 50);
    }

    // Source de la pub (UTM du dernier clic), lue par l'admin Ventes après paiement
    Object.assign(sessionMetadata, versMeta(payload.source));
    // Pixel Meta accepté par le visiteur : de quoi envoyer l'achat à Meta par le serveur (API Conversions)
    Object.assign(sessionMetadata, metaCapi.versMeta(payload.meta, event.headers || {}));

    // Case « pas d'actus » cochée : l'acheteur sera désinscrit des e-mails marketing à la confirmation du paiement
    Object.assign(sessionMetadata, desinscription.versMetaNews(payload));

    // Lien d'invitation d'un ami (?i=<code>, gardé par le site) : compté après paiement s'il est actif dans l'admin
    if (typeof payload.invit === 'string' && invitations.FORMAT.test(payload.invit)) sessionMetadata.invit = payload.invit;

    // Convert EUR → USD for US customers so they see Apple Pay / Cash App / Klarna
    const paysClient = typeof payload.pays_client === 'string' ? payload.pays_client.toUpperCase().slice(0, 2) : '';
    const toutEnEur = lineItems.every(l => (l.price_data && l.price_data.currency || '').toLowerCase() === 'eur');
    if (paysClient === 'US' && toutEnEur && !promoAdmin && !payload.plusieursFois) {
        try {
            const taux = await fetchRates();
            const eurRate = taux.EUR || 0.92;
            lineItems = lineItems.map(l => ({
                ...l,
                price_data: { ...l.price_data, currency: 'usd', unit_amount: Math.round(l.price_data.unit_amount / eurRate) }
            }));
        } catch (e) {
            console.error('USD conversion failed, keeping EUR:', e && e.message);
        }
    }

    // Gross-up: add processing fee so Makena receives the full ticket amount after Stripe's cut
    const subtotal = lineItems.reduce((sum, item) => sum + item.price_data.unit_amount * item.quantity, 0) - (promoAdmin ? promoAdmin.remise : 0);
    const processingFee = paiementFois.fraisCarte(subtotal);
    // Frais dans la devise des billets (Stripe refuse une session à deux devises : un panier en euros échouait)
    const deviseFrais = (lineItems[0] && lineItems[0].price_data.currency) || 'usd';
    /* commande gratuite (code à 100 %) : aucun paiement par carte, donc aucun frais */
    if (subtotal > 0) lineItems.push({
        price_data: {
            currency: deviseFrais,
            product_data: {
                name: 'Processing fee',
                description: deviseFrais === 'eur' ? 'Card processing fee (2.9% + €0.30)' : 'Card processing fee (2.9% + $0.30)'
            },
            unit_amount: processingFee
        },
        quantity: 1
    });

    /* Code d'ambassadeur (tapé ou venu d'un lien partagé) : le code promo Stripe actif est appliqué d'office, pass compris.
       Venu d'un lien et inconnu, ou Stripe indisponible : paiement sans remise. Tapé et inconnu : refus lisible. */
    const code = typeof payload.referralCode === 'string' ? payload.referralCode.trim().toUpperCase() : '';
    let remise = null;
    let promoStripeTrouve = null;
    const plusieursFois = payload.plusieursFois === true && subtotal > 0; /* rien à étaler sur une commande gratuite */
    if (promoAdmin && plusieursFois) {
        /* plusieurs fois : la remise entre dans le coupon unique de l'échéancier (plus bas) */
        sessionMetadata.promo_code = promoAdmin.code;
        sessionMetadata.promo_remise = String(promoAdmin.remise);
        delete sessionMetadata.referral_code;
    } else if (promoAdmin) {
        try {
            const coupon = await stripe.coupons.create({ amount_off: promoAdmin.remise, currency: deviseFrais, duration: 'once', max_redemptions: 1, name: promoAdmin.code });
            remise = [{ coupon: coupon.id }];
            sessionMetadata.promo_code = promoAdmin.code;
            sessionMetadata.promo_remise = String(promoAdmin.remise);
            delete sessionMetadata.referral_code;
        } catch (error) {
            console.error('Promo coupon creation failed:', error.message);
            if (saisi) return json(503, { error: 'We couldn’t apply this promo code. Please try again.', champ: 'promo' });
        }
    } else if (FORMAT_STRIPE.test(code)) {
        /* code d'ambassadeur : remise sur tout le panier, pass compris ; l'ambassadeur est crédité après paiement */
        try {
            const promo = await promoStripe(stripe, code);
            if (promo) { remise = [{ promotion_code: promo.id }]; promoStripeTrouve = promo; sessionMetadata.referral_code = code; }
            else if (saisi && !(await parrainConnu(supabase, code))) return json(400, { error: REFUS_CODE.inactif, champ: 'promo' });
            else if (saisi) sessionMetadata.referral_code = code;
        } catch (error) {
            console.error('Promotion code lookup failed:', error.message);
            if (saisi) return json(503, { error: 'We couldn’t check this promo code. Please try again.', champ: 'promo' });
        }
    } else if (saisi && code) {
        return json(400, { error: REFUS_CODE.inactif, champ: 'promo' });
    }

    /* Paiement en plusieurs fois : seul l'acompte est encaissé (coupon = tout le reste, remises comprises), la carte est
       gardée pour les échéances (fonction planifiée paiement-echeances) et l'échéancier est écrit dans le PaymentIntent. */
    let paiementIntent = null;
    if (plusieursFois) {
        const brut = lineItems.reduce((t, l) => t + l.price_data.unit_amount * l.quantity, 0);
        let reduction = promoAdmin ? promoAdmin.remise : 0;
        if (promoStripeTrouve) {
            try {
                const c = promoStripeTrouve.coupon && typeof promoStripeTrouve.coupon === 'object' ? promoStripeTrouve.coupon : await stripe.coupons.retrieve(promoStripeTrouve.coupon || promoStripeTrouve.promotion?.coupon);
                reduction = c.percent_off ? Math.round(brut * c.percent_off / 100) : Math.min(brut, c.amount_off || 0);
            } catch (error) {
                console.error('Promotion coupon lookup failed:', error.message);
                return json(503, { error: 'We couldn’t prepare your installments. Please try again.', champ: 'fois' });
            }
        }
        let plan = null;
        try {
            plan = paiementFois.planCommande({
                articles: validatedItems.map(({ ticketId, ticket, tier, quantity }) => ({ ticketId, quantite: quantity, montant: tier.amount, date: paiementFois.premierJour(ticket.date) })),
                total: brut - reduction, config: await paiementFois.lireConfig(supabase), aujourdhui: new Date().toISOString().slice(0, 10),
            });
        } catch (error) {
            console.error('Installments config read failed:', error.message);
            return json(503, { error: 'We couldn’t prepare your installments. Please try again.', champ: 'fois' });
        }
        if (!plan) return json(400, { error: 'Pay in installments isn’t available for this order. You can still pay in full.', champ: 'fois' });
        try {
            const coupon = await stripe.coupons.create({ amount_off: brut - plan.acompte, currency: deviseFrais, duration: 'once', max_redemptions: 1, name: `Pay in ${plan.fois}: later payments` });
            remise = [{ coupon: coupon.id }];
        } catch (error) {
            console.error('Installments coupon creation failed:', error.message);
            return json(503, { error: 'We couldn’t prepare your installments. Please try again.', champ: 'fois' });
        }
        sessionMetadata.fp_fois = String(plan.fois);
        paiementIntent = { setup_future_usage: 'off_session', metadata: { fp_etat: 'actif', fp_plan: paiementFois.versMeta(plan) } };
    }

    const expiration = (Math.floor(Date.now() / 1000) + 31 * 60) * 1000;
    try {
        const { session, formulaire } = await fenetre.creerSession(stripe, {
            mode: 'payment',
            ui_mode: 'embedded',
            line_items: lineItems,
            // Codes saisis dans le panier (bouton Apply) seulement : pas de second champ chez Stripe.
            ...(remise ? { discounts: remise } : {}),
            ...(paiementIntent ? { customer_creation: 'always', payment_intent_data: paiementIntent } : {}),
            billing_address_collection: 'auto',
            // Pas de consent_collection.promotions : Stripe le réserve aux comptes des États-Unis et refuse sinon la session.
            return_url: `${baseUrl}/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
            // Expire avec la réservation des places (31 min : Stripe exige au moins 30) : jamais de paiement après leur libération.
            expires_at: Math.floor(expiration / 1000),
            metadata: sessionMetadata
        }, { theme: payload.theme, reglage: await reglageFenetre });

        const reservationExpiresAt = new Date(expiration).toISOString();
        const reservationPayloads = validatedItems.map(({ ticketId, ticket, tier, quantity }) => ({
            stripe_session_id: session.id,
            ticket_id: ticketId,
            event_name: ticket.name,
            tier_id: tier.id,
            tier_name: tier.name,
            tier_amount: tier.amount,
            quantity,
            status: 'pending',
            expires_at: reservationExpiresAt,
            updated_at: new Date().toISOString()
        }));

        const { error: reservationError } = await supabase
            .from('event_ticket_reservations')
            .insert(reservationPayloads);

        /* Une session sans places réservées ne doit jamais rester payable. */
        const fermerSession = async () => {
            try { await stripe.checkout.sessions.expire(session.id); }
            catch (e) { console.error('Stripe session expire error:', session.id, e && e.message); }
        };
        const rendrePlaces = id => rendreLesPlaces(supabase, id);

        if (reservationError) {
            console.error('Ticket reservation error:', reservationError);
            await fermerSession();
            return json(500, { error: 'Unable to reserve ticket tier.' });
        }

        /* Deux acheteurs en même temps : places recomptées après l'écriture. Trop de places prises → on rend les nôtres. */
        let survente = null;
        for (const { ticketId, ticket, tier } of validatedItems) {
            const apres = await getAvailabilityForTicket(supabase, ticketId);
            const palier = apres && apres.tiers.find(t => t.id === tier.id);
            if (palier && Number.isInteger(palier.capacity) && palier.sold + palier.reserved > palier.capacity) { survente = ticket.name; break; }
        }
        if (survente) {
            await rendrePlaces(session.id);
            await fermerSession();
            return json(409, { error: `The last tickets for ${survente} were just taken. Please try again.` });
        }

        /* Code à nombre d'usages limité : une place est gardée pour ce paiement. */
        if (promoAdmin && promoAdmin.max && sessionMetadata.promo_code) {
            const fermerAncienne = async id => {
                try { await stripe.checkout.sessions.expire(id); }
                catch (e) {
                    const s = await stripe.checkout.sessions.retrieve(id);
                    if (!s || s.status !== 'expired') return false; /* déjà payée : le code est pris */
                }
                await rendrePlaces(id);
                return true;
            };
            let garde = null;
            try { garde = await codesPromo.retenir(supabase, { code: promoAdmin.code, max: promoAdmin.max, session: session.id, expire: expiration, precedente: typeof payload.precedente === 'string' ? payload.precedente : '' }, fermerAncienne); }
            catch (e) { console.error('Promo code hold failed:', e && e.message); }
            if (!garde) {
                await rendrePlaces(session.id);
                await fermerSession();
                /* code d'un lien, pas tapé : il ne bloque jamais, le paiement s'ouvre au plein tarif */
                if (!saisi) return await exports.handler({ ...event, body: JSON.stringify({ ...payload, referralCode: '' }) });
                return garde === false
                    ? json(409, { error: REFUS_CODE.epuise, champ: 'promo' })
                    : json(503, { error: 'We couldn’t apply this promo code. Please try again.', champ: 'promo' });
            }
        }

        return json(200, {
            clientSecret: session.client_secret,
            publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
            formulaire
        });
    } catch (error) {
        console.error('Stripe checkout error:', error);

        if (error.type === 'StripeAuthenticationError') {
            return json(500, { error: 'Stripe rejected the API key. Add a valid Stripe secret key to your environment, then restart the server.' });
        }

        return json(500, { error: 'Unable to start checkout.' });
    }
}

/** Places d'une session abandonnée : remises en vente tout de suite. */
async function rendreLesPlaces(supabase, id) {
    const { error } = await supabase
        .from('event_ticket_reservations')
        .update({ expires_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('stripe_session_id', id)
        .eq('status', 'pending');
    if (error) console.error('Ticket reservation release error:', error);
}

/** Ferme le paiement encore ouvert que ce client vient de quitter, sinon il se prend ses propres places (release suivante,
 *  plus chère, ou « sold out » pendant 31 minutes). Payé, part de groupe ou séjour : jamais touché. Ne lève jamais. */
async function fermerPrecedent(supabase, stripe, id) {
    if (typeof id !== 'string' || !/^cs_[A-Za-z0-9_]{1,200}$/.test(id)) return;
    try {
        const s = await stripe.checkout.sessions.retrieve(id), m = (s && s.metadata) || {};
        if (!s || s.status !== 'open' || m.booking_type || m.groupe_resa) return;
        await stripe.checkout.sessions.expire(id); /* refusé si le client vient de payer : rien n'est rendu */
        await rendreLesPlaces(supabase, id);
    } catch (e) { console.error('Previous checkout not closed:', id, e && e.message); }
}

/* une panne ici empêche de payer : le propriétaire est prévenu (surveillance) */
/* Chaque paiement ouvert garde des places 30 minutes : un même visiteur ne peut pas en ouvrir sans fin (large : réseaux mobiles partagés). */
const OUVERTURES_MAX = 60;
const codesFaux = limiteEchecs('code-caisse', 15);
async function freiner(event) {
    if (event.httpMethod === 'POST' && tropDEnvois(event, 'caisse', OUVERTURES_MAX)) return REPONSE_429;
    const r = await repondre(event);
    if (r && r.statusCode === 400 && /"champ":"promo"/.test(r.body || '')) codesFaux.echec(event);
    return r;
}

exports.handler = require('./lib/incidents').suivre('caisse', freiner);

exports.metaPacks = metaPacks;
