// Nom affiché d'une soirée (renommée dans l'admin) pour le billet, l'e-mail, Stripe et le scan.
// Le nom du catalogue reste la clé en base (stocks, listes, remboursements) : seul l'affichage change.
const { lireReglage, prechargerPrefixe } = require('./reglages-site');

/** Lecteur des réglages au format des pages (texte JSON) ; base indisponible = erreur, la page est alors ignorée. */
async function lireTexte(cle) {
    const r = await lireReglage(cle);
    if (!r.ok && r.valeur == null) throw new Error('reglage indisponible : ' + cle);
    return r.valeur == null ? null : JSON.stringify(r.valeur);
}

/** Map billet_id → nom affiché ; vide si les pages ne se lisent pas (le nom du catalogue sert alors). */
async function nomsSoirees({ lire = lireTexte } = {}) {
    try {
        await require('./site-tickets').chargerBilletsSite().catch(() => false); /* releases renommées (site:paliers) */
        /* pages en ligne lues en une requête (sinon une par page) ; un échec laisse la lecture page par page */
        if (lire === lireTexte) await prechargerPrefixe('site:page:en:');
        const { nomsAffiches } = await import('./site/contenu.mjs');
        return await nomsAffiches(lire);
    } catch (e) {
        console.error('noms des soirées non chargés :', e.message);
        return new Map();
    }
}

/** Map billet_id → lien de la soirée sur le site ; vide si les pages ne se lisent pas. */
async function liensSoirees({ lire = lireTexte } = {}) {
    try {
        const { liensSoirees: liens } = await import('./site/contenu.mjs');
        return await liens(lire);
    } catch (e) {
        console.error('liens des soirées non chargés :', e.message);
        return new Map();
    }
}

/** Pages en vente (destinations, soirées, séjours) parmi `slugs` ; lève si les pages ne se lisent pas (aucun envoi sans certitude). */
async function pagesEnVente(slugs, aujourdhui, { lire = lireTexte } = {}) {
    if (lire === lireTexte) await prechargerPrefixe('site:page:en:');
    return (await import('./site/contenu.mjs')).pagesEnVente(lire, slugs, aujourdhui);
}

/** Pages publiées à venir, telles qu'un e-mail d'annonce les montre (lib/site/mail-pages.mjs). */
async function pagesMail(options, { lire = lireTexte } = {}) {
    if (lire === lireTexte) await prechargerPrefixe('site:page:en:');
    return (await import('./site/mail-pages.mjs')).pagesMail(lire, options);
}

/** Map slug → titre des séjours publiés ; lève si les pages ne se lisent pas. */
async function sejoursPublies({ lire = lireTexte } = {}) {
    return (await import('./site/contenu.mjs')).sejours(lire);
}

/** Nom actuel d'une release (renommée dans Billets et prix) ; release inconnue (ex. pass) : le nom gardé. */
function nomRelease(billetId, releaseId, repli) {
    if (!billetId || !releaseId) return repli;
    const cat = require('./ticket-catalog');
    const t = cat.getTicketTiers(cat.getTicketDefinition(billetId)).find(x => x.id === releaseId);
    return (t && t.name) || repli;
}

function nomAffiche(noms, billetId, repli) {
    return (noms && billetId && noms.get(billetId)) || repli;
}

/** Soirée créée dans l'Admin et reportée après des ventes : date, heure et lieu d'aujourd'hui, pas ceux du jour de l'achat. */
function quandActuel(b) {
    const d = /^site_/.test((b && b.ticket_id) || '') && require('./ticket-catalog').getTicketDefinition(b.ticket_id);
    return d && d.date ? { ...b, event_date: d.date, event_time: d.time || b.event_time, event_location: d.location || b.event_location } : b;
}

/** Copies des billets avec event_name = nom affiché (selon ticket_id) et ticket_tier_name = nom actuel de la release ;
 *  les lignes reçues ne changent pas. */
function avecNomsAffiches(billets, noms) {
    return (billets || []).map(quandActuel).map(b => ({ ...b, event_name: nomAffiche(noms, b.ticket_id, b.event_name),
        ticket_tier_name: nomRelease(b.ticket_id, b.ticket_tier_id, b.ticket_tier_name) }));
}

module.exports = { lireTexte, nomsSoirees, liensSoirees, pagesEnVente, pagesMail, sejoursPublies, nomAffiche, nomRelease, quandActuel, avecNomsAffiches };
