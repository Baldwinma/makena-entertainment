// Affiche : l'e-mail d'annonce (ventes ouvertes, release, dernière chance, voyage, message libre). Photo, fond et couleurs du
// thème, dates et lieu en billet, prix en cours, gros bouton, soirées à voir. Tableaux et styles en ligne (Gmail, Outlook,
// Apple Mail) ; un dégradé non lu laisse la couleur pleine dessous. Tout ce qui entre ici est du texte déjà échappé.
const { echapper } = require('./html');
const { getBaseUrl } = require('./url-site');

const SITE = 'https://makenaevents.com';
const TITRE = "font-family:Unbounded,'Arial Black',Arial,sans-serif";
const TEXTE = "font-family:'DM Sans',Arial,Helvetica,sans-serif";

/* fond : autour ; papier : la carte ; bande : haut et billet (deux couleurs, la première seule si le dégradé n'est pas lu) */
const THEMES = {
    nuit: { nom: ['Nuit', 'Night'], fond: '#0B0A14', halo: '#3B1D6E', papier: '#17132A', encre: '#F7F1E8', doux: '#C9C0DA', trait: '#3A3358', bande: ['#5B2BBF', '#C2257A'], surBande: '#FFFFFF', accent: '#2FD0E3', surAccent: '#06222A' },
    soleil: { nom: ['Soleil', 'Sunshine'], fond: '#FFE3BF', halo: '#FFB35C', papier: '#FFF8EE', encre: '#2A1508', doux: '#6B4A33', trait: '#F1D6B4', bande: ['#FFA23A', '#FF7A3D'], surBande: '#2A1508', accent: '#FF7A3D', surAccent: '#2A1508' },
    ocean: { nom: ['Océan', 'Ocean'], fond: '#BFE9EE', halo: '#5CC8D6', papier: '#F5FDFD', encre: '#05262C', doux: '#36595F', trait: '#C7E5E9', bande: ['#0B6F80', '#075264'], surBande: '#FFFFFF', accent: '#FF7A3D', surAccent: '#2A1508' },
    rose: { nom: ['Rose', 'Pink'], fond: '#FFD3E4', halo: '#FF8FBC', papier: '#FFF7FA', encre: '#3A0A22', doux: '#74445A', trait: '#F6CFDF', bande: ['#C4175F', '#8E1A7A'], surBande: '#FFFFFF', accent: '#C4175F', surAccent: '#FFFFFF' },
    rouge: { nom: ['Rouge', 'Red'], fond: '#17070A', halo: '#6B0F1C', papier: '#260C11', encre: '#FFF1EC', doux: '#E2BDB6', trait: '#55222A', bande: ['#C4162F', '#7A0D1E'], surBande: '#FFFFFF', accent: '#FFB35C', surAccent: '#2A1508' },
    or: { nom: ['Or', 'Gold'], fond: '#0A0806', halo: '#4A3710', papier: '#17120A', encre: '#FBF1DA', doux: '#D2C19A', trait: '#43361C', bande: ['#F0CF7A', '#C99A2E'], surBande: '#1E1604', accent: '#E7BC52', surAccent: '#1E1604' },
    blanc: { nom: ['Tout blanc', 'All white'], fond: '#ECEAE6', halo: '#FFFFFF', papier: '#FFFFFF', encre: '#16130F', doux: '#5E574E', trait: '#E4DFD6', bande: ['#FFFFFF', '#F1ECE2'], surBande: '#16130F', accent: '#16130F', surAccent: '#FFFFFF', logo: '' },
    makena: { nom: ['Makena', 'Makena'], fond: '#F4EDE2', halo: '#FFD0AE', papier: '#FBF7EF', encre: '#1A1410', doux: '#6B5B4E', trait: '#E3D7C5', bande: ['#1A1410', '#4A2413'], surBande: '#F4EDE2', accent: '#FF7A3D', surAccent: '#1A1410', logo: '' },
};

/* logo tout blanc ou tout noir selon la bande ; en couleurs sur le blanc et le noir, où il se lit */
const logo = t => `logo-mail${t.logo ?? (t.surBande === '#FFFFFF' ? '-blanc' : '-noir')}.png`;

/** Thème choisi, ou celui que le nom de la page appelle (All White → blanc, Boat Party → océan…). */
function themeDe(choix, { nom = '', genre = '' } = {}) {
    if (Object.hasOwn(THEMES, String(choix))) return choix;
    const n = String(nom).toLowerCase();
    if (/white/.test(n)) return 'blanc';
    if (/orange|sun|brunch/.test(n)) return 'soleil';
    if (/boat|pool|beach|wet/.test(n) || genre === 'voyage') return 'ocean';
    if (/red flag|\bred\b/.test(n)) return 'rouge';
    if (/pink|r&b|rnb/.test(n)) return 'rose';
    if (/vip|gold/.test(n)) return 'or';
    return 'nuit';
}

/** Adresse d'une photo pour un e-mail : JPEG recadré (Outlook ne lit pas le WebP). Vide si l'adresse n'est pas une image du site. */
function photoMail(src, l = 1200, h = 600, base = getBaseUrl(null) || SITE) {
    const s = String(src || '').trim();
    const ok = /^\/?images\/[^?#"'<>\\]+\.(webp|jpe?g|png)$/i.test(s) && !s.includes('..') ? '/' + s.replace(/^\//, '')
        : /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/site\/[^?#"'<>\\\s]+$/i.test(s) ? s : '';
    return ok && `${base.replace(/\/$/, '')}/.netlify/images?url=${encodeURIComponent(ok)}&w=${l}&h=${h}&fit=cover&fm=jpg&q=75`;
}

const table = (dedans, style = '', plus = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${plus} style="${style}">${dedans}</table>`;
const rang = (dedans, marge = '0 24px 22px') => `<tr><td style="padding:${marge}">${dedans}</td></tr>`;
const degrade = t => `background-color:${t.bande[0]};background-image:linear-gradient(120deg,${t.bande[0]},${t.bande[1]})`;

function boutonAffiche(t, lien, html) {
    return `<a href="${echapper(lien)}" style="display:block;background-color:${t.accent};color:${t.surAccent};border-radius:999px;padding:18px 22px;text-align:center;font-size:18px;line-height:1.2;font-weight:700;text-decoration:none">${html}</a>`;
}

/* dates et lieu, comme un talon de billet */
function talon(t, infos) {
    const l = infos.filter(([, v]) => v);
    if (!l.length) return '';
    return rang(table(`<tr>${l.map(([nom, v], i) => `<td width="${Math.floor(100 / l.length)}%" style="padding:16px 18px;vertical-align:top;${i ? `border-left:2px dashed ${t.surBande}` : ''}"><p style="margin:0 0 4px;font-size:13px;color:${t.surBande}">${nom}</p><p style="margin:0;font-size:17px;line-height:1.3;font-weight:700;color:${t.surBande}">${v}</p></td>`).join('')}</tr>`,
        `${degrade(t)};border:1px solid ${t.trait};border-radius:18px`));
}

/* prix en cours, puis le suivant quand il est connu ; jamais ce qui reste en stock */
function prix(t, offres) {
    if (!offres.length) return '';
    return rang(table(offres.map((o, i) => `<tr><td style="padding:14px 0;${i ? `border-top:1px solid ${t.trait}` : ''}"><p style="margin:0;font-size:17px;line-height:1.3;font-weight:700;color:${t.encre}">${o.nom}</p>${o.note ? `<p style="margin:3px 0 0;font-size:14px;line-height:1.4;color:${t.doux}">${o.note}</p>` : ''}</td><td align="right" style="padding:14px 0 14px 12px;white-space:nowrap;vertical-align:top;${i ? `border-top:1px solid ${t.trait};` : ''}${TITRE};font-size:20px;line-height:1.2;font-weight:800;color:${t.encre}">${o.prix}</td></tr>`).join('')));
}

/* deux soirées par ligne, photo cliquable */
function vignettes(t, titre, cartes) {
    if (!cartes.length) return '';
    const une = c => `<td width="50%" style="padding:0 6px 18px;vertical-align:top"><a href="${echapper(c.lien)}" style="color:${t.encre};text-decoration:none"><img src="${echapper(c.photo)}" width="264" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:14px"><span style="display:block;padding-top:8px;font-size:15px;line-height:1.3;font-weight:700">${c.nom}</span><span style="display:block;font-size:14px;line-height:1.4;color:${t.doux}">${c.note}</span></a></td>`;
    const lignes = [];
    for (let i = 0; i < cartes.length; i += 2) lignes.push(`<tr>${une(cartes[i])}${cartes[i + 1] ? une(cartes[i + 1]) : '<td width="50%"></td>'}</tr>`);
    return rang(`<p style="margin:0;${TITRE};font-size:18px;line-height:1.3;font-weight:800;color:${t.encre}">${titre}</p>`, '4px 24px 14px') + rang(table(lignes.join('')), '0 18px 4px');
}

/** E-mail entier. titre, etiquette, texte, infos, offres, bouton, pied : HTML déjà échappé ; photo, lien : adresses.
 *  plus : rangées <tr> ajoutées après le texte ; apresBouton : après le bouton. */
function affiche({ theme = 'nuit', etiquette = '', titre, photo = '', texte = '', infos = [], offres = [], plus = '', bouton = '', lien = '', apresBouton = '', cartesTitre = '', cartes = [], pied = '', accroche = '' }) {
    const t = THEMES[theme] || THEMES.nuit, base = (getBaseUrl(null) || SITE).replace(/\/$/, '');
    const visuel = photo ? `<tr><td style="padding:0">${lien ? `<a href="${echapper(lien)}">` : ''}<img src="${echapper(photo)}" width="600" alt="" style="display:block;width:100%;height:auto;border:0">${lien ? '</a>' : ''}</td></tr>` : '';
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head><body style="margin:0;padding:0;background-color:${t.fond}">
${accroche ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${accroche}</div>` : ''}${table(`<tr><td align="center" style="padding:20px 10px 28px">${table(`<tr><td align="center" style="${degrade(t)};padding:18px"><img src="${echapper(base)}/images/${logo(t)}" width="72" height="70" alt="Makena" style="display:block;border:0;color:${t.surBande}"></td></tr>
${visuel}
${rang(`${etiquette ? `<p style="margin:0 0 14px"><span style="display:inline-block;${degrade(t)};border:1px solid ${t.trait};color:${t.surBande};border-radius:999px;padding:7px 14px;font-size:14px;line-height:1.2;font-weight:700">${etiquette}</span></p>` : ''}<h1 style="margin:0;${TITRE};font-weight:800;font-size:32px;line-height:1.12;letter-spacing:-.01em;color:${t.encre}">${titre}</h1>`, '26px 24px 18px')}
${talon(t, infos)}
${texte ? rang(`<p style="margin:0;font-size:17px;line-height:1.55;color:${t.encre}">${texte}</p>`) : ''}
${plus}${prix(t, offres)}
${lien && bouton ? rang(boutonAffiche(t, lien, bouton), '2px 24px 26px') : ''}
${apresBouton}${vignettes(t, cartesTitre, cartes)}
${pied ? rang(`<p style="margin:0;padding-top:16px;border-top:1px solid ${t.trait};font-size:13px;line-height:1.5;color:${t.doux}">${pied}</p>`, '4px 24px 26px') : ''}`,
        `max-width:600px;margin:0 auto;background-color:${t.papier};color:${t.encre};border-radius:26px;overflow:hidden;${TEXTE}`)}</td></tr>`,
        `background-color:${t.fond};background-image:radial-gradient(circle at 12% 4%,${t.halo},transparent 46%),radial-gradient(circle at 92% 62%,${t.halo},transparent 42%);${TEXTE}`)}</body></html>`;
}

module.exports = { THEMES, themeDe, photoMail, affiche, boutonAffiche, rang };
