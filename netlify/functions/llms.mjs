// /llms.txt (format llmstxt.org) : résumé du site pour les assistants IA, généré depuis les pages publiées.
// Titre et description = ceux saisis dans l'admin (SEO) : une page publiée, renommée ou décrite autrement y est reprise seule.
import { lireIndex, chargerPage, BASE } from './lib/site/contenu.mjs';
import { lecteurSupabase, surveiller } from './page.mjs';
import { MODELES } from './lib/site/modeles/index.mjs';

/* même périmètre que le plan du site : ni pages techniques, ni soirées archivées, ni 404 */
const SECTIONS = [
  ['Destinations', ['festival']],
  ['Group trips', ['voyages', 'voyage', 'reservation']],
  ['Guides', ['guide']],
  ['Join and contact', ['formulaire']],
  ['Optional', ['simple']], /* llmstxt.org : section que l'assistant peut sauter */
];
const EXCLUS_ID = new Set(['404']);

const uneLigne = s => String(s || '').replace(/\s+/g, ' ').trim();
const texteLien = s => uneLigne(s).replace(/([\\[\]])/g, '\\$1');
const nomDuSite = seoTitre => uneLigne(String(seoTitre || '').split('|')[0]) || 'Makena Entertainment';

/* même règle que la balise meta : description SEO saisie, sinon celle que le modèle compose (accroche + dates…) */
function descriptionDe(p, c) {
  if (uneLigne(c.seo_description)) return uneLigne(c.seo_description);
  try {
    return uneLigne(MODELES[p.modele].rendre(c, { base: BASE, url: BASE + p.chemin, page: p, marque: {}, repertoire: { lieux: [], artistes: [] } }).description);
  } catch { return ''; }
}

async function contenuDe(id, lireReglage) {
  return (await chargerPage({ id, lireReglage, sansLiens: true }).catch(() => null))?.contenu || {};
}

export async function construire(lireReglage) {
  const index = await lireIndex(lireReglage);
  const publiees = index.filter(p => p.statut === 'publie' && !p.noindex && !EXCLUS_ID.has(p.id));
  const accueil = publiees.find(p => p.modele === 'accueil');
  const home = accueil ? await contenuDe(accueil.id, lireReglage) : {};
  const vus = new Set();
  const listees = [];
  const blocs = [];
  for (const [titre, modeles] of SECTIONS) {
    const pages = publiees.filter(p => modeles.includes(p.modele) && !vus.has(p.chemin));
    for (const p of pages) { vus.add(p.chemin); listees.push(p.id); }
    const lignes = await Promise.all(pages.map(async p => { /* lectures en parallèle, ordre de l'index gardé */
      const c = await contenuDe(p.id, lireReglage);
      const nom = texteLien(p.titre || uneLigne(c.seo_titre).split('|')[0] || p.id);
      const desc = descriptionDe(p, c);
      return `- [${nom}](${BASE}${p.chemin})${desc ? `: ${desc}` : ''}`;
    }));
    if (lignes.length) blocs.push(`## ${titre}\n\n${lignes.join('\n')}`);
  }
  const resume = uneLigne(home.seo_description);
  const tete = [`# ${nomDuSite(home.seo_titre)}`, resume && `> ${resume}`].filter(Boolean).join('\n\n');
  return { texte: `${tete}\n\n${blocs.join('\n\n')}\n`, ids: [accueil?.id, ...listees].filter(Boolean) };
}

export default async function llms(_req, _context, lireReglage = lecteurSupabase()) {
  const base = surveiller(lireReglage);
  const { texte, ids } = await construire(base.lire);
  return new Response(texte, { status: 200, headers: {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'netlify-vary': 'query=none',
    /* base en panne : contenu du dépôt, gardé une minute seulement */
    'netlify-cdn-cache-control': base.echec ? 'public, s-maxage=60' : 'public, durable, s-maxage=31536000, stale-while-revalidate=86400',
    /* purgé quand l'admin publie une de ces pages (tag de page) ou tout le site */
    'netlify-cache-tag': ['site', 'llms', ...ids.map(id => `page-${id}`)].join(','),
  } });
}

export const config = { path: '/llms.txt' };
