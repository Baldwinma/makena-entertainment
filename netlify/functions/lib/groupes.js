// Paiement groupé : un lien par ami. Le groupe vit dans une ligne app_settings « site:groupe:<id> » (pas de table).
// Chaque personne a sa place bloquée dans event_ticket_reservations (stripe_session_id « grp_<id>_<n> », 1 place,
// expire au délai) : c'est cette ligne qui dit si la part est payée (paid), en attente (pending) ou rendue (expirée).
// Règle de la maison : l'argent encaissé reste encaissé. Une part non payée au délai est remise en vente,
// les parts payées gardent leur billet.
const crypto = require('crypto');
const mails = require('./emails-site');
const gab = require('./gabarit-mail');
const { soireeMail } = require('./soiree-mail');
const { envoyerResend } = require('./echeances');
const { nomsSoirees, nomAffiche } = require('./noms-soirees');
const { LIEN } = require('./avis');
const { parPaquets } = require('./commande-multiple');

const PREFIXE = 'site:groupe:';
const DELAI_H = 48;
const RAPPEL_H = 24;
const PROLONGE_H = 24, PROLONGE_MAX_H = 168; // « + 24 h » de l'équipe, 7 jours au plus après la création
const MAX_PERSONNES = 10;
const MAX_LIGNES = 30; /* amis retirés compris : pas d'ajouts et de retraits sans fin */
const ID = /^[a-f0-9]{12}$/;
const JETON = /^[A-Za-z0-9_-]{16,40}$/;

/* le prénom part dans l'objet d'un e-mail signé MAKENA, vers des adresses choisies par l'organisateur : ni lien ni caractère caché */
const nomSuspect = nom => /[\p{Cc}\p{Cf}@/\\]/u.test(String(nom || '')) || LIEN.test(String(nom || ''));
const PART_MAX = 0.5; /* places de groupe non payées : la moitié de la soirée au plus, l'autre moitié se vend toujours */

/** Ce qui empêche un nouveau groupe de `n` places : 'deja' (cet organisateur a un groupe dont il n'a pas payé sa part),
    'plein' (trop de places bloquées sans paiement sur cette soirée) ou null. */
async function refusNouveau(supabase, { ticketId, email, n, capacite }, maintenant = new Date().toISOString()) {
    const { data, error } = await supabase.from('event_ticket_reservations').select('stripe_session_id, quantity')
        .eq('ticket_id', ticketId).eq('status', 'pending').gt('expires_at', maintenant).like('stripe_session_id', 'grp_%');
    if (error) throw new Error('event_ticket_reservations: ' + error.message);
    const lignes = data || [];
    const ids = lignes.filter(l => /_0$/.test(l.stripe_session_id)).map(l => l.stripe_session_id.slice(4, -2)); /* part de l'organisateur pas payée */
    const fiches = await parPaquets(ids.map(id => PREFIXE + id), async lot => {
        const r = await supabase.from('app_settings').select('value').in('key', lot);
        if (r.error) throw new Error('app_settings: ' + r.error.message);
        return r.data || [];
    });
    for (const f of fiches) {
        let g = null;
        try { g = JSON.parse(f.value); } catch { /* fiche illisible : ignorée */ }
        if (g && !g.annule && !g.clos && g.parts && g.parts[0] && g.parts[0].email === email) return 'deja';
    }
    const bloquees = lignes.reduce((s, l) => s + (Number(l.quantity) || 1), 0);
    return capacite !== null && bloquees + n > Math.max(MAX_PERSONNES, Math.floor(capacite * PART_MAX)) ? 'plein' : null;
}

const nouvelId = () => crypto.randomBytes(6).toString('hex');
const nouveauJeton = () => crypto.randomBytes(16).toString('base64url');
const resaId = (id, k) => `grp_${id}_${k}`;
const lienPart = (base, g, k) => `${base}/groupe?g=${g.id}&t=${g.parts[k].t}`;

async function lire(supabase, id) {
    if (!ID.test(String(id || ''))) return null;
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', PREFIXE + id).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    if (!data) return null;
    let g;
    try { g = JSON.parse(data.value); } catch { return null; }
    return avecNomActuel(g, await nomsSoirees());
}

/** Copie du groupe avec le nom actuel de la soirée (renommée sur le site après la création du groupe). */
function avecNomActuel(g, noms) {
    return g && typeof g === 'object' ? { ...g, nomSoiree: nomAffiche(noms, g.ticketId, g.nomSoiree) } : g;
}

async function ecrire(supabase, g) {
    const { error } = await supabase.from('app_settings').upsert({ key: PREFIXE + g.id, value: JSON.stringify(g) }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}

/** Statut de chaque part, lu sur sa réservation : 'paid', 'pending' (encore bloquée) ou 'libre' (délai passé). */
async function statuts(supabase, g, maintenant) {
    return (await statutsDe(supabase, [g], maintenant)).get(g.id);
}

/** Même chose pour plusieurs groupes, en lectures groupées : Map(id du groupe → statuts de ses parts). */
async function statutsDe(supabase, groupes, maintenant = new Date().toISOString()) {
    const lignes = await parPaquets(groupes.flatMap(g => g.parts.map((_, k) => resaId(g.id, k))), async ids => {
        const { data, error } = await supabase.from('event_ticket_reservations').select('stripe_session_id, status, expires_at').in('stripe_session_id', ids);
        if (error) throw new Error('event_ticket_reservations: ' + error.message);
        return data || [];
    });
    const parId = new Map(lignes.map(l => [l.stripe_session_id, l]));
    const statut = l => (l && l.status === 'paid' ? 'paid' : l && l.status === 'pending' && l.expires_at > maintenant ? 'pending' : 'libre');
    return new Map(groupes.map(g => [g.id, g.parts.map((_, k) => statut(parId.get(resaId(g.id, k))))]));
}

const STATUT = { paid: 'paye', pending: 'attente', libre: 'libere' };

/** Ce que voit la personne au jeton `t` : prénoms et statuts ; l'organisateur (part 0) voit aussi les jetons pour payer à la place d'un ami. */
function vuePublique(g, t, etats) {
    const moi = JETON.test(String(t || '')) ? g.parts.findIndex(p => p.t === t) : -1;
    if (moi < 0) return null;
    const organisateur = moi === 0;
    return {
        groupe: g.id, ticketId: g.ticketId, nomSoiree: g.nomSoiree, montant: g.montant, devise: g.devise, expire: g.expire, moi, organisateur,
        ...(g.annule ? { annule: g.annule } : {}),
        parts: g.parts.map((p, k) => ({ nom: p.nom, statut: STATUT[etats[k]] || 'libere', ...(p.retire ? { retire: true } : {}), ...(organisateur && k ? { t: p.t } : {}) })),
    };
}

/** Remet en vente tout de suite les places encore bloquées (non payées) des parts `ks` : leur réservation expire maintenant.
    Une part payée n'est jamais touchée (filtre status = pending). */
async function liberer(supabase, g, ks, maintenant = new Date().toISOString()) {
    if (!ks.length) return;
    const { error } = await supabase.from('event_ticket_reservations').update({ expires_at: maintenant, updated_at: maintenant })
        .in('stripe_session_id', ks.map(k => resaId(g.id, k))).eq('status', 'pending');
    if (error) throw new Error('event_ticket_reservations: ' + error.message);
}

/** Page de paiement Stripe ouverte pour une part (clé écrite par groupe-payer). */
const cleSession = (id, k) => `site:groupe-session:${id}_${k}`;

/** Ferme les pages de paiement encore ouvertes des parts `ks` (place retirée) : un ami ne peut plus payer une place rendue.
    Rend les parts déjà payées chez Stripe, à ne pas libérer. Panne : exception, rien n'est libéré. */
async function fermerPaiements(supabase, g, ks, creer = () => require('./stripe').creerStripe()) {
    if (!ks.length) return [];
    const { data, error } = await supabase.from('app_settings').select('key, value').in('key', ks.map(k => cleSession(g.id, k)));
    if (error) throw new Error('app_settings: ' + error.message);
    const stripe = (data || []).length ? creer() : null, payees = [];
    for (const k of ks) {
        const l = (data || []).find(x => x.key === cleSession(g.id, k));
        if (!l || !l.value) continue;
        const s = await stripe.checkout.sessions.retrieve(l.value);
        if (s && s.status === 'open') await stripe.checkout.sessions.expire(s.id);
        else if (s && (s.status === 'complete' || s.payment_status === 'paid')) payees.push(k);
    }
    return payees;
}

/** Les groupes de la même équipe (mêmes personnes, autres soirées) vus par la personne au jeton `t` :
    pour chaque soirée, SON propre lien (part au même e-mail, non retirée), le nombre de parts payées.
    Jamais d'e-mail ni le jeton d'un autre. Rend [] si le groupe n'a pas d'équipe. */
async function equipe(supabase, g, t) {
    const ids = Array.isArray(g.equipe) ? g.equipe.filter(id => ID.test(id) && id !== g.id) : [];
    const moi = g.parts.find(p => p.t === t);
    if (!ids.length || !moi) return [];
    const mail = String(moi.email || '').toLowerCase();
    const autres = await Promise.all(ids.map(id => lire(supabase, id).catch(() => null)));
    const liste = [];
    for (const x of [g, ...autres]) {
        if (!x || !Array.isArray(x.parts)) continue;
        const k = x.id === g.id ? x.parts.indexOf(moi) : x.parts.findIndex(p => !p.retire && String(p.email || '').toLowerCase() === mail);
        if (k < 0) continue;
        const etats = await statuts(supabase, x).catch(() => null);
        const actives = x.parts.map((p, i) => i).filter(i => !x.parts[i].retire);
        liste.push({
            nomSoiree: x.nomSoiree, cree: x.cree || '', lien: `/groupe?g=${x.id}&t=${x.parts[k].t}`, total: actives.length,
            payes: etats ? actives.filter(i => etats[i] === 'paid').length : 0, ...(x.annule ? { annule: true } : {}), ...(x.id === g.id ? { actuel: true } : {}),
        });
    }
    return liste.length > 1 ? liste.sort((a, b) => (a.cree < b.cree ? -1 : a.cree > b.cree ? 1 : 0)).map(({ cree, ...e }) => e) : [];
}

/** Relie le nouveau groupe `g` à toute l'équipe du groupe `src` (les deux sens). Un échec n'annule rien : le groupe existe déjà. */
async function relier(supabase, src, g) {
    const membres = [...new Set([...(src.equipe || []), src.id])].filter(id => ID.test(id) && id !== g.id);
    await ecrire(supabase, { ...g, equipe: membres });
    for (const id of membres) {
        try {
            const x = id === src.id ? src : await lire(supabase, id);
            if (!x) continue;
            const brut = { ...x, equipe: [...new Set([...(x.equipe || []), ...membres, g.id])].filter(i => i !== x.id) };
            await ecrire(supabase, brut);
        } catch (e) { console.error('groupe: crew link not saved', id, e && e.message); }
    }
}

/** Nouveau délai (+ 24 h), ou null : 7 jours au plus après la création, et jamais après le jour de la soirée. */
function delaiProlonge(g, jourSoiree) {
    const n = Date.parse(g.expire) + PROLONGE_H * 3600e3, cree = Date.parse(g.cree);
    if (!Number.isFinite(n) || (Number.isFinite(cree) && n > cree + PROLONGE_MAX_H * 3600e3)) return null;
    const soiree = Date.parse(jourSoiree || '');
    return Number.isFinite(soiree) && n > soiree ? null : new Date(n).toISOString();
}

/** Pousse le délai : les places encore bloquées d'abord, puis le groupe (le rappel automatique repart pour le nouveau délai). */
async function prolonger(supabase, g, expire, maintenant = new Date().toISOString()) {
    const { error } = await supabase.from('event_ticket_reservations').update({ expires_at: expire, updated_at: maintenant })
        .in('stripe_session_id', g.parts.map((_, k) => resaId(g.id, k))).eq('status', 'pending').gt('expires_at', maintenant);
    if (error) throw new Error('event_ticket_reservations: ' + error.message);
    const n = { ...g, expire, rappel: false, rappeles: [] };
    await ecrire(supabase, n);
    return n;
}

const prix = (cents, devise) => new Intl.NumberFormat('en-US', { style: 'currency', currency: String(devise || 'usd').toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
const dateLimite = iso => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });

/** E-mail du modèle `type` (Réglages › E-mails) avec un bouton vers `lien`. Un modèle avec un thème passe en affiche (visuel : photo, prix, dates). */
function message(type, v, lien, extra = '', pied = '', visuel = {}) {
    const m = mails.emails()[type];
    if (m.theme) return require('./annonce-mail').rediger(m, v, { lien, extra, pied, visuel });
    const G = 'color:inherit';
    const html = gab.page({ titre: mails.html(m.titre, v, G), photo: m.photo ? visuel.photo : '', lien, rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        visuel.details?.length && gab.tableau(mails.echapper(v.event), visuel.details),
        extra && gab.rangee(gab.carte(extra)),
        lien && gab.rangee(gab.bouton(lien, mails.html(m.bouton, v, G))),
    ], pied: pied || mails.html(mails.emails().pied, v, G) });
    return { subject: mails.texte(m.sujet, v), html };
}

/** Personnes du groupe, sans les amis retirés. */
const actives = g => g.parts.filter(p => !p.retire);
const valeurs = (g, k) => ({ name: g.parts[k].nom, organizer: g.parts[0].nom, event: g.nomSoiree, amount: prix(g.montant, g.devise), deadline: dateLimite(g.expire), count: String(actives(g).length) });

/** Invitations : chaque ami reçoit son lien, l'organisateur le sien. Rend le nombre d'e-mails refusés (jamais d'exception). */
async function inviter(g, base, envoyer = envoyerResend) {
    await mails.chargerEmails().catch(() => false);
    const visuel = await soireeMail(g.ticketId);
    let rates = 0;
    for (let k = 0; k < g.parts.length; k++) {
        const m = message(k ? 'groupe_invite' : 'groupe_orga', valeurs(g, k), lienPart(base, g, k), '', '', visuel);
        try { await envoyer({ to: g.parts[k].email, ...m, cle: `groupe-${g.id}-${k}` }); }
        catch (e) { rates++; console.error('groupe: invitation not sent', g.id, k, e && e.message); }
    }
    return rates;
}

module.exports = { nomSuspect, refusNouveau, actives, cleSession, fermerPaiements, liberer, delaiProlonge, prolonger, PREFIXE, DELAI_H, RAPPEL_H, MAX_PERSONNES, MAX_LIGNES, ID, JETON, nouvelId, nouveauJeton, resaId, lienPart, lire, avecNomActuel, ecrire, equipe, relier, statuts, statutsDe, vuePublique, message, valeurs, inviter, prix, dateLimite };
