// Plan du site (/sitemap.xml) généré depuis l'index des pages : une page créée et publiée dans l'admin y entre seule.
import { lireIndex, BASE, pagesLiees } from './lib/site/contenu.mjs';
import { lecteurSupabase, surveiller } from './page.mjs';

const EXCLUS = new Set(['commande', 'groupe']);
/* evenement : seulement les soirées dont la page est ouverte (landing) ; fermée, elle renvoie au programme */
const EXCLUS_ID = new Set(['404']);
const PRIORITE = { accueil: '1.0', festival: '0.9', evenement: '0.8', voyage: '0.8', voyages: '0.8', guide: '0.7', formulaire: '0.5', liens: '0.5', simple: '0.3' };
const echapper = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const jourDe = m => /^\d{4}-\d{2}-\d{2}/.exec(m || '')?.[0];

export function construire(index, ouvertes = new Set()) {
  const vus = new Set();
  /* page jamais modifiée dans l'admin (contenu du dépôt) : date de la dernière modification du site */
  const repli = index.map(p => jourDe(p.maj)).filter(Boolean).sort().pop();
  const lignes = [];
  for (const p of index) {
    if (p.statut && p.statut !== 'publie') continue;
    if (EXCLUS.has(p.modele) || EXCLUS_ID.has(p.id) || p.noindex || vus.has(p.chemin)) continue;
    if (p.modele === 'evenement' && !ouvertes.has(p.id)) continue;
    vus.add(p.chemin);
    const jour = jourDe(p.maj) || repli;
    lignes.push(`  <url><loc>${echapper(BASE + p.chemin)}</loc>${jour ? `<lastmod>${jour}</lastmod>` : ''}<priority>${PRIORITE[p.modele] || '0.5'}</priority></url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lignes.join('\n')}\n</urlset>\n`;
}

export default async function sitemap(_req, _context, lireReglage = lecteurSupabase()) {
  const base = surveiller(lireReglage);
  const index = await lireIndex(base.lire);
  const soirees = await pagesLiees(base.lire, ['evenement'], { index }).catch(() => ({}));
  const ouvertes = new Set(Object.values(soirees).filter(s => s.landing === true).map(s => s._id));
  return new Response(construire(index, ouvertes), { status: 200, headers: {
    'content-type': 'application/xml; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'netlify-vary': 'query=none',
    /* base en panne : plan du dépôt, gardé une minute seulement */
    'netlify-cdn-cache-control': base.echec ? 'public, s-maxage=60' : 'public, durable, s-maxage=31536000, stale-while-revalidate=86400',
    'netlify-cache-tag': 'site,sitemap',
  } });
}

export const config = { path: '/sitemap.xml' };
