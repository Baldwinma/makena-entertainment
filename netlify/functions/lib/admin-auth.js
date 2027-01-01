const crypto = require('crypto');
const comptes = require('./comptes');

function base64url(input) {
    return Buffer.from(input).toString('base64url');
}

function sign(value) {
    return crypto
        .createHmac('sha256', process.env.ADMIN_SESSION_SECRET)
        .update(value)
        .digest('base64url');
}

const HEURE = 60 * 60;
const JOUR = 24 * HEURE;
/* Durée sans se servir de l'admin : « Rester connecté » ou non. Elle repart à chaque prolongation, jusqu'à DUREE_MAX après la connexion. */
const DUREE = 12 * HEURE;
const DUREE_RESTER = 30 * JOUR;
const DUREE_MAX = 90 * JOUR;

/** Marque du mot de passe d'un compte de l'environnement (illisible sans le secret) : le changer coupe ses sessions. */
const marque = (nom, mdp) => sign(`mdp:${String(nom).toLowerCase()}:${mdp}`).slice(0, 22);

/** Jeton signé. Sans rôle précisé : propriétaire d'un compte de l'environnement (comme avant les comptes nommés). */
function createAdminToken(username, { role = 'proprietaire', src = 'env', rester = false, mdp = '' } = {}) {
    const iat = Math.floor(Date.now() / 1000);
    return signer({
        username,
        role,
        src,
        iat,
        conn: iat,
        exp: iat + (rester ? DUREE_RESTER : DUREE),
        ...(rester ? { rester: true } : {}),
        ...(src === 'env' && mdp ? { marque: marque(username, String(mdp).trim()) } : {})
    });
}

/** Session valable et déjà un peu ancienne : nouveau jeton, même heure de connexion. Sinon null (rien à prolonger). */
function prolonger(p) {
    const iat = Math.floor(Date.now() / 1000);
    if (!p.conn || iat - p.iat < (p.rester ? JOUR : HEURE)) return null;
    const exp = Math.min(iat + (p.rester ? DUREE_RESTER : DUREE), p.conn + DUREE_MAX);
    return exp > p.exp ? signer({ ...p, iat, exp }) : null;
}

/** Compte de l'environnement : son mot de passe est toujours celui de la connexion. Sans marque : session courte seulement. */
function motDePasseInchange(p) {
    if (p.src !== 'env') return true;
    if (!p.marque) return !p.rester;
    return comptes.comptesEnv().some(c => comptes.memeNom(c.nom, p.username) && marque(p.username, c.mdp) === p.marque);
}

function signer(payload) {
    const encodedPayload = base64url(JSON.stringify(payload));
    return `${encodedPayload}.${sign(encodedPayload)}`;
}

function verifyAdminToken(token) {
    if (!process.env.ADMIN_SESSION_SECRET || !token || !token.includes('.')) {
        return null;
    }

    const [encodedPayload, signature] = token.split('.');
    const expectedSignature = sign(encodedPayload);
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
        return null;
    }

    try {
        const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
        if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
            return null;
        }
        if (!payload.role) payload.role = 'proprietaire';
        if (!comptes.ROLES.includes(payload.role) || !motDePasseInchange(payload)) return null;
        return payload;
    } catch (error) {
        return null;
    }
}

function requireAdmin(event) {
    const header = event.headers.authorization || event.headers.Authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    return verifyAdminToken(token);
}

/** Droit d'un jeton déjà vérifié : rôle qui le permet et compte toujours valable (lire : réglage app_settings). */
async function aLeDroit(admin, permission, lire) {
    return !!admin && comptes.autorise(admin.role, permission) && await comptes.jetonToujoursValable(admin, lire);
}

/** Jeton valable et rôle qui permet `permission` (pages, images, scan, billets, gestion, comptes) ; sinon null. */
async function requireRole(event, permission, lire) {
    const admin = requireAdmin(event);
    return (await aLeDroit(admin, permission, lire)) ? admin : null;
}

module.exports = {
    createAdminToken,
    motDePasseInchange,
    prolonger,
    requireAdmin,
    requireRole,
    aLeDroit
};
