// Heure de Paris, celle de l'équipe : heure qu'il est, et « ce jour-là à telle heure » → instant réel (heure d'été comprise).
const FUSEAU = 'Europe/Paris';
const parties = d => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(p => [p.type, p.value]));
const heureParis = d => Number(parties(d).hour);
/** 'AAAA-MM-JJTHH:MM' à Paris. */
const texteParis = d => { const p = parties(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };

/** 'AAAA-MM-JJTHH:MM' (heure de Paris) → Date ; null si la date n'existe pas (31 février, heure sautée au printemps). */
function depuisParis(texte) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(texte))) return null;
    const naif = Date.parse(texte + ':00Z');
    if (!Number.isFinite(naif)) return null;
    /* Paris a 1 h ou 2 h d'avance : le bon décalage est celui qui redonne le texte */
    return [2, 1].map(h => new Date(naif - h * 36e5)).find(d => texteParis(d) === texte) || null;
}
module.exports = { heureParis, texteParis, depuisParis };
