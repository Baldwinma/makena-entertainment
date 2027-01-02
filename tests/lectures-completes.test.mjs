// Lectures au-delà de 1000 lignes (PostgREST coupe sans prévenir) et panne de la base à la connexion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiterImages } from '../netlify/functions/lib/site/images.mjs';
import { baseSupabase } from '../netlify/functions/admin-site.mjs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
const NOM = '2026-12-brunch-abc1234567.webp';

/* base et stockage qui rendent 1000 lignes au plus, comme les vrais */
function faux(lignes, fichiers = []) {
  const suppr = [];
  const f = async (url, o = {}) => {
    const u = new URL(url);
    if (u.pathname === '/rest/v1/app_settings') {
      const de = Number(u.searchParams.get('offset') || 0), n = Math.min(1000, Number(u.searchParams.get('limit') || 1000));
      if (de) assert.match(u.searchParams.get('order') || '', /^key/, 'pages lues dans un ordre stable');
      return new Response(JSON.stringify(lignes.slice(de, de + n)), { status: 200 });
    }
    if (o.method === 'DELETE') { suppr.push(o.body); return new Response('[]', { status: 200 }); }
    const c = JSON.parse(o.body);
    return new Response(JSON.stringify(c.search ? [] : fichiers.slice(c.offset, c.offset + Math.min(1000, c.limit))), { status: 200 });
  };
  return { f, suppr };
}
const req = (q, method = 'GET') => new Request('https://x/.netlify/functions/admin-images?' + q, { method, headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
const bruit = Array.from({ length: 1500 }, (_, i) => ({ key: `site:liste:${String(i).padStart(5, '0')}`, value: '{}' }));
const page = { key: 'site:page:en:paris', value: JSON.stringify({ photo: `https://sb.test/storage/v1/object/public/site/envois/${NOM}` }) };

test('photo utilisée par une page située après la 1000e ligne : jamais supprimée', async () => {
  const s = faux([...bruit, page]);
  const r = await traiterImages(req('nom=' + NOM, 'DELETE'), { env: ENV, f: s.f });
  assert.equal(r.status, 409); assert.equal(s.suppr.length, 0);
});

test('Médias : toutes les photos, même au-delà de 1000 ; chacune une fois', async () => {
  const s = faux([], Array.from({ length: 2300 }, (_, i) => ({ name: `p${i}.webp`, created_at: '2026-12-01' })));
  const { images } = await (await traiterImages(req('action=liste'), { env: ENV, f: s.f })).json();
  assert.equal(images.length, 2300); assert.equal(new Set(images.map(i => i.nom)).size, 2300);
});

test('admin : listes de réglages complètes (codes promo utilisés plus de 1000 fois)', async () => {
  const b = baseSupabase(ENV, faux(bruit).f);
  assert.equal((await b.lister('site:liste:')).length, 1500);
  assert.equal((await b.lireTout('site:liste:')).length, 1500);
});

test('connexion pendant une panne de la base : « indisponible » (503), jamais « mauvais mot de passe », et pas compté', async () => {
  Object.assign(process.env, { ...ENV, ADMIN_USERNAME: 'patron', ADMIN_PASSWORD: 'mot-de-passe-patron' });
  utiliserBase(fausseBase({ app_settings: [] }));
  const comptes = require('../netlify/functions/lib/comptes.js');
  const { handler } = require('../netlify/functions/admin-login.js');
  const essai = password => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '3.3.3.3' }, body: JSON.stringify({ username: 'ama', password }) });
  const vrai = globalThis.fetch, err = console.error; console.error = () => {};
  try {
    globalThis.fetch = async () => new Response('', { status: 500 });
    for (let i = 0; i < 10; i++) {
      const r = await essai('mot-de-passe-ama');
      assert.equal(r.statusCode, 503, `essai ${i + 1}`); assert.doesNotMatch(r.body, /Invalid admin/);
    }
    globalThis.fetch = async () => new Response(JSON.stringify([{ value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash: comptes.hacher('mot-de-passe-ama') }]) }]), { status: 200 });
    const r = await essai('mot-de-passe-ama');
    assert.notEqual(r.statusCode, 429, 'la panne n’a pas bloqué la personne');
  } finally { globalThis.fetch = vrai; console.error = err; }
});
