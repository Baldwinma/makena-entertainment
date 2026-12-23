// Compteur du site (/.netlify/functions/passages) : chaque page envoie sa visite et les étapes d'achat, sans cookies ni donnée personnelle.
// Répond toujours vite et sans détail : la mesure ne gêne jamais le visiteur. Lecture : Admin › Ventes › Visiteurs.
import limite from './lib/limite.js';
import { baseSupabase } from './admin-site.mjs';
import { lireEnvoi, compter } from './lib/site/passages.mjs';

const ENVOIS_MAX = 600; /* large : une salle entière peut partager la même adresse */
const rien = statut => new Response(null, { status: statut, headers: { 'cache-control': 'no-store' } });

export async function recevoir(req, base) {
  if (req.method !== 'POST') return rien(405);
  const entetes = Object.fromEntries(req.headers);
  if (entetes['sec-fetch-site'] && entetes['sec-fetch-site'] !== 'same-origin') return rien(403);
  if (limite.tropDEnvois({ headers: entetes }, 'passages', ENVOIS_MAX)) return rien(429);
  const compteurs = lireEnvoi(await req.text(), entetes['user-agent']);
  if (!compteurs) return rien(204);
  try { if (!(await compter(base, compteurs))) console.error('passages: trop de visites en même temps, une mesure perdue'); } catch (e) { console.error('passages:', e.message); }
  return rien(204);
}

export default req => recevoir(req, baseSupabase());
