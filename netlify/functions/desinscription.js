// Désinscription des e-mails marketing en un clic (RFC 8058).
// GET : page de confirmation, aucune écriture (les antivirus et Gmail pré-ouvrent les liens).
// POST : désinscrit (formulaire de la page ou One-Click `List-Unsubscribe=One-Click`).
const D = require('./lib/desinscription');
const { echapper } = require('./lib/emails-site');

const SECRET_MIN = 24;
const ENTETES = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff'
};
const CSS = 'body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#111;color:#f5f5f5}'
    + 'main{max-width:420px;margin:12vh auto 0}h1{font-size:1.3rem;margin:0 0 12px}'
    + 'button{font:inherit;font-weight:600;padding:12px 20px;border:0;border-radius:8px;background:#fff;color:#111;cursor:pointer}';

const page = (statusCode, titre, corps) => ({
    statusCode,
    headers: ENTETES,
    body: '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + `<meta name="robots" content="noindex"><title>${echapper(titre)}</title><style>${CSS}</style></head>`
        + `<body><main><h1>${echapper(titre)}</h1>${corps}</main></body></html>`
});

/** a***@b.co : premier caractère du local, ***, puis le domaine. */
function masquer(email) {
    const [local, domaine] = String(email).split('@');
    return `${local.slice(0, 1)}***@${domaine || ''}`;
}

function lireCorps(event) {
    if (!event.body) return new URLSearchParams();
    const brut = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : String(event.body);
    return new URLSearchParams(brut);
}

async function traiterDesinscription(event, deps = {}) {
    const env = deps.env || process.env;
    const methode = event.httpMethod;
    if (methode !== 'GET' && methode !== 'POST') {
        return { ...page(405, 'Method not allowed', '<p>Please use the link from your e-mail.</p>'), headers: { ...ENTETES, Allow: 'GET, POST' } };
    }
    const secret = env.UNSUBSCRIBE_SECRET;
    if (typeof secret !== 'string' || secret.length < SECRET_MIN) {
        return page(503, 'Unavailable', '<p>Unsubscribing is temporarily unavailable. Please try again later.</p>');
    }
    const q = event.queryStringParameters || {};
    const corps = methode === 'POST' ? lireCorps(event) : new URLSearchParams();
    const email = String(q.e || corps.get('e') || '').trim().toLowerCase();
    const jt = q.j || corps.get('j') || '';
    if (!email || !D.jetonValide(email, jt, secret)) {
        return page(400, 'Invalid link', '<p>This unsubscribe link is not valid. Use the link from the latest MAKENA e-mail.</p>');
    }
    if (methode === 'GET') {
        return page(200, `Unsubscribe ${masquer(email)} from MAKENA news?`,
            '<form method="post">' // sans action : le POST repart vers la même URL, e et j restent dans la query
            + '<button type="submit">Unsubscribe</button></form>');
    }
    try {
        await D.desinscrire(email, { ecrire: deps.ecrire || D.ecrireProd }, 'lien');
    } catch (err) {
        console.error('desinscription : écriture impossible', err && err.message);
        return page(500, 'Something went wrong', '<p>We could not save your request. Please try again in a moment.</p>');
    }
    return page(200, 'You are unsubscribed', '<p>You won\'t receive MAKENA news anymore. Tickets and payment e-mails still arrive.</p>');
}

exports.traiterDesinscription = traiterDesinscription;
exports.handler = event => traiterDesinscription(event, {});
