// Séjours réservables en ligne. Les valeurs ci-dessous sont celles par défaut ; l'écran « Séjours » de l'admin
// les remplace (app_settings « site:sejours ») sans toucher au code. Une seule source pour la page de réservation,
// le paiement (trip-booking-checkout), la demande de solde et les e-mails.
// Format de l'admin : montants en dollars ; format d'exécution (TRIP_CONFIGS) : centimes USD.
const { lireReglage, oublierReglages } = require('./reglages-site');
const { processingFee } = require('./currency');

const CLE = 'site:sejours';

const DEFAUTS_SEJOURS = [
    {
        code: 'PC2026', nom: 'Punta Cana 2026', produit: 'Punta Cana 2026',
        destination: 'Punta Cana, Dominican Republic', hebergement: 'Adults-Only 5-Star All-Inclusive', dates: 'Nov 11–15, 2026 · 5 Days', fin: '2026-11-15',
        acompte: 250, page_retour: 'trips.html', colocation: true, nombre_choisi: false, personnes_max: 4,
        chambres: [
            { id: 'triple', libelle: 'Triple Share Room (3 guests)', libelle_email: '', libelle_colocation: 'Triple Share Room (Roommate Matching)', personnes: 3, prix: 650 },
            { id: 'double', libelle: 'Double Share Room (2 guests)', libelle_email: '', libelle_colocation: 'Double Share Room (Roommate Matching)', personnes: 2, prix: 799 },
            { id: 'single', libelle: 'Single Private Room', libelle_email: '', libelle_colocation: '', personnes: 1, prix: 1399 }
        ],
        solde_produit: 'Punta Cana 2026 — {room} (Balance)', solde_page: 'trips.html',
        whatsapp: 'https://chat.whatsapp.com/JNc6URa4lsh5qwROm2Inxn?mode=gi_t',
        whatsapp_confirmation: 'Join the official Makena Punta Cana group chat. All trip updates, logistics, balance payment info, and coordination happen here.',
        whatsapp_colocation: 'Join the official group chat now. This is where your roommate intro will happen, plus all trip updates, logistics, and balance payment info.',
        whatsapp_solde: 'All trip updates, itinerary details, and logistics will be shared in the WhatsApp group. Make sure you\'re in there.',
        fin_texte: 'See you in Punta Cana.', fin_emoji: '🌴'
    },
    {
        code: 'AS2027', nom: 'Stay & Slay 2027 · Afriskii x Makena', produit: 'Makena Snow Escape 2027',
        destination: 'Tannersville, PA', hebergement: 'Private Airbnb', dates: 'Feb 4–8, 2027 · 5 Days', fin: '2027-02-08',
        acompte: 200, page_retour: 'afriskii-snow-escape.html', colocation: true, nombre_choisi: true, personnes_max: 4,
        chambres: [
            { id: 'shared', libelle: 'Stay Slay — Shared King Room', libelle_email: 'Stay & Slay — Shared King Room', libelle_colocation: '', personnes: null, prix: 850 },
            { id: 'private', libelle: 'Makena Snow Escape — Private Room', libelle_email: 'Stay & Slay Solo — Private Room', libelle_colocation: '', personnes: 1, prix: 1200 }
        ],
        solde_produit: 'Makena Snow Escape 2027 — {room} (Balance)', solde_page: 'afriskii-snow-escape.html',
        whatsapp: '',
        whatsapp_confirmation: 'All Stay & Slay trip updates, logistics, and balance payment details will be sent directly to this email. We\'ll share the group chat link soon.',
        whatsapp_colocation: 'All Stay & Slay trip updates, logistics, and balance payment details will be sent directly to this email. We\'ll share the group chat link soon.',
        whatsapp_solde: 'All trip updates, itinerary details, and logistics will be sent directly to this email. We\'ll be in touch with everything you need.',
        fin_texte: 'See you at Camelback.', fin_emoji: '❄️'
    }
];

const CODE = /^[A-Z0-9]{2,12}$/;
const ID_CHAMBRE = /^[a-z0-9_]{1,30}$/;
const PAGE = /^[a-z0-9][a-z0-9/._-]{0,119}$/;
const txt = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const cents = v => (v === null || v === undefined || v === '' ? NaN : Math.round(Number(v) * 100));
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const page = v => { const p = txt(v, 120).replace(/^\/+/, ''); return PAGE.test(p) ? p : ''; };

/** Séjour au format de l'admin → { config, email }, ou null s'il est invalide. */
/** Billet du catalogue vendu en option avec un séjour, dans le même paiement (jamais lu dans le navigateur). */
const OPTIONS_BILLET = { AS2027: 'afriskii_ski_pass' };

function convertir(s) {
    if (!s || typeof s !== 'object' || !CODE.test(s.code) || !txt(s.nom) || !Array.isArray(s.chambres) || !s.chambres.length) return null;
    const acompte = cents(s.acompte);
    if (!Number.isFinite(acompte) || acompte < 0) return null;
    const rooms = {}, roomLabels = {};
    for (const c of s.chambres) {
        const prix = cents(c && c.prix);
        const personnes = c && c.personnes != null && c.personnes !== '' ? Number(c.personnes) : null;
        if (!c || !ID_CHAMBRE.test(c.id) || rooms[c.id] || !txt(c.libelle) || !Number.isFinite(prix) || prix <= 0 || prix < acompte) return null;
        if (personnes !== null && !(Number.isInteger(personnes) && personnes >= 1 && personnes <= 10)) return null;
        rooms[c.id] = { label: txt(c.libelle), guestCount: personnes, pricePerPerson: prix };
        const email = txt(c.libelle_email) || txt(c.libelle), coloc = txt(c.libelle_colocation);
        roomLabels[c.id] = isRoommate => (isRoommate && coloc ? coloc : email);
    }
    const retour = page(s.page_retour) || 'trips.html';
    const max = Number.isInteger(s.personnes_max) && s.personnes_max >= 1 && s.personnes_max <= 10 ? s.personnes_max : 4;
    return {
        config: {
            nom: txt(s.nom), refPrefix: s.code, depositPerPerson: acompte, returnPage: retour, productName: txt(s.produit) || txt(s.nom),
            balanceProductName: txt(s.solde_produit) || `${txt(s.produit) || txt(s.nom)} — {room} (Balance)`, balancePage: page(s.solde_page) || retour,
            endsOn: typeof s.fin === 'string' && JOUR.test(s.fin) ? s.fin : null,
            balanceDue: typeof s.solde_limite === 'string' && JOUR.test(s.solde_limite) ? s.solde_limite : null, /* rappels du solde (envois-auto) */
            masque: s.masque === true, /* masqué dans l'admin : plus réservable, mais solde et e-mails des réservations faites marchent */
            roommate: s.colocation === true, guestChoice: s.nombre_choisi === true, maxGuests: max, rooms,
            addOnTicket: OPTIONS_BILLET[s.code] || null
        },
        email: {
            tripName: txt(s.nom), destination: txt(s.destination), resort: txt(s.hebergement), dates: txt(s.dates),
            closingEmoji: txt(s.fin_emoji, 8), closingText: txt(s.fin_texte), whatsappLink: txt(s.whatsapp, 500) || null,
            whatsappConfirmText: txt(s.whatsapp_confirmation, 1000), whatsappRoommateText: txt(s.whatsapp_colocation, 1000), whatsappBalanceText: txt(s.whatsapp_solde, 1000),
            returnPage: retour, roomLabels, depositPerPerson: acompte / 100, depositFee: processingFee(acompte, 'USD') / 100,
            annonce: s.annonce && typeof s.annonce === 'object' ? s.annonce : null
        }
    };
}

const TRIP_CONFIGS = {};
const EMAILS = {};

/** Remplace les séjours : valeurs du code, puis celles de l'admin (même code = remplacé ; entrée invalide ignorée). */
function appliquerSejours(reglage) {
    const liste = [...DEFAUTS_SEJOURS, ...(reglage && Array.isArray(reglage.sejours) ? reglage.sejours : [])];
    for (const k of Object.keys(TRIP_CONFIGS)) delete TRIP_CONFIGS[k];
    for (const k of Object.keys(EMAILS)) delete EMAILS[k];
    for (const s of liste) {
        const r = convertir(s);
        if (!r) continue;
        TRIP_CONFIGS[s.code] = r.config;
        EMAILS[s.code] = r.email;
    }
}
appliquerSejours(null);

/** Charge site:sejours (cache 60 s). En cas d'échec, les derniers séjours connus restent. */
let sejoursLus = false;
/** Lit site:sejours ; vrai si les séjours de l'admin sont connus (lus maintenant ou déjà lus par cette instance). */
async function chargerSejours(opts) {
    const r = await lireReglage(CLE, opts);
    if (r.neuve) appliquerSejours(r.valeur);
    if (r.ok) sejoursLus = true;
    return sejoursLus;
}

/** Vrai si le séjour est fini (dernier jour passé partout dans le monde) : il n'est plus réservable. Sans date de fin : jamais. */
function sejourTermine(config, maintenant = Date.now()) {
    if (!config || !config.endsOn) return false;
    return new Date(maintenant - 12 * 60 * 60 * 1000).toISOString().slice(0, 10) > config.endsOn;
}

/** Instant où le séjour cesse d'être réservable (voir sejourTermine) ; Infinity sans date de fin. Borne le cache des pages. */
const finDesReservations = config => (config && config.endsOn ? Date.parse(config.endsOn + 'T12:00:00Z') + 24 * 60 * 60 * 1000 : Infinity);

/** Instant où une date de solde (« Jan 1, 2027 » ou 2027-01-01) est passée partout, même convention que sejourTermine ; null si illisible ou sans année. */
function finSolde(texte) {
    const s = String(texte || '').trim().replace(/(\d)(st|nd|rd|th)\b/i, '$1');
    if (!/\b\d{4}\b/.test(s) || !/(^|\D)\d{1,2}(\D|$)/.test(s)) return null; /* « December 15 », « December 2026 » : rien ne se devine */
    const t = Date.parse(`${s} 12:00 UTC`);
    return Number.isFinite(t) ? t + 24 * 60 * 60 * 1000 : null;
}
/** Vrai si le solde ne peut plus se payer à temps (date de la page ou de l'écran Séjours) : seul le paiement entier reste proposé. */
const soldePasse = (texte, config, maintenant = Date.now()) => [finSolde(texte), finSolde(config && config.balanceDue)].some(t => t !== null && t <= maintenant);

/** Vrai si le paiement accepterait une réservation : séjour connu, ni masqué dans l'admin, ni fini. */
const reservable = (config, maintenant = Date.now()) => !!config && !config.masque && !sejourTermine(config, maintenant);

/** Nom affiché de chaque séjour (Réglages › Séjours), par code. */
const nomsSejours = () => Object.fromEntries(Object.entries(TRIP_CONFIGS).map(([code, c]) => [code, c.nom]));

function configEmail(code) { return EMAILS[code] || null; }
function oublierSejours() { oublierReglages(CLE); appliquerSejours(null); sejoursLus = false; }

module.exports = { TRIP_CONFIGS, DEFAUTS_SEJOURS, CLE, appliquerSejours, chargerSejours, configEmail, convertir, finDesReservations, finSolde, soldePasse, nomsSejours, oublierSejours, reservable, sejourTermine };
