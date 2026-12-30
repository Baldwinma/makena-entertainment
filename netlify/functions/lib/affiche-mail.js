// Affiche : l'e-mail d'annonce (ventes ouvertes, release, dernière chance, voyage, message libre). Photo, fond et couleurs du
// thème, dates et lieu en billet, prix en cours, gros bouton, soirées à voir. Tableaux et styles en ligne (Gmail, Outlook,
// Apple Mail) ; un dégradé non lu laisse la couleur pleine dessous. Tout ce qui entre ici est du texte déjà échappé.
const { echapper } = require('./html');
const { getBaseUrl } = require('./url-site');
const { TITRE, TEXTE, tetePolices } = require('./polices-mail');
const { teteSombre } = require('./sombre-mail');

const SITE = 'https://makenaevents.com';

/* couleurs du logo et du site (orange, turquoise, noir chaud, sable, or) : jamais de violet ni de rose-violet, demande du propriétaire.
   fond : autour ; papier : la carte ; bande : haut et billet (deux couleurs, la première seule si le dégradé n'est pas lu) */
const THEMES = {
    nuit: { nom: ['Nuit', 'Night'], fond: '#0C0A08', halo: '#0B4A55', papier: '#1A1410', encre: '#F7F1E8', doux: '#D5C8B8', trait: '#3A3029', bande: ['#FF9A3D', '#F4622F'], surBande: '#1A1410', accent: '#2FD0E3', surAccent: '#06222A' },
    soleil: { nom: ['Soleil', 'Sunshine'], fond: '#FFE3BF', halo: '#FFB35C', papier: '#FFF8EE', encre: '#2A1508', doux: '#6B4A33', trait: '#F1D6B4', bande: ['#FFA23A', '#FF7A3D'], surBande: '#2A1508', accent: '#FF7A3D', surAccent: '#2A1508' },
    ocean: { nom: ['Océan', 'Ocean'], fond: '#BFE9EE', halo: '#5CC8D6', papier: '#F5FDFD', encre: '#05262C', doux: '#36595F', trait: '#C7E5E9', bande: ['#0B6F80', '#075264'], surBande: '#FFFFFF', accent: '#FF7A3D', surAccent: '#2A1508' },
    rouge: { nom: ['Rouge', 'Red'], fond: '#17070A', halo: '#6B0F1C', papier: '#260C11', encre: '#FFF1EC', doux: '#E2BDB6', trait: '#55222A', bande: ['#C4162F', '#7A0D1E'], surBande: '#FFFFFF', accent: '#FFB35C', surAccent: '#2A1508' },
    or: { nom: ['Or', 'Gold'], fond: '#0A0806', halo: '#4A3710', papier: '#17120A', encre: '#FBF1DA', doux: '#D2C19A', trait: '#43361C', bande: ['#F0CF7A', '#C99A2E'], surBande: '#1E1604', accent: '#E7BC52', surAccent: '#1E1604' },
    blanc: { nom: ['Tout blanc', 'All white'], fond: '#ECEAE6', halo: '#FFFFFF', papier: '#FFFFFF', encre: '#16130F', doux: '#5E574E', trait: '#E4DFD6', bande: ['#FFFFFF', '#F1ECE2'], surBande: '#16130F', accent: '#16130F', surAccent: '#FFFFFF', logo: '' },
    /* les couleurs du thème sombre du site (socle.css, --h-*), sans son rose */
    noir: { nom: ['Tout noir', 'All black'], fond: '#000000', halo: '#0C2B2A', papier: '#121212', encre: '#F3EBDD', doux: '#B6A798', trait: '#33302C', bande: ['#1C1C1C', '#0A0A0A'], surBande: '#F3EBDD', accent: '#2FC6C0', surAccent: '#041214', logo: '' },
    makena: { nom: ['Makena', 'Makena'], fond: '#F4EDE2', halo: '#FFD0AE', papier: '#FBF7EF', encre: '#1A1410', doux: '#6B5B4E', trait: '#E3D7C5', bande: ['#1A1410', '#4A2413'], surBande: '#F4EDE2', accent: '#FF7A3D', surAccent: '#1A1410', logo: '' },
};

/* les mêmes thèmes quand le téléphone est en mode sombre ; ceux qui sont déjà foncés ne changent pas */
const SOMBRES = {
    soleil: { fond: '#140A04', halo: '#5A2C0C', papier: '#24150B', encre: '#FFF1E0', doux: '#DDBE9F', trait: '#4A2F1C' },
    ocean: { fond: '#03181C', halo: '#0B4A55', papier: '#08262C', encre: '#EAFBFC', doux: '#A9CDD2', trait: '#1D444B' },
    blanc: { fond: '#0B0A09', halo: '#26221D', papier: '#161412', encre: '#FAF7F2', doux: '#BDB5A9', trait: '#3A342D', bande: ['#2A2620', '#1C1916'], surBande: '#FAF7F2', accent: '#FAF7F2', surAccent: '#161412' },
    makena: { fond: '#0C0A08', halo: '#4A2413', papier: '#1A1410', encre: '#F7F1E8', doux: '#D5C8B8', trait: '#3A3029' },
};

/* logo tout blanc ou tout noir selon la bande ; en couleurs sur le blanc et le noir, où il se lit */
const logo = t => `logo-mail${t.logo ?? (t.surBande === '#FFFFFF' ? '-blanc' : '-noir')}.png`;

/* couleurs choisies par l'équipe : on ne choisit que quatre fonds, les textes posés dessus sont calculés pour rester lisibles */
const COULEUR = /^#[0-9a-f]{6}$/i, CHOIX_COULEURS = ['fond', 'papier', 'bande', 'accent'];
const canaux = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const clarte = h => { const [r, g, b] = canaux(h).map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [clarte(a), clarte(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const melange = (a, b, p) => { const [x, y] = [canaux(a), canaux(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * p).toString(16).padStart(2, '0')).join('').toUpperCase(); };
/* le noir chaud ou le blanc de la marque, sinon le noir pur (un des trois passe toujours 4,5) */
const lisible = fond => ['#1A1410', '#FFFFFF', '#000000'].find(c => contraste(c, fond) >= 4.5);

/** Quatre couleurs → thème complet, ou null si l'une manque. */
function themePerso(c) {
    if (!c || CHOIX_COULEURS.some(k => !COULEUR.test(String(c[k] || '')))) return null;
    const { fond, papier, bande, accent } = Object.fromEntries(CHOIX_COULEURS.map(k => [k, c[k].toUpperCase()])), encre = lisible(papier), surBande = lisible(bande), doux = melange(encre, papier, 0.25);
    return { fond, papier, accent, encre, surBande, surAccent: lisible(accent), halo: melange(fond, accent, 0.35), doux: contraste(doux, papier) >= 4.5 ? doux : encre, trait: melange(papier, encre, 0.16),
        bande: [bande, melange(bande, surBande === '#FFFFFF' ? '#000000' : '#FFFFFF', 0.16)] };
}

/** Couleurs du mode sombre d'un thème, ou null s'il est déjà foncé. Couleurs à soi : les fonds sont assombris, bande et boutons gardés. */
function sombre(t) {
    const connu = Object.keys(SOMBRES).find(k => THEMES[k] === t);
    if (connu) return SOMBRES[connu];
    if (clarte(t.papier) < 0.18 && clarte(t.fond) < 0.18) return null;
    const papier = melange(t.papier, '#14110F', 0.88), encre = lisible(papier);
    return { fond: melange(t.fond, '#0A0806', 0.92), halo: melange(t.halo, '#0A0806', 0.7), papier, encre, doux: melange(encre, papier, 0.25), trait: melange(papier, encre, 0.2) };
}

/** Thème choisi, ou celui que le nom de la page appelle (All White → blanc, Boat Party → océan…). */
function themeDe(choix, { nom = '', genre = '' } = {}) {
    if (Object.hasOwn(THEMES, String(choix))) return choix;
    const n = String(nom).toLowerCase();
    if (/white/.test(n)) return 'blanc';
    if (/all black|black (party|night)/.test(n)) return 'noir';
    if (/orange|sun|brunch/.test(n)) return 'soleil';
    if (/boat|pool|beach|wet/.test(n) || genre === 'voyage') return 'ocean';
    if (/red flag|\bred\b/.test(n)) return 'rouge';
    if (/vip|gold/.test(n)) return 'or';
    return 'nuit';
}

/** Adresse d'une photo pour un e-mail : JPEG (Outlook ne lit pas le WebP), recadré en l × h, ou entier si h vaut 0. Vide si l'adresse n'est pas une image du site. */
function photoMail(src, l = 1200, h = 600, base = getBaseUrl(null) || SITE) {
    const s = String(src || '').trim();
    const ok = /^\/?images\/[^?#"'<>\\]+\.(webp|jpe?g|png)$/i.test(s) && !s.includes('..') ? '/' + s.replace(/^\//, '')
        : /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/site\/[^?#"'<>\\\s]+$/i.test(s) ? s : '';
    return ok && `${base.replace(/\/$/, '')}/.netlify/images?url=${encodeURIComponent(ok)}&w=${l}${h ? `&h=${h}&fit=cover` : ''}&fm=jpg&q=75`;
}

const table = (dedans, style = '', plus = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${plus} style="${style}">${dedans}</table>`;
const rang = (dedans, marge = '0 24px 22px') => `<tr><td style="padding:${marge}">${dedans}</td></tr>`;
const degrade = t => `background-color:${t.bande[0]};background-image:linear-gradient(120deg,${t.bande[0]},${t.bande[1]})`;

function boutonAffiche(t, lien, html) {
    return `<a href="${echapper(lien)}" class="m-bouton" style="display:block;background-color:${t.accent};color:${t.surAccent};border-radius:999px;padding:18px 22px;text-align:center;font-size:18px;line-height:1.2;font-weight:700;text-decoration:none">${html}</a>`;
}

/* dates et lieu, comme un talon de billet */
function talon(t, infos) {
    const l = infos.filter(([, v]) => v);
    if (!l.length) return '';
    return rang(table(`<tr>${l.map(([nom, v], i) => `<td width="${Math.floor(100 / l.length)}%" class="m-surbande" style="padding:16px 18px;vertical-align:top;${i ? `border-left:2px dashed ${t.surBande}` : ''}"><p class="m-surbande" style="margin:0 0 4px;font-size:13px;color:${t.surBande}">${nom}</p><p class="m-surbande" style="margin:0;font-size:17px;line-height:1.3;font-weight:700;color:${t.surBande}">${v}</p></td>`).join('')}</tr>`,
        `${degrade(t)};border:1px solid ${t.trait};border-radius:18px`, 'class="m-bande m-trait"'));
}

/* prix en cours, puis le suivant quand il est connu ; jamais ce qui reste en stock */
function prix(t, offres) {
    if (!offres.length) return '';
    return rang(table(offres.map((o, i) => `<tr><td class="m-trait" style="padding:14px 0;${i ? `border-top:1px solid ${t.trait}` : ''}"><p class="m-encre" style="margin:0;font-size:17px;line-height:1.3;font-weight:700;color:${t.encre}">${o.nom}</p>${o.note ? `<p class="m-doux" style="margin:3px 0 0;font-size:14px;line-height:1.4;color:${t.doux}">${o.note}</p>` : ''}</td><td align="right" class="m-encre m-trait" style="padding:14px 0 14px 12px;white-space:nowrap;vertical-align:top;${i ? `border-top:1px solid ${t.trait};` : ''}${TITRE};font-size:20px;line-height:1.2;font-weight:800;color:${t.encre}">${o.prix}</td></tr>`).join('')));
}

/* deux soirées par ligne, photo cliquable ; une couverture en bandeau (avec son titre) prend toute la ligne */
function vignettes(t, titre, cartes) {
    if (!cartes.length) return '';
    const une = (c, seule) => `<td ${seule ? 'colspan="2"' : 'width="50%"'} style="padding:0 6px 18px;vertical-align:top"><a href="${echapper(c.lien)}" class="m-encre" style="color:${t.encre};text-decoration:none"><img src="${echapper(c.photo)}" width="${seule ? 552 : 264}" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:14px"><span style="display:block;padding-top:8px;font-size:15px;line-height:1.3;font-weight:700">${c.nom}</span><span class="m-doux" style="display:block;font-size:14px;line-height:1.4;color:${t.doux}">${c.note}</span></a></td>`;
    const lignes = [];
    for (let i = 0; i < cartes.length; i++) {
        const [a, b] = [cartes[i], cartes[i + 1]];
        if (a.bandeau) lignes.push(`<tr>${une(a, true)}</tr>`);
        else if (b && !b.bandeau) { lignes.push(`<tr>${une(a)}${une(b)}</tr>`); i++; }
        else lignes.push(`<tr>${une(a)}<td width="50%"></td></tr>`);
    }
    return rang(`<p class="m-encre" style="margin:0;${TITRE};font-size:18px;line-height:1.3;font-weight:800;color:${t.encre}">${titre}</p>`, '4px 24px 14px') + rang(table(lignes.join('')), '0 18px 4px');
}

/* photos du bas : une seule en grand, sinon deux par ligne (la première en grand si leur nombre est impair) */
function photosBas(t, photos, lien) {
    if (!photos.length) return '';
    const img = (src, l) => { const i = `<img src="${echapper(src)}" width="${l}" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:14px">`; return lien ? `<a href="${echapper(lien)}">${i}</a>` : i; };
    const seule = photos.length % 2, paires = photos.slice(seule), lignes = seule ? [`<tr><td colspan="2" style="padding:0 6px 12px">${img(photos[0], 552)}</td></tr>`] : [];
    for (let i = 0; i < paires.length; i += 2) lignes.push(`<tr>${paires.slice(i, i + 2).map(p => `<td width="50%" style="padding:0 6px 12px;vertical-align:top">${img(p, 264)}</td>`).join('')}</tr>`);
    return rang(table(lignes.join('')), '0 18px 12px');
}

/** Morceaux de l'e-mail que l'équipe peut ranger ; le logo reste en haut, la désinscription en bas. */
const BLOCS = ['photo', 'titre', 'infos', 'texte', 'prix', 'bouton', 'bouton2', 'photos', 'soirees'];
/** Ordre reçu → chaque bloc une fois ; ceux qui manquent suivent à la fin. */
const ordrePropre = o => { const l = Array.isArray(o) ? [...new Set(o.filter(x => BLOCS.includes(x)))] : []; return [...l, ...BLOCS.filter(b => !l.includes(b))]; };

/* un bloc sans marge haute respire quand il suit la bande du logo ou la photo collée aux bords */
const COLLES = new Set([undefined, 'photo']), MARGE_HAUTE = new Set(['photo', 'titre']);
const ranger = (blocs, ordre) => ordrePropre(ordre).filter(b => blocs[b]).map((b, i, l) => (COLLES.has(l[i - 1]) && !MARGE_HAUTE.has(b) ? '<tr><td height="24" style="height:24px;font-size:0;line-height:0">&nbsp;</td></tr>' : '') + blocs[b]).join('\n');

/** E-mail entier. titre, etiquette, texte, infos, offres, bouton, pied : HTML déjà échappé ; photo, lien : adresses.
 *  theme : nom d'un thème ou thème complet (themePerso) ; ordre : BLOCS rangés autrement ; photos : adresses des photos du bas.
 *  plus : rangées <tr> ajoutées après le texte ; apresBouton : après le bouton. */
function affiche({ theme = 'nuit', etiquette = '', titre, photo = '', texte = '', infos = [], offres = [], plus = '', bouton = '', lien = '', apresBouton = '', cartesTitre = '', cartes = [], pied = '', accroche = '', photos = [], bouton2 = '', lien2 = '', ordre = BLOCS }) {
    const t = (typeof theme === 'object' && theme) || THEMES[theme] || THEMES.nuit, base = (getBaseUrl(null) || SITE).replace(/\/$/, '');
    const visuel = photo ? `<tr><td style="padding:0">${lien ? `<a href="${echapper(lien)}">` : ''}<img src="${echapper(photo)}" width="600" alt="" style="display:block;width:100%;height:auto;border:0">${lien ? '</a>' : ''}</td></tr>` : '';
    const blocs = {
        photo: visuel, infos: talon(t, infos), prix: prix(t, offres), photos: photosBas(t, photos, lien), soirees: vignettes(t, cartesTitre, cartes),
        titre: rang(`${etiquette ? `<p style="margin:0 0 14px"><span class="m-trait m-bande m-surbande" style="display:inline-block;${degrade(t)};border:1px solid ${t.trait};color:${t.surBande};border-radius:999px;padding:7px 14px;font-size:14px;line-height:1.2;font-weight:700">${etiquette}</span></p>` : ''}<h1 class="m-encre" style="margin:0;${TITRE};font-weight:800;font-size:32px;line-height:1.12;letter-spacing:-.01em;color:${t.encre}">${titre}</h1>`, '26px 24px 18px'),
        texte: (texte ? rang(`<p class="m-encre" style="margin:0;font-size:17px;line-height:1.55;color:${t.encre}">${texte}</p>`) : '') + plus,
        bouton: (lien && bouton ? rang(boutonAffiche(t, lien, bouton), bouton2 && lien2 ? '2px 24px 14px' : '2px 24px 26px') : '') + apresBouton,
        bouton2: bouton2 && lien2 ? rang(`<a href="${echapper(lien2)}" class="m-encre m-bord" style="display:block;border:2px solid ${t.encre};color:${t.encre};border-radius:999px;padding:15px 22px;text-align:center;font-size:17px;line-height:1.2;font-weight:700;text-decoration:none">${bouton2}</a>`, '2px 24px 26px') : '',
    };
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">${tetePolices()}${teteSombre(sombre(t))}</head><body class="m-fond" style="margin:0;padding:0;background-color:${t.fond}">
${accroche ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${accroche}</div>` : ''}${table(`<tr><td align="center" style="padding:20px 10px 28px">${table(`<tr><td align="center" class="m-bande" style="${degrade(t)};padding:18px"><img src="${echapper(base)}/images/${logo(t)}" width="72" height="70" alt="Makena" class="m-surbande" style="display:block;border:0;color:${t.surBande}"></td></tr>
${ranger(blocs, ordre)}
${pied ? rang(`<p class="m-doux m-trait" style="margin:0;padding-top:16px;border-top:1px solid ${t.trait};font-size:13px;line-height:1.5;color:${t.doux}">${pied}</p>`, '4px 24px 26px') : ''}`,
        `max-width:600px;margin:0 auto;background-color:${t.papier};color:${t.encre};border-radius:26px;overflow:hidden;${TEXTE}`, 'class="m-papier m-encre"')}</td></tr>`,
        `background-color:${t.fond};background-image:radial-gradient(circle at 12% 4%,${t.halo},transparent 46%),radial-gradient(circle at 92% 62%,${t.halo},transparent 42%);${TEXTE}`, 'class="m-fond"')}</body></html>`;
}

module.exports = { THEMES, BLOCS, CHOIX_COULEURS, contraste, themePerso, sombre, ordrePropre, themeDe, photoMail, affiche, boutonAffiche, rang };
