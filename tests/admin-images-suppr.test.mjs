// Images de l'admin : suppression d'une image envoyée (jamais une image encore utilisée sur le site).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiterImages } from '../netlify/functions/lib/site/images.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
const NOM = '2026-12-brunch-abc1234567.webp';
const URL_IMG = `https://sb.test/storage/v1/object/public/site/envois/${NOM}`;

function stockage(lignes = []) {
  const appels = [];
  const f = async (url, o = {}) => {
    appels.push({ url, methode: o.method || 'GET', corps: o.body });
    if (url.includes('/rest/v1/app_settings')) return new Response(JSON.stringify(lignes), { status: 200 });
    return new Response('[]', { status: 200 });
  };
  return { f, appels };
}
const suppr = (nom, jeton = createAdminToken('lea')) => new Request('https://x/.netlify/functions/admin-images?nom=' + encodeURIComponent(nom), { method: 'DELETE', headers: { authorization: 'Bearer ' + jeton } });

test('supprimer une image envoyée et inutilisée : retirée de site/envois', async () => {
  const s = stockage([{ key: 'site:page:en:accueil', value: { hero: { photo: 'images/x.webp' } } }]);
  const r = await traiterImages(suppr(NOM), { env: ENV, f: s.f });
  assert.equal(r.status, 200);
  const d = s.appels.find(a => a.methode === 'DELETE');
  assert.match(d.url, /\/storage\/v1\/object\/site$/);
  assert.deepEqual(JSON.parse(d.corps), { prefixes: [`envois/${NOM}`] });
  const l = s.appels.find(a => a.url.includes('/rest/v1/'));
  assert.match(decodeURIComponent(l.url), /key=like\.site:\*/);
  assert.match(decodeURIComponent(l.url), /key=not\.like\.site:historique:\*/, 'l’historique ne bloque pas');
  assert.match(decodeURIComponent(l.url), /key=not\.like\.site:sauvegarde:\*/, 'une copie de sécurité non plus');
});

test('image encore utilisée : 409 avec les pages, rien supprimé', async () => {
  const s = stockage([{ key: 'site:page:en:accueil', value: { galerie: [{ photo: URL_IMG }] } }, { key: 'site:brouillon:en:portimao', value: JSON.stringify({ photo: URL_IMG }) }]);
  const r = await traiterImages(suppr(NOM), { env: ENV, f: s.f });
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { erreur: 'utilisee', pages: ['accueil', 'portimao'] });
  assert.equal(s.appels.filter(a => a.methode === 'DELETE').length, 0);
});

test('nom douteux : 400 sans aucun appel', async () => {
  for (const n of ['../x.webp', 'a/b.webp', 'x.svg', '', '.emptyFolderPlaceholder']) {
    const s = stockage();
    assert.equal((await traiterImages(suppr(n), { env: ENV, f: s.f })).status, 400, n);
    assert.equal(s.appels.length, 0, n);
  }
});

test('sans jeton : 401', async () => {
  const s = stockage();
  assert.equal((await traiterImages(suppr(NOM, 'faux'), { env: ENV, f: s.f })).status, 401);
  assert.equal(s.appels.length, 0);
});
