// Habillage commun des e-mails du site (propriétaire, 2026-12-25) : bandeau foncé avec le logo, fond sable, titre fort,
// carte foncée, bouton orange pleine largeur. Tableaux et styles en ligne : lisible dans Gmail, Outlook et Apple Mail.
// Les textes viennent de Réglages › E-mails, déjà échappés par lib/emails-site ; ici, seulement la mise en page.
const { echapper } = require('./html');
const { getBaseUrl } = require('./url-site');
const { TITRE, TEXTE, CODE, tetePolices } = require('./polices-mail');
const { NUIT, teteSombre } = require('./sombre-mail');

const C = { encre: '#1A1410', sable: '#F4EDE2', papier: '#FBF7EF', orange: '#FF7A3D', doux: '#6B5B4E', clair: '#D5C8B8', trait: '#E3D7C5' };
const SITE = 'https://makenaevents.com';
/* haut d'e-mail : nuit et lumières de scène ; sans dégradé, le fond foncé seul */
const HAUT = `background-color:${C.encre};background-image:radial-gradient(circle at 8% 0%,#0B5A66,transparent 52%),radial-gradient(circle at 96% 100%,#A8480F,transparent 55%)`;

const prenom = nom => { const p = String(nom || '').trim().split(/\s+/)[0]; return p && !/^guest$/i.test(p) ? p : 'there'; };
/** Nom complet à montrer sur le billet ; rien si l'acheteur n'en a pas laissé. */
const nomConnu = nom => (/^guest$/i.test(String(nom || '').trim()) ? '' : String(nom || '').trim());

const rangee = (html, marge = '0 22px 20px') => `<tr><td style="padding:${marge}">${html}</td></tr>`;
const texte = html => rangee(`<p class="m-encre" style="margin:0;font-size:16px;line-height:1.5;color:${C.encre}">${html}</p>`);
const petit = html => rangee(`<p class="m-doux" style="margin:0;font-size:14px;line-height:1.5;color:${C.doux}">${html}</p>`);
const bouton = (lien, html, plein = true) => `<a href="${echapper(lien)}" style="display:${plein ? 'block' : 'inline-block'};background-color:${C.orange};color:${C.encre};border-radius:999px;padding:15px 22px;text-align:center;font-size:16px;font-weight:700;text-decoration:none">${html}</a>`;

/** Bloc arrondi foncé (billet) ou à la couleur d'un pass. */
const carte = (html, { fond = C.encre, encre = C.sable, image = '' } = {}) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${fond === C.encre ? 'class="m-carte" ' : ''}style="background-color:${fond};${image ? `background-image:${image};` : ''}color:${encre};border-radius:20px"><tr><td style="padding:22px">${html}</td></tr></table>`;

/** QR sur blanc avec sa marge (il doit se lire à la porte) et son code dessous. */
const qr = (src, alt, code) =>
    `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:18px auto 0;background-color:#ffffff;border-radius:16px"><tr><td align="center" style="padding:16px"><img src="${echapper(src)}" alt="${echapper(alt)}" width="200" height="200" style="display:block;width:200px;height:200px;border:0"><p style="margin:10px 0 0;${CODE};font-size:14px;font-weight:700;color:${C.encre}">${echapper(code)}</p></td></tr></table>`;

/** Un code à recopier (ambassadeur, soirée offerte). */
const blocCode = (titre, code) => rangee(carte(`<p style="margin:0;font-size:14px;text-align:center;color:${C.clair}">${titre}</p><p style="margin:6px 0 0;${CODE};font-size:28px;line-height:1.2;font-weight:700;text-align:center;letter-spacing:.06em">${echapper(code)}</p>`));

/** Carte de détails : libellé à gauche, valeur à droite. lignes : [libellé, valeur, fort?], HTML déjà échappé. */
const surtitre = html => `<p style="margin:0 0 8px;font-size:14px;font-weight:700;color:${C.orange}">${html}</p>`;
const cellule = 'padding:10px 0;border-top:1px solid #3A3029;font-size:15px;line-height:1.4;vertical-align:top';
const tableau = (titre, lignes) => rangee(carte(surtitre(titre) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${lignes.map(([a, b, fort]) =>
    `<tr><td style="${cellule};padding-right:12px;color:${C.clair}">${a}</td><td align="right" style="${cellule};color:${fort ? C.orange : C.sable};font-weight:700;overflow-wrap:anywhere">${b}</td></tr>`).join('')}</table>`));

/** Photo d'une soirée, toute la largeur ; arrondie quand elle est dans une carte. */
const image = (src, arrondi = false) => `<img src="${echapper(src)}" width="600" alt="" style="display:block;width:100%;height:auto;border:0${arrondi ? ';border-radius:12px;margin:0 0 16px' : ''}">`;
/** Liste courte à points. */
const liste = (titre, lignes) => rangee(`<p style="margin:0 0 8px;font-size:16px;line-height:1.4;font-weight:700;color:${C.encre}" class="m-encre">${titre}</p>${lignes.map(l => `<p style="margin:6px 0 0;font-size:16px;line-height:1.45;color:${C.encre}" class="m-encre">✓ ${l}</p>`).join('')}`);

/** E-mail entier. titre : HTML déjà échappé ; rangees : <tr> dans l'ordre ; pied : HTML déjà échappé. */
function page({ titre, rangees = [], pied = '', etiquette = '', photo = '', lien = '' }) {
    const base = getBaseUrl(null) || SITE;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">${tetePolices()}${teteSombre(NUIT)}</head><body class="m-fond" style="margin:0;padding:0;background-color:${C.sable}"><div class="m-fond" style="background-color:${C.sable};${TEXTE}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-encre m-papier" style="max-width:600px;margin:0 auto;background-color:${C.papier};color:${C.encre};${TEXTE}">
<tr><td align="center" style="${HAUT};padding:26px 22px 30px"><img src="${echapper(base)}/images/logo-mail.png" width="72" height="70" alt="Makena" style="display:block;border:0;color:${C.sable}">${etiquette ? `<p style="margin:16px 0 0;font-size:14px;font-weight:700;color:#FFB48C">${etiquette}</p>` : ''}<h1 style="margin:${etiquette ? 6 : 18}px 0 0;${TITRE};font-weight:800;font-size:27px;line-height:1.2;color:${C.sable}">${titre}</h1></td></tr>
${photo ? `<tr><td style="padding:0">${lien ? `<a href="${echapper(lien)}">` : ''}${image(photo)}${lien ? '</a>' : ''}</td></tr>` : ''}
${rangee('', '24px 0 0')}
${rangees.filter(Boolean).join('\n')}
${pied ? rangee(`<p class="m-doux m-trait" style="margin:0;padding-top:16px;border-top:1px solid ${C.trait};font-size:13px;line-height:1.5;color:${C.doux}">${pied}</p>`, '4px 22px 28px') : rangee('', '0 0 8px')}
</table></div></body></html>`;
}

module.exports = { C, TITRE, prenom, nomConnu, rangee, texte, petit, bouton, carte, qr, blocCode, surtitre, tableau, image, liste, page };
