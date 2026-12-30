// Polices des e-mails : celles du site (Unbounded pour les titres, DM Sans pour les textes, DM Mono pour les codes).
// Une messagerie qui refuse les polices chargées (Gmail) prend la suivante de la liste : Google Sans, la plus proche, puis Arial.
const { getBaseUrl } = require('./url-site');
const { NUIT, teteSombre } = require('./sombre-mail');

const SITE = 'https://makenaevents.com', DOSSIER = '/assets/socle/polices/';
const TITRE = "font-family:Unbounded,'Google Sans','Arial Black',Arial,sans-serif";
const TEXTE = "font-family:'DM Sans','Google Sans',Roboto,Arial,Helvetica,sans-serif";
const CODE = "font-family:'DM Mono','Roboto Mono',Menlo,Consolas,monospace";

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const ETENDU = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0';
/* famille, graisses, fichier ; le latin étendu (noms polonais, turcs…) ne se charge que s'il sert */
const FICHIERS = [['Unbounded', '500 700', 'unbounded-500-700'], ['DM Sans', '400 700', 'dm-sans-400-700'], ['DM Mono', '400', 'dm-mono-400'], ['DM Mono', '500', 'dm-mono-500']];

/** À mettre dans le <head> de chaque e-mail. Outlook pour Windows ne lit pas « @media screen » : sans cela il mettrait du Times. */
function tetePolices() {
    const base = (getBaseUrl(null) || SITE).replace(/\/$/, '') + DOSSIER;
    const face = ([famille, graisse, fichier], suite, plage) => `@font-face{font-family:'${famille}';font-style:normal;font-weight:${graisse};font-display:swap;src:url(${base}${fichier}-${suite}.woff2) format('woff2');unicode-range:${plage}}`;
    return `<style>@media screen{${FICHIERS.map(f => face(f, 'latin-ext', ETENDU) + face(f, 'latin', LATIN)).join('')}}</style>`
        + '<!--[if mso]><style>body,table,td,p,h1,h2,a,span,div{font-family:Arial,Helvetica,sans-serif !important}</style><![endif]-->';
}

/** E-mail court pour l'équipe : titre et contenu en HTML déjà échappé. */
const simple = (titre, html) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">${tetePolices()}${teteSombre(NUIT)}</head><body class="m-papier" style="margin:0;padding:16px"><div class="m-encre" style="${TEXTE};color:#1A1410;line-height:1.6;max-width:600px"><h2 style="margin:0 0 4px;${TITRE};font-size:22px;line-height:1.25">${titre}</h2>${html}</div></body></html>`;

module.exports = { TITRE, TEXTE, CODE, tetePolices, simple };
