// Forme d'une photo d'e-mail. Une image large (couverture avec son titre, photo couchée) se montre entière ; une photo debout ou
// carrée est recadrée en 4/3. La forme se lit sur une petite copie PNG de l'image (24 octets d'en-tête suffisent).
const { photoMail } = require('./affiche-mail');

const LARGE = 1.2, BANDEAU = 2.2, COPIE = 200, DELAI_MS = 2500, GARDEES = 300;
const vues = new Map();

/** Largeur ÷ hauteur, ou null si l'image est illisible (non gardé : relu la fois suivante). */
async function forme(src, base, lire = globalThis.fetch) {
    const adresse = photoMail(src, 1200, 0, base);
    if (!adresse) return null;
    if (vues.has(adresse)) return vues.get(adresse);
    try {
        const r = await lire(adresse.replace(/&w=\d+.*$/, `&w=${COPIE}&fm=png`), { signal: AbortSignal.timeout(DELAI_MS) });
        const o = Buffer.from(await r.arrayBuffer());
        if (!r.ok || o.length < 24 || o.toString('latin1', 1, 4) !== 'PNG' || !o.readUInt32BE(20)) return null;
        const f = o.readUInt32BE(16) / o.readUInt32BE(20);
        if (vues.size >= GARDEES) vues.clear();
        vues.set(adresse, f);
        return f;
    } catch (e) { console.warn('forme de photo illisible :', e.message); return null; }
}

/** { src, bandeau } prêt pour l'e-mail, l pixels de large ; src vide si l'adresse n'est pas une image du site.
 *  Forme inconnue : l'image entière, pour ne jamais couper un titre. */
async function photoEntiere(src, l, base, lire) {
    if (!photoMail(src, l, 0, base)) return { src: '', bandeau: false };
    const f = await forme(src, base, lire);
    return { src: f && f < LARGE ? photoMail(src, l, Math.round(l * 0.75), base) : photoMail(src, l, 0, base), bandeau: !!f && f >= BANDEAU };
}

module.exports = { forme, photoEntiere };
