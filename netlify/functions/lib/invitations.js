// Lien d'invitation : chaque acheteur reçoit un lien personnel (?i=<code>). Quand ses amis achètent avec ce lien
// autant de soirées que le seuil de l'admin (Réglages › Invitations, 4 par défaut), il reçoit par e-mail un code
// « une soirée offerte » (FREE-XXXXXX), utilisable une fois au paiement sur une soirée (jamais un pass).
// Pas de table : tout vit dans app_settings, comme les codes promo et les groupes.
//   site:invitations                       réglage admin { actif, seuil }
//   site:invit:<code>                      le lien → { email, nom, le }
//   site:invit-vente:<code>:<session>      une vente faite avec le lien → { n soirées, email, le }
//   site:invit-cadeau:<CODE>               un cadeau gagné → { parrain, email, k, le }
// Les codes sont calculés (HMAC) : rejouer le webhook ne crée jamais de doublon ni de second e-mail.
// Jamais bloquant pour le paiement : l'appelant attrape toute erreur.
const crypto = require('crypto');
const mails = require('./emails-site');
const gab = require('./gabarit-mail');
const { toutesLignes } = require('./lignes');

const CLE = 'site:invitations';
const PREFIXE = 'site:invit:';
const PREFIXE_VENTE = 'site:invit-vente:';
const PREFIXE_CADEAU = 'site:invit-cadeau:';
const SEUIL_DEFAUT = 4;
const SEUIL_MIN = 2;
const SEUIL_MAX = 20;
const OFFERTES_DEFAUT = 1;
const OFFERTES_MIN = 1;
const OFFERTES_MAX = 5;
const VALIDITE_MAX = 24; /* mois ; 0 = le code n'expire pas */
const PORTEES = ['tout', 'destination_ami', 'destinations', 'billets'];
const ID = /^[A-Za-z0-9_-]{1,120}$/;
const FORMAT = /^[a-z0-9]{8}$/;
const FORMAT_CADEAU = /^FREE-[A-Z0-9]{6}$/;
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';

const secret = () => String(process.env.ADMIN_SESSION_SECRET || process.env.STRIPE_SECRET_KEY || '');
const courriel = e => String(e || '').trim().toLowerCase();

function base32(buf, n) {
    let bits = 0, v = 0, s = '';
    for (const o of buf) { v = (v << 8) | o; bits += 8; while (bits >= 5 && s.length < n) { s += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } }
    return s;
}
const hmac = texte => crypto.createHmac('sha256', secret()).update(texte).digest();

/** Code du lien d'un acheteur : 8 caractères a-z0-9, toujours le même pour un e-mail. null sans e-mail ou sans secret. */
function codeDe(email) {
    const e = courriel(email);
    if (!e || !e.includes('@') || !secret()) return null;
    return base32(hmac('invit:' + e), 8);
}

/** k-ième cadeau gagné avec le lien `code` : FREE-XXXXXX (format des codes promo). */
const cadeauDe = (code, k) => 'FREE-' + base32(hmac(`cadeau:${code}:${k}`), 6).toUpperCase();

function normaliser(v) {
    const o = v && typeof v === 'object' ? v : {};
    const seuil = Number.isInteger(o.seuil) && o.seuil >= SEUIL_MIN && o.seuil <= SEUIL_MAX ? o.seuil : SEUIL_DEFAUT;
    const offertes = Number.isInteger(o.offertes) && o.offertes >= OFFERTES_MIN && o.offertes <= OFFERTES_MAX ? o.offertes : OFFERTES_DEFAUT;
    const validite_mois = Number.isInteger(o.validite_mois) && o.validite_mois >= 0 && o.validite_mois <= VALIDITE_MAX ? o.validite_mois : 0;
    const liste = l => [...new Set((Array.isArray(l) ? l : []).map(x => (x && typeof x === 'object' ? x.id : x)).filter(x => typeof x === 'string' && ID.test(x)))];
    const destinations = liste(o.destinations), billets = liste(o.billets);
    let portee = PORTEES.includes(o.portee) ? o.portee : 'tout';
    if ((portee === 'destinations' && !destinations.length) || (portee === 'billets' && !billets.length)) portee = 'tout'; /* rien de choisi : toutes les soirées */
    return { actif: o.actif === true, seuil, offertes, validite_mois, portee, destinations, billets, ambassadeur: o.ambassadeur !== false, progres: o.progres !== false };
}

/** Destination (page festival) la plus présente parmi les billets achetés par l'ami ; null si aucune connue. */
async function destinationDesBillets(supabase, billets) {
    if (!Array.isArray(billets) || !billets.length) return null;
    const destDe = await require('./codes-promo').destinationsDesBillets(supabase);
    const n = new Map();
    for (const b of billets) { const d = destDe[b]; if (d) n.set(d, (n.get(d) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** Soirées concernées et fin du code, figées au moment où il est gagné. */
async function conditionsCadeau(supabase, reglages, billets) {
    const r = {};
    if (reglages.validite_mois > 0) { const d = new Date(); d.setUTCMonth(d.getUTCMonth() + reglages.validite_mois); r.fin = d.toISOString().slice(0, 10); }
    if (reglages.portee === 'destinations') Object.assign(r, { portee: 'destinations', destinations: reglages.destinations });
    else if (reglages.portee === 'billets') Object.assign(r, { portee: 'billets', billets: reglages.billets });
    else if (reglages.portee === 'destination_ami') {
        let dest = null;
        try { dest = await destinationDesBillets(supabase, billets); } catch (e) { console.error('invitations : destination de l’ami introuvable :', e.message); }
        if (dest) Object.assign(r, { portee: 'destinations', destinations: [dest] });
    }
    return r;
}

const lireJson = v => { try { return JSON.parse(v); } catch { return null; } };

async function lire(supabase, cle) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', cle).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    return data ? lireJson(data.value) : null;
}

async function ecrire(supabase, cle, valeur) {
    const { error } = await supabase.from('app_settings').upsert({ key: cle, value: JSON.stringify(valeur), updated_at: new Date().toISOString(), updated_by: 'invitations' }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}

const lireReglages = async supabase => normaliser(await lire(supabase, CLE));

/** E-mail du cadeau (modèle « invitation_cadeau » de Réglages › E-mails). */
const nuits = n => (n > 1 ? `${n} free nights` : 'a free night');
/* 2027-03-31 → « 31 March 2027 » (e-mails en anglais) */
const dateLisible = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) + ` (${iso})`;

function messageCadeau({ nom, cadeau, seuil, offertes = 1, lien, fin = '', ambassadeur = '' }) {
    const m = mails.emails().invitation_cadeau;
    const v = { name: nom || 'there', code: cadeau, count: seuil, free: offertes, nights: nuits(offertes), until: fin ? dateLisible(fin) : '', contact: mails.emails().contact, year: new Date().getFullYear() };
    const G = 'color:inherit';
    const html = gab.page({ titre: mails.html(m.titre, v, G), rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        gab.blocCode(mails.html(m.code_titre, v, G), cadeau),
        fin && gab.texte(mails.html(m.validite, v, G)),
        lien && gab.rangee(gab.bouton(lien, mails.html(m.bouton, v, G))),
        ambassadeur && gab.rangee(`<a href="${mails.echapper(ambassadeur)}" class="m-encre" style="color:${gab.C.encre};font-size:16px;font-weight:700">${mails.html(m.ambassadeur, v, G)}</a>`),
    ], pied: mails.html(m.fin, v, G) });
    return { subject: mails.texte(m.sujet, v), html };
}

/** E-mail de progrès (modèle « invitation_progres ») : « 2 sur 4 » avec des points, et le lien à repartager. */
function messageProgres({ nom, faites, seuil, offertes = 1, lien }) {
    const m = mails.emails().invitation_progres;
    const v = { name: nom || 'there', done: faites, count: seuil, left: seuil - faites, free: offertes, nights: nuits(offertes), contact: mails.emails().contact, year: new Date().getFullYear() };
    const G = 'color:inherit';
    const pts = Array.from({ length: seuil }, (_, i) => `<span style="display:inline-block;width:14px;height:14px;border-radius:50%;margin:0 4px 0 0;background:${i < faites ? gab.C.orange : gab.C.trait}"></span>`).join('');
    const html = gab.page({ titre: mails.html(m.titre, v, G), rangees: [
        gab.rangee(`<p style="margin:0" role="img" aria-label="${mails.echapper(mails.texte(m.sujet, v))}">${pts}</p>`),
        gab.texte(mails.html(m.intro, v, G)),
        lien && gab.rangee(gab.bouton(lien, mails.html(m.bouton, v, G))),
        lien && gab.rangee(`<p class="m-doux" style="margin:0;font-size:14px;color:${gab.C.doux};word-break:break-all">${mails.echapper(lien)}</p>`),
    ], pied: mails.html(m.fin, v, G) });
    return { subject: mails.texte(m.sujet, v), html };
}

/** Cadeaux déjà créés pour ce lien : k → fiche. `brut` : soirées jamais vendues par ce lien (borne des k possibles). */
async function cadeauxDe(supabase, via, brut) {
    const r = new Map(), max = Math.floor(brut / SEUIL_MIN);
    const parCle = new Map(Array.from({ length: max }, (_, i) => [PREFIXE_CADEAU + cadeauDe(via, i + 1), i + 1]));
    const cles = [...parCle.keys()];
    for (let i = 0; i < cles.length; i += 100) {
        const { data, error } = await supabase.from('app_settings').select('key, value').in('key', cles.slice(i, i + 100));
        if (error) throw new Error('app_settings: ' + error.message);
        for (const l of data || []) r.set(parCle.get(l.key), lireJson(l.value) || {});
    }
    return r;
}

const soireesDe = ventes => ventes.reduce((s, v) => s + (Number(v.n) || 0), 0);
const soireesBrutes = ventes => ventes.reduce((s, v) => s + (Number(v.n) || 0) + (Number(v.rendues) || 0), 0);

/** Chaque cadeau use les soirées demandées quand il a été gagné : changer le réglage ne touche pas aux cadeaux passés.
 *  → { dus, faites, seuil } : cadeaux dus, soirées vers le prochain, et combien il en demande. */
function avancement(cadeaux, reglages, total) {
    const cout = k => { const s = (cadeaux.get(k) || {}).seuil; return Number.isInteger(s) && s > 0 ? s : reglages.seuil; };
    let dus = 0, use = 0;
    while (total >= use + cout(dus + 1)) use += cout(++dus);
    return { dus, faites: total - use, seuil: cout(dus + 1) };
}

/**
 * Après un paiement de billets (webhook ou page de succès, rejouable) :
 * 1. l'acheteur a son lien (site:invit:<code>) ;
 * 2. si la commande vient d'un lien d'ami (metadata.invit), ses `nbSoirees` comptent pour ce lien ;
 * 3. chaque palier atteint (seuil, 2 × seuil…) crée un cadeau et l'envoie par e-mail à son propriétaire.
 * → { code } (lien de l'acheteur) ou null si la fonction est coupée.
 */
async function apresPaiement(supabase, session, nbSoirees, { envoyer, base = '', billets = [] } = {}) {
    const reglages = await lireReglages(supabase);
    if (!reglages.actif) return null;
    const acheteur = courriel(session && session.customer_details && session.customer_details.email);
    const nom = String((session.customer_details && session.customer_details.name) || '').trim().split(/\s+/)[0].slice(0, 40);
    const code = codeDe(acheteur);
    if (code && !(await lire(supabase, PREFIXE + code))) await ecrire(supabase, PREFIXE + code, { email: acheteur, nom, le: new Date().toISOString() });

    const via = String((session.metadata && session.metadata.invit) || '');
    const n = Number.isInteger(nbSoirees) ? nbSoirees : 0;
    if (!FORMAT.test(via) || n < 1 || !session.id) return { code };
    const parrain = await lire(supabase, PREFIXE + via);
    if (!parrain || !parrain.email || courriel(parrain.email) === acheteur) return { code };

    /* insert et non upsert : un webhook rejoué retrouve la vente déjà notée et n'envoie pas un second e-mail de progrès */
    const cleVente = `${PREFIXE_VENTE}${via}:${session.id}`;
    let nouvelle = !(await lire(supabase, cleVente));
    if (nouvelle) {
        const { error: e0 } = await supabase.from('app_settings').insert({ key: cleVente, value: JSON.stringify({ n, email: acheteur, le: new Date().toISOString() }), updated_at: new Date().toISOString(), updated_by: 'invitations' });
        if (e0) { if (e0.code !== '23505') throw new Error('app_settings: ' + e0.message); nouvelle = false; } /* notée en parallèle par l'autre appel */
    }
    const { data: ventes, error } = await supabase.from('app_settings').select('value').like('key', `${PREFIXE_VENTE}${via}:%`);
    if (error) throw new Error('app_settings: ' + error.message);
    const notees = (ventes || []).map(l => lireJson(l.value) || {}), total = soireesDe(notees);
    const existants = await cadeauxDe(supabase, via, soireesBrutes(notees));
    const { dus, faites, seuil } = avancement(existants, reglages, total), dusAvant = avancement(existants, reglages, total - n).dus;
    const rembourse = notees.some(v => Number(v.rendues) > 0);
    /* progrès : seulement si cette vente ne fait pas gagner de cadeau (l'e-mail du cadeau suffit alors) */
    if (nouvelle && reglages.progres && dus === dusAvant) {
        try {
            const lien = base ? base.replace(/\/$/, '') + '/?i=' + via : '';
            const m = messageProgres({ nom: parrain.nom, faites, seuil, offertes: reglages.offertes, lien });
            await envoyer({ to: parrain.email, subject: m.subject, html: m.html, cle: 'invit-progres-' + session.id });
        } catch (err) {
            console.error(`invitations : e-mail de progrès (${session.id}) non envoyé :`, err.message);
        }
    }
    if (dus < 1) return { code };

    const voulus = Array.from({ length: dus }, (_, i) => ({ k: i + 1, cadeau: cadeauDe(via, i + 1) }));
    const conditions = voulus.some(c => !existants.has(c.k)) ? await conditionsCadeau(supabase, reglages, billets) : {};
    for (const { k, cadeau } of voulus) {
        const connu = existants.get(k);
        /* annulé par un remboursement puis regagné par cette vente : le code marche à nouveau, sauf s'il a déjà servi */
        const regagne = connu && nouvelle && rembourse && k > dusAvant && !(await require('./codes-promo').compterUsages(supabase, cadeau));
        if (connu && connu.mail !== 'attente' && !regagne) continue;
        const fiche = connu || { parrain: via, email: parrain.email, k, seuil: reglages.seuil, offertes: reglages.offertes, ...conditions, le: new Date().toISOString() };
        const { error: e3 } = connu ? {} : await supabase.from('app_settings').insert({ key: PREFIXE_CADEAU + cadeau, value: JSON.stringify(fiche), updated_at: new Date().toISOString(), updated_by: 'invitations' });
        if (e3) { if (e3.code === '23505') continue; throw new Error('app_settings: ' + e3.message); } /* déjà créé en parallèle : son e-mail est parti */
        try {
            const m = messageCadeau({ nom: parrain.nom, cadeau, seuil: fiche.seuil, offertes: fiche.offertes, lien: base || '', fin: fiche.fin || '', ambassadeur: reglages.ambassadeur && base ? base.replace(/\/$/, '') + '/ambassador' : '' });
            await envoyer({ to: parrain.email, subject: m.subject, html: m.html, cle: 'invit-cadeau-' + cadeau + (regagne ? '-' + session.id : '') });
            if (connu && connu.mail) await ecrire(supabase, PREFIXE_CADEAU + cadeau, { ...fiche, mail: undefined });
        } catch (err) {
            console.error(`invitations : e-mail du cadeau ${cadeau} non envoyé :`, err.message);
            /* noté : il repart à la prochaine vente faite avec ce lien */
            if (!connu || regagne) await ecrire(supabase, PREFIXE_CADEAU + cadeau, { ...fiche, mail: 'attente' });
        }
    }
    return { code };
}

/** Page de confirmation : lien personnel de l'acheteur et soirées déjà achetées par ses amis vers le prochain cadeau ; null si coupé. */
async function pourCommande(supabase, email) {
    const reglages = await lireReglages(supabase);
    const code = codeDe(email);
    if (!reglages.actif || !code) return null;
    const { data, error } = await supabase.from('app_settings').select('value').like('key', `${PREFIXE_VENTE}${code}:%`);
    if (error) throw new Error('app_settings: ' + error.message);
    const ventes = (data || []).map(l => lireJson(l.value) || {}), total = soireesDe(ventes);
    const { faites, seuil } = avancement(await cadeauxDe(supabase, code, soireesBrutes(ventes)), reglages, total);
    return { code, seuil, faites, offertes: reglages.offertes, ambassadeur: reglages.ambassadeur && total >= reglages.seuil };
}

/** Achat d'un ami remboursé : ses soirées ne comptent plus. n = nombre retiré ; null = toutes. */
async function retirerVente(supabase, session, n = null) {
    const { data, error } = await supabase.from('app_settings').select('key, value').like('key', `${PREFIXE_VENTE}%:${session}`);
    if (error) throw new Error('app_settings: ' + error.message);
    for (const l of data || []) {
        const v = lireJson(l.value) || {}, avant = Number(v.n) || 0, apres = n === null ? 0 : Math.max(0, avant - n);
        if (apres !== avant) await ecrire(supabase, l.key, { ...v, n: apres, rendues: (Number(v.rendues) || 0) + avant - apres });
    }
}

/** Le cadeau est-il toujours dû ? Non si des amis ont été remboursés et que le compte n'y est plus. */
async function cadeauDu(supabase, cadeau) {
    if (!cadeau.parrain) return true;
    const { data, error } = await supabase.from('app_settings').select('value').like('key', `${PREFIXE_VENTE}${cadeau.parrain}:%`);
    if (error) throw new Error('app_settings: ' + error.message);
    const ventes = (data || []).map(l => lireJson(l.value) || {});
    if (!ventes.some(v => Number(v.rendues) > 0)) return true;
    return avancement(await cadeauxDe(supabase, cadeau.parrain, soireesBrutes(ventes)), await lireReglages(supabase), soireesDe(ventes)).dus >= (Number(cadeau.k) || 1);
}

/** Code tapé au paiement → définition de code promo « une soirée offerte » (une fois, pas les pass), ou null. */
async function trouverCadeau(supabase, saisi) {
    const c = String(saisi || '').trim().toUpperCase();
    if (!FORMAT_CADEAU.test(c)) return null;
    const v = await lire(supabase, PREFIXE_CADEAU + c);
    if (!v || !(await cadeauDu(supabase, v))) return null;
    /* le nombre d'entrées offertes est celui du réglage au moment où le cadeau a été gagné */
    const n = Number.isInteger(v.offertes) && v.offertes >= OFFERTES_MIN && v.offertes <= OFFERTES_MAX ? v.offertes : 1;
    const def = { code: c, actif: true, type: 'soiree', valeur: n, portee: 'tout', pass: false, max: 1, cadeau: true };
    if (typeof v.fin === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.fin)) def.fin = v.fin;
    if (v.portee === 'destinations' && Array.isArray(v.destinations) && v.destinations.length) Object.assign(def, { portee: 'destinations', destinations: v.destinations });
    if (v.portee === 'billets' && Array.isArray(v.billets) && v.billets.length) Object.assign(def, { portee: 'billets', billets: v.billets });
    return def;
}

/** Admin : liens avec ventes, soirées et cadeaux gagnés, du plus actif au moins actif. */
async function bilan(supabase) {
    const data = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', 'site:invit%').order('key'));
    const liens = new Map();
    const fiche = code => liens.get(code) || liens.set(code, { code, email: '', nom: '', ventes: 0, soirees: 0, cadeaux: 0 }).get(code);
    for (const l of data) {
        const v = lireJson(l.value) || {};
        if (l.key.startsWith(PREFIXE_VENTE)) { const f = fiche(l.key.slice(PREFIXE_VENTE.length).split(':')[0]); f.ventes++; f.soirees += Number(v.n) || 0; }
        else if (l.key.startsWith(PREFIXE_CADEAU)) { if (v.parrain) fiche(v.parrain).cadeaux++; }
        else if (l.key.startsWith(PREFIXE)) Object.assign(fiche(l.key.slice(PREFIXE.length)), { email: v.email || '', nom: v.nom || '' });
    }
    return [...liens.values()].filter(f => f.ventes > 0).sort((a, b) => b.soirees - a.soirees);
}

module.exports = { messageProgres, CLE, PREFIXE, PREFIXE_VENTE, PREFIXE_CADEAU, SEUIL_DEFAUT, SEUIL_MIN, SEUIL_MAX, OFFERTES_DEFAUT, OFFERTES_MIN, OFFERTES_MAX, VALIDITE_MAX, PORTEES, FORMAT, FORMAT_CADEAU, codeDe, cadeauDe, normaliser, lireReglages, apresPaiement, retirerVente, pourCommande, trouverCadeau, messageCadeau, bilan };
