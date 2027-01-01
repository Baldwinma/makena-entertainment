// Notifications push de l'Admin : chaque téléphone du propriétaire choisit ses événements (Admin › Réglages › Règles › Notifications).
// Une ligne app_settings par téléphone (« site:push:abo:<empreinte> ») : aucune table. Clés d'envoi créées seules au premier téléphone.
// `prevenir` ne lève jamais et ne dépasse pas sa limite : une panne ici ne touche ni un paiement ni une inscription.
// Jamais de nom, d'e-mail ni de téléphone de client dans une notification : elle s'affiche sur un écran verrouillé.
const crypto = require('crypto');
const comptes = require('./comptes');
const journal = require('./push-journal');

const CLE_ENVOI = 'site:secret:push'; /* « secret » : jamais rendue au navigateur, sauf la clé publique */
const ABO = 'site:push:abo:', PALIER = 'site:push:palier:', SEUIL = 'site:push:seuil';
const EVENEMENTS = ['vente', 'remboursement', 'presque', 'epuise', 'groupe', 'carte', 'inscrit', 'message', 'ambassadeur', 'avis', 'probleme'];
const SEUILS = [5, 10, 15, 20, 30], SEUIL_DEFAUT = 10;
const MAX_MS = 6000, MAX_COURT_MS = 2500, ENVOI_MS = 4000;
const VIDE_MS = 60 * 1000; /* personne d'abonné : pas relu à chaque inscription */
const TELEPHONES_MAX = 20, GARDE_JOURS = 30, GARDE_S = 24 * 3600;
/* services de notification des navigateurs : rien n'est jamais envoyé ailleurs, même si l'adresse vient d'un compte connecté */
const SERVICES = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^([a-z0-9-]+\.)+google\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/];
const CLE_NAV = /^[A-Za-z0-9_-]{16,200}={0,2}$/;

let videJusqua = 0;
const oublier = () => { videJusqua = 0; };
const objet = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const empreinte = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 24);
const base = () => require('./supabase').getSupabase();
const table = supabase => supabase.from('app_settings');
const verif = ({ data, error }) => { if (error) throw new Error('app_settings: ' + error.message); return data; };
const lire = async (supabase, key) => (verif(await table(supabase).select('value').eq('key', key).maybeSingle()) || {}).value ?? null;
const ecrire = async (supabase, key, value) => { verif(await table(supabase).upsert({ key, value }, { onConflict: 'key' })); };
/** Écrit la ligne si elle n'existe pas. Vrai si c'est cet appel qui l'a créée (deux envois en même temps : un seul gagne). */
const creerSiAbsente = async (supabase, key, value) => (verif(await table(supabase).upsert({ key, value }, { onConflict: 'key', ignoreDuplicates: true }).select('key')) || []).length > 0;

/** Abonnement envoyé par le navigateur → { endpoint, keys } propre, ou null. */
function abonnementValide(s) {
    if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1000) return null;
    let u; try { u = new URL(s.endpoint); } catch { return null; }
    if (u.protocol !== 'https:' || u.port || u.username || !SERVICES.some(r => r.test(u.hostname))) return null;
    const { p256dh, auth } = s.keys || {};
    if (![p256dh, auth].every(k => typeof k === 'string' && CLE_NAV.test(k))) return null;
    return { endpoint: u.href, keys: { p256dh, auth } };
}
const choixPropres = l => EVENEMENTS.filter(e => Array.isArray(l) && l.includes(e));

/** Clés d'envoi du site, créées une seule fois. */
async function cles(supabase, generer = () => require('web-push').generateVAPIDKeys()) {
    const lues = objet(await lire(supabase, CLE_ENVOI));
    if (lues && lues.publicKey && lues.privateKey) return lues;
    await creerSiAbsente(supabase, CLE_ENVOI, JSON.stringify(generer()));
    return objet(await lire(supabase, CLE_ENVOI));
}
async function seuil(supabase) { const n = Number(await lire(supabase, SEUIL)); return SEUILS.includes(n) ? n : SEUIL_DEFAUT; }

async function telephones(supabase) {
    return (verif(await table(supabase).select('key, value').like('key', ABO + '%')) || [])
        .map(l => ({ id: String(l.key).slice(ABO.length), ...objet(l.value) })).filter(a => a.sub && a.nom);
}
/** Compte encore propriétaire (supprimé, coupé ou mot de passe changé depuis : plus rien ne part vers ce téléphone). */
async function compteOk(a, lireCompte) {
    if (a.src !== 'compte') return comptes.comptesEnv().some(c => comptes.memeNom(c.nom, a.nom)) && require('./admin-auth').motDePasseInchange({ src: 'env', username: a.nom, marque: a.marque });
    return comptes.jetonToujoursValable({ src: 'compte', username: a.nom, role: 'proprietaire', conn: a.conn }, lireCompte);
}

const envoyerWeb = (sub, corps, options) => require('web-push').sendNotification(sub, corps, options);
/** Envoie à un téléphone ; abonnement mort (404, 410) : noté `mort`, plus rien n'y part ; le téléphone le renouvelle s'il rouvre l'Admin. Vrai si le service l'a accepté. */
async function envoyerA(supabase, a, message, c, envoi = envoyerWeb) {
    const m = message[a.langue] || message.fr;
    try {
        await envoi(a.sub, JSON.stringify({ titre: m.titre, texte: m.texte || '', url: message.url || '/admin/', tag: message.tag || '', ...(message.n ? { n: message.n } : {}) }),
            { vapidDetails: { subject: 'https://makenaevents.com', publicKey: c.publicKey, privateKey: c.privateKey }, TTL: GARDE_S, urgency: 'high', timeout: ENVOI_MS });
        return true;
    } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) { const { id, ...reste } = a; await ecrire(supabase, ABO + id, JSON.stringify({ ...reste, mort: new Date().toISOString() })).catch(x => console.error('push: dead phone not marked', x.message)); }
        else console.error('push: not sent', e && (e.statusCode || e.message));
        return false;
    }
}

const retirer = async (supabase, id) => { verif(await table(supabase).delete().eq('key', ABO + id)); };

/** Téléphones qui veulent au moins un de ces événements. */
async function abonnes(supabase, types, maintenant = Date.now()) {
    if (maintenant < videJusqua) return [];
    const tous = (await telephones(supabase)).filter(a => !a.mort);
    if (!tous.length) videJusqua = maintenant + VIDE_MS;
    return tous.filter(a => types.some(t => (a.choix || []).includes(t)));
}

async function distribuer(type, message, { id, cle, supabase, envoi, lireCompte }) {
    /* `cle` : marque qui dure plus longtemps que la cloche ; posée après elle, pour qu'un échec ne perde pas la notification */
    if (cle && await lire(supabase, cle)) return 0;
    const n = await journal.noter(supabase, type, message, cle || id);
    if (!n) return 0; /* déjà dit */
    if (cle) await creerSiAbsente(supabase, cle, new Date().toISOString());
    const voulus = await abonnes(supabase, [type]);
    const l = (await Promise.all(voulus.map(async a => (await compteOk(a, lireCompte).catch(() => false)) ? a : null))).filter(Boolean);
    if (!l.length) return 0;
    const c = await cles(supabase);
    return (await Promise.all(l.map(a => envoyerA(supabase, a, { ...message, n }, c, envoi)))).filter(Boolean).length;
}
/** Range l'événement dans la cloche, puis prévient les téléphones qui l'ont choisi. `id` : le même événement n'est dit qu'une fois. Rend le nombre d'envois ; ne lève jamais. */
async function prevenir(type, message, { max = MAX_MS, supabase, ...o } = {}) {
    let minuterie;
    try {
        const s = supabase || base();
        if (!s) return 0;
        return await Promise.race([distribuer(type, message, { supabase: s, ...o }),
            new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('too slow')), max); })]);
    } catch (e) { console.error('push:', type, e && e.message); return 0; } finally { clearTimeout(minuterie); }
}

/** Notifications de la cloche et téléphones morts de plus de 30 jours effacés (appelé par la surveillance, une fois par nuit). */
async function menage(supabase, maintenant = new Date()) {
    const limite = new Date(maintenant - GARDE_JOURS * 864e5).toISOString();
    await journal.menage(supabase, limite);
    for (const a of (await telephones(supabase)).filter(x => x.mort && x.mort < limite)) verif(await table(supabase).delete().eq('key', ABO + a.id));
}

module.exports = { EVENEMENTS, SEUILS, SEUIL, ABO, PALIER, TELEPHONES_MAX, MAX_COURT_MS, abonnementValide, choixPropres, empreinte, cles, seuil, telephones, abonnes, envoyerA, retirer, prevenir, menage, ecrire, lire, oublier };
