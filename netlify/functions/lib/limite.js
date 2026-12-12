// Limites de débit en mémoire. Une instance de fonction garde son compteur tant qu'elle reste chaude :
// la protection freine un envoi en rafale, elle ne remplace pas une limite tenue par la plateforme.
const DIX_MINUTES = 10 * 60 * 1000;
const PLAFOND = 5000;

/** Adresse du visiteur telle que Netlify la fournit. `x-forwarded-for` est écrit par le visiteur : jamais retenu. */
function ipClient(event) {
    const h = {};
    for (const [k, v] of Object.entries((event && event.headers) || {})) h[k.toLowerCase()] = v;
    return String(h['x-nf-client-connection-ip'] || h['client-ip'] || '').trim();
}

/** Compteur à fenêtre fixe : au plus `max` notes par clé et par fenêtre ; mémoire bornée à `plafond` clés. */
function creerLimite({ max, fenetreMs = DIX_MINUTES, plafond = PLAFOND }) {
    const notes = new Map();
    const purger = t => {
        for (const [k, n] of notes) if (n.fin <= t) notes.delete(k);
        // Toujours trop de clés actives : on retire les plus anciennes (Map garde l'ordre d'insertion).
        for (const k of notes.keys()) { if (notes.size < plafond) break; notes.delete(k); }
    };
    return {
        bloque(cle, t = Date.now()) { const n = notes.get(cle); return Boolean(n && n.fin > t && n.compte >= max); },
        noter(cle, t = Date.now()) {
            const n = notes.get(cle);
            if (n && n.fin > t) { n.compte += 1; return; }
            purger(t);
            notes.set(cle, { compte: 1, fin: t + fenetreMs });
        },
        effacer(cle) { notes.delete(cle); },
        taille() { return notes.size; },
    };
}

const formulaires = new Map();
/** Vrai si ce visiteur a dépassé `max` envois du formulaire `nom` dans la fenêtre ; sinon note l'envoi. */
function tropDEnvois(event, nom, max, fenetreMs = DIX_MINUTES) {
    const ip = ipClient(event);
    if (!ip) return false;
    if (!formulaires.has(nom)) formulaires.set(nom, creerLimite({ max, fenetreMs }));
    const l = formulaires.get(nom);
    if (l.bloque(ip)) return true;
    l.noter(ip);
    return false;
}

/** Échecs comptés par adresse (codes faux) : `bloque` lit sans noter, `echec` note un essai raté. */
function limiteEchecs(nom, max, fenetreMs = DIX_MINUTES) {
    const l = creerLimite({ max, fenetreMs });
    return {
        bloque: event => { const ip = ipClient(event); return Boolean(ip) && l.bloque(ip); },
        echec: event => { const ip = ipClient(event); if (ip) l.noter(ip); },
    };
}

const REPONSE_429 = { statusCode: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '600' }, body: JSON.stringify({ error: 'Too many requests. Try again in a few minutes.' }) };

module.exports = { ipClient, creerLimite, tropDEnvois, limiteEchecs, REPONSE_429 };
