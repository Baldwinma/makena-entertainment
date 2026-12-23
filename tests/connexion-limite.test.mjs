// Connexion à l'admin : les essais ratés sont comptés dans la base, pas seulement dans la mémoire d'une fonction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test', ADMIN_USERNAME: 'lea', ADMIN_PASSWORD: 'bon-mot-de-passe' });
globalThis.fetch = async () => new Response('[]', { status: 200 });
const muet = async f => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };
/* fonction rechargée à chaque essai : comme une nouvelle instance, mémoire vide */
const essai = (password, ip = '1.1.1.1') => muet(() => {
  delete require.cache[require.resolve('../netlify/functions/admin-login.js')];
  return require('../netlify/functions/admin-login.js').handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': ip }, body: JSON.stringify({ username: 'lea', password }) });
});
const base0 = erreurs => { const b = fausseBase({ app_settings: [] }, { erreurs }); utiliserBase(b); return b; };

test('8 échecs, chacun sur une instance neuve : le 9e essai est bloqué, même avec le bon mot de passe', async () => {
  const b = base0();
  for (let i = 0; i < 8; i++) assert.equal((await essai('faux')).statusCode, 401);
  assert.equal((await essai('bon-mot-de-passe')).statusCode, 429);
  assert.equal((await essai('bon-mot-de-passe', '2.2.2.2')).statusCode, 200, 'une autre adresse n’est pas bloquée');
  assert.ok(!JSON.stringify(b.tables.app_settings).match(/1\.1\.1\.1|lea|faux/), 'ni adresse, ni nom, ni mot de passe en clair');
});

test('essais envoyés tous en même temps : au plus 8 mots de passe vérifiés', async () => {
  base0();
  const r = await Promise.all(Array.from({ length: 20 }, () => essai('faux')));
  assert.ok(r.filter(x => x.statusCode === 401).length <= 8);
});

test('connexion réussie : ses échecs sont effacés ; échecs de plus de 15 minutes oubliés', async () => {
  const b = base0();
  for (let i = 0; i < 3; i++) await essai('faux');
  assert.equal((await essai('bon-mot-de-passe')).statusCode, 200);
  assert.equal(b.tables.app_settings.length, 0);
  for (let i = 0; i < 8; i++) await essai('faux');
  for (const l of b.tables.app_settings) l.updated_at = new Date(Date.now() - 16 * 60000).toISOString();
  assert.equal((await essai('bon-mot-de-passe')).statusCode, 200);
});

test('base en panne : la connexion marche encore, le blocage en mémoire prend le relais', async () => {
  base0({ 'app_settings:insert': { message: 'panne' }, 'app_settings:select': { message: 'panne' }, 'app_settings:delete': { message: 'panne' } });
  const { statusCode } = await essai('faux');
  assert.equal(statusCode, 401);
});
