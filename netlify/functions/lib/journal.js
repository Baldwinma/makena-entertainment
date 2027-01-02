// Trace des remboursements faits depuis l'admin : qui, quand, combien. Une ligne app_settings par remboursement
// (« site:journal:remb:<paiement>:<remboursement> »), jamais modifiée ensuite. Aucun nom ni e-mail d'acheteur.
const { toutesLignes } = require('./lignes');

const PREFIXE = 'site:journal:remb:';

/** Garde la trace d'un remboursement et la rend ; lève une erreur si la base échoue. */
async function noterRemboursement(supabase, { paymentIntentId, refundId, par, montant, soiree = null }) {
    if (!supabase) throw new Error('base non configurée');
    const le = new Date().toISOString();
    const { error } = await supabase.from('app_settings').upsert({
        key: `${PREFIXE}${paymentIntentId}:${refundId}`,
        value: JSON.stringify({ par, montant, soiree, le }),
        updated_at: le,
        updated_by: par
    }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    return { par, montant, soiree, le };
}

/** Traces par paiement : Map(paymentIntentId → [{ par, montant, soiree, le }]), la plus ancienne en premier. */
async function lireRemboursements(supabase) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${PREFIXE}%`).order('key', { ascending: true }));
    const parPaiement = new Map();
    for (const l of lignes) {
        let v; try { v = JSON.parse(l.value); } catch { continue; }
        const pi = l.key.slice(PREFIXE.length).split(':')[0];
        parPaiement.set(pi, [...(parPaiement.get(pi) || []), v].sort((a, b) => String(a.le).localeCompare(String(b.le))));
    }
    return parPaiement;
}

module.exports = { PREFIXE, noterRemboursement, lireRemboursements };
