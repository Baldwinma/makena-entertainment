// Avis des clients après une soirée (AU6). Le lien de l'e-mail du lendemain porte un jeton chiffré (billet + e-mail) :
// pas d'adresse lisible dans l'URL, impossible à fabriquer. Un avis par personne et par soirée (le dernier remplace l'autre),
// rangé dans app_settings « site:avis:<billet>:<empreinte e-mail> ». Publié tout seul à partir du seuil d'étoiles
// (Réglages › E-mails › lendemain), sinon en attente de modération (Admin › Avis). Un avis masqué le reste.
const crypto = require('crypto');
const { getSupabase } = require('./supabase');
const { toutesLignes } = require('./lignes');

const PREFIXE = 'site:avis:';
const STATUTS = ['publie', 'attente', 'masque'];
const SEUIL = 4;
const MAX_TEXTE = 600;
const MAX_PRENOM = 40;
const JOURS_MODIF = 7; /* un avis se corrige pendant 7 jours après le premier envoi, puis il est figé */
const LIEN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|biz|info|xyz|ru|top|site|online|shop|link|me|ly|gg|app)\b)/i;

/** Mots interdits saisis dans Réglages (séparés par virgules, points-virgules ou lignes), en minuscules. */
const motsDe = v => String(v || '').split(/[,;\n]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
const sansAccent = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Vrai si le texte contient un lien ou un mot interdit (mot entier, sans tenir compte des accents ni de la casse). */
function suspect(texte, mots = []) {
    const t = sansAccent(String(texte || '').toLowerCase());
    if (LIEN.test(t)) return true;
    return mots.some(m => { const e = sansAccent(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp('(^|[^\\p{L}\\p{N}])' + e + '($|[^\\p{L}\\p{N}])', 'u').test(t); });
}

const cleChiffrement = () => crypto.createHash('sha256').update('makena-avis:' + (process.env.ADMIN_SESSION_SECRET || '')).digest();
const empreinte = email => crypto.createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex').slice(0, 20);
const propre = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Jeton du lien d'avis : billet + e-mail chiffrés (AES-256-GCM). */
function jeton(billet, email) {
    const clair = JSON.stringify({ b: String(billet), e: String(email).trim().toLowerCase() });
    /* toujours le même jeton pour la même personne : le même e-mail rejoué est reconnu, il ne part pas deux fois */
    const iv = crypto.createHmac('sha256', cleChiffrement()).update(clair).digest().subarray(0, 12);
    const c = crypto.createCipheriv('aes-256-gcm', cleChiffrement(), iv);
    const corps = Buffer.concat([c.update(clair, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), corps].map(x => x.toString('base64url')).join('.');
}

/** { billet, email } ou null si le jeton est faux ou abîmé. */
function lireJeton(valeur) {
    try {
        const [iv, tag, corps] = String(valeur || '').split('.').map(x => Buffer.from(x, 'base64url'));
        const d = crypto.createDecipheriv('aes-256-gcm', cleChiffrement(), iv);
        d.setAuthTag(tag);
        const v = JSON.parse(Buffer.concat([d.update(corps), d.final()]).toString('utf8'));
        return v && typeof v.b === 'string' && typeof v.e === 'string' ? { billet: v.b, email: v.e } : null;
    } catch { return null; }
}

const base = () => { const s = getSupabase(); if (!s) throw new Error('Supabase not configured'); return s; };
const lireTout = () => toutesLignes(() => base().from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
const analyser = l => { try { const v = JSON.parse(l.value); return v && typeof v === 'object' ? { cle: l.key, ...v } : null; } catch { return null; } };

/** Enregistre (ou remplace) l'avis ; rend son statut. Note entière 1 à 5. */
async function enregistrer({ billet, email, note, texte, prenom }, { seuil = SEUIL, maintenant = new Date(), motsInterdits = [] } = {}) {
    const n = Number(note);
    if (!Number.isInteger(n) || n < 1 || n > 5) throw Object.assign(new Error('note'), { code: 400 });
    const cle = PREFIXE + billet + ':' + empreinte(email);
    const { data, error: e1 } = await base().from('app_settings').select('key, value').eq('key', cle).maybeSingle();
    if (e1) throw e1;
    const avant = data ? analyser(data) : null;
    const premier = avant ? (avant.premier || avant.date || maintenant.toISOString()) : maintenant.toISOString();
    if (avant && maintenant - new Date(premier) > JOURS_MODIF * 864e5) throw Object.assign(new Error('fige'), { code: 409 });
    const t = propre(texte, MAX_TEXTE), p = propre(prenom, MAX_PRENOM);
    const statut = avant && avant.statut === 'masque' ? 'masque' : (n >= seuil && !suspect(t + ' ' + p, motsInterdits) ? 'publie' : 'attente');
    const v = { billet, email: String(email).toLowerCase(), note: n, texte: t, prenom: p, statut, date: maintenant.toISOString(), premier };
    const { error } = await base().from('app_settings').upsert({ key: cle, value: JSON.stringify(v) }, { onConflict: 'key' });
    if (error) throw error;
    return statut;
}

/** Avis publiés des soirées `ids` : jamais d'e-mail ; plus récents d'abord. */
async function publics(ids) {
    const voulus = new Set(ids);
    const avis = (await lireTout()).map(analyser)
        .filter(a => a && a.statut === 'publie' && voulus.has(a.billet))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map(a => ({ prenom: a.prenom || '', note: a.note, texte: a.texte || '', date: String(a.date || '').slice(0, 10) }));
    const moyenne = avis.length ? Math.round(avis.reduce((s, a) => s + a.note, 0) / avis.length * 10) / 10 : null;
    return { nombre: avis.length, moyenne, avis };
}

/** Tous les avis, pour la modération (admin). */
async function tous() {
    return (await lireTout()).map(analyser).filter(Boolean).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

async function changerStatut(cle, statut) {
    if (!String(cle).startsWith(PREFIXE) || !STATUTS.includes(statut)) throw Object.assign(new Error('requete'), { code: 400 });
    const { data, error: e1 } = await base().from('app_settings').select('key, value').eq('key', cle).maybeSingle();
    if (e1) throw e1;
    const a = data && analyser(data);
    if (!a) throw Object.assign(new Error('introuvable'), { code: 404 });
    const { cle: _c, ...v } = a;
    const { error } = await base().from('app_settings').upsert({ key: cle, value: JSON.stringify({ ...v, statut }) }, { onConflict: 'key' });
    if (error) throw error;
}

/** Ajoute `soiree` (nom affiché) à chaque avis : nom renommé dans l'admin, sinon nom du catalogue, sinon identifiant. */
function nommer(liste, noms = new Map(), definitions = []) {
    const cat = new Map((definitions || []).map(d => [d.id, d.name]));
    return liste.map(a => ({ ...a, soiree: (noms && noms.get(a.billet)) || cat.get(a.billet) || a.billet }));
}

module.exports = { LIEN, nommer, PREFIXE, STATUTS, SEUIL, JOURS_MODIF, motsDe, suspect, jeton, lireJeton, empreinte, enregistrer, publics, tous, changerStatut };
