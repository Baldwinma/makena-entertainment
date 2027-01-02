// Écriture des pages et des fiches de soirée par les agents IA de Makena Business (fonction agent-ecriture), appelée par agent-apply.
// Accès : en-tête x-agent-token = SITE_AGENT_WRITE_TOKEN. Publication directe (décision du propriétaire du 19/12/2026),
// historique gardé (retour en arrière depuis l'admin). Jamais de prix, palier, capacité, date, lieu ni statut : refus 400.
import crypto from 'node:crypto';
import { LANGUES, lireParAgent, publierParAgent, pagesPubliees } from './admin.mjs';

const JETON_MIN = 24;
const TAILLE_MAX = 256 * 1024;
const ID = /^[0-9a-f-]{8,64}$/i;
/* modèles qu'un agent peut réécrire en entier ; une soirée passe par la cible « evenement » (deux champs) */
const MODELES_PAGE = new Set(['accueil', 'festival', 'voyage', 'voyages', 'guide', 'simple']);
/* champs de fiche de soirée autorisés → champ du modèle « evenement » */
const CHAMPS_SOIREE = { description: { cle: 'texte', max: 5000 }, titre_affiche: { cle: 'titre_section', max: 80 } };
/* clés touchant à la vente ou au déroulé : un agent ne les change jamais, à aucun niveau du contenu */
const SENSIBLE = /^(sejour|reservation|prix.*|.*_prix|paliers?|tiers?|capacite|capacity|date|dates|debut|fin|ouverture|lieu|lieu_ref|adresse|ville|pays|code_pays|billets?|billet_.*|ticket.*|amount|price.*|statut|status|age_min|landing|chemin|slug|nom)$/i;

const json = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const memeJeton = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const cleEtat = pid => `site:agent:ecriture:${pid.toLowerCase()}`;

/** Valeurs des clés sensibles, par chemin, à toute profondeur. */
function sensibles(v, chemin = '', out = new Map()) {
  if (Array.isArray(v)) v.forEach((x, i) => sensibles(x, `${chemin}[${i}]`, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      const c = chemin ? `${chemin}.${k}` : k;
      if (SENSIBLE.test(k)) out.set(c, JSON.stringify(x ?? null));
      else sensibles(x, c, out);
    }
  }
  return out;
}

/* hôtes vers lesquels un agent peut ajouter un lien ; les photos viennent du stockage Supabase */
const HOTES = /^(?:www\.)?(?:makenaevents\.com|instagram\.com|tiktok\.com)$|^(?:wa\.me|chat\.whatsapp\.com|youtu\.be|(?:www\.)?youtube\.com|maps\.app\.goo\.gl)$|^[a-z0-9]+\.supabase\.co$/i;
const ADRESSE = /(?:[a-z][a-z0-9+.-]*:)?\/(?:\/|\\\\)[^\s"'<>)\]\\]+|\b(?:mailto|tel|sms|javascript|data):[^\s"'<>\\]+/gi;
/** Liens vers un autre site, ajoutés par l'agent : un jeton volé ne doit pas pouvoir envoyer un acheteur ailleurs. */
export function liensAjoutes(avant, apres) {
  const connus = new Set(JSON.stringify(avant ?? null).match(ADRESSE) || []);
  return [...new Set(JSON.stringify(apres ?? null).match(ADRESSE) || [])].filter(l => {
    if (connus.has(l)) return false;
    try { const u = new URL(l.replace(/\\/g, '/').replace(/[.,;:!?*_]+$/, ''), 'https://makenaevents.com'); return u.protocol !== 'https:' || !HOTES.test(u.hostname); } catch { return true; }
  });
}

/** Chemins sensibles dont la valeur diffère entre l'avant et l'après. */
export function champsSensiblesChanges(avant, apres) {
  const a = sensibles(avant), b = sensibles(apres);
  return [...new Set([...a.keys(), ...b.keys()])].filter(k => a.get(k) !== b.get(k));
}

async function dejaFait(base, pid) {
  const l = await base.lire(cleEtat(pid));
  try { return l ? JSON.parse(l.value) : null; } catch { return { illisible: true }; }
}

async function marquer(base, pid, resultat) {
  try { await base.ecrire(cleEtat(pid), JSON.stringify({ ...resultat, t: new Date().toISOString() }), { version: null, qui: 'agent' }); }
  catch (e) { console.error('agent-ecriture : marque non écrite', e.message); }
}

/** Contenu à publier pour une cible, ou une réponse d'erreur. */
async function preparer(base, b, langue) {
  const actuel = await lireParAgent(base, b.id, langue);
  if (!actuel) return { erreur: json(404, { erreur: 'introuvable' }) };
  /* une page en brouillon ou archivée n'est jamais mise en ligne par un agent (publier change son statut) */
  if (actuel.page.statut !== 'publie') return { erreur: json(409, { erreur: 'non_publie' }) };
  if (actuel.brouillon) return { erreur: json(409, { erreur: 'brouillon_en_cours' }) };
  if (b.cible === 'evenement') {
    if (actuel.page.modele !== 'evenement') return { erreur: json(404, { erreur: 'introuvable' }) };
    const champs = b.champs;
    if (!champs || typeof champs !== 'object' || Array.isArray(champs) || !Object.keys(champs).length) return { erreur: json(400, { erreur: 'champs' }) };
    const interdits = Object.keys(champs).filter(k => !CHAMPS_SOIREE[k]);
    if (interdits.length) return { erreur: json(400, { erreur: 'champ_interdit', champs: interdits }) };
    const contenu = { ...actuel.contenu };
    for (const [k, v] of Object.entries(champs)) {
      if (typeof v !== 'string' || !v.trim() || v.length > CHAMPS_SOIREE[k].max) return { erreur: json(400, { erreur: 'champs', champ: k }) };
      contenu[CHAMPS_SOIREE[k].cle] = v.trim();
    }
    return { contenu, version: 'version' in b ? b.version ?? null : actuel.version };
  }
  if (!MODELES_PAGE.has(actuel.page.modele)) return { erreur: json(400, { erreur: 'champ_interdit', champs: ['modele'] }) };
  if (!b.contenu || typeof b.contenu !== 'object' || Array.isArray(b.contenu)) return { erreur: json(400, { erreur: 'contenu' }) };
  if (!('version' in b)) return { erreur: json(400, { erreur: 'version' }) };
  const changes = champsSensiblesChanges(actuel.contenu, { ...actuel.contenu, ...b.contenu });
  if (changes.length) return { erreur: json(400, { erreur: 'champ_interdit', champs: changes.slice(0, 20) }) };
  const liens = liensAjoutes(actuel.contenu, { ...actuel.contenu, ...b.contenu });
  if (liens.length) return { erreur: json(400, { erreur: 'lien_interdit', liens: liens.slice(0, 20) }) };
  return { contenu: { ...actuel.contenu, ...b.contenu }, version: b.version ?? null };
}

/** Point d'entrée : (Request, { env, base, purger }) → Response JSON. */
export async function traiterAgent(req, { env = process.env, base, purger }) {
  const attendu = String(env.SITE_AGENT_WRITE_TOKEN || '');
  if (attendu.length < JETON_MIN) return json(424, { erreur: 'non_configure' }); /* définitif, pas de nouvel essai */
  const recu = String(req.headers.get('x-agent-token') || '');
  if (!recu || !memeJeton(recu, attendu)) return json(401, { erreur: 'connexion' });
  try {
    if (req.method === 'GET') {
      if (new URL(req.url).searchParams.get('pages') !== '1') return json(400, { erreur: 'action' });
      return json(200, { pages: await pagesPubliees(base) });
    }
    if (req.method !== 'POST') return json(405, { erreur: 'methode' });
    const texte = await req.text();
    if (texte.length > TAILLE_MAX) return json(413, { erreur: 'taille' });
    let b;
    try { b = JSON.parse(texte); } catch { return json(400, { erreur: 'json' }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return json(400, { erreur: 'json' });
    const pid = String(b.proposal_id || ''), langue = b.langue || 'en';
    if (!ID.test(pid)) return json(400, { erreur: 'proposal_id' });
    if (!['page', 'evenement'].includes(b.cible) || typeof b.id !== 'string' || !LANGUES.includes(langue)) return json(400, { erreur: 'requete' });
    const fait = await dejaFait(base, pid);
    if (fait) return json(200, { ok: true, already: true, version: fait.version ?? null, chemin: fait.chemin ?? null });
    const prep = await preparer(base, b, langue);
    if (prep.erreur) return prep.erreur;
    const r = await publierParAgent(base, purger, { id: b.id, langue, contenu: prep.contenu, version: prep.version });
    if (!r.ok) return r;
    const res = await r.json();
    await marquer(base, pid, { cible: b.cible, id: b.id, langue, version: res.version, chemin: res.chemin ?? null });
    return json(200, { ok: true, version: res.version, chemin: res.chemin ?? null, purge: res.purge });
  } catch (e) {
    console.error('agent-ecriture :', e.message);
    return json(503, { erreur: 'base' });
  }
}
