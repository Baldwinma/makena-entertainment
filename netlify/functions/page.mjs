// Rend toutes les pages du site depuis leur contenu (admin → app_settings, sinon donnees/pages du dépôt).
// Un fichier statique existant passe toujours avant (preferStatic). Cache CDN durable, purgé à chaque publication.
import auth from './lib/admin-auth.js';
import { CLES_BILLETTERIE, chargerPage, chargerCommun, normaliser, ancienneAdresse } from './lib/site/contenu.mjs';
import { createHash } from 'node:crypto';
import { rendrePage, THEME_INIT } from './lib/site/rendu.mjs';
import { lienSur } from './lib/site/echappe.mjs';
import trips from './lib/trips.js';
import fins from './lib/fin-releases.js';
import { CLE as CLE_TEXTES } from './lib/site/textes.mjs';

const DELAI_BASE_MS = 2500;

/** Lit une valeur de app_settings par l'API REST de Supabase (lecture seule, clé de service côté serveur). */
export function lecteurSupabase(env = process.env) {
  const url = env.SUPABASE_URL, k = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !k) return async () => null;
  return async cle => {
    const prix = cle === fins.CLE_PRIX; /* prix et places de la Billetterie : une table à part, rendue en texte JSON comme un réglage */
    const r = await fetch(`${url}/rest/v1/${prix ? 'ticket_config_overrides?select=ticket_id,tier_id,price_cents,capacity' : `app_settings?select=value&key=eq.${encodeURIComponent(cle)}`}`, {
      headers: { apikey: k, Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(DELAI_BASE_MS),
    });
    if (!r.ok) throw new Error((prix ? 'prix ' : 'app_settings ') + r.status);
    const lignes = await r.json();
    if (prix) return JSON.stringify(lignes);
    return lignes[0]?.value ?? null;
  };
}

/* Cache CDN : « durable » (purgé à chaque publication), « court » (404, ou base en panne : la page de secours
   ne doit pas rester un an), « prive » (aperçu de brouillon). Les paramètres d'URL autres qu'apercu ne créent pas d'entrée. */
const CDN = {
  durable: 'public, durable, s-maxage=31536000, stale-while-revalidate=86400',
  court: 'public, s-maxage=60',
};
/** Dates d'ouverture des billets à venir (« ouverture » à toute profondeur du contenu) : le cache durable expire
 *  à la prochaine, pour qu'une vente s'ouvre à sa date sans nouvelle publication. */
export function cacheCdn(contenu, maintenant = Date.now(), prixFin = Infinity) {
  const dates = [prixFin]; /* date limite d'une release : le prix de départ change à cet instant */
  /* « ouverture » : la vente s'ouvre ce jour-là ; « debut », « fin », « date » : la page change le lendemain (passé, terminé),
     puis encore un jour après (destination ou voyage fermé, dates-passees.mjs) */
  const JOUR = 86400000, SEUIL = { ouverture: 0, debut: JOUR, fin: JOUR, date: JOUR, fomo_fin: JOUR };
  const voir = x => { if (Array.isArray(x)) x.forEach(voir); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (Object.hasOwn(SEUIL, k) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const t = Date.parse(v + 'T00:00:00Z') + SEUIL[k]; dates.push(t, ...(SEUIL[k] ? [t + JOUR] : [])); } else if (k === 'solde_avant') { const t = trips.finSolde(v); if (t) dates.push(t); } else voir(v); } };
  voir(contenu);
  const prochaine = Math.min(...dates.filter(t => t > maintenant));
  if (!Number.isFinite(prochaine)) return CDN.durable;
  return `public, durable, s-maxage=${Math.max(60, Math.ceil((prochaine - maintenant) / 1000))}, stale-while-revalidate=60`;
}

// Socle CSP des pages rendues (les en-têtes de _headers ne s'appliquent pas aux réponses de fonction).
// Le script du thème est écrit dans la page : seule son empreinte exacte est autorisée (pas de 'unsafe-inline').
const EMPREINTE_THEME = `'sha256-${createHash('sha256').update(THEME_INIT).digest('base64')}'`;
export const CSP_SOCLE = `script-src 'self' ${EMPREINTE_THEME} https://js.stripe.com https://connect.facebook.net; base-uri 'self'; object-src 'none'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; upgrade-insecure-requests`;
/* Fonctions du navigateur : caméra, micro, USB, capteurs coupés ; position seulement pour notre site ; paiement pour Stripe (Apple/Google Pay). */
export const PERMISSIONS = 'camera=(), microphone=(), geolocation=(self), payment=(self "https://js.stripe.com" "https://checkout.stripe.com"), usb=(), accelerometer=(), gyroscope=(), magnetometer=()';
const enTetes = (tag, mode) => ({
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': CSP_SOCLE,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': PERMISSIONS,
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-language': 'en',
  'cache-control': mode === 'prive' ? 'private, no-store' : 'public, max-age=0, must-revalidate',
  'netlify-vary': 'query=apercu',
  ...(mode === 'prive' ? { 'netlify-cdn-cache-control': 'no-store' } : { 'netlify-cdn-cache-control': CDN[mode] || mode, 'netlify-cache-tag': tag }),
});

/** Enveloppe le lecteur pour savoir si la base a échoué pendant la requête. */
export function surveiller(lireReglage) {
  const etat = { echec: false };
  /* une lecture par clé et par requête : la page, le menu et le pied relisent souvent le même réglage */
  const deja = new Map();
  const lireUneFois = async k => { try { return await lireReglage(k); } catch (e) { etat.echec = true; throw e; } };
  etat.lire = k => { if (!deja.has(k)) deja.set(k, lireUneFois(k)); return deja.get(k); };
  return etat;
}

/** Textes d'interface (Réglages › Textes) ; absents ou base en panne : textes d'origine. */
async function lireTextes(lire) {
  try { const v = JSON.parse((await lire(CLE_TEXTES)) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

const APERCU_MAX = 600_000; /* octets : une page complète tient largement */

/** Lien d'une page soirée archivée : sa destination, ouverte sur cette soirée (#soiree-…) ; sinon le haut du programme. */
async function ancreSoiree(trouve, lire) {
  const dest = lienSur(trouve.contenu?.festival?.lien);
  if (!dest) return '/';
  try {
    const f = await chargerPage({ chemin: normaliser(dest.split('#')[0]), suivre: true, lireReglage: lire });
    const c = trouve.page.chemin, id = trouve.contenu?.billet_id;
    const ligne = (f?.contenu?.evenements || []).find(x => (x.page && normaliser(x.page) === c) || (id && x.billet_id === id));
    if (ligne && /^[\w-]+$/.test(String(ligne.id))) return `${dest.split('#')[0]}#soiree-${ligne.id}`;
  } catch { /* base en panne : le haut du programme */ }
  return `${dest.split('#')[0]}#programme`;
}

/** Adresse d'une redirection avec les paramètres de la visite (code ambassadeur, invitation, avis, retour de paiement, source), avant l'ancre. */
const avecRequete = (cible, requete) => {
  if (!requete || !cible.startsWith('/')) return cible; /* jamais vers un autre site */
  const [c, ancre] = cible.split('#');
  return c + (c.includes('?') ? '&' + requete.slice(1) : requete) + (ancre ? '#' + ancre : '');
};

export default async function page(req, _context, lireReglage = lecteurSupabase()) {
  const u = new URL(req.url);
  const apercu = u.searchParams.get('apercu') === '1';
  if (apercu && !(await auth.requireRole({ headers: Object.fromEntries(req.headers) }, 'pages', lireReglage))) {
    return new Response('Unauthorized', { status: 401, headers: { 'content-type': 'text/plain', 'cache-control': 'private, no-store', 'netlify-cdn-cache-control': 'no-store' } });
  }
  /* aperçu en direct (éditeur de l'admin) : POST ?apercu=1 { contenu } ou { textes } (Réglages › Textes) ; rien n'est enregistré */
  const objet = x => !!x && typeof x === 'object' && !Array.isArray(x);
  let contenuForce = null, textesForces = null;
  if (req.method === 'POST') {
    if (!apercu) return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET', 'cache-control': 'no-store' } });
    const texte = await req.text();
    if (texte.length > APERCU_MAX) return new Response('Too large', { status: 413, headers: { 'cache-control': 'private, no-store' } });
    let corps = null;
    try { corps = JSON.parse(texte); } catch { /* refusé juste après */ }
    contenuForce = corps?.contenu ?? null; textesForces = corps?.textes ?? null;
    if (!(objet(contenuForce) || (contenuForce === null && objet(textesForces))) || (textesForces !== null && !objet(textesForces))) return new Response('Bad Request', { status: 400, headers: { 'cache-control': 'private, no-store' } });
  }
  const base = surveiller(lireReglage);
  for (const k of CLES_BILLETTERIE) base.lire(k).catch(() => {}); /* lu en même temps que la page, repris par chargerPage */
  const [trouve, commun, textes] = await Promise.all([chargerPage({ chemin: normaliser(u.pathname), apercu, lireReglage: base.lire, contenuForce }), chargerCommun(base.lire, 'en', { apercu }), textesForces || lireTextes(base.lire)]);
  const mode = ok => (apercu ? 'prive' : ok && !base.echec ? 'durable' : 'court');
  if (trouve) {
    /* Pages des soirées archivées (2026-12-13) : les billets se prennent dans le programme de la destination.
       302 (temporaire) : le modèle et les contenus restent, pour les rouvrir plus tard. Aperçu admin toujours possible.
       Variable d'environnement MK_SOIREES_OUVERTES=1 : les pages reviennent sans changer le code.
       Interrupteur « Page ouverte (landing) » d'une soirée dans l'admin : cette soirée seule est servie en landing de campagne. */
    if (trouve.page.modele === 'evenement' && !apercu && trouve.contenu?.landing !== true && process.env.MK_SOIREES_OUVERTES !== '1') {
      const vers = await ancreSoiree(trouve, base.lire);
      return new Response(null, { status: 302, headers: { location: avecRequete(vers, u.search), 'cache-control': 'public, max-age=0, must-revalidate', 'netlify-vary': 'query', 'netlify-cdn-cache-control': CDN.court, 'netlify-cache-tag': `site,page-${trouve.page.id}` } });
    }
    const sejour = trouve.page.modele === 'reservation' ? trouve.contenu?.sejour : trouve.page.modele === 'voyage' ? trouve.contenu?.tarifs?.reservation?.sejour : null;
    if (sejour) {
      // Prix et chambres du séjour : écran « Séjours » de l'admin (la même source que le paiement).
      try { trips.appliquerSejours(JSON.parse((await base.lire(trips.CLE)) || 'null')); } catch { /* base en panne : derniers séjours connus */ }
    }
    /* la page change quand le séjour finit : le cache expire à cet instant */
    const fin = sejour ? trips.finDesReservations(trips.TRIP_CONFIGS[sejour]) : Infinity, solde = trips.finSolde((trips.TRIP_CONFIGS[sejour] || {}).balanceDue) || 0, finSejour = Math.min(...[fin, solde].filter(t => t > Date.now()), Infinity); /* fin des réservations, ou date du solde (l'acompte n'est plus proposé) */
    return new Response(rendrePage(trouve.page, trouve.contenu, { apercu, commun, textes }), { status: 200, headers: enTetes(`site,page-${trouve.page.id}`, mode(true) === 'durable' ? cacheCdn([trouve.contenu, commun], Date.now(), Math.min(fins.prochaineFin(), finSejour)) : mode(true)) });
  }
  const nouvelle = await ancienneAdresse(u.pathname, base.lire);
  if (nouvelle) return new Response(null, { status: 301, headers: { location: avecRequete(nouvelle, u.search), 'cache-control': 'public, max-age=3600', 'netlify-vary': 'query', 'netlify-cdn-cache-control': CDN[base.echec ? 'court' : 'durable'], 'netlify-cache-tag': 'site' } });
  const p404 = await chargerPage({ id: '404', lireReglage: base.lire });
  return new Response(rendrePage(p404.page, p404.contenu, { commun, textes }), { status: 404, headers: enTetes('site,page-404', apercu ? 'prive' : 'court') });
}

export const config = {
  path: '/*',
  preferStatic: true,
  excludedPath: ['/.netlify/*', '/sitemap.xml', '/llms.txt', '/admin', '/admin/*', '/admin.html', '/check-in', '/check-in.html', '/checkout-test', '/checkout-test.html', '/trip-bookings-admin', '/trip-bookings-admin.html', '/assets/*', '/images/*', '/maquettes/*', '/docs/*', '/outils/*', '/tests/*', '/.claude/*', '/.superpowers/*', '/donnees/*'],
};
