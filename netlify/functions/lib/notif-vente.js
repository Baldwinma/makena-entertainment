// « Nouvelle vente » dite à l'équipe : e-mail (prevenirVente) et notification push (pousserVente). Billets, séjour ou solde. Adresses : Admin › Réglages › Règles › Qui reçoit quoi.
// Ne lève jamais : une panne ici ne touche ni les billets ni le paiement. Jamais l'e-mail du client.
const mails = require('./emails-site');
const gab = require('./gabarit-mail');
const { getBaseUrl } = require('./url-site');
const push = require('./push');
const dire = require('./push-messages');

const FRAIS = /^processing\s+fee$/i;
const montantDit = s => (s.amount_total ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: String(s.currency || 'eur').toUpperCase() }).format(s.amount_total / 100) : 'offert');

function rediger(session, lignes) {
    const x = mails.echapper, meta = session.metadata || {}, montant = montantDit(session);
    const solde = meta.booking_type === 'trip_balance', sejour = solde || meta.booking_type === 'trip';
    const titre = solde ? 'Solde de séjour payé' : sejour ? 'Nouveau séjour réservé' : 'Nouvelle vente';
    const achats = (lignes || []).filter(l => !FRAIS.test(String(l.description || '').trim()))
        .map(l => [x([l.description || 'Billet', l.price?.product?.metadata?.tier_name].filter(Boolean).join(', ')), `× ${Number(l.quantity) || 1}`]);
    const mode = meta.fp_fois ? 'Premier paiement, le reste suivra' : meta.booking_type === 'trip' && meta.payment_type === 'deposit' ? 'Acompte' : '';
    const infos = [['Client', x(gab.nomConnu(session.customer_details?.name))], ['Réservation', x(meta.booking_ref || '')], ['Paiement', mode]].filter(([, v]) => v);
    return {
        subject: `${titre} : ${montant}`,
        html: gab.page({ titre, rangees: [gab.tableau('Détail', [...achats, ...infos, ['Total', x(montant), true]]), gab.rangee(gab.bouton(getBaseUrl(null) + '/admin#/ventes', 'Voir les ventes'))],
            pied: 'Vous recevez cet e-mail car votre adresse est cochée « Ventes ». Réglage : Admin, Réglages, Règles, Qui reçoit quoi.' })
    };
}

async function prevenirVente(session, lignes, { charger = () => mails.chargerEmails(), envoyer = m => require('./echeances').envoyerResend(m) } = {}) {
    try {
        await charger();
        const to = mails.destinataires('ventes');
        if (!to.length) return false;
        await envoyer({ to, ...rediger(session, lignes), cle: 'vente-' + session.id });
        return true;
    } catch (e) {
        console.error('sale notification not sent:', session && session.id, e && e.message);
        return false;
    }
}

/** Push de la même vente : à appeler après les e-mails au client, jamais avant. Ne lève jamais. */
const pousserVente = async (session, lignes, { pousser = push.prevenir } = {}) => {
    try { return await pousser('vente', dire.vente(session, lignes), { id: session.id, max: push.MAX_COURT_MS }); } catch (e) { console.error('sale push not sent:', e && e.message); return 0; }
};

module.exports = { prevenirVente, pousserVente };
