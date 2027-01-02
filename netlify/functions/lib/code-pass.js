// Codes de billet des pass (maquette QR style B) :
// - VIP (pass « toutes les soirées ») : une ligne par soirée comme avant (stocks, scan, remboursements),
//   codes MKN-<corps>-V01…V13 ; la personne reçoit UN seul QR, MKN-<corps>-V, valable une fois à chaque soirée.
// - Pass au choix : un QR par soirée choisie, MKN-<corps>-E01… (Elite, 5 soirées et plus) ou -X01… (3X).
// La lettre du code donne la couleur du QR : or, orange, cyan. Aucune colonne ni table nouvelle.
const crypto = require('crypto');

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const COULEURS = { vip: '#6B4E0A', elite: '#B84E06', trois: '#08706C' }; /* QR foncés : lus à la porte */
const VIP = /^MKN-[A-Z0-9]{6,12}-V$/;

/** Corps de 10 caractères impossible à deviner sans le secret serveur, stable pour une même graine. */
function corps(graine) {
    const secret = process.env.TICKET_CODE_SECRET || process.env.STRIPE_SECRET_KEY;
    if (!secret) return crypto.createHash('sha256').update(graine).digest('hex').slice(0, 10).toUpperCase();
    const o = crypto.createHmac('sha256', secret).update(graine).digest();
    let c = '';
    for (let i = 0; i < 10; i++) c += ALPHABET[o[i] % ALPHABET.length];
    return c;
}

/** Lettre du pass : V (toutes les soirées), E (5 soirées et plus au choix), X (moins) ; null pour un billet simple. */
function lettrePass(def) {
    if (!def) return null;
    if (def.toutes) return 'V';
    const c = def.choix;
    if (c && Number.isInteger(c.nombre) && c.nombre > 0) return c.nombre >= 5 ? 'E' : 'X';
    return null;
}

/** Fabrique des codes d'une unité de pass (une personne) : `premier` = rang du premier billet de l'unité dans la commande. */
function unite(sessionId, premier, lettre) {
    const base = `MKN-${corps(`${sessionId}:pass:${premier}`)}-${lettre}`;
    let n = 0;
    return () => `${base}${String(++n).padStart(2, '0')}`;
}

/** Genre d'un code : 'vip', 'elite', 'trois' ou null (billet simple, ancien format). */
function genre(code) {
    const m = /-([VEX])\d*$/.exec(String(code || ''));
    return m ? { V: 'vip', E: 'elite', X: 'trois' }[m[1]] : null;
}

const estCodeVip = code => VIP.test(String(code || ''));
/** Code VIP montré à la personne pour une ligne VIP (…-V07 → …-V) ; null sinon. */
const codeVip = code => (/^MKN-[A-Z0-9]{6,12}-V\d{2,}$/.test(String(code || '')) ? String(code).replace(/\d+$/, '') : null);
const couleurQr = code => COULEURS[genre(code)] || '#000000';

/** Ligne de la soirée choisie pour un code VIP : la ligne de cette soirée si le pass la couvre, sinon une ligne
 *  du pass (le scan dira « mauvaise soirée »). Un autre code est rendu tel quel. */
async function resoudreCode(supabase, code, choix, bonneSoiree) {
    if (!estCodeVip(code)) return code;
    await require('./vip-soirees').completerVip(supabase, code); /* soirée ajoutée au pass après l'achat */
    const { data, error } = await supabase.from('event_tickets').select('ticket_code, ticket_id, event_name, status').like('ticket_code', code + '%');
    if (error) throw error;
    const lignes = (data || []).filter(l => codeVip(l.ticket_code) === code).sort((a, b) => String(a.ticket_code).localeCompare(String(b.ticket_code)));
    if (!lignes.length) return code;
    const bonnes = lignes.filter(l => bonneSoiree(l, choix));
    return ((bonnes.find(l => l.status === 'valid') || bonnes[0] || lignes[0]).ticket_code);
}

/** Lignes d'une commande → billets à montrer : les lignes d'un même VIP deviennent un seul billet (code …-V,
 *  liste des soirées) ; les autres restent un billet par ligne. Chaque billet porte son genre. */
function regrouper(lignes, nomPass = () => 'VIP Infinite Pass') {
    const sortie = [], vus = new Map();
    for (const l of lignes || []) {
        const v = codeVip(l.ticket_code);
        if (!v) { sortie.push({ ...l, genre: genre(l.ticket_code) }); continue; }
        if (!vus.has(v)) {
            const b = { ...l, ticket_code: v, genre: 'vip', soirees: [] };
            vus.set(v, b); sortie.push(b);
        }
        vus.get(v).soirees.push({ code: l.ticket_code, ticket_id: l.ticket_id, event_name: l.event_name, event_date: l.event_date, event_time: l.event_time, status: l.status, checked_in: l.checked_in });
    }
    for (const b of vus.values()) {
        const valides = b.soirees.filter(s => !s.status || s.status === 'valid');
        const dates = b.soirees.map(s => s.event_date).filter(Boolean).sort((x, y) => (Date.parse(x) - Date.parse(y)) || 0); /* une soirée ajoutée plus tard a un numéro plus grand, pas une date plus tardive */
        b.event_name = nomPass(b);
        b.event_date = dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : dates[0] || b.event_date;
        b.event_time = null;
        b.status = valides.length ? 'valid' : b.soirees[0].status;
        b.checked_in = valides.length > 0 && valides.every(s => s.checked_in);
    }
    return sortie;
}

/** Nom du pass VIP (catalogue, renommé dans l'admin) pour un billet regroupé. */
function nomVip(noms) {
    return b => {
        const cat = require('./ticket-catalog');
        const ids = b.soirees.map(s => s.ticket_id).filter(Boolean);
        const def = cat.listTicketDefinitions().find(d => d.toutes && (cat.soireesIncluses(d.id) || []).some(id => ids.includes(id)));
        if (!def) return 'VIP Infinite Pass';
        const nom = noms && noms.get ? noms.get(def.id) : null;
        return nom || String(def.name || 'VIP Infinite Pass').split(' · ')[0];
    };
}

module.exports = { corps, lettrePass, unite, genre, estCodeVip, codeVip, couleurQr, resoudreCode, regrouper, nomVip, COULEURS };
