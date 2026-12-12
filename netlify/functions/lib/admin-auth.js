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

/** Jeton signé de 12 h. Sans rôle précisé : propriétaire d'un compte de l'environnement (comme avant les comptes nommés). */
function createAdminToken(username, { role = 'proprietaire', src = 'env' } = {}) {
    const iat = Math.floor(Date.now() / 1000);
    const payload = {
        username,
        role,
        src,
        iat,
        exp: iat + 60 * 60 * 12
    };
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
        if (!comptes.ROLES.includes(payload.role)) return null;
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
    requireAdmin,
    requireRole,
    aLeDroit
};
