// Remboursements des séjours (faits dans Stripe) : une ligne app_settings par réservation « site:sejour-rendu:<id> » = { paiement: centimes rendus },
// en dollars du séjour. Le montant de Stripe est un cumul : le même événement reçu deux fois ne compte qu'une fois.
// Premier paiement (acompte ou totalité) rendu en entier : la réservation passe « refunded » (plus de solde, plus de rappel).
// Solde ou geste commercial rendu : la réservation reste active et la somme rendue n'est jamais redemandée.
const { toutesLignes } = require('./lignes');

const PREFIXE = 'site:sejour-rendu:';
const objet = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const lever = (quoi, error) => { if (error) throw new Error(`${quoi}: ${error.message}`); };

/** Réservation payée par ce paiement : { resa, principal } ou null. */
async function trouver(supabase, pi) {
    const champs = 'id, booking_ref, payment_type, payment_status, price_per_person, guest_count, deposit_total, stripe_payment_intent_id, balance_stripe_payment_intent_id, balance_stripe_session_id, balance_payment_status';
    const un = await supabase.from('trip_bookings').select(champs).eq('stripe_payment_intent_id', pi).limit(1);
    lever('trip_bookings', un.error);
    if (un.data?.length) return { resa: un.data[0], principal: true };
    const deux = await supabase.from('trip_bookings').select(champs).like('balance_stripe_payment_intent_id', `%${pi}%`);
    lever('trip_bookings', deux.error);
    const resa = (deux.data || []).find(b => String(b.balance_stripe_payment_intent_id).split(',').includes(pi));
    return resa ? { resa, principal: false } : null;
}

/** Somme rendue, en centimes de dollar du séjour : le premier paiement peut être en autre devise et contient les frais. */
function enDollars(charge, resa, principal) {
    if (!principal) return charge.amount_refunded;
    const valeur = resa.payment_type === 'full' ? (resa.price_per_person || 0) * (resa.guest_count || 0) : resa.deposit_total || 0;
    if (charge.refunded) return valeur;
    if (String(charge.currency).toLowerCase() === 'usd') return Math.min(valeur, charge.amount_refunded);
    return charge.amount > 0 ? Math.round(valeur * charge.amount_refunded / charge.amount) : 0;
}

/** Note un remboursement Stripe. Rend true si c'était un séjour ; lève si la base échoue (Stripe réessaie). */
async function noter(supabase, charge, pi, stripe = null) {
    const trouve = await trouver(supabase, pi);
    if (!trouve) return false;
    const { resa, principal } = trouve, key = PREFIXE + resa.id;
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    lever('app_settings', error);
    const avant = objet(data?.value), rendu = enDollars(charge, resa, principal);
    if (rendu > (Number(avant[pi]) || 0)) lever('app_settings', (await supabase.from('app_settings').upsert({ key, value: JSON.stringify({ ...avant, [pi]: rendu }) }, { onConflict: 'key' })).error);
    if (principal && charge.refunded && resa.payment_status !== 'refunded') {
        lever('trip_bookings', (await supabase.from('trip_bookings').update({ payment_status: 'refunded', updated_at: new Date().toISOString() }).eq('id', resa.id)).error);
        /* page du solde restée ouverte chez Stripe : fermée, le client ne paie pas un séjour rendu */
        if (stripe && resa.balance_stripe_session_id && resa.balance_payment_status !== 'paid') {
            try { await stripe.checkout.sessions.expire(resa.balance_stripe_session_id); } catch (e) { console.error('rendus-sejour: balance page not closed for', resa.booking_ref, e && e.message); }
        }
    }
    return true;
}

/** Map réservation → total rendu (centimes de dollar). */
async function lire(supabase) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
    return new Map(lignes.map(l => [l.key.slice(PREFIXE.length), Object.values(objet(l.value)).reduce((t, n) => t + (Number(n) || 0), 0)]));
}

module.exports = { PREFIXE, noter, lire };
