// Double vérification de l'admin (AU8a) : code à 6 chiffres d'une appli d'authentification (TOTP, RFC 6238).
// Un réglage par compte dans app_settings (« site:2fa:<nom> ») : secret chiffré (AES-256-GCM, clé tirée
// d'ADMIN_SESSION_SECRET) et dernier pas servi (un code ne sert qu'une fois). Aucune table existante modifiée.
const crypto = require('crypto');
const { getSupabase } = require('./supabase');

const PAS = 30;
const CHIFFRES = 6;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ATTENTE_MS = 15 * 60 * 1000;
const SECOURS_N = 8;
const SECOURS_ALPHA = '23456789abcdefghjkmnpqrstvwxyz';
const { cle2fa: cle } = require('./comptes');

function base32(octets) {
    let bits = 0, val = 0, out = '';
    for (const o of octets) {
        val = (val << 8) | o; bits += 8;
        while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out;
}

function deBase32(s) {
    const propre = String(s || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, val = 0; const out = [];
    for (const c of propre) {
        val = (val << 5) | B32.indexOf(c); bits += 5;
        if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return Buffer.from(out);
}

function codePour(secret, pas) {
    const b = Buffer.alloc(8);
    b.writeUInt32BE(Math.floor(pas / 2 ** 32), 0); b.writeUInt32BE(pas >>> 0, 4);
    const h = crypto.createHmac('sha1', deBase32(secret)).update(b).digest();
    const o = h[h.length - 1] & 15;
    const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(n % 10 ** CHIFFRES).padStart(CHIFFRES, '0');
}

/** Code courant (ou à l'instant `t`, en secondes). */
function totp(secret, t = Date.now() / 1000) {
    return codePour(secret, Math.floor(t / PAS));
}

/** Code valable pour le pas courant, celui d'avant ou d'après (décalage d'horloge), et jamais déjà servi. */
function verifier(secret, code, { maintenant = Date.now() / 1000, dernier = -1 } = {}) {
    const c = String(code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(c) || !secret) return { ok: false };
    const ici = Math.floor(maintenant / PAS);
    for (const pas of [ici - 1, ici, ici + 1]) {
        if (pas <= dernier) continue;
        const attendu = Buffer.from(codePour(secret, pas));
        if (crypto.timingSafeEqual(attendu, Buffer.from(c))) return { ok: true, pas };
    }
    return { ok: false };
}

const cleChiffrement = () => crypto.createHash('sha256').update('makena-2fa:' + (process.env.ADMIN_SESSION_SECRET || '')).digest();

function chiffrer(texte) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', cleChiffrement(), iv);
    const corps = Buffer.concat([c.update(String(texte), 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), corps].map(x => x.toString('base64url')).join('.');
}

function dechiffrer(valeur) {
    try {
        const [iv, tag, corps] = String(valeur || '').split('.').map(x => Buffer.from(x, 'base64url'));
        const d = crypto.createDecipheriv('aes-256-gcm', cleChiffrement(), iv);
        d.setAuthTag(tag);
        return Buffer.concat([d.update(corps), d.final()]).toString('utf8');
    } catch { return null; }
}

/** Secret en attente de confirmation : chiffré, lié au compte, valable 15 min (rien n'est stocké avant le bon code). */
function attente(nom, secret) {
    return chiffrer(JSON.stringify({ n: cle(nom), s: secret, e: Date.now() + ATTENTE_MS }));
}
function lireAttente(nom, jeton) {
    try {
        const a = JSON.parse(dechiffrer(jeton) || 'null');
        return a && a.n === cle(nom) && a.e > Date.now() ? a.s : null;
    } catch { return null; }
}

function nouveauSecret() { return base32(crypto.randomBytes(20)); }

/** Codes de secours (téléphone perdu) : 8 codes « xxxx-xxxx », montrés une seule fois ; seule leur empreinte est gardée. */
function nouveauxSecours() {
    const codes = new Set();
    while (codes.size < SECOURS_N) {
        const o = crypto.randomBytes(8);
        const c = Array.from(o, x => SECOURS_ALPHA[x % SECOURS_ALPHA.length]).join('');
        codes.add(c.slice(0, 4) + '-' + c.slice(4));
    }
    return [...codes];
}
const normaliserSecours = code => String(code || '').toLowerCase().replace(/[\s-]+/g, '');
const empreinteSecours = code => crypto.createHmac('sha256', cleChiffrement()).update('secours:' + normaliserSecours(code)).digest('base64url');

/** Réglage du compte : { secret, dernier } ou null (pas de 2FA). Une panne de lecture remonte (jamais « pas de 2FA » par erreur). */
async function lire(nom) {
    const supabase = getSupabase();
    if (!supabase) return null; /* pas de base configurée : aucun réglage 2FA possible */
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', cle(nom)).maybeSingle();
    if (error) throw new Error('lecture 2fa : ' + error.message);
    if (!data || !data.value) return null;
    let v; try { v = JSON.parse(data.value); } catch { return null; }
    const secret = dechiffrer(v.s);
    return secret ? { brut: data.value, secret, dernier: Number(v.d) || -1, secours: Array.isArray(v.r) ? v.r.filter(x => typeof x === 'string') : [] } : null;
}

async function ecrire(nom, secret, dernier = -1, secours = []) {
    const { error } = await getSupabase().from('app_settings').upsert({ key: cle(nom), value: JSON.stringify({ s: chiffrer(secret), d: dernier, r: secours, depuis: new Date().toISOString() }), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw new Error('écriture 2fa : ' + error.message);
}

/** Un code ne sert qu'une fois, même envoyé plusieurs fois au même instant : n'écrit que si la ligne n'a pas bougé depuis sa lecture. */
async function consommer(nom, reglage, dernier, secours) {
    const { data, error } = await getSupabase().from('app_settings').update({ value: JSON.stringify({ s: chiffrer(reglage.secret), d: dernier, r: secours, depuis: new Date().toISOString() }), updated_at: new Date().toISOString() })
        .eq('key', cle(nom)).eq('value', reglage.brut).select('key');
    if (error) throw new Error('écriture 2fa : ' + error.message);
    return (data || []).length > 0;
}

async function effacer(nom) {
    const { error } = await getSupabase().from('app_settings').delete().eq('key', cle(nom));
    if (error) throw new Error('suppression 2fa : ' + error.message);
}

/** Vérifie le code du compte et note le pas servi (anti-rejeu). */
async function controler(nom, reglage, code) {
    const secours = reglage.secours || [];
    const v = verifier(reglage.secret, code, { dernier: reglage.dernier });
    return v.ok ? consommer(nom, reglage, v.pas, secours) : false;
}

/** Connexion : code de l'appli, ou code de secours (consommé : il ne resservira pas). */
async function controlerConnexion(nom, reglage, code) {
    if (await controler(nom, reglage, code)) return true;
    const n = normaliserSecours(code);
    if (!/^[a-z0-9]{8}$/.test(n)) return false;
    const e = empreinteSecours(n);
    const secours = reglage.secours || [];
    const i = secours.findIndex(x => x.length === e.length && crypto.timingSafeEqual(Buffer.from(x), Buffer.from(e)));
    if (i < 0) return false;
    return consommer(nom, reglage, reglage.dernier, secours.filter((_, j) => j !== i));
}

function uri(nom, secret) {
    const etiquette = encodeURIComponent('Makena Admin') + ':' + encodeURIComponent(nom);
    return `otpauth://totp/${etiquette}?secret=${secret}&issuer=${encodeURIComponent('Makena Admin')}&digits=${CHIFFRES}&period=${PAS}`;
}

module.exports = { nouveauxSecours, empreinteSecours, controlerConnexion, base32, deBase32, totp, verifier, chiffrer, dechiffrer, attente, lireAttente, nouveauSecret, lire, ecrire, effacer, controler, uri, cle };
