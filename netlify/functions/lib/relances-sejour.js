// Qui relancer parmi les réservations de séjour commencées et jamais payées : même règle pour l'envoi automatique et le bouton de l'Admin.
const { toutesLignes } = require('./lignes');
const { adresseValide } = require('./envoi-lots');
const { cle, normaliser } = require('./desinscription');
const { TRIP_CONFIGS, sejourTermine } = require('./trips');

const cleResa = b => normaliser(b.primary_email) + '|' + b.trip_id;

/** Personnes (adresse + séjour) qui ont déjà payé, même par une autre réservation. */
const lirePayees = async supabase => new Set((await toutesLignes(() => supabase.from('trip_bookings').select('id, primary_email, trip_id').eq('payment_status', 'paid').order('id'))).map(cleResa));

/** enAttente : réservations « pending ». → la dernière de chaque personne : pas payée, jamais relancée, assez vieille, séjour encore ouvert, pas désinscrite. */
function aRelancer(enAttente, { payees, desinscrits, ageMin, maintenant }) {
    const parDate = [...enAttente].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    const derniere = new Map(parDate.map(b => [cleResa(b), b])), dejaRelance = new Set(enAttente.filter(b => b.reminder_sent_at).map(cleResa));
    return [...derniere].filter(([k, b]) => {
        const c = TRIP_CONFIGS[b.trip_id];
        return !dejaRelance.has(k) && !payees.has(k) && maintenant - Date.parse(b.created_at) >= ageMin && c && !c.masque && !sejourTermine(c, maintenant)
            && adresseValide(normaliser(b.primary_email)) && !desinscrits.has(cle(b.primary_email));
    }).map(([, b]) => b);
}

module.exports = { lirePayees, aRelancer };
