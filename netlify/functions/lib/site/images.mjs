// Images envoyées depuis l'admin : déposées dans l'espace Supabase Storage « site » (public en lecture),
// sous envois/. Seuls WebP, JPEG, PNG et les petites vidéos MP4/WebM (4 Mo au plus) passent, vérifiés par leurs premiers octets.
// Une image envoyée peut être supprimée si plus aucune page ne l'utilise. Rien d'autre n'est écrit. Le nom porte l'empreinte du contenu : un fichier déjà envoyé est réutilisé, jamais stocké deux fois.
import { randomBytes, createHash } from 'node:crypto';
import auth from '../admin-auth.js';
import comptes from '../comptes.js';
import { usagesDe, lieuxDe, endroitDe, valeurLue } from './images-usages.mjs';

// Fichier déjà réduit et converti en WebP par le navigateur ; Netlify refuse au-delà d’environ 4,5 Mo de binaire.
export const TAILLE_MAX = 4 * 1024 * 1024;
const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const DOSSIER = 'envois';
const DELAI_MS = 15000;

const json = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Vrai si les octets correspondent bien au type annoncé. */
function signatureOk(type, o) {
  if (type === 'image/png') return o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47;
  if (type === 'image/jpeg') return o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff;
  if (type === 'video/mp4') return o.length > 12 && String.fromCharCode(...o.subarray(4, 8)) === 'ftyp';
  if (type === 'video/webm') return o.length > 4 && o[0] === 0x1a && o[1] === 0x45 && o[2] === 0xdf && o[3] === 0xa3;
  if (type === 'image/webp') return o.length > 12 && String.fromCharCode(...o.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...o.subarray(8, 12)) === 'WEBP';
  return false;
}

/** AAAA-MM-<description en minuscules sans accents>-<empreinte, 10 hex>.<ext> : jamais de dossier, jamais d'écrasement. */
export function nomFichier(nom, ext, date = new Date(), empreinte = randomBytes(5).toString('hex')) {
  const base = String(nom || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/<[^>]*>/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || 'image';
  return `${date.toISOString().slice(0, 7)}-${base}-${empreinte}.${ext}`;
}

const espaceAbsent = (statut, texte) => statut === 404 || /bucket not found/i.test(texte);

/** Nom d'un envoi précédent au même contenu, ou null ; une recherche qui échoue n'empêche pas l'envoi. */
async function dejaEnvoye(empreinte, ext, { url, entetes, f }) {
  try {
    const r = await f(`${url}/storage/v1/object/list/site`, {
      method: 'POST', headers: entetes({ 'content-type': 'application/json' }), signal: AbortSignal.timeout(DELAI_MS),
      body: JSON.stringify({ prefix: DOSSIER, search: empreinte, limit: 5, offset: 0 }),
    });
    if (!r.ok) return null;
    const trouve = (await r.json()).find(o => o && typeof o.name === 'string' && o.name.endsWith(`-${empreinte}.${ext}`) && !o.name.includes('/'));
    return trouve ? trouve.name : null;
  } catch { return null; }
}

const PAGE = 1000;
/** Nom d'un fichier de site/envois : lettres, chiffres, points et tirets, jamais de dossier ni de fichier caché. */
const NOM_ENVOI = /^[a-z0-9][a-z0-9._-]{0,120}\.(webp|jpe?g|png|mp4|webm)$/i;

/** Réglages du site (pages, brouillons, communs), sans l'historique ni les copies de sécurité ; null si la base ne répond pas. */
async function reglages({ url, entetes, f }) {
  /* par pages de 1000 (plafond de la base) : une page du site oubliée ferait supprimer une photo encore utilisée */
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const r = await f(`${url}/rest/v1/app_settings?select=key,value&key=like.${encodeURIComponent('site:*')}&key=not.like.${encodeURIComponent('site:historique:*')}&key=not.like.${encodeURIComponent('site:sauvegarde:*')}&order=key&limit=${PAGE}&offset=${debut}`, {
      headers: entetes(), signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!r.ok) return null;
    const lot = await r.json();
    lignes.push(...lot);
    if (lot.length < PAGE) return lignes;
  }
}

/** Supprime une image envoyée, sauf si une page, un brouillon ou un réglage du site l'utilise encore (l'historique et les copies de sécurité ne comptent pas). */
async function supprimer(nom, { url, cle, entetes, f }) {
  if (!NOM_ENVOI.test(nom) || nom.includes('..')) return json(400, { erreur: 'nom' });
  if (!url || !cle) return json(503, { erreur: 'base' });
  const lignes = await reglages({ url, entetes, f });
  if (!lignes) return json(503, { erreur: 'base' });
  const pages = [...new Set(lignes.filter(l => valeurLue(l).includes(nom))
    .map(l => endroitDe(l.key)))];
  if (pages.length) return json(409, { erreur: 'utilisee', pages });
  const d = await f(`${url}/storage/v1/object/site`, {
    method: 'DELETE', headers: entetes({ 'content-type': 'application/json' }), signal: AbortSignal.timeout(DELAI_MS),
    body: JSON.stringify({ prefixes: [`${DOSSIER}/${nom}`] }),
  });
  if (!d.ok) { console.error('admin-images : suppression refusée', d.status); return json(503, { erreur: 'base' }); }
  return json(200, { ok: true });
}

export async function traiterImages(req, { env = process.env, f = fetch } = {}) {
  const admin = auth.requireAdmin({ headers: Object.fromEntries(req.headers) });
  if (!admin) return json(401, { erreur: 'connexion' });
  if (!comptes.autorise(admin.role, 'images')) return json(403, { erreur: 'droits' });
  try {
    if (!(await comptes.jetonToujoursValable(admin, k => comptes.lireSupabase(k, env, f)))) return json(401, { erreur: 'connexion' });
  } catch (e) { console.error('images, comptes :', e.message); return json(503, { erreur: 'base' }); }
  const url = env.SUPABASE_URL?.replace(/\/$/, ''), cle = env.SUPABASE_SERVICE_ROLE_KEY;
  const entetes = extra => ({ apikey: cle, authorization: `Bearer ${cle}`, ...extra });
  try {
    if (req.method === 'GET') {
      const action = new URL(req.url).searchParams.get('action');
      if (action !== 'liste' && action !== 'usages') return json(400, { erreur: 'action' });
      if (!url || !cle) return json(503, { erreur: 'base' });
      if (action === 'usages') { const lignes = await reglages({ url, entetes, f }); return lignes ? json(200, { ...usagesDe(lignes), lieux: lieuxDe(lignes) }) : json(503, { erreur: 'base' }); }
      const fichiers = new Map(); /* par nom : un envoi pendant la lecture décale les pages, sans doublon */
      for (let debut = 0; ; debut += PAGE) {
        const r = await f(`${url}/storage/v1/object/list/site`, {
          method: 'POST', headers: entetes({ 'content-type': 'application/json' }), signal: AbortSignal.timeout(DELAI_MS),
          body: JSON.stringify({ prefix: DOSSIER, limit: PAGE, offset: debut, sortBy: { column: 'created_at', order: 'desc' } }),
        });
        const texte = await r.text();
        if (!r.ok) return espaceAbsent(r.status, texte) ? json(200, { espace: false, images: [] }) : json(503, { erreur: 'base' });
        const lot = JSON.parse(texte);
        for (const o of lot) if (o && o.name) fichiers.set(o.name, o);
        if (lot.length < PAGE) break;
      }
      const images = [...fichiers.values()].filter(o => o.name && !o.name.startsWith('.') && /\.(webp|jpe?g|png|mp4|webm)$/i.test(o.name))
        .map(o => ({ url: `${url}/storage/v1/object/public/site/${DOSSIER}/${o.name}`, nom: o.name, date: o.created_at || null, video: /\.(mp4|webm)$/i.test(o.name) }));
      return json(200, { espace: true, images });
    }
    if (req.method === 'DELETE') return await supprimer(new URL(req.url).searchParams.get('nom') || '', { url, cle, entetes, f });
    if (req.method !== 'POST') return json(405, { erreur: 'methode' });
    const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!TYPES[type]) return json(415, { erreur: 'type' });
    if (Number(req.headers.get('content-length') || 0) > TAILLE_MAX) return json(413, { erreur: 'taille' });
    const octets = new Uint8Array(await req.arrayBuffer());
    if (octets.length > TAILLE_MAX) return json(413, { erreur: 'taille' });
    if (!signatureOk(type, octets)) return json(415, { erreur: 'type' });
    if (!url || !cle) return json(503, { erreur: 'base' });
    let nom = '';
    try { nom = decodeURIComponent(req.headers.get('x-nom') || ''); } catch { nom = ''; }
    const empreinte = createHash('sha256').update(octets).digest('hex').slice(0, 10);
    const deja = await dejaEnvoye(empreinte, TYPES[type], { url, entetes, f });
    if (deja) return json(200, { ok: true, deja: true, url: `${url}/storage/v1/object/public/site/${DOSSIER}/${deja}` });
    const chemin = `${DOSSIER}/${nomFichier(nom, TYPES[type], new Date(), empreinte)}`;
    const r = await f(`${url}/storage/v1/object/site/${chemin}`, {
      method: 'POST', body: octets, signal: AbortSignal.timeout(DELAI_MS),
      headers: entetes({ 'content-type': type, 'x-upsert': 'false', 'cache-control': 'max-age=31536000' }),
    });
    if (!r.ok) {
      const texte = await r.text();
      if (espaceAbsent(r.status, texte)) return json(503, { erreur: 'espace' });
      console.error('admin-images : envoi refusé', r.status);
      return json(503, { erreur: 'base' });
    }
    return json(200, { ok: true, url: `${url}/storage/v1/object/public/site/${chemin}` });
  } catch (e) {
    console.error('admin-images :', e.message);
    return json(503, { erreur: 'base' });
  }
}
