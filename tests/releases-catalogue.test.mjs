// Billets du catalogue (Welcome Party…) : releases renommées, retirées, rétablies, ajoutées et remises dans l'ordre depuis l'admin.
// Enregistré dans app_settings « site:paliers » ; le paiement et la disponibilité lisent ces releases.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { oublierCache } = require('../netlify/functions/lib/site-tickets.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const fn = require('../netlify/functions/admin-ticket-config.js');

let base, vrai;
before(() => {
  vrai = globalThis.fetch;
  /* lecture REST de app_settings par site-tickets.js : servie depuis la fausse base */
  globalThis.fetch = async url => {
    const u = decodeURIComponent(String(url));
    const like = /key=like\.([^*&]*)\*/.exec(decodeURIComponent(u))?.[1];
    const lignes = (base.tables.app_settings || []).filter(l => u.includes(`key=eq.${l.key}`) || (u.includes('key=in.') && u.includes(`"${l.key}"`)) || (like !== undefined && l.key.startsWith(like)));
    return new Response(JSON.stringify(lignes), { status: 200 });
  };
});
after(() => { globalThis.fetch = vrai; });

const appel = (methode, corps, role = 'proprietaire') => {
  oublierCache();
  return fn.handler({ httpMethod: methode, headers: { authorization: 'Bearer ' + createAdminToken('lea', { role }) }, body: corps ? JSON.stringify(corps) : '' });
};
const lire = async () => JSON.parse((await appel('GET')).body).tickets.find(t => t.id === 'pt27_welcome_party');
const neuf = () => { base = fausseBase({ ticket_config_overrides: [], app_settings: [] }, { reel: true }); utiliserBase(base); };

test('GET : billet du catalogue marqué, aucune release retirée au départ', async () => {
  neuf();
  const w = await lire();
  assert.equal(w.catalogue, true);
  assert.deepEqual(w.retirees, []);
  assert.deepEqual(w.tiers.map(x => x.id), ['tier_1', 'tier_2', 'tier_3', 'tier_4', 'tier_5', 'tier_6']);
});

test('renommer, retirer, ajouter : enregistré puis lu partout (admin, paiement)', async () => {
  neuf();
  const releases = [{ id: 'tier_1', nom: 'Community' }, { id: 'tier_2', nom: 'Early Bird' }, { id: 'tier_3', nom: 'First Release' }, { id: 'tier_4', nom: 'Second Release' }, { id: 'tier_5', nom: 'Third Release' }, { nom: 'Last Call', prix: 6000, capacite: 50 }];
  const r = await appel('POST', { action: 'releases', ticketId: 'pt27_welcome_party', releases });
  assert.equal(r.statusCode, 200, r.body);
  assert.ok(base.tables.app_settings.some(l => l.key === 'site:paliers'));
  const w = await lire();
  assert.deepEqual(w.tiers.map(x => [x.id, x.name]), [['tier_1', 'Community'], ['tier_2', 'Early Bird'], ['tier_3', 'First Release'], ['tier_4', 'Second Release'], ['tier_5', 'Third Release'], ['plus_1', 'Last Call']]);
  const ajout = w.tiers.at(-1);
  assert.deepEqual([ajout.defaultPrice, ajout.defaultCapacity], [6000, 50]);
  assert.deepEqual(w.retirees, [{ id: 'tier_6', name: 'Final Release' }]);
  assert.equal(catalogue.getTierDefinition('pt27_welcome_party', 'plus_1').amount, 6000, 'le paiement voit la nouvelle release');
  assert.equal(catalogue.getTierDefinition('pt27_welcome_party', 'tier_6'), null, 'release retirée : plus en vente');
});

test('rétablir une release retirée et changer l’ordre ; une release ajoutée garde son identifiant', async () => {
  neuf();
  await appel('POST', { action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community Release' }, { nom: 'Extra', prix: 1800, capacite: null }] });
  const r = await appel('POST', { action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'plus_1', nom: 'Extra 2', prix: 1900, capacite: 5 }, { id: 'tier_1', nom: 'Community Release' }, { id: 'tier_6', nom: 'Final Release' }] });
  assert.equal(r.statusCode, 200, r.body);
  const w = await lire();
  assert.deepEqual(w.tiers.map(x => [x.id, x.name, x.defaultPrice]), [['plus_1', 'Extra 2', 1900], ['tier_1', 'Community Release', 1500], ['tier_6', 'Final Release', 5000]]);
  assert.equal(w.retirees.length, 4);
  const r2 = await appel('POST', { action: 'releases', ticketId: 'pt27_welcome_party', releases: [{ id: 'tier_1', nom: 'Community Release' }, { nom: 'Encore', prix: 2000 }] });
  assert.equal(r2.statusCode, 200);
  assert.ok((await lire()).tiers.some(x => x.id === 'plus_2'), 'jamais réutiliser plus_1 (ventes rattachées)');
});

test('refus : billet inconnu ou ajouté dans l’admin, liste vide, nom, prix, places, identifiant inconnu, rôle', async () => {
  neuf();
  const essai = async (corps, role) => (await appel('POST', { action: 'releases', ticketId: 'pt27_welcome_party', ...corps }, role)).statusCode;
  assert.equal(await essai({ ticketId: 'inconnu', releases: [{ nom: 'A', prix: 100 }] }), 400);
  assert.equal(await essai({ releases: [] }), 400);
  assert.equal(await essai({ releases: [{ id: 'tier_1', nom: ' ' }] }), 400);
  assert.equal(await essai({ releases: [{ nom: 'A', prix: -1 }] }), 400);
  assert.equal(await essai({ releases: [{ nom: 'A', prix: 100, capacite: 1.5 }] }), 400);
  assert.equal(await essai({ releases: [{ id: 'tier_99', nom: 'A' }] }), 400);
  assert.equal(await essai({ releases: [{ id: 'tier_1', nom: 'A' }, { id: 'tier_1', nom: 'B' }] }), 400);
  assert.equal(await essai({ releases: [{ id: 'tier_1', nom: 'A' }] }, 'editeur'), 401);
  assert.equal(base.tables.app_settings.length, 0);
});
