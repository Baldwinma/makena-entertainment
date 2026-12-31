// Propositions du panier (soirées en vente et pass des destinations), lues une fois quand le panier s'ouvre.
// Cache CDN court, purgé avec le site à chaque publication (étiquette « site »).
import { chargerOffres } from './lib/site/contenu.mjs';
import { cacheCdn, lecteurSupabase, surveiller } from './page.mjs';
import fins from './lib/fin-releases.js';

export default async function offres(_req, _context, lireReglage = lecteurSupabase()) {
  const base = surveiller(lireReglage);
  try {
    const corps = await chargerOffres(base.lire);
    /* une date limite de release tombe avant : le prix proposé change à cet instant */
    const fin = fins.prochaineFin(), cache = fin < Date.now() + 25 * 3600e3 ? cacheCdn(null, Date.now(), fin) : 'public, durable, s-maxage=3600, stale-while-revalidate=86400';
    return new Response(JSON.stringify(corps), { status: 200, headers: {
      'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': base.echec ? 'public, s-maxage=60' : cache, 'netlify-cache-tag': 'site' } });
  } catch (err) {
    console.error('offres', err);
    return new Response(JSON.stringify({ soirees: [], passes: [] }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  }
}
