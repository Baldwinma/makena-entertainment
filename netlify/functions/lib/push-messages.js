// Textes des notifications push de l'Admin, en français et en anglais. Courts, sans donnée de client,
// et jamais un mot tapé par un visiteur : il s'afficherait sur l'écran verrouillé.
const FRAIS = /^processing\s+fee$/i;
const LOCALE = { fr: 'fr-FR', en: 'en-US' };
const argent = (cents, devise, l) => new Intl.NumberFormat(LOCALE[l], { style: 'currency', currency: String(devise || 'usd').toUpperCase() }).format((cents || 0) / 100);
const propre = (s, n = 120) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
/** { fr: [titre, texte], en: [titre, texte] } → message. */
const message = (url, tag, fr, en) => ({ url: '/admin/#/' + url, tag, fr: { titre: fr[0], texte: propre(fr[1]) }, en: { titre: en[0], texte: propre(en[1]) } });

function vente(s, lignes) {
    const meta = s.metadata || {}, type = meta.booking_type;
    const achats = (lignes || []).filter(l => !FRAIS.test(String(l.description || '').trim())).map(l => `${propre(l.description || 'Ticket', 60)} × ${Number(l.quantity) || 1}`).join(', ');
    const m = l => (s.amount_total ? argent(s.amount_total, s.currency, l) : l === 'fr' ? 'offert' : 'free');
    const t = type === 'trip_balance' ? ['Solde de séjour payé', 'Trip balance paid'] : type === 'trip' ? ['Nouveau séjour', 'New trip booking'] : ['Nouvelle vente', 'New sale'];
    const plus = meta.fp_fois ? [' · premier paiement', ' · first payment'] : ['', ''];
    return message('ventes', 'vente-' + s.id, [`${t[0]} : ${m('fr')}`, achats + plus[0]], [`${t[1]}: ${m('en')}`, achats + plus[1]]);
}
/** cas d'un remboursement total : « billets » (annulés), « echeance » (un paiement suivant d'un plan) ou « autre » (séjour). */
const RENDU = {
    partie: ['Une partie du paiement.', 'Part of the payment.'],
    billets: ['Total. Les billets ne sont plus valables.', 'Full. The tickets are no longer valid.'],
    echeance: ['Un paiement d’une commande en plusieurs fois. Les billets ne changent pas.', 'One payment of an installment order. The tickets don’t change.'],
    autre: ['Paiement rendu en entier.', 'Payment returned in full.'],
};
const remboursement = (ch, cas = 'billets') => {
    const [fr, en] = RENDU[ch.refunded ? cas : 'partie'];
    return message('ventes', 'remb-' + ch.id, [`Remboursement : ${argent(ch.amount_refunded, ch.currency, 'fr')}`, fr], [`Refund: ${argent(ch.amount_refunded, ch.currency, 'en')}`, en]);
};
const LITIGE = {
    ouvert: ['Paiement contesté', 'Payment disputed', 'Le client conteste auprès de sa banque. Répondez dans Stripe avant la date limite.', 'The customer disputes it with their bank. Answer in Stripe before the deadline.'],
    perdu: ['Litige perdu', 'Dispute lost', 'L’argent est repris par la banque. Les billets ne sont plus valables.', 'The bank took the money back. The tickets are no longer valid.'],
    sejour: ['Litige perdu', 'Dispute lost', 'L’argent du séjour est repris par la banque. Vérifiez la réservation dans Voyages.', 'The bank took the trip money back. Check the booking in Trips.'],
    clos: ['Litige terminé', 'Dispute closed', 'Les billets restent valables.', 'The tickets stay valid.'],
};
const litige = (d, cas) => { const l = LITIGE[cas]; return message('ventes', 'litige-' + d.id, [`${l[0]} : ${argent(d.amount, d.currency, 'fr')}`, l[2]], [`${l[1]}: ${argent(d.amount, d.currency, 'en')}`, l[3]]); };
const presque = (nom, release, reste) => message('billets', 'stock-' + nom, [`${release} bientôt épuisée`, `${nom} : ${reste} ${reste > 1 ? 'places restantes' : 'place restante'}`], [`${release} almost sold out`, `${nom}: ${reste} ${reste > 1 ? 'spots' : 'spot'} left`]);
const epuise = (nom, release, suivante) => message('billets', 'stock-' + nom, [suivante ? `${release} épuisée` : `${nom} : complet`, suivante ? `${nom} : ${suivante} est en vente` : 'Plus aucune place en vente.'],
    [suivante ? `${release} sold out` : `${nom}: sold out`, suivante ? `${nom}: ${suivante} is on sale` : 'No spots left on sale.']);

const ville = s => String(s).split(/[-_]/).filter(Boolean).map(m => m[0].toUpperCase() + m.slice(1)).join(' ');
/** genre : 'notif' | 'attente' | 'membres' | 'sejour' ; quoi : villes (slugs), nom de la soirée ou du séjour. */
function inscrit(genre, quoi) {
    const q = [].concat(quoi || []).map(x => (genre === 'attente' ? x : ville(x))).join(', ');
    const t = { notif: ['Nouvel inscrit', 'New sign-up'], attente: ['Liste d’attente', 'Waiting list'], membres: ['Nouveau membre', 'New member'], sejour: ['Séjour : une personne intéressée', 'Trip: someone is interested'] }[genre];
    const d = genre === 'membres' ? ['Page Sign up', 'Sign up page'] : genre === 'notif' ? [`Get notified : ${q}`, `Get notified: ${q}`] : [q, q];
    /* une seule notification par sorte d'inscription : la dernière remplace la précédente */
    return message('ventes', 'inscrit-' + genre, [t[0], d[0]], [t[1], d[1]]);
}
const SUJETS = { tickets: ['Billets', 'Tickets'], trips: ['Séjours', 'Group trips'], refunds: ['Remboursement', 'Refunds'], partnership: ['Partenariat ou presse', 'Partnership or press'], other: ['Autre sujet', 'Other'] };
const contact = sujet => { const s = SUJETS[sujet] || SUJETS.other; return message('ventes', 'message', ['Nouveau message', `${s[0]}. À lire dans votre boîte mail.`], ['New message', `${s[1]}. Read it in your inbox.`]); };
const ambassadeur = () => message('ambassadeurs', 'ambassadeur', ['Candidature ambassadeur', 'À accepter ou refuser.'], ['Ambassador application', 'Accept or decline.']);
const carte = (nom, cents, devise, fin) => (fin
    ? message('ventes', 'carte', ['Paiement en plusieurs fois arrêté', `${nom} : carte refusée trop de fois, billets annulés.`], ['Payment plan stopped', `${nom}: card declined too many times, tickets cancelled.`])
    : message('ventes', 'carte', [`Carte refusée : ${argent(cents, devise, 'fr')}`, `${nom} : nouvel essai automatique.`], [`Card declined: ${argent(cents, devise, 'en')}`, `${nom}: it retries on its own.`]));
const groupe = (nom, n) => message('ventes', 'groupe', [`Nouveau groupe : ${n} personnes`, nom], [`New group: ${n} people`, nom]);
const groupeFini = (nom, payes, n) => message('ventes', 'groupe', [`Groupe terminé : ${payes} sur ${n} ont payé`, nom], [`Group closed: ${payes} of ${n} paid`, nom]);
const avis = (nom, note, attend) => message('avis', 'avis', [`Nouvel avis : ${note} sur 5`, attend ? `${nom}. Il attend votre accord.` : nom], [`New review: ${note} out of 5`, attend ? `${nom}. Waiting for your approval.` : nom]);
const PROBLEMES = {
    page: ['Une page du site ne s’ouvre plus', 'A page of the site does not open'], paiement: ['Un client a payé, sa commande manque', 'A customer paid, the order is missing'], billet: ['Un billet n’est pas parti par e-mail', 'A ticket email was not sent'],
    caisse: ['Des clients n’arrivent pas à payer', 'Customers cannot pay'], stripe: ['Stripe ne répond pas au site', 'Stripe does not answer the site'], annonce: ['Une annonce programmée n’est pas partie', 'A scheduled announcement was not sent'],
    sejour: ['Une confirmation de séjour n’est pas partie', 'A trip confirmation was not sent']
};
const probleme = type => { const t = PROBLEMES[type] || ['Le site a un problème', 'The site has a problem']; return message('reglages', 'probleme-' + type, [t[0], 'Ouvrez Réglages, Règles pour voir quoi faire.'], [t[1], 'Open Settings, Rules to see what to do.']); };
const essai = () => message('reglages', 'essai', ['Essai réussi', 'Ce téléphone recevra vos notifications Makena.'], ['Test worked', 'This phone will receive your Makena notifications.']);

module.exports = { vente, remboursement, litige, presque, epuise, inscrit, contact, ambassadeur, carte, groupe, groupeFini, avis, probleme, essai };
