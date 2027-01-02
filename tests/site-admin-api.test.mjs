// API de l'admin du site : seules les clés « site: » de app_settings sont écrites, contenu validé, conflits détectés.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const JETON = createAdminToken('lea');

/** Base en mémoire qui imite app_settings ; `ecrites` garde chaque clé touchée. */
function baseMemoire(depart = {}, { enPanne = false } = {}) {
  const m = new Map(Object.entries(depart));
  let n = 0;
  const b = {
    ecrites: [], supprimees: [],
    async lire(cle) { if (enPanne) throw new Error('panne'); return m.has(cle) ? { key: cle, ...m.get(cle) } : null; },
    async lireTout(pre) { if (enPanne) throw new Error('panne'); return [...m].filter(([k]) => k.startsWith(pre)).map(([key, v]) => ({ key, ...v })); },
    async lister(prefixe) { if (enPanne) throw new Error('panne'); return [...m].filter(([k]) => k.startsWith(prefixe)).map(([key, v]) => ({ key, updated_at: v.updated_at, updated_by: v.updated_by })); },
    async ecrire(cle, valeur, { version, qui }) {
      if (enPanne) throw new Error('panne');
      const actuelle = m.get(cle);
      if ((actuelle?.updated_at ?? null) !== (version ?? null)) return { conflit: { key: cle, ...actuelle } };
      const ligne = { value: valeur, updated_at: `2026-12-10T10:00:0${++n}+00:00`, updated_by: qui };
      m.set(cle, ligne); b.ecrites.push(cle);
      return { version: ligne.updated_at };
    },
    async supprimer(cle) { if (enPanne) throw new Error('panne'); m.delete(cle); b.supprimees.push(cle); },
    m,
  };
  return b;
}

const purges = [];
const purger = async tags => { purges.push(tags); return true; };
const appel = (base, { methode = 'GET', query = '', corps, jeton = JETON } = {}) => traiter(
  new Request('https://makenaevents.com/.netlify/functions/admin-site' + query, {
    method: methode, headers: { ...(jeton ? { authorization: 'Bearer ' + jeton } : {}), 'content-type': 'application/json' },
    body: corps ? JSON.stringify(corps) : undefined,
  }), { base, purger });
const lire = async r => ({ statut: r.status, corps: await r.json() });

test('sans jeton : 401, rien lu ni écrit', async () => {
  const b = baseMemoire();
  for (const r of [await appel(b, { query: '?action=liste', jeton: '' }), await appel(b, { methode: 'POST', jeton: 'faux.jeton', corps: { action: 'publier', id: 'portimao', contenu: {} } })]) {
    assert.equal(r.status, 401);
  }
  assert.deepEqual(b.ecrites, []);
});

test('liste : toutes les pages de l’index, plus le contenu commun, avec la date de publication', async () => {
  const b = baseMemoire({ 'site:page:en:portimao': { value: '{}', updated_at: 't1', updated_by: 'sam' } });
  const { statut, corps } = await lire(await appel(b, { query: '?action=liste' }));
  assert.equal(statut, 200);
  const p = corps.pages.find(x => x.id === 'portimao');
  assert.equal(p.chemin, '/portimao');
  assert.equal(p.maj, 't1'); assert.equal(p.par, 'sam');
  assert.ok(corps.pages.some(x => x.id === 'commun' && x.modele === 'commun'));
  assert.ok(corps.pages.some(x => x.id === '404'));
});

test('page : schéma, contenu par défaut et versions', async () => {
  const { statut, corps } = await lire(await appel(baseMemoire(), { query: '?action=page&id=portimao' }));
  assert.equal(statut, 200);
  assert.equal(corps.page.modele, 'festival');
  assert.ok(Array.isArray(corps.schema) && corps.schema.some(c => c.cle === 'seo_titre'));
  assert.equal(corps.source, 'defaut');
  assert.match(JSON.stringify(corps.contenu), /Makena returns to Portimão/);
  assert.deepEqual(corps.versions, { brouillon: null, publie: null });
});

test('page : le brouillon passe avant le publié', async () => {
  const b = baseMemoire({
    'site:page:en:privacy': { value: JSON.stringify({ ...DEFAUTS.privacy, titre: 'Publié' }), updated_at: 'p1', updated_by: 'sam' },
    'site:brouillon:en:privacy': { value: JSON.stringify({ ...DEFAUTS.privacy, titre: 'Brouillon' }), updated_at: 'b1', updated_by: 'lea' },
  });
  const { corps } = await lire(await appel(b, { query: '?action=page&id=privacy' }));
  assert.equal(corps.source, 'brouillon');
  assert.equal(corps.contenu.titre, 'Brouillon');
  assert.deepEqual(corps.versions, { brouillon: 'b1', publie: 'p1' });
});

test('id inconnu : 404 ; langue inconnue : 400', async () => {
  assert.equal((await appel(baseMemoire(), { query: '?action=page&id=nexiste-pas' })).status, 404);
  assert.equal((await appel(baseMemoire(), { query: '?action=page&id=privacy&langue=de' })).status, 400);
});

test('contenu invalide : 400 avec erreurs par champ, rien n’est écrit', async () => {
  const b = baseMemoire();
  const { statut, corps } = await lire(await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: '' }, version: null } }));
  assert.equal(statut, 400);
  assert.ok(corps.erreurs.some(e => e.champ === 'titre' && e.message.fr === 'obligatoire'));
  assert.deepEqual(b.ecrites, []);
  assert.deepEqual(purges.filter(t => t.includes('page-privacy')), []);
});

test('brouillon : écrit site:brouillon:en:<id>, sans purge', async () => {
  const b = baseMemoire(); purges.length = 0;
  const { statut, corps } = await lire(await appel(b, { methode: 'POST', corps: { action: 'brouillon', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: 'Nouveau' }, version: null } }));
  assert.equal(statut, 200);
  assert.ok(corps.version);
  assert.deepEqual(b.ecrites, ['site:brouillon:en:privacy']);
  assert.equal(JSON.parse(b.m.get('site:brouillon:en:privacy').value).titre, 'Nouveau');
  assert.deepEqual(purges, []);
});

test('publier : écrit site:page:en:<id>, efface le brouillon et purge la page', async () => {
  const b = baseMemoire({ 'site:brouillon:en:privacy': { value: '{}', updated_at: 'b1', updated_by: 'lea' } }); purges.length = 0;
  const { statut, corps } = await lire(await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: 'Privacy 2027' }, version: null } }));
  assert.equal(statut, 200);
  assert.equal(corps.purge, true);
  assert.deepEqual(b.ecrites, ['site:page:en:privacy', 'site:historique:en:privacy']);
  assert.deepEqual(b.supprimees, ['site:brouillon:en:privacy']);
  assert.deepEqual(purges, [['page-privacy']]);
});

test('publier le contenu commun purge tout le site', async () => {
  const b = baseMemoire(); purges.length = 0;
  const r = await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'commun', contenu: DEFAUTS.commun, version: null } });
  assert.equal(r.status, 200);
  assert.deepEqual(purges, [['site']]);
});

test('purge en échec : la publication réussit et le signale', async () => {
  const b = baseMemoire();
  const r = await traiter(new Request('https://x/a', { method: 'POST', headers: { authorization: 'Bearer ' + JETON }, body: JSON.stringify({ action: 'publier', id: 'privacy', contenu: DEFAUTS.privacy, version: null }) }), { base: b, purger: async () => { throw new Error('api'); } });
  const corps = await r.json();
  assert.equal(r.status, 200);
  assert.equal(corps.purge, false);
});

test('deux onglets publient la même page : le second reçoit un conflit 409 qui nomme l’auteur', async () => {
  const b = baseMemoire();
  const premier = await lire(await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'terms', contenu: DEFAUTS.terms, version: null } }));
  assert.equal(premier.statut, 200);
  const second = await lire(await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'terms', contenu: { ...DEFAUTS.terms, titre: 'Autre' }, version: null } }));
  assert.equal(second.statut, 409);
  assert.equal(second.corps.par, 'lea');
  assert.equal(second.corps.maj, premier.corps.version);
  assert.equal(b.ecrites.filter(k => k.startsWith('site:page:')).length, 1);
});

test('rétablir : efface le brouillon seulement', async () => {
  const b = baseMemoire({ 'site:brouillon:en:terms': { value: '{}', updated_at: 'b1', updated_by: 'lea' } });
  const r = await appel(b, { methode: 'POST', corps: { action: 'retablir', id: 'terms' } });
  assert.equal(r.status, 200);
  assert.deepEqual(b.supprimees, ['site:brouillon:en:terms']);
  assert.deepEqual(b.ecrites, []);
});

test('archiver : écrit site:index avec la page archivée ; l’accueil, la 404 et le commun sont protégés', async () => {
  const b = baseMemoire(); purges.length = 0;
  const r = await lire(await appel(b, { methode: 'POST', corps: { action: 'archiver', id: 'jamaica', versionIndex: null } }));
  assert.equal(r.statut, 200);
  const index = JSON.parse(b.m.get('site:index').value);
  assert.equal(index.find(p => p.id === 'jamaica').statut, 'archive');
  assert.equal(index.find(p => p.id === 'afriskii').statut, 'publie');
  assert.deepEqual(purges, [['site']]);
  for (const id of ['accueil', '404', 'commun']) {
    assert.equal((await appel(b, { methode: 'POST', corps: { action: 'archiver', id, versionIndex: r.corps.version } })).status, 400, id);
  }
});

test('français : écrit site:page:fr:<id>', async () => {
  const b = baseMemoire();
  const r = await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'terms', langue: 'fr', contenu: DEFAUTS.terms, version: null } });
  assert.equal(r.status, 200);
  assert.deepEqual(b.ecrites, ['site:page:fr:terms', 'site:historique:fr:terms']);
});

test('base indisponible : 503 « base », jamais d’exception', async () => {
  const b = baseMemoire({}, { enPanne: true });
  const r = await lire(await appel(b, { query: '?action=liste' }));
  assert.equal(r.statut, 503);
  assert.equal(r.corps.erreur, 'base');
});

test('aucune écriture hors des clés site: , action inconnue refusée, corps trop gros refusé', async () => {
  const b = baseMemoire();
  assert.equal((await appel(b, { methode: 'POST', corps: { action: 'supprimer-tout', id: 'terms' } })).status, 400);
  assert.equal((await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'terms', contenu: { ...DEFAUTS.terms, x: 'a'.repeat(600_000) }, version: null } })).status, 413);
  await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'terms', contenu: DEFAUTS.terms, version: null } });
  await appel(b, { methode: 'POST', corps: { action: 'brouillon', id: 'commun', contenu: DEFAUTS.commun, version: null } });
  assert.ok(b.ecrites.length > 0 && b.ecrites.every(k => k.startsWith('site:')), b.ecrites.join());
});

test('chaque modèle a un schéma sérialisable pour le formulaire', () => {
  for (const [id, m] of Object.entries(MODELES)) assert.deepEqual(JSON.parse(JSON.stringify(m.schema)), m.schema, id);
});

/* Accès réel à Supabase (REST) et purge Netlify, avec fetch simulé. */
import { baseSupabase, purgeurNetlify } from '../netlify/functions/admin-site.mjs';
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
function fetchSimule(reponses) {
  const appels = [];
  const f = async (url, o = {}) => { appels.push({ url, methode: o.method || 'GET', corps: o.body }); const [s, c] = reponses.shift(); return new Response(JSON.stringify(c), { status: s }); };
  return { f, appels };
}

test('REST : une mise à jour ne remplace la ligne que si sa date n’a pas changé', async () => {
  const { f, appels } = fetchSimule([[200, [{ updated_at: 'v2' }]]]);
  const r = await baseSupabase(ENV, f).ecrire('site:page:en:terms', '{}', { version: '2026-12-10T10:00:00+00:00', qui: 'lea' });
  assert.deepEqual(r, { version: 'v2' });
  assert.equal(appels[0].methode, 'PATCH');
  assert.match(appels[0].url, /key=eq\.site%3Apage%3Aen%3Aterms&updated_at=eq\.2026-12-10T10%3A00%3A00%2B00%3A00$/);
});

test('REST : ligne changée entre-temps (0 ligne) ou déjà créée (409) → conflit avec l’auteur', async () => {
  const a = fetchSimule([[200, []], [200, [{ key: 'k', updated_at: 'v3', updated_by: 'sam' }]]]);
  assert.equal((await baseSupabase(ENV, a.f).ecrire('site:x', '{}', { version: 'v1', qui: 'lea' })).conflit.updated_by, 'sam');
  const b = fetchSimule([[409, {}], [200, [{ key: 'k', updated_at: 'v3', updated_by: 'sam' }]]]);
  const r = await baseSupabase(ENV, b.f).ecrire('site:x', '{}', { version: null, qui: 'lea' });
  assert.equal(b.appels[0].methode, 'POST');
  assert.equal(r.conflit.updated_at, 'v3');
});

test('REST : erreur serveur ou Supabase non configuré → exception (l’admin répond 503)', async () => {
  const { f } = fetchSimule([[500, {}]]);
  await assert.rejects(baseSupabase(ENV, f).lire('site:index'));
  await assert.rejects(baseSupabase({}, f).lire('site:index'));
});

test('purge : appelle l’API Netlify avec les étiquettes ; faux sans jeton', async () => {
  const { f, appels } = fetchSimule([[202, {}]]);
  assert.equal(await purgeurNetlify({ NETLIFY_PURGE_API_TOKEN: 't', SITE_ID: 's' }, f)(['page-terms']), true);
  assert.deepEqual(JSON.parse(appels[0].corps), { site_id: 's', cache_tags: ['page-terms'] });
  assert.equal(await purgeurNetlify({}, f)(['site']), false);
});

test('corps JSON qui n’est pas un objet (null, tableau, nombre) : 400, pas une panne de base', async () => {
  for (const texte of ['null', '[]', '3']) {
    const r = await traiter(new Request('https://x/a', { method: 'POST', headers: { authorization: 'Bearer ' + JETON }, body: texte }), { base: baseMemoire(), purger: async () => true });
    assert.equal(r.status, 400, texte);
  }
});

test('publier une destination purge tout le site (le menu liste ses dates)', async () => {
  const b = baseMemoire();
  purges.length = 0;
  const r = await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'dc', langue: 'en', contenu: DEFAUTS.dc } });
  assert.equal(r.status, 200);
  assert.deepEqual(purges.at(-1), ['site']);
});

test('page : adresses des pages en ligne proposées pour les champs lien', async () => {
  const { corps } = await lire(await appel(baseMemoire(), { query: '?action=page&id=accueil' }));
  assert.ok(Array.isArray(corps.liens));
  const portimao = corps.liens.find(l => l.chemin === '/portimao');
  assert.ok(portimao && typeof portimao.titre === 'string');
  assert.ok(corps.liens.every(l => l.chemin.startsWith('/')));
});

test('publier une page voyage purge tout le site (l’accueil reprend ses dates)', async () => {
  const b = baseMemoire();
  purges.length = 0;
  const r = await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'jamaica', langue: 'en', contenu: DEFAUTS.jamaica } });
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(purges.at(-1), ['site']);
});

test('historique des pages : republier le même contenu n’ajoute pas de version', async () => {
  const b = baseMemoire();
  const contenu = { ...DEFAUTS.privacy, titre: 'Privacy v2' };
  const r1 = await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', langue: 'en', contenu } });
  const { version } = await r1.json();
  await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', langue: 'en', contenu, version } });
  const h = await (await appel(b, { query: '?action=historique&id=privacy' })).json();
  assert.equal(h.versions.length, 1, JSON.stringify(h.versions));
});

test('liste : pastille « brouillon » quand un brouillon attend (la base ne renvoie pas la valeur)', async () => {
  const b = baseMemoire();
  await appel(b, { methode: 'POST', corps: { action: 'brouillon', id: 'privacy', contenu: DEFAUTS.privacy, version: null } });
  const { corps } = await lire(await appel(b, { query: '?action=liste' }));
  assert.equal(corps.pages.find(p => p.id === 'privacy').brouillon, true);
  assert.equal(corps.pages.find(p => p.id === 'terms').brouillon, false);
});

test('publier ou rétablir ne supprime pas un brouillon plus récent d’un autre éditeur', async () => {
  const b = baseMemoire();
  const v1 = (await lire(await appel(b, { methode: 'POST', corps: { action: 'brouillon', id: 'privacy', contenu: DEFAUTS.privacy, version: null } }))).corps.version;
  /* B enregistre par-dessus : le brouillon passe en v2 */
  await appel(b, { methode: 'POST', corps: { action: 'brouillon', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: 'B' }, version: v1 } });
  const pub = await lire(await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: DEFAUTS.privacy, version: null, versionBrouillon: v1 } }));
  assert.equal(pub.statut, 409);
  assert.ok(b.m.has('site:brouillon:en:privacy'), 'brouillon de B gardé');
  assert.ok(!b.m.has('site:page:en:privacy'), 'rien publié');
  const ret = await lire(await appel(b, { methode: 'POST', corps: { action: 'retablir', id: 'privacy', versionBrouillon: v1 } }));
  assert.equal(ret.statut, 409);
  assert.ok(b.m.has('site:brouillon:en:privacy'));
  /* avec la bonne version, la publication passe et retire le brouillon */
  const v2 = b.m.get('site:brouillon:en:privacy').updated_at;
  assert.equal((await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: DEFAUTS.privacy, version: null, versionBrouillon: v2 } })).status, 200);
  assert.ok(!b.m.has('site:brouillon:en:privacy'));
});

test('restaurer « l’original » (le: null) refusé si l’historique a bougé', async () => {
  const b = baseMemoire();
  await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: 'Un' }, version: null } });
  /* la liste montrait [original] en n=0 ; une publication passe : [v1, original] */
  const v = b.m.get('site:page:en:privacy').updated_at;
  await appel(b, { methode: 'POST', corps: { action: 'publier', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre: 'Deux' }, version: v } });
  const r = await appel(b, { methode: 'POST', corps: { action: 'restaurer', id: 'privacy', n: 0, le: null, version: null } });
  assert.equal(r.status, 409);
});
