// Assemble le document complet : <head> SEO, socle (en-tête, menu, pied), contenu rendu par le modèle.
import { affiche } from './titres.mjs';
import { echappe as e, absolue, imageSure } from './echappe.mjs';
import { DEFAUTS } from './defauts.gen.mjs';
import { VERSIONS, POLICES } from './versions.gen.mjs';
import { completer } from './champs.mjs';
import { entete, menu, pied, organisation, sortie } from './modeles/commun.mjs';
import { MODELES } from './modeles/index.mjs';
import { etendreGaleries } from './mediatheque.mjs';
import { BASE } from './contenu.mjs';
import { centres, styleCentres } from './centres.mjs';
import { definirTextes, tt, textesClient, groupesDeLaPage } from './textes.mjs';

const SOCLE_HEAD = `<link rel="preload" as="font" type="font/woff2" href="/assets/socle/polices/unbounded-500-700-latin.woff2" crossorigin>
<link rel="stylesheet" href="/assets/socle/socle.css">
<script src="/assets/socle/socle.js" defer data-achat="/assets/site/achat.css" data-panier="/assets/site/panier.js"></script>`;

/* Mesure PostHog : seulement si la variable Netlify POSTHOG_KEY porte une clé de projet valide (publique, phc_…).
   Sans PostHog, le script reste chargé si le pixel Meta en a besoin : il relaie le tunnel d'achat (window.mkRelais). */
const mesure = (page, apercu) => {
  const cle = (globalThis.process && process.env.POSTHOG_KEY || '').trim();
  const posthog = /^phc_[A-Za-z0-9]{6,80}$/.test(cle) ? ` data-cle="${cle}" data-lib="/assets/socle/posthog.js"` : '';
  /* data-page : adresse comptée par le site (Admin › Ventes › Visiteurs) ; un aperçu n'est jamais compté */
  if (apercu) return posthog ? `    <script src="/assets/socle/mesure.js" defer${posthog}></script>\n` : '';
  return `    <script src="/assets/socle/mesure.js" defer${posthog} data-page="${e(page.chemin || `/${page.id}`)}"></script>\n`;
};

/* Pixel Meta (Admin › Réglages › Meta) : numéro et code de vérification vérifiés, jamais recopiés s'ils sont douteux.
   Le script ne charge Meta qu'après « Accepter » dans le bandeau ; les pages à billets portent la page vue (ViewContent). */
const PAGES_VUES = new Set(['festival', 'evenement', 'voyage']);
const metaActif = c => Boolean(c.meta && c.meta.actif !== false && /^[0-9]{6,20}$/.test(String(c.meta.pixel || '')));
const metaVerif = c => {
  const v = String(c.meta?.verification || '');
  return metaActif(c) && /^[A-Za-z0-9]{10,60}$/.test(v) ? `    <meta name="facebook-domain-verification" content="${v}">\n` : '';
};
/* Google Search Console (Admin › Commun › Google) : code vérifié, jamais recopié s'il est douteux. */
const googleVerif = c => {
  const v = String(c.google?.verification || '');
  return /^[A-Za-z0-9_-]{20,80}$/.test(v) ? `    <meta name="google-site-verification" content="${v}">\n` : '';
};
const metaScript = (c, page, titre) => {
  if (!metaActif(c)) return '';
  const vue = PAGES_VUES.has(page.modele) && page.id ? ` data-vue="${e(page.id)}" data-vue-nom="${e(String(titre).split('|')[0].trim())}"` : '';
  return `    <script src="/assets/socle/meta.js" defer data-pixel="${c.meta.pixel}"${vue}></script>\n`;
};
const bandeauCookies = c => (metaActif(c) ? `<div class="mk-ck" id="mk-cookies" role="region" aria-label="${e(c.meta.lien || 'Cookies')}" hidden>
 <p class="mk-ck-t">${e(c.meta.bandeau_court || '')} <a href="/cookies">${e(c.meta.lien || 'Cookie policy')}</a></p>
 <div class="mk-ck-a"><button type="button" class="mk-pill mk-ck-b" data-mk-ck="non">${e(c.meta.refuser || 'Decline')}</button><button type="button" class="mk-pill mk-ck-b" data-mk-ck="oui">${e(c.meta.accepter || 'Accept')}</button></div>
</div>
` : '');

/* Empreintes des fichiers du site et polices : celles du dépôt, remplaçables par l'outil qui les calcule. */
let versions = VERSIONS, polices = POLICES;
export const definirFichiers = (v, p) => { versions = v; polices = p; };
const FICHIER = /\/assets\/(?:socle|accueil|festival|site)\/[\w./-]+\.[a-z0-9]+(?![\w.?-])/g;
/** Ajoute ?v=empreinte à chaque fichier du site cité dans la page : son adresse change quand il change (cache d'un an). */
export const versionner = html => html.replace(FICHIER, f => (Object.hasOwn(versions, f) ? `${f}?v=${versions[f]}` : f));

/** Thème choisi (clair/sombre) posé avant l'affichage : écrit dans la page, autorisé par son empreinte dans la CSP (aucune requête bloquante). */
export const THEME_INIT = "try{var t=localStorage.getItem('makena-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}";

/** Description pour Google : 160 caractères au plus, coupée sur un mot. */
export const descCourte = d => {
  if (d.length <= 160) return d;
  const coupe = d.slice(0, 159);
  const fin = coupe.lastIndexOf(' ');
  return (fin > 80 ? coupe.slice(0, fin) : coupe).replace(/[\s,;:.–-]+$/, '') + '…';
};

const ld = o => JSON.stringify(o, null, 1).replace(/</g, '\\u003c');

/** Icône d'onglet : celle de la marque (admin) si elle est sûre, sinon les fichiers d'origine. */
const icones = icone => (icone
  ? `    <link rel="icon" href="${e(icone)}">\n    <link rel="apple-touch-icon" href="${e(icone)}">`
  : '    <link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">\n    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">');

export function rendrePage(page, contenu, { apercu = false, commun, textes = null } = {}) {
  definirTextes(textes);
  const c = commun || completer(MODELES.commun.schema, DEFAUTS.commun);
  const url = BASE + (page.chemin === '/' ? '/' : page.chemin);
  const r = MODELES[page.modele].rendre(etendreGaleries(contenu, c.mediatheque), { base: BASE, url, page, marque: c.marque, repertoire: { lieux: c.lieux || [], artistes: c.artistes || [] } });
  const titre = contenu.seo_titre || r.titre;
  const desc = contenu.seo_description || r.description || '';
  /* image de partage : champ Google de la page, sinon celle du modèle, sinon l'image du site ; la taille n'est annoncée que pour une vraie image de partage 1200×630 */
  const imagePartage = imageSure(contenu.seo_image);
  const image = imagePartage ? absolue(BASE, imagePartage) : r.image ? absolue(BASE, r.image) : BASE + '/images/partage-accueil.jpg';
  const grande = Boolean(imagePartage || !r.image || r.image_partage);
  const robots = r.noindex || apercu ? '\n    <meta name="robots" content="noindex">' : '';
  /* r.seule : page isolée (ex. /links, lien en bio), sans menu, en-tête, pied, titres « affiche » ni bandeau cookies :
     sans accord déjà donné, le pixel Meta y reste éteint ; la question est posée en entrant sur le site */
  const html = `<!DOCTYPE html>
<html lang="en" class="mk">
<head>
    <meta charset="UTF-8">
    <meta name="business-profile-verification" content="BuaBKWuUTDFFqgwpEjYEjrciFgAwYoEppPl4tmQkqNI">
${apercu ? '' : metaVerif(c) + googleVerif(c)}    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
    <meta name="theme-color" content="#F4EDE2" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#14100E" media="(prefers-color-scheme: dark)">
${icones(imageSure(c.marque?.icone))}
    <title>${e(titre)}</title>
    <meta name="description" content="${e(descCourte(desc))}">${robots}
${r.noindex ? '' : `    <link rel="canonical" href="${e(url)}">\n`}    <meta property="og:title" content="${e(titre)}">
    <meta property="og:description" content="${e(desc)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${e(c.marque?.nom_long || 'Makena Entertainment')}">
${r.noindex ? '' : `    <meta property="og:url" content="${e(url)}">\n`}    <meta property="og:image" content="${e(image)}">
${grande ? '    <meta property="og:image:width" content="1200">\n    <meta property="og:image:height" content="630">\n' : ''}    <meta property="og:image:alt" content="${e(r.image_alt || titre)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${e(titre)}">
    <meta name="twitter:description" content="${e(desc)}">
    <meta name="twitter:image" content="${e(image)}">
${[...(r.organisation ? [organisation(c, BASE)] : []), ...[].concat(r.ld || [])].map(o => `<script type="application/ld+json">${ld(o)}</script>`).join('\n')}
    <script>${THEME_INIT}</script>
${mesure(page, apercu)}${apercu ? '' : metaScript(c, page, titre)}    <script defer data-domain="makenaevents.com" data-api="/stats/api/event" src="/stats/js/script.js"></script>
<style id="mk-polices">${polices}@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>
${SOCLE_HEAD}
${r.tete || ''}
<!--mk-textes-->
</head>
<body>
<a class="mk-skip" href="#main">${e(tt('commun.evitement'))}</a>
${r.seule ? '' : menu(c)}
<div class="mk-page" id="mk-page">
${r.seule ? '' : entete(c)}
<main id="main" class="${e(r.classe || '')}">
${r.seule ? r.corps : affiche(r.corps)}
</main>
${r.barre ? `<aside class="mk-sb-z" aria-label="${e(tt('commun.barre'))}">
${r.barre}
</aside>` : ''}
${r.seule ? '' : pied(c, r.sans_liste)}
</div>
${r.sans_sortie || apercu ? '' : sortie(c)}
${apercu || r.seule ? '' : bandeauCookies(c)}</body>
</html>
`;
  /* centre des photos choisi dans l'admin */
  const css = styleCentres(centres(contenu, c), html);
  const avecCentres = css ? html.replace('<!--mk-textes-->', () => `<style id="mk-centres">${css}</style>\n<!--mk-textes-->`) : html;
  /* textes des seuls scripts que la page charge */
  return versionner(avecCentres.replace('<!--mk-textes-->', () => textesClient(groupesDeLaPage(avecCentres))));
}
