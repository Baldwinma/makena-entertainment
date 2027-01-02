// Fonction de l'admin du site (/.netlify/functions/admin-site). Lit et écrit uniquement les clés « site: » de app_settings
// par l'API REST de Supabase (clé de service côté serveur), puis purge le cache CDN des pages publiées.
import { traiter } from './lib/site/admin.mjs';

const DELAI_MS = 5000, PAGE = 1000;

/** Accès à app_settings. Écriture conditionnelle : la ligne n'est remplacée que si sa date n'a pas changé (pas de conflit silencieux). */
export function baseSupabase(env = process.env, f = fetch) {
  const url = env.SUPABASE_URL, k = env.SUPABASE_SERVICE_ROLE_KEY;
  const t = `${url}/rest/v1/app_settings`;
  const h = extra => ({ apikey: k, Authorization: `Bearer ${k}`, 'content-type': 'application/json', ...extra });
  const appel = async (adresse, o = {}) => {
    if (!url || !k) throw new Error('Supabase non configuré');
    const r = await f(adresse, { ...o, headers: h(o.headers), signal: AbortSignal.timeout(DELAI_MS) });
    return r;
  };
  /* par pages de 1000 (plafond de la base) : aucune ligne oubliée */
  const tout = async (adresse, quoi) => {
    const lignes = [];
    for (let debut = 0; ; debut += PAGE) {
      const r = await appel(`${adresse}&order=key&limit=${PAGE}&offset=${debut}`);
      if (!r.ok) throw new Error(`${quoi} ${r.status}`);
      const lot = await r.json();
      lignes.push(...lot);
      if (lot.length < PAGE) return lignes;
    }
  };
  const egal = v => 'eq.' + encodeURIComponent(v);
  const lire = async cle => {
    const r = await appel(`${t}?select=key,value,updated_at,updated_by&key=${egal(cle)}`);
    if (!r.ok) throw new Error('lecture ' + r.status);
    return (await r.json())[0] || null;
  };
  return {
    lire,
    async lister(prefixe) {
      return tout(`${t}?select=key,updated_at,updated_by&key=like.${encodeURIComponent(prefixe)}*`, 'liste');
    },
    /** Lignes complètes (valeur comprise) d'un préfixe, en une lecture : la liste des pages ne lit plus page par page. */
    async lireTout(prefixe) {
      return tout(`${t}?select=key,value,updated_at,updated_by&key=like.${encodeURIComponent(prefixe)}*`, 'lecture groupée');
    },
    async ecrire(cle, valeur, { version, qui }) {
      const ligne = { value: valeur, updated_at: new Date().toISOString(), updated_by: qui };
      const r = version
        ? await appel(`${t}?key=${egal(cle)}&updated_at=${egal(version)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(ligne) })
        : await appel(t, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ key: cle, ...ligne }) });
      if (r.status === 409) return { conflit: await lire(cle) };
      if (!r.ok) throw new Error('écriture ' + r.status);
      const lignes = await r.json();
      if (!lignes.length) return { conflit: await lire(cle) };
      return { version: lignes[0].updated_at };
    },
    /** Ce billet a-t-il déjà été vendu ? Billets émis (par identifiant), puis commandes (par nom : pass). Lève si illisible. */
    async vendu({ id, nom }) {
      for (const q of [`event_tickets?select=ticket_code&ticket_id=${egal(id)}`, `event_orders?select=id&event_name=${egal(nom)}`]) {
        const r = await appel(`${url}/rest/v1/${q}&limit=1`);
        if (!r.ok) throw new Error('ventes ' + r.status);
        if ((await r.json()).length) return true;
      }
      return false;
    },
    /** Ce séjour a-t-il des réservations ? Lève si illisible. */
    async reserve(code) {
      const r = await appel(`${url}/rest/v1/trip_bookings?select=id&trip_id=${egal(code)}&payment_status=neq.pending&limit=1`);
      if (!r.ok) throw new Error('réservations ' + r.status);
      return (await r.json()).length > 0;
    },
    async supprimer(cle) {
      const r = await appel(`${t}?key=${egal(cle)}`, { method: 'DELETE' });
      if (!r.ok) throw new Error('suppression ' + r.status);
    },
  };
}

/** Purge par étiquettes (API Netlify). Jeton et site fournis par Netlify à l'exécution ; faux si absents. */
export function purgeurNetlify(env = process.env, f = fetch) {
  return async tags => {
    const jeton = env.NETLIFY_PURGE_API_TOKEN, site = env.SITE_ID;
    if (!jeton || !site) return false;
    const r = await f('https://api.netlify.com/api/v1/purge', {
      method: 'POST', headers: { 'content-type': 'application/json; charset=utf8', Authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ site_id: site, cache_tags: tags }), signal: AbortSignal.timeout(DELAI_MS),
    });
    return r.ok;
  };
}

export default req => traiter(req, { base: baseSupabase(), purger: purgeurNetlify() });
