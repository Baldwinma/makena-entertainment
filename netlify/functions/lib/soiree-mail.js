// La soirée dans un e-mail : sa photo en haut et une carte de détails (date, heure, lieu avec plan, tenue, artistes).
// Tout vient des pages du site : changer la page change l'e-mail. Pages lentes ou illisibles : l'e-mail part sans, jamais en retard.
const { echapper } = require('./html');
const { getBaseUrl } = require('./url-site');
const { lireTexte } = require('./noms-soirees');
const { prechargerPrefixe } = require('./reglages-site');
const { photoEntiere } = require('./forme-photo');

const SITE = 'https://makenaevents.com', LARGEUR = 1200, DELAI_MS = 4000;

/** Map billet_id → fiche (lib/site/mail-pages.mjs) ; vide en cas de panne ou après DELAI_MS. */
async function fichesSoirees({ lire = lireTexte } = {}) {
    let minuterie;
    const lecture = (async () => {
        if (lire === lireTexte) await prechargerPrefixe('site:page:en:');
        return (await import('./site/mail-pages.mjs')).fichesSoirees(lire);
    })();
    try {
        return await Promise.race([lecture, new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('trop long')), DELAI_MS); })]);
    } catch (e) {
        lecture.catch(() => {});
        console.error('fiches des soirées non chargées :', e && e.message);
        return new Map();
    } finally { clearTimeout(minuterie); }
}

/** Adresse de la photo prête pour l'e-mail ; '' si la soirée n'en a pas. */
const photoSoiree = async (f, lire) => (f && f.photo ? (await photoEntiere(f.photo, LARGEUR, getBaseUrl(null) || SITE, lire)).src : '');

const plan = lieu => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lieu)}`;
/** Lignes de la carte de détails : [libellé, HTML échappé] ; une information inconnue n'a pas de ligne. repli : date, heure et lieu du billet. */
function lignesSoiree(f, repli = {}) {
    const lieu = (f && f.lieu) || repli.venue || '', adresse = (f && f.adresse) || '', ou = [lieu, adresse].filter(Boolean).join(', ');
    return [
        ['Date', echapper((f && f.date) || repli.date || '')],
        ['Time', echapper((f && f.heure) || repli.time || '')],
        ['Where', ou && `${echapper(lieu || adresse)}${lieu && adresse ? `<br><span style="font-weight:400">${echapper(adresse)}</span>` : ''}<br><a href="${echapper(plan(ou))}" style="color:inherit">Open the map</a>`],
        ['Dress code', echapper((f && f.tenue) || '')],
        ['Line-up', echapper(((f && f.artistes) || []).join(', '))],
    ].filter(([, v]) => v);
}

/** { photo, details } d'une soirée pour un e-mail de groupe ou de rappel. */
async function soireeMail(billetId, { fiches = fichesSoirees, repli, lire } = {}) {
    const f = (await fiches()).get(billetId);
    return { photo: await photoSoiree(f, lire), details: lignesSoiree(f, repli) };
}

module.exports = { fichesSoirees, photoSoiree, lignesSoiree, soireeMail };
