// E-mails d'annonce : les textes (Réglages › E-mails) posés sur l'affiche (lib/affiche-mail.js), avec la photo, les dates, les prix
// en cours et les soirées de la page. Sert aux e-mails automatiques (ventes ouvertes, rappel, liste d'attente) et à Ventes › Inscrits › Écrire.
const crypto = require('crypto');
const mails = require('./emails-site');
const { affiche, themeDe, themePerso, photoMail, rang } = require('./affiche-mail');

const DOUX = 'color:inherit';
const OFFRES_MAX = 4, SOIREES_MAX = 6, SOIREES_CHOISIES = 20;
const argent = (cents, devise) => new Intl.NumberFormat('en-US', { style: 'currency', currency: String(devise || 'usd').toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

/** Adresse suivie : les paramètres passent avant l'ancre. */
function lienSuivi(base, chemin, campagne, source = 'email') {
    const [page, ancre] = String(chemin || '/').split('#');
    const u = /^https:\/\//.test(page) ? page : base.replace(/\/$/, '') + (page.startsWith('/') ? page : '/' + page);
    return `${u}${u.includes('?') ? '&' : '?'}utm_source=${source}&utm_medium=email&utm_campaign=${encodeURIComponent(campagne)}${ancre ? '#' + ancre : ''}`;
}

/** Release en vente et la suivante (son prix, jamais le stock). [] si rien ne s'achète. */
async function releases(id, dispo) {
    const d = await dispo(id).catch(() => null);
    if (!d || d.soldOut || !d.activeTier) return [];
    const tiers = d.tiers || [], i = tiers.findIndex(t => t.id === d.activeTier.id), suivante = tiers.slice(i + 1).find(t => !t.soldOut && t.amount > d.activeTier.amount);
    return [d.activeTier, suivante].filter(t => t && Number.isFinite(t.amount) && t.amount > 0);
}

/** Prix montrés pour une page qui vend : releases d'une soirée, pass d'une destination, chambres d'un séjour. */
async function offresPage(f, dispo) {
    if (!f || !f.vend) return [];
    const e = mails.echapper;
    if (f.genre === 'voyage') return f.tarifs.filter(c => c.nom && c.prix).slice(0, OFFRES_MAX).map(c => ({ nom: e(c.nom), prix: e(c.prix), note: e(c.unite) }));
    if (f.genre === 'evenement') {
        const l = await releases(f.billets[0], dispo);
        return l.map((t, i) => ({ nom: e(t.name), prix: e(argent(t.amount, t.currency)), note: i ? 'Next release' : 'On sale now' }));
    }
    const l = await Promise.all(f.passes.slice(0, OFFRES_MAX).map(async p => { const [t] = await releases(p.id, dispo); return t && { nom: e(p.nom || t.name), prix: e(argent(t.amount, t.currency)), note: `${e(t.name)}, on sale now` }; }));
    return l.filter(Boolean);
}

/** Tout ce que la page apporte à l'affiche. f : fiche (site/mail-pages.mjs) ou null.
 *  photo : '' (celle de la page), 'aucune' ou une adresse ; photos : celles du bas ; seulement : identifiants des soirées à montrer (null : toutes). */
async function visuelPage(f, { theme = 'auto', couleurs = null, photo = '', photos = [], prix = true, soirees = true, seulement = null, dispo, base, campagne = '', source }) {
    const e = mails.echapper;
    const cartes = f && soirees && f.genre === 'festival' ? f.soirees.filter(s => !seulement || seulement.includes(s.id)).map(s => ({ nom: e(s.nom), note: e(s.date), photo: photoMail(s.photo, 528, 264, base), lien: lienSuivi(base, s.lien, campagne, source) })).filter(c => c.photo).slice(0, seulement ? SOIREES_CHOISIES : SOIREES_MAX) : [];
    return {
        theme: (theme === 'perso' && themePerso(couleurs)) || themeDe(theme, { nom: f?.nom, genre: f?.genre }),
        photo: photo === 'aucune' ? '' : photoMail(photo || f?.photos[0], 1200, 600, base),
        photos: photos.map(p => photoMail(p, 1104, 552, base)).filter(Boolean),
        infos: f ? [['Dates', e(f.dates)], ['Where', e(f.lieu)]] : [],
        offres: prix ? await offresPage(f, dispo) : [],
        cartesTitre: 'The parties', cartes,
    };
}

/** { subject, html } à partir de textes { sujet, titre, intro, bouton, etiquette }. pied : HTML déjà échappé. */
function rediger(m, v, { lien = '', pied = '', extra = '', visuel = {} } = {}) {
    const h = t => mails.html(t, v, DOUX);
    return { subject: mails.texte(m.sujet, v), html: affiche({ theme: themeDe(m.theme, { nom: v.event || v.city }), ...visuel, etiquette: h(m.etiquette || ''), titre: h(m.titre), texte: h(m.intro), accroche: mails.echapper(mails.texte(m.intro, v).split('\n')[0].slice(0, 140)),
        plus: extra && rang(extra), bouton: h(m.bouton || ''), lien, pied: pied || mails.html(mails.emails().pied, v, DOUX) }) };
}

/** Empreinte d'une annonce : même contenu, même empreinte (essai obligatoire, jamais deux fois à la même personne). */
const empreinte = c => crypto.createHash('sha256').update(JSON.stringify(c)).digest('hex').slice(0, 16);

module.exports = { lienSuivi, offresPage, visuelPage, rediger, empreinte, argent };
