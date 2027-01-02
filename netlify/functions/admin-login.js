const { createAdminToken } = require('./lib/admin-auth');
const comptes = require('./lib/comptes');
const deuxFacteurs = require('./lib/deux-facteurs');

const { ipClient, creerLimite } = require('./lib/limite');

const { creerLimiteConnexion } = require('./lib/limite-connexion');

const WINDOW_MS = 15 * 60 * 1000;
// Par adresse et par nom : 8 essais ratés. Par nom, toutes adresses confondues : 30 (attaque répartie).
const parAdresse = creerLimite({ max: 8, fenetreMs: WINDOW_MS });
/* même limite par adresse et nom, gardée dans la base : elle tient d'une instance à l'autre */
const enBase = creerLimiteConnexion({ max: 8, fenetreMs: WINDOW_MS });
const parNom = creerLimite({ max: 30, fenetreMs: WINDOW_MS });

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    };
}

function normalizeCredential(value) {
    return String(value || '').trim();
}

function cles(event, username) {
    const nom = normalizeCredential(username).toLowerCase().slice(0, 80);
    return { adresse: `${ipClient(event) || 'unknown'}:${nom}`, nom };
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }

    if (!process.env.ADMIN_SESSION_SECRET) {
        return json(500, { error: 'Admin login is not configured.' });
    }

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch (error) {
        return json(400, { error: 'Invalid request body.' });
    }

    const cle = cles(event, payload.username);
    const essai = !parAdresse.bloque(cle.adresse) && !parNom.bloque(cle.nom) && await enBase.essayer(cle.adresse);
    if (!essai) {
        return json(429, { error: 'Too many login attempts. Try again later.' });
    }

    let compte;
    try { compte = await comptes.authentifier(payload.username, payload.password); } catch (e) {
        console.error('admin-login :', e.message);
        await enBase.annuler(essai);
        return json(503, { error: 'Login is unavailable. Try again.' });
    }

    if (!compte) {
        parAdresse.noter(cle.adresse);
        parNom.noter(cle.nom);
        return json(401, { error: 'Invalid admin credentials.' });
    }

    /* Double vérification (si le compte l'a activée) : demandée seulement après le bon mot de passe.
       Sans code : on le demande (pas un échec) ; code faux : compté comme un échec. */
    let reglage;
    try { reglage = await deuxFacteurs.lire(compte.username); } catch (e) {
        console.error('admin-login :', e.message);
        return json(503, { error: 'Login is unavailable. Try again.' });
    }
    if (reglage) {
        if (!String(payload.code || '').trim()) return json(401, { error: 'Enter the 6-digit code.', deuxFacteurs: true });
        let bon = false;
        try { bon = await deuxFacteurs.controlerConnexion(compte.username, reglage, payload.code); } catch (e) {
            console.error('admin-login :', e.message);
            return json(503, { error: 'Login is unavailable. Try again.' });
        }
        if (!bon) {
            parAdresse.noter(cle.adresse);
            parNom.noter(cle.nom);
            return json(401, { error: 'Invalid code.', deuxFacteurs: true });
        }
    }

    parAdresse.effacer(cle.adresse);
    await enBase.effacer(cle.adresse);
    return json(200, {
        token: createAdminToken(compte.username, { role: compte.role, src: compte.src, rester: payload.rester === true, mdp: normalizeCredential(payload.password) }),
        username: compte.username,
        role: compte.role
    });
};
