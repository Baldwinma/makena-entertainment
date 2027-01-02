// Argent d'une réservation de séjour, en centimes : une seule règle pour tous les tableaux (Ventes, Afriskii).
// payé en une fois : tout est payé (balance_paid_total ne contient que le prix moins l'acompte).

/** rendu : somme remboursée (lib/rendus-sejour). → { total, paye, reste, rendue, payee } */
function recuSejour(b, rendu = 0) {
    const total = (Number(b.price_per_person) || 0) * (Number(b.guest_count) || 0);
    const rendue = b.payment_status === 'refunded', payee = b.payment_status === 'paid' || rendue;
    const solde = Number(b.balance_paid_total) || (b.balance_payment_status === 'paid' ? Number(b.balance_total) || 0 : 0);
    const verse = !payee ? solde : b.payment_type === 'full' ? Math.max(total, solde) : (Number(b.deposit_total) || 0) + solde;
    return { total, paye: Math.max(0, verse - rendu), reste: rendue ? 0 : Math.max(0, total - verse), rendue, payee };
}

module.exports = { recuSejour };
