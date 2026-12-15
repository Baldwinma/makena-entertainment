// Propositions du panier (soirées en vente et pass des destinations), lues une fois quand le panier s'ouvre.
// Cache CDN court, purgé avec le site à chaque publication (étiquette « site »).
import { chargerOffres } from './lib/site/contenu.mjs';
import { lecteurSupabase, surveiller } from './page.mjs';

export default async function offres(_req, _context, lireReglage = lecteurSupabase()) {
  const base = surveiller(lireReglage);
  try {
    const corps = await chargerOffres(base.lire);
    return new Response(JSON.stringify(corps), { status: 200, headers: {
      'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': base.echec ? 'public, s-maxage=60' : 'public, durable, s-maxage=3600, stale-while-revalidate=86400', 'netlify-cache-tag': 'site' } });
  } catch (err) {
    console.error('offres', err);
    return new Response(JSON.stringify({ soirees: [], passes: [] }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  }
}
