// Outillage des tests de l'admin : base app_settings en mémoire et ouverture de /admin avec les fonctions simulées.
import { createRequire } from 'node:module';
import { horsLigne } from './aide.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
export const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');

export function baseMemoire() {
  const m = new Map(); let n = 0;
  return {
    m, appels: [],
    async lire(k) { return m.has(k) ? { key: k, ...m.get(k) } : null; },
    /* comme la vraie base : clé, date et auteur seulement, jamais la valeur */
    async lireTout(pre) { return [...m].filter(([k]) => k.startsWith(pre)).map(([key, v]) => ({ key, ...v })); },
    async lister(pre) { return [...m].filter(([k]) => k.startsWith(pre)).map(([key, v]) => ({ key, updated_at: v.updated_at, updated_by: v.updated_by })); },
    async ecrire(k, value, { version, qui }) {
      if ((m.get(k)?.updated_at ?? null) !== (version ?? null)) return { conflit: { key: k, ...m.get(k) } };
      const l = { value, updated_at: `2026-12-10T10:0${++n}:00+00:00`, updated_by: qui }; m.set(k, l); return { version: l.updated_at };
    },
    async vendu() { return false; }, /* aucun billet vendu ; un test remplace cette fonction */
    async reserve() { return false; }, /* aucun séjour réservé, idem */
    async supprimer(k) { m.delete(k); },
  };
}


/** Réponses d'une session vraiment coupée : le premier envoi est refusé, et la vérification qui suit aussi. */
export function sessionCoupee() {
  let etape = 0;
  const refus = { status: 401, contentType: 'application/json', body: '{"erreur":"connexion"}' };
  return async q => { if (etape === 0 && q.method() === 'POST') { etape = 1; return refus; } if (etape === 1 && /action=moi/.test(q.url())) { etape = 2; return refus; } return null; };
}

/** Ouvre /admin (navigateur `b`, serveur `srv`) ; `routes` ajoute des réponses simulées ; `connecte` pose un jeton valide ; `api` remplace la réponse de admin-site si fournie. */
/* contexte : options du contexte navigateur (userAgent…) ; avant : script lancé avant la page. */
/* sections : 'toutes' (par défaut, l'éditeur montre toutes ses sections comme avant) ou 'une' (une section à la fois). */
export async function ouvrirAdmin(b, srv, { largeur = 1280, connecte = true, jeton, base = baseMemoire(), api, langue, routes = {}, sections = 'toutes', contexte = {}, avant } = {}) {
  /* animations réduites par défaut : les tests mesurent la mise en page, pas un écran en train d'arriver (contexte: { reducedMotion: 'no-preference' } pour tester une animation) */
  const ctx = await b.newContext({ viewport: { width: largeur, height: 900 }, reducedMotion: 'reduce', ...contexte }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); if (process.env.DBG) { p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => console.log('CON', m.text())); }
  p.requetes = [];
  await p.route('**/.netlify/functions/admin-login', r => {
    const { username, password } = JSON.parse(r.request().postData());
    if (password !== 'bon') return r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Invalid credentials."}' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ token: createAdminToken(username) }) });
  });
  await p.route('**/.netlify/functions/admin-site*', async r => {
    const q = r.request();
    p.requetes.push({ url: q.url(), methode: q.method(), corps: q.postData() ? JSON.parse(q.postData()) : null });
    if (api) { const x = await api(q); if (x) return r.fulfill(x); }
    const rep = await traiter(new Request(q.url(), { method: q.method(), headers: q.headers(), body: q.postData() || undefined }), { base, purger: async () => true });
    r.fulfill({ status: rep.status, contentType: 'application/json', body: await rep.text() });
  });
  for (const [motif, f] of Object.entries(routes)) await p.route(motif, f);
  await p.addInitScript(([j, l, s]) => { if (self !== top) return; /* pas depuis les vignettes : elles remettraient l'ancien jeton */ try { if (j) localStorage.setItem('makena_admin_token', j); if (l) localStorage.setItem('mk-admin-langue', l); if (s && localStorage.getItem('mk-admin-sections') === null) localStorage.setItem('mk-admin-sections', s); } catch { /* iframe sandbox (aperçu) */ } }, [connecte ? (jeton || createAdminToken('lea')) : '', langue || '', sections]);
  if (avant) await p.addInitScript(avant);
  await p.goto(srv.url + '/admin');
  return p;
}


/** Écran Billets : ouvre la soirée `id` (ligne → panneau), en cherchant l'onglet (destination ou archives) où elle est rangée. */
export async function ouvrirSoiree(p, id) {
  const bt = `[data-bp-modifier="${id}"]`;
  await p.waitForSelector('[data-bp-carte]');
  for (const o of await p.$$eval('[data-bp-onglet]', l => l.map(x => x.dataset.bpOnglet))) {
    if (await p.$(bt)) break;
    await p.click(`[data-bp-onglet="${o}"]`);
  }
  await p.click(bt);
  await p.waitForSelector(`[data-bp-panneau="${id}"]`);
}
