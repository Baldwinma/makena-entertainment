// La cloche de l'Admin, côté serveur : tout y arrive sans téléphone abonné ; lu, corbeille et effacé restent propres à chaque compte.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
fauxModule('web-push', { generateVAPIDKeys: () => ({ publicKey: 'PUB', privateKey: 'PRIVEE' }), sendNotification: async () => {} });
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test', ADMIN_USERNAME: 'chef', ADMIN_PASSWORD: 'mdp' });
const push = require('../netlify/functions/lib/push.js'), dire = require('../netlify/functions/lib/push-messages.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js'), { handler } = require('../netlify/functions/admin-notifications.js');
const appel = async (corps, { nom = 'chef', role = 'proprietaire', q = {}, jeton } = {}) => {
  const r = await handler({ httpMethod: corps ? 'POST' : 'GET', queryStringParameters: q, headers: { authorization: 'Bearer ' + (jeton ?? createAdminToken(nom, { role })) }, body: corps && JSON.stringify(corps) });
  return { statut: r.statusCode, d: JSON.parse(r.body) };
};
let base;
beforeEach(() => { base = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(base); push.oublier(); });
const faire = (action, ids, o) => appel({ action, ids }, o);

test('sans téléphone abonné, la notification entre dans la cloche, une seule fois, dans la langue demandée', async () => {
  await push.prevenir('inscrit', dire.inscrit('notif', 'paris'), { id: 'a' }); await push.prevenir('inscrit', dire.inscrit('notif', 'paris'), { id: 'a' });
  await new Promise(r => setTimeout(r, 5)); await push.prevenir('message', dire.contact('refunds'), { id: 'b' });
  const { d } = await appel(); assert.equal(d.nonLus, 2); assert.deepEqual(d.liste.map(x => x.type), ['message', 'inscrit'], 'la plus récente en haut');
  assert.equal(d.liste[1].titre, 'Nouvel inscrit'); assert.equal((await appel(null, { q: { langue: 'en' } })).d.liste[1].titre, 'New sign-up');
  assert.deepEqual((await appel(null, { q: { n: '1' } })).d, { nonLus: 2 });
});
test('lire, non lue, corbeille, remettre, effacer pour de bon : jamais chez un autre propriétaire', async () => {
  for (const id of ['a', 'b']) await push.prevenir('vente', dire.vente({ id, amount_total: 1000, currency: 'eur' }, []), { id });
  const [x, y] = (await appel()).d.liste.map(l => l.id);
  assert.equal((await faire('lire', [x, y])).d.nonLus, 0); assert.equal((await faire('nonlu', [x])).d.nonLus, 1);
  assert.equal((await faire('supprimer', [x])).d.liste.length, 2, 'pas encore dans la corbeille : rien n’est effacé');
  let d = (await faire('effacer', [x])).d; assert.equal(d.nonLus, 0); assert.ok(d.liste.find(l => l.id === x).corbeille);
  assert.equal((await faire('remettre', [x])).d.nonLus, 1);
  await faire('effacer', [x]); d = (await faire('supprimer', [x])).d; assert.deepEqual(d.liste.map(l => l.id), [y]); assert.equal((await appel()).d.liste.length, 1);
  await push.prevenir('vente', dire.vente({ id: 'a' }, []), { id: 'a' }); await push.prevenir('vente', dire.vente({ id: 'b' }, []), { id: 'b' }); assert.equal((await appel()).d.liste.length, 1, 'effacée : elle ne revient pas');
  process.env.ADMIN_USERS = 'autre:mdp2'; try { d = (await appel(null, { nom: 'autre' })).d; assert.equal(d.nonLus, 2); assert.equal(d.liste.length, 2); } finally { delete process.env.ADMIN_USERS; }
});
test('accès : propriétaire seulement ; demandes mal formées refusées', async () => {
  assert.equal((await appel(null, { jeton: '' })).statut, 401); for (const role of ['editeur', 'accueil']) assert.equal((await appel(null, { role })).statut, 403);
  for (const c of [{ action: 'lire' }, { action: 'lire', ids: [] }, { action: 'lire', ids: ['../x'] }, { action: 'tout', ids: ['a'.repeat(24)] }, { action: 'lire', ids: Array(501).fill('a'.repeat(24)) }]) assert.equal((await appel(c)).statut, 400);
  assert.equal((await faire('effacer', ['a'.repeat(24)])).d.liste.length, 0);
});
